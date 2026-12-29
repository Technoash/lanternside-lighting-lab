// Where one piece of ground stops a little above the next, or a hair short of it,
// the map often has nothing in between: a low look goes in under the edge and out
// into the sky, and shows as a bright line. As a tile is unpacked, each such edge
// gets a hem: a face down to just below the ground beside it and, over a crack, a
// tongue on under that ground. It joins the part it hangs from (a bank under turf: the bare ground at its foot), so the picture, the
// rays and the feet all have it. docs/MAP_CHANGES.md, section 16.
import { MeshBVH } from "three-mesh-bvh";
import * as THREE from "three";
import type { Quant } from "../engine/rays/format.js";
import type { Part } from "./types.js";

const STRIDE = 16, DEEP = 0.4, UNDER = 0.02, CRACK = 0.045, STEP = 0.0025, /** A bank higher than this between turf and something bare is of what is bare: grass does not grow on an upright face. */ BANK = 0.05, /** Open this far in under a bank, it shows as a dark hole even where the ground below runs on. */ HOLLOW = 0.25, TURF = new Set(["grass", "land"]), /** Earth is closed where it stands higher than DEEP too; a slab that high may be a deck, open underneath. */ HIGH = 0.8, EARTH = new Set([...TURF, "sand", "gravel", "open-space.gravel", "open-space.soil"]);
export const GROUND = new Set(["grass", "paving", "asphalt", "concrete", "sand", "slab", "gravel", "setts", "cobbles", "land", "open-space.gravel", "open-space.soil"]);
/** What is added to one part: whole corners, and triangles that count from the first of them. */
export interface Hem { part: number; vertices: Uint8Array; index: Uint32Array }

/** The square a tile fills: the one its middle is in. */
export const cellOf = (q: Quant, g: { x0: number; z0: number; size: number }): number[] => { const at = (o: number, k: number): number => o + Math.floor((q.min[k]! + q.size[k]! / 2 - o) / g.size) * g.size, x = at(g.x0, 0), z = at(g.z0, 2); return [x, z, x + g.size, z + g.size]; };
/** `cell`: the square this tile fills (west, north, east, south). What lies past its sides is another tile's, and is not known here. */
export function hems(parts: Part[], q: Quant, cell?: number[]): Hem[] {
  const solid = parts.map((p, k) => ({ p, k })).filter(({ p }) => p.layer === "shell" && !/water|glass|leaves|foliage/.test(p.mat)); if (!solid.some(({ p }) => GROUND.has(p.mat))) return [];
  const unit = q.size.map((s) => s / 65535), nv = solid.reduce((n, { p }) => n + p.vertices.length / STRIDE, 0), ni = solid.reduce((n, { p }) => n + p.index.length, 0), pos = new Float32Array(nv * 3), ix = new Uint32Array(ni);
  // Edges of level ground that no other piece of ground shares, to 2 mm.
  type Edge = { part: number; a: number; b: number; c: number; va: number }; const edges = new Map<string, Edge | null>();
  { let v0 = 0, i0 = 0; for (const { p, k } of solid) {
    const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.byteLength / 2), n = u.length / 8; for (let v = 0; v < n; v++) for (let j = 0; j < 3; j++) pos[(v0 + v) * 3 + j] = q.min[j]! + u[v * 8 + j]! * unit[j]!;
    for (let i = 0; i < p.index.length; i++) ix[i0 + i] = p.index[i]! + v0;
    if (GROUND.has(p.mat)) { const name = new Array<string>(n), of = (v: number): string => (name[v - v0] ??= `${Math.round(pos[v * 3]! * 500)},${Math.round(pos[v * 3 + 1]! * 500)},${Math.round(pos[v * 3 + 2]! * 500)}`);
      for (let t = i0; t < i0 + p.index.length; t += 3) { const [a, b, c] = [ix[t]!, ix[t + 1]!, ix[t + 2]!], [ax, ay, az] = [pos[a * 3]!, pos[a * 3 + 1]!, pos[a * 3 + 2]!], [ux, uy, uz] = [pos[b * 3]! - ax, pos[b * 3 + 1]! - ay, pos[b * 3 + 2]! - az], [wx, wy, wz] = [pos[c * 3]! - ax, pos[c * 3 + 1]! - ay, pos[c * 3 + 2]! - az], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, l = Math.hypot(nx, ny, nz); if (l < 1e-6 || ny <= 0.7 * l) continue;
        for (const [e, f, g] of [[a, b, c], [b, c, a], [c, a, b]] as const) { const x = of(e), y = of(f), id = x < y ? `${x}|${y}` : `${y}|${x}`; edges.set(id, edges.has(id) ? null : { part: k, a: e, b: f, c: g, va: v0 }); } } }
    v0 += n; i0 += p.index.length; } }
  const shape = new THREE.BufferGeometry(); shape.setAttribute("position", new THREE.BufferAttribute(pos, 3)); shape.setIndex(new THREE.BufferAttribute(ix, 1)); const tree = new MeshBVH(shape, { indirect: true } as never), ray = new THREE.Ray();
  const reach = (x: number, y: number, z: number, dx: number, dy: number, dz: number, far: number): number => { ray.origin.set(x, y, z); ray.direction.set(dx, dy, dz).normalize(); return tree.raycastFirst(ray, THREE.DoubleSide, 0, far)?.distance ?? Infinity; };
  /** Whose ground is right under there, and one of its corners. */
  const owner = (x: number, y: number, z: number): { part: number; corner: number } | null => { ray.origin.set(x, y, z); ray.direction.set(0, -1, 0); const h = tree.raycastFirst(ray, THREE.DoubleSide, 0, HIGH + 0.02); if (!h) return null; const v = ix[h.faceIndex! * 3]!; let v0 = 0; for (const { p, k } of solid) { const n = p.vertices.length / STRIDE; if (v < v0 + n) return { part: k, corner: v - v0 }; v0 += n; } return null; };
  const beach = parts.findIndex((p) => p.layer === "shell" && p.mat === "sand" && p.index.length > 0); type Corner = { from: number; nx: number; up: number; nz: number; at: number[] }; const made = new Map<number, Corner[][]>();
  for (const e of edges.values()) {
    if (!e) continue; const A = [pos[e.a * 3]!, pos[e.a * 3 + 1]!, pos[e.a * 3 + 2]!], B = [pos[e.b * 3]!, pos[e.b * 3 + 1]!, pos[e.b * 3 + 2]!], dx = B[0]! - A[0]!, dy = B[1]! - A[1]!, dz = B[2]! - A[2]!, long = Math.hypot(dx, dz); if (long < 0.02) continue;
    let ox = dz / long, oz = -dx / long; if (ox * (pos[e.c * 3]! - A[0]!) + oz * (pos[e.c * 3 + 2]! - A[2]!) > 0) { ox = -ox; oz = -oz; }
    const drop = EARTH.has(parts[e.part]!.mat) ? HIGH : DEEP; let deep = 0, high = 0, wide = 0, bare = false, open = 0, over = 0, low: { part: number; corner: number } | null = null; const n = Math.max(1, Math.round(long / 0.5));
    // Along the side of the tile: a short hem in any case.
    if (cell && [0, 1, 2, 3].some((k) => Math.abs(A[k % 2 ? 2 : 0]! - cell[k]!) < 0.006 && Math.abs(B[k % 2 ? 2 : 0]! - cell[k]!) < 0.006)) { deep = 0.03; bare = true; }
    else     for (let i = 0; i < n; i++) {
      const s = (i + 0.37) / n, x = A[0]! + dx * s, y = A[1]! + dy * s, z = A[2]! + dz * s, down = (d: number): number => reach(x + ox * d, y + 0.02, z + oz * d, 0, -1, 0, drop + 0.02) - 0.02;
      // A crack: nothing under a point just past the edge, and ground again a few centimetres on.
      let gap = 0, beyond = Infinity; for (const d of [0.0015, 0.004, 0.008, 0.015, 0.025, CRACK]) { const h = down(d); if (h > DEEP) gap = d; else { beyond = h; break; } }
      if (gap && beyond < Infinity) { wide = Math.max(wide, Math.min(CRACK, gap * 1.8) + 0.01); deep = Math.max(deep, beyond, 0); if (reach(x + ox * 0.02, y - Math.max(beyond, 0.01) / 2, z + oz * 0.02, -ox, 0, -oz, 0.05) === Infinity) bare = true; }
      // Earth cut away wider than a crack, over nothing at all, and ground again within a stride.
      if (gap === CRACK && beyond === Infinity && drop === HIGH && reach(x + ox * CRACK, y + 0.02, z + oz * CRACK, 0, -1, 0, 60) === Infinity) for (const d of [0.08, 0.14, 0.22, 0.32, 0.45, 0.55]) { const h = down(d); if (h === Infinity) continue; if (h > 0 && h < DEEP) { open = Math.max(open, d + 0.05); over = Math.max(over, h); } break; }
      // A step: the ground beside is lower, no face closes it, and it is hollow, or one of three looks in under the edge meets nothing.
      const h = down(0.02); if (h === Infinity || h < STEP) continue; const sx = x + ox * 0.02, sy = y - h / 2, sz = z + oz * 0.02; if (reach(sx, sy, sz, -ox, 0, -oz, 0.05) < Infinity) continue;
      if ((h > BANK && reach(sx, sy, sz, -ox, 0, -oz, HOLLOW) === Infinity) || [-0.02, -0.15, -0.5].some((tilt) => reach(sx, sy, sz, -ox, tilt, -oz, 60) === Infinity)) { if (h > DEEP) high = Math.max(high, h); else { deep = Math.max(deep, h); bare = true; } }
    }
    /* The tongue goes that far only if it is under the ground, or over nothing, all along: never a flap lying on something. */
    if (open && !wide) { const y1 = Math.max(over, deep), clear = [0.01, 0.13, 0.25, 0.37, 0.5, 0.63, 0.75, 0.87, 0.99].every((s) => [0.02, 0.08, 0.14, 0.22, 0.32, 0.45, 0.55, open].every((d) => { if (d > open) return true; const h = reach(A[0]! + dx * s + ox * d, A[1]! + dy * s + 0.02, A[2]! + dz * s + oz * d, 0, -1, 0, 3) - 0.02; return h === Infinity || h < y1 + UNDER; })); if (clear) { wide = open; deep = y1; bare = true; } }
    /* A tongue lies where the crack is, not down at the foot of the bank. */ if (high && !wide) { deep = high; bare = true; }
    // A bank under turf: of the bare ground at its foot. Turf that is brown and not green is bare itself.
    if (bare && deep > BANK && TURF.has(parts[e.part]!.mat)) { const o = owner((A[0]! + B[0]!) / 2 + ox * 0.03, (A[1]! + B[1]!) / 2 + 0.02, (A[2]! + B[2]!) / 2 + oz * 0.03), t = (e.a - e.va) * STRIDE + 8, c = parts[e.part]!.vertices; if (o && GROUND.has(parts[o.part]!.mat) && !TURF.has(parts[o.part]!.mat)) low = o; else if (beach >= 0 && c[t]! > c[t + 1]!) low = { part: beach, corner: parts[beach]!.index[0]! }; }
    if ((!deep && !wide) || Math.min(A[1]!, B[1]!) - q.min[1]! < 0.01) continue; deep += UNDER;
    // A kerb that has its face already needs only the tongue. It starts 3 mm in under the edge and its foot hangs 7 mm back, so that it never lies in one plane with a face that closes part of the edge already.
    const top = (p: number[]): number[] => [p[0]! - ox * 0.003, p[1]!, p[2]! - oz * 0.003], foot = (p: number[], out: number): number[] => [p[0]! + ox * out, p[1]! - deep, p[2]! + oz * out], ring = (from: number, nx: number, up: number, nz: number, at: number[]): Corner => ({ from, nx, up, nz, at }), a = low ? low.corner : e.a - e.va, b = low ? low.corner : e.b - e.va, to = low ? low.part : e.part, list = made.get(to) ?? made.set(to, []).get(to)!;
    const face = [ring(a, ox, 0, oz, top(A)), ring(b, ox, 0, oz, top(B)), ring(b, ox, 0, oz, foot(B, -0.007)), ring(a, ox, 0, oz, foot(A, -0.007))], tongue = [ring(a, 0, 1, 0, foot(A, -0.007)), ring(b, 0, 1, 0, foot(B, -0.007)), ring(b, 0, 1, 0, foot(B, wide)), ring(a, 0, 1, 0, foot(A, wide))];
    // Wound to face outwards, whichever way the edge runs.
    const turned = dz * ox - dx * oz > 0; for (const f of [...(bare ? [face] : []), ...(wide ? [tongue] : [])]) list.push(turned ? f : [f[1]!, f[0]!, f[3]!, f[2]!]);
  }
  return [...made].map(([part, list]) => {
    const own = parts[part]!.vertices, vertices = new Uint8Array(list.length * 4 * STRIDE), dv = new DataView(vertices.buffer), index = new Uint32Array(list.length * 6);
    list.forEach((f, i) => { f.forEach((c, k) => { const o = (i * 4 + k) * STRIDE, l = Math.abs(c.nx) + Math.abs(c.up) + Math.abs(c.nz); vertices.set(own.subarray(c.from * STRIDE, (c.from + 1) * STRIDE), o); c.at.forEach((v, j) => dv.setUint16(o + j * 2, Math.min(65535, Math.max(0, Math.round((v - q.min[j]!) / unit[j]!))), true)); let x = c.nx / l, y = c.up / l; const z = c.nz / l; if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; dv.setInt8(o + 6, Math.round(x * 127)); dv.setInt8(o + 7, Math.round(y * 127)); }); const v = i * 4; index.set([v, v + 1, v + 2, v, v + 2, v + 3], i * 6); });
    return { part, vertices, index };
  });
}
/** Sew them on. */
export function hemmed(parts: Part[], list: Hem[]): void {
  for (const h of list) { const p = parts[h.part]!, n = p.vertices.length / STRIDE, vertices = new Uint8Array(p.vertices.length + h.vertices.length), index = new Uint32Array(p.index.length + h.index.length); vertices.set(p.vertices); vertices.set(h.vertices, p.vertices.length); index.set(p.index); h.index.forEach((v, i) => { index[p.index.length + i] = v + n; }); p.vertices = vertices; p.index = index; }
}
