// What the waves need to know about a town's coast, worked out once from its own tiles and put beside them as sea.bin:
// how high the ground is, how long a swell takes to reach each place (it slows as it shallows, so its crests turn to
// follow the beach), and how open each place is to it. Run it again when the map's coast changes.
//   node scripts/seabed.mjs town        the folder in public/
//   PICTURE=out.ppm                     also draws the three, one above the other
import { readFileSync, writeFileSync } from "node:fs";
import { MeshoptDecoder } from "meshoptimizer";
const folder = process.argv[2] ?? "town", dir = new URL(`../public/${folder}/`, import.meta.url), m = JSON.parse(readFileSync(new URL("town.json", dir), "utf8")), CELL = 4, G = 9.81, FAR = 9;
/** Only ground: a pier's deck or a boat is no seabed. */
const GROUND = new Set(["sand", "land", "grass", "concrete", "asphalt", "paving", "cobbles", "setts", "slab", "gravel", "open-space.sand", "open-space.gravel", "open-space.soil"]);
await MeshoptDecoder.ready;
const box = [m.far.min[0], m.far.min[2], m.far.min[0] + m.far.size[0], m.far.min[2] + m.far.size[2]].map((v) => Math.round(v / CELL) * CELL);
let x0 = box[0], z0 = box[1], nx = (box[2] - box[0]) / CELL + 1, nz = (box[3] - box[1]) / CELL + 1; const NONE = -9999;
const lay = (into, spec) => {
  const bytes = readFileSync(new URL(spec.file, dir));
  for (const p of spec.meshes) {
    if (!GROUND.has(p.mat)) continue; const v = new Uint8Array(p.v[2] * 16), ix = new Uint32Array(p.i[2]); MeshoptDecoder.decodeVertexBuffer(v, p.v[2], 16, bytes.subarray(p.v[0], p.v[0] + p.v[1])); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ix.buffer), p.i[2], 4, bytes.subarray(p.i[0], p.i[0] + p.i[1]));
    const u = new Uint16Array(v.buffer), at = (i, k) => spec.min[k] + (u[i * 8 + k] / 65535) * spec.size[k];
    for (let t = 0; t < ix.length; t += 3) {
      const [a, b, c] = [ix[t], ix[t + 1], ix[t + 2]], ax = at(a, 0), az = at(a, 2), bx = at(b, 0), bz = at(b, 2), cx = at(c, 0), cz = at(c, 2), area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(area) < 1e-4) continue; const ay = at(a, 1), by = at(b, 1), cy = at(c, 1);
      for (let j = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / CELL)); j <= Math.min(nz - 1, (Math.max(az, bz, cz) - z0) / CELL); j++) for (let i = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / CELL)); i <= Math.min(nx - 1, (Math.max(ax, bx, cx) - x0) / CELL); i++) {
        const x = x0 + i * CELL, z = z0 + j * CELL, f = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / area, g = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / area; if (f < -1e-3 || g < -1e-3 || f + g > 1.001) continue; const y = ay + (by - ay) * f + (cy - ay) * g; if (y > into[j * nx + i]) into[j * nx + i] = y;
      }
    }
  }
};
const near = new Float32Array(nx * nz).fill(NONE), far = new Float32Array(nx * nz).fill(NONE); for (const t of m.tiles) lay(near, t); lay(far, m.far);
// The tiles' own outer rim is where the map was cut, not a shore: leave it out. Then fill what nothing covers from what is round it, falling away to deep water.
const g = m.grid ?? { x0: -400, z0: -400, size: 100, nx: 8, nz: 8 }, gx1 = g.x0 + g.nx * g.size, gz1 = g.z0 + g.nz * g.size, RIM = 10;
let bed = near.map((y, o) => { const x = x0 + (o % nx) * CELL, z = z0 + Math.floor(o / nx) * CELL, rim = Math.min(Math.abs(x - g.x0), Math.abs(x - gx1), Math.abs(z - g.z0), Math.abs(z - gz1)) < RIM && x > g.x0 - RIM && x < gx1 + RIM && z > g.z0 - RIM && z < gz1 + RIM; return rim ? NONE : y > NONE ? y : far[o]; });
{ const w = 70; let open = bed.map((y) => (y > NONE ? 0 : 1)); for (let n = 0; n < w; n++) { const r = bed.slice(), k = open.slice(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; if (!open[o]) continue; let s = 0, c = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, z = j + b; if (x < 0 || z < 0 || x >= nx || z >= nz || open[z * nx + x]) continue; s += bed[z * nx + x]; c++; } if (c) { const y = s / c; r[o] = n < 5 ? y : y + (-FAR - y) * 0.07; k[o] = 0; } } bed = r; open = k; } bed = bed.map((y) => (y > NONE ? y : -FAR)); }
// Only the part the sea comes near: from there to well out.
{ const OUT = 900, near_ = (i, j) => { const x = x0 + i * CELL, z = z0 + j * CELL; return x > g.x0 - 1.9 * OUT && x < gx1 + 1.9 * OUT && z > g.z0 - OUT * 0.2 && z < gz1 + OUT * 0.6; }; let a = nx, b = 0, c = nz, d = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (bed[j * nx + i] < -0.3 && near_(i, j)) { a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); d = Math.max(d, j); } a = Math.max(0, a - 12); c = Math.max(0, c - 12); b = Math.min(nx - 1, b + 12); d = Math.min(nz - 1, d + 12); const w = b - a + 1, h = d - c + 1, out = new Float32Array(w * h); for (let j = 0; j < h; j++) out.set(bed.subarray((j + c) * nx + a, (j + c) * nx + b + 1), j * w); bed = out; x0 += a * CELL; z0 += c * CELL; nx = w; nz = h; }
// The swell comes in at the open side of this coast, a little aslant: against the way the shore slopes up.
let kx = 0, kz = 0; for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const y = bed[j * nx + i]; if (y > -4 && y < 0.5) { const gx = bed[j * nx + i + 1] - bed[j * nx + i - 1], gz = bed[(j + 1) * nx + i] - bed[(j - 1) * nx + i], l = Math.hypot(gx, gz); if (l > 0.01 && l < 1.6) { kx += gx / l; kz += gz / l; } } }
{ const l = Math.hypot(kx, kz) || 1, t = 0.22; [kx, kz] = [(kx * Math.cos(t) - kz * Math.sin(t)) / l, (kx * Math.sin(t) + kz * Math.cos(t)) / l]; }
const speed = (d) => 1 / Math.sqrt(1 / (G * Math.max(d, 0.35)) + 1 / 137), C0 = speed(FAR), plane = (i, j) => ((x0 + i * CELL) * kx + (z0 + j * CELL) * kz) / C0;
// When a crest gets everywhere, by sweeping over the squares until nothing changes (the eikonal equation).
const T = new Float64Array(nx * nz).fill(1e9), shut = bed.map((y) => (y > 1.5 ? 1 : 0)), fixed = new Uint8Array(nx * nz);
for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const inX = i === 0 ? kx : i === nx - 1 ? -kx : 0, inZ = j === 0 ? kz : j === nz - 1 ? -kz : 0; if (Math.max(inX, inZ) > 0.3 && !shut[j * nx + i]) { T[j * nx + i] = plane(i, j); fixed[j * nx + i] = 1; } }
for (let round = 0; round < 6; round++) for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) for (let jj = 0; jj < nz; jj++) for (let ii = 0; ii < nx; ii++) {
  const i = sx > 0 ? ii : nx - 1 - ii, j = sz > 0 ? jj : nz - 1 - jj, o = j * nx + i; if (fixed[o] || shut[o]) continue; const a = Math.min(i ? T[o - 1] : 1e9, i < nx - 1 ? T[o + 1] : 1e9), b = Math.min(j ? T[o - nx] : 1e9, j < nz - 1 ? T[o + nx] : 1e9), s = CELL / speed(-bed[o]), t = Math.abs(a - b) >= s ? Math.min(a, b) + s : (a + b + Math.sqrt(2 * s * s - (a - b) ** 2)) / 2; if (t < T[o]) T[o] = t;
}
// Kept as how much later than over deep water, which is smooth and small; carried on under the land, so that nothing jumps at the edge.
const under = (a, known) => { for (let n = 0; n < 40; n++) { const r = a.slice(), k = known.slice(); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const o = j * nx + i; if (known[o]) continue; let s = 0, w = 0; for (const [c, d] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + c, z = j + d; if (x < 0 || z < 0 || x >= nx || z >= nz || !known[z * nx + x]) continue; s += a[z * nx + x]; w++; } if (w) { r[o] = s / w; k[o] = 1; } } a = r; known = k; } return a; };
let R = new Float32Array(nx * nz); for (let o = 0; o < nx * nz; o++) if (T[o] < 1e8) R[o] = T[o] - plane(o % nx, Math.floor(o / nx)); R = under(R, Uint8Array.from(T, (t) => (t < 1e8 ? 1 : 0)));
const blur = (a) => { const r = a.slice(); for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const o = j * nx + i; r[o] = a[o] * 0.4 + (a[o - 1] + a[o + 1] + a[o - nx] + a[o + nx]) * 0.15; } return r; };
for (let n = 0; n < 3; n++) R = blur(R);
// How much of the swell gets here: of the ways it could come from, those with open water for a good way.
let E = new Float32Array(nx * nz); const REACH = 420; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (shut[j * nx + i]) continue; let sum = 0, all = 0; for (let a = -3; a <= 3; a++) { const c = Math.cos(a * 0.2), s = Math.sin(a * 0.2), dx = -(kx * c - kz * s), dz = -(kx * s + kz * c), w = 1 - Math.abs(a) * 0.2; let l = 8; for (; l < REACH; l += CELL) { const x = Math.round(i + (dx * l) / CELL), z = Math.round(j + (dz * l) / CELL); if (x < 0 || z < 0 || x >= nx || z >= nz) { l = REACH; break; } if (bed[z * nx + x] > -0.15 && l > 40) break; } sum += w * Math.min(1, l / REACH); all += w; } E[j * nx + i] = sum / all; }
E = under(E, Uint8Array.from(shut, (v) => 1 - v)); for (let n = 0; n < 6; n++) E = blur(E);
const data = new Int16Array(nx * nz * 3); for (let o = 0; o < nx * nz; o++) { data[o * 3] = Math.round(Math.max(-300, Math.min(300, bed[o])) * 100); data[o * 3 + 1] = Math.round(Math.max(-320, Math.min(320, R[o])) * 100); data[o * 3 + 2] = Math.round(E[o] * 1000); }
let head = JSON.stringify({ x0, z0, nx, nz, cell: CELL, way: [kx, kz].map((v) => +v.toFixed(5)), speed: +C0.toFixed(4) }); while ((head.length + 4) % 4) head += " "; const out = Buffer.alloc(4 + head.length + data.byteLength); out.writeUInt32LE(head.length, 0); out.write(head, 4, "latin1"); Buffer.from(data.buffer).copy(out, 4 + head.length); writeFileSync(new URL("sea.bin", dir), out);
console.log(folder, head.trim(), `${(out.length / 1024).toFixed(0)} KB`);
if (process.env.PICTURE) { const px = Buffer.alloc(nx * nz * 9); for (let o = 0; o < nx * nz; o++) { const y = bed[o], c = y > 0 ? [90, 120 + Math.min(100, y * 8), 60] : [20, 90 + Math.max(-80, y * 8), 200 + Math.max(-150, y * 12)], r = (((R[o] + plane(o % nx, Math.floor(o / nx))) / 8) % 1 + 1) % 1, g = Math.round(E[o] * 255); for (let k = 0; k < 3; k++) { px[o * 3 + k] = c[k]; px[(nx * nz + o) * 3 + k] = shut[o] ? 60 : Math.round(r * 255); px[(2 * nx * nz + o) * 3 + k] = g; } } writeFileSync(process.env.PICTURE, Buffer.concat([Buffer.from(`P6 ${nx} ${nz * 3} 255\n`), px])); }
