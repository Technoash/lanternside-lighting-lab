// Whoever is played, sitting on something that stays where it is: a sofa, a stool, the back seat of a car. The pose is a boat
// passenger's (town/boats/crew.ts) in a craft that never moves. They stand up as soon as the player walks off.
import * as THREE from "three";
import { Crew, type Pose, turned } from "../town/boats/crew.js";
import type { Craft } from "../town/boats/craft.js";
import type { Afloat } from "../town/boats/float.js";
import type { Person } from "../town/person.js";
import type { Hands, Mountable } from "./mounts.js";
type V = [number, number, number];
/** How somebody sits. */ export interface Sit { /** How far they sink into it. */ soft?: number; /** How far the back leans back, radians. */ lean: number; /** From the hips to the balls of the feet. */ ahead: number; /** How far apart those are; a little more for him. */ apart?: number }
const smooth = THREE.MathUtils.smoothstep, V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), CALM = { height: -99, bed: -99, breaking: 0, x: 0, z: 0 }, STILL = { go: 0, turn: 0, look: 0, level: (): number => -99 };
/** Hip joints this far over what is sat on. */ const OVER = 0.088;
class Place extends Crew {
  protected override get rests(): boolean { return true; } protected override get long(): number { return 1.15; }
  /** Up, where the feet already are. */
  up(ahead: number): void { const p = this.who; if (!p || !this.aboard) return; this.spot.copy(this.body.at).add(V1.set(Math.sin(this.body.yaw), 0, Math.cos(this.body.yaw)).multiplyScalar(ahead - 0.10)); p.walker.place(this.spot, this.body.yaw); this.phase = "out"; this.u = 1; }
  /** Between standing (`a`) and sitting (`b`): the head goes forward over the feet, and then the hips leave the seat. */
  protected override across(a: Pose, b: Pose, u: number, o: Pose): void {
    const f = this.fit, down = smooth(u, 0.05, 0.72), bow = Math.sin(Math.PI * smooth(u, 0.08, 1)), side = V2.set(Math.cos(this.body.yaw), 0, -Math.sin(this.body.yaw)); o.hip.copy(a.hip).lerp(b.hip, down); o.hip.y += 0.05 * Math.sin(Math.PI * down);
    for (let i = 0; i < 5; i++) o.back[i]!.copy(a.back[i]!).slerp(b.back[i]!, smooth(u, 0.1, 0.9)).premultiply(Q1.setFromAxisAngle(side, bow * [0.35, 0.50, 0.55, 0.35, 0.12][i]!)); for (const k of [0, 1]) o.clav[k]!.copy(a.clav[k]!).slerp(b.clav[k]!, down).premultiply(Q1.setFromAxisAngle(side, bow * 0.5));
    for (const k of [0, 1]) {
      const F = o.foot[k]!, A = a.foot[k]!, H = o.hand[k]!, G = a.hand[k]!, B = b.hand[k]!, t = smooth(u, 0.35, 0.95); F.p.copy(A.p); F.q.copy(A.q); F.pole.copy(A.pole); this.shift(F, b.foot[k]!, smooth(u, k ? 0.02 : 0.12, k ? 0.30 : 0.40)); F.pole.copy(A.pole).lerp(b.foot[k]!.pole, down).normalize();
      H.p.copy(G.p).add(V1.copy(o.hip).sub(a.hip)).lerp(V1.copy(B.p).add(o.hip).sub(b.hip), t); H.q.copy(G.q).slerp(B.q, t); H.pole.copy(G.pole).lerp(B.pole, t).normalize();
      const reach = (p: THREE.Vector3, from: THREE.Vector3, all: number, soft: number): void => { const d = p.distanceTo(from), room = all - soft * all; if (d > soft * all) p.sub(from).multiplyScalar((soft * all + room * (1 - Math.exp(-(d - soft * all) / room))) / d).add(from); }; reach(H.p, this.shoulder(o, k, V1), f.upper[k]! + f.fore[k]!, 0.95); reach(F.p, turned(o.back[0]!, f, o.hip, k, V1), f.thigh[k]! + f.shin[k]!, THREE.MathUtils.lerp(0.999, 0.95, smooth(u, 0, 0.12)));
    }
  }
}
export class Seated implements Mountable {
  readonly what = "boat"; readonly passing = true; private readonly spots = [0, 1].map(() => { const craft = { kind: "launch", seats: [{ hip: [0, 0, 0] as V, face: 0, how: "sit", feet: [[0, 0, 0], [0, 0, 0]] as [V, V], lean: 0 }], pieces: {}, grips: null, ride: { thrust: { kind: "prop", swing: 1 } } }, body = { at: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), felt: new THREE.Vector3(), spin: new THREE.Vector3(), yaw: 0, speed: 0, steer: 0, slam: 0, lever: 0, rev: 0, over: false, water: CALM }; return { craft, body, ahead: 0, crew: new Place(craft as unknown as Craft, body as unknown as Afloat, 0) }; });
  /** `at`: the floor under the hips; `high`: the top of the seat over that. */
  sit(k: number, p: Person, at: THREE.Vector3, high: number, yaw: number, s: Sit): void {
    this.leave(p); const { craft, body, crew } = this.spots[k]!, seat = craft.seats[0]!, x = s.apart ?? (p.sex === "m" ? 0.15 : 0.085); this.spots[k]!.ahead = s.ahead; seat.hip = [0, high - (s.soft ?? 0) + OVER, 0]; seat.lean = -s.lean; seat.feet = [[x, 0.004, s.ahead], [-x, 0.004, s.ahead + 0.03]];
    body.at.copy(at); body.yaw = yaw; body.q.setFromAxisAngle(UP, yaw); /* Put there, not dragged there. */ p.place(at, yaw); crew.floor = at.y; crew.sit(p);
  }
  holds(p: Person): boolean { return this.spots.some((s) => s.crew.who === p); } gap(): number { return Infinity; } key(p: Person): boolean { this.rise(p); return true; } tell(): void {} button(): boolean { return false; }
  act(_dt: number, p: Person, h: Hands): boolean { if (Math.hypot(h.go, h.side) > 0.1) this.rise(p); return true; }
  private rise(p: Person): void { for (const s of this.spots) if (s.crew.who === p) s.crew.up(s.ahead); }
  leave(p: Person): void { for (const s of this.spots) if (s.crew.who === p) s.crew.free(); }
  /** Once a frame. */ step(dt: number): void { for (const s of this.spots) s.crew.step(dt, STILL); }
}
