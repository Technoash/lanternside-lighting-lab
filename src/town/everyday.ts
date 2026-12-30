// What hands do all day: a cup, a phone at the ear, a bag of shopping, the handle of a door. Each says where the thing is, against
// the body as it stands this frame, and reach.ts finds the hand and the arm for it. Whoever draws the thing (habits.ts, things.ts) asks `thing` where it is.
import * as THREE from "three";
import type { Person } from "./person.js";
import type { Held } from "./reach.js";
export type Daily = "cup" | "phone" | "bag" | "door";
type V = THREE.Vector3;
const v = (): V => new THREE.Vector3(), smooth = THREE.MathUtils.smoothstep, [A, B, F, R, H] = [0, 1, 2, 3, 4].map(v) as [V, V, V, V, V], [C, D, E, q0] = [0, 1, 2, 3].map(v) as [V, V, V, V], UP = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
/** A door as a hand needs it: a place on its hinge at the height of the handle, from there to the middle of the lever when shut, and the way out of it toward whoever opens it. */
export interface Leaf { hinge: V; lever: V; out: V }
/** A paper cup, metres: half its height, how far its middle is over where it is held, its rim and its foot. */ export const CUP = { half: 0.055, over: 0.012, rim: 0.043, foot: 0.030 } as const; export const PHONE = { long: 0.148, wide: 0.072, thick: 0.009 } as const; /** From where the handles are held to the top of the bag. */ export const BAG = { drop: 0.13, tall: 0.33, wide: 0.30, deep: 0.11 } as const;
export class Everyday {
  /** What each hand has, left and right. */ readonly has: [Daily | null, Daily | null] = [null, null]; /** How far through it: a cup from the chest to the mouth, a phone from the chest to the ear. */ readonly up: [number, number] = [0, 0]; /** How far a phone is out of the pocket: 0 at the thigh, the palm over it, 1 before the chest, to be read. */ readonly out: [number, number] = [1, 1];
  /** The door, how far its lever is down, and how far it is open (radians, away from whoever opens it; less than nothing toward them). */ door: Leaf | null = null; press = 0; open = 0;
  private readonly held: [Held, Held]; private readonly sway: [number, number] = [0, 0];
  constructor(private readonly p: Person) { this.held = [0, 1].map((k) => ({ name: "", grasp: "bar", at: v(), axis: v(), face: v(), r: 0.01, spin: [0, 0], follow: () => this.follow(k as 0 | 1) })) as unknown as [Held, Held]; }
  /** Something into a hand, or out of it. */
  take(k: 0 | 1, what: Daily | null): void {
    this.has[k] = what; this.up[k] = 0; this.out[k] = 1; if (what !== "door") this.p.walker.stance.load[k] = what === "bag" ? 1 : 0; const h = this.held[k]; h.name = what ?? ""; if (!what) return;
    h.grasp = what === "phone" ? "slab" : "bar"; h.r = { cup: 0.038, phone: 0.036, bag: 0.007, door: 0.0095 }[what]; h.spin = { cup: [-1.0, 0.9], phone: [0, 0], bag: [-0.5, 0.5], door: [-0.9, 0.9] }[what] as [number, number]; h.gives = { cup: 0.25, phone: 0.35, bag: 0.6, door: 0.3 }[what]; h.low = what === "phone" ? 3 : what === "cup" ? 1 : 0; h.slow = what === "door" ? 0.45 : 0.5;
  }
  /** Every frame, before the person's own step. */
  step(): void { for (const k of [0, 1] as const) if (this.has[k]) this.p.hands.ask(k, this.held[k]); }
  /** A place on the head, from the middle between the eyes, in the head's own axes: left, up, ahead. */
  private face(x: number, y: number, z: number, out: V): V { const h = this.p.body.head, [a, b] = h.eyes as unknown as [number[], number[]], n = h.skeleton[4]!.at; return out.set((a[0]! + b[0]!) / 2 - n[0]! + x, (a[1]! + b[1]!) / 2 - n[1]! + y, (a[2]! + b[2]!) / 2 - n[2]! + z).applyQuaternion(this.p.Q[4]!).add(this.p.J[4]!); }
  private follow(k: 0 | 1): void {
    const { J, Q } = this.p, h = this.held[k], s = k ? -1 : 1, a = k ? 10 : 6, S = J[a]!, u = smooth(this.up[k], 0, 1), her = this.p.sex === "f"; F.set(0, 0, 1).applyQuaternion(Q[2]!).setY(0).normalize(); R.crossVectors(UP, F).multiplyScalar(s); /* out to this hand's own side */
    switch (this.has[k]) {
      case "cup": { // Carried before the ribs, upright whatever the body does; at the mouth it tips, its near rim at the lip.
        const tip = 0.75 * u * u; h.axis.copy(UP).multiplyScalar(Math.cos(tip)).addScaledVector(F, -Math.sin(tip)); this.face(0, her ? -0.070 : -0.076, her ? 0.012 : 0.014, H); H.addScaledVector(F, CUP.rim * Math.cos(tip)).addScaledVector(UP, CUP.rim * Math.sin(tip)).addScaledVector(h.axis, -CUP.half - CUP.over);
        A.copy(S).addScaledVector(R, -0.05).addScaledVector(F, her ? 0.27 : 0.30).addScaledVector(UP, her ? -0.27 : -0.29); /* Out and round, not through the chin. */ h.at.lerpVectors(A, H, u).addScaledVector(F, 0.07 * Math.sin(Math.PI * u)); h.face.copy(R).multiplyScalar(-1).addScaledVector(F, 0.25); break; }
      case "phone": { // Its upper end on the ear, its lower one short of the corner of the mouth.
        this.face(s * (her ? 0.078 : 0.084), -0.018, her ? -0.082 : -0.088, H); q.copy(Q[4]!); A.set(0, 0.87, -0.62).applyQuaternion(q).normalize(); H.addScaledVector(A, -0.042).addScaledVector(F, 0.025); B.set(-s, -0.08, -0.32).applyQuaternion(q); /* The way it looks at the cheek. */
        /* Read a little to its own side of the middle, a forearm's length off, its face to theirs. */ h.at.copy(S).addScaledVector(R, -0.07).addScaledVector(F, her ? 0.34 : 0.33).addScaledVector(UP, her ? -0.11 : -0.13); this.face(0, 0, 0, C).sub(h.at).normalize(); h.axis.copy(UP).addScaledVector(F, 0.45).addScaledVector(R, -0.12); h.axis.addScaledVector(C, -h.axis.dot(C)).normalize(); h.face.copy(C);
        const o = smooth(this.out[k], 0, 1); if (o < 1) { /* At the side of the hip it is upside down, its face to the thigh; it comes up in front, the top of it going round forward. */ const hip = J[k ? 16 : 13]!; D.copy(hip).addScaledVector(R, her ? 0.075 : 0.085).addScaledVector(F, 0.01).addScaledVector(UP, -0.09); const a = (1 - o) * 2.75, n = Math.sin(Math.PI * o); h.at.lerp(D, 1 - o).addScaledVector(R, 0.05 * n).addScaledVector(F, 0.03 * n); h.axis.lerp(q0.copy(UP).multiplyScalar(Math.cos(a)).addScaledVector(F, Math.sin(a)), Math.min(1, (1 - o) * 2.5)).normalize(); h.face.lerp(E.copy(R).multiplyScalar(-1).addScaledVector(F, -0.1), smooth(1 - o, 0, 0.75)); }
        if (u > 0) { h.at.lerp(H, u).addScaledVector(R, 0.075 * Math.sin(Math.PI * u)).addScaledVector(F, 0.05 * Math.sin(Math.PI * u)); h.axis.lerp(A, u).normalize(); h.face.lerp(B, u); } break; }
      case "bag": { // The arm hangs from the weight, a little out for the bag to clear the leg, and swings with the walk only a little.
        const L = J[a + 1]!, W = J[a + 2]!, long = S.distanceTo(L) + L.distanceTo(W); const to = this.sway[k] + (A.copy(W).sub(S).dot(F) / long * 0.3 - this.sway[k]) * 0.2; this.sway[k] = to; h.at.copy(S).addScaledVector(R, her ? 0.085 : 0.10).addScaledVector(F, to * long + 0.01).addScaledVector(UP, -(long * 0.965 + (her ? 0.115 : 0.13))); h.axis.copy(F).addScaledVector(R, -0.12).normalize(); h.face.copy(R).multiplyScalar(-1).addScaledVector(UP, 0.15); break; }
      case "door": { const d = this.door; if (!d) break; // The lever turns down about its root; the hand stays over it, and goes with the door.
        const side = -Math.sign(A.crossVectors(d.lever, d.out).y) || 1; q.setFromAxisAngle(UP, this.open * side); B.copy(d.out).applyQuaternion(q); A.copy(d.lever).applyQuaternion(q); h.at.copy(d.hinge).add(A); const l = A.normalize(); h.at.addScaledVector(l, 0.05); const n = this.press * 0.6; h.at.addScaledVector(l, -0.05 * Math.cos(n)).addScaledVector(UP, -0.05 * Math.sin(n)); /* The lever points at the hinge from its root by the door's edge. */ h.axis.copy(l).multiplyScalar(-Math.cos(n)).addScaledVector(UP, -Math.sin(n)); if (h.axis.dot(R) > 0) h.axis.negate(); h.face.copy(UP).multiplyScalar(-1).addScaledVector(B, -0.5); break; }
    }
  }
  /** Where what is in this hand is, for drawing it: y the way it runs, z the way the palm looks. A bag hangs straight down from there, whatever the hand does. */
  thing(k: 0 | 1, out: THREE.Matrix4): boolean { return this.p.hands.thing(k, out); }
}
