// One person puts handcuffs on another who lets them: the hands go behind the back, a cuff on each wrist one after the other, and then a hand
// on the arm. Looks only: who does this to whom, and why, is not settled here. As with the motorbike's rider nothing is a recording: the
// arms go to where the other one's wrists really are, whatever the two are built like.
import * as THREE from "three";
import { Piece, rect, ring, rounded, type P2, type P3 } from "../arms/kit.js";
import type { Model } from "../arms/model.js";
import { Prop } from "../arms/prop.js";
import type { Instance } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import type { Person } from "../town/person.js";
import { Build, hand, limb, pose, read, solve, way, type Limb, type Pose } from "../town/ride.js";
import type { Fist } from "../arms/fingers.js";
import { GEAR } from "./gear.wgsl.js";
import { fingers, loosen, round, shut, slack } from "./grip.js";
type V = THREE.Vector3; type Q = THREE.Quaternion; const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z), smooth = THREE.MathUtils.smoothstep;
const thing = (name: string, parts: Piece[], joints: Model["joints"] = {}): Model => ({ name, parts: parts.map((p) => p.build()), joints, holds: {}, sights: { eye: [0, 0, 1], rear: [0, 0, 1], front: [0, 0, 0], kind: 0 }, muzzle: [0, 0, 0], eject: [0, 0, 0], throwTo: [1, 0, 0], butt: [0, 0, 0], long: 0, skin: GEAR });
/** One cuff, millimetres: the wrist goes through along z, the chain leaves toward +x. The cheek is fixed; the bow turns on its rivet and runs through it on a row of teeth. */
export function cuff(): Model {
  const c = new Piece("cheek", "nickel"), b = new Piece("bow", "nickel"), arc = (r: number, k: number, from: number, to: number, n: number): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = (from + ((to - from) * i) / n) * (Math.PI / 180); return [Math.cos(a) * r, Math.sin(a) * r * k] as P2; }), OVAL = 0.86;
  for (const s of [-1, 1]) c.of("nickel", 0.9).prism([...arc(41, OVAL, -98, 98, 34), ...arc(30, OVAL, 98, -98, 34)], s * 4.4 - 1.3, s * 4.4 + 1.3, 0.7);
  // The lock's box, its key hole, rivets, and the swivel the chain hangs from.
  c.prism(rounded([[24, -33], [40, -20], [47, -6], [47, 6], [40, 20], [24, 33], [31, 14], [33, 0], [31, -14]], [3, 6, 5, 5, 6, 3, 6, 8, 6], 4), -3.2, 3.2, 0.3); for (const s of [-1, 1]) for (const [x, y] of [[-3, 30.6], [-3, -30.6], [36, 11], [36, -11]] as const) c.of("nickel", 1).with([x, y, s * 5.6], [0, s < 0 ? 180 : 0, 0], (q) => q.lathe([[0, 2.9], [0.9, 2.6], [1.3, 1.6], [1.4, 0]], 18, 0.2)); c.of("dark", 0).with([40, 0, 5.75], [0, 0, 0], (q) => { q.prism(ring(1.9, 16), 0, 0.08, 0); q.prism(rect(0, -0.6, 3.6, 0.6), 0, 0.08, 0); });
  c.of("nickel", 1).with([47, 0, 0], [0, 90, 0], (q) => q.lathe([[-1, 4.6], [3, 4.6], [4, 3.9], [5, 2.6], [8, 2.6], [9, 4.2], [11, 4.4], [12, 3.2], [12.2, 0]], 26, 0.4));
  b.of("nickel", 0.9).prism([...arc(39.5, OVAL, 86, 268, 40), ...arc(31, OVAL, 268, 86, 40)], -2.4, 2.4, 0.8); for (let i = 0; i < 17; i++) { const a = ((206 + i * 3.6) * Math.PI) / 180; b.with([Math.cos(a) * 39.6, Math.sin(a) * 39.6 * OVAL, 0], [0, 0, (a * 180) / Math.PI], (q) => q.of("nickel", 1).prism([[-0.6, -1.1], [1.0, 0.9], [-0.6, 0.9]], -2.1, 2.1, 0.1)); }
  b.of("nickel", 1).with([-3, 30.4, 0], [0, 0, 0], (q) => q.lathe([[-3.0, 0], [-3.0, 5], [3.0, 5], [3.0, 0]], 22, 0.4)); return thing("Cuff", [c, b], { bow: { at: [-3, 30.4, 0], axis: [0, 0, 1], turn: -112 } });
}
/** Three links between the swivels, along x. */
export function links(): Model { const p = new Piece("links", "nickel"); for (let i = 0; i < 3; i++) p.of("nickel", 1).with([(i - 1) * 10.6, 0, 0], [i % 2 ? 90 : 0, 0, 0], (q) => q.sweep(Array.from({ length: 20 }, (_, k) => { const a = (k / 20) * Math.PI * 2; return [Math.cos(a) * 4.6 + Math.sign(Math.cos(a)) * 2.6, Math.sin(a) * 4.4, 0] as P3; }), ring(1.45, 9), [0, 0, 1], true)); return thing("Links", [p]); }
/** Seconds: hands behind, cuffs out, first one shut, second one shut, a hand on the arm, done. */ export const WHEN = { back: 1.1, out: 1.35, one: 2.25, two: 3.35, lead: 4.3, long: 4.7 } as const;
/** How far behind the officer stands, and a little to one side. */ const STANDS = { x: -0.05, z: -0.60 } as const, /** How far up the forearm from its joint a cuff sits. */ UP_ARM = 0.022;
class Part { readonly f: Build; readonly was: Pose = pose(); readonly out: Pose = pose(); constructor(readonly p: Person, private readonly does: (dt: number, J: V[], Q: Q[]) => void) { this.f = new Build(p); } readonly full = false; readonly own = true; pose(dt: number, J: V[], Qs: Q[]): void { this.does(dt, J, Qs); } tread(): number { return 0; } }
export type Stage = "none" | "putting" | "held" | "taking";
export class Cuffing {
  stage: Stage = "none"; t = 0; private a: Part | null = null; private b: Part | null = null; private props: { cuffs: [Prop, Prop]; links: Prop } | null = null; private readonly at: [THREE.Matrix4, THREE.Matrix4] = [new THREE.Matrix4(), new THREE.Matrix4()]; /** Where the wrists of the one are, for the other's hands. */ private readonly wrist = [vec(), vec()]; private readonly fore = [vec(), vec()]; private readonly palmAt = vec(); private readonly palmQ = new THREE.Quaternion(); private with = 0; private busy = false; private from: Limb[] = [limb(), limb()];
  constructor(private readonly v: Viewer | null, private readonly root: THREE.Object3D | null, private readonly say: (what: "cloth" | "pouch" | "cuff", at: V) => void) {}
  get on(): boolean { return this.stage !== "none"; } has(p: Person): boolean { return this.a?.p === p || this.b?.p === p; }
  start(officer: Person, other: Person): void {
    this.end(); const yaw = other.walker.yaw, s = Math.sin(yaw), k = Math.cos(yaw), o = other.at; officer.walker.place(vec(o.x + k * STANDS.x + s * STANDS.z, o.y, o.z - s * STANDS.x + k * STANDS.z), yaw); this.a = new Part(officer, (dt, J, Q) => this.officer(dt, J, Q)); this.b = new Part(other, (dt, J, Q) => this.other(dt, J, Q)); officer.ride = this.a; other.ride = this.b; this.stage = "putting"; this.t = 0; this.with = 0;
    if (this.v && this.root && !this.props) { this.props = { cuffs: [new Prop(this.v, cuff()), new Prop(this.v, cuff())], links: new Prop(this.v, links()) }; for (const p of [...this.props.cuffs, this.props.links]) this.root.add(p.root); }
  }
  /** Off again, the same way back. */ loose(): void { if (this.stage === "held") { this.stage = "taking"; this.t = WHEN.long; } }
  end(): void { for (const x of [this.a, this.b]) if (x) { if (x.p.ride === x) x.p.ride = null; loosen(x.p); } this.a = this.b = null; this.stage = "none"; this.show(false); }
  private show(on: boolean): void { if (this.props) for (const p of [...this.props.cuffs, this.props.links]) p.show(on); }
  /** Before the two are stepped. */
  step(dt: number): void {
    if (!this.a || !this.b) return; const was = this.t; if (this.stage === "putting") this.t += dt; if (this.stage === "taking") this.t -= dt * 1.15; const past = (x: number): boolean => (was < x && this.t >= x) || (was >= x && this.t < x); for (const x of [WHEN.one, WHEN.two]) if (past(x)) this.say("cuff", this.wrist[x === WHEN.one ? 1 : 0]!); if (past(WHEN.out)) this.say("pouch", this.a.p.at); if (past(0.2)) this.say("cloth", this.b.p.at);
    if (this.stage === "putting" && this.t >= WHEN.long) { this.t = WHEN.long; this.stage = "held"; } if (this.stage === "taking" && this.t <= 0) { this.end(); return; } this.with += ((this.stage === "held" ? 0 : 1) - this.with) * (1 - Math.exp(-4 * dt)); if (this.stage !== "held") for (const x of [this.a, this.b]) { x.p.walker.want.set(0, 0, 0); x.p.walker.turn(this.b.p.walker.yaw); }
  }
  /** Both hands to the small of the back, one wrist just above the other, palms out. */
  private other(_dt: number, J: V[], Qs: Q[]): void {
    const { f, was, out: o } = this.b!, t = this.t, w = smooth(t, 0, WHEN.back); read(f, J, Qs, was); read(f, J, Qs, o); if (w <= 0) return; const body = o.back[0]!.clone(), give = smooth(t, 0.2, WHEN.back), tug = (x: number): number => Math.exp(-(((t - x) / 0.09) ** 2));
    // The shoulders go back and the head goes down a little; each cuff is felt as it shuts.
    const side = vec(1).applyQuaternion(body), lean = 0.07 * give + 0.03 * (tug(WHEN.one) + tug(WHEN.two)); for (let i = 1; i < 5; i++) o.back[i]!.premultiply(Q1.setFromAxisAngle(side, [0, 0.5, 1, 1.6, 2.6][i]! * lean)); for (const k of [0, 1]) { const s = k ? -1 : 1; o.clav[k]!.premultiply(Q1.setFromAxisAngle(vec(0, 1), s * 0.16 * give)).premultiply(Q1.setFromAxisAngle(side, lean)); }
    for (const k of [0, 1]) { const s = k ? -1 : 1, L = o.hand[k]!, to = limb(), when = smooth(t, k ? 0 : 0.12, k ? WHEN.back - 0.12 : WHEN.back), along = vec(-s * 0.60, -0.78, -0.10).normalize(), palm = vec(0, 0.05, -1); palm.addScaledVector(along, -palm.dot(along)).normalize(); hand(f, k, along, palm, to.q); to.q.premultiply(body); const deep = f.her ? -0.150 : -0.178; to.p.set(s * 0.041, 0.095 + (k ? 0.012 : -0.012) - 0.012 * (tug(WHEN.one) + tug(WHEN.two)), deep - (k ? 0.034 : 0)).applyQuaternion(body).add(was.hip); to.pole.set(s * 0.85, -0.05, -0.55).applyQuaternion(body);
      // Round the hip, not through it.
      const mid = vec(s * 0.33, 0.06, -0.05).applyQuaternion(body).add(was.hip), late = vec(s * 0.20, 0.07, -0.24).applyQuaternion(body).add(was.hip); way([L.p.clone(), mid, late, to.p], when, L.p); L.q.slerp(to.q, when); L.pole.lerp(to.pole, when).normalize(); }
    solve(f, o, J, Qs, w, w); for (const k of [0, 1]) fingers(this.b!.p, k, null, LOOSE, w); for (const k of [0, 1]) { const a = k ? 10 : 6; this.wrist[k]!.copy(J[a + 2]!); this.fore[k]!.copy(J[a + 1]!).sub(J[a + 2]!).normalize(); }
  }
  /** The left hand steadies what the right one works on; the cuffs come from the back of the belt. */
  private officer(_dt: number, J: V[], Qs: Q[]): void {
    const { f, was, out: o } = this.a!, t = this.t, B = this.b!, by = B.p.walker.yaw; read(f, J, Qs, was); read(f, J, Qs, o); const w = smooth(t, 0.15, 0.9) * this.with; if (w <= 1e-3) { if (this.busy) { loosen(this.a!.p); this.busy = false; } return; } this.busy = true;
    const turn = Q2.setFromAxisAngle(vec(0, 1), by).clone(), P = (x: number, y: number, z: number): V => vec(x, y, z).applyQuaternion(turn), side = P(1, 0, 0), bend = 0.20 * smooth(t, 0.9, 1.7) * (1 - 0.6 * smooth(t, WHEN.two + 0.2, WHEN.lead)); for (let i = 1; i < 5; i++) o.back[i]!.premultiply(Q1.setFromAxisAngle(side, [0, 0.5, 1, 1.2, 2.3][i]! * bend)); for (const k of [0, 1]) o.clav[k]!.premultiply(Q1.setFromAxisAngle(side, bend));
    const W = this.wrist, me = this.a!.p, arm = B.p.bones[k_(0)]!, elbow = vec(...B.p.body.head.skeleton[7]!.at).applyMatrix4(arm), top = vec(...B.p.body.head.skeleton[6]!.at).applyMatrix4(arm);
    // Every hand goes round something: which hand, how far up the forearm from the wrist, from which side, how thick it is there.
    type Grip = { l: Limb; f: Fist | null }; const at = (k: number, w: number, up: number, side: V, thick: number, way: V, pole: V): Grip => { const l = round(me, f, k, W[w]!.clone().addScaledVector(this.fore[w]!, up), this.fore[w]!, side, thick, way, limb()); l.pole.copy(pole); return { l, f: shut(me, k, thick) }; };
    // The left takes hold of each hand below its wrist, from behind and under; the right brings the cuff to the wrist above that and presses it shut.
    const holds = (w: number): Grip => at(0, w, -0.055, P(0.25, -0.55, -0.80), 0.027, P(-1, 0.2, 0.2), P(0.8, -0.7, -0.2)), presses = (w: number): Grip => at(1, w, UP_ARM + 0.004, P(-0.50, 0.25, -0.85), 0.043, P(0.6, 0.6, 0.1), P(-0.8, -0.7, -0.2));
    const upper = elbow.clone().sub(top).normalize(), lead = ((): Grip => { const l = round(me, f, 0, top.clone().lerp(elbow, 0.62), upper, P(0.9, -0.05, -0.45), B.f.her ? 0.047 : 0.058, P(-0.3, 0, 0.95), limb()); l.pole.copy(P(0.8, -0.7, -0.3)); return { l, f: shut(me, 0, B.f.her ? 0.047 : 0.058) }; })();
    const belt = ((): Grip => { const l = limb(), along = P(0.72, -0.62, -0.25).normalize(), palm = P(0.25, 0.10, 0.96); palm.addScaledVector(along, -palm.dot(along)).normalize(); hand(f, 1, along, palm, l.q); l.p.copy(was.hip).add(P(-0.075, 0.075, -0.175)).addScaledVector(along, -0.085).addScaledVector(palm, -0.022); l.pole.copy(P(-0.8, 0.1, -0.7)); return { l, f: HALF }; })(), own = (k: number): Grip => ({ l: o.hand[k]!, f: null });
    // When each has got there.
    const L: [number, Grip][] = [[0, own(0)], [0.95, holds(1)], [WHEN.one + 0.20, holds(1)], [WHEN.one + 0.62, holds(0)], [WHEN.two + 0.25, holds(0)], [WHEN.lead, lead]], R: [number, Grip][] = [[0.15, own(1)], [WHEN.out - 0.35, belt], [WHEN.out - 0.12, belt], [WHEN.one - 0.12, presses(1)], [WHEN.one + 0.18, presses(1)], [WHEN.two - 0.12, presses(0)], [WHEN.two + 0.30, presses(0)], [WHEN.lead, at(1, 1, 0.085, P(-0.55, -0.35, -0.75), 0.034, P(0.8, 0.3, 0.2), P(-0.8, -0.7, -0.2))]];
    [L, R].forEach((l, k) => { let i = 0; while (i + 2 < l.length && t > l[i + 1]![0]) i++; const [t0, A] = l[i]!, [t1, C] = l[i + 1]!, a = A.l, b = C.l, u = smooth(t, t0, t1), h = o.hand[k]!, far = a.p.distanceTo(b.p), arc = Math.sin(Math.PI * u) * Math.min(0.10, far * 0.28), p = a.p.clone().lerp(b.p, u).add(P(k ? -arc * 0.8 : arc * 0.8, 0, -arc * 0.5)), q = a.q.clone().slerp(b.q, u), pole = a.pole.clone().lerp(b.pole, u).normalize(); h.p.copy(p); h.q.copy(q); h.pole.copy(pole);
      // Open on the way, shut once there; the right one keeps the cuffs in it.
      const way = Math.sin(Math.PI * u) * smooth(far, 0.02, 0.10); fingers(me, k, A.f, C.f, smooth(u, 0.35, 1)); if (way > 0.01) fingers(me, k, blend(A.f, C.f, smooth(u, 0.35, 1)), k && t > WHEN.out - 0.35 && t < WHEN.two ? HALF : null, way * 0.8); /* The arms go back to hanging as this lets go, and the hands with them. */ if (w < 1) fingers(me, k, blend(A.f, C.f, smooth(u, 0.35, 1)), null, 1 - w); });
    solve(f, o, J, Qs, w, w); this.palmAt.copy(J[12]!).add(V1.copy(f.palm[1]!.along).applyQuaternion(Qs[12]!).multiplyScalar(0.095)); this.palmQ.copy(Qs[12]!);
  }
  /** After both have been stepped: the cuffs go where the hand or the wrists are. */
  after(): void {
    if (!this.props || !this.on) return; const t = this.t, out = t > WHEN.out - 0.1; this.show(out); if (!out) return; const { cuffs, links: chain } = this.props;
    const mid = this.wrist[0]!.clone().add(this.wrist[1]!).multiplyScalar(0.5), held = vec(0, 1).applyQuaternion(this.palmQ);
    [1, 0].forEach((k, i) => {
      const shut = i ? WHEN.two : WHEN.one, z = this.fore[k]!.clone(), c = this.wrist[k]!.clone().addScaledVector(z, UP_ARM), x = mid.clone().sub(c); x.addScaledVector(z, -x.dot(z)).normalize(); const on = M1.makeBasis(x, V2.crossVectors(z, x), z).setPosition(c), near = smooth(t, shut - 0.32, shut - 0.04), h = this.at[i]!; // In the hand until then, the second hanging from the first.
      const p = this.palmAt.clone().addScaledVector(held, i ? -0.075 : 0.0), q = new THREE.Quaternion().setFromRotationMatrix(on); if (i && t > WHEN.one) p.lerp(V3.setFromMatrixPosition(this.at[0]!).addScaledVector(V2.set(0, -1, 0), 0.10), 0.35); q.slerp(this.palmQ, 0.5 * (1 - near)); h.compose(p.lerp(c, near), q, SIZE); cuffs[i]!.put(h, { joints: { bow: 1 - smooth(t, shut - 0.10, shut) }, loose: {} });
    });
    const e = [0, 1].map((i) => vec(0.0575, 0, 0).applyMatrix4(this.at[i]!)) as [V, V], d = e[1].clone().sub(e[0]), x = d.lengthSq() > 1e-6 ? d.normalize() : vec(1), y = vec(0, 0, 1).addScaledVector(x, -x.z).normalize(); chain.put(M1.makeBasis(x, y, V2.crossVectors(x, y)).setPosition(e[0].clone().add(e[1]).multiplyScalar(0.5)), { joints: {}, loose: {} });
  }
  /** For the checks: the palms of one from what they work on, metres. */ gap(): number { return this.palmAt.distanceTo(this.wrist[this.t < WHEN.one + 0.4 ? 1 : 0]!); }
  instances(): Instance[] { return this.props && this.on ? [...this.props.cuffs, this.props.links].flatMap((p) => p.instances()) : []; }
}
/** A hand that hangs behind a back, and one that carries something light. */ const LOOSE = slack(0.28), HALF = slack(0.50), blend = (a: Fist | null, b: Fist | null, u: number): Fist => { const o = slack(0); for (let i = 0; i < 15; i++) o.bend[i] = (a?.bend[i] ?? 0) * (1 - u) + (b?.bend[i] ?? 0) * u; for (let i = 0; i < 5; i++) o.spread[i] = (a?.spread[i] ?? 0) * (1 - u) + (b?.spread[i] ?? 0) * u; return o; };
const k_ = (k: number): number => (k ? 10 : 6), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M1 = new THREE.Matrix4(), V1 = vec(), V2 = vec(), V3 = vec(), /** For a wrist, not for a forearm. */ SIZE = vec(0.86, 0.86, 0.86);
