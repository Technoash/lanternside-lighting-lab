// How somebody stands. Nobody stands square for long: the weight is on one leg, that hip a little out and up and the other knee
// easy, the shoulders tipped the other way over it, and every so often it all goes across to the other leg. Feet belong to the
// ground: they stay where they are put, and when they are wanted elsewhere they are picked up and stepped there, one at a time.
import * as THREE from "three";
import type { Joint, Pose } from "./motion.js";
type V3 = [number, number, number];
/** What the arms are doing meanwhile. */ export type Hold = "hang" | "fold" | "clasp" | "hips" | "hip" | "behind" | "phone" | /** A hand up for a moment: hers puts her hair back behind an ear, his rubs the back of his neck. */ "hair";
const TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, wrap = (a: number): number => a - TAU * Math.round(a / TAU), ease = (u: number): number => u * u * u * (u * (6 * u - 15) + 10), DEG = Math.PI / 180;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
interface Foot { x: number; z: number; yaw: number; fx: number; fz: number; fy: number; tx: number; tz: number; ty: number; /** Through a step, 0 to 1; 1 is standing. */ u: number }
export class Stance {
  /** Which leg has the weight, 1 left and -1 right, and how far over it is now. */ side: 1 | -1; over = 0; private overV = 0; private wait = 3; private t: number; private rnd: number;
  private readonly foot: [Foot, Foot] = [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fy: 0, tx: 0, tz: 0, ty: 0, u: 1 })) as [Foot, Foot]; private quick = 1;
  /** Hands full, or talking with them: stand squarer. */ square = 0; private squared = 0; /** Stay as they are: nobody shifts about on one spot at a counter or in a picture. */ hush = false;
  /** Arms: what they do and how much of it is there yet. */ hold: Hold = "hang"; held = 0; private next: Hold = "hang"; /** Choose for themselves after standing a while. */ free = true; /** That pose is kept walking too. */ keep = false; /** Something hangs in this hand, left and right: that arm swings little. */ readonly load = [0, 0]; /** Years in the back: 0 upright, 1 old. */ age = 0; /** How far through it that hand is, 0 to 1. */ brush = 0; private since = 0; private until = 9;
  /** Where the head has wandered: sideways and down. */ readonly glance = new THREE.Vector2(); private readonly toward = new THREE.Vector2(); private look = 2;
  private readonly l1: number; private readonly l2: number; private readonly rest: { thigh: THREE.Quaternion; shin: THREE.Quaternion }[]; private readonly m: boolean;
  private readonly W = Array.from({ length: 19 }, () => new THREE.Quaternion());
  constructor(private readonly J: Joint[], private readonly toes: [V3, V3], sex: "f" | "m", who: number) {
    this.m = sex === "m"; this.rnd = 11 + who * 7919; this.t = who * 13.7; this.side = this.random() < 0.5 ? 1 : -1; const at = (b: number): THREE.Vector3 => new THREE.Vector3(...J[b]!.at); this.l1 = at(13).distanceTo(at(14)); this.l2 = at(14).distanceTo(at(15));
    this.rest = [13, 16].map((b) => ({ thigh: this.frame(at(b + 1).sub(at(b)), X, new THREE.Quaternion()).invert(), shin: this.frame(at(b + 2).sub(at(b + 1)), X, new THREE.Quaternion()).invert() }));
  }
  private random(): number { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }
  private readonly a = new THREE.Vector3(); private readonly b = new THREE.Vector3(); private readonly c = new THREE.Vector3(); private readonly mat = new THREE.Matrix4();
  /** A limb hanging along d, hinged about h. */
  private frame(d: THREE.Vector3, h: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion { const y = this.a.copy(d).normalize().negate(), x = this.b.copy(h).addScaledVector(y, -h.dot(y)).normalize(), z = this.c.crossVectors(x, y); return out.setFromRotationMatrix(this.mat.makeBasis(x, y, z)); }
  /** Where a foot would stand, from where the body is: x to the left, z ahead, and which way it points. The easy one is a little out and ahead. */
  private wish(k: 0 | 1, out: { x: number; z: number; yaw: number }): void { const s = k ? -1 : 1, bears = this.side === s, q = this.squared, wide = this.m ? 0.112 : 0.078; out.x = s * (bears ? wide : wide + (this.m ? 0.03 : 0.028) * (1 - q)); out.z = this.ball + (bears ? -0.012 : 0.045 * (1 - q)); out.yaw = s * (bears ? 7 : this.m ? 17 : 15) * DEG; }
  private get ball(): number { return this.toes[0][2] - this.J[15]!.at[2] - 0.045; } private readonly w = { x: 0, z: 0, yaw: 0 };
  /** Begin from where the feet are now: balls of both, x to the left and z ahead. */
  begin(feet: ArrayLike<number>, at: THREE.Vector3, yaw: number): void {
    const c = Math.cos(yaw), s = Math.sin(yaw); for (const k of [0, 1] as const) { const f = this.foot[k], x = feet[k * 3]!, z = feet[k * 3 + 2]!; f.x = at.x + x * c + z * s; f.z = at.z - x * s + z * c; f.yaw = yaw + (k ? -1 : 1) * 7 * DEG; f.u = 1; }
    // The weight is on whichever is nearer under the body; the other comes up beside it.
    this.side = Math.hypot(feet[0]!, feet[2]! - this.ball) <= Math.hypot(feet[3]!, feet[5]! - this.ball) ? 1 : -1; this.over = this.side * 0.5; this.overV = 0; this.wait = 6 + 9 * this.random(); this.since = 0; this.until = 7 + 9 * this.random(); this.hold = this.next = "hang"; this.held = 0; this.quick = 1.5; this.glance.set(0, 0); this.toward.set(0, 0); this.look = 2 + 3 * this.random(); }
  /** Both feet where they would be, at once: put down somewhere, not walked there. */
  settle(at: THREE.Vector3, yaw: number): void { this.begin([0.1, 0, this.ball, -0.1, 0, this.ball], at, yaw); this.over = this.side; const c = Math.cos(yaw), s = Math.sin(yaw); for (const k of [0, 1] as const) { this.wish(k, this.w); const f = this.foot[k]; f.x = at.x + this.w.x * c + this.w.z * s; f.z = at.z - this.w.x * s + this.w.z * c; f.yaw = yaw + this.w.yaw; } }
  /** A pose for the arms, until told otherwise; null lets them choose again. */
  ask(h: Hold | null): void { this.free = h === null; if (h !== null) this.next = h; }
  private choose(): Hold { const r = this.random(); if (!this.load[1] && this.hold !== "hair" && this.random() < (this.m ? 0.08 : 0.15)) return "hair"; return this.m ? (r < 0.45 ? "hang" : r < 0.65 ? "fold" : r < 0.8 ? "clasp" : r < 0.9 ? "hip" : "hips") : r < 0.45 ? "hang" : r < 0.65 ? "clasp" : r < 0.82 ? "fold" : "hip"; }
  step(dt: number, at: THREE.Vector3, yaw: number, out: Pose): void {
    this.t += dt; this.since += dt; const { W, foot, t } = this, c = Math.cos(yaw), s = Math.sin(yaw), k2 = (r: number): number => 1 - Math.exp(-r * dt); this.squared += (this.square - this.squared) * k2(3);
    // Feet: is one of them standing where nobody would leave it?
    const up = foot[0].u < 1 ? 0 : foot[1].u < 1 ? 1 : -1; let go = 0; if (up < 0) { let worst = 0; for (const k of [0, 1] as const) { const f = foot[k], sg = k ? -1 : 1; this.wish(k, this.w); const w = this.w, x = at.x + w.x * c + w.z * s, z = at.z - w.x * s + w.z * c, bears = this.side === sg, far = Math.hypot(x - f.x, z - f.z) / (bears ? 0.1 : 0.05), round = Math.abs(wrap(yaw + w.yaw - f.yaw)) / (bears ? 0.62 : 0.34), bad = Math.max(far, round); if (bad > 1 && bad > worst) { worst = bad; go = sg; f.tx = x; f.tz = z; f.ty = yaw + w.yaw; } }
      if (go) { if (this.side === go) { this.side = -go as 1 | -1; this.wait = 7 + 14 * this.random(); } /* Off that leg first, and only then can it move. */ else if (this.over * go < -0.25) { const f = foot[go > 0 ? 0 : 1]; f.fx = f.x; f.fz = f.z; f.fy = f.yaw; f.u = 0; } } else { this.quick = Math.max(1, this.quick - dt); if (!this.hush && (this.wait -= dt) < 0) { this.wait = 7 + 14 * this.random(); this.side = -this.side as 1 | -1; } } }
    for (const f of foot) if (f.u < 1) { f.u = Math.min(1, f.u + (dt * this.quick) / 0.42); const e = ease(f.u); f.x = f.fx + (f.tx - f.fx) * e; f.z = f.fz + (f.tz - f.fz) * e; f.yaw = f.fy + wrap(f.ty - f.fy) * e; }
    // The weight goes over as a spring does, slower when nothing presses.
    { const y = go || up >= 0 ? 6.5 * this.quick : 3.4, to = this.side * (1 - 0.55 * this.squared), j = this.over - to, v = this.overV + j * y, e = Math.exp(-y * dt); this.over = to + (j + v * dt) * e; this.overV = (this.overV - v * y * dt) * e; }
    // Breath, and the small sway of anybody upright: slow waves that never come round together.
    const o = this.over, m = this.m, q = 1 - this.squared, wave = (a: number, b: number, d: number): number => (Math.sin(t * a) + 0.6 * Math.sin(t * b + 1.3) + 0.4 * Math.sin(t * d + 4.1)) / 2, br = Math.sin(t * 1.55 + 0.35 * Math.sin(t * 0.31)), sx = wave(0.83, 1.41, 2.3) * 0.0055, sz = wave(0.61, 1.13, 1.97) * 0.007;
    const [L, R] = foot, spot = (f: Foot): [number, number] => { const x = f.x - at.x, z = f.z - at.z; return [x * c - z * s, x * s + z * c]; }, [lx, lz] = spot(L), [rx, rz] = spot(R), u = 0.5 + 0.5 * o * (m ? 0.52 : 0.62), ly = wrap(L.yaw - yaw), ry = wrap(R.yaw - yaw);
    const hipJ = this.J[13]!.at, root = this.J[0]!.at, px = lx * u + rx * (1 - u) + sx, pz = lz * u + rz * (1 - u) - this.ball + sz - (hipJ[2] - root[2]) - 0.012, turn = clamp((ly + ry) / 2, -0.7, 0.7) * 0.55 - o * (m ? 1.5 : 3) * DEG * q, tip = o * (m ? 2.6 : 4.6) * DEG * (0.35 + 0.65 * q);
    const set = (b: number, y: number, r: number, p: number): void => { W[b]!.setFromEuler(E.set(p, y, r, "YXZ")); }; set(0, turn, tip, 2 * DEG); set(1, turn * 0.6, tip * 0.25, (m ? 1.2 : 0.4) * DEG); set(2, turn * 0.25, -tip * (m ? 0.4 : 0.52), (m ? 2 : 1) * DEG - br * 0.55 * DEG + sz * 0.6); set(3, turn * 0.1, -tip * 0.1, (m ? 9 : 7) * DEG); set(4, 0, tip * 0.12, 3 * DEG);
    for (const [cl, ar, sg] of [[5, 6, 1], [9, 10, -1]] as const) { W[cl]!.setFromAxisAngle(Z, sg * (0.5 + br * 0.9) * DEG).multiply(W[2]!); for (let i = ar; i < ar + 3; i++) W[i]!.copy(W[2]!); }
    // How high the hips ride: a knee nearly straight under the weight, and the other as it comes.
    let y = Infinity; const ankle: THREE.Vector3[] = [], hips: THREE.Vector3[] = [], S = this.J; for (const k of [0, 1] as const) {
      const f = foot[k], b = k ? 16 : 13, fy = k ? ry : ly, [ax, az] = k ? [rx, rz] : [lx, lz], a = S[b + 2]!.at, T = this.toes[k]!, lift = Math.sin(Math.PI * f.u) * (f.u < 1 ? 0.035 : 0), dip = f.u < 1 ? Math.sin(TAU * Math.min(1, f.u * 1.05)) * 9 * DEG : 0; W[b + 2]!.setFromEuler(E.set(dip, fy, 0, "YXZ")); this.feetAt[k]!.set(a[0] - T[0], a[1] - T[1], a[2] - T[2]).applyQuaternion(W[b + 2]!).add(V.set(ax, 0.004 + lift, az)); ankle.push(this.feetAt[k]!);
      const h = this.hipAt[k]!.set(S[b]!.at[0] - root[0], S[b]!.at[1] - root[1], S[b]!.at[2] - root[2]).applyQuaternion(W[0]!); hips.push(h); const bend = (k ? -o : o) > 0 ? 5 + 3 * (1 - Math.abs(o)) : 8, l = Math.sqrt(this.l1 ** 2 + this.l2 ** 2 + 2 * this.l1 * this.l2 * Math.cos(bend * DEG)), flat = (ax2: number, az2: number): number => (ax2 - px - h.x) ** 2 + (az2 - pz - h.z) ** 2, top = ankle[k]!.y + Math.sqrt(Math.max(0.05, l * l - flat(ankle[k]!.x, ankle[k]!.z))) - h.y; y = y === Infinity ? top : -Math.log(Math.exp(-y * 220) + Math.exp(-top * 220)) / 220; }
    for (const k of [0, 1] as const) {
      const b = k ? 16 : 13, fy = (k ? ry : ly) * 0.75 + turn * 0.25, d = V.copy(ankle[k]!).sub(hips[k]!).sub(D.set(px, y, pz)), l = Math.min(d.length(), (this.l1 + this.l2) * 0.9994); d.normalize(); const fwd = D.set(Math.sin(fy), 0, Math.cos(fy)); fwd.addScaledVector(d, -fwd.dot(d)).normalize(); const x = (this.l1 ** 2 + l * l - this.l2 ** 2) / (2 * l), h = Math.sqrt(Math.max(0, this.l1 ** 2 - x * x)), hinge = H.crossVectors(fwd, d), knee = K.copy(d).multiplyScalar(x).addScaledVector(fwd, h), shin = N.copy(d).multiplyScalar(l).sub(knee);
      this.frame(knee, hinge, W[b]!).multiply(this.rest[k]!.thigh); this.frame(shin, hinge, W[b + 1]!).multiply(this.rest[k]!.shin); }
    for (let b = 0; b < 19; b++) { const p = S[b]!.parent; (p < 0 ? I.copy(W[b]!) : I.copy(W[p]!).invert().multiply(W[b]!)).normalize().toArray(out.local as unknown as number[], b * 4); }
    out.hip = y - root[1]; out.px = px; out.pz = pz; out.vx = out.vz = out.spin = 0; out.own = 1; out.feet = (L.u < 1 ? 0 : 1) | (R.u < 1 ? 0 : 2);
    // Arms and eyes find something else to do now and then.
    if (this.free && this.since > this.until) { this.until = this.since + 9 + 16 * this.random(); this.next = this.square > 0.3 ? "hang" : this.choose(); } if (this.free && this.square > 0.3) this.next = "hang"; if (this.next !== this.hold) { this.held = Math.max(0, this.held - dt / 0.8); if (this.held === 0 || this.hold === "hang") { this.hold = this.next; this.held = 0; if (this.hold === "hair") { this.brush = 0; if (this.free) this.until = this.since + 2.6 + 0.8 * this.random(); this.look = 2; this.toward.set(0, 0.07); } } } else this.held = Math.min(1, this.held + dt / (this.hold === "hair" ? 0.8 : 1.0));
    /* It is there, moves once, and comes down again. */ if (this.hold === "hair") { if (this.held > 0.8) this.brush = Math.min(1, this.brush + dt / 1.5); if (this.free && this.next === "hair" && this.since > this.until - 0.02) this.next = "hang"; }
    if ((this.look -= dt) < 0) { this.look = 2.5 + 6 * this.random(); if (this.random() < 0.35) this.toward.set(0, 0.02); else this.toward.set((this.random() - 0.5) * 0.75, (this.random() - 0.4) * 0.18); } this.glance.lerp(this.toward, k2(3.2));
  }
  /** Talking with the hands: how much each is up, and the small moves it makes. One at a time, low, a beat or three on what is said, and down again for a good while: most talk has no hands in it. */
  readonly say = [0, 0]; readonly beats = [0, 0]; private sayU = -1; private sayFor = 1; private sayHand: 0 | 1 = 1; private sayRest = 1.5; private sayAt = [0, 0, 0];
  speak(dt: number, on: number): void {
    if (this.sayU < 0) { if (on > 0.4 && (this.sayRest -= dt) < 0) { this.sayU = 0; this.sayFor = 1.5 + 1.6 * this.random(); this.sayHand = this.random() < 0.72 ? 1 : 0; this.sayAt = [this.random() - 0.5, this.random() - 0.5, 1 + Math.floor(this.random() * 3)]; } } else { this.sayU += dt; if (on < 0.2) this.sayU = Math.max(this.sayU, this.sayFor - 0.65); if (this.sayU > this.sayFor) { this.sayU = -1; this.sayRest = 3 + 7 * this.random(); } }
    const u = this.sayU, up = u < 0 ? 0 : ease(clamp(u / 0.55, 0, 1)) * (1 - ease(clamp((u - this.sayFor + 0.65) / 0.65, 0, 1))), beat = u < 0 ? 0 : Math.sin((Math.PI * this.sayAt[2]! * u) / this.sayFor) ** 2; for (const k of [0, 1] as const) { this.say[k] = k === this.sayHand ? up : 0; this.beats[k] = k === this.sayHand ? beat : 0; }
  }
  /** Where that hand goes: before the waist and a little to its own side, the elbow left hanging. */
  saying(k: 0 | 1, long: number): Lay { const [a, b] = this.sayAt as [number, number], s = this.beats[k]!; return { at: [0.155 + a * 0.05 + s * 0.03, -long * (0.70 + b * 0.07) - s * 0.025, 0.235 + b * 0.03 + s * 0.02], elbow: [0.32, -1, -0.45], along: [-0.22, 0.02 - s * 0.12, 1], thumb: [0.42, 0.9, 0] }; }
  private readonly feetAt = [new THREE.Vector3(), new THREE.Vector3()]; private readonly hipAt = [new THREE.Vector3(), new THREE.Vector3()];
}
const E = new THREE.Euler(), V = new THREE.Vector3(), D = new THREE.Vector3(), H = new THREE.Vector3(), K = new THREE.Vector3(), N = new THREE.Vector3(), I = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1); void UP;
/** Where a wrist goes in one of those poses, and where its elbow points, in the trunk's own frame: x out to its own side, y up from the shoulder, z ahead. `front` gives how far ahead the trunk comes at a height and a place across, `wide` how far out.
 * The fingers' way and the thumb's come after, in the same frame. */
export interface Lay { at: V3; elbow: V3; along: V3; thumb: V3 }
export function lay(h: Hold, k: 0 | 1, long: number, waist: number, front: (y: number, x: number) => number, wide: (y: number) => number, back: (y: number, x: number) => number, m: boolean, brush = 0): Lay | null {
  if (h === "hair") { const b = ease(brush), w = Math.sin(Math.PI * 2 * brush); return !k ? null : m ? { at: [0.158 - 0.012 * w, 0.150 + 0.022 * w, 0.062], elbow: [0.7, -0.5, 0.8], along: [-0.62, 0.02, -0.78], thumb: [0.1, -1, -0.05] } : { at: [0.150, 0.135 - 0.03 * b, 0.105 - 0.035 * b], elbow: [0.5, -1, 0.7], along: [-0.42, 0.72 - 0.1 * b, -0.55], thumb: [0.05, -0.6, -0.8] }; }
  const over = k === 0; /* the left lies over the right */ /* High on the ribs, hers under the bust: each forearm reaches a little past the middle and no further, the lower hand on into the crook of the other arm, the upper one laid on the other upper arm (person.ts puts it there). */ if (h === "fold") { const y = -long * (m ? 0.28 : 0.335), x = over ? -0.03 : -0.045; return { at: [x, y, front(y, x) + (over ? 0.115 : 0.034)], elbow: [0.55, -1, 0.9], along: [-0.8, 0.5, -0.36], thumb: [0.4, 0.7, -0.5] }; }
  if (h === "phone") return k ? { at: [0.075, -long * 0.47, front(-long * 0.47, 0.075) + 0.215], elbow: [0.38, -1, -0.3], along: [-0.38, 0.52, 0.76], thumb: [0.86, 0.42, 0.14] } : null; /* held up before the chest, its face to theirs */
  if (h === "clasp") { const y = -long * (m ? 0.95 : 0.92), x = over ? 0.03 : 0.045; return { at: [x, y, front(Math.max(y, waist - 0.14), x) + (over ? 0.082 : 0.045)], elbow: [1, -0.25, -0.35], along: [-0.55, -0.83, over ? -0.12 : 0.02], thumb: [-0.8, 0.5, 0.3] }; }
  if (h === "behind") { const y = -long * 0.86, x = over ? 0.02 : 0.04; return { at: [x, y, back(y, x) - (over ? 0.1 : 0.055)], elbow: [1, -0.2, -0.5], along: [-0.75, -0.6, -0.05], thumb: [0, 0.8, 0.4] }; }
  if (h === "hips" || (h === "hip" && k === (m ? 1 : 0))) { const y = waist + (m ? 0.02 : 0.045), w = wide(y); return { at: [w + 0.028, y, -0.035], elbow: [1, 0.15, -0.55], along: [-0.18, -0.5, 0.85], thumb: [-0.35, -0.2, -0.9] }; } return null;
}
