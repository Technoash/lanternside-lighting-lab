// Two people to look at closely and to walk about as: adults built from MakeHuman's CC0 body, clothes and skins
// (tools/person/). Their skin hangs on nineteen bones, their clothes on a net the card simulates, their hair on guide
// curves. To the rays each is a set of stiff pieces, one a bone, so a ray never waits for the simulation.
import * as THREE from "three";
import type { Bodies } from "../engine/gpu/people.js";
import { BONES, NET_ROWS, STATIONS } from "../engine/gpu/people.wgsl.js";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import type { Instance, Placed, RayScene } from "../engine/rays/rayScene.js";
import { Moves, type Library } from "./motion.js";
import type { Town } from "./town.js";
import { Walker, type Ground } from "./walker.js";
type Span = [number, number]; type V3 = [number, number, number];
export interface BodyHead { meshes: { name: string; mat: string; first: number; count: number; tint: Span; index: Span; bone: Span; box: [V3, V3] }[]; verts: number; rest: Span; normal: Span; bones: Span; weights: Span; link: Span; face: Span; stencil: Span; ring: Span; skeleton: { name: string; parent: number; at: V3 }[]; legs: number[][]; torso: number[][]; hands: V3[][]; eyes: [number, number, number, number][]; sole: V3[][]; net: { count: number; at: Span; out: Span; bones: Span; weights: Span; slack: Span; links: Span } }
export interface HairHead { strands: { segments: number; guides: number; fixed: number; count: number; colour: number[]; short: boolean; points: Span; out: Span; root: Span; ids: Span; weights: Span; moves: Span; firm: Span } }
interface File<H> { head: H; at: <T>(kind: new (b: ArrayBuffer) => T, s: Span, bytes: number) => T }
const files = new Map<string, Promise<File<unknown>>>();
export function load<H>(name: string): Promise<File<H>> {
  let f = files.get(name) as Promise<File<H>> | undefined; if (f) return f;
  f = fetch(new URL(`town/${name}.bin`, document.baseURI).href).then(async (r) => { if (!r.ok) throw new Error(`${name} did not load (${r.status})`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true); return { head: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as H, at: (kind, s, bytes) => new kind(b.slice(4 + n + s[0], 4 + n + s[0] + s[1] * bytes)) } as File<H>; });
  f.catch(() => files.delete(name)); files.set(name, f as Promise<File<unknown>>); return f;
}
/** The guides and drawn hairs of one head, in the body's own place: feet at 0. */
interface Hair { points: Float32Array; out: Float32Array; moves: Float32Array; hairs: Uint32Array; guides: number; fixed: number; count: number; colour: number[] }
export interface PersonData { rest: Float32Array; points: Float32Array; out: Float32Array; hairs: Uint32Array; guides: number; fixed: number; count: number; colour: number[] }
const V = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export const solid = (P: Float32Array, I: Uint32Array, colour: (t: number) => [number, number, number], kind: number): { structure: Structure; quant: Quant } => {
  const used = new Map<number, number>(), index = I.map((v) => { let k = used.get(v); if (k === undefined) used.set(v, (k = used.size)); return k; }), p = new Float32Array(used.size * 3); for (const [v, k] of used) p.set(P.subarray(v * 3, v * 3 + 3), k * 3);
  const box = new THREE.Box3().setFromArray(p as unknown as number[]), quant: Quant = { min: box.min.toArray(), size: box.max.clone().sub(box.min).toArray().map((x) => Math.max(x, 1e-4)) as V3 }, positions = new Uint16Array(p.length), attributes = new Uint16Array(I.length); for (let i = 0; i < p.length; i++) positions[i] = Math.round(((p[i]! - quant.min[i % 3]!) / quant.size[i % 3]!) * 65535); for (let t = 0; t < I.length; t += 3) { attributes[t] = pack565(...colour(t)); attributes[t + 1] = kind; } return { structure: buildStructure({ positions, stride: 3, index, attributes }, quant).structure, quant };
};

export class Person {
  readonly root = new THREE.Group(); body!: File<BodyHead>; hair!: Hair; readonly bones = Array.from({ length: BONES }, () => new THREE.Matrix4()); readonly at = new THREE.Vector3(); yaw = 0; readonly speed = new THREE.Vector3(); readonly eyes = new THREE.Vector3();
  private pieces: { placed: Placed; bone: number }[] = []; private locks: { placed: Placed; bone: number }[] = []; private readonly placed = new Map<string, { placed: Placed; bone: number }[]>(); private t = 0; private readonly look = new THREE.Vector2(); /** How far the head has turned after the eyes: sideways, and down. */ get turned(): THREE.Vector2 { return this.both.copy(this.look).add(this.left); } private readonly both = new THREE.Vector2(); private readonly left = new THREE.Vector2(); private heed = 0.92; jumped = true;
  private readonly ground: Ground;
  constructor(readonly who: number, readonly sex: "f" | "m", private readonly town: Town, private readonly rays: RayScene, private readonly lib: Library, ground?: Ground) { this.ground = ground ?? { under: (p, from, reach) => { const h = town.cast(P5.set(p.x, from, p.z), DOWN, reach); return h ? from - h.distance : null; }, ahead: (p, d, reach) => { const h = town.cast(p, d, reach); return h && Math.abs(h.normal.y) < 0.6 ? h.distance : null; } }; this.root.matrixAutoUpdate = false; this.t = who * 3.7; }
  /** Each leg's middle and width at STATIONS heights, at rest, and the bone that carries it. */ private shape: Station[][] = [];
  /** What is on the feet: a pair is a mesh of its own in every body file, and the feet themselves show in two of the three. */
  shoes: "shoes" | "thongs" | "clogs" | "sandals" = "shoes"; fit = "";
  async wear(fit: string): Promise<void> {
    const f = (this.body = await load<BodyHead>(`body-${this.sex}-${fit}`)); this.fit = fit; for (const m of [...this.root.children] as THREE.Mesh[]) { this.root.remove(m); this.town.drawn.delete(m); m.geometry.dispose(); }
    const onFeet = (n: string): boolean => n === "shoes" || n === "thongs" || n === "clogs" || n === "sandals" || n === "feet" || n === "socks", worn = f.head.meshes.filter((m) => !onFeet(m.name) || m.name === this.shoes || (m.name === "feet" && this.shoes !== "shoes") || (m.name === "socks" && this.shoes === "shoes"));
    for (const m of worn) { const g = new THREE.BufferGeometry(); g.setAttribute("tint", new THREE.BufferAttribute(f.at(Uint8Array as never, m.tint, 1) as Uint8Array, 4, true)); g.setIndex(new THREE.BufferAttribute(f.at(Uint32Array as never, m.index, 4) as Uint32Array, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.35); const pair = this.town.material(m.mat), mesh = new THREE.Mesh(g, pair[this.town.mode]); mesh.userData.pair = pair; mesh.userData.posed = mesh.userData.first = m.first; mesh.userData.who = this.who; mesh.matrixAutoUpdate = false; this.town.drawn.add(mesh); this.root.add(mesh); }
    const place = (key: string, meshes: BodyHead["meshes"]): { placed: Placed; bone: number }[] => {
      const had = this.placed.get(key); if (had) return had; const rest = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, by: { index: number[]; colour: [number, number, number][] }[] = Array.from({ length: BONES + 1 }, () => ({ index: [], colour: [] }));
      for (const m of meshes) { const I = f.at(Uint32Array as never, m.index, 4) as Uint32Array, B = f.at(Uint8Array as never, m.bone, 1) as Uint8Array, T = f.at(Uint8Array as never, m.tint, 1) as Uint8Array; for (let t = 0; t < I.length; t += 3) { if (B[t / 3] === 255) continue; const l = by[m.name === "skirt" ? SKIRT : B[t / 3]!]!, a = I[t]! * 4; l.index.push(I[t]! + m.first, I[t + 1]! + m.first, I[t + 2]! + m.first); l.colour.push([(T[a]! / 255) ** 2, (T[a + 1]! / 255) ** 2, (T[a + 2]! / 255) ** 2]); } }
      const list = by.map((l, bone) => ({ l, bone })).filter((x) => x.l.index.length), got = this.rays.placeAll(list.map(({ l }) => solid(rest, new Uint32Array(l.index), (t) => l.colour[t / 3]!, 0))), made = got ? got.map((p, i) => ({ placed: p, bone: list[i]!.bone })) : []; if (got) this.placed.set(key, made); return made;
    }; const key = `${this.sex}-${fit}`; this.pieces = [...place(key, worn.filter((m) => !onFeet(m.name))), ...place(`${this.sex}-${this.shoes}`, worn.filter((m) => onFeet(m.name)))];
    { const n = f.head.net, sl = f.at(Float32Array as never, n.slack, 4) as Float32Array, at = f.at(Float32Array as never, n.at, 4) as Float32Array, pts: number[] = []; let top = -9, low = 9; for (let i = 0; i < n.count; i++) if (sl[i * 3 + 2]! > 0.5) { pts.push(at[i * 3]!, at[i * 3 + 1]!, at[i * 3 + 2]!, i); top = Math.max(top, at[i * 3 + 1]!); low = Math.min(low, at[i * 3 + 1]!); } this.skirtNet = pts.length ? [{ first: 0, at: new Float32Array(pts), top, tall: top - low }] : []; }
    this.shape = legShape(f);
    this.jumped = true; if (!this.walker) this.walker = new Walker(new Moves(this.lib, f.head.skeleton, [f.head.sole[0]![1]!, f.head.sole[1]![1]!], this.sex), this.ground, this.who);
  }
  async groom(style: string): Promise<void> {
    const f = await load<HairHead>(`hair-${this.sex}-${style}`), S = f.head.strands, f32 = (s: Span): Float32Array => f.at(Float32Array as never, s, 4) as Float32Array, P = f32(S.points), out = f32(S.out), root = f32(S.root), ids = f.at(Uint16Array as never, S.ids, 2) as Uint16Array, w = f32(S.weights), mv = f32(S.moves), firm = f32(S.firm), n = P.length / 3, points = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { points.set(P.subarray(i * 3, i * 3 + 3), i * 4); points[i * 4 + 3] = i % S.segments ? (firm[i] ?? 1) : this.who; } const moves = new Float32Array((mv.length / 3) * 4); for (let i = 0; i < mv.length / 3; i++) moves.set(mv.subarray(i * 3, i * 3 + 3), i * 4);
    const hb = new ArrayBuffer(S.count * 32), hf = new Float32Array(hb), hu = new Uint32Array(hb); for (let i = 0; i < S.count; i++) { hf.set([root[i * 3]!, root[i * 3 + 1]!, root[i * 3 + 2]!, w[i * 2]!], i * 8); hu[i * 8 + 4] = ids[i * 3]! | (ids[i * 3 + 1]! << 16); hu[i * 8 + 5] = ids[i * 3 + 2]!; hf[i * 8 + 6] = w[i * 2 + 1]!; hf[i * 8 + 7] = this.who; }
    this.hair = { points, out, moves, hairs: hu, guides: S.guides, fixed: S.fixed, count: S.count, colour: S.colour }; const key = `hair-${this.sex}-${style}`; let made = this.placed.get(key);
    if (!made) { // Ribbons with holes in, as leaves are: light comes through hair in flecks.
      const rp: number[] = [], ri: number[] = []; for (let g = 0; g < S.guides; g += 2) for (let i = 1; i < S.segments - 1; i += 2) { /* Hair lying on a shoulder casts nothing worth a ray, and would black out the cloth just under it. */ if (out[(g * S.segments + i) * 4 + 3]! < (S.short ? 0.004 : 0.02) && i > 3) continue; const a = (g * S.segments + i) * 3, b = a + 6 < (g + 1) * S.segments * 3 ? a + 6 : a + 3, k = rp.length / 3, t = g * 2.4, W = 0.006; for (const [q, s] of [[a, 1], [a, -1], [b, 1], [b, -1]] as const) rp.push(P[q]! + Math.cos(t) * W * s, P[q + 1]!, P[q + 2]! + Math.sin(t) * W * s); ri.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      const got = this.rays.placeAll([solid(new Float32Array(rp), new Uint32Array(ri), () => S.colour.map((c) => Math.min(1, c * 2.4)) as V3, 1)]); made = got ? [{ placed: got[0]!, bone: 4 }] : []; this.placed.set(key, made);
    } this.locks = made;
  }
  instances(): Instance[] { return this.root.visible ? [...this.pieces, ...this.locks].map((p) => ({ structure: p.placed, matrix: p.bone === SKIRT ? this.skirt : this.bones[p.bone]! })) : []; }
  private readonly skirt = new THREE.Matrix4(); private skirtNet: { first: number; at: Float32Array; top: number; tall: number }[] = []; /** Where this body's cloth begins among everybody's (bodies()). */ net0 = 0; get inSkirt(): boolean { return this.skirtNet.length > 0; }
  /** Lean the rays' stiff skirt the way the real one has swung: the shear that best carries its rest onto where its points are. */
  sway(hung: Float32Array | null): void {
    this.skirt.copy(this.bones[0]!); const s = this.skirtNet[0]; if (!s || !hung || hung.length < (this.net0 + s.first + s.at.length / 4) * 4) return; let w = 0; const D = A1.set(0, 0, 0);
    for (let i = 0; i < s.at.length; i += 4) { const t = (s.top - s.at[i + 1]!) / s.tall, o = (this.net0 + s.at[i + 3]!) * 4; A2.set(s.at[i]!, s.at[i + 1]!, s.at[i + 2]!).applyMatrix4(this.bones[0]!); D.addScaledVector(A3.set(hung[o]!, hung[o + 1]!, hung[o + 2]!).sub(A2), t); w += t * t; } D.divideScalar(Math.max(w, 1e-6)); if (D.length() > 0.6) return;
    const e = this.skirt.elements; for (const [k, d] of [[0, D.x], [1, D.y], [2, D.z]] as const) { e[4 + k]! -= d / s.tall; e[12 + k]! += (d * s.top) / s.tall; }
  }
  /** Put her down somewhere: no wind of the journey in her hair. */
  place(at: THREE.Vector3, yaw: number): void { this.at.copy(at); this.yaw = yaw; this.speed.set(0, 0, 0); this.jumped = true; this.sink = 0; for (const f of this.planted) { f.on = false; f.rise = 0; f.off.set(0, 0, 0); } this.walker.place(at, yaw); }

  walker!: Walker; private readonly Q = Array.from({ length: BONES }, () => new THREE.Quaternion()); private readonly J = Array.from({ length: BONES }, () => new THREE.Vector3()); private readonly L = Array.from({ length: BONES }, () => new THREE.Quaternion());
  private readonly planted = [0, 1].map(() => ({ on: false, at: new THREE.Vector3(), off: new THREE.Vector3(), rise: 0 })); private sink = 0; private readonly nod = new THREE.Quaternion();
  /** Where a point of the body at rest has got to, carried by one bone. */
  private carried(b: number, p: ArrayLike<number>, out: THREE.Vector3): THREE.Vector3 { const a = this.body.head.skeleton[b]!.at; return out.set(p[0]! - a[0], p[1]! - a[1], p[2]! - a[2]).applyQuaternion(this.Q[b]!).add(this.J[b]!); }
  private fk(from = 0, to = BONES): void { const S = this.body.head.skeleton; for (let b = from; b < to; b++) { const p = S[b]!.parent; if (p < 0) continue; this.Q[b]!.copy(this.Q[p]!).multiply(this.L[b]!); this.carried(p, S[b]!.at, this.J[b]!); } }
  /** Bend a limb so its end reaches a place: the middle joint keeps to the side it was already on. The end keeps its own turn. */
  private reach(a: number, to: THREE.Vector3, w: number): void {
    const J = this.J, Q = this.Q, A = J[a]!, B = J[a + 1]!, C = J[a + 2]!, goal = V1.copy(C).lerp(to, w), l1 = A.distanceTo(B), l2 = B.distanceTo(C), far = A.distanceTo(goal) / (l1 + l2), d = Math.max((l1 + l2) * (far > 0.975 ? 0.975 + 0.0245 * (1 - Math.exp((0.975 - far) / 0.0245)) : far), Math.abs(l1 - l2) + 0.01), dir = V2.copy(goal).sub(A).normalize(), was = V3_.copy(C).sub(A).normalize(), bow = V4.copy(B).sub(A); bow.addScaledVector(was, -bow.dot(was)); if (a > 12) { /* A knee bends the way the thigh faces, however straight the leg. */ V5.set(0, 0, 1).applyQuaternion(Q[a]!); V5.addScaledVector(was, -V5.dot(was)).normalize(); const f = bow.dot(V5); bow.addScaledVector(V5, Math.max(0.05, Math.abs(f)) - f); } if (bow.lengthSq() < 1e-7) bow.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); bow.applyQuaternion(Q1.setFromUnitVectors(was, dir)); bow.addScaledVector(dir, -bow.dot(dir)).normalize();
    const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), mid = V5.copy(A).addScaledVector(dir, x).addScaledVector(bow, h), end = V6.copy(A).addScaledVector(dir, d); Q1.setFromUnitVectors(V7.copy(B).sub(A).normalize(), V8.copy(mid).sub(A).normalize()); Q[a]!.premultiply(Q1); Q1.setFromUnitVectors(V7.copy(C).sub(B).normalize(), V8.copy(end).sub(mid).normalize()); Q[a + 1]!.premultiply(Q1); B.copy(mid); C.copy(end);
  }
  /**
   * A man's frame over whatever was recorded: narrower hips for the shoulders above them, so they tip and swing less; feet
   * further apart, and knees that track over the toes. Everything above the hips, and the feet's own tilt, stays as it was.
   */
  private manly(): void {
    const L = this.L, was = M0.copy(L[0]!), x = A1.set(1, 0, 0).applyQuaternion(was), roll = Math.asin(THREE.MathUtils.clamp(x.y, -1, 1)), turn = Math.atan2(-x.z, x.x), next = M1.setFromAxisAngle(UP, -turn * 0.3).multiply(Q1.setFromAxisAngle(FORE, -roll * 0.6)).multiply(was); L[0]!.copy(next); const inv = M2.copy(next).invert(); L[1]!.premultiply(Q1.copy(inv).multiply(was));
    const calm = this.walker.act ? 0.4 : 1; for (const [b, side] of [[13, 1], [16, -1]] as const) { const thigh = M3.copy(was).multiply(L[b]!), bend = 2 * Math.acos(Math.min(1, Math.abs(L[b + 1]!.w))), air = calm * (1 - THREE.MathUtils.smoothstep(bend, 0.5, 1.2) * 1.5), foot = M4.copy(thigh).multiply(L[b + 1]!).multiply(L[b + 2]!); // A bent knee turned out would swing the heel in: then the thigh turns the other way a little.
      thigh.premultiply(Q1.setFromAxisAngle(FORE, side * 0.008 * calm)); const up = A2.set(0, 1, 0).applyQuaternion(thigh); thigh.premultiply(Q1.setFromAxisAngle(up, side * 0.11 * air)); L[b]!.copy(inv).multiply(thigh); foot.premultiply(Q1.setFromAxisAngle(UP, side * 0.10 * air)); L[b + 2]!.copy(thigh.multiply(L[b + 1]!).invert()).multiply(foot); }
  }
  private still = 1;
  /** The way out of the body for a point of an arm: past the trunk's own outline at that height, and clear of both thighs. */
  private outOf(p: THREE.Vector3, r: number, side: number, out: THREE.Vector3): boolean {
    const T = this.body.head.torso, S = this.body.head.skeleton, a = S[0]!.at, q = A1.copy(p).sub(this.J[0]!).applyQuaternion(Q2.copy(this.Q[0]!).invert()), y = q.y + a[1], n = T.length, f = (y - T[0]![0]!) / 0.05; let hit = false; out.set(0, 0, 0);
    if (f > -0.8 && f < n - 0.2) { const i = THREE.MathUtils.clamp(Math.floor(f), 0, n - 2), u = THREE.MathUtils.clamp(f - i, 0, 1), at = (k: number): number => T[i]![k]! * (1 - u) + T[i + 1]![k]! * u, ends = Math.min(1, (f + 0.8) / 0.8, (n - 0.2 - f) / 2), rx = (at(1) + r) * ends, rz = (at(2) + r) * ends, x = q.x + a[0], z = q.z + a[2] - at(3), m = Math.hypot(x / rx, z / rz); if (m < 1) { const want = Math.sqrt(Math.max(0, 1 - (z / rz) ** 2)) * rx * side; out.set((want - x) * 0.85, 0, z * (1 / Math.max(m, 0.35) - 1) * 0.35).applyQuaternion(this.Q[0]!); hit = true; } }
    for (const [h, k, , r0, r1] of this.body.head.legs as [number, number, number, number, number, number][]) { const A = this.J[h]!, d = A2.copy(this.J[k]!).sub(A), t = THREE.MathUtils.clamp(A3.copy(p).add(out).sub(A).dot(d) / d.lengthSq(), 0, 1), away = A3.copy(p).add(out).sub(A).addScaledVector(d, -t), l = away.length(), R = r0 + (r1 - r0) * t + r + 0.012; if (l < R) { const flat = A4.set(side, 0, 0.25).applyQuaternion(this.Q[0]!).normalize(); away.addScaledVector(flat, R * 0.8).normalize(); out.addScaledVector(away, R - l); hit = true; } } return hit;
  }
  /** An arm as this body would hold it: hanging at ease when standing, clear of trunk and thighs always, the thumb leading. */
  private arm(k: 0 | 1): void {
    const a = k ? 10 : 6, side = k ? -1 : 1, { J, Q } = this, S = this.body.head.skeleton, E = J[a + 1]!, H = J[a + 2]!, l1 = V7.copy(E).distanceTo(J[a]!), l2 = V7.copy(H).distanceTo(E), yaw = Q3.setFromAxisAngle(UP, this.yaw), u = V5.copy(E).sub(J[a]!).normalize(), f = V6.copy(H).sub(E).normalize(), hang = this.still * 0.88, calm = this.walker.act ? 0 : 1 - this.still;
    const u2 = V1.copy(u).addScaledVector(A1.set(side * (this.sex === "m" ? 0.15 : 0.07), 0, -0.05).applyQuaternion(yaw), calm).lerp(A1.set(side * (this.sex === "m" ? 0.2 : 0.15), -0.985, -0.05).applyQuaternion(yaw), hang).normalize(), f2 = V2.copy(f).lerp(A1.set(side * 0.04, -0.97, 0.24).applyQuaternion(yaw), hang).normalize();
    Q[a]!.premultiply(Q1.setFromUnitVectors(u, u2)); Q1.setFromUnitVectors(f, f2); Q[a + 1]!.premultiply(Q1); Q[a + 2]!.premultiply(Q1); E.copy(J[a]!).addScaledVector(u2, l1); H.copy(E).addScaledVector(f2, l2);
    for (let i = 0; i < 3; i++) { let any = false; const to = P1.copy(H), d = P2.copy(H).sub(E).normalize(), elbow = P4.set(0, 0, 0); if (this.outOf(P3.copy(E), 0.045, side, A5)) { elbow.copy(A5); any = true; } for (const [t, r] of [[-0.12, 0.042], [0, 0.036], [0.085, 0.046], [0.15, 0.036]] as const) if (this.outOf(P3.copy(to).addScaledVector(d, t), r, side, A5)) { to.add(A5); any = true; } if (!any) break;
      if (elbow.lengthSq() > 0) { const was = A6.copy(E).sub(J[a]!).normalize(), now = A7.copy(E).add(elbow).sub(J[a]!).normalize(); Q1.setFromUnitVectors(was, now); Q[a]!.premultiply(Q1); E.copy(J[a]!).addScaledVector(now, l1); const fw = A6.copy(d), fn = A7.copy(to).sub(E).normalize(); Q1.setFromUnitVectors(fw, fn); Q[a + 1]!.premultiply(Q1); Q[a + 2]!.premultiply(Q1); H.copy(E).addScaledVector(fn, l2); }
      const bent = A6.copy(H).sub(E).normalize(); this.reach(a, to, 1); Q1.setFromUnitVectors(bent, A7.copy(H).sub(E).normalize()); Q[a + 2]!.premultiply(Q1); }
    // The wrist: nearly straight, and turned so the thumb leads: forward when the arm hangs, up when it is held out.
    const [thumb, knuckle] = this.body.head.hands[k] as [V3, V3], w0 = S[a + 2]!.at, F = V1.copy(H).sub(E).normalize(), along = V2.set(knuckle[0] - w0[0], knuckle[1] - w0[1], knuckle[2] - w0[2]).normalize().applyQuaternion(Q[a + 2]!), free = 1 - 0.35 * this.walker.speaking; Q1.setFromUnitVectors(along, F); Q[a + 2]!.premultiply(Q2.identity().slerp(Q1, 0.7 * free));
    const low = THREE.MathUtils.smoothstep(0.55 - F.y, 0, 0.6), way = V5.set(side * (0.75 * THREE.MathUtils.clamp(F.y + 0.9, 0, 1) - 0.28), 0.6, 1).applyQuaternion(yaw), t0 = V6.set(thumb[0] - w0[0], thumb[1] - w0[1], thumb[2] - w0[2]).applyQuaternion(Q[a + 2]!); way.addScaledVector(F, -way.dot(F)).normalize(); t0.addScaledVector(F, -t0.dot(F)).normalize(); const by = Math.atan2(V7.copy(t0).cross(way).dot(F), t0.dot(way)) * low * 0.92; Q1.setFromAxisAngle(F, by); Q[a + 2]!.premultiply(Q1); Q1.setFromAxisAngle(F, by * 0.55); Q[a + 1]!.premultiply(Q1);
  }
  /** One frame on. `gaze` is where the eyes point, so the head can go part of the way with them. */
  step(dt: number, gaze: { x: number; y: number }): void {
    const w = this.walker, S = this.body.head.skeleton; w.step(dt); this.at.copy(w.at); this.yaw = w.yaw; this.speed.copy(w.vel); this.t += dt; const p = w.shown; for (let b = 0; b < BONES; b++) this.L[b]!.fromArray(p.local as unknown as number[], b * 4).normalize();
    if (this.sex === "m") this.manly();
    this.look.x += (THREE.MathUtils.clamp(gaze.x, -0.9, 0.9) * 0.55 - this.look.x) * (1 - Math.exp(-3.4 * dt)); this.look.y += (-gaze.y * 0.5 - this.look.y) * (1 - Math.exp(-3.4 * dt)); // Standing, a head goes where its owner is looking, not where the recorded one did.
    const face = P1.set(0, 0, 1); for (const b of [4, 3, 2, 1, 0]) face.applyQuaternion(this.L[b]!); this.heed += ((w.idle && !w.act ? 0.92 : 0) - this.heed) * (1 - Math.exp(-4 * dt)); const sx = Math.atan2(face.x, face.z), sy = -Math.asin(THREE.MathUtils.clamp(face.y, -1, 1)); const level = Math.max(this.heed, w.act ? 0 : 0.8); /* On the move people look where they are going, not at the sky. */ this.left.set(sx * (1 - this.heed), sy * (1 - level));
    for (const [b, k] of [[3, 0.4], [4, 0.6]] as const) this.L[b]!.premultiply(this.nod.setFromEuler(E1.set(k * (this.look.y + this.beat * 0.09 - sy * level), k * (this.look.x - sx * this.heed), 0, "YXZ")));
    { const c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.J[0]!.set(this.at.x + p.px * c + p.pz * s, this.at.y + S[0]!.at[1] + p.hip - this.sink, this.at.z - p.px * s + p.pz * c); } this.Q[0]!.setFromAxisAngle(UP, this.yaw).multiply(this.L[0]!); this.fk();
    // Feet: one that is down stays where it came down, on whatever is there; the hips give a little so both can reach.
    let deep = 0; if (dt > 0) for (const k of [0, 1]) { const f = this.planted[k]!, leg = k ? 16 : 13, toe = this.carried(leg + 2, this.body.head.sole[k]![1]!, P1), heel = this.carried(leg + 2, this.body.head.sole[k]![0]!, P2), down = !w.loose && !w.act && (w.idle || ((p.feet >> k) & 1) === 1), g = w.loose ? null : this.ground.under(toe, this.at.y + 0.5, 1.1), up = g === null ? 0 : THREE.MathUtils.clamp(g - this.at.y, -0.32, 0.42), low = Math.min(toe.y, heel.y); f.rise += (up - f.rise) * (1 - Math.exp(-16 * dt)); deep = Math.max(deep, -f.rise);
      if (down && !f.on) { f.on = true; f.at.copy(toe).add(f.off); } if (f.on && (!down || f.at.distanceTo(toe) > 0.24)) f.on = false; const want = P3.set(0, 0, 0); if (f.on) want.set(f.at.x - toe.x, 0, f.at.z - toe.z); if (f.on) f.off.copy(want); else f.off.multiplyScalar(Math.exp(-13 * dt));
      // Never through the ground, and not hanging over it either while it is meant to be down.
      const floor = this.at.y + f.rise + 0.004, y = f.rise + Math.max(0, floor - (low + f.rise)) - (down ? Math.max(0, low + f.rise - floor - 0.05) * 0 : 0), to = P4.copy(this.J[leg + 2]!).add(f.off); to.y += y; this.reach(leg, to, 1); }
    this.sink += ((w.loose ? 0 : Math.min(0.3, deep)) - this.sink) * (1 - Math.exp(-10 * dt)); this.still += ((w.idle && !w.act ? 1 - w.speaking : 0) - this.still) * (1 - Math.exp(-5 * dt)); if (w.act !== "climb") for (const k of [0, 1] as const) this.arm(k); if (w.grip > 0.01) for (const k of [0, 1]) this.reach(k ? 10 : 6, w.hands[k]!, w.grip);
    for (let b = 0; b < BONES; b++) { const a = S[b]!.at, m = this.bones[b]!; m.compose(this.J[b]!, this.Q[b]!, ONE); m.multiply(OFF.makeTranslation(-a[0], -a[1], -a[2])); }
    this.root.matrix.makeRotationY(this.yaw).setPosition(this.at); for (const m of this.root.children) { m.matrix.copy(this.root.matrix); m.matrixWorld.copy(this.root.matrix); } const e = this.body.head.eyes; this.eyes.set((e[0]![0] + e[1]![0]) / 2, (e[0]![1] + e[1]![1]) / 2, (e[0]![2] + e[1]![2]) / 2).applyMatrix4(this.bones[4]!);
  }
  /** A nod on a stressed word, -1 to 1 (town/speech.ts). */ beat = 0;
  /** The bones for the card, then the shape of each leg, for a skirt to fall round. */
  write(out: Float32Array): void {
    this.bones.forEach((m, i) => out.set(m.elements, (this.who * BONES + i) * 16)); const on = this.inSkirt; this.shape.forEach((leg, i) => leg.forEach((s, k) => { const o = (2 * BONES + this.who * STATIONS / 2) * 16 + (i * STATIONS + k) * 4; V.set(s.at[0], s.at[1], s.at[2]).applyMatrix4(this.bones[s.bone]!); out.set([V.x, V.y, V.z, on ? s.wide : 0], o); }));
  }
}
interface Station { at: V3; wide: number; bone: number }
/** How thick a leg is and where its middle lies, measured off the skin a slice at a time: five down the thigh, seven down the shin. */
function legShape(f: File<BodyHead>): Station[][] {
  const h = f.head, P = f.at(Float32Array as never, h.rest, 4) as Float32Array, B = f.at(Uint8Array as never, h.bones, 1) as Uint8Array, S = h.skeleton;
  return h.legs.map((leg) => { const [a, b, c, r0, r1, r2] = leg as [number, number, number, number, number, number];
    return Array.from({ length: STATIONS }, (_, k) => {
      const thigh = k < 5, bone = thigh ? a : b, from = S[bone]!.at, to = S[thigh ? b : c]!.at, t = thigh ? 0.18 + k * 0.18 : 0.04 + (k - 5) * 0.15, on = from.map((v, i) => v + (to[i]! - v) * t) as V3, d = to.map((v, i) => v - from[i]!), long = Math.hypot(...d), u = d.map((v) => v / long), half = long * 0.05, near: V3[] = [];
      for (const m of h.meshes) if (m.mat === "person.skin") for (let i = m.first; i < m.first + m.count; i++) { if (B[i * 4] !== a && B[i * 4] !== b) continue; const q = [0, 1, 2].map((x) => P[i * 3 + x]! - on[x]!) as V3, along = q[0] * u[0]! + q[1] * u[1]! + q[2] * u[2]!; if (Math.abs(along) < half) near.push(q.map((v, x) => v - u[x]! * along) as V3); }
      const guess = thigh ? r0 + (r1 - r0) * t : r1 + (r2 - r1) * t; if (near.length < 6) return { at: on, wide: guess, bone };
      const mid = [0, 1, 2].map((x) => { const l = near.map((q) => q[x]!); return (Math.min(...l) + Math.max(...l)) / 2; }), far = near.map((q) => Math.hypot(q[0] - mid[0]!, q[1] - mid[1]!, q[2] - mid[2]!)), /* A thigh is no circle, and cloth lies close on it: its narrower way, or a skirt would stand off in lumps. */ wide = thigh ? Math.min(guess, far.reduce((a, x) => a + x, 0) / far.length) : Math.max(...far); return { at: on.map((v, x) => v + mid[x]!) as V3, wide, bone };
    }); });
}
/** A piece that hangs from no one bone. */ const SKIRT = BONES;
const DOWN = new THREE.Vector3(0, -1, 0), P5 = new THREE.Vector3();
const [A1, A2, A3, A4, A5, A6, A7] = Array.from({ length: 7 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], Q2 = new THREE.Quaternion(), Q3 = new THREE.Quaternion(), FORE = new THREE.Vector3(0, 0, 1), [M0, M1, M2, M3, M4] = Array.from({ length: 5 }, () => new THREE.Quaternion()) as [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
const ONE = new THREE.Vector3(1, 1, 1), OFF = new THREE.Matrix4(), E1 = new THREE.Euler(), Q1 = new THREE.Quaternion(), [V1, V2, V3_, V4, V5, V6, V7, V8, P1, P2, P3, P4] = Array.from({ length: 12 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];

/** Everybody's bodies as one lot for the card. */
export function bodies(list: Person[]): Bodies {
  const heads = list.map((p) => p.body), sum = (f: (h: BodyHead) => number): number => heads.reduce((n, h) => n + f(h.head), 0), verts = sum((h) => h.verts), points = sum((h) => h.net.count), rest = new Float32Array(verts * 4), restU = new Uint32Array(rest.buffer), bind = new Uint32Array(verts * 4), net = new Float32Array(points * NET_ROWS * 4), netU = new Uint32Array(net.buffer), cloth: number[] = [], index: number[] = [], aux = new Uint32Array(sum((h) => h.face[1] / 4 + h.stencil[1]) * 4); let v0 = 0, n0 = 0, a0 = 0;
  heads.forEach((f, who) => {
    const h = f.head, P = f.at(Float32Array as never, h.rest, 4) as Float32Array, N = f.at(Uint32Array as never, [h.normal[0], h.normal[1] / 4], 4) as Uint32Array, B = f.at(Uint8Array as never, h.bones, 1) as Uint8Array, W = f.at(Uint32Array as never, [h.weights[0], h.weights[1] / 4], 4) as Uint32Array, L = f.at(Uint32Array as never, h.link, 4) as Uint32Array, face = f.at(Uint32Array as never, h.face, 4) as Uint32Array, st = f.at(Uint32Array as never, h.stencil, 4) as Uint32Array, ring = f.at(Uint32Array as never, h.ring, 4) as Uint32Array, rows = face.length / 4, bone = (b: Uint8Array, i: number): number => ((b[i * 4]! + who * BONES) | ((b[i * 4 + 1]! + who * BONES) << 8) | ((b[i * 4 + 2]! + who * BONES) << 16) | ((b[i * 4 + 3]! + who * BONES) << 24)) >>> 0;
    aux.set(face, a0 * 4); const s0 = a0 + rows, cloths = st.length / 3; for (let i = 0; i < cloths; i++) { const o = (s0 + i * 3) * 4; aux.set(st.subarray(i * 3, i * 3 + 3), o); aux[o + 3] = n0; for (let j = 0; j < 8; j++) { const r = ring[i * 8 + j]!; aux[o + 4 + j] = r === 0xffffffff ? r : r + v0; } }
    for (let i = 0; i < h.verts; i++) { const o = (v0 + i) * 4, l = L[i]!; rest.set(P.subarray(i * 3, i * 3 + 3), o); restU[o + 3] = N[i]!; bind[o] = bone(B, i); bind[o + 1] = W[i]!; const isCloth = l >= 0x80000000, k = l & 0x1fffffff; bind[o + 2] = isCloth ? (0x80000000 | (s0 + k * 3)) >>> 0 : k ? ((l & 0x40000000) | (a0 + k)) >>> 0 : 0; bind[o + 3] = who; if (isCloth) cloth.push(v0 + i); }
    list[who]!.net0 = n0; const n = h.net, at = f.at(Float32Array as never, n.at, 4) as Float32Array, out = f.at(Float32Array as never, n.out, 4) as Float32Array, nb = f.at(Uint8Array as never, n.bones, 1) as Uint8Array, nw = f.at(Uint32Array as never, [n.weights[0], n.weights[1] / 4], 4) as Uint32Array, sl = f.at(Float32Array as never, n.slack, 4) as Float32Array, li = f.at(Float32Array as never, n.links, 4) as Float32Array;
    for (let i = 0; i < n.count; i++) { const o = (n0 + i) * NET_ROWS * 4; net.set(at.subarray(i * 3, i * 3 + 3), o); net[o + 3] = sl[i * 3]!; net.set(out.subarray(i * 3, i * 3 + 3), o + 4); net[o + 7] = sl[i * 3 + 1]!; netU[o + 8] = bone(nb, i); netU[o + 9] = nw[i]!; netU[o + 10] = sl[i * 3 + 2]! > 0.5 ? 1 : 0; netU[o + 11] = who; for (let j = 0; j < 16; j++) { const a = li[(i * 16 + j) * 2]!; net[o + 12 + j * 2] = a < 0 ? -1 : a + n0; net[o + 13 + j * 2] = li[(i * 16 + j) * 2 + 1]!; } }
    for (const m of h.meshes) { const I = f.at(Uint32Array as never, m.index, 4) as Uint32Array; for (const i of I) index.push(i + m.first + v0); } for (const c of list[who]!.root.children) c.userData.posed = (c.userData.first as number) + v0; v0 += h.verts; n0 += n.count; a0 += rows + cloths * 3;
  });
  return { rest, bind, aux, net, cloth: new Uint32Array(cloth), index: new Uint32Array(index) };
}

/** Two heads of hair as one lot: all the loose guides, then all the brows and lashes, and the drawn hairs shuffled, so any first part of them is a thinner head of hair on both. */
export function heads(a: Hair, b: Hair): PersonData {
  const P = 80, join = (x: Float32Array, y: Float32Array): Float32Array => { const o = new Float32Array(x.length + y.length), i = a.guides * P, j = b.guides * P; o.set(x.subarray(0, i)); o.set(y.subarray(0, j), i); o.set(x.subarray(i), i + j); o.set(y.subarray(j), x.length + j); return o; }, guides = a.guides + b.guides, points = join(a.points, b.points), rest = new Float32Array(points.length + a.moves.length + b.moves.length); rest.set(points); rest.set(a.moves, points.length); rest.set(b.moves, points.length + a.moves.length);
  const lots = [a, b].map((p, k) => { const h = p.hairs.slice(), to = (g: number): number => (g < p.guides ? g + (k ? a.guides : 0) : g - p.guides + guides + (k ? a.fixed : 0)); for (let i = 0; i < p.count; i++) { const x = h[i * 8 + 4]!; h[i * 8 + 4] = to(x & 0xffff) | (to(x >>> 16) << 16); h[i * 8 + 5] = to(h[i * 8 + 5]!); } return h; });
  const la = a.count - a.fixed, lb = b.count - b.fixed, order = Uint32Array.from({ length: la + lb }, (_, i) => i); let seed = 7; for (let i = order.length - 1; i > 0; i--) { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; const j = seed % (i + 1), t = order[i]!; order[i] = order[j]!; order[j] = t; }
  const hairs = new Uint32Array((a.count + b.count) * 8), row = (i: number): Uint32Array => (i < la ? lots[0]!.subarray(i * 8, i * 8 + 8) : lots[1]!.subarray((i - la) * 8, (i - la) * 8 + 8)); order.forEach((i, at) => hairs.set(row(i), at * 8)); hairs.set(lots[0]!.subarray(la * 8), (la + lb) * 8); hairs.set(lots[1]!.subarray(lb * 8), (la + lb + a.fixed) * 8);
  return { rest, points, out: join(a.out, b.out), hairs, guides, fixed: a.fixed + b.fixed, count: a.count + b.count, colour: b.colour };
}

