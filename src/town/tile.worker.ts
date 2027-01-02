// Off the main thread: fetch a tile, decode it, and build its ray structure once.
// The structure is kept in IndexedDB under the tile's content hash, so a tile is
// only ever rebuilt when its geometry has really changed.
import { MeshoptDecoder } from "meshoptimizer";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { hemmed, hems, type Hem } from "./hems.js";
import { feathered, leafOut, regrow, squared, thinned } from "./leaves.js";
import { cut } from "./blocks.js";
import { relight, reprop } from "./roomlamps.js";
import { CLASS, isClearGlass, isDecal, isWorn, specOf } from "./materials.js";
import { GOODS } from "../engine/gpu/goods.js";
import { GOODS_LIT, GOODS_PRINT, LIT_DATA, SIGN_LIT } from "../engine/gpu/goods.wgsl.js";
import type { Built, ExtraBox, PackSpec, Part, Request } from "./types.js";

const STRIDE = 16;
const FORMAT = 21;
let db: Promise<IDBDatabase | null> | undefined;
const open = (): Promise<IDBDatabase | null> => (db ??= new Promise((done) => {
  try { const r = indexedDB.open("merrowport-rays", 1); r.onupgradeneeded = () => r.result.createObjectStore("s"); r.onsuccess = () => done(r.result); r.onerror = () => done(null); r.onblocked = () => done(null); } catch { done(null); }
}));
async function cacheGet<T>(key: string): Promise<T | undefined> {
  const d = await open(); if (!d) return undefined;
  return new Promise((done) => { try { const r = d.transaction("s").objectStore("s").get(key); r.onsuccess = () => done(r.result as T); r.onerror = () => done(undefined); } catch { done(undefined); } });
}
async function cachePut(key: string, value: unknown): Promise<void> { const d = await open(); if (!d) return; try { d.transaction("s", "readwrite").objectStore("s").put(value, key); } catch { /* full or refused: the next visit builds again */ } }

/** A made world (`closed`) has no beach: what its buildings call sand is the sandstone they are trimmed with, their stairs too. */
const STONE = "stone.cut";
function decode(bytes: Uint8Array, spec: PackSpec, made = false): Part[] {
  return spec.meshes.map((m) => {
    const vertices = new Uint8Array(m.v[2] * STRIDE), index = new Uint32Array(m.i[2]);
    MeshoptDecoder.decodeVertexBuffer(vertices, m.v[2], STRIDE, bytes.subarray(m.v[0], m.v[0] + m.v[1]));
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(index.buffer), m.i[2], 4, bytes.subarray(m.i[0], m.i[0] + m.i[1]));
    return { mat: made && m.mat === "sand" ? STONE : m.mat, layer: m.layer, vertices, index };
  });
}
/** Along the end of the town the ground may stand up in a bank, to be met by land beyond. Out at sea there is none, and it would be a wall in the water: there it stays as low as the bed just inside it. */
function drowned(parts: Part[], q: Quant, ends: number[]): void {
  const land = parts.filter((p) => p.mat === "grass" || p.mat === "sand").map((p) => new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.byteLength / 2)), BANK = 10, BIN = 8, y = (u: Uint16Array, v: number): number => q.min[1]! + (u[v * 8 + 1]! / 65535) * q.size[1]!;
  ends.forEach((end, side) => {
    const k = side % 2 ? 2 : 0, o = 2 - k, s = side < 2 ? 1 : -1, at = (u: Uint16Array, v: number, a: number): number => q.min[a]! + (u[v * 8 + a]! / 65535) * q.size[a]!; if ((side < 2 ? q.min[k]! - end : end - q.min[k]! - q.size[k]!) > BANK) return;
    const bed = new Map<number, number>(); for (const u of land) for (let v = 0; v * 8 < u.length; v++) { const d = (at(u, v, k) - end) * s; if (d < BANK || d > 34) continue; const b = Math.floor(at(u, v, o) / BIN); bed.set(b, Math.max(bed.get(b) ?? -1e9, y(u, v))); }
    for (const u of land) for (let v = 0; v * 8 < u.length; v++) { if ((at(u, v, k) - end) * s >= BANK) continue; const b = Math.floor(at(u, v, o) / BIN), low = Math.max(bed.get(b - 1) ?? -1e9, bed.get(b) ?? -1e9, bed.get(b + 1) ?? -1e9); if (low > -1e9 && low < -0.4 && y(u, v) > low) u[v * 8 + 1] = Math.max(0, Math.round(((low - q.min[1]!) / q.size[1]!) * 65535)); }
  });
}
/** Grow a pack's box to hold the extra blocks, requantising what is there. */
function addBoxes(parts: Part[], quant: Quant, boxes: ExtraBox[]): Quant {
  const min = quant.min.map((v, k) => Math.min(v, ...boxes.map((b) => b.min[k]!)));
  const max = quant.min.map((v, k) => Math.max(v + quant.size[k]!, ...boxes.map((b) => b.max[k]!)));
  const size = max.map((v, k) => v - min[k]!);
  regrow(parts, quant, min, size);
  const faces = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]] as const;
  const vertices = new Uint8Array(boxes.length * 24 * STRIDE), dv = new DataView(vertices.buffer), index = new Uint32Array(boxes.length * 36);
  boxes.forEach((b, i) => faces.forEach(([axis, sign], f) => {
    const u = (axis + 1) % 3, w = (axis + 2) % 3;
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([s, t], c) => {
      const p = [0, 0, 0]; p[axis] = sign > 0 ? b.max[axis]! : b.min[axis]!; p[u] = s ? b.max[u]! : b.min[u]!; p[w] = t ? b.max[w]! : b.min[w]!;
      const o = (i * 24 + f * 4 + c) * STRIDE;
      p.forEach((v, k) => dv.setUint16(o + k * 2, Math.round(((v - min[k]!) / size[k]!) * 65535), true));
      const n = axis === 2 ? (sign > 0 ? [0, 0] : [127, 127]) : axis === 0 ? [127 * sign, 0] : [0, 127 * sign];
      dv.setInt8(o + 6, n[0]!); dv.setInt8(o + 7, n[1]!); [225, 205, 180, 255].forEach((v, k) => dv.setUint8(o + 8 + k, v));
    });
    const q = i * 24 + f * 4; index.set(sign > 0 ? [q, q + 1, q + 2, q, q + 2, q + 3] : [q, q + 2, q + 1, q, q + 3, q + 2], (i * 6 + f) * 6);
  }));
  parts.push({ mat: "brick", layer: "shell", vertices, index });
  return { min, size };
}
/** A plain triangle under a roof says so to the rays (indoors() in gpu/light.wgsl.ts): it is lit by what it sees, since the light kept for the street beside it comes through the wall. */
const INSIDE = 7;
function traceable(parts: Part[], leafy: boolean): { positions: Uint16Array; stride: number; index: Uint32Array; attributes: Uint16Array; made: { mat: string; end: number }[] } {
  const made: { mat: string; end: number }[] = [], use = parts.filter((p) => !isClearGlass(p.mat) && !isDecal(p.layer) && p.mat !== "water").map((p) => (leafy && p.mat === "furniture.leaves" && p.index.length >= 600 ? (thinned(p) ?? p) : p));
  const verts = use.reduce((n, p) => n + p.vertices.length / STRIDE, 0), idx = use.reduce((n, p) => n + p.index.length, 0);
  const positions = new Uint16Array(verts * 3), index = new Uint32Array(idx), attributes = new Uint16Array(idx);
  let vb = 0, ib = 0;
  for (const p of use) {
    const u = new Uint16Array(p.vertices.buffer), s = specOf(p.mat), n = u.length / 8;
    for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) positions[(vb + v) * 3 + k] = u[v * 8 + k]!;
    for (let t = 0; t < p.index.length; t += 3) {
      const a = p.index[t]!, o = a * STRIDE + 8, r = p.vertices[o]! / 255, g = p.vertices[o + 1]! / 255, b = p.vertices[o + 2]! / 255;
      const raw = s.class === CLASS.glow || s.class === CLASS.window;
      const shop = s.more === GOODS_PRINT || s.more === GOODS_LIT ? GOODS[p.vertices[o + 2]!] : undefined;
      attributes[ib + t] = shop ? pack565(shop[1], shop[2], shop[3]) : raw ? pack565(...s.colour) : pack565(s.colour[0] * r * r, s.colour[1] * g * g, s.colour[2] * b * b);
      attributes[ib + t + 1] = s.class;
      // A leaf: that it is one (2: one of the thinned), and not a strand of hair. Glow: its random and its kind. Window: its random and its building's occupancy.
      attributes[ib + t + 2] = raw ? (p.vertices[o]! << 8) | p.vertices[o + (s.class === CLASS.glow ? 2 : 1)]! : s.class === CLASS.leaf ? (p.thin ? 2 : 1) : s.more === GOODS_LIT || s.more === SIGN_LIT ? LIT_DATA : s.class === CLASS.plain && p.layer === "interior" ? INSIDE : 0;
      const corners = s.class === CLASS.leaf ? squared(p, t) : [p.index[t]!, p.index[t + 1]!, p.index[t + 2]!]; for (let c = 0; c < 3; c++) index[ib + t + c] = corners[c]! + vb;
    }
    vb += n; ib += p.index.length; made.push({ mat: p.mat, end: ib / 3 });
  }
  return { positions, stride: 3, index, attributes, made };
}
/** What the card is given of each corner beside its place: worked out here, so that the page need not. */
function unpacked(p: Part): NonNullable<Part["shown"]> {
  const n = p.vertices.length / STRIDE, normal = new Int8Array(n * 4), tint = new Uint8Array(n * 4), s = new Int8Array(p.vertices.buffer), u = new Uint16Array(p.vertices.buffer), i16 = new Int16Array(p.vertices.buffer), min = [1, 1, 1], max = [0, 0, 0];
  for (let v = 0; v < n; v++) { let x = s[v * 16 + 6]! / 127, y = s[v * 16 + 7]! / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; const l = Math.hypot(x, y, z) || 1; normal[v * 4] = (x / l) * 127; normal[v * 4 + 1] = (y / l) * 127; normal[v * 4 + 2] = (z / l) * 127; for (let k = 0; k < 3; k++) { tint[v * 4 + k] = p.vertices[v * 16 + 8 + k]!; const q = u[v * 8 + k]! / 65535; if (q < min[k]!) min[k] = q; if (q > max[k]!) max[k] = q; } }
  if (isWorn(p.mat)) for (let v = 0; v < n; v++) tint[v * 4 + 3] = p.vertices[v * 16 + 11]!; // how strong it is there: read for nothing else
  let leafUv: Float32Array | null = null; if (specOf(p.mat).class === CLASS.leaf) { leafUv = new Float32Array(n * 2); for (let v = 0; v < n; v++) { leafUv[v * 2] = i16[v * 8 + 6]! / 1024; leafUv[v * 2 + 1] = i16[v * 8 + 7]! / 1024; } }
  return { normal, tint, leafUv, min, max };
}
/** What the lamps are told, in a few letters: what is kept is of them too. */
const told = (lamps: Request["lamps"], reds: number[]): string => { if (!lamps?.length && !reds.some(Boolean)) return ""; let h = 7; for (const l of [...(lamps ?? []), reds]) for (const v of l) h = (Math.imul(h, 31) + Math.round(v * 100)) | 0; return `:lamps${h >>> 0}`; };
type Kept = { structure: Structure; roots: ArrayBuffer[]; order: Uint32Array; hems: Hem[] };
self.onmessage = async (e: MessageEvent<Request>) => {
  const { id, url, key, packs, extra, collide, ends, cell, closed, lamps } = e.data;
  try {
    await MeshoptDecoder.ready;
    const res = await fetch(url); if (!res.ok) throw new Error(`${url}: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const cacheKey = `${FORMAT}:${key}:${extra ? JSON.stringify(extra) : ""}${told(lamps, packs.map((p) => p.red ?? 0))}`;
    const kept = packs.length ? await cacheGet<(Kept | null)[]>(cacheKey) : undefined;
    const keep: (Kept | null)[] = [], out: Built[] = [];
    packs.forEach(({ spec, rays, leafy, red }, k) => {
      const parts = decode(bytes, spec, closed); if (lamps) relight(parts, spec, lamps); if (red !== undefined) reprop(parts, red); if (ends) drowned(parts, spec, ends);
      // Before anything else is made of it, and only for the town itself: a prop has no ground.
      const sewn = collide && rays && !closed ? (kept?.[k]?.hems ?? hems(parts, spec, cell)) : []; hemmed(parts, sewn);
      const own = extra?.length ? addBoxes(parts, spec, extra) : { min: spec.min, size: spec.size }, quant = leafy ? (feathered(parts, own), leafOut(parts, own, leafy === "far")) : own;
      const src = rays ? traceable(parts, !!leafy) : null, t0 = performance.now();
      let structure: Structure | null = null, collision: Built["collision"] = null, cached = false;
      if (src?.index.length) {
        const had = kept?.[k];
        let roots: ArrayBuffer[], order: Uint32Array;
        if (had) { ({ structure, roots, order } = had); cached = true; }
        else {
          const b = buildStructure(src, quant); structure = b.structure;
          const inner = b.bvh as unknown as { _roots: ArrayBuffer[]; _indirectBuffer: ArrayLike<number> };
          roots = inner._roots; order = Uint32Array.from(inner._indirectBuffer);
        }
        keep.push({ structure, roots, order, hems: sewn });
        if (collide) { const p = new Float32Array(src.positions.length); for (let i = 0; i < p.length; i++) p[i] = quant.min[i % 3]! + (src.positions[i]! / 65535) * quant.size[i % 3]!; collision = { roots, order, positions: p, index: src.index, made: src.made }; }
      } else keep.push(null);
      out.push({ quant, parts, structure, collision, cached, ms: performance.now() - t0 });
    });
    if (!kept) await cachePut(cacheKey, keep);
    // Handed over, not copied: a tile is some megabytes, and copying it would hold up a frame.
    const give = new Set<Transferable>(), add = (a: ArrayBufferView | null | undefined): void => { if (a) give.add(a.buffer as ArrayBuffer); };
    /* Last of all, when rays and collision have been made from the order as it was: a building's small things are put block by block. Leaves and glass stay whole, since a hole would show where one was left out. */ if (collide) for (const b of out) for (const p of b.parts) if (specOf(p.mat).class !== CLASS.leaf && p.mat !== "furniture.foliage" && !isClearGlass(p.mat) && p.mat !== "water") p.cut = cut(p, b.quant);
    /* Last of all, when rays and collision have been made from the order as it was: a building's small things are put block by block. Leaves and glass stay whole, since a hole would show where one was left out. */ if (collide) for (const b of out) for (const p of b.parts) if (specOf(p.mat).class !== CLASS.leaf && p.mat !== "furniture.foliage" && !isClearGlass(p.mat) && p.mat !== "water") p.cut = cut(p, b.quant);
    for (const b of out) { for (const p of b.parts) { p.shown = unpacked(p); add(p.vertices); add(p.index); add(p.shown.normal); add(p.shown.tint); add(p.shown.leafUv); } if (b.structure) { add(b.structure.nodes); add(b.structure.tris); } if (b.collision) { for (const r of b.collision.roots) give.add(r); add(b.collision.order); add(b.collision.positions); add(b.collision.index); } }
    postMessage({ id, built: out }, { transfer: [...give] });
  } catch (error) { postMessage({ id, error: String(error) }); }
};
