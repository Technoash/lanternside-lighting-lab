// Passers-by who take a train. Somebody waits on a platform beside a door, never before it; lets whoever gets off come
// out; goes in, round the pole in the middle of the bay, to a seat or to a place by a pole; rides a stop or more; gets
// off, walks clear of the doors, stands about for a while, and waits for the next. How a train runs is town/railrun.ts;
// where its cars are is asked of whoever draws them (`Coaches`). In a car all is in the car's own metres, so nobody
// slips on a floor that moves. How somebody looks as they walk and stand is the crowd's (town/crowd.ts).
import * as THREE from "three";
import type { Going, Rides, Walker } from "./between.js";
import type { Line, Moved, RailPlan, RailState } from "./railrun.js";
import type { TrainSpec } from "./types.js";
/** A car, as much of it as this needs. */ export interface Coach { readonly along: number; readonly turned: boolean; readonly first: number; readonly seats: readonly { x: number; z: number; yaw: number }[]; readonly body: { readonly frame: { readonly now: THREE.Matrix4; readonly inv: THREE.Matrix4; readonly yaw: number } } }
/** A train, as much of it as this needs (app/trains.ts). */ export interface Coaches { readonly spec: TrainSpec; readonly plan: RailPlan; readonly line: Line; readonly rail: { readonly state: RailState }; readonly now: Moved; readonly cars: readonly Coach[]; open(door: number, t: number): number }
/** A place in a car that is somebody's: its floor, and the way they look there. */ interface Spot { x: number; z: number; yaw: number; sits: boolean }
/**
 * What somebody is about. "stand": standing on a platform. "wait": to their place beside a door, and there. "in":
 * through the doorway and on to their place. "ride": there. "out": to a door and through it. "off": clear of the doors.
 */
export interface Journey extends Going {
  does: "stand" | "wait" | "in" | "ride" | "out" | "off"; train: Coaches; /** The stop they are at or get off at. */ stop: number; car: number; /** The doorway they use, counted along the train. */ door: number; /** Beside it: 0 to 3. */ slot: number; spot: Spot | null;
  /** Where they walk to next: in the world, or in a car (`within`) in its metres. */ path: THREE.Vector3[]; within: boolean; local: THREE.Vector3; face: number; /** Seconds in what they do; held up; unseen. */ t: number; stuck: number; unseen: number; /** How many times they have ridden. */ rides: number; /** They have sat down: for whoever draws them. */ sits: boolean;
}
const clamp = THREE.MathUtils.clamp, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), P = new THREE.Vector3(), Q = new THREE.Vector3(), V = (x: number, z: number, y = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
/** How near a platform or a train has to be for anybody to be there; how many wait at a platform, ride in a train and in one of its cars. */ const NEAR = 70, WAITS = 18, ABOARD = 18, CAR = 8;
/** Out from the platform's edge: where the first row waits, where people stand about. */ const ROW = 1.4, ABOUT = 3.75, /** The way past a pole, and how far along from it a car is crossed. */ LANE = 0.42, ROUND = 0.62, /** Nobody starts for a door that shuts sooner than this, seconds. */ TIME = 3.2, /** Room kept to whoever is ahead. */ ROOM = 0.62;

/** A way through a car, from one place to another: along the right-hand side of the aisle, and never into the pole in the middle of a door bay. */
export function throughCar(a: { x: number; z: number }, b: { x: number; z: number }, poles: readonly number[]): THREE.Vector3[] {
  const dz = b.z - a.z, dir = Math.sign(dz) || 1, lane = -dir * LANE, clear = (z: number, to: number): number => { const p = poles.find((q) => Math.abs(q - z) < ROUND); return p === undefined ? z : p + to * ROUND; };
  if (Math.abs(dz) < 2 * ROUND) { if (a.x * b.x > 0) return [V(b.x, b.z)]; const p = poles.find((q) => Math.abs(q - a.z) < 1.3 || Math.abs(q - b.z) < 1.3), z = p === undefined ? (a.z + b.z) / 2 : p + (Math.sign(a.z + b.z - 2 * p) || 1) * ROUND; return [V(Math.sign(a.x || 1) * Math.min(Math.abs(a.x), 0.75), z), V(Math.sign(b.x || 1) * Math.min(Math.abs(b.x), 0.75), z), V(b.x, b.z)]; }
  const z0 = a.x * lane > 0 ? a.z : clear(a.z, dir), z1 = b.x * lane > 0 ? b.z : clear(b.z, -dir); const out: THREE.Vector3[] = []; if (z0 !== a.z) out.push(V(Math.sign(a.x) * Math.min(Math.abs(a.x), 0.75), z0)); out.push(V(lane, z0), V(lane, z1)); if (z1 !== b.z) out.push(V(Math.sign(b.x) * Math.min(Math.abs(b.x), 0.75), z1)); out.push(V(b.x, b.z)); return out;
}

export class TrainRiders implements Rides {
  readonly kind = "train" as const; alarm: (at: THREE.Vector3) => boolean = () => false; readonly out: Journey[] = []; private readonly places = new Map<Coach, Spot[]>(); private seed = 5; private wait = 0;
  /** `seats`: whether anybody sits; not until whoever draws them can (Journey.sits). */ constructor(private readonly trains: () => readonly Coaches[], private readonly clock: () => number, private readonly seats = false) {}
  private random(): number { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647; }

  /** The middle of a doorway as the train stands at a stop: along the line, and out from the edge of the platform (below nought: in the car). */
  private beside(t: Coaches, stop: number, along: number, off: number, to = new THREE.Vector3()): THREE.Vector3 { const q = t.plan.stops[stop]!, l = t.line.at(q.s + along), d = q.side * (t.spec.platform.near + off); return to.set(l.x + Math.cos(l.yaw) * d, t.spec.platform.top, l.z - Math.sin(l.yaw) * d); }
  private alongOf(t: Coaches, door: number): number { const n = t.spec.door.at.length, c = t.cars[Math.floor(door / n)]!, d = door % n; return c.along + (c.turned ? -t.spec.door.at[n - 1 - d]! : t.spec.door.at[d]!); }
  /** The way somebody looks who looks at the train from a platform. */ private toward(t: Coaches, stop: number): number { const q = t.plan.stops[stop]!; return t.line.at(q.s).yaw - (q.side * Math.PI) / 2; }
  /** A doorway in its car's own metres, and which side of the car is at the platform. */ private doorIn(t: Coaches, door: number, stop: number): { car: number; z: number; side: number } { const n = t.spec.door.at.length, car = Math.floor(door / n), c = t.cars[car]!, d = door % n; return { car, z: t.spec.door.at[c.turned ? n - 1 - d : d]!, side: t.plan.stops[stop]!.side * (c.turned ? -1 : 1) }; }
  /** Every place in a car: its seats, and beside each doorway by the pole at the end of the seats, where nobody is in the way of a door on either side. */
  private spots(t: Coaches, c: Coach): Spot[] { let l = this.places.get(c); if (!l) { l = []; const { at, w } = t.spec.door; for (const z of at) for (const e of [1, -1]) for (const s of [1, -1]) l.push({ x: s * 1.08, z: z + e * (w / 2 + 0.24), yaw: (-s * Math.PI) / 2, sits: false }); if (this.seats) l.push(...c.seats.map((s) => ({ ...s, sits: true }))); this.places.set(c, l); } return l; }
  /** A free place: a seat if there is one, one not beside somebody if that can be; else by a pole. */
  private place(t: Coaches, car: number, z: number): Spot | null {
    const c = t.cars[car]!, had = this.out.filter((e) => e.train === t && e.car === car && e.spot).map((e) => e.spot!); if (had.length >= CAR || this.aboard(t) >= ABOARD) return null;
    let best: Spot | null = null, least = Infinity; for (const s of this.spots(t, c)) { if (had.includes(s)) continue; const near = had.some((h) => Math.hypot(h.x - s.x, h.z - s.z) < 0.7), v = Math.abs(s.z - z) + (s.sits ? 0 : 6) + (near ? 5 : 0); if (v < least) { least = v; best = s; } } return best;
  }
  private aboard(t: Coaches): number { return this.out.filter((e) => e.train === t && e.spot).length; }
  /** Beside a doorway: two to each side of it, the second a step behind. */ private slotAt(e: Journey, to = new THREE.Vector3()): THREE.Vector3 { return this.beside(e.train, e.stop, this.alongOf(e.train, e.door) + (e.slot % 2 ? 1 : -1) * (e.train.spec.door.w / 2 + 0.5), ROW + (e.slot >> 1) * 0.65, to); }
  /** Where to stand about: off the way along the platform, off its posts and benches. */
  private aboutAt(t: Coaches, stop: number, along: number): THREE.Vector3 | null { const half = t.spec.platform.half; for (let k = 0; k < 14; k++) { const a = clamp(along + (this.random() - 0.5) * 16, -half + 1.5, half - 1.5), at = this.beside(t, stop, a, ABOUT + (this.random() - 0.5) * 0.3); if (!this.out.some((o) => !o.within && (o.path[0] ?? P.set(1e9, 0, 0)).distanceTo(at) < 0.9)) return at; } return null; }
  private free(t: Coaches, stop: number, along: number): { door: number; slot: number } | null { let best: { door: number; slot: number } | null = null, least = Infinity; for (let door = 0; door < t.plan.doors; door++) for (let slot = 0; slot < 4; slot++) { if (this.out.some((o) => o.train === t && o.does === "wait" && o.stop === stop && o.door === door && o.slot === slot)) continue; const v = Math.abs(this.alongOf(t, door) - along) + (slot >> 1) * 4 + this.random() * 7; if (v < least) { least = v; best = { door, slot }; } } return best; }
  private alongPlatform(t: Coaches, stop: number, at: THREE.Vector3): number { return t.line.near(at.x, at.z).s - t.plan.stops[stop]!.s; }
  private seen(at: THREE.Vector3, eye: THREE.Vector3, look: THREE.Vector3): boolean { const x = at.x - eye.x, z = at.z - eye.z, d = Math.hypot(x, z); return d < 60 && (d < 2 || (x * look.x + z * look.z) / d > -0.1); }
  /** Before any of the doors, as far out as people wait: nobody else is to stand there. */
  landing(at: THREE.Vector3): boolean { for (const t of this.trains()) for (let k = 0; k < t.plan.stops.length; k++) { const n = t.line.near(at.x, at.z), off = n.off * t.plan.stops[k]!.side - t.spec.platform.near; if (Math.abs(n.s - t.plan.stops[k]!.s) < t.spec.platform.half && off > -0.2 && off < ROW + 1.2 && Math.abs(at.y - t.spec.platform.top) < 1) return true; } return false; }

  private journey(train: Coaches, stop: number): Journey { return { on: true, does: "stand", train, stop, car: 0, door: 0, slot: 0, spot: null, path: [], within: false, local: new THREE.Vector3(), face: 0, t: 0, stuck: 0, unseen: 0, rides: 0, sits: false }; }
  /** Somebody who is nowhere is wanted here: on a platform where nobody looks, or in a train that is still far off. */
  enter(p: Walker, eye: THREE.Vector3, look: THREE.Vector3, spread: boolean, random: () => number): Journey | null {
    if (!spread && this.wait > 0) return null;
    for (const t of this.trains()) for (let k = 0; k < t.plan.stops.length; k++) {
      const q = t.plan.stops[k]!, near = t.line.near(eye.x, eye.z), far = Math.max(Math.hypot(near.off), Math.abs(near.s - q.s) - t.spec.platform.half); if (far > NEAR) continue;
      const riding = Math.abs(t.now.s - near.s) > NEAR + t.plan.half && t.rail.state.does === "go" && t.rail.state.stop === k; if (riding && this.aboard(t) < ABOARD * 0.7) { const car = Math.floor(random() * t.cars.length), s = this.place(t, car, (random() - 0.5) * 16); if (s) { const e = this.journey(t, k); this.settle(p, e, car, s); return this.put(p, e, spread, random); } }
      if (this.out.filter((e) => e.train === t && !e.within && e.stop === k).length >= WAITS) continue; const at = this.aboutAt(t, k, (random() - 0.5) * 2 * (t.spec.platform.half - 4)); if (!at || (!spread && this.seen(at, eye, look))) continue; const e = this.journey(t, k); e.path = [at]; e.t = -(spread ? random() * 12 : 2 + random() * 6); e.face = this.toward(t, k) + (random() - 0.5); p.at.copy(at); p.yaw = e.face; return this.put(p, e, spread, random);
    } return null;
  }
  private put(p: Walker, e: Journey, spread: boolean, random: () => number): Journey { p.v = p.turn = 0; p.vel.set(0, 0, 0); this.wait = spread ? 0 : 1 + random() * 3; this.out.push(e); return e; }
  leave(e: Going): void { const i = this.out.indexOf(e as Journey); if (i >= 0) this.out.splice(i, 1); }
  tick(dt: number): void { if (this.wait > 0) this.wait -= dt; }
  /** Into a place in a car, as if they had always been there. */ private settle(p: Walker, e: Journey, car: number, s: Spot): void { const f = e.train.cars[car]!.body.frame; e.does = "ride"; e.within = true; e.car = car; e.spot = s; e.sits = s.sits; e.local.set(s.x, 0, s.z); e.path = []; p.at.copy(e.local).applyMatrix4(f.now); p.yaw = s.yaw + f.yaw; }

  /** Does a door stand open, and for long enough yet to get to it? */
  private opens(e: Journey, need: number): boolean { const r = e.train.rail.state, t = this.clock(); return r.does === "stand" && r.stop === e.stop && e.train.open(e.door, t) > 0.95 && r.leaves[e.door]!.shuts - t > need; }
  private goes(e: Journey): boolean { return this.out.some((o) => o !== e && o.train === e.train && o.door === e.door && o.does === "out"); }
  step(p: Walker, e_: Going, dt: number, others: readonly { at: THREE.Vector3 }[], eye: THREE.Vector3, look: THREE.Vector3): boolean {
    const e = e_ as Journey, t = e.train, x0 = p.at.x, z0 = p.at.z; e.t += dt; e.unseen = this.seen(p.at, eye, look) ? 0 : e.unseen + dt; e.on = e.does === "ride" || e.does === "stand";
    if (e.within) { /* The floor has moved, and they with it. */ const f = t.cars[e.car]!.body.frame; p.at.copy(e.local).applyMatrix4(f.now); }
    if (e.does === "stand") { this.slow(p, dt); this.turn(p, e.face, dt); if (e.unseen > 4 && p.at.distanceTo(eye) > NEAR + 20) return false; if (e.t > 0) { const s = this.free(t, e.stop, this.alongPlatform(t, e.stop, p.at)); if (s) { e.does = "wait"; e.door = s.door; e.slot = s.slot; e.t = e.stuck = 0; } else e.t = -5; } }
    else if (e.does === "wait") {
      const to = this.slotAt(e, Q), d = Math.hypot(to.x - p.at.x, to.z - p.at.z); if (d > (p.v > 0.05 ? 0.12 : 0.35)) this.walk(p, to, dt, others, e, 0.1); else { this.slow(p, dt); this.turn(p, this.toward(t, e.stop), dt); } if (e.unseen > 4 && p.at.distanceTo(eye) > NEAR + 20) return false;
      // Whoever gets off comes first; then one at a time, the nearer ones before those behind them.
      const n = this.doorIn(t, e.door, e.stop); if (d < 1.3 && this.opens(e, TIME) && !this.leaving(e) && !this.out.some((o) => o !== e && o.train === t && o.stop === e.stop && o.door === e.door && ((o.does === "in" && !o.within) || (o.does === "wait" && o.slot < e.slot && Math.hypot(this.slotAt(o, P).x - o.local.x, P.z - o.local.z) < 0.6)))) { const s = this.place(t, n.car, n.z); if (s) { const a = this.alongOf(t, e.door); e.spot = s; e.car = n.car; e.does = "in"; e.path = [this.beside(t, e.stop, a, 0.5)]; e.t = e.stuck = 0; } }
      e.local.copy(p.at);
    }
    else if (e.does === "in") {
      const n = this.doorIn(t, e.door, e.stop), c = t.cars[e.car]!, f = c.body.frame;
      if (!e.within) { /* The doors begin to shut before they are at them: back to where they waited. */ if (!this.opens(e, 1.1)) { e.does = "wait"; e.spot = null; e.path = []; e.t = 0; } else if (this.walk(p, e.path[0]!, dt, others, e, 0.15)) { e.local.copy(p.at).applyMatrix4(f.inv); e.local.y = 0; e.within = true; e.path = [V(n.side * 0.75, n.z), ...throughCar({ x: n.side * 0.75, z: n.z }, e.spot!, t.spec.door.at)]; } }
      else if (this.inside(p, e, dt, others)) { e.does = "ride"; e.t = e.stuck = 0; e.sits = e.spot!.sits; const all = t.plan.stops.length, on = 1 + Math.floor(this.random() * Math.min(2, all - 1)), r = t.rail.state; let k = r.stop, way = r.way; for (let i = 0; i < (r.does === "stand" ? on : on - 1); i++) { if (!t.plan.stops[k + way]) way = -way as 1 | -1; k += way; } e.stop = k; }
    }
    else if (e.does === "ride") {
      const f = t.cars[e.car]!.body.frame, r = t.rail.state; this.slow(p, dt); this.turn(p, e.spot!.yaw + f.yaw, dt);
      if (!this.near(t, eye) && e.t > 1) return false; if (r.does === "stand" && r.stop === e.stop) { const door = this.exit(t, e); e.door = door; const n = this.doorIn(t, door, e.stop); if (this.opens(e, 0)) { e.does = "out"; e.sits = false; e.path = [...throughCar(e.local, { x: n.side * 0.75, z: n.z }, t.spec.door.at), V(n.side * (t.spec.platform.near + 0.5), n.z)]; e.t = e.stuck = 0; } }
    }
    else if (e.does === "out") {
      if (e.within) { const last = e.path.length === 1, x = Math.abs(e.local.x), r = t.rail.state, shut = r.does !== "stand" || r.stop !== e.stop || r.leaves[e.door]!.shuts - this.clock() < 0.9;
        /* Too late: they stay in, by the nearest pole, to the next stop. */ if (shut && x < 1) { this.stay(e); } else if (this.inside(p, e, dt, others) && last) { p.at.copy(e.local).applyMatrix4(t.cars[e.car]!.body.frame.now); p.at.y = t.spec.platform.top; e.within = false; e.spot = null; e.rides++; const a = this.alongPlatform(t, e.stop, p.at), at = this.aboutAt(t, e.stop, a + (this.random() < 0.5 ? -7 : 7)) ?? this.beside(t, e.stop, a, ABOUT); e.does = "off"; e.path = [this.beside(t, e.stop, a, ROW + 1.35), at]; e.t = e.stuck = 0; } }
    }
    else if (this.walk(p, e.path[0]!, dt, others, e, e.path.length > 1 ? 0.4 : 0.15)) { if (e.path.length > 1) e.path.shift(); else { e.does = "stand"; e.t = -(6 + this.random() * 30); e.face = this.toward(t, e.stop) + (this.random() - 0.5) * 1.5; } }
    if (dt > 0) { p.vel.set((p.at.x - x0) / dt, 0, (p.at.z - z0) / dt); /* Of their own: what carries them is not a walk. */ if (e.within) p.vel.set(0, 0, 0); } return true;
  }
  private near(t: Coaches, eye: THREE.Vector3): boolean { const n = t.line.near(eye.x, eye.z); return Math.hypot(n.off, Math.max(0, Math.abs(n.s - t.now.s) - t.plan.half)) < NEAR + 60; }
  /** Is anybody still to get off by the door somebody waits at? */ private leaving(e: Journey): boolean { return this.goes(e) || this.out.some((o) => o.train === e.train && o.does === "ride" && o.stop === e.stop && this.exit(e.train, o) === e.door); }
  /** The door they get off by: the nearest of their own car. */ private exit(t: Coaches, e: Journey): number { const n = t.spec.door.at.length, c = t.cars[e.car]!; let best = 0, least = Infinity; t.spec.door.at.forEach((z, d) => { const v = Math.abs(z - e.local.z); if (v < least) { least = v; best = c.first + (c.turned ? n - 1 - d : d); } }); return best; }
  private stay(e: Journey): void { const t = e.train, own = this.spots(t, t.cars[e.car]!).filter((s) => !s.sits && !this.out.some((o) => o !== e && o.train === t && o.car === e.car && o.spot === s)).sort((a, b) => Math.hypot(a.x - e.local.x, a.z - e.local.z) - Math.hypot(b.x - e.local.x, b.z - e.local.z))[0] ?? e.spot!; e.spot = own; e.does = "in"; e.path = throughCar(e.local, own, t.spec.door.at); e.t = e.stuck = 0; }

  private slow(p: Walker, dt: number): void { p.v += clamp(-p.v, -3.2 * dt, 0); }
  private turn(p: Walker, to: number, dt: number): void { p.turn += (clamp(wrap(to - p.yaw) * 3.2, -2.6, 2.6) - p.turn) * (1 - Math.exp(-9 * dt)); p.yaw += p.turn * dt; }
  /** How fast they go, and which way, to a place `d` off; held up by whoever is before them, for some seconds and then no longer. */
  private pace(p: Walker, d: number, off: number, dt: number, others: readonly { at: THREE.Vector3 }[], e: Journey): number { const turned = wrap(off - p.yaw); this.turn(p, off, dt); let v = Math.min(p.pace, d < 0.8 ? 0.8 : 9) * clamp(1.2 - Math.abs(turned) * 0.9, 0.1, 1); const x = Math.sin(off), z = Math.cos(off); if (e.stuck < 3 && others.some((o) => { if (o.at === p.at) return false; const a = o.at.x - p.at.x, b = o.at.z - p.at.z, on = a * x + b * z; return on > 0.04 && on < ROOM && Math.abs(a * z - b * x) < 0.32 && Math.abs(o.at.y - p.at.y) < 0.9; })) { v = 0; e.stuck += dt; } else e.stuck = Math.max(0, e.stuck - dt * 0.4); p.v += clamp(v - p.v, -3.2 * dt, 2.2 * dt); return Math.min(d, p.v * dt); }
  private walk(p: Walker, to: THREE.Vector3, dt: number, others: readonly { at: THREE.Vector3 }[], e: Journey, near: number): boolean { const dx = to.x - p.at.x, dz = to.z - p.at.z, d = Math.hypot(dx, dz); if (d < near) return true; const go = this.pace(p, d, Math.atan2(dx, dz), dt, others, e); p.at.x += (dx / d) * go; p.at.z += (dz / d) * go; p.at.y += (to.y - p.at.y) * (1 - Math.exp(-14 * dt)); return false; }
  /** The same in a car, along their path there. True at its end. */
  private inside(p: Walker, e: Journey, dt: number, others: readonly { at: THREE.Vector3 }[]): boolean {
    const f = e.train.cars[e.car]!.body.frame, to = e.path[0]; if (to) { const dx = to.x - e.local.x, dz = to.z - e.local.z, d = Math.hypot(dx, dz); if (d < (e.path.length > 1 ? 0.12 : 0.05)) e.path.shift(); else { const go = this.pace(p, d, Math.atan2(dx, dz) + f.yaw, dt, others, e); e.local.x += (dx / d) * go; e.local.z += (dz / d) * go; } } /* A step down on to the platform's height as they pass the sill. */ const out = clamp((Math.abs(e.local.x) - e.train.spec.half + 0.05) / 0.15, 0, 1); e.local.y = -out * (e.train.spec.y - e.train.spec.platform.top); p.at.copy(e.local).applyMatrix4(f.now); return e.path.length === 0;
  }
}
