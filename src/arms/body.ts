// A body round a weapon: the chest to the aim, the head to the sights, and both arms laid so that the hands are where the weapon says.
// The legs and everything below the waist stay as the walk has them.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import { clench, type Fist, type Hand } from "./fingers.js";
export interface Stance { /** The way the body faces for the aim, and how far up. */ yaw: number; pitch: number; /** How much of the chest goes to it, 0 to 1. */ much: number; /** The left shoulder forward by this. */ blade: number; lean: number; /** Head over to the stock. */ tilt: number; /** The chest leaning over to the left. */ over?: number }
const smooth = THREE.MathUtils.smoothstep, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** Bones from here to the arms' ends hang on the chest. */ const FIRST = 1, LAST = 12;
export class Holder {
  /** Where the eyes have got to. */ readonly eyes = new THREE.Vector3();
  constructor(readonly p: Person) {}
  private swing(from: number, pivot: THREE.Vector3, q: THREE.Quaternion): void { const { J, Q } = this.p; for (let b = from; b <= LAST; b++) { Q[b]!.premultiply(q); J[b]!.sub(pivot).applyQuaternion(q).add(pivot); } }
  /** Chest and head. */
  turn(s: Stance): void {
    const { J, Q } = this.p, want = Qa.setFromEuler(E.set(s.lean - s.pitch * 0.62, s.yaw - s.blade, -(s.over ?? 0), "YXZ")), now = Q[2]!, f = V1.set(0, 0, 1).applyQuaternion(now), own = Qb.setFromAxisAngle(UP, Math.atan2(f.x, f.z)).invert().multiply(now); // What the walk does with the chest, but for the way it faces: a part of it stays.
    want.multiply(Qc.identity().slerp(own, 0.38)); const all = Qd.copy(want).multiply(Qc.copy(now).invert()); if (all.w < 0) all.set(-all.x, -all.y, -all.z, -all.w); const D = Qe.identity().slerp(all, s.much), half = Qf.identity().slerp(D, 0.45); P0.copy(J[1]!); this.swing(FIRST, P0, half); P0.copy(J[2]!); this.swing(2, P0, Qc.copy(D).multiply(half.invert()));
    const head = Qa.setFromEuler(E.set(-s.pitch * 0.92 + 0.02, s.yaw, s.tilt, "YXZ")), was = Q[4]!; const up = Qb.copy(was).slerp(head, s.much), neck = Qc.copy(Q[3]!).slerp(up, 0.45 * s.much); P0.copy(J[4]!).sub(J[3]!).applyQuaternion(Qd.copy(Q[3]!).invert()); Q[3]!.copy(neck); J[4]!.copy(P0.applyQuaternion(neck)).add(J[3]!); Q[4]!.copy(up); const e = this.p.body.head.eyes, a = this.p.body.head.skeleton[4]!.at; this.eyes.set((e[0]![0] + e[1]![0]) / 2 - a[0], (e[0]![1] + e[1]![1]) / 2 - a[1], (e[0]![2] + e[1]![2]) / 2 - a[2]).applyQuaternion(up).add(J[4]!);
  }
  /** How far each wrist ended from where it was sent, metres. */ readonly missed = [0, 0];
  /** How much further off than this arm can go a wrist is wanted, as the way to bring it back. The same reach `arm` has. */
  short(k: 0 | 1, wrist: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { const S = this.p.body.head.skeleton, a = k ? 10 : 6, r0 = S[a]!.at, r1 = S[a + 1]!.at, r2 = S[a + 2]!.at, full = (Math.hypot(r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]) + Math.hypot(r2[0] - r1[0], r2[1] - r1[1], r2[2] - r1[2])) * 0.988 + 0.075; out.copy(this.p.J[a]!).sub(wrist); const d = out.length(); return out.multiplyScalar(d > full ? 1 - full / d : 0); }
  /** One arm: `hand` carries the hand at rest into the world. `pole` is the way the elbow hangs, in the world. */
  arm(k: 0 | 1, hand: THREE.Matrix4, w: number, pole: THREE.Vector3): void {
    if (w < 0.002) return; const { J, Q } = this.p, S = this.p.body.head.skeleton, a = k ? 10 : 6, r0 = S[a]!.at, r1 = S[a + 1]!.at, r2 = S[a + 2]!.at, to = P1.set(...r2).applyMatrix4(hand), turn = Qa.setFromRotationMatrix(hand), chest = Q[2]!, A = P2.copy(J[a]!), uR = P3.set(r1[0] - r0[0], r1[1] - r0[1], r1[2] - r0[2]), fR = P4.set(r2[0] - r1[0], r2[1] - r1[1], r2[2] - r1[2]), l1 = uR.length(), l2 = fR.length(), full = (l1 + l2) * 0.988;
    // A shoulder goes forward some way with a long reach.
    const d0 = A.distanceTo(to); if (d0 > full * 0.94) { const more = Math.min(0.085, d0 - full * 0.94); A.addScaledVector(V1.copy(to).sub(A).normalize(), more); } const dir = P5.copy(to).sub(A), d = Math.min(full, Math.max(Math.abs(l1 - l2) + 0.02, dir.length())); dir.normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)), bow = P6.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(), elbow = P7.copy(A).addScaledVector(dir, x).addScaledVector(bow, h), wrist = P8.copy(A).addScaledVector(dir, d), ud = V2.copy(elbow).sub(A).normalize(), fd = V3.copy(wrist).sub(elbow).normalize();
    // The upper arm from the chest's own turn, then rolled so that the elbow bends the way an elbow does; the forearm follows as a hinge, and gives part of the hand's roll.
    const qa = Qb.copy(chest).premultiply(Qc.setFromUnitVectors(V4.copy(uR).normalize().applyQuaternion(chest), ud)), n0 = V4.copy(uR).cross(fR).normalize().applyQuaternion(qa), n1 = V5.copy(ud).cross(fd); if (n1.lengthSq() > 1e-5) { n1.normalize(); n0.addScaledVector(ud, -n0.dot(ud)).normalize(); qa.premultiply(Qc.setFromAxisAngle(ud, Math.atan2(V6.copy(n0).cross(n1).dot(ud), n0.dot(n1)))); }
    const qf = Qd.copy(qa).premultiply(Qc.setFromUnitVectors(V4.copy(fR).normalize().applyQuaternion(qa), fd)), rel = Qc.copy(qf).invert().premultiply(turn), roll = wrap(2 * Math.atan2(rel.x * fd.x + rel.y * fd.y + rel.z * fd.z, rel.w)); qf.premultiply(Qe.setFromAxisAngle(fd, roll * 0.62)); this.missed[k] = wrist.distanceTo(to);
    if (w > 0.998) { J[a]!.copy(A); Q[a]!.copy(qa); Q[a + 1]!.copy(qf); Q[a + 2]!.copy(turn); J[a + 1]!.copy(elbow); J[a + 2]!.copy(wrist); return; }
    J[a]!.lerp(A, w); Q[a]!.slerp(qa, w); Q[a + 1]!.slerp(qf, w); Q[a + 2]!.slerp(turn, w); J[a + 1]!.copy(uR).applyQuaternion(Q[a]!).add(J[a]!); J[a + 2]!.copy(fR).applyQuaternion(Q[a + 1]!).add(J[a + 1]!);
  }
  /** Fingers, shut so far. */ fingers(h: Hand, k: 0 | 1, f: Fist): void { clench(h, f, this.at); for (let i = 0; i < 15; i++) this.p.fingers[k * 15 + i]!.copy(this.at[i]!); } private readonly at = Array.from({ length: 15 }, () => new THREE.Matrix4());
}
const UP = new THREE.Vector3(0, 1, 0), E = new THREE.Euler(), [Qa, Qb, Qc, Qd, Qe, Qf] = Array.from({ length: 6 }, () => new THREE.Quaternion()) as [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion, THREE.Quaternion], [V1, V2, V3, V4, V5, V6, P0, P1, P2, P3, P4, P5, P6, P7, P8] = Array.from({ length: 15 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
void smooth;
