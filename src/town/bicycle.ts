// A town bicycle, step-through, worked out from real sizes: 28 inch wheels, 1.10 m between the axles, 170 mm cranks, one
// chainring and seven sprockets. In its own frame it stands on y = 0 and heads toward +z, as people do; +x is its left, and
// the chain is on its right. What turns or slides is a part of its own (PARTS), and the chain is laid link by link.
import * as THREE from "three";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { CLASS, specOf } from "./materials.js";
type V = readonly [number, number, number];
const RAD = Math.PI / 180, TAU = Math.PI * 2, PITCH = 0.0127;
/** How far back both the steering and the seat tube lean, from upright. */ const TILT = 21 * RAD, C = Math.cos(TILT), S = Math.sin(TILT);
export const DIM = {
  wheel: 0.347, rear: -0.46, front: 0.64, base: 1.10, bottom: 0.285, crank: 0.17, pedal: 0.128, /** From a pedal's axle up to what a sole stands on. */ tread: 0.011,
  /** A place on the steering axis, and the way up it. */ head: [0, 0.327, 0.5886] as V, up: [0, C, -S] as V,
  /** The middle of the left grip, and the way it runs outward. */ grip: [0.277, 1.035, 0.232] as V, along: [0.766, -0.06, -0.64] as V, ring: 42, sprockets: [28, 24, 21, 19, 17, 15, 13] as const, line: -0.044,
  /** The stand folds about this; its foot when it is down, and when it is up. */ stand: { at: [0.072, 0.335, -0.43] as V, down: [0.205, 0.029, -0.36] as V, up: [0.092, 0.392, -0.752] as V }, /** How far it leans on its stand. */ rest: 8 * RAD,
};
/** Where the saddle is, `up` the seat tube from the bottom bracket. */ export const seatAt = (up: number, out: THREE.Vector3): THREE.Vector3 => out.set(0, DIM.bottom + up * C, -up * S);
/** Metres a turn of the cranks goes, by gear. */ export const reachOf = (gear: number): number => (DIM.ring / DIM.sprockets[gear]!) * TAU * DIM.wheel;
export interface BikePart { mat: string; geometry: THREE.BufferGeometry }
export const PARTS = ["frame", "steer", "front", "rear", "cogs", "crank", "pedal", "saddle", "stand"] as const;
export type PartName = (typeof PARTS)[number];

// Four materials between them all, and colour from the tint: each moving part needs its own copy of every material it uses.
const PAINT = "bike.paint", METAL = "bike.metal", MATT = "bike.matt", LAMP = "bike.lamp";
type Tone = readonly [number, number, number]; const WHITE: Tone = [1, 1, 1], STEEL: Tone = [0.62, 0.62, 0.64], ALLOY: Tone = [0.74, 0.75, 0.77], DARK: Tone = [0.16, 0.16, 0.17], RUBBER: Tone = [0.026, 0.026, 0.028], BLACK: Tone = [0.035, 0.035, 0.038], HIDE: Tone = [0.20, 0.095, 0.045], AMBER: Tone = [0.85, 0.32, 0.03], RED: Tone = [0.55, 0.02, 0.02], CLEAR: Tone = [0.8, 0.82, 0.84], WALL: Tone = [0.34, 0.25, 0.15];
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), v3 = (p: V): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]);
/** Collects shapes, each with its own true normals. */
class Bench {
  private readonly by = new Map<string, { p: number[]; n: number[]; t: number[] }>(); /** Everything put down is carried by this. */ readonly m = new THREE.Matrix4(); /** Turn it inside out: for the other side of a mirror. */ private readonly nm = new THREE.Matrix3();
  private put(mat: string, tone: Tone, p: THREE.Vector3, n: THREE.Vector3): void { let l = this.by.get(mat); if (!l) this.by.set(mat, (l = { p: [], n: [], t: [] })); A.copy(p).applyMatrix4(this.m); B.copy(n).applyMatrix3(this.nm.getNormalMatrix(this.m)).normalize(); l.p.push(A.x, A.y, A.z); l.n.push(B.x, B.y, B.z); l.t.push(...tone); }
  tri(mat: string, tone: Tone, p: THREE.Vector3[], n: THREE.Vector3[]): void { const flip = this.m.determinant() < 0; for (const i of flip ? [0, 2, 1] : [0, 1, 2]) this.put(mat, tone, p[i]!, n[i]!); }
  quad(mat: string, tone: Tone, a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n?: THREE.Vector3[]): void { const f = n ?? Array.from({ length: 4 }, () => new THREE.Vector3().copy(b).sub(a).cross(D.copy(c).sub(a)).normalize()); this.tri(mat, tone, [a, b, c], [f[0]!, f[1]!, f[2]!]); this.tri(mat, tone, [a, c, d], [f[0]!, f[2]!, f[3]!]); }
  /** A bar along a line of points, round, `flat` times as deep as it is wide. */
  tube(mat: string, tone: Tone, line: THREE.Vector3[], r: number | ((u: number) => number), sides = 10, cap = true, flat = 1, wide = new THREE.Vector3(1, 0, 0)): void {
    const n = line.length, at = (i: number): THREE.Vector3 => line[i]!, dir = (i: number): THREE.Vector3 => at(Math.min(n - 1, i + 1)).clone().sub(at(Math.max(0, i - 1))).normalize(), rings: { p: THREE.Vector3[]; n: THREE.Vector3[] }[] = []; let x = wide.clone();
    for (let i = 0; i < n; i++) { const d = dir(i); x.addScaledVector(d, -x.dot(d)); if (x.lengthSq() < 1e-6) x.set(0, 0, 1).addScaledVector(d, -d.z); x.normalize(); const y = d.clone().cross(x), R = typeof r === "number" ? r : r(i / (n - 1)), p: THREE.Vector3[] = [], q: THREE.Vector3[] = []; for (let k = 0; k <= sides; k++) { const a = (k / sides) * TAU, c = Math.cos(a), s = Math.sin(a); p.push(at(i).clone().addScaledVector(x, c * R).addScaledVector(y, s * R * flat)); q.push(new THREE.Vector3().addScaledVector(x, c * flat).addScaledVector(y, s).normalize()); } rings.push({ p, n: q }); x = x.clone(); }
    for (let i = 0; i + 1 < n; i++) for (let k = 0; k < sides; k++) { const a = rings[i]!, b = rings[i + 1]!; this.quad(mat, tone, a.p[k]!, a.p[k + 1]!, b.p[k + 1]!, b.p[k]!, [a.n[k]!, a.n[k + 1]!, b.n[k + 1]!, b.n[k]!]); }
    if (cap) for (const e of [0, n - 1]) { const g = rings[e]!, N = dir(e).multiplyScalar(e ? 1 : -1); for (let k = 0; k < sides; k++) this.tri(mat, tone, e ? [at(e), g.p[k]!, g.p[k + 1]!] : [at(e), g.p[k + 1]!, g.p[k]!], [N, N, N]); }
  }
  rod(mat: string, tone: Tone, a: V, b: V, r: number, sides = 8, cap = true): void { this.tube(mat, tone, [v3(a), v3(b)], r, sides, cap); }
  /** Something turned on a lathe: [along x, radius] by [along x, radius], round an axis through `at`. Corners sharper than about 30 degrees stay corners. */
  turn(mat: string, tone: Tone, at: V, line: readonly (readonly [number, number])[], seg = 32, from = 0, to = TAU, closed = false): void {
    const L = closed ? [...line, line[0]!] : line, face = L.slice(1).map(([x, r], i) => { const dx = x - L[i]![0], dr = r - L[i]![1], l = Math.hypot(dx, dr) || 1; return [-dr / l, dx / l] as const; }), pt = (x: number, r: number, a: number): THREE.Vector3 => new THREE.Vector3(at[0] + x, at[1] + Math.sin(a) * r, at[2] + Math.cos(a) * r), nm = (n: readonly [number, number], a: number): THREE.Vector3 => new THREE.Vector3(n[0], Math.sin(a) * n[1], Math.cos(a) * n[1]).normalize();
    const soft = (i: number, j: number): readonly [number, number] => { const a = face[i]!, k = closed ? (j + face.length) % face.length : j, b = face[k]; if (!b || a[0] * b[0] + a[1] * b[1] < 0.86) return a; return [a[0] + b[0], a[1] + b[1]]; };
    for (let i = 0; i < face.length; i++) { const [x0, r0] = L[i]!, [x1, r1] = L[i + 1]!, n0 = soft(i, i - 1), n1 = soft(i, i + 1); for (let k = 0; k < seg; k++) { const a = from + ((to - from) * k) / seg, b = from + ((to - from) * (k + 1)) / seg; this.quad(mat, tone, pt(x0, r0, a), pt(x1, r1, a), pt(x1, r1, b), pt(x0, r0, b), [nm(n0, a), nm(n1, a), nm(n1, b), nm(n0, b)]); } }
  }
  box(mat: string, tone: Tone, c: V, h: V): void { const p = ([i, j, k]: readonly [number, number, number]): THREE.Vector3 => new THREE.Vector3(c[0] + (i ? h[0] : -h[0]), c[1] + (j ? h[1] : -h[1]), c[2] + (k ? h[2] : -h[2])); for (const [a, b, d, e] of [[[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]] as const) this.quad(mat, tone, p(a), p(b), p(d), p(e)); }
  /** Both sides of the bicycle at once. */
  pair(f: (side: 1 | -1) => void): void { const was = this.m.clone(); f(1); this.m.multiply(new THREE.Matrix4().makeScale(-1, 1, 1)); f(-1); this.m.copy(was); }
  parts(): BikePart[] {
    return [...this.by].map(([mat, { p, n, t }]) => { const g = new THREE.BufferGeometry(), c = p.length / 3, N = new Int8Array(c * 4), T = new Uint8Array(c * 4).fill(255); for (let i = 0; i < c; i++) for (let k = 0; k < 3; k++) { N[i * 4 + k] = Math.round(n[i * 3 + k]! * 127); T[i * 4 + k] = Math.round(Math.sqrt(t[i * 3 + k]!) * 255); }
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(T, 4, true)); g.computeBoundingSphere(); return { mat, geometry: g }; });
  }
}
const line = (pts: V[], n = 24): THREE.Vector3[] => new THREE.CatmullRomCurve3(pts.map(v3), false, "centripetal").getPoints(n);
const axis = (y: number): V => { const t = (y - DIM.head[1]) / C; return [0, y, DIM.head[2] - t * S]; };

function frame(): BikePart[] {
  const b = new Bench(), bb: V = [0, DIM.bottom, 0], seat = (u: number, x = 0): V => [x, DIM.bottom + u * C, -u * S], ax: V = [0, DIM.wheel, DIM.rear];
  b.tube(PAINT, WHITE, [v3(seat(0)), v3(seat(0.435))], 0.0145, 16); b.tube(PAINT, WHITE, [v3(axis(0.705)), v3(axis(0.855))], 0.018, 18); for (const y of [0.703, 0.857]) b.tube(METAL, STEEL, [v3(axis(y - 0.007)), v3(axis(y + 0.007))], 0.0215, 18);
  // Two tubes that swoop down together from the head, low enough to step through.
  b.tube(PAINT, WHITE, new THREE.QuadraticBezierCurve3(v3(axis(0.815)), new THREE.Vector3(0, 0.49, 0.215), v3(seat(0.15))).getPoints(22), 0.0135, 14, false); b.tube(PAINT, WHITE, new THREE.QuadraticBezierCurve3(v3(axis(0.735)), new THREE.Vector3(0, 0.44, 0.215), v3(bb)).getPoints(22), 0.0155, 14, false);
  b.turn(PAINT, WHITE, bb, [[-0.034, 0], [-0.034, 0.0205], [0.034, 0.0205], [0.034, 0]], 24); b.turn(METAL, DARK, bb, [[-0.040, 0], [-0.040, 0.017], [0.040, 0.017], [0.040, 0]], 20);
  b.pair((s) => {
    b.tube(PAINT, WHITE, line([[0.022, 0.288, -0.012], [0.038, 0.297, -0.075], [0.044, 0.312, -0.20], [0.060, 0.340, -0.42], [0.066, 0.346, -0.452]]), (u) => 0.0095 - 0.002 * u, 10); b.tube(PAINT, WHITE, line([[0.012, 0.655, -0.150], [0.033, 0.600, -0.196], [0.050, 0.470, -0.330], [0.066, 0.360, -0.450]]), 0.0072, 10);
    b.box(PAINT, WHITE, [0.066, 0.350, -0.457], [0.003, 0.021, 0.017]); b.turn(METAL, STEEL, [0.066, DIM.wheel, DIM.rear], [[0.003, 0], [0.003, 0.012], [0.006, 0.012], [0.006, 0.0085], [0.013, 0.0085], [0.013, 0]], 6);
    // The carrier: a flat hoop on two legs a side, with bars across.
    b.tube(MATT, BLACK, line([[0, 0.748, -0.205], [0.045, 0.748, -0.212], [0.062, 0.748, -0.245], [0.062, 0.748, -0.62], [0.045, 0.748, -0.66], [0, 0.748, -0.667]], 30), 0.005, 8); b.rod(MATT, BLACK, [0.062, 0.746, -0.36], [0.072, 0.368, -0.455], 0.004); b.rod(MATT, BLACK, [0.062, 0.746, -0.56], [0.072, 0.368, -0.463], 0.004); b.rod(MATT, BLACK, [0.028, 0.748, -0.21], [0.028, 0.748, -0.66], 0.0035); b.rod(METAL, STEEL, [0.050, 0.744, -0.22], [0.011, 0.665, -0.150], 0.0032);
    b.rod(METAL, STEEL, [0.027, 0.530, -0.788 + 0.012], [0.069, 0.350, -0.468], 0.0018, 6); b.rod(METAL, STEEL, [0.027, 0.716, -0.56], [0.069, 0.352, -0.466], 0.0018, 6);
    // Cords from the hub to the mudguard, close together: they keep a coat or a skirt out of the spokes.
    for (let i = 0; i < 17; i++) { const a = (22 + i * 9.6) * RAD, c = Math.cos(a), h = Math.sin(a); b.rod(MATT, BLACK, [0.047, DIM.wheel + 0.030 * h, DIM.rear + 0.030 * c], [0.0265, DIM.wheel + 0.352 * h, DIM.rear + 0.352 * c], 0.0008, 4, false); }
    // Brake arms on the seat stays, and the block each presses on the rim.
    b.tube(METAL, DARK, line([[0.043, 0.548, -0.268], [0.038, 0.585, -0.256], [0.027, 0.655, -0.238]], 8), 0.0055, 8, true, 0.7); b.box(MATT, RUBBER, [0.0185, 0.603, -0.243 + 0.006], [0.005, 0.006, 0.026]); if (s > 0) b.rod(METAL, STEEL, [0.027, 0.655, -0.238], [-0.027, 0.655, -0.238], 0.0012, 5);
  });
  for (const z of [-0.29, -0.42, -0.55]) b.rod(MATT, BLACK, [-0.06, 0.748, z], [0.06, 0.748, z], 0.0035); guard(b, DIM.rear, 14, 196);
  // Lamp and reflector behind, on the end of the carrier.
  b.box(MATT, BLACK, [0, 0.722, -0.676], [0.045, 0.020, 0.010]); b.box(LAMP, RED, [0, 0.728, -0.688], [0.036, 0.009, 0.004]); b.box(METAL, RED, [0, 0.709, -0.687], [0.036, 0.007, 0.0025]);
  // The chain's guard: a slim cover over its upper run. And the arm the rear gears hang from.
  { const top: V[] = [[-0.060, 0.372, 0.075], [-0.060, 0.388, 0.02], [-0.060, 0.391, -0.06], [-0.060, 0.408, -0.30]]; b.tube(PAINT, WHITE, line(top, 18), 0.017, 10, true, 0.16); b.rod(METAL, STEEL, [-0.056, 0.385, -0.05], [-0.018, 0.40, -0.043], 0.0025, 6); }
  b.tube(METAL, DARK, [new THREE.Vector3(-0.072, 0.336, -0.465), new THREE.Vector3(-0.074, 0.292, -0.470), new THREE.Vector3(-0.060, 0.262, -0.462)], 0.008, 8);
  cable(b, [[0.012, 0.79, 0.425], [0.017, 0.62, 0.32], [0.017, 0.47, 0.165], [0.016, 0.455, 0.02], [0.017, 0.52, -0.085], [0.016, 0.64, -0.165], [0.027, 0.655, -0.235]]); cable(b, [[-0.012, 0.79, 0.425], [-0.018, 0.55, 0.30], [-0.018, 0.36, 0.12], [-0.026, 0.268, 0.0], [-0.052, 0.300, -0.20], [-0.076, 0.325, -0.42], [-0.074, 0.295, -0.468]]); b.rod(METAL, ALLOY, seat(0.425, 0.017), seat(0.425, -0.017), 0.006); b.tube(METAL, ALLOY, [v3(seat(0.418)), v3(seat(0.434))], 0.0175, 16); b.tube(METAL, ALLOY, line([seat(0.426, 0.017), [0.024, 0.68, -0.17], [0.020, 0.672, -0.198]], 8), 0.0035, 6);
  return b.parts();
}
const cable = (b: Bench, pts: V[]): void => b.tube(MATT, BLACK, line(pts, 30), 0.0024, 6);
/** A mudguard over a wheel, from one angle to another: nought is straight ahead, 90 on top. */
function guard(b: Bench, z: number, from: number, to: number): void { const R = 0.366; b.turn(PAINT, WHITE, [0, DIM.wheel, z], [[-0.026, R - 0.013], [-0.022, R - 0.004], [-0.011, R], [0.011, R], [0.022, R - 0.004], [0.026, R - 0.013], [0.025, R - 0.0142], [0.021, R - 0.0058], [0.010, R - 0.002], [-0.010, R - 0.002], [-0.021, R - 0.0058], [-0.025, R - 0.0142]], 40, from * RAD, to * RAD, true); }

/** Everything that turns with the bars, where it is when they are straight. */
function steer(): BikePart[] {
  const b = new Bench(), G = v3(DIM.grip), U = v3(DIM.along).normalize(), hub: V = [0, DIM.wheel, DIM.front];
  b.tube(METAL, ALLOY, [v3(axis(0.695)), v3(axis(0.955))], 0.0112, 14); b.tube(METAL, ALLOY, line([axis(0.945), [0, 0.972, 0.352], [0, 0.985, 0.385]], 10), 0.0125, 14); b.turn(METAL, ALLOY, [0, 0.985, 0.388], [[-0.022, 0], [-0.022, 0.0185], [0.022, 0.0185], [0.022, 0]], 18);
  b.box(PAINT, WHITE, [0, 0.690, 0.4495], [0.046, 0.013, 0.014]);
  b.pair((s) => {
    b.tube(PAINT, WHITE, line([[0.040, 0.692, 0.449], [0.046, 0.600, 0.486], [0.049, 0.470, 0.545], [0.050, 0.385, 0.612], [0.050, 0.349, 0.638]]), (u) => 0.0125 - 0.005 * u, 12); b.box(PAINT, WHITE, [0.050, 0.347, 0.640], [0.003, 0.012, 0.011]); b.turn(METAL, STEEL, [0.050, hub[1], hub[2]], [[0.003, 0], [0.003, 0.0115], [0.006, 0.0115], [0.006, 0.008], [0.012, 0.008], [0.012, 0]], 6);
    // Bars swept back, a grip with rings in it, and the lever in front of it.
    const bar = line([[0, 0.985, 0.388], [0.055, 0.986, 0.389], [0.115, 1.012, 0.386], [0.170, 1.038, 0.350], G.clone().addScaledVector(U, -0.062).toArray() as unknown as V, G.clone().addScaledVector(U, 0.066).toArray() as unknown as V], 40); b.tube(METAL, ALLOY, bar, 0.0111, 14); const g = (t: number): THREE.Vector3 => G.clone().addScaledVector(U, t); b.tube(MATT, BLACK, Array.from({ length: 41 }, (_, i) => g(-0.060 + 0.13 * (i / 40))), (u) => (u > 0.955 ? 0.0185 : 0.0152 + 0.0010 * Math.sin(u * 95)), 14);
    const F = new THREE.Vector3(-U.z, 0, U.x).normalize(), L = (t: number, f: number, y: number): V => g(t).addScaledVector(F, f).setY(G.y + y).toArray() as unknown as V; b.tube(METAL, DARK, [v3(L(-0.088, 0.0, 0.008)), v3(L(-0.080, 0.022, 0.0)), v3(L(-0.074, 0.036, -0.005))], 0.0095, 10); b.tube(METAL, ALLOY, line([L(-0.076, 0.030, -0.004), L(-0.050, 0.046, -0.014), L(0.0, 0.052, -0.022), L(0.045, 0.050, -0.024), L(0.058, 0.054, -0.024)], 16), 0.0052, 8, true, 0.55, new THREE.Vector3(0, 1, 0));
    cable(b, s > 0 ? [L(-0.088, 0.012, 0.002), [0.150, 1.03, 0.445], [0.070, 0.97, 0.490], [0.024, 0.88, 0.462], [0.012, 0.79, 0.425]] : [L(-0.088, 0.012, 0.002), [0.140, 1.03, 0.450], [0.066, 0.95, 0.500], [0.050, 0.80, 0.490], [0.030, 0.727, 0.470]]);
    b.tube(METAL, DARK, line([[0.044, 0.600, 0.505], [0.040, 0.640, 0.494], [0.029, 0.712, 0.476]], 8), 0.0055, 8, true, 0.7); b.box(MATT, RUBBER, [0.0185, 0.642, 0.506], [0.005, 0.006, 0.024]); b.rod(METAL, STEEL, [0.027, 0.36, 0.281], [0.051, 0.349, 0.628], 0.0018, 6); b.rod(METAL, STEEL, [0.027, 0.60, 0.905], [0.051, 0.353, 0.646], 0.0018, 6);
  });
  guard(b, DIM.front, 38, 190); b.rod(METAL, STEEL, [-0.029, 0.712, 0.476], [0.029, 0.712, 0.476], 0.0012, 5);
  // The lamp on the crown, its glass, and a clear reflector under it. The bell, by the left thumb.
  const lamp = (m: string, t: Tone, l: [number, number][]): void => { const was = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeTranslation(0, 0.782, 0.512)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)); b.turn(m, t, [0, 0, 0], l, 24); b.m.copy(was); }; lamp(MATT, BLACK, [[-0.040, 0], [-0.038, 0.013], [-0.020, 0.028], [0.018, 0.033], [0.026, 0.033], [0.026, 0.030], [0.018, 0.0285]]); lamp(METAL, ALLOY, [[0.018, 0.0285], [0.004, 0.018], [-0.002, 0.008]]); lamp(LAMP, CLEAR, [[0.019, 0.0286], [0.022, 0.016], [0.0232, 0]]); b.rod(METAL, DARK, [0, 0.755, 0.505], [0, 0.692, 0.460], 0.005); b.box(METAL, CLEAR, [0, 0.738, 0.532], [0.020, 0.010, 0.003]);
  { const at = G.clone().addScaledVector(U, -0.118), was = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeTranslation(at.x, at.y + 0.019, at.z)).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2)); b.turn(METAL, ALLOY, [0, 0, 0], [[0, 0.0285], [0.004, 0.0285], [0.013, 0.025], [0.020, 0.016], [0.0235, 0.006], [0.024, 0]], 28); b.turn(METAL, DARK, [0, 0, 0], [[-0.020, 0.0125], [-0.008, 0.0125], [-0.006, 0.016], [0.0, 0.026], [0.002, 0.026]], 20); b.m.copy(was); }
  return b.parts();
}

function wheel(rear: boolean): BikePart[] {
  const b = new Bench(), O: V = [0, 0, 0], R = DIM.wheel, seg = 72;
  // Tyre: a carcass, a worn-in crown, and blocks that stand 1.4 mm out of it, all inside the wheel's own size. The walls are tan.
  const w = 0.0185, c = R - 0.0195, tyre: [number, number][] = []; for (let i = 0; i <= 14; i++) { const a = (-128 + (256 * i) / 14) * RAD; tyre.push([Math.sin(a) * w, c + Math.cos(a) * 0.0181]); } b.turn(MATT, RUBBER, O, tyre.slice(3, 12), seg); b.turn(MATT, WALL, O, tyre.slice(0, 4), seg); b.turn(MATT, WALL, O, tyre.slice(11), seg);
  for (let i = 0; i < 84; i++) for (const s of [-1, 0, 1]) { const a = ((i + (s ? 0.5 : 0)) / 84) * TAU, da = (s ? 0.0072 : 0.0086) / R, tilt = s * 0.47, rad = (x: number): number => c + Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * 0.0181, p = (x: number, t: number, up: number): THREE.Vector3 => { const r = rad(x) + up * Math.cos(tilt), X = x + up * Math.sin(tilt); return new THREE.Vector3(X, Math.sin(a + t) * r, Math.cos(a + t) * r); }, x0 = s ? s * 0.0088 - 0.0032 : -0.0045, x1 = s ? s * 0.0088 + 0.0032 : 0.0045, h = 0.0013, sk = s * 0.35 * da; const q = [p(x0, -da - sk, h), p(x1, -da + sk, h), p(x1, da + sk, h), p(x0, da - sk, h)] as const, g = [p(x0, -da - sk, -0.001), p(x1, -da + sk, -0.001), p(x1, da + sk, -0.001), p(x0, da - sk, -0.001)] as const; b.quad(MATT, RUBBER, q[0], q[3], q[2], q[1]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; b.quad(MATT, RUBBER, q[k]!, q[j]!, g[j]!, g[k]!); } }
  // Rim: a hollow box with a hooked edge.
  b.turn(METAL, ALLOY, O, [[-0.0125, 0.3145], [-0.0130, 0.3000], [-0.0100, 0.2935], [0.0100, 0.2935], [0.0130, 0.3000], [0.0125, 0.3145], [0.0105, 0.3145], [0.0105, 0.3040], [-0.0105, 0.3040], [-0.0105, 0.3145]].reverse() as [number, number][], seg, 0, TAU, true);
  const F = rear ? 0.027 : 0.034, hub: [number, number][] = rear ? [[-0.058, 0], [-0.058, 0.012], [-0.030, 0.014], [-F - 0.0015, 0.024], [-F + 0.0015, 0.024], [-F + 0.004, 0.016], [F - 0.004, 0.016], [F - 0.0015, 0.024], [F + 0.0015, 0.024], [F + 0.004, 0.013], [0.062, 0.011], [0.062, 0]] : [[-0.047, 0], [-0.047, 0.010], [-F - 0.003, 0.012], [-F - 0.0015, 0.0205], [-F + 0.0015, 0.0205], [-F + 0.005, 0.0125], [F - 0.005, 0.0125], [F - 0.0015, 0.0205], [F + 0.0015, 0.0205], [F + 0.003, 0.012], [0.047, 0.010], [0.047, 0]]; b.turn(METAL, ALLOY, O, hub, 24);
  // Thirty-six spokes crossed three times: half pull, half are pulled.
  const r0 = rear ? 0.0215 : 0.0185, n = 36; for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1, pull = (i >> 1) % 2 ? 1 : -1, at = (i / n) * TAU, out = at + pull * (3 * 2 * TAU) / n * 1.15, p: V = [side * F, Math.sin(out) * r0, Math.cos(out) * r0], q: V = [side * 0.002, Math.sin(at) * 0.294, Math.cos(at) * 0.294]; b.tube(METAL, STEEL, [v3(p), v3(q)], 0.0011, 4, false); b.tube(METAL, ALLOY, [v3(q).lerp(v3(p), 0.045), v3(q)], 0.0021, 5, false); }
  b.rod(METAL, STEEL, [0, 0, -0.294], [0, 0, -0.258], 0.003); b.rod(MATT, BLACK, [0, 0, -0.272], [0, 0, -0.255], 0.0042); for (const a of [0.9, 0.9 + Math.PI]) { const m = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeRotationX(a)); b.box(METAL, AMBER, [0, 0, 0.205], [0.004, 0.036, 0.013]); b.m.copy(m); }
  return b.parts();
}
/** A toothed wheel, flat, `x` metres along the axle. */
function toothed(b: Bench, tone: Tone, x: number, teeth: number, thick: number, hole: number): void {
  const r = (teeth * PITCH) / TAU, h = thick / 2, p = (X: number, a: number, R: number): THREE.Vector3 => new THREE.Vector3(X, Math.sin(a) * R, Math.cos(a) * R); b.turn(METAL, tone, [x, 0, 0], [[-h, r - 0.004], [h, r - 0.004], [h, hole], [-h, hole]], Math.max(24, teeth), 0, TAU, true);
  for (let i = 0; i < teeth; i++) { const a = (i / teeth) * TAU, d = TAU / teeth, q = [a - 0.42 * d, a - 0.12 * d, a + 0.12 * d, a + 0.42 * d], R = [r - 0.0042, r + 0.0032, r + 0.0032, r - 0.0042], s = [0, 1, 2, 3].map((k) => [p(x - h, q[k]!, R[k]!), p(x + h, q[k]!, R[k]!)] as const); b.quad(METAL, tone, s[0]![0], s[1]![0], s[2]![0], s[3]![0]); b.quad(METAL, tone, s[3]![1], s[2]![1], s[1]![1], s[0]![1]); for (let k = 0; k < 3; k++) b.quad(METAL, tone, s[k]![0], s[k]![1], s[k + 1]![1], s[k + 1]![0]); }
}
export const cogX = (gear: number): number => -0.0335 - 0.0033 * gear;
function cogs(): BikePart[] { const b = new Bench(); DIM.sprockets.forEach((t, i) => toothed(b, STEEL, cogX(i), t, 0.0018, 0.016)); b.turn(METAL, DARK, [0, 0, 0], [[-0.056, 0], [-0.056, 0.0165], [-0.031, 0.0165], [-0.031, 0]], 18); return b.parts(); }
/** Ring and both arms, the right one straight ahead. */
function crank(): BikePart[] {
  const b = new Bench(), K = DIM.crank; toothed(b, ALLOY, DIM.line, DIM.ring, 0.0022, 0.066); for (let i = 0; i < 5; i++) { const m = b.m.clone(); b.m.multiply(new THREE.Matrix4().makeRotationX((i / 5) * TAU)); b.tube(METAL, ALLOY, [new THREE.Vector3(DIM.line - 0.004, 0, 0.012), new THREE.Vector3(DIM.line - 0.003, 0, 0.070)], (u) => 0.011 - 0.003 * u, 10, true, 0.42, new THREE.Vector3(0, 1, 0)); b.turn(METAL, STEEL, [DIM.line - 0.006, 0, 0.069], [[-0.003, 0], [-0.003, 0.0045], [0, 0.0045]], 6); b.m.copy(m); }
  for (const s of [-1, 1]) { const x = (u: number): number => s * (0.052 + 0.014 * u); b.tube(METAL, ALLOY, Array.from({ length: 9 }, (_, i) => new THREE.Vector3(x(i / 8), 0, -s * K * (i / 8))), (u) => 0.0155 - 0.0045 * u, 12, true, 0.5, new THREE.Vector3(0, 1, 0)); for (const [z, r] of [[0, 0.0175], [-s * K, 0.0135]] as const) b.turn(METAL, ALLOY, [x(z ? 1 : 0), 0, z], [[-0.0075, 0], [-0.0075, r - 0.001], [-0.0065, r], [0.0065, r], [0.0075, r - 0.001], [0.0075, 0]], 20); }
  return b.parts();
}
/** One pedal, round its own axle; the same for either foot. */
function pedal(): BikePart[] {
  const b = new Bench(), h = 0.0095; b.turn(METAL, STEEL, [0, 0, 0], [[-0.060, 0], [-0.060, 0.0055], [0.060, 0.0055], [0.060, 0]], 12); b.box(MATT, BLACK, [0, 0, 0], [0.041, 0.0075, 0.014]);
  for (const z of [-1, 1]) { b.box(MATT, BLACK, [0, 0, z * 0.036], [0.045, h, 0.0045]); b.box(METAL, AMBER, [0, 0, z * 0.0412], [0.030, 0.0065, 0.0012]); for (let i = -5; i <= 5; i++) for (const y of [-1, 1]) b.box(MATT, BLACK, [i * 0.0078, y * (h + 0.0007), z * 0.036], [0.0022, 0.0008, 0.0045]); } for (const x of [-0.041, 0, 0.041]) b.box(MATT, BLACK, [x, 0, 0], [0.004, h, 0.034]); return b.parts();
}
/** The saddle on its post: 0 is where somebody's weight comes on it. */
function saddle(): BikePart[] {
  const b = new Bench(), N = 22, M = 14, half = (u: number): number => 0.0185 + 0.0815 * THREE.MathUtils.smoothstep(u, 0.40, 0.90) ** 1.15 + 0.010 * u, z = (u: number): number => 0.150 - 0.262 * u, top = (u: number): number => 0.010 * Math.cos((u - 0.05) * 2.4) + 0.013 * THREE.MathUtils.smoothstep(u, 0.66, 1) - 0.010, end = (u: number): number => Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.88) / 0.12) ** 2.4 * 0.72 - Math.max(0, (0.07 - u) / 0.07) ** 2 * 0.72)), drop = (u: number): number => 0.030 + 0.018 * u;
  const at = (i: number, k: number, d = 0): THREE.Vector3 => { const u = i / N, a = (k / M) * 2 - 1, W = half(u) * end(u), s = Math.sign(a), q = Math.abs(a), across = q < 0.7 ? (q / 0.7) * 0.93 : 0.93 + 0.07 * Math.sin(((q - 0.7) / 0.3) * Math.PI / 2), down = q < 0.7 ? 0.007 * (q / 0.7) ** 2.4 : 0.007 + (drop(u) - 0.007) * ((q - 0.7) / 0.3) ** 1.3; /* A shallow channel along the middle. */ const dip = 0.003 * Math.exp(-(((a * W) / 0.012) ** 2)) * THREE.MathUtils.smoothstep(u, 0.15, 0.4); return new THREE.Vector3(s * across * (W - d), top(u) - down - dip - d, z(u) + (i === 0 ? -d : i === N ? d : 0)); };
  const norm = (i: number, k: number): THREE.Vector3 => at(Math.min(N, i + 1), k).sub(at(Math.max(0, i - 1), k)).cross(at(i, Math.min(M, k + 1)).sub(at(i, Math.max(0, k - 1)))).normalize().negate();
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) { const c: [number, number][] = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]], P = c.map(([x, y]) => at(x, y)), Q = c.map(([x, y]) => norm(x, y)); b.quad(MATT, HIDE, P[3]!, P[2]!, P[1]!, P[0]!, Q.reverse()); const I = c.map(([x, y]) => at(x, y, 0.004)); b.quad(MATT, BLACK, I[0]!, I[1]!, I[2]!, I[3]!); }
  for (const i of [0, N]) for (let k = 0; k < M; k++) { const m = new THREE.Vector3(0, top(i / N) - 0.022, z(i / N)); if (i) b.tri(MATT, HIDE, [m, at(i, k), at(i, k + 1)], Array.from({ length: 3 }, () => new THREE.Vector3(0, 0, -1))); else b.tri(MATT, HIDE, [m, at(i, k + 1), at(i, k)], Array.from({ length: 3 }, () => new THREE.Vector3(0, 0, 1))); }
  // Rails, two coil springs, the clamp and the post down into the frame.
  b.pair(() => { b.tube(METAL, STEEL, line([[0.008, -0.026, 0.132], [0.020, -0.046, 0.075], [0.022, -0.050, 0.0], [0.030, -0.050, -0.045], [0.052, -0.060, -0.074]], 20), 0.0036, 8); const coil: THREE.Vector3[] = []; for (let i = 0; i <= 90; i++) { const a = (i / 90) * TAU * 4.5; coil.push(new THREE.Vector3(0.056 + Math.cos(a) * 0.0125, -0.062 + 0.037 * (i / 90), -0.078 + Math.sin(a) * 0.0125)); } b.tube(METAL, STEEL, coil, 0.0024, 6); });
  b.turn(METAL, DARK, [0, -0.050, 0.012], [[-0.030, 0], [-0.030, 0.012], [0.030, 0.012], [0.030, 0]], 14); b.tube(METAL, ALLOY, [new THREE.Vector3(0, -0.044, 0.0169), new THREE.Vector3(0, -0.044 - 0.33 * C, 0.0169 + 0.33 * S)], 0.0125, 14); return b.parts();
}
function stand(): BikePart[] { const b = new Bench(), L = v3(DIM.stand.down).sub(v3(DIM.stand.at)).length(); b.tube(METAL, DARK, [new THREE.Vector3(0, 0.008, 0), new THREE.Vector3(0, -L + 0.012, 0)], (u) => 0.0085 - 0.0015 * u, 10); b.tube(MATT, RUBBER, [new THREE.Vector3(0, -L + 0.022, 0), new THREE.Vector3(0, -L, 0)], (u) => 0.010 + 0.004 * u, 10); b.turn(METAL, DARK, [0, 0, 0], [[-0.012, 0], [-0.012, 0.014], [0.010, 0.014], [0.010, 0]], 14); return b.parts(); }

// ---- The chain ----
interface Round { z: number; y: number; r: number; way: 1 | -1 }
/** The way a belt takes round some wheels, as points a millimetre or so apart is not needed: straight runs and arcs, walked by length. */
function belt(w: Round[]): { long: number; at: (s: number) => { z: number; y: number; a: number; k: number } } {
  const n = w.length, runs: { z0: number; y0: number; z1: number; y1: number; l: number }[] = []; for (let i = 0; i < n; i++) { const a = w[i]!, b = w[(i + 1) % n]!, dz = b.z - a.z, dy = b.y - a.y, d = Math.hypot(dz, dy), along = Math.atan2(dy, dz), lift = Math.asin(THREE.MathUtils.clamp((b.r * b.way - a.r * a.way) / d, -1, 1)), t = along + lift; /* Left of the way it goes for one sense of turning, right for the other. */ const nz = -Math.sin(t), ny = Math.cos(t); runs.push({ z0: a.z + nz * a.r * a.way, y0: a.y + ny * a.r * a.way, z1: b.z + nz * b.r * b.way, y1: b.y + ny * b.r * b.way, l: 0 }); runs[i]!.l = Math.hypot(runs[i]!.z1 - runs[i]!.z0, runs[i]!.y1 - runs[i]!.y0); }
  const parts: { l: number; f: (s: number) => { z: number; y: number; a: number; k: number } }[] = []; for (let i = 0; i < n; i++) { const r = runs[i]!, q = runs[(i + 1) % n]!, c = w[(i + 1) % n]!, j = (i + 1) % n; parts.push({ l: r.l, f: (s) => { const u = s / r.l; return { z: r.z0 + (r.z1 - r.z0) * u, y: r.y0 + (r.y1 - r.y0) * u, a: Math.atan2(r.y1 - r.y0, r.z1 - r.z0), k: i + u }; } }); const a0 = Math.atan2(r.y1 - c.y, r.z1 - c.z); let da = Math.atan2(q.y0 - c.y, q.z0 - c.z) - a0; while (da * c.way > 0) da += -c.way * TAU; while (da * c.way <= -TAU) da -= -c.way * TAU; parts.push({ l: Math.abs(da) * c.r, f: (s) => { const a = a0 + (-c.way * s) / c.r; return { z: c.z + Math.cos(a) * c.r, y: c.y + Math.sin(a) * c.r, a: a - (c.way * Math.PI) / 2, k: j }; } }); }
  const long = parts.reduce((s, p) => s + p.l, 0); return { long, at: (s) => { s = ((s % long) + long) % long; for (const p of parts) { if (s <= p.l) return p.f(s); s -= p.l; } return parts[0]!.f(0); } };
}
const LINKS = 112, GUIDE = 0.0222;
/** The cage under the sprockets swings to take up whatever chain is left over. */
export function chainWay(gear: number): { way: ReturnType<typeof belt>; cage: [number, number]; guide: [number, number] } {
  const r = (t: number): number => (t * PITCH) / TAU, cog = r(DIM.sprockets[gear]!), guide: [number, number] = [DIM.rear + 0.004, DIM.wheel - cog - 0.040], make = (a: number): { way: ReturnType<typeof belt>; cage: [number, number]; guide: [number, number] } => { const cage: [number, number] = [guide[0] + Math.cos(a) * 0.058, guide[1] + Math.sin(a) * 0.058]; return { cage, guide, way: belt([{ z: 0, y: DIM.bottom, r: r(DIM.ring), way: 1 }, { z: cage[0], y: cage[1], r: GUIDE, way: 1 }, { z: guide[0], y: guide[1], r: GUIDE, way: -1 }, { z: DIM.rear, y: DIM.wheel, r: cog, way: 1 }]) }; };
  let lo = -170 * RAD, hi = -15 * RAD; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (make(m).way.long > LINKS * PITCH) lo = m; else hi = m; } return make((lo + hi) / 2);
}
/** Steps the links are drawn at within two of them, after which they look the same again. */ export const PHASES = 5;
export function chain(gear: number, phase: number): BikePart[] {
  const b = new Bench(), { way, cage, guide } = chainWay(gear), step = way.long / LINKS, from = (phase / PHASES) * step * 2, X = cogX(gear);
  for (let i = 0; i < LINKS; i++) { const p = way.at(i * step + from), q = way.at((i + 1) * step + from), /* Across from the sprocket's line to the ring's. */ x = (k: number): number => { const u = k >= 3 && k < 4 ? k - 3 : k < 1 && k >= 0 ? 1 - k : k >= 1 && k <= 3 ? 0 : 1; return X + (DIM.line - X) * u; }, mx = (x(p.k) + x(q.k)) / 2, wide = i % 2 ? 0.0034 : 0.0024, m = b.m.clone(), a = Math.atan2(q.y - p.y, q.z - p.z); b.m.multiply(new THREE.Matrix4().makeTranslation(mx, (p.y + q.y) / 2, (p.z + q.z) / 2)).multiply(new THREE.Matrix4().makeRotationX(-a)); for (const s of [-1, 1]) b.box(METAL, i % 2 ? STEEL : DARK, [s * wide, 0, 0], [0.0005, 0.0040, 0.0098]); b.tube(METAL, STEEL, [new THREE.Vector3(-0.0040, 0, -PITCH / 2), new THREE.Vector3(0.0040, 0, -PITCH / 2)], 0.0034, 6, true, 1, new THREE.Vector3(0, 1, 0)); b.m.copy(m); }
  for (const [z, y] of [guide, cage]) b.turn(MATT, BLACK, [X, y, z], [[-0.0012, 0], [-0.0012, GUIDE - 0.001], [0.0012, GUIDE - 0.001], [0.0012, 0]], 12); for (const s of [-1, 1]) b.tube(METAL, DARK, [new THREE.Vector3(X + s * 0.0062, guide[1], guide[0]), new THREE.Vector3(X + s * 0.0062, cage[1], cage[0])], 0.0085, 8, true, 0.16, new THREE.Vector3(0, C, S)); return b.parts();
}

/** A part as the rays see it, in the same form as a tile of the town. */
export function traced(parts: BikePart[]): { structure: Structure; quant: Quant } {
  const box = new THREE.Box3(); for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); } const quant: Quant = { min: box.min.toArray(), size: box.max.clone().sub(box.min).toArray().map((x) => Math.max(x, 1e-4)) as [number, number, number] }, n = parts.reduce((k, p) => k + p.geometry.getAttribute("position").count, 0), positions = new Uint16Array(n * 3), index = new Uint32Array(n), attributes = new Uint16Array(n); let v = 0;
  for (const p of parts) { const a = p.geometry.getAttribute("position").array, t = p.geometry.getAttribute("tint").array, s = specOf(p.mat); for (let i = 0; i < a.length / 3; i++, v++) { for (let k = 0; k < 3; k++) positions[v * 3 + k] = Math.round(((a[i * 3 + k]! - quant.min[k]!) / quant.size[k]!) * 65535); index[v] = v; const o = (i - (i % 3)) * 4; attributes[v] = [pack565(...([0, 1, 2].map((k) => (t[o + k]! / 255) ** 2) as [number, number, number])), s.class === CLASS.painted ? CLASS.painted : CLASS.plain, 0][v % 3]!; } }
  return { structure: buildStructure({ positions, stride: 3, index, attributes }, quant).structure, quant };
}
export interface BikeModel { parts: Record<PartName, BikePart[]>; rays: Record<PartName, ReturnType<typeof traced>> }
let made: BikeModel | null = null;
export function makeBike(): BikeModel {
  if (made) return made; const parts = { frame: frame(), steer: steer(), front: wheel(false), rear: wheel(true), cogs: cogs(), crank: crank(), pedal: pedal(), saddle: saddle(), stand: stand() }, rays = {} as BikeModel["rays"];
  // The chain hardly changes its place from gear to gear: to the rays it is always in the middle one, and part of the frame.
  for (const n of PARTS) rays[n] = traced(n === "frame" ? [...parts.frame, ...chain(3, 0)] : parts[n]); return (made = { parts, rays });
}

/** What holds a skirt up for riding: a small sprung clip of plain metal, a finger wide, lying flat on the cloth. Out is +z, down -y. */
export function clipParts(): BikePart[] { const b = new Bench(); b.box(METAL, STEEL, [0, 0, 0.0035], [0.0085, 0.021, 0.0012]); b.box(METAL, STEEL, [0, 0.0195, 0.0055], [0.0085, 0.0022, 0.0032]); b.rod(METAL, ALLOY, [-0.0095, 0.012, 0.006], [0.0095, 0.012, 0.006], 0.0024, 8); b.box(METAL, STEEL, [0, -0.019, 0.0045], [0.0105, 0.003, 0.0022]); return b.parts(); }
