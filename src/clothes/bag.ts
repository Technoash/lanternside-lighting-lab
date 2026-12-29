// What is carried over the clothes: made here from the shape of the top it is worn on, so it fits every one of them.
// A strap pulled tight lies where a thread round the body would: along the outline of a slanting slice through it, bridging every hollow.
import type { Piece } from "./piece.js"; import { codeOf } from "../arms/kit.js";
type V = [number, number, number]; type P2 = [number, number];
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], less = (a: V, b: V): V => add(a, b, -1), dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mm = (v: number): number => Math.round(Math.min(1, Math.max(0, v / 0.064)) * 255), isArm = (b: number): boolean => (b >= 6 && b <= 8) || (b >= 10 && b <= 12);
/** Which way is out, which way is up, and where: a place on the body to put something. */
interface Spot { o: V; x: V; y: V; z: V }
class Maker {
  at: number[] = []; uv: number[] = []; edge: number[] = []; mat: number[] = []; tris: number[] = []; studs: number[] = []; readonly bones: number[] = []; readonly weights: number[] = []; /** What cloth of the top each corner goes along with as it swings. */ readonly near: number[] = []; readonly share: number[] = []; private readonly rigid = new Map<string, number[]>();
  /** The corners of the trunk: nothing that is carried goes with an arm. */ private readonly trunk: number[];
  constructor(readonly top: Piece) { this.trunk = Array.from({ length: top.mat.length }, (_, i) => i * 3).filter((i) => { let s = 0; for (let j = 0; j < 4; j++) if (isArm(top.bones[(i / 3) * 4 + j]!)) s += top.weights[(i / 3) * 4 + j]!; return s < 100; }); }
  /** A sheet of corners, rows by columns, on what carries it: the cloth under each corner, or for something stiff the cloth under one place. */
  sheet(rows: number, cols: number, f: (r: number, c: number) => { p: V; uv: P2; e?: [number, number, number, number] }, on: V | null, metal = -1, round = false, mat = 0): void {
    const from = this.mat.length; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const q = f(r, c); this.at.push(...q.p); this.uv.push(...q.uv); if (metal >= 0) this.edge.push(Math.round((metal / 32) * 255), 90, 0, 0); else this.edge.push(...(q.e ?? [255, 255, 255, 128])); this.mat.push(metal >= 0 ? 255 : mat); const w = this.carried(on ?? q.p, on !== null); this.bones.push(...w.slice(0, 4)); this.weights.push(...w.slice(4, 8)); this.near.push(...w.slice(8, 12)); this.share.push(...w.slice(12)); }
    const to = metal >= 0 ? this.studs : this.tris; for (let r = 0; r + 1 < rows; r++) for (let c = 0; c < (round ? cols : cols - 1); c++) { const a = from + r * cols + c, b = from + r * cols + ((c + 1) % cols), d = a + cols, e = b + cols; to.push(a, b, e, a, e, d); }
  }
  private carried(p: V, stiff: boolean): number[] {
    const k = p.join(), had = stiff ? this.rigid.get(k) : undefined; if (had) return had; const { at, bones, weights } = this.top, sum = new Float64Array(32); let near = 1e9, i0 = 0; const d2 = (i: number): number => (at[i]! - p[0]) ** 2 + (at[i + 1]! - p[1]) ** 2 + (at[i + 2]! - p[2]) ** 2; for (const i of this.trunk) { const d = d2(i); if (d < near) { near = d; i0 = i / 3; } }
    const wide = (Math.sqrt(near) + 0.012) ** 2; for (const i of this.trunk) { const d = d2(i); if (d > wide) continue; for (let j = 0; j < 4; j++) { const b = bones[(i / 3) * 4 + j]!; if (!isArm(b)) sum[b]! += weights[(i / 3) * 4 + j]! * (1.0001 - d / wide); } }
    const l = [...sum.keys()].sort((a, b) => sum[b]! - sum[a]!).slice(0, 4), all = l.reduce((s, b) => s + sum[b]!, 0) || 1, w = l.map((b) => Math.round((sum[b]! / all) * 255)); w[0]! += 255 - w.reduce((s, v) => s + v, 0); const o = [...l, ...w, ...this.top.near.slice(i0 * 4, i0 * 4 + 4), ...this.top.share.slice(i0 * 4, i0 * 4 + 4)]; if (stiff) this.rigid.set(k, o); return o;
  }
  /** A box with round corners, bulging in front, bent round the body. `seams`: how the stitching runs round its face. */
  box(s: Spot, half: V, r: number, bulge: number, bend: number, on: V, metal = -1, mat = 0): void {
    const N = 13, t = (i: number): number => { const v = (i / (N - 1)) * 2 - 1; return Math.sign(v) * (1 - (1 - Math.abs(v)) ** 1.7); };
    for (const [a, b, c, d] of [[0, 1, 2, 1], [1, 0, 2, -1], [1, 2, 0, 1], [2, 1, 0, -1], [2, 0, 1, 1], [0, 2, 1, -1]] as const) this.sheet(N, N, (i, j) => {
      const q: V = [0, 0, 0]; q[a] = t(j) * half[a]; q[b] = t(i) * half[b]; q[c] = d * half[c]; const in_ = q.map((v, k) => Math.min(half[k]! - r, Math.max(r - half[k]!, v))) as V, g = unit(less(q, in_)), p = add(in_, g, r); if (c === 2 && d > 0) p[2] += bulge * (1 - (p[0] / half[0]) ** 2) * (1 - (p[1] / half[1]) ** 2); const zb = p[2] - (bend > 0 ? (p[0] * p[0]) / (2 * bend) : 0), rim = Math.min(half[a] - Math.abs(q[a]), half[b] - Math.abs(q[b]));
      return { p: [0, 1, 2].map((k) => s.o[k]! + s.x[k]! * p[0] + s.y[k]! * p[1] + s.z[k]! * zb) as V, uv: [q[a] + c * 0.4, q[b] + (d > 0 ? 0 : 0.4)], e: [255, 255, mm(rim), 128] }; }, on, metal, false, mat);
  }
  piece(): Piece {
    const n = this.mat.length, out = new Float32Array(n * 3), key = new Map<string, number>(), weld = Uint16Array.from({ length: n }, (_, i) => { const k = [0, 1, 2].map((j) => Math.round(this.at[i * 3 + j]! * 5e4)).join(); const a = key.get(k); if (a === undefined) key.set(k, i); return a ?? i; }), P = (i: number): V => [this.at[i * 3]!, this.at[i * 3 + 1]!, this.at[i * 3 + 2]!];
    for (const l of [this.tris, this.studs]) for (let t = 0; t < l.length; t += 3) { const [a, b, c] = [l[t]!, l[t + 1]!, l[t + 2]!], g = cross(less(P(b), P(a)), less(P(c), P(a))); for (const i of [a, b, c]) for (let j = 0; j < 3; j++) out[weld[i]! * 3 + j]! += g[j]!; } for (let i = 0; i < n; i++) { const w = weld[i]! * 3, u = unit([out[w]!, out[w + 1]!, out[w + 2]!]); if (w < i * 3) out.set(u, i * 3); } for (let i = 0; i < n; i++) if (weld[i] === i) out.set(unit([out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!]), i * 3);
    const none = new Float32Array(0); return { at: Float32Array.from(this.at), out, uv: Float32Array.from(this.uv), edge: Uint8Array.from(this.edge), mat: Uint8Array.from(this.mat), bones: Uint8Array.from(this.bones), weights: Uint8Array.from(this.weights), near: Uint16Array.from(this.near), share: Uint8Array.from(this.share), weld, tris: Uint16Array.from(this.tris), studs: Uint16Array.from(this.studs), rays: Uint16Array.from(this.tris), far: new Uint16Array(0), netAt: none, netOut: none, netBones: new Uint8Array(0), netWeights: new Uint8Array(0), slack: none, links: none };
  }
}
/** The slice through the trunk's cloth by a plane, and round it the shortest closed line: points at even steps, each with the way out. */
function round(top: Piece, o: V, n: V, x: V, y: V, step: number): { p: V; out: V }[] {
  const pts: P2[] = [], { at, tris, bones, weights } = top, arm = (i: number): number => [0, 1, 2, 3].reduce((s, j) => s + (isArm(bones[i * 4 + j]!) ? weights[i * 4 + j]! / 255 : 0), 0);
  for (let t = 0; t < tris.length; t += 3) { const v = [tris[t]!, tris[t + 1]!, tris[t + 2]!]; if (v.some((i) => arm(i) > 0.6)) continue; const p = v.map((i) => less([at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!], o)), d = p.map((q) => dot(q, n)); for (let e = 0; e < 3; e++) { const a = d[e]!, b = d[(e + 1) % 3]!; if (a > 0 === b > 0) continue; const k = a / (a - b), q = add(p[e]!, less(p[(e + 1) % 3]!, p[e]!), k); pts.push([dot(q, x), dot(q, y)]); } }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), half = (l: P2[]): P2[] => { const h: P2[] = []; for (const p of l) { while (h.length > 1 && turn(h[h.length - 2]!, h[h.length - 1]!, p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }, hull = [...half(pts), ...half([...pts].reverse())]; if (hull.length < 3) return [];
  let all = 0; const far = hull.map((p, i) => { const q = hull[(i + 1) % hull.length]!; all += Math.hypot(q[0] - p[0], q[1] - p[1]); return all; }), K = Math.max(24, Math.round(all / step)), line = Array.from({ length: K }, (_, k): P2 => { const d = (k / K) * all; let i = 0; while (far[i]! < d) i++; const a = hull[i]!, b = hull[(i + 1) % hull.length]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, g = 1 - (far[i]! - d) / l; return [a[0] + (b[0] - a[0]) * g, a[1] + (b[1] - a[1]) * g]; });
  return line.map((p, k) => { const a = line[(k + K - 1) % K]!, b = line[(k + 1) % K]!; return { p: add(add(o, x, p[0]), y, p[1]), out: unit(add([x[0] * (b[1] - a[1]), x[1] * (b[1] - a[1]), x[2] * (b[1] - a[1])], y, a[0] - b[0])) }; });
}
/** A point of a strap: where, which way is out, and which way it is wide. */
interface Lie { p: V; out: V; side: V }
const mean = (l: Lie[]): number => l.reduce((s, q) => s + q.p[2], 0) / (l.length || 1);
/** Webbing along a line, so wide, lying so far off. */
function strap(m: Maker, line: Lie[], wide: number, off: number, pad = 1): void {
  const w = wide / 2, row: P2[] = [[-w + 0.001, -0.0004], [-w, 0.0005], [-w + 0.0012, 0.0013], [0, 0.0015], [w - 0.0012, 0.0013], [w, 0.0005], [w - 0.001, -0.0004]], K = line.length; let far = 0;
  m.sheet(K, row.length, (r, c) => { const q = line[r]!; if (c === 0 && r > 0) far += Math.hypot(...less(q.p, line[r - 1]!.p)); const [a, up] = row[c]!; return { p: add(add(q.p, q.side, a), q.out, off + up * pad), uv: [a, far], e: [mm(w - Math.abs(a)), 255, 255, 128] }; }, null, -1, false, 0);
}
/** The outermost cloth towards one side at one height: a place to lay something flat against. */
function spot(top: Piece, turn: number, y: number, lean = 0): Spot {
  const z: V = [Math.sin(turn), 0, Math.cos(turn)], c: V = [0, y, 0.03]; let far = 0; for (let i = 0; i < top.at.length; i += 3) { const p: V = [top.at[i]!, top.at[i + 1]!, top.at[i + 2]!], d = less(p, c), k = dot(d, z); if (Math.abs(d[1]) < 0.045 && k > 0 && Math.abs(dot(d, [z[2], 0, -z[0]])) < 0.03) far = Math.max(far, k); }
  const x0: V = [z[2], 0, -z[0]], y0: V = [0, 1, 0], s = Math.sin(lean), k = Math.cos(lean); return { o: add(c, z, far), x: add([x0[0] * k, 0, x0[2] * k], y0, s), y: add([-x0[0] * s, 0, -x0[2] * s], y0, k), z };
}
/** A small flat bag on the front of one hip, its strap over the other shoulder. */
export function pouch(top: Piece): Piece {
  const m = new Maker(top), a: V = [0.086, 1.33, 0.02], s = spot(top, -0.62, 1.035, -0.10), at = add(s.o, s.z, 0.019), box = { ...s, o: at }, ring = (k: number): V => add(add(add(at, s.x, k * 0.070), s.y, 0.060), s.z, k < 0 ? -0.020 : -0.010), ends = [ring(1), ring(-1)] as const;
  // The strap: seen from in front a straight line from a ring to the shoulder, and from behind another to the other ring. The two meet on top of the shoulder.
  for (let i = 0, y = 0; i < top.at.length; i += 3) if (Math.abs(top.at[i]! - a[0]) < 0.006 && top.at[i + 1]! > y) { y = top.at[i + 1]!; a[1] = y; a[2] = top.at[i + 2]!; }
  const part = (e: V, front: boolean): Lie[] => { const y = unit([a[0] - e[0], a[1] - e[1], 0]), n = unit(cross(y, [0, 0, 1])), all = round(top, a, n, [0, 0, 1], y, 0.008), K = all.length, near = (p: V): number => all.reduce((b, q, i) => (Math.hypot(...less(q.p, p)) < Math.hypot(...less(all[b]!.p, p)) ? i : b), 0), i0 = near(e), i1 = near(a), way = (w: number): Lie[] => { const l: Lie[] = []; for (let i = i0; i !== i1; i = (i + w + K) % K) l.push({ ...all[i]!, side: n }); return l; }, l = [way(1), way(-1)].sort((p, q) => (front ? 1 : -1) * (mean(q) - mean(p)))[0]!; l.splice(0, 2, { ...l[0]!, p: add(e, s.z, 0.003) }); return l; };
  const line = [...part(ends[0], true), ...part(ends[1], false).reverse()], turn = line.map((_, i): V => { const o: V = [0, 0, 0]; for (let d = -5; d <= 5; d++) { const q = line[Math.min(line.length - 1, Math.max(0, i + d))]!.side; for (let k = 0; k < 3; k++) o[k]! += q[k]!; } return unit(o); }); line.forEach((q, i) => (q.side = turn[i]!));
  strap(m, line, 0.018, 0.0026); m.box(box, [0.082, 0.058, 0.0165], 0.0125, 0.005, 0.24, s.o); m.box({ ...s, o: add(add(at, s.z, 0.0165), s.y, -0.011) }, [0.068, 0.036, 0.0075], 0.006, 0.0035, 0.24, s.o, -1, 3);
  // The zip over the pocket, its puller, and a ring at each upper corner for the strap.
  m.box({ ...s, o: add(add(at, s.z, 0.0185), s.y, 0.0375) }, [0.066, 0.0036, 0.0022], 0.0015, 0, 0.24, s.o, codeOf("dark")); m.box({ ...s, o: add(add(add(at, s.z, 0.0185), s.y, 0.029), s.x, 0.046) }, [0.0032, 0.0095, 0.0014], 0.0011, 0, 0, s.o, codeOf("raw"));
  for (const c of ends) { const R = 0.0095; m.sheet(17, 8, (i, j) => { const u = (i / 16) * 2 * Math.PI, v = -(j / 8) * 2 * Math.PI, r = R + Math.cos(v) * 0.0013; return { p: add(add(add(c, s.x, Math.cos(u) * r), s.y, Math.sin(u) * r), s.z, Math.sin(v) * 0.0013), uv: [0, 0] }; }, s.o, codeOf("raw"), true); }
  return m.piece();
}
/** From the edge of a collar out over the shoulder or the back, and down, one way round the neck. */
function down(top: Piece, turn: number, step: number): { p: V; out: V }[] {
  const x: V = [Math.sin(turn), 0, Math.cos(turn)], l = round(top, [0, 1.2, 0.005], [x[2], 0, -x[0]], x, [0, 1, 0], step), K = l.length; let i0 = 0, best = -9; l.forEach((q, i) => { const far = q.p[0] * x[0] + (q.p[2] - 0.005) * x[2]; if (far > 0.03 && q.p[1] > best) { best = q.p[1]; i0 = i; } });
  const far = (i: number): number => { const q = l[(i + K) % K]!.p; return q[0] * x[0] + q[2] * x[2]; }, way = far(i0 + 3) > far(i0 - 3) ? 1 : -1; return Array.from({ length: Math.min(K, 60) }, (_, i) => l[(i0 + way * i + K * 60) % K]!);
}
/** A hood lying down: a soft roll round the neck that widens behind into a bag on the shoulder blades. Its cords hang in front. */
export function hood(top: Piece): Piece {
  const m = new Maker(top), N = 57, M = 22, step = 0.006, wrap = 2.55, hot = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rows = Array.from({ length: N }, (_, i) => { const a = ((i / (N - 1)) * 2 - 1) * wrap, turn = Math.PI + a, w = 0.10 + 0.90 * hot(2.3, 0.15, Math.abs(a)) ** 1.25, end = hot(wrap, wrap - 0.35, Math.abs(a)); return { a, w, end, turn, path: down(top, turn, step) }; });
  const grid = rows.map(({ a, w, end, turn, path }) => { const x: V = [Math.sin(turn), 0, Math.cos(turn)], long_ = (0.030 + 0.135 * w) / step, t = (0.007 + 0.025 * w) * (0.35 + 0.65 * end); return Array.from({ length: M }, (_, k): V => {
    // First up out of the neck and over the roll, then down the back.
    if (k < 6) { const g = (k / 6) * Math.PI * 0.75 - Math.PI * 0.35, r = 0.4 * t + 0.006, c = add(add(path[0]!.p, x, 0.4 * t - 0.001), [0, 1, 0], 0.006 + 0.016 * w * end); return add(add(c, x, -Math.cos(g) * r), [0, 1, 0], Math.sin(g) * r * 1.25); }
    const s = (k - 6) / (M - 7), d = Math.min(path.length - 1.001, s * long_), i = Math.floor(d), q = path[i]!, n = path[i + 1]!, f = d - i, p = add(q.p, less(n.p, q.p), f), fold = 0.0035 * w * Math.sin(s * 11 + 1.4 * Math.cos(a * 2) + a * 0.7) * hot(0, 0.2, s) * hot(1, 0.8, s); return add(p, unit(add(q.out, [0, 1, 0], 0.5 * (1 - s))), 0.0015 + t * (Math.sqrt(Math.max(0, 1 - s ** 3)) * (0.85 + 0.35 * Math.sin(s * Math.PI))) + fold); }); });
  // What lies on what is not even: neighbours smooth one another.
  for (let r = 0; r < 4; r++) { const was = grid.map((q) => q.map((p) => [...p] as V)); for (let i = 1; i < N - 1; i++) for (let k = 0; k < M; k++) for (let j = 0; j < 3; j++) grid[i]![k]![j] = 0.5 * was[i]![k]![j]! + 0.25 * (was[i - 1]![k]![j]! + was[i + 1]![k]![j]!); }
  m.sheet(N, M, (i, k) => ({ p: grid[i]![k]!, uv: [k * 0.012 + 0.2, i * 0.011], e: [mm(k < 5 ? 0.02 + 0.004 * k : 0.05), 255, i === (N - 1) / 2 ? 0 : mm(Math.abs(i - (N - 1) / 2) * 0.011), 128] }), null);
  for (const k of [1, -1]) { const path = down(top, k * 0.50, 0.006).slice(3, k > 0 ? 31 : 27).map((q) => ({ ...q, side: unit(cross([0, 1, 0], q.out)) })); strap(m, path, 0.0060, 0.0085, 2.5); const e = path[path.length - 1]!; m.box({ o: add(e.p, e.out, 0.0105), x: e.side, y: unit(cross(e.out, e.side)), z: e.out }, [0.0030, 0.0085, 0.0024], 0.0016, 0, 0, e.p, codeOf("raw")); }
  return m.piece();
}
/** A plain backpack: a round-cornered bag with a pocket, and two straps over the shoulders and back under the arms. */
export function backpack(top: Piece): Piece {
  const m = new Maker(top), s = spot(top, Math.PI, 1.20), tall = 0.205, wide = 0.135, thick = 0.060, at = add(s.o, s.z, thick - 0.016), box = { ...s, o: at }; m.box(box, [wide, tall, thick], 0.040, 0.012, 0, s.o); m.box({ ...s, o: add(add(at, s.z, thick), s.y, -0.075) }, [0.108, 0.095, 0.020], 0.015, 0.007, 0, s.o, -1, 3);
  m.box({ ...s, o: add(add(at, s.z, thick + 0.021), s.y, 0.0) }, [0.088, 0.0036, 0.0045], 0.0015, 0, 0, s.o, codeOf("dark")); m.box({ ...s, o: add(add(at, s.z, thick + 0.006), s.y, 0.112) }, [0.100, 0.0036, 0.0045], 0.0015, 0, 0, s.o, codeOf("dark"));
  for (const k of [1, -1]) {
    const X = 0.098 * k, all = round(top, [X, 1.2, 0.02], [1, 0, 0], [0, 0, 1], [0, 1, 0], 0.010), K = all.length, near = (p: V): number => all.reduce((b, q, i) => (Math.hypot(...less(q.p, p)) < Math.hypot(...less(all[b]!.p, p)) ? i : b), 0), i0 = near([X, 1.36, -0.09]), i1 = near([X, 1.17, 0.16]), up = near([X, 1.5, 0.02]), w = (up - i0 + K) % K < (i1 - i0 + K) % K ? 1 : -1, line: Lie[] = []; for (let i = i0; i !== i1; i = (i + w + K) % K) line.push({ ...all[i]!, side: [1, 0, 0] }); line.unshift({ p: [X * 0.75, 1.375, s.o[2] + 0.004], out: line[0]!.out, side: [1, 0, 0] });
    // From there round the side to the foot of the bag.
    const a = line[line.length - 1]!.p, b: V = [0.112 * k, 1.045, s.o[2] + 0.008], c: V = [0.02 * k, (a[1] + b[1]) / 2, 0.02], n = unit(cross(less(a, c), less(b, c))), x = unit(less(a, c)), y = cross(n, x), side = round(top, c, n, x, y, 0.010), J = side.length, close = (p: V): number => side.reduce((q, z, i) => (Math.hypot(...less(z.p, p)) < Math.hypot(...less(side[q]!.p, p)) ? i : q), 0), j0 = close(a), j1 = close(b), arc = (v: number): Lie[] => { const l: Lie[] = []; for (let i = j0; i !== j1; i = (i + v + J) % J) l.push({ ...side[i]!, side: unit(cross(side[i]!.out, unit(less(side[(i + v + J) % J]!.p, side[i]!.p)))) }); return l; }, round_ = [arc(1), arc(-1)].sort((p, q) => q.reduce((z, e) => z + Math.abs(e.p[0]), 0) / q.length - p.reduce((z, e) => z + Math.abs(e.p[0]), 0) / p.length)[0]!;
    const flip = round_.length && round_[0]!.side[0] < 0 ? -1 : 1; for (const q of round_.slice(2)) line.push({ ...q, side: [q.side[0] * flip, q.side[1] * flip, q.side[2] * flip] }); line.push({ ...line[line.length - 1]!, p: b });
    for (let r = 0; r < 16; r++) { const was = line.map((q) => ({ ...q })); for (let i = 1; i < line.length - 1; i++) { line[i]!.side = unit([0, 1, 2].map((j) => was[i - 1]!.side[j]! + 2 * was[i]!.side[j]! + was[i + 1]!.side[j]!) as V); line[i]!.out = unit([0, 1, 2].map((j) => was[i - 1]!.out[j]! + 2 * was[i]!.out[j]! + was[i + 1]!.out[j]!) as V); line[i]!.p = [0, 1, 2].map((j) => (was[i - 1]!.p[j]! + 2 * was[i]!.p[j]! + was[i + 1]!.p[j]!) / 4) as V; } } strap(m, line, 0.044, 0.0065, 4);
  }
  return m.piece();
}
/** Each by its name in looks.ts. */
export const bags: Record<string, (top: Piece) => Piece> = { pouch, hood, backpack };
