// How a climb is written down and played: tracks for the hips and the back, and for each hand and foot the places it holds
// and the ways between. A score is put together for one body and one thing (moves.ts), then gone over once before it starts:
// the hips are moved until everything held can be reached and nothing is inside anything, and that is smoothed over time.
import * as THREE from "three";
import { copy, hand, limb, type Fit, type Limb, type Pose, PALM, turned } from "./ride.js";
type V = THREE.Vector3; type Q = THREE.Quaternion; export const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z); const quat = (): Q => new THREE.Quaternion();
export const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
export const newPose = (): Pose => ({ hip: vec(), back: [0, 1, 2, 3, 4].map(quat), clav: [0, 1].map(quat), foot: [0, 1].map(limb), hand: [0, 1].map(limb) });
/** Numbers over time that never go past the ones given, and stand still between two that are the same. A key may say its own slopes. */
export class Track {
  readonly keys: { t: number; v: number[]; d?: (number | undefined)[] }[] = [];
  key(t: number, v: number[], d?: (number | undefined)[]): this { const k = this.keys; while (k.length && k[k.length - 1]!.t >= t - 1e-4) k.pop(); k.push({ t, v, ...(d && { d }) }); return this; }
  get last(): number[] { return this.keys[this.keys.length - 1]!.v; }
  private slope(i: number, n: number): number { const K = this.keys, k = K[i]!, own = k.d?.[n]; if (own !== undefined) return own; if (i === 0 || i === K.length - 1) return 0; const a = K[i - 1]!, b = K[i + 1]!, h0 = k.t - a.t, h1 = b.t - k.t, s0 = (k.v[n]! - a.v[n]!) / h0, s1 = (b.v[n]! - k.v[n]!) / h1; if (s0 * s1 <= 0) return 0; const w0 = 2 * h1 + h0, w1 = h1 + 2 * h0; return (w0 + w1) / (w0 / s0 + w1 / s1); }
  at(t: number, out: number[]): number[] { const K = this.keys, n = K.length; let i = 0; while (i < n - 2 && t > K[i + 1]!.t) i++; const a = K[i]!, b = K[i + 1]; if (!b || t <= a.t) { a.v.forEach((v, k) => (out[k] = v)); return out; } if (t >= b.t) { b.v.forEach((v, k) => (out[k] = v)); return out; } const h = b.t - a.t, u = (t - a.t) / h, u2 = u * u, u3 = u2 * u; for (let k = 0; k < a.v.length; k++) out[k] = (2 * u3 - 3 * u2 + 1) * a.v[k]! + (u3 - 2 * u2 + u) * h * this.slope(i, k) + (3 * u2 - 2 * u3) * b.v[k]! + (u3 - u2) * h * this.slope(i + 1, k); return out; }
}
/**
 * One place of a hand or a foot. `edge`: a place on the thing itself, where the palm or the ball of the foot is put. `hip`: a wrist
 * from its shoulder or an ankle from its hip joint, turned only with the way the body faces. `trunk`: the same, turned with all of it.
 */
export interface Spot { on: "edge" | "hip" | "trunk"; p: V; /** Which way it is turned, in the same terms. */ q: Q; /** The way the elbow or knee goes, by the way the body faces. */ pole: V; /** Stood on already, however far behind them it is. */ late?: boolean }
interface Key extends Spot { t: number; /** Held from here to the next key. */ hold: boolean; /** Bowed out this way on the way here. */ bow: V | null; /** Goes through without stopping, at this speed. */ v: V | null; /** How far up on its toes a foot is as it gets here or leaves. */ tip: number }
export class Way {
  readonly keys: Key[] = [];
  /** Be there at `t`, and stay until `till`. */
  go(t: number, s: Spot, o: { till?: number; bow?: V; v?: V } = {}): this { const k = this.keys; while (k.length && k[k.length - 1]!.t >= t - 1e-4) k.pop(); /* Held right up to this: then it lets go in time to get here. */ const l = k[k.length - 1]; if (l?.hold) k.push({ ...l, t: Math.max(l.t + 0.01, t - 0.2), hold: false, bow: null, v: null, tip: 0 }); const held = o.till !== undefined && o.till > t; k.push({ ...s, t, hold: held, bow: o.bow ?? null, v: o.v ?? null, tip: 0 }); if (held) k.push({ ...s, t: o.till!, hold: false, bow: null, v: null, tip: 0 }); return this; }
  /** Let go early: whatever is held now is held only until then. */ index(t: number): number { const K = this.keys; let i = 0; while (i < K.length - 2 && t >= K[i + 1]!.t) i++; return i; }
  held(t: number): boolean { const K = this.keys, i = this.index(t); return K[i]!.hold && K[i]!.on === "edge" && t >= K[i]!.t && t <= (K[i + 1]?.t ?? 1e9); }
  /** Seconds to the nearest moment it holds something. */ toHold(t: number): number { let d = 9; const K = this.keys; K.forEach((k, i) => { if (k.hold) d = Math.min(d, t < k.t ? k.t - t : t > K[i + 1]!.t ? t - K[i + 1]!.t : 0); }); return d; }
}
/** What comes of a score for whoever plays it: when something is touched, and how hard. */
export interface Cue { t: number; what: "hand" | "foot" | "body" | "land" | "scuff"; side: 0 | 1; /** Metres a second. */ hard: number; done?: boolean }
export class Score {
  long = 1; /** When the last foot leaves the ground, if a jump is part of it. */ leaves: number | null = null; /** x, y, z of the middle between the hips. */ readonly hip = new Track(); /** Leaning of the hips; more of it up at the chest; turned about upright; tipped to a side; the chest turned further; the chest tipped further. */ readonly back = new Track(); /** How far down the face looks, and how far round from the way the hips face. */ readonly face = new Track();
  readonly foot = [new Way(), new Way()] as const; readonly hand = [new Way(), new Way()] as const; readonly cues: Cue[] = []; /** From here on letting go is letting go; before it they are still on the ground, after it they are up. */ free: [number, number] = [0, 0];
  /** Which way they go on at the end, and how fast. */ readonly on = vec(); /** Before this moment they may be told whether to walk on out of it, and how fast. */ end: { t: number; to(go: number): void } | null = null; /** What the hips had to give, and each foot on its way, at every sample. */ private give: V[] = []; private kept: V[][] = [];
  /** Heights against the edge along the way over, for keeping out of it. */ floor: ((z: number) => number) | null = null; /** How far the top goes on. */ deep = 0; /** The way it was turned when it began, to come out of. */ private readonly from: Q[] = []; private melt = 0.24;
  constructor(readonly fit: Fit, readonly name: string) {}
  cue(t: number, what: Cue["what"], side: 0 | 1 = 0, hard = 1): void { this.cues.push({ t, what, side, hard }); }
  private readonly n: number[] = []; private readonly b: number[] = []; private readonly g: number[] = [];
  /** The hips and the back at a moment, before arms and legs. */
  private trunk(t: number, o: Pose, give = true): void {
    const h = this.hip.at(t, this.n), b = this.back.at(t, this.b), g = this.face.at(t, this.g); o.hip.set(h[0]!, h[1]!, h[2]!); if (give) o.hip.addScaledVector(this.between(this.give, t, T1), smooth(t, 0, 0.14)); /* They begin as they are, whatever is asked of them later. */ const [lean, curl, yaw, roll, twist, bend] = b as [number, number, number, number, number, number], [nod, look] = g as [number, number];
    SHARE.forEach((s, i) => o.back[i]!.setFromEuler(E.set(lean + curl * s, yaw + twist * s, roll + bend * s, "YXZ"))); const cp = lean + curl, cy = yaw + twist, cr = roll + bend; o.back[3]!.setFromEuler(E.set(lerp(cp, nod, 0.45), lerp(cy, yaw + look, 0.45), cr * 0.6, "YXZ")); o.back[4]!.setFromEuler(E.set(nod, yaw + look, cr * 0.25, "YXZ"));
    if (this.from.length && t < this.melt) { const w = 1 - smooth(t / this.melt, 0, 1); for (let i = 0; i < 5; i++) o.back[i]!.premultiply(Q1.identity().slerp(this.from[i]!, w)); }
    this.facing = yaw; }
  private facing = 0;
  /** Between the samples there is a curve, not a line, or every one of them would be felt as a knock. */
  private between(l: V[], t: number, out: V): V { out.set(0, 0, 0); if (!l.length) return out; const x = clamp(t * RATE, 0, l.length - 1), i = Math.floor(x), u = x - i, at = (n: number): V => l[clamp(n, 0, l.length - 1)]!; return out.addScaledVector(at(i - 1), (1 - u) ** 3 / 6).addScaledVector(at(i), (3 * u ** 3 - 6 * u * u + 4) / 6).addScaledVector(at(i + 1), (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6).addScaledVector(at(i + 2), u ** 3 / 6); }
  root(o: Pose, leg: boolean, k: number, out: V): V {
    const f = this.fit; if (leg) return turned(o.back[0]!, f, o.hip, k, out); const c = k ? 9 : 5, a = f.at; out.copy(a[0]!).sub(f.hipMid).applyQuaternion(o.back[0]!).add(o.hip); for (const [b, p, q] of [[1, 0, o.back[0]!], [2, 1, o.back[1]!], [c, 2, o.back[2]!], [c + 1, c, o.clav[k]!]] as const) out.add(R1.copy(a[b]!).sub(a[p]!).applyQuaternion(q)); return out; }
  /** Where a key's wrist or ankle is just now. */
  private spot(k: number, leg: boolean, s: Spot, o: Pose, root: V, out: V, q: Q, tip?: number): number {
    if (s.on === "edge") { q.copy(s.q); if (!leg) { const a = this.fit.palm[k]!; out.copy(s.p).addScaledVector(R1.copy(a.along).applyQuaternion(q), -PALM.along).addScaledVector(palmOf(this.fit, k, q, R2), -PALM.deep); return 0; }
      const f = this.fit, ball = f.ball[k]!, all = (f.thigh[k]! + f.shin[k]!) * (s.late ? 0.985 : 0.95), at = (m: number): V => { q.copy(s.q); if (m) q.multiply(Q1.setFromAxisAngle(SIDE, m)); return out.copy(ball).negate().applyQuaternion(q).add(s.p); }; if (tip !== undefined) { at(tip); return tip; }
      /* Too far for a flat foot: up on to its toes. */ if (at(0).distanceTo(root) <= all) return 0; let lo = 0, hi = 1.1; for (let n = 0; n < 9; n++) { const m = (lo + hi) / 2; if (at(m).distanceTo(root) > all) lo = m; else hi = m; } at(hi); return hi; }
    const by = s.on === "hip" ? Q2.setFromAxisAngle(UP, this.facing) : leg ? o.back[0]! : o.back[2]!; out.copy(s.p).applyQuaternion(by).add(root); q.copy(s.q).premultiply(by); return 0; }
  private readonly aq = quat(); private readonly bq = quat(); private readonly ap = vec(); private readonly bp = vec();
  /** Which way round a knee or an elbow points: the angle about the limb from where it would hang of itself. Of itself a knee points forward and an elbow back, wherever the limb goes, so between two places it never has to flip over. */
  private round(s: Spot, k: number, leg: boolean, o: Pose, root: V, end: V): number {
    const by = leg ? o.back[0]! : o.back[2]!, d = S1.copy(end).sub(root).normalize(), own = natural(d, leg, k, by, S2), p = S3.copy(s.pole).normalize(); if (s.on === "trunk") p.applyQuaternion(by); else p.applyAxisAngle(UP, this.facing); p.addScaledVector(d, -p.dot(d)); p.addScaledVector(own, 0.5 * (1 - Math.min(1, p.length()))); return Math.atan2(S4.crossVectors(own, p).dot(d), own.dot(p)); }
  private limb(w: Way, k: number, leg: boolean, t: number, o: Pose, out: Limb): void {
    const K = w.keys, i = w.index(t), a = K[i]!, b = K[i + 1] ?? a, h = Math.max(1e-4, b.t - a.t), u = clamp((t - a.t) / h, 0, 1), root = this.root(o, leg, k, T2), s = u * u * (3 - 2 * u), { ap, bp, aq, bq } = this; const still = b === a || (a.hold && !a.v); /* On its way it goes for how the foot will be once it is there. */ this.spot(k, leg, a, o, root, ap, aq, still ? undefined : a.tip); let turn = this.round(a, k, leg, o, root, ap);
    if (still) { out.p.copy(ap); out.q.copy(aq); } else { this.spot(k, leg, b, o, root, bp, bq, b.tip); const to = this.round(b, k, leg, o, root, bp) - turn; turn += (to - 2 * Math.PI * Math.round(to / (2 * Math.PI))) * s; swing(ap, bp, root, s, S1.copy(leg ? DOWN : AWAY).applyQuaternion(leg ? o.back[0]! : o.back[2]!), out.p); if (a.v) out.p.addScaledVector(a.v, (u * u * u - 2 * u * u + u) * h); if (b.v) out.p.addScaledVector(b.v, (u * u * u - u * u) * h); if (b.bow) out.p.addScaledVector(b.bow, 16 * u * u * (1 - u) * (1 - u)); out.q.copy(aq).slerp(bq, s); out.p.addScaledVector(this.between(this.kept[(leg ? 0 : 2) + k] ?? [], t, T3), smooth(w.toHold(t), 0, 0.10) * smooth(t, 0, 0.14)); }
    const line = S1.copy(out.p).sub(root).normalize(); natural(line, leg, k, leg ? o.back[0]! : o.back[2]!, out.pole).applyAxisAngle(line, turn);
    // No heel goes further in than the back of its own thigh.
    { const f = this.fit, least = (leg ? 0.34 : 0.22) * (leg ? f.thigh[k]! + f.shin[k]! : f.upper[k]! + f.fore[k]!), d = out.p.distanceTo(root); if (d < least * 1.12) out.p.sub(root).multiplyScalar((least + (least * 0.12) * Math.exp((d - least * 1.12) / (least * 0.12))) / Math.max(1e-3, d)).add(root); }
    // An arm or a leg about to be straight would snap: what is only on its way gives a little instead.
    const f = this.fit, all = leg ? f.thigh[k]! + f.shin[k]! : f.upper[k]! + f.fore[k]!, d = out.p.distanceTo(root), soft = 0.955 * all; if (d > soft) out.p.sub(root).multiplyScalar((soft + 0.04 * all * (1 - Math.exp(-(d - soft) / (0.04 * all)))) / d).add(root); }
  /** Everything at a moment, against the edge. */
  pose(t: number, o: Pose, give = true): Pose {
    this.trunk(t, o, give); for (const k of [0, 1]) { const s = k ? -1 : 1; o.clav[k]!.copy(o.back[2]!); // A shoulder goes up after its arm.
      const w = this.hand[k]!, i = w.index(t), a = w.keys[i]!, b = w.keys[i + 1] ?? a, root = this.root(o, false, k, T2), up = (x: Spot): number => { if (x.on !== "edge") return smooth(x.p.y, 0, 0.35); const d = T3.copy(x.p).sub(root); return smooth(d.y / Math.max(0.2, d.length()), 0.15, 1); }, u = clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1), lift = lerp(up(a), up(b), u * u * (3 - 2 * u)); o.clav[k]!.multiply(Q1.setFromEuler(E.set(0, 0, s * 0.42 * lift, "YXZ"))); }
    for (const k of [0, 1]) { this.limb(this.foot[k]!, k, true, t, o, o.foot[k]!); this.limb(this.hand[k]!, k, false, t, o, o.hand[k]!); } return o; }
  /** Out of what stands there: up over it or back along the way, whichever is less. */
  private outOf(y: number, z: number, r: number, out: V, over = false): number {
    const F = this.floor!, H = (z: number): number => { let h = -99; for (const d of [-0.95, -0.6, 0, 0.6, 0.95]) h = Math.max(h, F(z + d * r) + r * Math.sqrt(1 - d * d)); return h; }, up = H(z) - y; out.set(0, 0, 0); if (up <= 0) return 0; let best = up, way = 0; /* What is on its way over goes over. */ if (!over || up > 0.45) for (let d = 0.02; d < best; d += 0.02) { if (H(z - d) <= y) { best = d; way = -1; break; } if (H(z + d) <= y) { best = d; way = 1; break; } } if (way) out.z = way * best; else out.y = up; return best; }
  /** Go over the whole of it once: see above. `start` is how they stand now, which is what the back comes out of. */
  ready(start: Pose | null, melt = 0.24): this {
    const n = Math.max(2, Math.ceil(this.long * RATE) + 1), o = newPose(), f = this.fit, need = Array.from({ length: n }, () => vec()), feet = [0, 1, 2, 3].map(() => need.map(() => vec())); this.give = need.map(() => vec()); this.kept = feet.map(() => need.map(() => vec())); this.melt = melt;
    for (const w of [...this.foot, ...this.hand]) w.keys.forEach((k, i, K) => { /* Nothing let go of is anywhere else at once. */ const a = K[i - 1], b = K[i + 1]; if (a && !k.hold && !a.hold && K[i - 2]?.hold && k.t - a.t < LEAVE) { const c = K[i + 2]; if (b && !b.hold) b.t = Math.max(b.t, Math.min(a.t + 2 * LEAVE, c ? c.t - 0.08 : 9)); k.t = Math.max(k.t, Math.min(a.t + LEAVE, b ? b.t - 0.08 : 9)); } });
    if (start) { this.trunk(0, o, false); start.back.forEach((q, i) => (this.from[i] = q.clone().multiply(Q1.copy(o.back[i]!).invert()))); }
    const J = [vec(), vec(), vec()] as const, soft = (l: V[]): void => { const was = l.map((v) => v.clone()); for (let i = 0; i < n; i++) l[i]!.multiplyScalar(0.5).addScaledVector(was[Math.max(0, i - 1)]!, 0.25).addScaledVector(was[Math.min(n - 1, i + 1)]!, 0.25); };
    /* The body over the top of it goes up, or it would be pushed off now one way and now the other. */ const on = (z: number): boolean => z > 0 && z < this.deep; const ROUNDS = 17; for (let round = 0; round < ROUNDS; round++) {
      for (const k of [0, 1]) for (const q of this.foot[k]!.keys) if (q.on === "edge") { this.trunk(Math.min(q.t, this.long), o); q.tip = this.spot(k, true, q, o, this.root(o, true, k, J[0]), J[1], Q3); }
      for (let i = 0; i < n; i++) {
        const t = Math.min(this.long, i / RATE), want = need[i]!.set(0, 0, 0); this.pose(t, o); for (const leg of [true, false]) for (const k of [0, 1]) { const w = (leg ? this.foot : this.hand)[k]!, held = w.held(t), l = (leg ? o.foot : o.hand)[k]!, root = this.root(o, leg, k, J[0]), up = leg ? f.thigh[k]! : f.upper[k]!, low = leg ? f.shin[k]! : f.fore[k]!, all = (up + low) * (leg ? 0.965 : 0.955);
          if (held) { const g = w.keys[w.index(t)]!; this.spot(k, leg, g, o, root, J[1], Q3); const d = J[1].distanceTo(root); if (d > all) want.addScaledVector(J[2].copy(J[1]).sub(root).normalize(), d - all); const least = leg ? 0.40 * all : 0.27 * all; if (d < least) want.addScaledVector(J[2].copy(J[1]).sub(root).normalize(), d - least); }
          if (!this.floor) continue; const nx = w.keys[w.index(t) + 1], /* What is on its way over goes over; a leg that hangs in front of it, or a hand coming up to the edge, stays in front. */ beyond = nx !== undefined && (nx.on === "edge" ? nx.p.z : root.z + nx.p.z) > 0.03, mid = middle(root, l.p, l.pole, up, low, J[1]), a = feet[(leg ? 0 : 2) + k]![i]!.set(0, 0, 0), look = (p: V, r: number): void => { const deep = this.outOf(p.y, p.z, r, J[2], !held && beyond); if (deep > a.length()) a.copy(J[2]); };
          if (leg) { look(mid, 0.075); look(T3.copy(root).lerp(mid, 0.62), 0.08); if (!held) a.multiplyScalar(0.8); look(T3.copy(mid).lerp(l.p, 0.55), 0.055); } if (held) { if (leg) want.addScaledVector(a, 0.6); a.set(0, 0, 0); continue; }
          if (leg) { look(l.p, 0.06); for (const far of [1, 1.5]) look(T3.copy(f.ball[k]!).multiplyScalar(far).applyQuaternion(l.q).add(l.p), far === 1 ? 0.055 : 0.04); } else { look(l.p, 0.04); look(T3.copy(f.palm[k]!.along).multiplyScalar(0.15).applyQuaternion(l.q).add(l.p), 0.03); look(T3.copy(mid).lerp(l.p, 0.5), 0.045); } }
        if (this.floor) { let most = this.outOf(o.hip.y, o.hip.z, 0.125, J[2], on(o.hip.z)); if (most) want.add(J[2]); const chest = J[0].copy(f.at[2]!).sub(f.hipMid).applyQuaternion(o.back[1]!).add(o.hip); most = this.outOf(chest.y, chest.z, 0.12, J[2], on(chest.z)); if (most) want.addScaledVector(J[2], 0.8); const head = this.root(o, false, 0, J[0]).add(this.root(o, false, 1, J[1])).multiplyScalar(0.5).add(J[1].set(0, 0.17, 0.02).applyQuaternion(o.back[4]!)); if (this.outOf(head.y, head.z, 0.11, J[2], on(head.z))) want.add(J[2]); }
      }
      for (let i = 0; i < n; i++) { this.give[i]!.addScaledVector(need[i]!, 0.85).clampLength(0, 0.45); for (let k = 0; k < 4; k++) this.kept[k]![i]!.multiplyScalar(0.92).addScaledVector(feet[k]![i]!, 0.6).clampLength(0, 0.4); } if (round < ROUNDS - 3 || round & 1) soft(this.give); for (const k of this.kept) { soft(k); soft(k); }
    } return this; }
  /** The most the hips were moved from where they were written, for the checks. */ get given(): number { return Math.max(...this.give.map((g) => g.length())); }
}
/** Where a knee or an elbow points when nothing says otherwise, for a limb going this way from a body turned so. There is one way each has none, and it is one they never go: a leg straight up, an arm up behind the other shoulder. */
export function natural(d: V, leg: boolean, k: number, by: Q, out: V): V { return out.copy(leg ? FORE : BEND[k]!).applyQuaternion(N1.setFromUnitVectors(leg ? DOWN : OUT[k]!, N2.copy(d).applyQuaternion(N3.copy(by).invert()))).applyQuaternion(by); }
/** From one place to another as a limb goes, about its own joint, rather than in a line that may run through it. A wide swing goes by way of where the limb hangs. */
function swing(a: V, b: V, root: V, s: number, by: V, out: V): V { const x = W1.copy(a).sub(root), y = W2.copy(b).sub(root), lx = Math.max(1e-4, x.length()), ly = Math.max(1e-4, y.length()), cos = clamp(x.dot(y) / (lx * ly), -1, 1); return out.copy(x).multiplyScalar((1 - s) / lx).addScaledVector(y, s / ly).addScaledVector(by, 4 * s * (1 - s) * 0.9 * smooth(1 - cos, 0.5, 2)).normalize().multiplyScalar(lerp(lx, ly, s)).add(root); }
const W1 = vec(), W2 = vec();
const SIDE = vec(1), DOWN = vec(0, -1), AWAY = vec(0, -0.7, 0.4), FORE = vec(0, 0, 1), OUT = [1, -1].map((s) => vec(s * 0.6, -0.3, 0.75).normalize()), BEND = OUT.map((o) => { const p = vec(o.x * 0.5, -1, -0.1); return p.addScaledVector(o, -p.dot(o)).normalize(); }), N1 = quat(), N2 = vec(), N3 = quat(), [S1, S2, S3, S4] = [vec(), vec(), vec(), vec()] as [V, V, V, V];
/** The middle joint of a limb: as ride.ts bends it. */
export function middle(a: V, c: V, pole: V, up: number, low: number, out: V): V { const d = M1.copy(c).sub(a), far = clamp(d.length(), Math.abs(up - low) + 0.05, (up + low) * 0.9995); d.normalize(); const p = M2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(), cos = clamp((up * up + far * far - low * low) / (2 * up * far), -1, 1); return out.copy(a).addScaledVector(d, up * cos).addScaledVector(p, up * Math.sqrt(1 - cos * cos)); }
/** Which way a palm faces, turned so. */
export function palmOf(f: Fit, k: number, q: Q, out: V): V { const r = f.palm[k]!; return out.crossVectors(r.along, r.thumb).multiplyScalar(k ? -1 : 1).applyQuaternion(q); }
export function handTurn(f: Fit, k: number, along: V, palm: V): Q { const p = palm.clone().normalize(), a = along.clone().addScaledVector(p, -along.dot(p)).normalize(), q = quat(); hand(f, k, a, p, q); return q; }
export { copy };
const RATE = 40, LEAVE = 0.12, SHARE = [0, 0.45, 1] as const, UP = vec(0, 1), E = new THREE.Euler(), [Q1, Q2, Q3] = [quat(), quat(), quat()] as [Q, Q, Q], [T1, T2, T3, R1, R2, M1, M2] = Array.from({ length: 7 }, () => vec()) as [V, V, V, V, V, V, V];
