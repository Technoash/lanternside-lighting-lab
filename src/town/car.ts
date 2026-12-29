// A car: one smooth skin lofted along its length from a few curves, wheels that turn inside real arches, and glass. What is
// too fine for the shape (shut lines, lamps, grille, plates, trim) is painted on by gpu/car.wgsl.ts from the same numbers.
import * as THREE from "three";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { paneOf } from "../craft/build.js";
import { type Sat, sit, type Thin } from "./sitters.js";
import { CLASS, specOf } from "./materials.js";
type V = [number, number, number];
export interface CarPart { mat: string; geometry: THREE.BufferGeometry }
export type CarKind = "saloon" | "hatch" | "tall";
type Curve = readonly (readonly [number, number])[];
/** A smooth curve through its points that never overshoots them. */
export function along(c: Curve, z: number): number {
  let i = 0; while (i < c.length - 2 && z > c[i + 1]![0]) i++; const [x0, y0] = c[i]!, [x1, y1] = c[i + 1]!, d = x1 - x0, t = Math.min(1, Math.max(0, (z - x0) / d)), slope = (k: number): number => { if (k <= 0 || k >= c.length - 1) return 0; const a = (c[k]![1] - c[k - 1]![1]) / (c[k]![0] - c[k - 1]![0]), b = (c[k + 1]![1] - c[k]![1]) / (c[k + 1]![0] - c[k]![0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const e = (k: number): number => (k === 0 ? (c[1]![1] - c[0]![1]) / (c[1]![0] - c[0]![0]) : k === c.length - 1 ? (c[k]![1] - c[k - 1]![1]) / (c[k]![0] - c[k - 1]![0]) : slope(k)), m0 = e(i) * d, m1 = e(i + 1) * d, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
}
interface Shape { /** Half the width; the floor; the shoulder; the top along the middle; and half the width of the top. */ wide: Curve; floor: Curve; belt: Curve; top: Curve; crown: Curve; /** Windscreen's foot and head, back window's head and foot. */ glass: [number, number, number, number] }
const WIDE: Curve = [[-2.2, 0.5], [-2.13, 0.70], [-1.95, 0.82], [-1.6, 0.885], [-0.6, 0.90], [0.6, 0.90], [1.5, 0.895], [1.95, 0.85], [2.13, 0.76], [2.2, 0.6]], FLOOR: Curve = [[-2.2, 0.36], [-2.1, 0.24], [-1.7, 0.19], [1.7, 0.20], [2.08, 0.27], [2.2, 0.42]];
export const SHAPES: Record<CarKind, Shape> = {
  saloon: { wide: WIDE, floor: FLOOR, belt: [[-2.2, 0.60], [-2.1, 0.69], [-1.8, 0.77], [-1.0, 0.90], [0, 0.93], [1.2, 0.965], [1.9, 0.975], [2.12, 0.94], [2.2, 0.78]], top: [[-2.2, 0.60], [-2.14, 0.69], [-1.95, 0.775], [-1.5, 0.87], [-1.02, 0.955], [-0.55, 1.215], [-0.12, 1.385], [0.35, 1.435], [0.85, 1.40], [1.25, 1.27], [1.68, 1.075], [1.95, 1.035], [2.12, 1.0], [2.2, 0.80]], crown: [[-2.2, 0.40], [-1.9, 0.62], [-1.02, 0.69], [-0.12, 0.565], [0.85, 0.55], [1.6, 0.62], [2.0, 0.70], [2.2, 0.5]], glass: [-1.0, -0.14, 0.98, 1.64] },
  hatch: { wide: WIDE, floor: FLOOR, belt: [[-2.2, 0.62], [-2.1, 0.72], [-1.8, 0.81], [-1.0, 0.94], [0, 0.97], [1.2, 1.01], [1.95, 1.04], [2.12, 1.0], [2.2, 0.82]], top: [[-2.2, 0.62], [-2.14, 0.72], [-1.95, 0.81], [-1.5, 0.905], [-1.05, 1.0], [-0.6, 1.27], [-0.15, 1.455], [0.4, 1.51], [1.1, 1.48], [1.6, 1.39], [1.9, 1.20], [2.08, 1.05], [2.2, 0.82]], crown: [[-2.2, 0.40], [-1.9, 0.62], [-1.05, 0.70], [-0.15, 0.58], [1.1, 0.56], [1.75, 0.58], [2.05, 0.68], [2.2, 0.5]], glass: [-1.03, -0.17, 1.52, 1.98] },
  tall: { wide: WIDE.map(([z, w]) => [z, w * 1.045] as const), floor: FLOOR.map(([z, y]) => [z, y + 0.07] as const), belt: [[-2.2, 0.72], [-2.1, 0.84], [-1.8, 0.95], [-1.0, 1.07], [0, 1.10], [1.2, 1.13], [1.95, 1.15], [2.12, 1.12], [2.2, 0.92]], top: [[-2.2, 0.72], [-2.14, 0.84], [-1.95, 0.95], [-1.5, 1.045], [-1.05, 1.12], [-0.65, 1.38], [-0.25, 1.60], [0.3, 1.675], [1.2, 1.66], [1.7, 1.60], [1.95, 1.36], [2.1, 1.16], [2.2, 0.92]], crown: [[-2.2, 0.45], [-1.9, 0.68], [-1.05, 0.76], [-0.25, 0.64], [1.2, 0.62], [1.8, 0.64], [2.05, 0.74], [2.2, 0.55]], glass: [-1.03, -0.27, 1.66, 2.02] },
};
export const ARCH = 0.375;
class Shell {
  private readonly by = new Map<string, { p: number[]; t: number[] }>();
  tri(mat: string, a: V, b: V, c: V, ta = [1, 1, 1], tb = ta, tc = ta): void { let l = this.by.get(mat); if (!l) this.by.set(mat, (l = { p: [], t: [] })); l.p.push(...a, ...b, ...c); l.t.push(...ta, ...tb, ...tc); }
  quad(mat: string, a: V, b: V, c: V, d: V, t?: number[][]): void { this.tri(mat, a, b, c, t?.[0], t?.[1], t?.[2]); this.tri(mat, a, c, d, t?.[0], t?.[2], t?.[3]); }
  box(mat: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void { const [l, r] = x0 < x1 ? [x0, x1] : [x1, x0], p = (i: number, j: number, k: number): V => [i ? r : l, j ? y1 : y0, k ? z1 : z0]; this.quad(mat, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)); this.quad(mat, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)); this.quad(mat, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)); this.quad(mat, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)); this.quad(mat, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)); this.quad(mat, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)); }
  count(mat: string): number { return (this.by.get(mat)?.t.length ?? 0) / 3; }
  /** Colours all that has been laid down since. */ tone(mat: string, from: number, c: readonly number[]): void { const t = this.by.get(mat)!.t; for (let i = from * 3; i < t.length; i++) t[i] = c[i % 3]!; }
  parts(smooth: number): CarPart[] {
    // Smooth across the whole skin, whichever part of it a triangle is in, or its seams would show.
    const all = [...this.by], face: THREE.Vector3[][] = [], at = new Map<string, [number, number][]>(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), key = (p: number[], i: number): string => `${p[i * 3]!.toFixed(3)},${p[i * 3 + 1]!.toFixed(3)},${p[i * 3 + 2]!.toFixed(3)}`;
    all.forEach(([, { p }], m) => { const f: THREE.Vector3[] = []; for (let i = 0; i < p.length / 3; i += 3) { A.fromArray(p, i * 3); B.fromArray(p, i * 3 + 3); C.fromArray(p, i * 3 + 6); const n = B.sub(A).cross(C.sub(A)); f.push(n.clone()); for (let k = 0; k < 3; k++) { const s = key(p, i + k); (at.get(s) ?? at.set(s, []).get(s)!).push([m, i / 3]); } } face.push(f); });
    return all.map(([mat, { p, t }], m) => {
      const pos = new Float32Array(p), n = pos.length / 3, nrm = new Int8Array(n * 4), tint = Uint8Array.from({ length: n * 4 }, (_, i) => (i % 4 < 3 ? Math.round(t[Math.floor(i / 4) * 3 + (i % 4)]! * 255) : 255)); for (let i = 0; i < n; i++) { const f = face[m]![Math.floor(i / 3)]!; A.set(0, 0, 0); const fl = f.length() || 1; for (const [q, j] of at.get(key(p, i))!) { const g = face[q]![j]!; if (g.dot(f) > smooth * fl * g.length()) A.add(g); } if (A.lengthSq() < 1e-16) A.copy(f); A.normalize(); nrm.set([A.x * 127, A.y * 127, A.z * 127, 0], i * 4); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true)); return { mat, geometry: g };
    });
  }
}
/** How far inside a pane a place on the skin is: carPane in gpu/car.wgsl.ts, said again for the rays. `u`, `h`: how far up the window band, and how tall that is. */
function paneAt(top: boolean, x: number, z: number, u: number, h: number, g: Shape["glass"]): number {
  if (top) { const front = z < (g[1] + g[2]) / 2; return Math.min(z - (front ? g[0] : g[2]), (front ? g[1] : g[3]) - z, 0.62 - Math.abs(x) + (z < g[0] + 0.4 ? 0.08 : 0)) - 0.035; }
  if (h <= 0.075) return -1; const up = u * h, down = (1 - u) * h, e = Math.min(up - 0.010, down - 0.020, g[3] - 0.30 - up * 0.95 - z, z - g[0] - 0.16); return Math.min(e, Math.abs(z - 0.30 + up * 0.10) - 0.022, Math.abs(z - g[3] + 0.78 + up * 0.55) - 0.022) - 0.014;
}
/** The driver's side, how high the wheel is, and how much higher than in the lowest of them everyone sits. */
const DRIVES = 0.36, raised = (S: Shape): number => along(S.belt, 0) - 0.93;
type Tone = [number, number, number];
/** What is in it: seats, the panel, the wheel. Its colours are in its tint. */
function cabin(s: Shell, S: Shape, own?: { card: Shell; wheel: Shell }): void {
  const m = "car.inside", d = raised(S), dark: Tone = [0.030, 0.031, 0.034], cloth: Tone = [0.085, 0.082, 0.078], pale: Tone = [0.16, 0.155, 0.145], wide = (z: number, y: number): number => along(S.wide, z) * (y > along(S.belt, z) - 0.1 ? 0.90 : 0.94) - 0.03;
  /** A cushion: a box with its edges taken off, leaning back by `lean` about its foot. */
  const pad = (tone: Tone, c: V, h: V, lean = 0, r = 0.35, to = s): void => { const N = 14, K = 5, sn = Math.sin(lean), cs = Math.cos(lean), q = (v: number): number => Math.sign(v) * Math.abs(v) ** r, at = (i: number, k: number): V => { const a = (i / N) * Math.PI * 2, b = (k / K - 0.5) * Math.PI, e = q(Math.max(1e-4, Math.cos(b))), x = q(Math.cos(a)) * e * h[0], y = q(Math.sin(a)) * e * h[1], z = q(Math.sin(b)) * h[2]; return [c[0] + x, c[1] + y * cs - z * sn, c[2] + y * sn + z * cs]; }; for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) to.quad(m, at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), [tone, tone, tone, tone]); };
  const seat = (x: number, z: number, w: number, lean = 0.30): void => { pad(cloth, [x, 0.40 + d, z], [w, 0.085, 0.25], -0.12); pad(cloth, [x, 0.72 + d, z + 0.30], [w * 0.96, 0.30, 0.065], lean); }, box = (tone: Tone, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => { const n = s.count(m); s.box(m, x0, x1, y0, y1, z0, z1); s.tone(m, n, tone); };
  for (const x of [-DRIVES, DRIVES]) { /* Slid forward for whoever is seen to drive it. */ const fwd = own && x > 0 ? NEARER : 0; seat(x, 0.10 - fwd, 0.245, fwd ? 0.20 : 0.30); pad(cloth, [x, 1.085 + d, 0.50 - fwd], [0.125, 0.085, 0.045], 0.2); } pad(cloth, [0, 0.42 + d, 1.0], [0.62, 0.085, 0.22], -0.12); pad(cloth, [0, 0.70 + d, 1.24], [0.60, 0.27, 0.06], 0.32);
  // Floor, tunnel, the panel under the windscreen with its hood, and the shelf behind.
  const f = along(S.floor, 0) + 0.05; box(dark, -0.80, 0.80, f, f + 0.01, -0.95, 1.35); box(dark, -0.09, 0.09, f, 0.44 + d, -0.75, 0.45); const top = Math.min(along(S.belt, -0.9), along(S.top, -0.98)) - 0.035; box(dark, -0.66, 0.66, top - 0.03, top - 0.012, -1.02, -0.70); pad(dark, [0, top - 0.10, -0.76], [wide(-0.76, 0.7), 0.105, 0.22], 0, 0.28); box(dark, -0.72, 0.72, f, top - 0.10, -0.98, -0.94); pad(dark, [DRIVES, top + 0.005, -0.62], [0.19, 0.04, 0.09], 0, 0.6); const back = S.glass[3] - 0.03; { const y = Math.min(along(S.belt, 1.4), along(S.belt, back)) - 0.035; for (let z = 1.22; z < back + 0.06; z += 0.1) { const w = wide(z + 0.05, 9); box(dark, -w, w, y - 0.015, y, z, z + 0.1); } } box(dark, -0.82, 0.82, f, along(S.belt, 1.4) - 0.045, 1.36, 1.38);
  // Door cards, in slices along the doors.
  for (let i = 0; i < 16; i++) { const z0 = -0.95 + i * 0.145, z1 = z0 + 0.145, y1 = along(S.belt, (z0 + z1) / 2) - 0.004; for (const x of [1, -1]) for (const [a, b, t] of [[f, 0.55 + d, dark], [0.55 + d, y1, pale]] as const) { const X = (z: number, y: number): number => x * (y > 0.8 + d ? along(S.wide, z) * 0.905 : along(S.wide, z) * 0.925 - 0.02), q = [[X(z0, a), a, z0], [X(z0, b), b, z0], [X(z1, b), b, z1], [X(z1, a), a, z1]] as V[], T = [t, t, t, t] as Tone[]; if (x > 0) (own?.card ?? s).quad(m, q[3]!, q[2]!, q[1]!, q[0]!, T); else s.quad(m, q[0]!, q[1]!, q[2]!, q[3]!, T); } }
  // The wheel, leaning back, and two dials that light up behind it.
  if (own) { const w = own.wheel, N = 40, M = 8, ring = (i: number, k: number): V => { const a = (i / N) * Math.PI * 2, b = (k / M) * Math.PI * 2, R = RIM.radius + Math.cos(b) * RIM.thick; return [Math.cos(a) * R, Math.sin(a) * R, Math.sin(b) * RIM.thick]; }; for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) w.quad(m, ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1), [dark, dark, dark, dark]); pad(dark, [0, 0, 0], [0.075, 0.055, 0.025], 0, 0.6, w); for (const x of [-1, 1]) pad(pale, [x * 0.115, 0, 0], [0.06, 0.014, 0.008], 0, 0.35, w); pad(pale, [0, -0.11, 0], [0.016, 0.065, 0.008], 0, 0.35, w); /* The column, which turns with it. */ pad(dark, [0, 0, -0.16], [0.028, 0.028, 0.15], 0, 0.6, w); return; }
  const c = wheelAt(d), N = 28, M = 7, lean = 0.42, ring = (i: number, k: number): V => { const a = (i / N) * Math.PI * 2, b = (k / M) * Math.PI * 2, R = 0.180 + Math.cos(b) * 0.014, z = Math.sin(b) * 0.014, y = Math.sin(a) * R; return [c[0] + Math.cos(a) * R, c[1] + y * Math.cos(lean) - z * Math.sin(lean), c[2] + y * Math.sin(lean) * -1 + z * Math.cos(lean)]; }; for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) s.quad(m, ring(i, k), ring(i + 1, k), ring(i + 1, k + 1), ring(i, k + 1), [dark, dark, dark, dark]); pad(dark, c, [0.075, 0.055, 0.025], -lean, 0.6); for (const x of [-1, 1]) pad(dark, [c[0] + x * 0.115, c[1], c[2]], [0.06, 0.014, 0.008], -lean);
}
const wheelAt = (d: number): V => [DRIVES, 0.86 + d, -0.34];
/** The rim of the steering wheel: how big round, and how thick it is itself. */ export const RIM = { radius: 0.180, thick: 0.014 } as const;
/** How much nearer to the wheel somebody who is really driving sits, so that the elbows bend. */ export const NEARER = 0.10;
/** Where whoever is played sits and holds on (app/wheel.ts). */
export interface Cockpit { /** Between the hip joints. */ hip: V; /** How far the back leans back, and the wheel. */ lean: number; wheel: V; rake: number; floor: number; /** How far ahead the balls of the feet are. */ pedals: number }
const cockpit = (S: Shape): Cockpit => ({ hip: [DRIVES, 0.545 + raised(S), 0.235 - NEARER], lean: 0.17, wheel: [DRIVES, 0.86 + raised(S), -0.255], rake: 0.42, floor: along(S.floor, 0) + 0.06, pedals: -0.60 });
/** Whoever drives, as two parts: what is skin and what is not. Set down as in the lowest car; `raised` lifts them. */
export function driver(who: Thin, shirt: Tone, hair: Tone): { parts: CarPart[]; rays: ReturnType<typeof trace> } {
  const c = wheelAt(0), p: Sat = sit(who, { hip: [DRIVES, 0.545, 0.235], lean: 0.30, hand: [[c[0] - 0.19, c[1] - 0.005, c[2] + 0.075], [c[0] + 0.19, c[1] - 0.005, c[2] + 0.075]], reach: [0, 0.3, -1], foot: [[DRIVES - 0.12, 0.36, -0.50], [DRIVES + 0.07, 0.36, -0.56]] }), s = new Shell(), tone = { skin: [1, 1, 1], top: shirt, legs: [0.03, 0.035, 0.05], shoes: [0.03, 0.03, 0.03], hair } as Record<string, Tone>;
  for (const q of p.parts) { const m = q.kind === "skin" ? "car.skin" : "car.driver", t = tone[q.kind]!; for (let i = 0; i < q.at.length; i += 9) { const v = (k: number): V => [q.at[i + k]!, q.at[i + k + 1]!, q.at[i + k + 2]!], T = (k: number): number[] => [q.tint[i + k]! * t[0], q.tint[i + k + 1]! * t[1], q.tint[i + k + 2]! * t[2]]; s.tri(m, v(0), v(3), v(6), T(0), T(3), T(6)); if (q.kind === "hair") s.tri(m, v(0), v(6), v(3), T(0), T(6), T(3)); } }
  const parts = s.parts(0.6); return { parts, rays: trace(parts) };
}
/** Where along it the skin is cut into rings, closest at the ends. */
const M = 68; export const RINGS = Array.from({ length: M + 1 }, (_, i) => { const t = i / M; return -2.2 + 4.4 * (t - 0.62 * Math.sin(t * 2 * Math.PI) / (2 * Math.PI)); });
/** Which steps of a section the side windows begin and end at. */ export const BELT = 7, EDGE = 13;
/** Half a section, from the sill up and over to the middle: which strip each step belongs to, too. */
export function section(kind: CarKind, z: number, inset = 0): V[] {
    const S = SHAPES[kind];
    const w = along(S.wide, z) - inset, f = along(S.floor, z), b = along(S.belt, z), t = Math.max(b, along(S.top, z) - inset), k = Math.min(w * 0.96, along(S.crown, z)), up = t - b, e = t - Math.min(0.055, 0.02 + up * 0.12), side: [number, number][] = [[w * 0.86, f], [w * 0.955, f + 0.035], [w * 0.985, f + (b - f) * 0.22], [w, f + (b - f) * 0.45], [w * 0.998, f + (b - f) * 0.66], [w * 0.975, f + (b - f) * 0.84], [w * 0.955, b - (b - f) * 0.045], [w * 0.93, b]], out: V[] = side.map(([x, y]) => [x, y, z]);
    for (let i = 1; i <= 6; i++) { const u = i / 6, belly = Math.sin(u * Math.PI) * 0.022 * Math.min(1, up * 4); out.push([w * 0.93 + (k + 0.012 - w * 0.93) * u + belly, b + (e - b) * u, z]); }
    for (const [x, y] of [[0.965, 0.42], [0.88, 0.72], [0.72, 0.88], [0.5, 0.96], [0.25, 0.99], [0, 1]] as const) out.push([k * x, e + (t - e) * y, z]); return out;
}
/** A driver's door, cut out of the skin along the shut lines that gpu/car.wgsl.ts paints, so that it can stand open. All still in the car's own axes. */
export const HINGE: V = [0.865, 0, -0.775], /** How far it opens, radians. */ AJAR = 0.95; const SILL = 0.335, POST = 0.30;
type Corner = number[]; const mixed = (a: Corner, b: Corner, t: number): Corner => a.map((v, k) => v + (b[k]! - v) * t);
/** How far inside the door a corner [place, normal, tint] is, by each of its edges. `band`: up where the window is, which leaves the pillar behind. */
const edges = (c: Corner, band: boolean): number[] => [c[0]! - 0.3, c[2]! + 0.78 - (c[1]! - 0.6) * 0.10, POST - c[2]! - (band ? c[6]! * c[7]! * 0.10 : 0), band ? (1 - c[6]!) * c[7]! - 0.008 : c[1]! - SILL];
/** A triangle in two: what belongs to the door and what stays. */
function part(tri: Corner[], band: boolean, door: Corner[][], stays: Corner[][]): void { let poly = tri; for (let e = 0; e < 4 && poly.length; e++) { const at = poly.map((c) => edges(c, band)[e]!), into: Corner[] = [], off: Corner[] = []; poly.forEach((c, i) => { const j = (i + 1) % poly.length, a = at[i]!, b = at[j]!; (a >= 0 ? into : off).push(c); if (a >= 0 !== b >= 0) { const m = mixed(c, poly[j]!, a / (a - b)); into.push(m); off.push(m); } }); if (off.length > 2) stays.push(off); poly = into; } if (poly.length > 2) door.push(poly); }
export function unhinge<P extends { mat: string; geometry: THREE.BufferGeometry }>(parts: P[]): { door: P[]; stays: P[] } {
  const door: P[] = [], stays: P[] = []; for (const p of parts) {
    const G = p.geometry, P = G.getAttribute("position").array, N = G.getAttribute("normal").array, T = G.getAttribute("tint").array, a: Corner[][] = [], b: Corner[][] = [];
    for (let i = 0; i < P.length / 3; i += 3) { const tri = [i, i + 1, i + 2].map((j): Corner => [P[j * 3]!, P[j * 3 + 1]!, P[j * 3 + 2]!, N[j * 4]!, N[j * 4 + 1]!, N[j * 4 + 2]!, T[j * 4]! / 255, T[j * 4 + 1]! / 255, T[j * 4 + 2]! / 255]), low = Math.min(...tri.map((c) => c[0]!)), kind = tri[0]![8]!;
      const how = low < 0.3 ? 0 : /* The mirror goes with it. */ /^car\.(trim|glass|dark)$/.test(p.mat) ? (low > 0.7 && tri.every((c) => c[1]! > 0.85 && c[2]! > -0.9 && c[2]! < -0.5) ? 3 : 0) : p.mat === "car.side" ? 2 : p.mat === "car.lining" ? (kind > 0.5 ? 0 : 2) : p.mat === "car.paint" ? 1 : /* A police car's lining says by its tint which strip it is. */ p.mat === "lining" ? (kind < 0.4 ? 2 : kind > 0.8 ? 1 : 0) : 0;
      if (how === 3) a.push(tri); else if (how) part(tri, how === 2, a, b); else b.push(tri); }
    for (const [list, to] of [[a, door], [b, stays]] as const) { const n = list.reduce((k, q) => k + (q.length - 2) * 3, 0); if (!n) continue; const pos = new Float32Array(n * 3), nrm = new Int8Array(n * 4), tint = new Uint8Array(n * 4); let o = 0; for (const q of list) for (let k = 1; k + 1 < q.length; k++) for (const c of [q[0]!, q[k]!, q[k + 1]!]) { pos.set(c.slice(0, 3), o * 3); const l = Math.hypot(c[3]!, c[4]!, c[5]!) || 1; nrm.set([(c[3]! / l) * 127, (c[4]! / l) * 127, (c[5]! / l) * 127, 0], o * 4); tint.set([Math.round(c[6]! * 255), Math.round(c[7]! * 255), Math.round(c[8]! * 255), 255], o * 4); o++; } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true)); to.push({ ...p, geometry: g }); }
  } return { door, stays };
}
/** Its thickness: what is seen of its edges, and of the frame's, once it is open. */
function jamb(kind: CarKind, s: Shell): void {
  const S = SHAPES[kind], x = (y: number, z: number): number => { const r = section(kind, z); for (let i = 0; i < BELT; i++) if (y <= r[i + 1]![1]) { const a = r[i]!, b = r[i + 1]!; return a[0] + ((b[0] - a[0]) * Math.max(0, y - a[1])) / (b[1] - a[1]); } return r[BELT]![0]; }, front = (y: number): number => -0.78 + (y - 0.6) * 0.10, both = (a: V, b: V, c: V, d: V): void => { s.quad("car.dark", a, b, c, d); s.quad("car.dark", d, c, b, a); }, IN = 0.075;
  for (let i = 0; i < 6; i++) for (const at of [front, (): number => POST]) { const y = (k: number): number => SILL + (along(S.belt, at(1)) - SILL) * (k / 6), p = (k: number, d: number): V => [x(y(k), at(y(k))) - d, y(k), at(y(k))]; both(p(i, 0.002), p(i, IN), p(i + 1, IN), p(i + 1, 0.002)); }
  for (let i = 0; i < 6; i++) { const z = (k: number): number => front(SILL) + (POST - front(SILL)) * (k / 6), p = (k: number, d: number): V => [x(SILL, z(k)) - d, SILL, z(k)]; both(p(i, 0.002), p(i, IN), p(i + 1, IN), p(i + 1, 0.002)); }
}
function body(kind: CarKind, bare: boolean, own?: { card: Shell; wheel: Shell; clear: number[] }): { parts: CarPart[]; panes: ReturnType<typeof paneOf> } {
  const s = new Shell(), S = SHAPES[kind], zs = RINGS;
  const half = (z: number, inset = 0): V[] => section(kind, z, inset), clear: number[] = [];
  for (let i = 0; i < M; i++) { const a = half(zs[i]!), b = half(zs[i + 1]!); for (const x of [1, -1]) for (let j = 0; j + 1 < a.length; j++) {
    const m = (p: V): V => [p[0] * x, p[1], p[2]], strip = j < BELT ? "car.paint" : j < EDGE ? "car.side" : "car.top", h = (r: V[]): number => Math.hypot(r[EDGE]![0] - r[BELT]![0], r[EDGE]![1] - r[BELT]![1]), u = (k: number): number => (strip === "car.side" ? (k - BELT) / (EDGE - BELT) : 1), T = [[u(j), h(a), 0], [u(j), h(b), 0], [u(j + 1), h(b), 0], [u(j + 1), h(a), 0]];
    if (x > 0) s.quad(strip, m(a[j]!), m(a[j + 1]!), m(b[j + 1]!), m(b[j]!), [T[0]!, T[3]!, T[2]!, T[1]!]); else s.quad(strip, m(a[j]!), m(b[j]!), m(b[j + 1]!), m(a[j + 1]!), T);
  }
    // The floor. Outside the wells it is skin near a wheel, so that the wheel's opening is cut in it too.
    const floor = (m: string, x0: number, x1: number, x2: number, x3: number): void => s.quad(m, [x0, a[0]![1], zs[i]!], [x1, a[0]![1], zs[i]!], [x2, b[0]![1], zs[i + 1]!], [x3, b[0]![1], zs[i + 1]!]), wa = a[0]![0], wb = b[0]![0];
    if (WHEELS.some((w) => Math.abs((zs[i]! + zs[i + 1]!) / 2 - w[2]) < 0.5)) { floor("car.dark", -0.5, 0.5, 0.5, -0.5); floor("car.paint", 0.5, wa, wb, 0.5); floor("car.paint", -wa, -0.5, -0.5, -wb); } else floor("car.dark", -wa, wa, wb, -wb); }
  for (const end of [0, M]) { const r = half(zs[end]!), c: V = [0, 0.52, zs[end]! + (end ? 0.02 : -0.02)], ring = [...r, ...r.slice(0, -1).reverse().map((p): V => [-p[0], p[1], p[2]])]; ring.push(ring[0]!); for (let j = 0; j + 1 < ring.length; j++) if (end) s.tri("car.paint", c, ring[j]!, ring[j + 1]!); else s.tri("car.paint", c, ring[j + 1]!, ring[j]!); }
  // Behind each wheel, a dark well; the skin over it is cut away as it is drawn.
  for (const [, , wz] of WHEELS.filter((w) => w[0] > 0)) for (const x of [1, -1]) { const n = 14, R = ARCH + 0.02, p = (i: number, X: number): V => { const a = -0.29 + (i / n) * (Math.PI + 0.58), y = 0.31 + Math.sin(a) * R, low = Math.max(0, y - along(S.floor, wz)); /* No wider than the sill is there, or it hangs out below. */ return [Math.min(X, 0.755 + Math.min(low, 0.035) * 2.4 + Math.max(0, low - 0.035) * 0.36) * x, y, wz + Math.cos(a) * R]; }; for (let i = 0; i < n; i++) { const q = [p(i, 0.5), p(i, 0.885), p(i + 1, 0.885), p(i + 1, 0.5)] as const; if (x > 0) s.quad("car.dark", q[0], q[3], q[2], q[1]); else s.quad("car.dark", ...q); } const c: V = [0.5 * x, 0.31, wz]; /* Its back wall, the last piece straight across the bottom. */ for (let i = 0; i <= n; i++) { const a = p(i, 0.5), b = p(i < n ? i + 1 : 0, 0.5); if (x > 0) s.tri("car.dark", c, b, a); else s.tri("car.dark", c, a, b); } }
  const y = along(S.belt, -0.75) + 0.035, w = along(S.wide, -0.75);
  for (const x of [-1, 1]) {
    // A mirror: rounded like a pebble, its glass set in the back.
    const c: V = [x * (w + 0.12), y + 0.055, -0.70], N = 12, K = 6, at = (i: number, k: number): V => { const a = (i / N) * Math.PI * 2, b = (k / K) * Math.PI - Math.PI / 2, q = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.7; return [c[0] + q(Math.cos(a)) * Math.cos(b) * 0.105, c[1] + q(Math.sin(a)) * Math.cos(b) * 0.07, c[2] + Math.min(0.035, q(Math.sin(b)) * 0.075)]; };
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) s.quad("car.trim", at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)); s.box("car.glass", c[0] - 0.08, c[0] + 0.08, c[1] - 0.045, c[1] + 0.045, c[2] + 0.034, c[2] + 0.038); s.box("car.dark", x * (w * 0.88), c[0], y - 0.01, y + 0.025, -0.70, -0.665);
  }
  // The same again a hand's breadth further in, seen from there: its lining. And between the two, the panes.
  for (let i = 0; i < M; i++) if (zs[i + 1]! > S.glass[0] - 0.05 && zs[i]! < S.glass[3] + 0.1) for (const [inset, pane] of [[0.028, false], [0.005, true]] as const) { if (bare && !pane) continue; const a = half(zs[i]!, inset), b = half(zs[i + 1]!, inset); for (let j = BELT; j + 1 < a.length; j++) { const top = j >= EDGE, h = (r: V[]): number => Math.hypot(r[EDGE]![0] - r[BELT]![0], r[EDGE]![1] - r[BELT]![1]), u = (k: number): number => (k - BELT) / (EDGE - BELT), T = [[u(j), h(a), 0], [u(j + 1), h(a), 0], [u(j + 1), h(b), 0], [u(j), h(b), 0]].map((t) => (top ? [1, 1, 1] : t)), Q = [a[j]!, a[j + 1]!, b[j + 1]!, b[j]!];
    if (pane && !Q.some((p, k) => paneAt(top, p[0], p[2], T[k]![0]!, T[k]![1]!, S.glass) > -0.08)) continue; for (const x of [1, -1]) { const q = Q.map((p): V => [p[0] * x, p[1], p[2]]); if (pane) { if (own && x > 0 && !top) { const a: Corner[][] = [], b: Corner[][] = [], c = (k: number): Corner => [...q[k]!, 0, 0, 0, ...T[k]!]; part([c(0), c(1), c(2)], true, a, b); part([c(0), c(2), c(3)], true, a, b); for (const [l, to] of [[a, own.clear], [b, clear]] as const) for (const r of l) for (let k = 1; k + 1 < r.length; k++) for (const e of [r[0]!, r[k]!, r[k + 1]!]) to.push(e[0]!, e[1]!, e[2]!); } else for (const k of x > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) clear.push(...q[k]!); } else if (x > 0) s.quad("car.lining", q[0]!, q[3]!, q[2]!, q[1]!, [T[0]!, T[3]!, T[2]!, T[1]!]); else s.quad("car.lining", q[0]!, q[1]!, q[2]!, q[3]!, T); } } }
  if (!bare) cabin(s, S, own); return { parts: s.parts(0.80), panes: paneOf(clear) };
}
function wheel(): CarPart[] {
  const s = new Shell(), N = 40, w = 0.105, at = (i: number, r: number, x: number): V => { const a = (i / N) * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
  const tyre: [number, number][] = [[-w, 0.212], [-w - 0.008, 0.25], [-w + 0.004, 0.288], [-w + 0.028, 0.308], [0, 0.312], [w - 0.028, 0.308], [w - 0.004, 0.288], [w + 0.008, 0.25], [w, 0.212]];
  for (let i = 0; i < N; i++) {
    for (let k = 0; k + 1 < tyre.length; k++) s.quad("car.dark", at(i + 1, tyre[k]![1], tyre[k]![0]), at(i + 1, tyre[k + 1]![1], tyre[k + 1]![0]), at(i, tyre[k + 1]![1], tyre[k + 1]![0]), at(i, tyre[k]![1], tyre[k]![0]));
    for (const x of [-1, 1]) {
      const f = (m: string, r0: number, x0: number, r1: number, x1: number): void => { const q = [at(i, r0, x * x0), at(i + 1, r0, x * x0), at(i + 1, r1, x * x1), at(i, r1, x * x1)] as const; if (x < 0) s.quad(m, ...q); else s.quad(m, q[3], q[2], q[1], q[0]); };
      f("car.rim", 0.200, w + 0.001, 0.215, w + 0.004); f("car.rim", 0.186, w - 0.03, 0.200, w + 0.001); f("car.dark", 0.150, w - 0.085, 0.186, w - 0.03); f("car.disc", 0.055, w - 0.062, 0.140, w - 0.062); f("car.dark", 0.0, w - 0.075, 0.150, w - 0.085); f("car.rim", 0.0, w - 0.006, 0.030, w - 0.010); f("car.rim", 0.030, w - 0.010, 0.040, w - 0.04);
    }
  }
  // Five pairs of spokes, dished.
  for (const x of [-1, 1]) for (let k = 0; k < 10; k++) { const a = (Math.floor(k / 2) / 5) * Math.PI * 2 + (k % 2 ? 0.17 : -0.17), u = [Math.cos(a), Math.sin(a)] as const, v = [-u[1], u[0]] as const, p = (r: number, side: number, X: number): V => [x * X, u[0] * r + v[0] * side, u[1] * r + v[1] * side], A = [0.026, 0.192] as const, W = [0.012, 0.0095] as const, X = [w - 0.012, w - 0.006] as const, q = (m: string, a_: V, b: V, c: V, d: V): void => { if (x > 0) s.quad(m, a_, b, c, d); else s.quad(m, d, c, b, a_); };
    q("car.rim", p(A[0], -W[0], X[0]), p(A[1], -W[1], X[1]), p(A[1], W[1], X[1]), p(A[0], W[0], X[0])); q("car.rim", p(A[0], W[0], X[0]), p(A[1], W[1], X[1]), p(A[1], W[1] + 0.004, X[1] - 0.03), p(A[0], W[0] + 0.004, X[0] - 0.03)); q("car.rim", p(A[0], -W[0] - 0.004, X[0] - 0.03), p(A[1], -W[1] - 0.004, X[1] - 0.03), p(A[1], -W[1], X[1]), p(A[0], -W[0], X[0])); }
  return s.parts(0.85);
}
/** A car as the rays have it: with the holes in it that the painter leaves (gpu/car.wgsl.ts). */
export function cut(parts: CarPart[], glass: Shape["glass"]): CarPart[] {
  // The skin over a wheel is cut away as it is drawn, so light must get in there too.
  const open = (a: ArrayLike<number>, o: number): boolean => { const m = (k: number): number => (a[o + k]! + a[o + 3 + k]! + a[o + 6 + k]!) / 3; return Math.abs(m(0)) > 0.5 && WHEELS.some((w) => Math.hypot(m(2) - w[2], m(1) - 0.312) < ARCH); };
  // Nor is there anything where its glass is: a ray goes in and out by the windows. Where a triangle is only partly pane, it is cut up small first.
  return parts.map((p) => {
    const at = p.geometry.getAttribute("position").array, tint = p.geometry.getAttribute("tint").array, pos: number[] = [], col: number[] = [], win = p.mat === "car.side" || p.mat === "car.top" || p.mat === "car.lining"; if (!win && p.mat !== "car.paint") return p;
    type C = number[]; const hole = (c: C): boolean => paneAt(p.mat === "car.top" || (p.mat === "car.lining" && c[5]! > 0.5), c[0]!, c[2]!, c[3]!, c[4]!, glass) > 0, half = (a: C, b: C): C => a.map((v, k) => (v + b[k]!) / 2), put = (a: C, b: C, c: C, deep: number): void => { const m = a.map((v, k) => (v + b[k]! + c[k]!) / 3), n = [a, b, c, m, half(a, b), half(b, c), half(c, a)].filter(hole).length; if (n === 7) return; if (n && deep) { const d = half(a, b), e = half(b, c), f = half(c, a); put(a, d, f, deep - 1); put(d, b, e, deep - 1); put(f, e, c, deep - 1); put(d, e, f, deep - 1); return; } if (n > 3) return; for (const q of [a, b, c]) { pos.push(q[0]!, q[1]!, q[2]!); col.push(...q.slice(3).map((v) => v * 255)); } };
    for (let i = 0; i < at.length / 3; i += 3) { const c = (k: number): C => [at[(i + k) * 3]!, at[(i + k) * 3 + 1]!, at[(i + k) * 3 + 2]!, tint[(i + k) * 4]! / 255, tint[(i + k) * 4 + 1]! / 255, tint[(i + k) * 4 + 2]! / 255]; if (win) put(c(0), c(1), c(2), 2); else if (!open(at, i * 3)) for (let k = 0; k < 3; k++) { pos.push(...c(k).slice(0, 3)); col.push(255, 255, 255); } }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3)); geometry.setAttribute("tint", new THREE.BufferAttribute(Uint8Array.from({ length: (col.length / 3) * 4 }, (_, i) => (i % 4 < 3 ? col[Math.floor(i / 4) * 3 + (i % 4)]! : 255)), 4, true)); return { mat: p.mat, geometry };
  });
}
/** A part list as a ray structure, in the same format as a map tile's. */
function trace(parts: CarPart[], glass?: Shape["glass"]): { structure: Structure; quant: Quant } {
  if (glass) parts = cut(parts, glass);
  const box = new THREE.Box3(); for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); }
  const quant: Quant = { min: box.min.toArray(), size: box.max.clone().sub(box.min).toArray() }, n = parts.reduce((k, p) => k + p.geometry.getAttribute("position").count, 0);
  const positions = new Uint16Array(n * 3), index = new Uint32Array(n), attributes = new Uint16Array(n); let v = 0;
  for (const p of parts) { const a = p.geometry.getAttribute("position").array, t = p.geometry.getAttribute("tint").array; for (let i = 0; i < a.length / 3; i++, v++) { const o = i - (i % 3), s = specOf(p.mat), own = /inside|driver/.test(p.mat), c = p.mat === "car.skin" ? [0.45, 0.27, 0.19] : s.colour.map((x, k) => (own ? (x * t[o * 4 + k]!) / 255 : x)), room = own || p.mat === "car.lining" || p.mat === "car.skin" ? 7 : 0; for (let k = 0; k < 3; k++) positions[v * 3 + k] = Math.round(((a[i * 3 + k]! - quant.min[k]!) / quant.size[k]!) * 65535); index[v] = v; attributes[v] = [pack565(...(c as Tone)), s.class === CLASS.glow ? CLASS.plain : s.class, room][v % 3]!; } }
  return { structure: buildStructure({ positions, stride: 3, index, attributes }, quant).structure, quant };
}
export interface CarModel { kind: CarKind; /** Shape.glass, for the painter. */ glass: number[]; body: CarPart[]; /** Its windows. */ panes: ReturnType<typeof paneOf>; /** How much higher its driver sits. */ raised: number; cockpit: Cockpit; wheel: CarPart[]; bodyRays: ReturnType<typeof trace>; wheelRays: ReturnType<typeof trace>; /** For a car somebody gets into: its driver's door, and a steering wheel that turns. */ door?: { parts: CarPart[]; panes: ReturnType<typeof paneOf>; rays: ReturnType<typeof trace> }; steering?: { parts: CarPart[]; rays: ReturnType<typeof trace> } }
export const WHEELS: V[] = [[-0.79, 0.312, -1.32], [0.79, 0.312, -1.32], [-0.79, 0.312, 1.3], [0.79, 0.312, 1.3]];
let round: { wheel: CarPart[]; wheelRays: ReturnType<typeof trace> } | null = null;
/** `bare`: without lining, seats and wheel, for whoever fits it out otherwise (police/cars.ts). */
export function makeCar(kind: CarKind, bare = false, opens = false): CarModel { if (!round) { const w = wheel(); round = { wheel: w, wheelRays: trace(w) }; } const own = opens ? { card: new Shell(), wheel: new Shell(), clear: [] as number[] } : undefined, { parts: all, panes } = body(kind, bare, own); let b = all, more: Pick<CarModel, "door" | "steering"> = {};
  if (own) { /* The card is cut as the skin is: asked for as if it were skin. */ const cut_ = unhinge(all), card = unhinge(own.card.parts(0.8).map((p) => ({ mat: "car.paint", geometry: p.geometry }))), back = (l: CarPart[]): CarPart[] => l.map((p) => ({ mat: "car.inside", geometry: p.geometry })), sides = new Shell(); jamb(kind, sides); const rim = sides.parts(0.8), parts = [...cut_.door, ...back(card.door), ...rim]; b = [...cut_.stays, ...back(card.stays), ...rim]; const w = own.wheel.parts(0.6); more = { door: { parts, panes: paneOf(own.clear), rays: trace(parts, SHAPES[kind].glass) }, ...(w.length && { steering: { parts: w, rays: trace(w) } }) }; }
  return { ...more, kind, glass: SHAPES[kind].glass, body: b, panes, raised: raised(SHAPES[kind]), cockpit: cockpit(SHAPES[kind]), ...round, bodyRays: trace(b, SHAPES[kind].glass) }; }
