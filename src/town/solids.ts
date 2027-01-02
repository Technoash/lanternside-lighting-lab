// What a body meets of the street furniture and the trees. Each kind of thing is measured once, from its own shape, over the
// height of a person: a lamp is as thick as its post, a tree as its trunk, a table is its top and what stands round it.
// Leaves stop nobody, except a hedge's.
import * as THREE from "three";
import type { Built, Part } from "./types.js";
/** One upright piece of something, in its own frame: a post (`r`) or a box. `top` is its own; while it is measured, TALL stands for whatever goes on up past a head. */
export interface Shape { x: number; z: number; hx: number; hz: number; r: number; top: number }
export interface Solid { x: number; z: number; y: number; top: number; /** Its turn, as a cosine and a sine. */ c: number; s: number; hx: number; hz: number; r: number; /** How far it reaches from its middle. */ far: number; /** Too narrow for a camera to mind. */ thin: boolean; mat: string }
const TALL = 99;
const SOFT = /foliage|leaves|frond/, HEAD = 1.75, SIZE = 3;
interface Cell { lo: number; hi: number; tall: boolean; x0: number; x1: number; z0: number; z1: number; done: boolean }

/** Measure one kind of thing. */
export function shapesOf(name: string, parts: Part[], q: Built["quant"], scale = 1): Shape[] {
  const high = q.min[1]! + q.size[1]!, cx = q.min[0]! + q.size[0]! / 2, cz = q.min[2]! + q.size[2]! / 2, hedge = /hedge/.test(name); if (high * scale < 0.2 || name.startsWith("esc.") /* walked on, not round: app/escalators.ts has what is solid of it */) return [];
  if (/shrub|grass/.test(name)) return /shrub/.test(name) && high * scale > 1.1 ? [{ x: cx, z: cz, hx: 0, hz: 0, r: Math.min(q.size[0]!, q.size[2]!) * 0.28, top: high * 0.7 }] : [];
  if (hedge) return [{ x: cx, z: cz, hx: q.size[0]! * 0.46, hz: q.size[2]! * 0.42, r: 0, top: high > HEAD ? high : high * 0.92 }];
  const tree = high > 2.8 && parts.some((p) => SOFT.test(p.mat)), hard = parts.filter((p) => !SOFT.test(p.mat)), from = tree ? 0.3 : 0.12, to = tree ? 1.5 : HEAD;
  for (let wide = 0.05; ; wide *= 1.7) {
    const cells = new Map<number, Cell>(), key = (i: number, j: number): number => (i + 2048) * 4096 + j + 2048;
    const put = (x: number, y: number, z: number): void => { if (y < from || y > to + 0.2) return; const k = key(Math.floor(x / wide), Math.floor(z / wide)); let c = cells.get(k); if (!c) cells.set(k, (c = { lo: 9, hi: 0, tall: false, x0: x, x1: x, z0: z, z1: z, done: false })); if (y > to - 0.1) c.tall = true; if (y > to) return; c.lo = Math.min(c.lo, y); c.hi = Math.max(c.hi, y); c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.z0 = Math.min(c.z0, z); c.z1 = Math.max(c.z1, z); };
    for (const p of hard) {
      const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.length >> 1), at = (v: number, k: number): number => q.min[k]! + (u[v * 8 + k]! / 65535) * q.size[k]!, a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
      for (let t = 0; t < p.index.length; t += 3) {
        let v = [p.index[t]!, p.index[t + 1]!, p.index[t + 2]!]; const ys = v.map((i) => at(i, 1)); if (Math.max(...ys) < from || Math.min(...ys) > to + 0.2) continue;
        // Points all over it, in rows along its shortest side, so that a long thin face takes few.
        const long = (i: number, j: number): number => Math.hypot(at(i, 0) - at(j, 0), at(i, 1) - at(j, 1), at(i, 2) - at(j, 2)), e = [long(v[1]!, v[2]!), long(v[2]!, v[0]!), long(v[0]!, v[1]!)], s = e.indexOf(Math.min(...e)); v = [v[s]!, v[(s + 1) % 3]!, v[(s + 2) % 3]!];
        for (let k = 0; k < 3; k++) { a[k] = at(v[0]!, k); b[k] = at(v[1]!, k); c[k] = at(v[2]!, k); } const rows = Math.min(400, Math.ceil(Math.max(...e) / (wide * 0.7))), across = Math.ceil(Math.min(...e) / (wide * 0.7));
        for (let i = 0; i <= rows; i++) { const f = i / rows, y0 = a[1]! + (b[1]! - a[1]!) * f, y1 = a[1]! + (c[1]! - a[1]!) * f; if (Math.max(y0, y1) < from || Math.min(y0, y1) > to + 0.2) continue; for (let j = 0; j <= across; j++) { const g = across ? j / across : 0; put(a[0]! + (b[0]! - a[0]! + (c[0]! - b[0]!) * g) * f, y0 + (y1 - y0) * g, a[2]! + (b[2]! - a[2]! + (c[2]! - b[2]!) * g) * f); } }
      }
    }
    // What only hangs overhead is walked under.
    for (const [k, c] of cells) if (c.lo > 1.45) cells.delete(k);
    const out: Shape[] = [], get = (i: number, j: number): Cell | undefined => { const c = cells.get(key(i, j)); return c && !c.done ? c : undefined; };
    const seen = new Set<number>(); for (const k0 of [...cells.keys()].sort((a, b) => a - b)) {
      if (seen.has(k0)) continue; const group = [k0]; seen.add(k0); for (let n = 0; n < group.length; n++) { const i = Math.floor(group[n]! / 4096), j = group[n]! % 4096; for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { const k = (i + di) * 4096 + j + dj; if (cells.has(k) && !seen.has(k)) { seen.add(k); group.push(k); } } }
      const all = group.map((k) => cells.get(k)!), x0 = Math.min(...all.map((c) => c.x0)), x1 = Math.max(...all.map((c) => c.x1)), z0 = Math.min(...all.map((c) => c.z0)), z1 = Math.max(...all.map((c) => c.z1)), w = x1 - x0, d = z1 - z0, big = Math.max(w, d), small = Math.min(w, d), tops = all.map((c) => (c.tall ? TALL : c.hi)), top = Math.max(...tops), even = tops.every((t) => Math.abs(t - top) < 0.25);
      // Rows with nothing past either end of them are the outline; a thing's inside counts as part of it.
      const span = new Map<number, [number, number]>(); for (const k of group) { const i = Math.floor(k / 4096), j = k % 4096, s = span.get(i); if (s) { s[0] = Math.min(s[0], j); s[1] = Math.max(s[1], j); } else span.set(i, [j, j]); } let full = 0; for (const [a, b] of span.values()) full += (b - a + 1) * wide * wide; full /= (w + wide) * (d + wide);
      if (tree || big < 0.3 && small > big * 0.45 || (even && big < 1.5 && small > big * 0.85 && full < 0.86)) { out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: 0, hz: 0, r: tree ? small / 2 : (w + d) / 4, top: tree ? TALL : top }); continue; }
      if (even && full > 0.86) { out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: w / 2, hz: d / 2, r: 0, top }); continue; }
      // Anything else is cut into boxes of about one height, the biggest first come.
      for (const k of group) {
        const i = Math.floor(k / 4096) - 2048, j = (k % 4096) - 2048, c0 = get(i, j); if (!c0) continue; const t0 = c0.tall ? TALL : c0.hi, like = (a: number, b: number): boolean => { const c = get(a, b); return c !== undefined && Math.abs((c.tall ? TALL : c.hi) - t0) < 0.15; }; let best: [number, number] = [1, 1];
        for (const first of [0, 1]) { let m = 1, n = 1; const row = (a: number): boolean => { for (let y = 0; y < n; y++) if (!like(i + a, j + y)) return false; return true; }, col = (b: number): boolean => { for (let x = 0; x < m; x++) if (!like(i + x, j + b)) return false; return true; }; if (first) { while (col(n)) n++; while (row(m)) m++; } else { while (row(m)) m++; while (col(n)) n++; } if (m * n > best[0] * best[1]) best = [m, n]; }
        let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, t = 0; for (let x = 0; x < best[0]; x++) for (let y = 0; y < best[1]; y++) { const c = get(i + x, j + y)!; c.done = true; a0 = Math.min(a0, c.x0); a1 = Math.max(a1, c.x1); b0 = Math.min(b0, c.z0); b1 = Math.max(b1, c.z1); t = Math.max(t, c.tall ? TALL : c.hi); }
        out.push({ x: (a0 + a1) / 2, z: (b0 + b1) / 2, hx: Math.max(0.01, (a1 - a0) / 2), hz: Math.max(0.01, (b1 - b0) / 2), r: 0, top: t });
      }
    }
    if (out.length <= 14 || wide > 0.4) return out.filter((s) => s.top * scale > 0.2).map((s) => (s.top === TALL ? { ...s, top: high } : s)) /* and no higher than it is: there may be another floor over it */;
  }
}

/** Every one of them that has been set down, by where it stands. */
export class Solids {
  private readonly cells = new Map<number, Solid[]>(); count = 0;
  private key(i: number, j: number): number { return (i + 4096) * 8192 + j + 4096; }
  add(shapes: Shape[], mat: string, x: number, y: number, z: number, yaw: number, k: number): Solid[] {
    const c = Math.cos(yaw), s = Math.sin(yaw), made: Solid[] = [];
    for (const a of shapes) { const far = (a.r || Math.hypot(a.hx, a.hz)) * k, q: Solid = { x: x + (a.x * c + a.z * s) * k, z: z + (-a.x * s + a.z * c) * k, y, top: y + a.top * k, c, s, hx: a.hx * k, hz: a.hz * k, r: a.r * k, far, thin: Math.max(a.r, a.hx, a.hz) * k < 0.5, mat }; this.count++; made.push(q); for (let i = Math.floor((q.x - far) / SIZE); i <= Math.floor((q.x + far) / SIZE); i++) for (let j = Math.floor((q.z - far) / SIZE); j <= Math.floor((q.z + far) / SIZE); j++) { const n = this.key(i, j), l = this.cells.get(n); if (l) l.push(q); else this.cells.set(n, [q]); } } return made;
  }
  private readonly found: Solid[] = [];
  /** Whatever may be within `r` of a place. The list is used again by the next to ask. */
  near(x: number, z: number, r: number): readonly Solid[] { const out = this.found; out.length = 0; for (let i = Math.floor((x - r) / SIZE); i <= Math.floor((x + r) / SIZE); i++) for (let j = Math.floor((z - r) / SIZE); j <= Math.floor((z + r) / SIZE); j++) for (const s of this.cells.get(this.key(i, j)) ?? []) if (Math.abs(s.x - x) < r + s.far && Math.abs(s.z - z) < r + s.far && !out.includes(s)) out.push(s); return out; }
  /** How far a place is from the side of one: less than nothing inside it. */
  static gap(q: Solid, x: number, z: number): number { const dx = x - q.x, dz = z - q.z; if (q.r) return Math.hypot(dx, dz) - q.r; const a = Math.abs(dx * q.c - dz * q.s) - q.hx, b = Math.abs(dx * q.s + dz * q.c) - q.hz; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); }
  /** The shortest way out from one, on the ground. */
  static out(q: Solid, x: number, z: number, n: THREE.Vector3): THREE.Vector3 { const dx = x - q.x, dz = z - q.z; if (q.r) { const l = Math.hypot(dx, dz); return l > 1e-5 ? n.set(dx / l, 0, dz / l) : n.set(1, 0, 0); } const X = dx * q.c - dz * q.s, Z = dx * q.s + dz * q.c, a = Math.abs(X) - q.hx, b = Math.abs(Z) - q.hz; let u = a > 0 || (b <= 0 && a > b) ? Math.sign(X) * (a > 0 ? a : 1) : 0, w = b > 0 || (a <= 0 && b >= a) ? Math.sign(Z) * (b > 0 ? b : 1) : 0; const l = Math.hypot(u, w) || 1; u /= l; w /= l; return n.set(u * q.c + w * q.s, 0, -u * q.s + w * q.c); }
  /** The top of whatever is under a point, for standing on. */
  under(x: number, z: number, from: number, reach: number): Solid | null { let best: Solid | null = null; for (const q of this.cells.get(this.key(Math.floor(x / SIZE), Math.floor(z / SIZE))) ?? []) if (q.top <= from && q.top >= from - reach && (!best || q.top > best.top) && Solids.gap(q, x, z) < 0) best = q; return best; }
  /** The first side a ray comes to from outside. A body's rays start above its shins, so what would only catch those is taken as higher than it is; a camera (`eye`) goes past anything thin. */
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number, eye: boolean, low = LOW): { distance: number; normal: THREE.Vector3; mat: string } | null {
    let best = far, hit: Solid | null = null, nx = 0, ny = 0, nz = 0, i = Math.floor(o.x / SIZE), j = Math.floor(o.z / SIZE); const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, wi = Math.abs(d.x) > 1e-9 ? SIZE / Math.abs(d.x) : 1e9, wj = Math.abs(d.z) > 1e-9 ? SIZE / Math.abs(d.z) : 1e9; let ti = wi < 1e9 ? ((i + (si > 0 ? 1 : 0)) * SIZE - o.x) / d.x : 1e9, tj = wj < 1e9 ? ((j + (sj > 0 ? 1 : 0)) * SIZE - o.z) / d.z : 1e9;
    for (let t = 0; t <= best; ) {
      for (const q of this.cells.get(this.key(i, j)) ?? []) {
        if (eye && q.thin) continue; const top = eye ? q.top : Math.max(q.top, q.y + low), px = o.x - q.x, pz = o.z - q.z; if (o.y > top && d.y >= 0) continue;
        if (q.r) {
          const a = d.x * d.x + d.z * d.z, b = px * d.x + pz * d.z, c = px * px + pz * pz - q.r * q.r; if (a > 1e-9 && c > 0) { const h = b * b - a * c; if (b >= 0 || h <= 0) continue; const u = (-b - Math.sqrt(h)) / a, y = o.y + d.y * u; if (u < best && y <= top && y >= q.y - 0.3) { best = u; hit = q; nx = (px + d.x * u) / q.r; nz = (pz + d.z * u) / q.r; ny = 0; continue; } }
          if (d.y < 0 && o.y > top) { const u = (top - o.y) / d.y; if (u < best && Math.hypot(px + d.x * u, pz + d.z * u) < q.r) { best = u; hit = q; nx = nz = 0; ny = 1; } } continue;
        }
        const x = px * q.c - pz * q.s, z = px * q.s + pz * q.c, vx = d.x * q.c - d.z * q.s, vz = d.x * q.s + d.z * q.c; let a = -1e9, e = 1e9, axis = 0;
        for (let k = 0; k < 3; k++) { const p = k === 0 ? x : k === 1 ? o.y : z, v = k === 0 ? vx : k === 1 ? d.y : vz, lo = k === 0 ? -q.hx : k === 1 ? q.y - 0.3 : -q.hz, hi = k === 0 ? q.hx : k === 1 ? top : q.hz; if (Math.abs(v) < 1e-7) { if (p < lo || p > hi) a = 1e9; continue; } const t0 = (lo - p) / v, t1 = (hi - p) / v, near = Math.min(t0, t1); if (near > a) { a = near; axis = k; } e = Math.min(e, Math.max(t0, t1)); }
        if (a < 0 || a > e || a >= best) continue; best = a; hit = q; const lx = axis === 0 ? -Math.sign(vx) : 0, lz = axis === 2 ? -Math.sign(vz) : 0; nx = lx * q.c + lz * q.s; nz = -lx * q.s + lz * q.c; ny = axis === 1 ? -Math.sign(d.y) : 0;
      }
      if (ti < tj) { t = ti; ti += wi; i += si; } else { t = tj; tj += wj; j += sj; } if (t >= 1e9) break;
    }
    return hit ? { distance: best, normal: new THREE.Vector3(nx, ny, nz), mat: hit.mat } : null;
  }
}
const LOW = 0.6;
/** From the middle of somebody in the air to what is in front of them: a knee comes up ahead, and the shin swings out after it. */ export const KNEES = 0.52;
