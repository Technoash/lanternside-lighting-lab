// Whoever is played, at the wheel of a car: the body itself sits there, not a copy of it, so the street has no second one, and what
// is seen through the glass is drawn, traced and dressed like anywhere else. It is posed as in a boat (town/boats/crew.ts), whose
// bow is +z where a car's is -z: so the car is given to it turned half round.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import { Crew } from "../town/boats/crew.js";
import type { Craft } from "../town/boats/craft.js";
import type { Afloat } from "../town/boats/float.js";
import type { Mountable } from "./mounts.js";
import type { Car } from "./vehicles.js";
import { clench, closing, grasp, handsOf } from "../arms/fingers.js";
type V = [number, number, number];
const HALF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), V1 = new THREE.Vector3(), CALM = { height: -99, bed: -99, breaking: 0, x: 0, z: 0 }, /** How far the front wheels turn at most. */ LOCK = 0.58;
/** Says that the hands are in use, so that they are traced finger by finger. */ const shut = (): void => {};
export class AtWheel implements Mountable {
  // Only so that whoever is sent elsewhere is let go of like from anything else (Mounts.leave).
  readonly what = "boat"; holds(): boolean { return false; } gap(): number { return Infinity; } key(): boolean { return false; } tell(): void {} act(): boolean { return false; } button(): boolean { return false; } leave(p: Person): void { if (this.who === p) this.out(); }
  private readonly body = { at: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), felt: new THREE.Vector3(), spin: new THREE.Vector3(), yaw: 0, speed: 0, steer: 0, slam: 0, lever: 0, rev: 0, over: false, righting: 0, water: CALM };
  private readonly craft = { kind: "launch", seats: [{ hip: [0, 0, 0] as V, face: 0, how: "sit", feet: [[0, 0, 0], [0, 0, 0]] as [V, V], lean: 0 }], pieces: { wheel: { at: [0, 0, 0] as V } }, rake: 0, ride: { thrust: { kind: "prop", swing: LOCK } }, grips: [/* The palms on the outside of the rim, and the fingers round the far side of it. */ { at: [0.180, 0, 0.02], along: [0, 0, 1], out: [1, 0.55, 0], on: "wheel" }, { at: [-0.180, 0, 0.02], along: [0, 0, 1], out: [-1, 0.55, 0], on: "wheel" }] };
  private readonly crew = new Crew(this.craft as unknown as Craft, this.body as unknown as Afloat, 0); car: Car | null = null; private was = 0;
  get who(): Person | null { return this.crew.who; }
  sit(p: Person, car: Car): void {
    if (this.who === p && this.car === car) return; this.out(); this.car = car; const c = car.cockpit, s = this.craft.seats[0]!, turned = (a: V): V => [-a[0], a[1], -a[2]]; s.hip = turned(c.hip); s.lean = -c.lean; s.feet = [[-c.hip[0] + 0.11, c.floor + 0.03, -c.pedals], [-c.hip[0] - 0.09, c.floor + 0.03, -c.pedals + 0.03]]; this.craft.pieces.wheel.at = turned(c.wheel); this.craft.rake = Math.PI / 2 - c.rake;
    this.was = car.speed; this.body.felt.set(0, 0, 0); this.follow(0); /* Put there, not dragged there: nothing smears or swings. */ p.place(this.body.at, this.body.yaw); this.crew.sit(p);
  }
  out(): void { const p = this.who; if (p?.holding === shut) { p.holding = null; for (const m of p.fingers) m.identity(); } if (p) this.crew.free(); this.car = null; }
  /** Fingers closed on the rim, once whatever was in the hands has been put away. */
  private close(p: Person): void { if (p.holding) return; p.holding = shut; const at = Array.from({ length: 15 }, () => new THREE.Matrix4()); handsOf(p.body).forEach((h, k) => { const c = h.wrist.clone().addScaledVector(h.along, 0.072).addScaledVector(h.palm, 0.030); const f = grasp(h, (q) => { V1.copy(q).sub(c); return V1.addScaledVector(h.across, -V1.dot(h.across)).length() - 0.014; }, [0, 0.9, 0.9, 0.9, 0.9], [0, 0, 0, 0, 0]); /* The thumb lies along the rim. */ closing(0, 0.45, f.bend); clench(h, f, at); at.forEach((m, i) => p.fingers[k * 15 + i]!.copy(m)); }); }
  private follow(dt: number): void {
    const c = this.car!, b = this.body; b.at.copy(c.root.position); b.q.copy(c.root.quaternion).multiply(HALF); b.yaw = c.heading + Math.PI; b.speed = c.speed; b.steer = -c.steered; c.forward(b.vel).multiplyScalar(c.speed);
    // Pressed back, thrown forward, and leaning out of a bend.
    if (dt > 0) { const turn = (-Math.tan(c.steered) * c.speed * c.speed) / 2.62, ahead = (c.speed - this.was) / dt; this.was = c.speed; V1.set(Math.sin(b.yaw) * ahead - Math.cos(b.yaw) * turn, 0, Math.cos(b.yaw) * ahead + Math.sin(b.yaw) * turn).clampLength(0, 12); b.felt.lerp(V1, 1 - Math.exp(-dt * 8)); }
  }
  /** Once a frame, after the car has moved. */
  step(dt: number): void { const p = this.who; if (!p || !this.car) return; this.close(p); this.follow(dt); this.crew.floor = this.body.at.y + this.car.cockpit.floor; this.crew.step(dt, { go: 0, turn: Math.max(-1, Math.min(1, -this.car.steered / LOCK)), look: 0, level: () => -99 }); }
}
