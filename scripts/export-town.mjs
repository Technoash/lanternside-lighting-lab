// Packs the generated Lanternside GLBs into what the prototype streams: one file
// per 100 m tile, a file of prop prototypes, and one manifest (public/town/).
//   node scripts/export-town.mjs <assets dir> <city-layout.json>
// Positions are 16-bit in the tile's own box, normals octahedral 8-bit, and every
// buffer is meshopt-encoded, as the game's master plan (4.6) intends.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { MeshoptEncoder } from "meshoptimizer";
await MeshoptEncoder.ready;
const [, , ASSETS, LAYOUT] = process.argv;
const OUT = path.resolve(import.meta.dirname, "../public/town");
const TILE = 100, X0 = -400, Z0 = -400, N = 8;

function readGlb(name) {
  const b = fs.readFileSync(path.join(ASSETS, name));
  const jl = b.readUInt32LE(12);
  const j = JSON.parse(b.subarray(20, 20 + jl).toString());
  const bin = b.subarray(28 + jl);
  const T = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const K = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
  const acc = (i) => {
    if (i === undefined) return undefined;
    const a = j.accessors[i], v = j.bufferViews[a.bufferView];
    const C = T[a.componentType], n = a.count * K[a.type];
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return new C(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * C.BYTES_PER_ELEMENT));
  };
  const meshes = j.meshes.map((m) => ({ name: m.name, extras: m.extras, prims: m.primitives.map((p) => ({ mat: j.materials[p.material].name, pos: acc(p.attributes.POSITION), nrm: acc(p.attributes.NORMAL), uv: acc(p.attributes.TEXCOORD_0), col: acc(p.attributes.COLOR_0), idx: acc(p.indices) })) }));
  return { meshes, nodes: j.nodes };
}

// Text cut from a font atlas the scratch build doesn't have: letters would draw as solid cards.
const SKIP = /^signage\.(text|cut|lit)/;
const NEEDS_UV = /^(furniture\.leaves|window)$/;
const oct = (x, y, z) => {
  const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  let u = x / s, v = y / s;
  if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u >= 0 ? 1 : -1), (1 - Math.abs(u)) * (v >= 0 ? 1 : -1)];
  return [Math.round(u * 127), Math.round(v * 127)];
};
class Bucket {
  constructor() { this.parts = new Map(); this.min = [1e9, 1e9, 1e9]; this.max = [-1e9, -1e9, -1e9]; }
  tri(key, p, a, b, c) {
    let q = this.parts.get(key);
    if (!q) this.parts.set(key, (q = []));
    q.push(p, a, b, c);
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) { const v = p.pos[i * 3 + k]; if (v < this.min[k]) this.min[k] = v; if (v > this.max[k]) this.max[k] = v; }
  }
  write(chunks) {
    const size = this.min.map((m, k) => Math.max(1e-3, this.max[k] - m));
    const out = [];
    for (const [key, q] of [...this.parts].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const [mat, layer] = key.split("|");
      const uvs = NEEDS_UV.test(mat);
      const stride = 16; // pos u16x3, pad, nrm i8x2 pad2 -> 12; colour u8x3 pad -> 16
      const seen = new Map(), verts = [], idx = [];
      const add = (p, i) => {
        const P = [0, 1, 2].map((k) => Math.round(((p.pos[i * 3 + k] - this.min[k]) / size[k]) * 65535));
        const n = oct(p.nrm[i * 3], p.nrm[i * 3 + 1], p.nrm[i * 3 + 2]);
        const c = p.col ? [0, 1, 2].map((k) => Math.max(0, Math.min(255, Math.round(255 * (mat === "glow" || mat === "window" ? p.col[i * 3 + k] : Math.sqrt(p.col[i * 3 + k])))))) : [255, 255, 255];
        const uv = uvs && p.uv ? [Math.round(p.uv[i * 2] * 1024), Math.round(p.uv[i * 2 + 1] * 1024)] : [0, 0];
        const id = [...P, ...n, ...c, ...uv].join();
        let v = seen.get(id);
        if (v === undefined) { v = verts.length; seen.set(id, v); verts.push([P, n, c, uv]); }
        return v;
      };
      for (let t = 0; t < q.length; t += 4) {
        const a = add(q[t], q[t + 1]), b = add(q[t], q[t + 2]), c = add(q[t], q[t + 3]);
        if (a !== b && b !== c && a !== c) idx.push(a, b, c);
      }
      if (!idx.length) continue;
      const [remap, count] = MeshoptEncoder.reorderMesh(new Uint32Array(idx), true, true);
      const index = new Uint32Array(idx); // reorderMesh writes in place on its argument copy below
      const I = new Uint32Array(idx); const [rm, cnt] = MeshoptEncoder.reorderMesh(I, true, true);
      const buf = new ArrayBuffer(cnt * stride), dv = new DataView(buf);
      verts.forEach(([P, n, c, uv], v) => {
        const o = rm[v] * stride; if (rm[v] === 0xffffffff) return;
        P.forEach((x, k) => dv.setUint16(o + k * 2, x, true)); dv.setInt8(o + 6, n[0]); dv.setInt8(o + 7, n[1]);
        c.forEach((x, k) => dv.setUint8(o + 8 + k, x)); dv.setInt16(o + 12, uv[0], true); dv.setInt16(o + 14, uv[1], true);
      });
      void remap; void count; void index;
      const vb = MeshoptEncoder.encodeVertexBuffer(new Uint8Array(buf), cnt, stride), ib = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(I.buffer), I.length, 4);
      const push = (x) => { const at = chunks.size; chunks.list.push(Buffer.from(x)); chunks.size += x.length; return [at, x.length]; };
      out.push({ mat, layer: layer || "shell", v: [...push(vb), cnt], i: [...push(ib), I.length] });
    }
    return { min: this.min, size, meshes: out };
  }
}
const newChunks = () => ({ list: [], size: 0 });
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });

const tiles = Array.from({ length: N * N }, () => new Bucket()), far = new Bucket();
const lamps = [], glowSeen = new Map();
function glow(p, M, inside) {
  for (let q = 0; q + 3 < p.pos.length / 3; q += 4) {
    const at = [0, 0, 0], n = [0, 0, 0];
    for (let k = 0; k < 4; k++) for (let a = 0; a < 3; a++) { at[a] += p.pos[(q + k) * 3 + a] / 4; n[a] += p.nrm[(q + k) * 3 + a] / 4; }
    const w = M ? M(at) : at;
    const area = Math.hypot(...cross(sub(p.pos, q + 1, q), sub(p.pos, q + 3, q)));
    lamps.push({ at: w.map((v) => +v.toFixed(2)), n: n.map((v) => +v.toFixed(2)), area: +area.toFixed(3), c: [0, 1, 2].map((k) => +(p.col?.[q * 3 + k] ?? 0).toFixed(3)), inside });
  }
}
const sub = (p, a, b) => [0, 1, 2].map((k) => p[a * 3 + k] - p[b * 3 + k]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
let tris = 0;
for (const [file, layer] of [["shell.glb", "shell"], ["interiors.glb", "interior"], ["markings.glb", "marking"]]) {
  for (const m of readGlb(file).meshes) for (const p of m.prims) {
    if (SKIP.test(p.mat)) continue;
    if (p.mat === "glow") glow(p, null, layer === "interior");
    const isFar = /^backdrop/.test(m.name);
    for (let t = 0; t < p.idx.length; t += 3) {
      const [a, b, c] = [p.idx[t], p.idx[t + 1], p.idx[t + 2]];
      const x = (p.pos[a * 3] + p.pos[b * 3] + p.pos[c * 3]) / 3, z = (p.pos[a * 3 + 2] + p.pos[b * 3 + 2] + p.pos[c * 3 + 2]) / 3;
      const i = Math.floor((x - X0) / TILE), j = Math.floor((z - Z0) / TILE);
      tris++;
      (isFar || i < 0 || j < 0 || i >= N || j >= N ? far : tiles[i * N + j]).tri(`${p.mat}|${layer}`, p, a, b, c);
    }
  }
}
const manifest = { tile: TILE, tiles: [], protos: [], lamps: [] };
const save = (name, chunks) => { const b = Buffer.concat(chunks.list); fs.writeFileSync(path.join(OUT, name), b); return { file: name, bytes: b.length, hash: crypto.createHash("sha1").update(b).digest("hex").slice(0, 12) }; };
tiles.forEach((b, k) => { const ch = newChunks(); const d = b.write(ch); const name = `${String.fromCharCode(65 + Math.floor(k / N))}${(k % N) + 1}`; manifest.tiles.push({ name, ...save(`${name}.bin`, ch), ...d }); });
{ const ch = newChunks(); const d = far.write(ch); manifest.far = { name: "far", ...save("far.bin", ch), ...d }; }
// Props: prototypes near and far, and one row per placement [proto, x, y, z, yaw, scale].
{
  const { meshes, nodes } = readGlb("props.glb"); const ch = newChunks();
  const farOf = new Map(meshes.map((m, i) => [m.name, i]).filter(([n]) => n.endsWith("~far")));
  const id = new Map();
  meshes.forEach((m, i) => {
    if (m.name.endsWith("~far")) return;
    const pack = (k) => { const b = new Bucket(); for (const p of meshes[k].prims) for (let t = 0; t < p.idx.length; t += 3) b.tri(`${p.mat}|prop`, p, p.idx[t], p.idx[t + 1], p.idx[t + 2]); return b.write(ch); };
    id.set(i, manifest.protos.length);
    const f = farOf.get(`${m.name}~far`);
    manifest.protos.push({ name: m.name, near: pack(i), far: f === undefined ? undefined : pack(f), at: [] });
  });
  for (const n of nodes) {
    if (!id.has(n.mesh)) continue;
    const t = n.translation ?? [0, 0, 0], r = n.rotation ?? [0, 0, 0, 1], s = n.scale ?? [1, 1, 1];
    const yaw = 2 * Math.atan2(r[1], r[3]);
    manifest.protos[id.get(n.mesh)].at.push([...t, yaw, s[0]].map((v) => +v.toFixed(3)));
    for (const p of meshes[n.mesh].prims) if (p.mat === "glow") glow(p, (a) => [t[0] + s[0] * (a[0] * Math.cos(yaw) + a[2] * Math.sin(yaw)), t[1] + a[1] * s[0], t[2] + s[0] * (-a[0] * Math.sin(yaw) + a[2] * Math.cos(yaw))], false);
  }
  Object.assign(manifest, { props: save("props.bin", ch) });
}
const L = JSON.parse(fs.readFileSync(LAYOUT));
manifest.roads = L.roads.map((r) => ({ name: r.name, id: r.id, line: r.centreline }));
manifest.start = L.start; manifest.buildings = L.buildings.map((b) => ({ name: b.name, type: b.type, rect: b.rect, baseY: b.baseY, storeys: b.storeys, enterable: b.enterable }));
manifest.water = fs.readFileSync(path.join(ASSETS, "../world.world"), "utf8").match(/^water .*$/gm).map((l) => { const at = /at: (\S+) (\S+) (\S+),/.exec(l).slice(1).map(Number); const pts = /points: ([-\d. ]+)/.exec(l)[1].trim().split(" ").map(Number); return { at, pts }; });
manifest.lamps = lamps;
fs.writeFileSync(path.join(OUT, "town.json"), JSON.stringify(manifest));
const kinds = {}; for (const l of lamps) { const k = `${l.inside ? "in" : "out"} b=${l.c[2]}`; kinds[k] = (kinds[k] ?? 0) + 1; }
console.log({ tris, lampQuads: kinds, protos: manifest.protos.length, placements: manifest.protos.reduce((n, p) => n + p.at.length, 0) });
