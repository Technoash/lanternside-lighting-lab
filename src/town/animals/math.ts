// The sums a body is posed with. A place is three numbers and a turn is nine (its three axes, one after another), in plain
// arrays that are written over and never made anew: two hundred bodies a frame would keep the rubbish collector busy.
export type V3 = Float64Array; export type M3 = Float64Array;
export const v3 = (x = 0, y = 0, z = 0): V3 => Float64Array.of(x, y, z), m3 = (): M3 => Float64Array.of(1, 0, 0, 0, 1, 0, 0, 0, 1);
export const TAU = Math.PI * 2;
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x), mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const ease = (x: number): number => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }, ramp = (a: number, b: number, x: number): number => ease((x - a) / (b - a));
export const wrap = (a: number): number => a - TAU * Math.round(a / TAU), frac = (x: number): number => x - Math.floor(x), half = (x: number): number => x - Math.round(x);
/** How far to go toward something this step, to be most of the way there after `s` seconds. */
export const toward = (dt: number, s: number): number => 1 - Math.exp(-dt / Math.max(1e-4, s));
/** Numbers from a seed: the same start gives the same day. */
export const dice = (seed: number): (() => number) => { let s = (Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
export const set = (o: V3, x: number, y: number, z: number): V3 => { o[0] = x; o[1] = y; o[2] = z; return o; };
export const copy = (o: Float64Array, a: ArrayLike<number>): Float64Array => { for (let i = 0; i < o.length; i++) o[i] = a[i]!; return o; };
export const sub = (o: V3, a: V3, b: V3): V3 => set(o, a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!), add = (o: V3, a: V3, b: V3, k = 1): V3 => set(o, a[0]! + b[0]! * k, a[1]! + b[1]! * k, a[2]! + b[2]! * k), lerp3 = (o: V3, a: V3, b: V3, t: number): V3 => set(o, a[0]! + (b[0]! - a[0]!) * t, a[1]! + (b[1]! - a[1]!) * t, a[2]! + (b[2]! - a[2]!) * t);
export const dot = (a: V3, b: V3): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, len = (a: V3): number => Math.sqrt(dot(a, a)), gap = (a: V3, b: V3): number => { const x = a[0]! - b[0]!, y = a[1]! - b[1]!, z = a[2]! - b[2]!; return Math.sqrt(x * x + y * y + z * z); };
export const cross = (o: V3, a: V3, b: V3): V3 => { const x = a[1]! * b[2]! - a[2]! * b[1]!, y = a[2]! * b[0]! - a[0]! * b[2]!, z = a[0]! * b[1]! - a[1]! * b[0]!; return set(o, x, y, z); };
export const unit = (o: V3): V3 => { const l = len(o) || 1; o[0]! /= l; o[1]! /= l; o[2]! /= l; return o; };
/** A place in a body's own frame, out in the world. */
export const at = (o: V3, p: V3, r: M3, x: number, y: number, z: number): V3 => set(o, p[0]! + r[0]! * x + r[3]! * y + r[6]! * z, p[1]! + r[1]! * x + r[4]! * y + r[7]! * z, p[2]! + r[2]! * x + r[5]! * y + r[8]! * z);
export const turned = (o: V3, r: M3, x: number, y: number, z: number): V3 => set(o, r[0]! * x + r[3]! * y + r[6]! * z, r[1]! * x + r[4]! * y + r[7]! * z, r[2]! * x + r[5]! * y + r[8]! * z);
export const inside = (o: V3, r: M3, v: V3): V3 => { const x = v[0]!, y = v[1]!, z = v[2]!; return set(o, r[0]! * x + r[1]! * y + r[2]! * z, r[3]! * x + r[4]! * y + r[5]! * z, r[6]! * x + r[7]! * y + r[8]! * z); };
const T = new Float64Array(9);
export const mul = (o: M3, a: M3, b: M3): M3 => { for (let c = 0; c < 3; c++) { const x = b[c * 3]!, y = b[c * 3 + 1]!, z = b[c * 3 + 2]!; T[c * 3] = a[0]! * x + a[3]! * y + a[6]! * z; T[c * 3 + 1] = a[1]! * x + a[4]! * y + a[7]! * z; T[c * 3 + 2] = a[2]! * x + a[5]! * y + a[8]! * z; } for (let i = 0; i < 9; i++) o[i] = T[i]!; return o; };
/** Turned about y, then tipped nose up, then rolled to its left. Forward is z, up is y, and x is its left side. */
export const euler = (o: M3, yaw: number, pitch: number, roll: number): M3 => {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  // z: where the nose points; x and y are rolled about it.
  const zx = sy * cp, zy = sp, zz = cy * cp, lx = cy, lz = -sy, ux = -sy * sp, uy = cp, uz = -cy * sp;
  o[0] = lx * cr + ux * sr; o[1] = uy * sr; o[2] = lz * cr + uz * sr; o[3] = ux * cr - lx * sr; o[4] = uy * cr; o[5] = uz * cr - lz * sr; o[6] = zx; o[7] = zy; o[8] = zz; return o;
};
/** About an axis one long. */
export const spun = (o: M3, x: number, y: number, z: number, a: number): M3 => { const c = Math.cos(a), s = Math.sin(a), k = 1 - c; o[0] = c + x * x * k; o[1] = x * y * k + z * s; o[2] = x * z * k - y * s; o[3] = x * y * k - z * s; o[4] = c + y * y * k; o[5] = y * z * k + x * s; o[6] = x * z * k + y * s; o[7] = y * z * k - x * s; o[8] = c + z * z * k; return o; };
const A = m3(), B = m3(), P = v3(), Q = v3(), W = v3();
const basis = (o: M3, d: V3, side: V3): M3 => { copy(P, d); unit(P); const k = dot(side, P); set(Q, side[0]! - P[0]! * k, side[1]! - P[1]! * k, side[2]! - P[2]! * k); if (dot(Q, Q) < 1e-9) set(Q, P[1]!, -P[0]!, 0); unit(Q); cross(W, P, Q); o[0] = P[0]!; o[1] = P[1]!; o[2] = P[2]!; o[3] = Q[0]!; o[4] = Q[1]!; o[5] = Q[2]!; o[6] = W[0]!; o[7] = W[1]!; o[8] = W[2]!; return o; };
/** The turn that takes a bone lying along `d0`, with its side toward `s0`, to lie along `d` with its side toward `s`. */
export const aim = (o: M3, d0: V3, s0: V3, d: V3, s: V3): M3 => { basis(A, d, s); basis(B, d0, s0); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) T[c * 3 + r] = A[r]! * B[c]! + A[3 + r]! * B[3 + c]! + A[6 + r]! * B[6 + c]!; for (let i = 0; i < 9; i++) o[i] = T[i]!; return o; };
/** Part of the way from one turn to another, straightened up again: near enough for turns that are not far apart. */
export const between = (o: M3, a: M3, b: M3, t: number): M3 => { set(P, mix(a[6]!, b[6]!, t), mix(a[7]!, b[7]!, t), mix(a[8]!, b[8]!, t)); unit(P); set(Q, mix(a[3]!, b[3]!, t), mix(a[4]!, b[4]!, t), mix(a[5]!, b[5]!, t)); const k = dot(P, Q); set(Q, Q[0]! - P[0]! * k, Q[1]! - P[1]! * k, Q[2]! - P[2]! * k); unit(Q); cross(W, Q, P); o[0] = W[0]!; o[1] = W[1]!; o[2] = W[2]!; o[3] = Q[0]!; o[4] = Q[1]!; o[5] = Q[2]!; o[6] = P[0]!; o[7] = P[1]!; o[8] = P[2]!; return o; };
const D = v3(), N = v3();
/** Where the middle joint of two bones goes, reaching from `a` to `c`, bent toward `pole`. The answer to "can it reach?" is how far short it falls. */
export const reach = (o: V3, a: V3, c: V3, l1: number, l2: number, pole: V3): number => { sub(D, c, a); const far = len(D), d = clamp(far, Math.abs(l1 - l2) * 1.02 + 1e-6, (l1 + l2) * 0.9995); unit(D); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), k = dot(pole, D); set(N, pole[0]! - D[0]! * k, pole[1]! - D[1]! * k, pole[2]! - D[2]! * k); unit(N); set(o, a[0]! + D[0]! * x + N[0]! * h, a[1]! + D[1]! * x + N[1]! * h, a[2]! + D[2]! * x + N[2]! * h); return Math.max(0, far - (l1 + l2) * 0.9995); };
/** Something on a spring: where it is and how fast it goes. `hz` how quick, `damp` 1 for no swinging past. */
export class Spring { x: number; v = 0; constructor(x = 0) { this.x = x; } step(dt: number, to: number, hz: number, damp = 1): number { const w = hz * TAU, n = Math.max(1, Math.ceil(dt * w * 1.2)), h = dt / n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * w * w - 2 * damp * w * this.v) * h; this.x += this.v * h; } return this.x; } put(x: number): void { this.x = x; this.v = 0; } }
