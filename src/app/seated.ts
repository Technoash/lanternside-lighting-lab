// Whoever is played, sitting on something that stays where it is: a sofa, a stool, the back seat of a car. The pose is a boat
// passenger's (town/boats/crew.ts) in a craft that never moves. They stand up as soon as the player walks off.
import * as THREE from "three";
import { Crew, type Pose, turned } from "../town/boats/crew.js";
import type { Craft } from "../town/boats/craft.js";
import type { Afloat } from "../town/boats/float.js";
import type { Person } from "../town/person.js";
import type { Follow } from "./follow.js";
import type { Hands, Mountable } from "./mounts.js";
type V = [number, number, number];
/** How somebody sits. */ export interface Sit { /** How far they sink into it. */ soft?: number; /** How far the back leans back, radians. */ lean: number; /** From the hips to the balls of the feet. */ ahead: number; /** How far apart those are; a little more for him. */ apart?: number;
  /** Hips and knees turned to the left of the way the seat faces, radians; the shoulders come half way back. */ turn?: number; /** Which way the head looks from there, to the left. */ look?: number; /** The small of the back let go, radians. */ slump?: number; /** Leaning to the left. */ side?: number; /** How much further out the left foot is than the right one. */ step?: number; /** How far out the knees fall. */ knees?: number; /** How far along each thigh the hand lies, left and right. */ hands?: readonly [number, number] }
const smooth = THREE.MathUtils.smoothstep, V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), CALM = { height: -99, bed: -99, breaking: 0, x: 0, z: 0 }, STILL = { go: 0, turn: 0, look: 0, level: (): number => -99 };
/** Hip joints this far over what is sat on. */ const OVER = 0.088;
class Place extends Crew {
  how: Sit = { lean: 0, ahead: 0 }; protected override get splay(): number | null { return this.how.knees ?? null; } protected override get lay(): readonly [number, number] | null { return this.how.hands ?? null; }
  /** Nobody sits as a chair is made. The knees go one way (the seat itself is turned: sit), the shoulders come back from it, the back gives and one side of it carries more. */
  protected override seated(dt: number, o: Pose): void {
    super.seated(dt, o); const { turn = 0, slump = 0, side = 0 } = this.how, yaw = this.body.yaw, across = V1.set(Math.cos(yaw), 0, -Math.sin(yaw)), ahead = V2.set(Math.sin(yaw), 0, Math.cos(yaw)); if (!turn && !slump && !side) return;
    for (let i = 0; i < 5; i++) o.back[i]!.premultiply(Q1.setFromAxisAngle(across, slump * [-0.55, 0.35, 0.75, 0.55, 0.10][i]!)).premultiply(Q1.setFromAxisAngle(ahead, -side * [0.35, 0.8, 1, 0.55, 0.25][i]!)).premultiply(Q1.setFromAxisAngle(UP, -turn * [0, 0.2, 0.42, 0.5, 0.5][i]!));
    for (const k of [0, 1]) o.clav[k]!.premultiply(Q1.setFromAxisAngle(across, slump * 0.75)).premultiply(Q1.setFromAxisAngle(ahead, -side)).premultiply(Q1.setFromAxisAngle(UP, -turn * 0.42));
  }
  protected override get rests(): boolean { return true; } protected override get long(): number { return 1.15; }
  /** What they sit on has moved, and taken them with it (town/frames.ts). */
  carried(m: THREE.Matrix4): void { this.body.at.applyMatrix4(m); this.body.q.setFromAxisAngle(UP, this.body.yaw); this.spot.applyMatrix4(m); if (this.floor !== null) this.floor = this.body.at.y; this.place(); }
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
  readonly what = "boat"; readonly passing = true; private readonly spots = [0, 1].map(() => { const craft = { kind: "launch", seats: [{ hip: [0, 0, 0] as V, face: 0, how: "sit", feet: [[0, 0, 0], [0, 0, 0]] as [V, V], lean: 0 }], pieces: {}, grips: null, ride: { thrust: { kind: "prop", swing: 1 } } }, body = { at: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), felt: new THREE.Vector3(), spin: new THREE.Vector3(), yaw: 0, speed: 0, steer: 0, slam: 0, lever: 0, rev: 0, over: false, water: CALM }; return { craft, body, ahead: 0, /** Where they are once up, if there is no room to stand up in. */ out: null as THREE.Vector3 | null, crew: new Place(craft as unknown as Craft, body as unknown as Afloat, 0) }; });
  /** `at`: the floor under the hips; `high`: the top of the seat over that. */
  sit(k: number, p: Person, at: THREE.Vector3, high: number, yaw: number, s: Sit, out: THREE.Vector3 | null = null): void {
    this.leave(p); const { craft, body, crew } = this.spots[k]!, seat = craft.seats[0]!, x = s.apart ?? (p.sex === "m" ? 0.15 : 0.085); this.spots[k]!.ahead = s.ahead; this.spots[k]!.out = out; seat.hip = [0, high - (s.soft ?? 0) + OVER, 0]; seat.lean = -s.lean; seat.feet = [[x, 0.004, s.ahead + (s.step ?? -0.03) / 2], [-x, 0.004, s.ahead - (s.step ?? -0.03) / 2]]; crew.how = s;
    body.at.copy(at); body.yaw = yaw + (s.turn ?? 0); body.q.setFromAxisAngle(UP, body.yaw); /* Put there, not dragged there. */ p.place(at, yaw); crew.floor = at.y; crew.sit(p);
  }
  /** The seat under somebody goes with the floor it stands on: after that has moved, before they are posed. */ carried(p: Person, m: THREE.Matrix4, turn: number): void { for (const s of this.spots) if (s.crew.who === p) { s.body.yaw += turn; s.crew.carried(m); s.out?.applyMatrix4(m); } }
  private t = 0; holds(p: Person): boolean { return this.spots.some((s) => s.crew.who === p); } gap(): number { return Infinity; } key(p: Person): boolean { this.rise(p); return true; } tell(): void {} button(): boolean { return false; }
  /** Who has the camera while somebody sits: nobody, on what stays where it is. A seat that travels sets this. */ looks: ((dt: number, p: Person, cam: THREE.PerspectiveCamera, follow: Follow) => void) | null = null;
  act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean { if (Math.hypot(h.go, h.side) > 0.1) this.rise(p); this.looks?.(dt, p, cam, follow); return true; }
  private rise(p: Person): void { for (const s of this.spots) if (s.crew.who === p) { if (!s.out) s.crew.up(s.ahead); else { const yaw = s.crew.who.yaw; s.crew.free(); p.place(s.out, yaw); } } }
  leave(p: Person): void { for (const s of this.spots) if (s.crew.who === p) s.crew.free(); }
  /** Once a frame. */ step(dt: number): void { for (const s of this.spots) { /* Not a stare: the eyes go off and come back. */ this.t += dt / 2; const look = s.crew.how.look ?? 0; s.crew.step(dt, { ...STILL, look: look && look + 0.10 * Math.sin(this.t * 0.37) + 0.07 * Math.sin(this.t * 0.83 + 1) }); } }
}
