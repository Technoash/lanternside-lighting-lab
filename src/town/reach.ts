// A hand on something. The hand is put on the thing first, in one of a few ways a hand holds (grips.ts), and the arm follows: how far
// round the thing the palm lies, how askew, and where the elbow is are chosen together, so that wrist, forearm and shoulder are easiest.
// Whatever is chosen, the hand is on the thing. Whoever wants something held says every frame what it is (Hands.ask) and nothing about arms.
import * as THREE from "three";
import { fist, type Fist } from "../arms/fingers.js";
import { between, fitted, GRASPS, type Fits } from "./grips.js";
import type { Arm } from "./hands.js";
import type { Person } from "./person.js";
type V = THREE.Vector3; type Q = THREE.Quaternion;
/** What is held, in the world. */
export interface Held {
  /** What it is: another name is another thing, and the hand goes over to it instead of being on it at once. */ name: string; grasp: keyof typeof GRASPS;
  /** The middle of it, where the hand is. */ at: V; /** The way it runs, to the thumb's side. */ axis: V; /** The way the palm looks, near enough: for a ring, to the ring's middle. */ face: V;
  /** Half its thickness, metres; and how big the ring is, if it is one. */ r: number; ring?: number;
  /** How far round it the palm may go from there, radians: more is on toward where the fingers point. */ spin: [number, number];
  /** How far the hand is off it (along `lift`) and how open, 0 to 1: on its way from one place on it to another. */ off?: number; lift?: V; open?: number; /** Two fingers out over a lever beside it, and how far they have pulled it. */ lever?: number; /** 0 to 1: how far it may turn on it, as it was not fitted there, rather than bend the wrist past its ordinary way. */ gives?: number; /** Seconds to come to it from something else, and to go from it. */ slow?: number;
}
/** What is easy for a wrist and what is still ordinary, in degrees: middle, how soon it is minded, and where it is minded a lot. The numbers are from measured people. */
export const EASE = { flex: [-12, 22, -35, 25], side: [-5, 9, -18, 10], turn: [10, 38, -45, 60] } as const;
interface Side { held: Held | null; name: string; /** Said this frame. */ now: boolean; /** Round it, askew, the elbow: chosen, and as they are. */ readonly want: number[]; readonly x: number[]; fits: Fits | null; readonly fist: Fist; /** Going over: how far, and from where, in the chest's own axes. */ t: number; readonly fromP: V; readonly fromQ: Q; /** Where the hand was last, in the chest's axes. */ readonly lastP: V; readonly lastQ: Q; been: boolean; least: number; tried: number }
const v = (): V => new THREE.Vector3(), DEG = 180 / Math.PI, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
const [T, P, F0, F, AL, PA, C, D, E, B, G, X1, X2, A1, A2, A3, A4, SH, OUT, UP, AH, REF, LP, AHEAD] = Array.from({ length: 24 }, v) as V[] as [V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V, V], [q1, q2, q3] = [0, 1, 2].map(() => new THREE.Quaternion()) as [Q, Q, Q], M2 = new THREE.Matrix4(), M3 = new THREE.Matrix4();
export class Reach {
  readonly side: [Side, Side] = [0, 1].map(() => ({ held: null, name: "", now: false, want: [0, 0.3, 0], x: [0, 0.3, 0], fits: null, fist: fist(), t: 1, fromP: v(), fromQ: new THREE.Quaternion(), lastP: v(), lastQ: new THREE.Quaternion(), been: false, least: 0, tried: 0 })) as unknown as [Side, Side];
  private l1 = 0; private l2 = 0; private flex = 0; private dev = 0; private turn = 0; private far = 0;
  constructor(private readonly p: Person) {}
  anew(): void { for (const s of this.side) { s.been = false; s.name = ""; s.t = 1; } }
  ask(k: 0 | 1, h: Held): void { const s = this.side[k]; s.held = h; s.now = true; }
  /** The shoulder of this arm as the body has it, and the chest's own ways. */
  private body(k: 0 | 1): void { const { J, Q } = this.p, a = k ? 10 : 6; SH.copy(J[a]!); this.l1 = J[a + 1]!.distanceTo(SH); this.l2 = J[a + 2]!.distanceTo(J[a + 1]!); OUT.set(k ? -1 : 1, 0, 0).applyQuaternion(Q[2]!); UP.set(0, 1, 0).applyQuaternion(Q[2]!); AH.set(0, 0, 1).applyQuaternion(Q[2]!); /* An elbow hangs, a little out and behind. */ REF.copy(UP).negate().addScaledVector(OUT, 0.42).addScaledVector(AH, -0.25).normalize(); AHEAD.copy(AH).multiplyScalar(0.85).addScaledVector(UP, -0.5).normalize(); REF.addScaledVector(AHEAD, -REF.dot(AHEAD)).normalize(); }
  /** Which way the elbow of an arm that points along `d` goes by itself. It is carried round with the arm from where it is held out in front: measured each time against the way down, it turned right round in a frame as an arm came past hanging. */
  private hangs(d: V, out: V): void { out.copy(REF).applyQuaternion(q2.setFromUnitVectors(AHEAD, d)); }
  /** The hand for these: its turn in q1 and the wrist in C. */
  private hand(m: Arm, h: Held, f: Fits, spin: number, lean: number): void {
    T.copy(h.axis).normalize(); P.copy(h.face).addScaledVector(T, -h.face.dot(T)).normalize(); F0.crossVectors(T, P).multiplyScalar(m.s); const c = Math.cos(spin), s = Math.sin(spin); F.copy(F0).multiplyScalar(c).addScaledVector(P, -s); P.multiplyScalar(c).addScaledVector(F0, s);
    AL.copy(F).multiplyScalar(Math.cos(lean)).addScaledVector(T, Math.sin(lean)); turned(m.hand.along, m.hand.palm, AL, P, q1); between(f, lean, spin, C); C.applyQuaternion(q1).negate().add(h.at); if (h.off) C.addScaledVector(h.lift ?? P, h.off * (h.lift ? 1 : -1));
  }
  /** The arm to a wrist, the elbow turned by so much from how it hangs; how much it minds. Leaves the upper arm in E, the forearm in D, the elbow's hinge in G, and the shoulder in LP. */
  private arm(k: 0 | 1, m: Arm, at: V, q: Q, by: number): number {
    const { l1, l2 } = this, all = l1 + l2; D.copy(at).sub(SH); let d = D.length(); /* The shoulder itself comes forward for the last of the way. */ const J5 = this.p.J[k ? 9 : 5]!; A4.copy(SH).sub(J5).normalize(); LP.copy(D).addScaledVector(A4, -D.dot(A4) * 0.9).divideScalar(Math.max(d, 1e-4)).multiplyScalar(0.042 * smooth(d / all, 0.80, 1.0)).add(SH); D.copy(at).sub(LP); d = D.length(); this.far = d / all; const r0 = clamp(d, Math.abs(l1 - l2) + 0.01, all - 1e-4), x = (l1 * l1 - l2 * l2 + r0 * r0) / (2 * r0), r = Math.sqrt(Math.max(0, l1 * l1 - x * x)); D.divideScalar(Math.max(d, 1e-6));
    this.hangs(D, B); B.applyQuaternion(q2.setFromAxisAngle(D, by * m.s)); E.copy(D).multiplyScalar(x).addScaledVector(B, r); G.crossVectors(B, D); D.multiplyScalar(r0).sub(E).normalize(); E.normalize(); G.addScaledVector(D, -G.dot(D)).normalize();
    // The wrist, as in hands.ts.
    A1.copy(m.hand.palm).applyQuaternion(q); A2.copy(m.hand.along).applyQuaternion(q); A3.copy(m.hand.across).applyQuaternion(q); const f = Math.atan2(-D.dot(A1), D.dot(A2)), s = Math.asin(clamp(-D.dot(A3), -1, 1)); A1.multiplyScalar(Math.cos(f)).addScaledVector(A2, Math.sin(f)); A1.addScaledVector(D, -A1.dot(D)).normalize(); A2.copy(G).multiplyScalar(m.s); const t = Math.atan2(A3.crossVectors(A2, A1).dot(D), A2.dot(A1)) * m.s; this.flex = f * DEG; this.dev = s * DEG; this.turn = t * DEG;
    const mind = (x: number, e: readonly [number, number, number, number]): number => ((x - e[0]) / e[1]) ** 2 + (Math.max(0, e[2] - x, x - e[3]) / 6) ** 2, side = E.dot(OUT) * l1, high = E.dot(UP);
    return mind(this.flex, EASE.flex) + mind(this.dev, EASE.side) + /* As far as a wrist goes to the side at all. */ (Math.max(0, -27 - this.dev, this.dev - 17) / 3) ** 2 + mind(this.turn, EASE.turn) + /* Elbows hang, and are not in the ribs. */ (by / 0.75) ** 2 + (Math.max(0, 0.02 - side) / 0.04) ** 2 + (Math.max(0, high + 0.12) / 0.10) ** 2 + (Math.max(0, d / all - 0.97) / 0.01) ** 2;
  }
  private cost(k: 0 | 1, m: Arm, s: Side, x: readonly number[]): number { this.hand(m, s.held!, s.fits!, x[0]!, x[1]!); return this.arm(k, m, C, q1, x[2]!) + 0.25 * x[0]! * x[0]! + 1.2 * (x[1]! - 0.35) ** 2; }
  /** The easiest way to hold it: everywhere at first, and after that only near where it was. */
  private choose(k: 0 | 1, m: Arm, s: Side, everywhere: boolean): void {
    const lo = [s.held!.spin[0], s.fits!.lean[0], -0.7], hi = [s.held!.spin[1], s.fits!.lean[1], 1.3], w = s.want, y = [0, 0, 0]; let least = Infinity;
    if (everywhere) { for (let a = 0; a < 5; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 6; c++) { y[0] = lo[0]! + ((hi[0]! - lo[0]!) * a) / 4; y[1] = lo[1]! + (hi[1]! - lo[1]!) * (0.25 + 0.5 * b); y[2] = lo[2]! + ((hi[2]! - lo[2]!) * c) / 5; const u = this.cost(k, m, s, y); if (u < least) { least = u; w[0] = y[0]!; w[1] = y[1]!; w[2] = y[2]!; } } } else { for (let i = 0; i < 3; i++) w[i] = clamp(w[i]!, lo[i]!, hi[i]!); least = this.cost(k, m, s, w); /* There may be an easier way altogether, that small steps never find: one other is tried each time. */ const n = (s.tried = (s.tried + 7) % 30); y[0] = lo[0]! + ((hi[0]! - lo[0]!) * (n % 6)) / 5; y[1] = w[1]!; y[2] = lo[2]! + ((hi[2]! - lo[2]!) * Math.floor(n / 6)) / 5; const u = this.cost(k, m, s, y); if (u < least * 0.85 - 0.05) { least = u; for (let i = 0; i < 3; i++) w[i] = y[i]!; } }
    for (let step = everywhere ? 0.2 : 0.09; step > 0.012; step *= 0.4) for (let n = 0; n < (everywhere ? 6 : 1); n++) for (let i = 0; i < 3; i++) for (const d of [step, -step]) { const was = w[i]!; w[i] = clamp(was + d * (i === 1 ? 0.5 : 1), lo[i]!, hi[i]!); const u = this.cost(k, m, s, w); if (u < least - 1e-4) { least = u; break; } w[i] = was; } s.least = least;
  }
  /** After everything else: true if the hand is on something, or still coming away from it, and the arm has been seen to. */
  step(k: 0 | 1, m: Arm, dt: number): boolean {
    const s = this.side[k], { J, Q } = this.p, a = k ? 10 : 6, on = s.now && s.held !== null; if (!on && s.name === "" ) { this.note(k); return false; } const h = s.held!, wrist = J[a + 2]!;
    const name = on ? h.name : "-"; if (name !== s.name) { /* From where the hand really was: nothing jumps. */ s.t = s.been ? 0 : 1; s.fromP.copy(s.lastP); s.fromQ.copy(s.lastQ); if (s.name === "") { this.body(k); s.x[2] = this.swivel(k, m); } s.name = name; }
    this.body(k); if (s.t < 1) s.t = Math.min(1, s.t + dt / (h.slow ?? 0.34));
    if (on) { s.fits = fitted(m.hand, GRASPS[h.grasp], h.r, h.ring ?? 0); const fresh = s.t === 0 || !s.been; this.choose(k, m, s, fresh || s.least > 14); if (fresh) { s.x[0] = s.want[0]!; s.x[1] = s.want[1]!; if (!s.been) s.x[2] = s.want[2]!; } const e = dt > 0 ? 1 - Math.exp(-13 * dt) : 0; for (let i = 0; i < 3; i++) { const most = (h.open || s.t < 1 ? (i === 2 ? 5 : 7) : i === 2 ? 3.2 : 2.4) * dt; s.x[i]! += clamp((s.want[i]! - s.x[i]!) * e, -most, most); } this.hand(m, h, s.fits, s.x[0]!, s.x[1]!); between(s.fits, s.x[1]!, s.x[0]!, X1, s.fist); if (h.lever !== undefined) for (let i = 3; i < 9; i++) s.fist.bend[i]! *= 0.12 + 0.34 * h.lever; }
    else { q1.copy(Q[a + 2]!); C.copy(wrist); /* The short way round, and never in a jump: an arm that points where elbows hang says its elbow is anywhere. */ const w = this.swivel(k, m) - s.x[2]!; s.x[2]! += clamp((w - 2 * Math.PI * Math.round(w / (2 * Math.PI))) * (1 - Math.exp(-13 * dt)), -5 * dt, 5 * dt); }
    if (s.t < 1) { const t = s.t * s.t * (3 - 2 * s.t); A1.copy(s.fromP).applyQuaternion(Q[2]!).add(J[2]!); const bow = Math.sin(Math.PI * t) * Math.min(1, C.distanceTo(A1) / 0.15); C.lerp(A1, 1 - t); q1.slerp(q3.copy(Q[2]!).multiply(s.fromQ), 1 - t); /* Round and not through, the more the further it goes. */ C.addScaledVector(AH, -0.05 * bow).addScaledVector(UP, 0.02 * bow); } else if (!on) { s.name = ""; s.now = false; this.note(k); return false; }
    // A wrist that cannot go that far holds the hand back; the thing slips in it rather than the skin wringing.
    this.arm(k, m, C, q1, s.x[2]!); /* An open hand on its way goes as its forearm does. */ { const far = Math.max(on ? Math.min(1, h.open ?? 0) : 0, s.t < 1 ? Math.sin(Math.PI * s.t) : 0), on_ = on ? (h.gives ?? 0) : 0; this.easy(k, m, s.x[2]!, Math.max(far, on_), 30 + 30 * far); } this.place(k, m, q1); this.note(k); s.now = false; return true;
  }
  /** A hand that somebody else has put where it is, on a weapon: it stays exactly there, and the elbow goes where the wrist minds least, in no hurry. */
  /** The hand turned about the middle of its palm toward what the wrist can do, `most` degrees at the most: askew on what it holds, and round it. Turning it moves the wrist, and that the forearm: a few times over. */
  private easy(k: 0 | 1, m: Arm, by: number, gives: number, most: number): void {
    if (gives < 0.001) return; const w = m.hand, mid = PA.copy(w.along).multiplyScalar(0.072).addScaledVector(w.palm, 0.03).applyQuaternion(q1).add(C); let side = 0, bend = 0;
    for (let n = 0; n < 4; n++) { const da = (clamp(side + this.dev - clamp(this.dev, -22, 13), -most, most) - side) * gives, db = (clamp(bend + this.flex - clamp(this.flex, -42, 40), -most, most) - bend) * gives; if (Math.abs(da) + Math.abs(db) < 0.2) break; side += da; bend += db; q1.multiply(q3.setFromAxisAngle(w.palm, (-da / DEG) * m.s)).multiply(q3.setFromAxisAngle(w.across, (db / DEG) * m.s)); C.copy(w.along).multiplyScalar(-0.072).addScaledVector(w.palm, -0.03).applyQuaternion(q1).add(mid); this.arm(k, m, C, q1, by); }
  }
  /* `gives`: how far (0 to 1) the hand may turn on what it holds, about the middle of its palm: askew on it, and round it. */
  settle(k: 0 | 1, m: Arm, dt: number, fresh: boolean, gives = 0): void {
    const s = this.side[k], { J, Q } = this.p, a = k ? 10 : 6; this.body(k); C.copy(J[a + 2]!); q1.copy(Q[a + 2]!); let best = 0, least = Infinity; const now = s.x[2]!; for (let i = 0; i <= 20; i++) { const by = -0.7 + i * 0.1, u = this.arm(k, m, C, q1, by) + (fresh ? 0 : 0.8 * (by - now) ** 2); if (u < least) { least = u; best = by; } }
    s.x[2] = fresh || dt <= 0 ? best : now + clamp((best - now) * (1 - Math.exp(-9 * dt)), -2.6 * dt, 2.6 * dt); this.arm(k, m, C, q1, s.x[2]!);
    this.easy(k, m, s.x[2]!, gives, 30);
    this.place(k, m, q1); this.note(k);
  }
  /** For fitting a hold: what the wrist and arm mind with the hand just there, and the wrist's angles. */
  settled(k: 0 | 1, m: Arm, at: V, q: Q): { much: number; angles: [number, number, number]; short: number } { this.body(k); q1.copy(q); C.copy(at); let best = 0, least = Infinity; for (let i = 0; i <= 20; i++) { const by = -0.7 + i * 0.1, u = this.arm(k, m, C, q1, by); if (u < least) { least = u; best = by; } } this.arm(k, m, C, q1, best); return { much: least, angles: [this.flex, this.dev, this.turn], short: Math.max(0, at.distanceTo(SH) - this.l1 - this.l2) }; }
  /** Where this arm's elbow is now, as `arm` counts it. */
  private swivel(k: 0 | 1, m: Arm): number { const { J } = this.p, a = k ? 10 : 6; D.copy(J[a + 2]!).sub(SH).normalize(); this.hangs(D, B); A1.copy(J[a + 1]!).sub(SH); A1.addScaledVector(D, -A1.dot(D)); if (A1.length() < 0.012) return 0; return clamp(Math.atan2(A2.crossVectors(B, A1).dot(D), B.dot(A1)) * m.s, -2.4, 2.4); }
  /** The bones, from what `arm` left. */
  private place(k: 0 | 1, m: Arm, q: Q): void {
    const { J, Q } = this.p, a = k ? 10 : 6, c = k ? 9 : 5; q2.setFromUnitVectors(A1.copy(SH).sub(J[c]!).normalize(), A2.copy(LP).sub(J[c]!).normalize()); Q[c]!.premultiply(q2); J[a]!.copy(LP); J[a + 1]!.copy(LP).addScaledVector(E, this.l1); J[a + 2]!.copy(J[a + 1]!).addScaledVector(D, this.l2); turned(m.upper, m.hinge, E, A1.copy(G).addScaledVector(E, -G.dot(E)).normalize(), Q[a]!); turned(m.fore, m.hinge, D, G, Q[a + 1]!); const w = this.turn / DEG - m.made; Q[a + 1]!.premultiply(q2.setFromAxisAngle(D, (w - 2 * Math.PI * Math.round(w / (2 * Math.PI))) * 0.62 * m.s)); Q[a + 2]!.copy(q);
  }
  /** Remembers where the hand is, in case something is asked of it next. */
  private note(k: 0 | 1): void { const s = this.side[k], { J, Q } = this.p, a = k ? 10 : 6; q3.copy(Q[2]!).invert(); s.lastP.copy(J[a + 2]!).sub(J[2]!).applyQuaternion(q3); s.lastQ.copy(q3).multiply(Q[a + 2]!); s.been = true; }
  /** For finding out how far a hand goes happily: what it minds about holding this, from the shoulder it has now, and the wrist's angles. */
  strain(k: 0 | 1, m: Arm, h: Held): { much: number; angles: [number, number, number]; x: number[]; far: number } { const s = { ...this.side[k], want: [0, 0.3, 0], held: h, fits: fitted(m.hand, GRASPS[h.grasp], h.r, h.ring ?? 0) }; this.body(k); this.choose(k, m, s, true); this.cost(k, m, s, s.want); return { much: s.least, angles: [this.flex, this.dev, this.turn], x: s.want, far: this.far }; }
}
/** The turn that takes one pair of ways, square to each other or nearly, to another. */
export function turned(a: V, b: V, a2: V, b2: V, out: Q): Q { const base = (x: V, y: V, m: THREE.Matrix4): THREE.Matrix4 => { X1.copy(y).addScaledVector(x, -y.dot(x)).normalize(); X2.crossVectors(x, X1); return m.makeBasis(x, X1, X2); }; base(a, b, M2).transpose(); base(a2, b2, M3); return out.setFromRotationMatrix(M3.multiply(M2)); }
