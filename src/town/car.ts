// A car: one smooth skin lofted along its length from a few curves, wheels that turn inside real arches, and glass. What is
// too fine for the shape (shut lines, lamps, grille, plates, trim) is painted on by gpu/car.wgsl.ts from the same numbers.
import * as THREE from "three";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { CLASS, specOf } from "./materials.js";
type V = [number, number, number];
export interface CarPart { mat: string; geometry: THREE.BufferGeometry }
export type CarKind = "saloon" | "hatch" | "tall";
type Curve = readonly (readonly [number, number])[];
/** A smooth curve through its points that never overshoots them. */
function along(c: Curve, z: number): number {
  let i = 0; while (i < c.length - 2 && z > c[i + 1]![0]) i++; const [x0, y0] = c[i]!, [x1, y1] = c[i + 1]!, d = x1 - x0, t = Math.min(1, Math.max(0, (z - x0) / d)), slope = (k: number): number => { if (k <= 0 || k >= c.length - 1) return 0; const a = (c[k]![1] - c[k - 1]![1]) / (c[k]![0] - c[k - 1]![0]), b = (c[k + 1]![1] - c[k]![1]) / (c[k + 1]![0] - c[k]![0]); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const e = (k: number): number => (k === 0 ? (c[1]![1] - c[0]![1]) / (c[1]![0] - c[0]![0]) : k === c.length - 1 ? (c[k]![1] - c[k - 1]![1]) / (c[k]![0] - c[k - 1]![0]) : slope(k)), m0 = e(i) * d, m1 = e(i + 1) * d, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * m1;
}
interface Shape { /** Half the width; the floor; the shoulder; the top along the middle; and half the width of the top. */ wide: Curve; floor: Curve; belt: Curve; top: Curve; crown: Curve; /** Windscreen's foot and head, back window's head and foot. */ glass: [number, number, number, number] }
const WIDE: Curve = [[-2.2, 0.5], [-2.13, 0.70], [-1.95, 0.82], [-1.6, 0.885], [-0.6, 0.90], [0.6, 0.90], [1.5, 0.895], [1.95, 0.85], [2.13, 0.76], [2.2, 0.6]], FLOOR: Curve = [[-2.2, 0.36], [-2.1, 0.24], [-1.7, 0.19], [1.7, 0.20], [2.08, 0.27], [2.2, 0.42]];
const SHAPES: Record<CarKind, Shape> = {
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
function body(kind: CarKind): CarPart[] {
  const s = new Shell(), S = SHAPES[kind], M = 68, zs = Array.from({ length: M + 1 }, (_, i) => { const t = i / M; return -2.2 + 4.4 * (t - 0.62 * Math.sin(t * 2 * Math.PI) / (2 * Math.PI)); });
  // Half a section, from the sill up and over to the middle: which strip each step belongs to, too.
  const half = (z: number): V[] => {
    const w = along(S.wide, z), f = along(S.floor, z), b = along(S.belt, z), t = Math.max(b, along(S.top, z)), k = Math.min(w * 0.96, along(S.crown, z)), up = t - b, e = t - Math.min(0.055, 0.02 + up * 0.12), side: [number, number][] = [[w * 0.86, f], [w * 0.955, f + 0.035], [w * 0.985, f + (b - f) * 0.22], [w, f + (b - f) * 0.45], [w * 0.998, f + (b - f) * 0.66], [w * 0.975, f + (b - f) * 0.84], [w * 0.955, b - (b - f) * 0.045], [w * 0.93, b]], out: V[] = side.map(([x, y]) => [x, y, z]);
    for (let i = 1; i <= 6; i++) { const u = i / 6, belly = Math.sin(u * Math.PI) * 0.022 * Math.min(1, up * 4); out.push([w * 0.93 + (k + 0.012 - w * 0.93) * u + belly, b + (e - b) * u, z]); }
    for (const [x, y] of [[0.965, 0.42], [0.88, 0.72], [0.72, 0.88], [0.5, 0.96], [0.25, 0.99], [0, 1]] as const) out.push([k * x, e + (t - e) * y, z]); return out;
  }; const BELT = 7, EDGE = 13;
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
    for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) s.quad("car.trim", at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)); s.box("car.glass", c[0] - 0.08, c[0] + 0.08, c[1] - 0.045, c[1] + 0.045, c[2] + 0.034, c[2] + 0.038); s.box("car.dark", x * (w * 0.88), c[0], y - 0.01, y + 0.025, -0.70, -0.665);
  }
  return s.parts(0.80);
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
/** What a ray takes each part of the skin for: glass where there is glass. */
function seenAs(mat: string, z: number, u: number, g: Shape["glass"]): string { if (mat === "car.side") return u > 0.08 && z > g[0] + 0.25 && z < g[3] - 0.3 ? "car.glass" : "car.paint"; if (mat === "car.top") return (z > g[0] && z < g[1]) || (z > g[2] && z < g[3]) ? "car.glass" : "car.paint"; return mat === "car.trim" ? "car.dark" : mat; }
/** A part list as a ray structure, in the same format as a map tile's. */
function trace(parts: CarPart[], glass?: Shape["glass"]): { structure: Structure; quant: Quant } {
  // The skin over a wheel is cut away as it is drawn, so light must get in there too.
  const open = (a: ArrayLike<number>, o: number): boolean => { const m = (k: number): number => (a[o + k]! + a[o + 3 + k]! + a[o + 6 + k]!) / 3; return Math.abs(m(0)) > 0.5 && WHEELS.some((w) => Math.hypot(m(2) - w[2], m(1) - 0.312) < ARCH); };
  if (glass) parts = parts.map((p) => { if (p.mat !== "car.paint") return p; const geometry = new THREE.BufferGeometry(), keep: number[] = [], a = p.geometry.getAttribute("position").array; for (let i = 0; i < a.length / 3; i += 3) if (!open(a, i * 3)) keep.push(i, i + 1, i + 2); for (const n of ["position", "tint"]) { const from = p.geometry.getAttribute(n) as THREE.BufferAttribute, w = from.itemSize, to = new (from.array.constructor as Float32ArrayConstructor)(keep.length * w); keep.forEach((v, k) => { for (let c = 0; c < w; c++) to[k * w + c] = from.array[v * w + c]!; }); geometry.setAttribute(n, new THREE.BufferAttribute(to, w, from.normalized)); } return { mat: p.mat, geometry }; });
  const box = new THREE.Box3(); for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); }
  const quant: Quant = { min: box.min.toArray(), size: box.max.clone().sub(box.min).toArray() }, n = parts.reduce((k, p) => k + p.geometry.getAttribute("position").count, 0);
  const positions = new Uint16Array(n * 3), index = new Uint32Array(n), attributes = new Uint16Array(n); let v = 0;
  for (const p of parts) { const a = p.geometry.getAttribute("position").array, t = p.geometry.getAttribute("tint").array; for (let i = 0; i < a.length / 3; i++, v++) { const o = i - (i % 3), s = specOf(glass ? seenAs(p.mat, (a[o * 3 + 2]! + a[o * 3 + 5]! + a[o * 3 + 8]!) / 3, t[o * 4]! / 255, glass) : p.mat); for (let k = 0; k < 3; k++) positions[v * 3 + k] = Math.round(((a[i * 3 + k]! - quant.min[k]!) / quant.size[k]!) * 65535); index[v] = v; attributes[v] = [pack565(...s.colour), s.class === CLASS.glow ? CLASS.plain : s.class, 0][v % 3]!; } }
  return { structure: buildStructure({ positions, stride: 3, index, attributes }, quant).structure, quant };
}
export interface CarModel { kind: CarKind; /** Shape.glass, for the painter. */ glass: number[]; body: CarPart[]; wheel: CarPart[]; bodyRays: ReturnType<typeof trace>; wheelRays: ReturnType<typeof trace> }
export const WHEELS: V[] = [[-0.79, 0.312, -1.32], [0.79, 0.312, -1.32], [-0.79, 0.312, 1.3], [0.79, 0.312, 1.3]];
let round: { wheel: CarPart[]; wheelRays: ReturnType<typeof trace> } | null = null;
export function makeCar(kind: CarKind): CarModel { if (!round) { const w = wheel(); round = { wheel: w, wheelRays: trace(w) }; } const b = body(kind); return { kind, glass: SHAPES[kind].glass, body: b, ...round, bodyRays: trace(b, SHAPES[kind].glass) }; }
