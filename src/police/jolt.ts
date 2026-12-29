// What is seen of a stun gun going off: two darts on wires as thin as hair, out to whoever they reach and no further than the wire is long,
// a small light at the nose for as long as it lasts, and then the wires fall. What it does to anybody is not settled here.
import * as THREE from "three";
import { Kind, type Sparks } from "../arms/sparks.js";
/** Metres of wire, metres a second, seconds it goes on, and seconds the wires take to drop. */ export const WIRE = 7.6, FLIES = 52, LASTS = 5, FALLS = 0.5;
const PARTS = 16, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
/** The two doors, in the gun's own millimetres. */ const DOORS = [new THREE.Vector3(-7, 11.6, -88), new THREE.Vector3(7, 11.6, -88)] as const;
export class Jolt {
  private t = -1; private far = 0; private buzz = 0; private readonly ends = [new THREE.Vector3(), new THREE.Vector3()]; private who: { at: THREE.Vector3 } | null = null; private readonly off = [new THREE.Vector3(), new THREE.Vector3()];
  get on(): boolean { return this.t >= 0; } /** The darts are in, and it is still going. */ get bites(): boolean { return this.t > this.far / FLIES && this.t < LASTS && this.who !== null; }
  /** `at` is where the upper dart lands; the lower one leaves at eight degrees below it. `who` is somebody it stays in as they move. */
  fire(from: THREE.Vector3, at: THREE.Vector3, who: { at: THREE.Vector3 } | null): void { this.t = 0; this.buzz = 0; this.far = Math.max(0.3, from.distanceTo(at)); this.who = who; this.ends[0]!.copy(at); this.ends[1]!.copy(at).add(A.set(0, -Math.min(0.75, this.far * 0.125), 0)); if (who) for (const i of [0, 1]) this.off[i]!.copy(this.ends[i]!).sub(who.at); }
  stop(): void { this.t = -1; }
  /** Once a frame. `gun` is the gun in the world, its own millimetres included. */
  step(dt: number, gun: THREE.Matrix4, sparks: Sparks, floor: number): void {
    if (this.t < 0) return; this.t += dt; if (this.t > LASTS + FALLS) { this.t = -1; return; } const out = Math.min(1, (this.t * FLIES) / this.far), down = Math.max(0, (this.t - LASTS) / FALLS) ** 2, live = this.t < LASTS;
    for (const i of [0, 1] as const) {
      const from = A.copy(DOORS[i]).multiplyScalar(0.001).applyMatrix4(gun).clone(), to = B.copy(this.ends[i]!); if (this.who) { /* Somebody who goes down takes the darts with them. */ to.copy(this.who.at).add(this.off[i]!); to.y -= (this.off[i]!.y - 0.15) * THREE.MathUtils.smoothstep(this.t, 0.35, 1.1); } to.sub(from).multiplyScalar(out).add(from); const slack = (0.02 + 0.012 * this.far) * out * (1 + 0.15 * Math.sin(this.t * 9 + i * 2)); let was = from;
      for (let k = 1; k <= PARTS; k++) { const u = k / PARTS, q = from.clone().lerp(to, u); q.y = Math.max(floor + 0.01, q.y - slack * 4 * u * (1 - u) - down * 1.6 * (0.3 + u)); C.copy(q).sub(was); const l = C.length(), end = k === 1 || k === PARTS; /* Thread that takes the light. Each piece fades at its ends, so they lie half over one another, but for the first, or it would show behind the gun. */ if (l > 1e-4) sparks.add(Kind.spray, D.copy(q).add(was).multiplyScalar(0.5), { way: C.clone().divideScalar(l), long: end ? l / 2 : l, size: 0.0008, life: dt * 1.25, ink: [0.62, 0.40, 0.16], a: 1 - down }); was = q; }
      if (out >= 1 && live && sparks.dice.next() < dt * 14) sparks.add(Kind.star, to, { size: 0.010 + 0.010 * sparks.dice.next(), life: 0.02, ink: [2.2, 3.0, 6.0] });
    }
    // Nineteen small arcs a second between the pins: a star no wider than a thumb, so it lights nothing and is no flash over the picture.
    this.buzz -= dt; if (live && this.buzz <= 0) { this.buzz += 1 / 19; sparks.add(Kind.star, A.set(0, 0.5, -89).multiplyScalar(0.001).applyMatrix4(gun), { size: 0.012 + 0.012 * sparks.dice.next(), life: 0.026, ink: [2.4, 3.4, 7.0] }); }
  }
}
