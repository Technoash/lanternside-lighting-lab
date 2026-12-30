// What people carry about: a paper cup with its lid, a phone, a paper bag with two cord handles. Plain, nobody's in particular. One
// design for whoever has one: the shapes are made here, in the form the street's own bags have (crowd.ts), and drawn by `Thing`.
import * as THREE from "three";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import { BAG, CUP, PHONE } from "./everyday.js";
import { specOf } from "./materials.js";
import { solid } from "./person.js";
type P3 = [number, number, number];
/** Corners with a normal and a shade each, 0 to 1: a shade is what the thing's own colour is multiplied by. */
class Shape {
  private readonly p: number[] = []; private readonly n: number[] = []; private readonly t: number[] = []; private readonly i: number[] = [];
  at(p: P3, n: P3, c: P3): number { const l = Math.hypot(...n) || 1; this.p.push(...p); this.n.push((n[0] / l) * 127, (n[1] / l) * 127, (n[2] / l) * 127, 0); this.t.push(...c.map((x) => Math.round(Math.min(1, x) * 255)), 255); return this.p.length / 3 - 1; }
  tri(a: number, b: number, c: number): void { this.i.push(a, b, c); }
  /** Four corners, seen from where they go round against the clock. */ quad(a: P3, b: P3, c: P3, d: P3, col: P3 | [P3, P3, P3, P3]): void { const u = b.map((x, k) => x - a[k]!) as P3, w = d.map((x, k) => x - a[k]!) as P3, n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], q = [a, b, c, d].map((x, k) => this.at(x, n, (Array.isArray(col[0]) ? col[k] : col) as P3)); this.tri(q[0]!, q[1]!, q[2]!); this.tri(q[0]!, q[2]!, q[3]!); }
  /** Turned on a lathe about y: rows of radius and height from the bottom outside upward, each with its colour; a row said twice is a hard edge. */
  lathe(rows: readonly (readonly [number, number, P3])[], sides: number): void {
    let last = -1; for (let j = 0; j < rows.length; j++) {
      const [r, y, c] = rows[j]!, same = (a: number, b: number): boolean => Boolean(rows[a] && rows[b]) && rows[a]![0] === rows[b]![0] && rows[a]![1] === rows[b]![1], lo = same(j, j - 1) || !j ? j : j - 1, hi = same(j, j + 1) || j === rows.length - 1 ? j : j + 1, dr = rows[hi]![0] - rows[lo]![0], dy = rows[hi]![1] - rows[lo]![1], from = this.p.length / 3;
      for (let k = 0; k <= sides; k++) { const a = (k / sides) * Math.PI * 2, x = Math.cos(a), z = Math.sin(a); this.at([x * r, y, z * r], [x * dy, -dr, z * dy], c); }
      if (last >= 0 && !same(j, j - 1)) for (let k = 0; k < sides; k++) { const a = last + k, b = from + k; if (rows[j - 1]![0] > 0) this.tri(a, b + 1, a + 1); if (r > 0) this.tri(a, b, b + 1); } last = from; }
  }
  /** A cord along these places, `r` thick. */
  cord(way: readonly P3[], r: number, sides: number, c: P3): void {
    const T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), O = new THREE.Vector3(0, 0, 1), from = this.p.length / 3; way.forEach((p, i) => { const a = way[Math.max(0, i - 1)]!, b = way[Math.min(way.length - 1, i + 1)]!; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); U.crossVectors(O, T); if (U.lengthSq() < 0.05) U.set(1, 0, 0).addScaledVector(T, -T.x); U.normalize(); W.crossVectors(T, U);
      for (let k = 0; k < sides; k++) { const h = (k / sides) * Math.PI * 2 + i * 0.5 /* twisted */, n: P3 = [U.x * Math.cos(h) + W.x * Math.sin(h), U.y * Math.cos(h) + W.y * Math.sin(h), U.z * Math.cos(h) + W.z * Math.sin(h)]; this.at([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, k % 2 ? c : (c.map((x) => x * 0.86) as P3)); } });
    for (let i = 0; i + 1 < way.length; i++) for (let k = 0; k < sides; k++) { const a = from + i * sides + k, b = from + i * sides + ((k + 1) % sides); this.tri(a, b, a + sides); this.tri(b, b + sides, a + sides); }
  }
  done(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(this.t), 4, true)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/** A cup, its middle at 0 and y up: white card, a sleeve of brown card round it, a dark lid with a hole to drink from toward +x. */
export function cup(): THREE.BufferGeometry {
  const s = new Shape(), card: P3 = [0.80, 0.78, 0.73], under: P3 = [0.5, 0.49, 0.46], brown: P3 = [0.40, 0.27, 0.16], edge: P3 = [0.30, 0.20, 0.12], lid: P3 = [0.045, 0.043, 0.042], h = CUP.half, R = (y: number): number => CUP.foot + ((CUP.rim - 0.002 - CUP.foot) * (y + h)) / (2 * h), at = (y: number, c: P3, out = 0): [number, number, P3] => [R(y) + out, y, c];
  s.lathe([[0, -h + 0.006, under], [R(-h) - 0.002, -h + 0.006, under], [R(-h) - 0.002, -h + 0.006, under], [R(-h) - 0.001, -h, card], [R(-h), -h, card], at(-h + 0.001, card), at(-0.025, card), at(-0.025, card), at(-0.025, edge, 0.0016), at(-0.025, edge, 0.0016), at(-0.024, brown, 0.0018), at(0.022, brown, 0.0018), at(0.023, edge, 0.0016), at(0.023, edge, 0.0016), at(0.023, card), at(0.023, card), at(0.0405, card),
    [CUP.rim, 0.0405, lid], [CUP.rim, 0.0405, lid], [CUP.rim + 0.0008, 0.042, lid], [CUP.rim + 0.0004, 0.0465, lid], [CUP.rim - 0.002, 0.048, lid], [CUP.rim - 0.0045, 0.0482, lid], [CUP.rim - 0.0055, 0.0535, lid], [CUP.rim - 0.0068, h, lid], [CUP.rim - 0.0085, 0.0543, lid], [CUP.rim - 0.0095, 0.0515, lid], [0.012, 0.0508, lid], [0, 0.0508, lid]], 22);
  /* The hole is a dark patch a hair above it: half a millimetre is nothing at arm's length. */ const x = CUP.rim - 0.0072, y = h + 0.0003, k: P3 = [0.004, 0.004, 0.004]; s.quad([x - 0.0030, y, -0.005], [x - 0.0030, y, 0.005], [x + 0.0008, y, 0.0045], [x + 0.0008, y, -0.0045], k); return s.done();
}
const outline = (w: number, l: number, r: number, n: number): [number, number][] => [0, 1, 2, 3].flatMap((q) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const a = ((q + i / n) * Math.PI) / 2, sx = q === 0 || q === 3 ? 1 : -1, sy = q < 2 ? 1 : -1; return [sx * (w / 2 - r) + Math.cos(a) * r, sy * (l / 2 - r) + Math.sin(a) * r]; }));
/** A phone, x across it, y up it, z out of its face: the case, and its glass by itself. */
export function phone(): { body: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const s = new Shape(), g = new Shape(), W = PHONE.wide, L = PHONE.long, t = PHONE.thick / 2, b = 0.0012, side: P3 = [0.62, 0.64, 0.68], back: P3 = [0.80, 0.84, 0.90], O = outline(W, L, 0.0095, 4), I = outline(W - 2 * b, L - 2 * b, 0.0083, 4), n = O.length;
  const ring = (o: [number, number][], z: number, nz: number, c: P3): number => { const from = o.map((p, i) => { const a = Math.atan2(O[i]![1] - Math.sign(O[i]![1]) * (L / 2 - 0.0095), O[i]![0] - Math.sign(O[i]![0]) * (W / 2 - 0.0095)), m = 1 - Math.abs(nz); return s.at([p[0], p[1], z], [Math.cos(a) * m, Math.sin(a) * m, nz], c); }); return from[0]!; }, band = (a: number, c: number): void => { for (let i = 0; i < n; i++) { const j = (i + 1) % n; s.tri(a + i, a + j, c + j); s.tri(a + i, c + j, c + i); } }, fan = (z: number, nz: number, c: P3, o: [number, number][], to: Shape): void => { const m = to.at([0, 0, z], [0, 0, nz], c), k = o.map((p) => to.at([p[0], p[1], z], [0, 0, nz], c)); for (let i = 0; i < n; i++) nz > 0 ? to.tri(m, k[i]!, k[(i + 1) % n]!) : to.tri(m, k[(i + 1) % n]!, k[i]!); };
  const r0 = ring(I, -t, -0.75, side), r1 = ring(O, -t + b, -0.2, side), r2 = ring(O, t - b, 0.2, side), r3 = ring(I, t, 0.75, side); band(r0, r1); band(r1, r2); band(r2, r3); fan(-t, -1, back, I, s); fan(t, 1, [0.1, 0.1, 0.11], I, s); fan(t + 0.0002, 1, [1, 1, 1], outline(W - 0.0042, L - 0.0042, 0.0075, 4), g);
  /* One lens, by the top on the back. */ const e = 8, c = [W / 2 - 0.0135, L / 2 - 0.0135] as const, rim = (r: number, z: number, nz: number, k: P3): number[] => Array.from({ length: e }, (_, i) => { const a = (i / e) * Math.PI * 2; return s.at([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, z], [Math.cos(a) * (1 - Math.abs(nz)), Math.sin(a) * (1 - Math.abs(nz)), nz], k); }), a0 = rim(0.0068, -t, 0, side), a1 = rim(0.0062, -t - 0.0012, -0.6, side), a2 = rim(0.0050, -t - 0.0012, -1, [0.03, 0.03, 0.035]); for (let i = 0; i < e; i++) { const j = (i + 1) % e; for (const [x, y] of [[a0, a1], [a1, a2]] as const) { s.tri(x[i]!, y[j]!, x[j]!); s.tri(x[i]!, y[i]!, y[j]!); } if (i > 1) s.tri(a2[0]!, a2[i]!, a2[i - 1]!); }
  return { body: s.done(), glass: g.done() };
}
/** A paper bag, held at 0 and hanging down from there: x across, z along. Its sides are folded in, its mouth is turned over, and nothing about it is quite flat. */
export function paperBag(): THREE.BufferGeometry {
  const s = new Shape(), { drop, tall, wide, deep } = BAG, top = -drop, c = (k: number): P3 => [0.52 * k, 0.375 * k, 0.235 * k], R = 7, ys = Array.from({ length: R + 1 }, (_, j) => top - (tall * j) / R), rnd = (i: number, j: number): number => { const h = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return h - Math.floor(h) - 0.5; };
  // Eight places round it: the corners, the middle of each broad side, and the fold down the middle of each narrow one.
  const round = (j: number, inner: number): P3[] => { const v = j / R, fold = 0.030 * (1 - v) ** 1.5 + 0.002, belly = 0.007 * Math.sin(Math.PI * v) - 0.004 * (1 - v), x = deep / 2 - inner, z = wide / 2 - inner, y = ys[j]!, m = (i: number): number => (j === R ? 0 : rnd(i, j) * 0.005); return [[x + m(0) * 0.5, y, z], [x + belly + m(1), y, z * 0.36], [x + belly + m(2), y, -z * 0.36], [x + m(3) * 0.5, y, -z], [0, y, -z + fold + m(4)], [-x + m(5) * 0.5, y, -z], [-x - belly + m(6), y, -z * 0.36], [-x - belly + m(7), y, z * 0.36], [-x + m(8) * 0.5, y, z], [0, y, z - fold + m(9)]]; };
  for (let j = 0; j < R; j++) { const a = round(j, 0), b = round(j + 1, 0), ia = round(j, 0.0012), ib = round(j + 1, 0.0012), n = a.length; for (let i = 0; i < n; i++) { const k = (i + 1) % n, f = i === 3 || i === 4 || i === 8 || i === 9 ? 0.86 : 1, w = 0.96 + rnd(i, j + 40) * 0.09, deepIn = (y: number): number => 0.62 * Math.max(0.12, 1 - y / R * 1.3); s.quad(a[i]!, a[k]!, b[k]!, b[i]!, c(f * w)); s.quad(ia[k]!, ia[i]!, ib[i]!, ib[k]!, [c(deepIn(j)), c(deepIn(j)), c(deepIn(j + 1)), c(deepIn(j + 1))]); } }
  { const b = round(R, 0), y = ys[R]!; s.quad([b[0]![0], y, b[0]![2]], [b[3]![0], y, b[3]![2]], [b[5]![0], y, b[5]![2]], [b[8]![0], y, b[8]![2]], c(0.7)); s.quad([b[8]![0], y + 0.002, b[8]![2]], [b[5]![0], y + 0.002, b[5]![2]], [b[3]![0], y + 0.002, b[3]![2]], [b[0]![0], y + 0.002, b[0]![2]], c(0.12)); }
  // The mouth: turned over, a band a little proud of the paper, on the broad sides.
  for (const x of [1, -1]) { const X = x * (deep / 2 + 0.0016 - 0.004), z = wide / 2 - 0.004, y0 = top + 0.0015, y1 = top - 0.036, q: [P3, P3, P3, P3] = [[X, y0, z], [X, y0, -z], [X + x * 0.004, y1, -z], [X + x * 0.004, y1, z]]; x > 0 ? s.quad(...q, c(1.08)) : s.quad(q[1], q[0], q[3], q[2], c(1.08)); }
  // Two cords, that come together where they are held and lie side by side there.
  for (const x of [1, -1]) { const way: P3[] = []; for (let i = 0; i <= 14; i++) { const u = (i / 14) * 2 - 1, a = Math.abs(u), up = 1 - a ** 3.2; way.push([x * (0.0035 + (deep / 2 - 0.009) * (1 - up)), (top - 0.024) * (1 - up) - 0.001, u * 0.062 * (1 - 0.12 * Math.sin(Math.PI * a))]); } s.cord(way, 0.0034, 6, [0.60, 0.47, 0.31]); }
  return s.done();
}
export type What = "cup" | "phone" | "bag";
interface Bit { shape: THREE.BufferGeometry; name: string; colour: P3; placed: Placed | null }
let made: Record<What, Bit[]> | null = null;
/** The shapes and their place in the rays, once however many there are of them. */
function library(v: Viewer): Record<What, Bit[]> {
  if (made) return made; const p = phone(), bit = (shape: THREE.BufferGeometry, name: string, colour: P3): Bit => ({ shape, name, colour, placed: null }), all: Record<What, Bit[]> = { cup: [bit(cup(), "crowd.shoe", [1, 1, 1])], phone: [bit(p.body, "crowd.shoe", [0.055, 0.06, 0.07]), bit(p.glass, "person.visor", [0.012, 0.013, 0.016])], bag: [bit(paperBag(), "crowd.cloth", [1, 1, 1])] };
  /* The glass needs none of its own in there: the case has it. */ const list = [all.cup[0]!, all.phone[0]!, all.bag[0]!]; list.forEach((b) => { const t = b.shape.getAttribute("tint").array as Uint8Array, I = b.shape.getIndex()!.array; b.placed = v.rays.placeAll([solid(b.shape.getAttribute("position").array as Float32Array, new Uint32Array(I), (n) => b.colour.map((c, k) => c * (t[I[n]! * 4 + k]! / 255)) as P3, 0)])?.[0] ?? null; }); return (made = all);
}
/** One of them as it is drawn. */
export class Thing {
  readonly root = new THREE.Group(); private readonly bits: { mesh: THREE.Mesh; prev: { value: THREE.Matrix4 }; placed: Placed | null }[] = []; private fresh = true;
  constructor(v: Viewer, readonly what: What) { for (const b of library(v)[what]) { const s = specOf(b.name), m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...b.colour), roughness: s.roughness, side: THREE.FrontSide }), prev = { value: new THREE.Matrix4() }; patchSurface(m, s, null, v.surface); patchGbuffer(m, v.surface, prev); const mesh = new THREE.Mesh(b.shape, m); mesh.userData.pair = { rays: m, maps: m }; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.receiveShadow = true; this.root.add(mesh); this.bits.push({ mesh, prev, placed: b.placed }); } this.root.visible = false; }
  get on(): boolean { return this.root.visible; } show(on: boolean): void { if (on && !this.root.visible) this.fresh = true; this.root.visible = on; }
  put(at: THREE.Matrix4): void { for (const b of this.bits) { b.prev.value.copy(this.fresh ? at : b.mesh.matrixWorld); b.mesh.matrix.copy(at); b.mesh.matrixWorld.copy(at); } this.fresh = false; }
  instances(): Instance[] { return this.root.visible ? this.bits.flatMap((b) => (b.placed ? [{ structure: b.placed, matrix: b.mesh.matrixWorld }] : [])) : []; }
}
