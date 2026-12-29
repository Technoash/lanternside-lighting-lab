// The hand that a lead ends in. It hangs and swings as walking has it; the loop lies across its fingers, and wrist and fingers are found
// for that as for anything else that is held (town/reach.ts). Nothing here has anything to say about the rest of the arm.
import * as THREE from "three";
import { armsOf } from "../town/hands.js"; import type { Person } from "../town/person.js"; import type { Held } from "../town/reach.js";
import { GRIP } from "./leash.js";
const LEFT = 8, vec = (): THREE.Vector3 => new THREE.Vector3(), V1 = vec(), V2 = vec();
export class Leading {
  /** Where the lead ends, in the world, once whoever holds it has been stepped. */ readonly end = vec();
  private readonly held: Held = { name: "lead", grasp: "bar", at: this.end, axis: vec(), face: vec(), r: GRIP.half, spin: [-0.5, 0.5], gives: 0.6, slow: 0.4 };
  /** Said from `person.holding`: when legs and arms are where walking puts them, and before hands are seen to. */
  say(p: Person): void {
    const h = armsOf(p.body)[0].hand, q = p.Q[LEFT]!, m = this.held; m.face.copy(h.palm).applyQuaternion(q); V1.copy(h.along).applyQuaternion(q); /* The way it runs, so that the fingers go on round it the way they point. */ m.axis.crossVectors(m.face, V1);
    this.end.copy(p.J[LEFT]!).addScaledVector(V1, 0.082).addScaledVector(V2.copy(m.face), 0.022); p.hands.ask(0, m);
  }
}
