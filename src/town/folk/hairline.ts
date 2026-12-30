// The edge of a head of hair. Cut hair ends there all at once, like a cap; grown hair thins out over a centimetre, and the
// last of it is short and fine and goes its own way. Hairs at the edge are shortened, and others set in the bare skin before them.
import type { BodyHead, File } from "../person.js";
const CELL = 0.006;
const smooth = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
class Grid {
  private readonly at = new Map<number, number[]>(); private key(x: number, y: number, z: number): number { return (Math.floor(x / CELL) + 500) * 1048576 + (Math.floor(y / CELL) + 100) * 1024 + Math.floor(z / CELL) + 500; }
  constructor(private readonly P: ArrayLike<number>, ids: Iterable<number>) { for (const i of ids) { const k = this.key(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!), l = this.at.get(k); if (l) l.push(i); else this.at.set(k, [i]); } }
  /** Everything within a cell and a half or so. */
  near(x: number, y: number, z: number, f: (i: number, d2: number) => void): void { const P = this.P; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const i of this.at.get(this.key(x + a * CELL, y + b * CELL, z + c * CELL)) ?? []) f(i, (P[i * 3]! - x) ** 2 + (P[i * 3 + 1]! - y) ** 2 + (P[i * 3 + 2]! - z) ** 2); }
}
/** `long`: how much of its guides' length each hair has, 0 to 1. `more`: which hair each new one is like, where it stands, and its length. */
export interface Edge { long: Float32Array; more: { like: number; at: [number, number, number]; long: number }[] }
export function edged(f: File<BodyHead>, root: Float32Array, n: number, cropped: boolean, seed0: number): Edge {
  let seed = seed0; const rnd = (): number => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647, long = new Float32Array(n).fill(1), more: Edge["more"] = [], P = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, N = f.at(Int8Array as never, f.head.normal, 1) as Int8Array, e = f.head.eyes[0]!, skin: number[] = [];
  for (const m of f.head.meshes) if (m.name === "face" || m.name === "skin") for (let i = m.first; i < m.first + m.count; i++) if (P[i * 3 + 1]! > e[1] - 0.05) skin.push(i);
  const roots = new Grid(root, Array.from({ length: n }, (_, i) => i)), under = new Grid(P, skin), R = CELL;
  for (let i = 0; i < n; i++) {
    const x = root[i * 3]!, y = root[i * 3 + 1]!, z = root[i * 3 + 2]!; if (y < e[1] - 0.02 || z < e[2] - 0.115) continue; /* the nape is left as it is cut */ let sx = 0, sy = 0, sz = 0, k = 0; roots.near(x, y, z, (j, d2) => { if (d2 < R * R) { sx += root[j * 3]! - x; sy += root[j * 3 + 1]! - y; sz += root[j * 3 + 2]! - z; k++; } });
    if (k < 4) continue; const off = Math.hypot(sx, sy, sz) / k / R, edge = smooth(off, 0.10, 0.36); if (edge <= 0) continue; const o = [-sx, -sy, -sz], l = Math.hypot(sx, sy, sz) || 1; /* A parting is an edge too, but it has hair on its other side. */
    const px = x + (o[0]! / l) * 0.008, py = y + (o[1]! / l) * 0.008, pz = z + (o[2]! / l) * 0.008; let across = 0; roots.near(px, py, pz, (_, d2) => { if (d2 < 0.004 ** 2) across++; }); if (across > 1) continue;
    if (rnd() < edge * 0.75) long[i] = cropped ? 0.35 + 0.5 * rnd() : 0.10 + 0.55 * rnd() ** 1.5;
    const wave = 0.5 + 0.5 * Math.sin(x * 420 + y * 190 + 1.3) * Math.sin(x * 173 - y * 310); for (let c = 0; c < 6; c++) { if (rnd() > edge * (0.25 + 0.75 * wave)) continue;
    const go = 0.0008 + 0.0062 * rnd() ** 1.7, t = (rnd() - 0.5) * 0.004, q: [number, number, number] = [x + (o[0]! / l) * go + t, y + (o[1]! / l) * go + t * 0.5, z + (o[2]! / l) * go]; let best = -1, near = 1; under.near(q[0], q[1], q[2], (j, d2) => { if (d2 < near) { near = d2; best = j; } }); if (best < 0) continue; const nx = N[best * 4]! / 127, ny = N[best * 4 + 1]! / 127, nz = N[best * 4 + 2]! / 127, h = (q[0] - P[best * 3]!) * nx + (q[1] - P[best * 3 + 1]!) * ny + (q[2] - P[best * 3 + 2]!) * nz + 0.0004;
    more.push({ like: i, at: [q[0] - nx * h, q[1] - ny * h, q[2] - nz * h], long: (cropped ? 0.22 + 0.3 * rnd() : 0.045 + 0.10 * rnd()) * (1 - 0.5 * (go / 0.007)) }); }
  }
  return { long, more };
}
/** Is there hair growing under this point, which stands `off` from the skin? High above it, `O` says which way down is: a fringe that juts out over a bare forehead throws blots on it. */
export function haired(root: Float32Array, n: number): (P: ArrayLike<number>, i: number, off: number, O: ArrayLike<number>) => boolean {
  const g = new Grid(root, Array.from({ length: n }, (_, i) => i)); return (P, i, off, O) => { let k = 0; const high = off > 0.009, drop = high ? off : 0, far = (high ? 0.007 : Math.min(0.0115, Math.hypot(0.0035, off + 0.0015))) ** 2; g.near(P[i * 3]! - O[i * 4]! * drop, P[i * 3 + 1]! - O[i * 4 + 1]! * drop, P[i * 3 + 2]! - O[i * 4 + 2]! * drop, (_, d2) => { if (d2 < far) k++; }); return k > 3; };
}
