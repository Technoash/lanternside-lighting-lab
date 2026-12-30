// The hand that a lead ends in. It hangs as walking has it and swings much less, as a hand with a dog on it does; the loop lies across its fingers, and wrist and fingers are found
// for that as for anything else that is held (town/reach.ts). Nothing here has anything to say about the rest of the arm.
import * as THREE from "three";
import { armsOf } from "../town/hands.js"; import type { Person } from "../town/person.js"; import type { Held } from "../town/reach.js";
import { GRIP } from "./leash.js";
const LEFT = 8, vec = (): THREE.Vector3 => new THREE.Vector3(), V1 = vec(), UP = new THREE.Vector3(0, 1, 0);
export class Leading {
  /** Where the lead ends, in the world, once whoever holds it has been stepped. */ readonly end = vec();
  private readonly held: Held = { name: "lead", grasp: "bar", at: this.end, axis: vec(), face: vec(), r: GRIP.half, spin: [-0.5, 0.5], gives: 0.6, slow: 0.4 };
  /** Where the hand mostly is, and how it mostly lies, as seen from its owner's hips. */ private readonly mean = [vec(), vec(), vec()] as const; private last: Person | null = null;
  /** So much of the swing is left. */ private calm(k: 0 | 1 | 2, v: THREE.Vector3, yaw: number, dt: number): THREE.Vector3 { const m = this.mean[k]; v.applyAxisAngle(UP, -yaw); if (this.last) m.lerp(v, 1 - Math.exp(-1.3 * dt)); else m.copy(v); return v.lerp(m, 0.62).applyAxisAngle(UP, yaw); }
  /** Said from `person.holding`: when legs and arms are where walking puts them, and before hands are seen to. */
  say(p: Person, dt = 0): void {
    if (this.last !== p) this.last = null;
    const h = armsOf(p.body)[0].hand, q = p.Q[LEFT]!, m = this.held; m.face.copy(h.palm).applyQuaternion(q); V1.copy(h.along).applyQuaternion(q); this.end.copy(p.J[LEFT]!).addScaledVector(V1, 0.082).addScaledVector(m.face, 0.022).sub(p.J[0]!); this.calm(0, this.end, p.yaw, dt).add(p.J[0]!); this.calm(1, m.face, p.yaw, dt).normalize(); this.calm(2, V1, p.yaw, dt); V1.addScaledVector(m.face, -V1.dot(m.face)).normalize(); this.last = p; /* The way it runs, so that the fingers go on round it the way they point. */ m.axis.crossVectors(m.face, V1);
    p.hands.ask(0, m);
  }
}
