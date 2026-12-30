// Whoever is played, at the wheel of a car: the body itself sits there, not a copy of it, so the street has no second one, and what
// is seen through the glass is drawn, traced and dressed like anywhere else. It is posed as in a boat (town/boats/crew.ts), whose
// bow is +z where a car's is -z: so the car is given to it turned half round. Getting in is a walk to the door, a hand to its handle,
// one foot over the sill, down on to the seat, the other foot after it, and the door pulled to; getting out is the same backwards.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import { along, Crew, type Pose, turned as hipOf, type Work } from "../town/boats/crew.js";
import type { Craft } from "../town/boats/craft.js";
import type { Afloat } from "../town/boats/float.js";
import type { Held } from "../town/reach.js";
import type { Hands, Mountable } from "./mounts.js";
import type { Car } from "./vehicles.js";
import { aside, inTheWay, STAND } from "./doorway.js";
import { clench, closing, grasp, handsOf } from "../arms/fingers.js";
type V = [number, number, number];
const UP = new THREE.Vector3(0, 1, 0), OFF = new THREE.Matrix4(), HALF = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), V3 = new THREE.Vector3(), S1 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), CALM = { height: -99, bed: -99, breaking: 0, x: 0, z: 0 }, /** How far the front wheels turn at most. */ LOCK = 0.58, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, turnTo = (a: number, b: number, t: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
/** Says that the hands are in use, so that they are traced finger by finger. */ const shut = (): void => {};
/** Seconds from the hand on the handle to the hand on the wheel. */ const LONG = 1.6, /** With a hand on the handle and the door still shut: this far in, coming and going. */ SHUT = 0.085, READY = 0.905, /** Seconds they wait there for others to make way. */ PATIENCE = 3;
class Seat extends Crew {
  car: Car | null = null; /** Somebody is in a hurry to drive, or to walk away. */ hurry = false; /** The car was still going when they got out: nobody holds on to its door. */ rolling = false; /** Somebody is where the door swings. */ crowded = false; /** Why they gave it up, once. */ no: string | null = null; private waits = 0; private tried = 0; private end = 1; private short = 0; private closest = 9; get from(): number { return this.end; }
  protected override get long(): number { return this.hurry ? LONG / 4 : this.rolling ? LONG * 0.75 : LONG; }
  /** A place in the car's own axes, in the world. */ private c(x: number, y: number, z: number): THREE.Vector3 { return this.world([-x, y, -z], new THREE.Vector3()); }
  /** For a skirt (person.ts): it lies over the lap, under the wheel. */ private readonly rim = new THREE.Matrix4();
  seatOf(): { frame: THREE.Matrix4; up: number; back: number; beside: boolean; wheel: { lean: number; radius: number } } | null { const c = this.car; if (!c || this.phase === "coming" || this.phase === "ashore") return null; const r = c.rim(), [x, y, z] = r.centre, h = c.cockpit.hip; this.rim.compose(c.root.position, c.root.quaternion, S1.set(1, 1, 1)).multiply(OFF.makeTranslation(x, y, z)); return { frame: this.rim, up: h[1] - y, back: h[2] - z, beside: false, wheel: { lean: r.tilt, radius: /* With room for the rim itself. A thigh on its way in goes by where the wheel is, and the cloth has to stay on it. */ (r.radius + r.thick + 0.010) * (this.phase === "aboard" ? 1 : smooth(this.u, 0.62, 0.78)) } }; }
  /** The toe of a shoe: a skirt has to clear that too, on the way over the sill and down by the pedals. */ override tread(k = 0, out?: THREE.Vector3): number { const p = this.who; if (!p || !out || !this.full) return 0; const b = k ? 18 : 15, a = p.body.head.skeleton[b]!.at; out.set(a[0], a[1] - 0.045, a[2] + 0.11).applyMatrix4(p.bones[b]!); return this.phase === "aboard" ? 1 : smooth(this.u, 0.1, 0.25); }
  /** Knees a little apart, or they are in the wheel. */ protected override get splay(): number | null { return this.fit.her ? 0.35 : null; }
  /** How far open the door is for how far in they are: they draw it after them as they sit, or it is further off than an arm is long by then. */ get door(): number { return smooth(this.u, 0.09, 0.27) * (1 - (this.fit?.her ? 0.6 : 0.5) * smooth(this.u, 0.36, 0.64)) * (1 - smooth(this.u, 0.68, 0.90)); }
  private get facing(): number { return this.body.yaw + 0.62; }
  override take(p: Person, spot: THREE.Vector3): void { super.take(p, spot); this.hurry = this.rolling = this.crowded = false; this.waits = this.tried = 0; const z = this.car!.root.worldToLocal(V1.copy(p.at)).z; this.end = z > 0 ? 1 : -1; this.short = 0; this.closest = 9; }
  override leave(spot: THREE.Vector3): void { if (!this.aboard) return; const v = this.car!.speed; super.leave(spot); this.who!.walker.place(spot, this.facing); this.hurry = this.crowded = false; this.waits = 0; this.rolling = Math.abs(v) > 0.8; }
  /** The other way about, from wherever they have got to. */ back(): void { if (this.phase === "out") this.phase = "in"; else if (this.phase === "in") this.phase = "out"; this.hurry = this.crowded = false; this.waits = 0; }
  /** Walks to the door, round the car if need be; after the player's own hands have been asked, which would stand them still. */
  come(dt: number): void {
    const p = this.who; if (!p || this.phase !== "coming" || dt <= 0) return; const w = p.walker, l = this.car!.root.worldToLocal(V1.copy(w.at)); if (this.hurry && !this.crowded) { this.begin(); this.u = 0.5; return; }
    const [x, z] = l.x > 1.05 ? [STAND.x, STAND.z] : Math.abs(l.z) < 2.55 ? [l.x < 0 ? -1.45 : 1.45, this.end * 2.85] : [1.5, this.end * 2.8], to = V2.set(x, 0, z).applyMatrix4(this.car!.root.matrixWorld), last = l.x > 1.05, dx = to.x - w.at.x, dz = to.z - w.at.z, d = Math.hypot(dx, dz), left = d + (last ? 0 : 3) + (Math.abs(l.z) < 2.55 && !last ? 3 : 0);
    if (left < this.closest - 0.3 * dt) { this.closest = left; this.short = 0; } else this.short += dt; if (last && (d < 0.22 || (d < 0.7 && this.short > 0.15))) { this.begin(); return; } if (last && this.crowded && d < 0.9) { /* A step short of it, for whoever is to move aside. */ w.want.set(0, 0, 0); this.short = 0; if ((this.waits += dt) > PATIENCE) this.no = "Somebody is in the way of the door"; return; }
    if (this.short > 0.7) { /* Something is in the way: round the other end, or not at all. */ if (!last && !this.tried++) { this.end = -this.end; this.short = 0; this.closest = 99; return; } this.no = "No way round to the driver's door"; w.want.set(0, 0, 0); return; }
    /* The hand goes out to the handle over the last step. */ if (last && d < 0.62 && !this.rolling && !p.holding) this.onto(this.outside);
    const v = last ? clamp(d * 4, 0.9, 2.4) : 2.6; w.want.set((dx / d) * v, 0, (dz / d) * v);
  }
  override step(dt: number, k: Work): void {
    const p = this.who, w = p?.walker; if (this.phase === "coming") { this.place(); return; }
    if (w && dt > 0 && (this.phase === "in" || this.phase === "out")) { this.place(); /* Where their feet are on the street goes with the car until they have stepped off it. */ if (this.phase === "in" || !this.rolling || this.u > 0.35) { const y = this.spot.y; this.spot.copy(this.c(STAND.x, 0, STAND.z)); this.spot.y = this.rolling ? this.c(STAND.x, 0, STAND.z).y : y; } const t = this.u > 0.3 ? 1 : 1 - Math.exp(-dt * 11); w.at.lerp(this.spot, t); w.goal.copy(w.at); w.yaw = turnTo(w.yaw, this.facing, t); }
    /* The hand waits on the handle until nobody is where the door goes. */ if (dt > 0 && this.crowded && !this.rolling && ((this.phase === "in" && this.u <= SHUT) || (this.phase === "out" && this.u >= READY))) { this.u = this.phase === "in" ? Math.min(this.u, Math.max(0, SHUT - dt / this.long)) : Math.max(this.u, READY + dt / (this.long * 0.92)); if ((this.waits += dt) > PATIENCE) { this.back(); this.no = "Somebody is in the way of the door"; } }
    const rolled = this.phase === "out" && this.rolling, v = this.body.vel; super.step(dt, k); if (rolled && !this.who && w) w.vel.set(v.x, 0, v.z).clampLength(0, 3);
  }
  /** Between standing by the door (`a`) and sitting at the wheel (`b`). */
  protected override across(a: Pose, b: Pose, u: number, o: Pose): void {
    const f = this.fit, car = this.car!, seat = car.cockpit.hip, stand = f.stand, C = (x: number, y: number, z: number): THREE.Vector3 => this.c(x, y, z), z = seat[2];
    // The hips: in under the edge of the roof while they go down.
    along([a.hip, C(1.08, lerp(seat[1], stand, 0.80), z + 0.14), C(0.72, lerp(seat[1], stand, 0.26), z + 0.03), b.hip], smooth(u, 0.20, 0.72), o.hip);
    // Whoever is too tall for the opening, with what is on their head, bends lower while that goes under the edge of the roof.
    const dip = Math.sin(Math.PI * smooth(u, 0.26, 0.72)) * clamp((stand - seat[1] - LOW) / 0.1, 0, 2.3); o.hip.y -= 0.05 * dip;
    const side = V2.set(Math.cos(this.body.yaw), 0, -Math.sin(this.body.yaw)), ahead = V3.set(Math.sin(this.body.yaw), 0, Math.cos(this.body.yaw)), duck = Math.sin(Math.PI * smooth(u, 0.20, 0.80)), pull = (f.her ? 1.35 : 1) * Math.sin(Math.PI * smooth(u, 0.46, 0.92));
    for (let i = 0; i < 5; i++) { o.back[i]!.copy(a.back[i]!).slerp(b.back[i]!, smooth(u, 0.18, 0.62)); o.back[i]!.premultiply(Q1.setFromAxisAngle(side, duck * [0.18, 0.38, 0.50, 0.55, 0.35][i]! + dip * [0.05, 0.10, 0.14, 0.18, 0.12][i]!)).premultiply(Q1.setFromAxisAngle(ahead, -duck * [0.10, 0.22, 0.32, 0.36, 0.30][i]! + pull * [0.03, 0.12, 0.20, 0.14, 0.04][i]!)); } for (const k of [0, 1]) o.clav[k]!.copy(a.clav[k]!).slerp(b.clav[k]!, smooth(u, 0.3, 0.8));
    // The feet: the inner one first, over the sill, and the other once they sit.
    const sill = 0.46 + (car.cockpit.floor - 0.25);
    for (const k of [0, 1]) { const t = k ? smooth(u, 0.48, 0.74) : smooth(u, 0.22, 0.50), F = o.foot[k]!, A = a.foot[k]!, B = b.foot[k]!; along([A.p, C(1.0, sill + 0.08, z - 0.20 + 0.10 * k), C(0.74, sill + 0.06, z - 0.32), B.p], t, F.p); F.q.copy(A.q).slerp(B.q, t).multiply(Q1.setFromAxisAngle(S1.set(1, 0, 0), 0.35 * Math.sin(Math.PI * t))); F.pole.copy(A.pole).lerp(B.pole, t).normalize(); }
    // The right hand opens the door, lets go of it, and pulls it to from inside; the left goes to the wheel.
    for (const k of [0, 1]) {
      const H = o.hand[k]!, A = a.hand[k]!, B = b.hand[k]!, t = k ? smooth(u, 0.86, 1) : smooth(u, 0.42, 0.80); H.p.copy(A.p).add(V1.copy(o.hip).sub(a.hip).multiplyScalar(1 - t)).lerp(B.p, t); H.p.y += (0.10 * Math.sin(Math.PI * t) + (k ? 0.12 * duck : 0)); H.q.copy(A.q).slerp(B.q, t); H.pole.copy(A.pole).lerp(B.pole, t).normalize();
      if (k) for (const [on, off, at, back, L] of [[smooth(u, 0.01, 0.09), smooth(u, 0.24, 0.36), this.handle(0.935, 0.80 + (car.cockpit.hip[1] > 0.6 ? 0.12 : 0), 0.13), [-0.35, -1, 0], GRIP[0]], [smooth(u, 0.62, 0.74), smooth(u, 0.88, 0.96), this.handle(0.68, car.cockpit.wheel[1] - 0.05, -0.04), [0, 1, 0], GRIP[1]]] as [number, number, THREE.Vector3, V, Pose["hand"][number]][]) { const w = this.rolling && u < 0.5 ? 0 : on * (1 - off); if (w <= 0) continue; this.grasp(1, at, S1.set(0, 0, 1).applyQuaternion(this.body.q), new THREE.Vector3(...back).applyQuaternion(this.body.q), L); H.p.lerp(L.p, w); H.q.slerp(L.q, w); }
      const from = this.shoulder(o, k, S1), all = f.upper[k]! + f.fore[k]!, d = H.p.distanceTo(from), soft = 0.93 * all, room = 0.055 * all; if (d > soft) H.p.sub(from).multiplyScalar((soft + room * (1 - Math.exp(-(d - soft) / room))) / d).add(from);
    }
    if (!this.rolling || u > 0.5) { const out = this.phase === "out"; if (u > (out ? 0.36 : 0.215)) { if (u < (out ? 0.99 : 0.915)) this.onto(this.inside); } else if (!out) this.onto(this.outside); else if (u > 0.15) this.onto(this.edge); /* and it falls shut by itself, with no fingers in it */ }
    for (const k of [0, 1]) { const from = hipOf(o.back[0]!, f, o.hip, k, S1), all = f.thigh[k]! + f.shin[k]!, d = o.foot[k]!.p.distanceTo(from), soft = lerp(0.9990, 0.95, smooth(u, 0, 0.12)) * all, room = all - soft; if (d > soft) o.foot[k]!.p.sub(from).multiplyScalar((soft + room * (1 - Math.exp(-(d - soft) / room))) / d).add(from); }
  }
  /** The door as a hand has it: the handle outside, fingers up under it; the bar inside, from above; and its back edge, by which it is swung shut after getting out. They go with the door as it swings. */
  private readonly outside: Held = { name: "door out", grasp: "bar", r: 0.0095, at: new THREE.Vector3(), axis: new THREE.Vector3(), face: new THREE.Vector3(), spin: [-0.5, 0.9], slow: 0.32, gives: 0.7 }; private readonly inside: Held = { name: "door in", grasp: "bar", r: 0.0145, at: new THREE.Vector3(), axis: new THREE.Vector3(), face: new THREE.Vector3(), spin: [-0.6, 0.9], slow: 0.26, gives: 0.7 };
  private readonly edge: Held = { name: "door edge", grasp: "bar", r: 0.034, at: new THREE.Vector3(), axis: new THREE.Vector3(), face: new THREE.Vector3(), spin: [-0.7, 0.7], slow: 0.26, gives: 0.7 };
  private onto(h: Held): void { if (h === this.edge) { const y = this.car!.cockpit.hip[1] > 0.6 ? 1.05 : 0.90; h.at.copy(this.handle(0.90, y, 0.266)); h.face.copy(this.handle(0.90, y, 0.166)).sub(h.at).normalize(); h.axis.copy(UP).addScaledVector(h.face, TILT); this.who!.hands?.ask(1, h); return; } const out = h === this.outside, tall = this.car!.cockpit.hip[1] > 0.6, [x, y, z] = out ? [0.945, tall ? 0.945 : 0.80, 0.12] : [0.80, this.car!.cockpit.wheel[1] - 0.02, -0.02]; h.at.copy(this.handle(x!, y!, z!)); h.axis.copy(this.handle(x!, y!, z! - 0.1)).sub(h.at).normalize(); S1.copy(this.handle(x! - 0.1, y!, z!)).sub(h.at).normalize(); /* toward the inside of the car */ if (out) h.face.copy(S1).multiplyScalar(0.8).addScaledVector(UP, 0.6); else h.face.copy(UP).multiplyScalar(-1).addScaledVector(S1, -0.35); this.who!.hands?.ask(1, h); }
  /** A place on the door, however far open, in the world. */ private handle(x: number, y: number, z: number): THREE.Vector3 { const p = this.car!.onDoor(x, y, z, new THREE.Vector3()); return this.c(p.x, p.y, p.z); }
}
/** Standing hips this far over the seat's need no more of a bow than anybody makes. */ const LOW = 0.17;
/** How far its top leans away from whoever holds that edge: as the forearm comes down to it. */ const TILT = 0.35;
const GRIP = [0, 1].map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion(), pole: new THREE.Vector3() }));
export class AtWheel implements Mountable {
  // In the list of things to be got on to so that whoever is sent elsewhere is let go of like from anything else (Mounts.leave), and so that nothing else is taken hold of on the way out.
  readonly what = "boat"; holds(p: Person): boolean { return this.who === p && this.phase === "out"; } readonly passing = true; gap(): number { return Infinity; } key(): boolean { return false; } tell(): void {} act(_dt: number, _p: Person, h: Hands): boolean { if (Math.hypot(h.go, h.side) > 0.1) this.crew.hurry = true; return true; } button(): boolean { return false; } leave(p: Person): void { if (this.who === p) this.out(); }
  private readonly body = { at: new THREE.Vector3(), q: new THREE.Quaternion(), vel: new THREE.Vector3(), felt: new THREE.Vector3(), spin: new THREE.Vector3(), yaw: 0, speed: 0, steer: 0, slam: 0, lever: 0, rev: 0, over: false, righting: 0, water: CALM };
  private readonly craft = { kind: "launch", turned: 0, seats: [{ hip: [0, 0, 0] as V, face: 0, how: "sit", feet: [[0, 0, 0], [0, 0, 0]] as [V, V], lean: 0 }], pieces: { wheel: { at: [0, 0, 0] as V } }, rake: 0, ride: { thrust: { kind: "prop", swing: LOCK } }, grips: [/* The palms on the outside of the rim, and the fingers round the far side of it. */ { at: [0.180, 0, 0.02], along: [0, 0, 1], out: [1, 0.55, 0], on: "wheel" }, { at: [-0.180, 0, 0.02], along: [0, 0, 1], out: [-1, 0.55, 0], on: "wheel" }] };
  private readonly crew = new Seat(this.craft as unknown as Craft, this.body as unknown as Afloat, 0); car: Car | null = null; private was = 0; /** One whose door is still falling shut. */ private left: Car | null = null;
  get who(): Person | null { return this.crew.who; } get phase(): Seat["phase"] { return this.crew.phase; } /** How far in they are. */ get in(): number { return this.crew.u; } /** On the way in: the car waits. */ get coming(): boolean { return this.who !== null && (this.phase === "coming" || this.phase === "in"); }
  /** Whoever drives is wanted at the wheel now. */ hurry(): void { this.crew.hurry = true; }
  private fit(car: Car, who: Person): void {
    this.car = this.crew.car = car; const c = car.cockpit, s = this.craft.seats[0]!, turned = (a: Readonly<V>): V => [-a[0], a[1], -a[2]]; s.hip = turned(c.hip); s.lean = -c.lean; if (who.sex === "m") { /* Longer arms: he sits further into the seat, and leans back more. */ s.hip[2] -= 0.035; s.lean -= 0.09; } s.feet = [[-c.hip[0] + 0.11, c.floor + 0.03, -c.pedals], [-c.hip[0] - 0.09, c.floor + 0.03, -c.pedals + 0.03]]; this.craft.pieces.wheel.at = turned(c.wheel); this.craft.rake = Math.PI / 2 - c.rake;
    this.crew.steer.angle = car.rim().angle; this.was = car.speed; this.body.felt.set(0, 0, 0); this.follow(0);
  }
  /** Put there at once. */
  sit(p: Person, car: Car): void { if (this.who === p && this.car === car && this.phase === "aboard") return; this.out(); this.fit(car, p); /* Put there, not dragged there: nothing smears or swings. */ p.place(this.body.at, this.body.yaw); this.crew.sit(p); }
  /** Goes and gets in. `spot`: by the door, on the ground. */
  enter(p: Person, car: Car, spot: THREE.Vector3): void { if (this.who === p && this.car === car) { if (this.phase === "out") this.crew.back(); return; } this.out(); this.fit(car, p); this.crew.take(p, spot); }
  /** Gets out by the door, and lets go of the car once out. */
  alight(spot: THREE.Vector3): void { const p = this.who; if (!p) return; this.open(p); if (this.phase === "in") this.crew.back(); else if (this.phase === "aboard") this.crew.leave(spot); else if (this.phase === "coming") this.out(); }
  /** All of the way in, or out, without waiting: for tests. */ finish(): void { const p = this.who, c = this.car; if (p && c && this.coming) this.sit(p, c); }
  out(): void { const p = this.who; if (p) { this.open(p); this.crew.free(); } if (this.car) { this.left = this.car; this.car.handed = false; } this.car = null; }
  private open(p: Person): void { if (p.holding === shut) { p.holding = null; for (const m of p.fingers) m.identity(); } }
  /** Whatever was in the hands has been put away: they are the wheel's now (town/hands.ts closes them on it). */
  private close(p: Person): void { if (!p.holding) p.holding = shut; }
  private follow(dt: number): void {
    const c = this.car!, b = this.body; b.at.copy(c.root.position); b.q.copy(c.root.quaternion).multiply(HALF); b.yaw = c.heading + Math.PI; b.speed = c.speed; b.steer = -c.steered; /* Hands go round with it, and over one another (town/steer.ts). */ this.craft.turned = c.wants; c.forward(b.vel).multiplyScalar(c.speed);
    // Pressed back, thrown forward, and leaning out of a bend.
    if (dt > 0) { const turn = (-Math.tan(c.steered) * c.speed * c.speed) / 2.62, ahead = (c.speed - this.was) / dt; this.was = c.speed; V1.set(Math.sin(b.yaw) * ahead - Math.cos(b.yaw) * turn, 0, Math.cos(b.yaw) * ahead + Math.sin(b.yaw) * turn).clampLength(0, 12); b.felt.lerp(V1, 1 - Math.exp(-dt * 8)); }
  }
  /** Once a frame, after the car has moved. */
  step(dt: number): void {
    const l = this.left; if (l && l !== this.car) { l.ajar = Math.max(0, l.ajar - dt * 3); if (!l.ajar) this.left = null; }
    const p = this.who, car = this.car; if (!p || !car) return; if (this.phase === "aboard") this.close(p); this.follow(dt); this.crew.floor = this.phase === "coming" ? null : this.body.at.y + lerp(0, car.cockpit.floor, smooth(this.crew.u, 0.3, 0.6)); this.crew.step(dt, { go: 0, turn: Math.max(-1, Math.min(1, -car.steered / LOCK)), look: 0, level: () => -99 });
    car.handed = this.phase === "aboard"; if (car.handed) car.turnTo(this.crew.steer.angle); else this.crew.steer.angle = car.rim().angle;
    if (!this.who) { /* Out, and on their own feet. */ this.left = car; car.handed = false; this.car = null; } else car.ajar = this.phase === "in" || this.phase === "out" ? this.crew.door : Math.max(0, car.ajar - dt * 4);
  }
  /** Why whoever was on the way in or out is not going to be, asked once. */ refused(): string | null { const n = this.crew.no; this.crew.no = null; return n; }
  /** After the player's hands: the walk to the door. Whoever else is where it swings steps clear, from the moment somebody makes for it, and it opens when they have. `bodies`: everybody in the street. */
  come(dt: number, others: readonly Person[], bodies: readonly { at: THREE.Vector3; who: unknown }[], shut: (from: THREE.Vector3, to: THREE.Vector3) => boolean): void {
    const c = this.car, me = this.who, s = this.crew; s.crowded = false; if (c && me && this.phase !== "aboard" && !s.rolling) {
      const mine = (at: THREE.Vector3): THREE.Vector3 | null => { const l = c.root.worldToLocal(V1.copy(at)); return Math.abs(l.y) < 0.6 ? l : null; };
      for (const b of bodies) { if (b.who === me) continue; const l = mine(b.at); if (l && inTheWay(l.x, l.z)) s.crowded = true; }
      for (const p of others) { if (p === me || p.ride || p.walker.swim?.on) continue; const l = mine(p.at); if (!l || !inTheWay(l.x, l.z, 0.12)) continue; if (inTheWay(l.x, l.z)) s.crowded = true; const { x, y, z } = l, world = (a: number, b: number): THREE.Vector3 => c.root.localToWorld(new THREE.Vector3(a, y, b)), to = aside(x, z, s.from, (a, b) => shut(p.at, world(a, b))); if (!to) continue; p.walker.want.copy(world(to[0], to[1])).sub(p.at).setY(0).setLength(s.hurry ? 2.6 : 1.7); }
    }
    s.come(dt);
  }
  /** The ground by the door while it is wanted, for passers to go round, and for those who stand there to walk on from. */
  kept(): { at: THREE.Vector3; vel: THREE.Vector3; keep: number }[] { const c = this.car; return c && this.who && this.phase !== "aboard" && !this.crew.rolling ? [{ at: c.root.localToWorld(new THREE.Vector3(1.45, 0, 0.05)), vel: new THREE.Vector3(), keep: 1.3 }] : []; }
}
