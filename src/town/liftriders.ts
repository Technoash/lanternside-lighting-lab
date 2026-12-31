// Passers-by who use lifts. Somebody stands about on a landing, goes to its plate and presses (or sees it lit already
// and does not), waits before the doors, goes to the one whose lamp lights and stands to a side of it while whoever is
// in the car comes out, goes in, asks for a floor, rides facing the door, and gets out. Others come the other way: they
// begin in a car that stands shut, where nobody sees them, and ride to the floor the eye is on.
// What a lift does is town/liftworld.ts; where its doors, lamps and buttons are is asked of whoever draws it (`Halls`).
// How somebody looks as they walk and stand is the crowd's (town/crowd.ts); which of lift, stair and moving stair
// anybody takes is town/between.ts.
import * as THREE from "three";
import type { Going, Rides, Walker } from "./between.js";
import type { LiftWorld } from "./liftworld.js";
import { clear } from "./rise.js";
import type { Town } from "./town.js";
import type { LiftSpec } from "./types.js";
/** A lift, as much of it as this needs. */
export interface Cab { readonly spec: LiftSpec; readonly at: THREE.Vector3; /** Landings whose lamp is lit, and the way it shows. */ readonly soon: Map<number, number>; doorAt(stop: number, out: number, to?: THREE.Vector3): THREE.Vector3; /** The car's own metres to the world's, and back. */ out(p: readonly number[], to?: THREE.Vector3): THREE.Vector3; into(p: THREE.Vector3, to?: THREE.Vector3): THREE.Vector3 }
/** The lifts of a place. */
export interface Halls { readonly list: readonly Cab[]; readonly world: LiftWorld; waitAt(lift: string, stop: number, to?: THREE.Vector3, way?: number): THREE.Vector3 | null; plateAt(lift: string, stop: number, from: THREE.Vector3, to?: THREE.Vector3): { at: THREE.Vector3; yaw: number } | null; hail(lift: string, stop: number, to: number, by: string): string | null; choose(lift: string, to: number, by: string): boolean }
/**
 * What somebody is about. "stand": about on a landing. "plate": to its buttons. "wait": before the doors. "in": through
 * a doorway to their place in the car. "ride": in it. "out": through the doorway. "off": away from the doors.
 */
export interface Trip extends Going { does: "stand" | "plate" | "wait" | "in" | "ride" | "out" | "off"; /** Coming out, and out of the way of whoever goes in. */ clear?: boolean; /** The lift they came to, and the car they wait for or are in. */ home: Cab; cab: Cab | null; /** The floor they are on and the one they go to, as heights in the world. */ from: number; to: number; /** Where they walk to next: in the world, or (in and out) in the car's metres. */ path: THREE.Vector3[]; /** Where they stand in the car, in its metres. */ local: THREE.Vector3; /** Seconds in what they are doing; unseen; held up. */ t: number; unseen: number; stuck: number; /** Which of the places before the doors is theirs. */ slot: number; by: string; /** The landing told them a car. */ told: boolean; rides: number; face: number }
/** A car may have a door at each end. Which end opens at a stop: 0 its +z end, as every car has; 1 the other. */
export const sideAt = (spec: { stops: readonly { side?: 0 | 1 }[] }, k: number): 0 | 1 => spec.stops[k]?.side ?? 0;
/** The doorway that opens at a stop. Its own metres are the car's turned to it (+z out through it, +x to the right of whoever goes out): times `g` they are the car's. How far its middle is to that right, and how wide and high it is. */
export function gate(spec: Pick<LiftSpec, "door" | "stops">, k: number): { g: 1 | -1; x: number; w: number; h: number } { const d = spec.door; return sideAt(spec, k) ? { g: -1, x: d.back?.x ?? d.x ?? 0, w: d.back?.w ?? d.w, h: d.back?.h ?? d.h } : { g: 1, x: d.x ?? 0, w: d.w, h: d.h }; }
/** How far open a leaf is with the doors so far open at a stop: only the leaves of that stop's end move. */
export const slid = (leaf: { side?: 0 | 1 }, spec: { stops: readonly { side?: 0 | 1 }[] }, stop: number, door: number): number => ((leaf.side ?? 0) === sideAt(spec, stop) ? door : 0);
const clamp = THREE.MathUtils.clamp, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), P = new THREE.Vector3(), Q = new THREE.Vector3(), R = new THREE.Vector3();
/** How near a lift has to be for anybody to use it, metres; how long nobody has looked before somebody is taken away, seconds. */ const NEAR = 42, GONE = 3;

export class LiftRiders implements Rides {
  readonly kind = "lift" as const; alarm: (at: THREE.Vector3) => boolean = () => false; readonly out: Trip[] = [];
  private banks: Cab[][] | null = null; private readonly soon = new Map<Cab[], number>(); private readonly spots = new Map<string, THREE.Vector3[]>(); /** The doors of a landing, and how wide the ground before each is. */ private readonly fronts = new Map<string, { at: THREE.Vector3; half: number }[]>(); private seed = 7; private count = 0;
  constructor(private readonly town: Town, private readonly halls: Halls) {}
  private random(): number { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647; }
  /** Cars that answer one another, together. */
  private bank(c: Cab): Cab[] { this.banks ??= [...new Map(this.halls.list.map((l) => [l.spec.group ?? l.spec.id, this.halls.list.filter((o) => o === l || (l.spec.group && o.spec.group === l.spec.group))])).values()]; return this.banks.find((b) => b.includes(c)) ?? [c]; }
  private stopOf(c: Cab, y: number): number { return c.spec.stops.findIndex((s) => Math.abs(s.y + c.at.y - y) < 0.05); }
  private car(c: Cab) { return this.halls.world.cars.get(c.spec.id)!; }
  /** Could somebody there be looked at? `tall`: from how far above or below, which is far for whether anybody may be put there or taken away, and a floor's height for whether it is worth coming. */
  private seen(at: THREE.Vector3, eye: THREE.Vector3, look: THREE.Vector3, tall = 7): boolean { const x = at.x - eye.x, z = at.z - eye.z, d = Math.hypot(x, z); return d < 45 && Math.abs(at.y + 1 - eye.y) < tall && (d < 1.5 || (x * look.x + z * look.z) / d > -0.1); }
  /** Is the eye in this car? */
  /** Before a door that serves this floor, as far out as people wait and as wide as they stand aside: nobody else is to stand there. */
  landing(at: THREE.Vector3): boolean { for (const c of this.halls.list) { const k = c.spec.stops.findIndex((s) => Math.abs(s.y + c.at.y - at.y) < 0.6); if (k < 0) continue; const d = c.doorAt(k, 0, P), w = this.ways(c, k), x = at.x - d.x, z = at.z - d.z, out = x * w.ox + z * w.oz; if (out > -0.2 && out < 1.6 && Math.abs(x * w.rx + z * w.rz) < gate(c.spec, k).w / 2 + 0.6) return true; } return false; }
  private within(c: Cab, eye: THREE.Vector3): boolean { const l = c.into(eye, P); return Math.abs(l.x) < c.spec.car.w / 2 + 0.2 && Math.abs(l.z) < c.spec.car.d / 2 + 0.3 && l.y > -0.5 && l.y < c.spec.car.h + 0.5; }
  /** The way out of the door a car has at a stop, as a heading; and as a direction, with what is to the right of somebody who faces that door from the landing. */
  private yawOut(c: Cab, k: number): number { return c.spec.yaw + (sideAt(c.spec, k) ? Math.PI : 0); }
  private ways(c: Cab, k: number): { ox: number; oz: number; rx: number; rz: number } { const a = this.yawOut(c, k); return { ox: Math.sin(a), oz: Math.cos(a), rx: Math.cos(a), rz: -Math.sin(a) }; }
  /** Places to stand about on a landing: off to the sides of the doors and out from them, on floor that can be walked to from before them. */
  private about(home: Cab, y: number): THREE.Vector3[] {
    const key = `${home.spec.group ?? home.spec.id}:${y.toFixed(1)}`, had = this.spots.get(key); if (had) return had; const w = this.ways(home, this.stopOf(home, y)), doors = this.bank(home).filter((c) => this.stopOf(c, y) >= 0).map((c) => c.doorAt(this.stopOf(c, y), 1.6, new THREE.Vector3())), mid = doors.reduce((m, d) => m.addScaledVector(d, 1 / doors.length), new THREE.Vector3()), half = Math.max(...doors.map((d) => Math.abs((d.x - mid.x) * w.rx + (d.z - mid.z) * w.rz))) + 0.6, list: THREE.Vector3[] = [];
    for (const far of [1.6, 3, 4.4]) for (const side of [-1, 1, -0.5, 0.5]) { const across = side * (half + (Math.abs(side) < 1 ? -0.6 : 0.9 + far * 0.3)), at = new THREE.Vector3(mid.x + w.rx * across + w.ox * far, y, mid.z + w.rz * across + w.oz * far), dx = at.x - mid.x, dz = at.z - mid.z, d = Math.hypot(dx, dz), f = this.town.floor(at.x, at.z, y + 0.6, 1.2); if (f && Math.abs(f.y - y) < 0.12 && clear(this.town, mid, dx / d, dz / d, d + 0.3)) list.push(at); }
    if (!list.length) list.push(mid.clone().add(P.set(w.ox * 0.9, 0, w.oz * 0.9))); this.spots.set(key, list); return list;
  }
  /** Places to stand in a car, the row furthest from the door come in by first (`k`: the stop come in at). A car with a door at each end keeps them as far from one as from the other, so they are the same places whichever way it is come into. */
  private places(c: Cab, k: number): THREE.Vector3[] { const { w, d } = c.spec.car, g = gate(c.spec, k).g, edge = c.spec.stops.some((s) => s.side === 1) ? 0.4 : 0.32, nx = Math.max(1, Math.floor((w - 0.64) / 0.56) + 1), nz = Math.max(1, Math.floor((d - 0.8) / 0.56) + 1), list: THREE.Vector3[] = []; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const i_ = i % 2 ? nx - 1 - (i >> 1) : i >> 1; list.push(new THREE.Vector3(nx > 1 ? (i_ / (nx - 1) - 0.5) * (w - 0.64) : 0, 0, g * (nz > 1 ? -d / 2 + edge + (j / (nz - 1)) * (d - 0.8) : edge - 0.42))); } return list; }
  /** A place in a car that nobody of these has, or null: it takes no more than four of them, and leaves room for whoever else is in it. */
  private place(c: Cab, k: number): THREE.Vector3 | null { const all = this.places(c, k), taken = this.out.filter((e) => e.cab === c && (e.does === "in" || e.does === "ride")), most = Math.min(4, all.length, Math.max(1, Math.floor((c.spec.load?.persons ?? 8) * 0.6))); if (taken.length >= most || this.car(c).load >= (c.spec.load?.persons ?? 99)) return null; return all.find((s) => !taken.some((e) => e.local.distanceToSquared(s) < 0.04 || (e.does === "ride" && e.path[0] !== undefined && e.path[0].distanceToSquared(s) < 0.04))) ?? null; }
  private trip(home: Cab, from: number): Trip { return { on: true, does: "stand", home, cab: null, from, to: from, path: [], local: new THREE.Vector3(), t: 0, unseen: 0, stuck: 0, slot: 0, by: `crowd:${++this.count}`, told: false, rides: 0, face: this.yawOut(home, this.stopOf(home, from)) + Math.PI }; }
  /** Somebody who is nowhere is wanted here: puts them in a car that stands shut, or on a landing where nobody looks, or says there is no call for them. `spread`: anywhere on the landing, as when a place is first come to. */
  enter(p: Walker, eye: THREE.Vector3, look: THREE.Vector3, spread: boolean, random: () => number): Trip | null {
    if (!this.halls.list.length) return null; this.bank(this.halls.list[0]!);
    for (const bank of this.banks!) {
      const home = bank[0]!; /* Cars that carry goods and nobody: nobody is sent to them. */ if (bank.every((c) => c.spec.load?.persons === 0)) continue; if (Math.hypot(home.at.x - eye.x, home.at.z - eye.z) > NEAR || this.alarm(home.at) || (this.soon.get(bank) ?? 0) > 0 || this.out.filter((e) => bank.includes(e.home)).length >= (bank.length > 1 ? Math.min(5, bank.length + 1) : 2)) continue;
      // The floor the eye is on, or the nearest to it that these lifts have.
      const ys = [...new Set(bank.flatMap((c) => c.spec.stops.filter((s) => !s.key).map((s) => Math.round((s.y + c.at.y) * 20) / 20)))]; if (ys.length < 2) continue; const here = ys.reduce((a, b) => (Math.abs(b - (eye.y - 1.6)) < Math.abs(a - (eye.y - 1.6)) ? b : a));
      if (spread || random() < 0.45) { const from = bank.find((c) => this.stopOf(c, here) >= 0); if (from) { const list = this.about(from, here), at = list[Math.floor(random() * list.length)]!; if ((spread || !this.seen(at, eye, look)) && !this.out.some((e) => e.does === "stand" && e.path[0] === at)) { const e = this.trip(from, here); e.path = [at]; e.t = -(spread ? random() * 9 : 1 + random() * 3); p.at.copy(at); p.yaw = e.face = Math.atan2(from.at.x - at.x, from.at.z - at.z) + (random() - 0.5); return this.put(p, e, bank, spread, random); } } if (spread) continue; }
      // In a car that stands shut somewhere, to come to this floor (or, standing here, to open and let them out).
      for (const c of [...bank].sort(() => random() - 0.5)) { const car = this.car(c), k = this.stopOf(c, here), spot = this.place(c, car.stop); if (k < 0 || !spot || car.phase !== "shut" || car.to >= 0 || car.out || this.within(c, eye) || !this.seen(c.doorAt(k, 1, P), eye, look, 2.6)) continue;
        const e = this.trip(c, c.spec.stops[car.stop]!.y + c.at.y); e.does = "ride"; e.cab = c; e.to = here; e.local.copy(spot); c.out(spot.toArray(), p.at); p.yaw = this.yawOut(c, k); this.halls.choose(c.spec.id, k, e.by); return this.put(p, e, bank, false, random); }
    } return null;
  }
  private put(p: Walker, e: Trip, bank: Cab[], spread: boolean, random: () => number): Trip { p.v = 0; p.turn = 0; p.vel.set(0, 0, 0); e.slot = [0, 1, 2, 3, 4, 5].find((s) => !this.out.some((o) => bank.includes(o.home) && o.slot === s)) ?? 0; this.soon.set(bank, spread ? 0 : 2.5 + random() * 6); this.out.push(e); return e; }
  leave(e: Going): void { const i = this.out.indexOf(e as Trip); if (i >= 0) this.out.splice(i, 1); }
  /** Once a tick, before any of them. */
  tick(dt: number): void { for (const [b, s] of this.soon) if (s > 0) this.soon.set(b, s - dt); }
  /** The car of a landing that somebody going `way` may get into now or is about to: its doors are open there, or its lamp is lit, for their way or for either. */
  private lit(e: Trip, way: number): Cab | null { for (const c of this.bank(e.home)) { const k = this.stopOf(c, e.from), car = this.car(c); if (k < 0 || car.out) continue; const says = c.soon.get(k); if (says !== undefined ? !says || says === way : car.stop === k && car.to < 0 && (car.phase === "open" || car.phase === "opening") && (!car.next || car.next === way)) return c; } return null; }
  /** Moves somebody on. False once nobody looks and they are standing about, or shut in a car that goes where nobody is. */
  step(p: Walker, e_: Going, dt: number, others: readonly { at: THREE.Vector3 }[], eye: THREE.Vector3, look: THREE.Vector3): boolean {
    const e = e_ as Trip, x0 = p.at.x, z0 = p.at.z, alarm = this.alarm(e.home.at); e.t += dt; e.unseen = this.seen(p.at, eye, look) ? 0 : e.unseen + dt;
    if (e.does === "stand") { this.slow(p, dt); this.turn(p, e.face, dt); if (e.unseen > GONE) return false; if (e.t > 0 && !alarm && e.rides < 99) this.set(p, e); }
    else if (e.does === "plate") { if (alarm) this.away(p, e); else if (this.walk(p, e.path[0]!, dt, others, e, 0.1)) { this.turn(p, e.face, dt); if (Math.abs(wrap(e.face - p.yaw)) < 0.25 && (e.stuck += dt) > 0.5) this.press(e); } if (e.unseen > GONE * 2) return false; }
    else if (e.does === "wait") { if (alarm) this.away(p, e); else this.wait(p, e, dt, others); if (e.unseen > GONE * 3) return false; }
    else if (e.does === "in") { /* An alarm on the way in: whoever is not yet in turns back, whoever is in gets out with the rest. */ if (!alarm) this.board(p, e, dt, others); else if (e.cab!.into(p.at, P).z * gate(e.cab!.spec, this.stopOf(e.cab!, e.from)).g < e.cab!.spec.car.d / 2 - 0.05) this.stay(p, e); else this.away(p, e); }
    else if (e.does === "ride") { const c = e.cab!, car = this.car(c), k = this.stopOf(c, e.to); if (e.path.length) { const to = e.path[0]!, far = Math.hypot(to.x - e.local.x, to.z - e.local.z), go = Math.min(far, 0.5 * dt); if (far < 0.02) e.path = []; else { e.local.x += ((to.x - e.local.x) / far) * go; e.local.z += ((to.z - e.local.z) / far) * go; } } c.out(e.local.toArray(), p.at); this.slow(p, dt); this.turn(p, this.yawOut(c, k >= 0 ? k : car.stop), dt);
      // Shut in, and going where nobody will see the doors open: there is nobody to draw.
      if ((car.phase === "shut" || car.phase === "moving") && !this.within(c, eye) && (k < 0 || !this.seen(c.doorAt(k, 1, P), eye, look, 2.6)) && e.t > 1) return false;
      if ((car.phase === "open" || (car.phase === "opening" && car.door > 0.75)) && car.to < 0 && (car.stop === k || k < 0 || alarm || e.t > 150) && !this.out.some((o) => o.cab === c && o.does === "in")) { const d = c.spec.car.d / 2, { g, x } = gate(c.spec, car.stop), by = g * (x + clamp(g * e.local.x - x, -0.18, 0.18)); e.does = "out"; e.clear = false; e.from = c.spec.stops[car.stop]!.y + c.at.y; e.path = [new THREE.Vector3(by, 0, g * (d - 0.3)), new THREE.Vector3(by, 0, g * (d + 0.85))]; e.t = e.stuck = 0; } }
    else if (e.does === "out") { const c = e.cab!, car = this.car(c), k = this.stopOf(c, e.from); e.clear = c.into(p.at, P).z * gate(c.spec, k).g > c.spec.car.d / 2 + 0.3;
      // Still well inside and the doors are no longer open for them: they stay in, and ask for the doors again.
      if (c.into(p.at, P).z * gate(c.spec, k).g < c.spec.car.d / 2 - 0.14 && (car.stop !== k || car.to >= 0 || !(car.phase === "open" || (car.phase === "opening" && car.door > 0.7)))) { this.stay(p, e); e.to = e.from; if (car.stop === k && car.phase !== "moving") this.halls.choose(c.spec.id, k, e.by); }
      else if (this.walk(p, c.out([e.path[0]!.x, c.spec.stops[this.stopOf(c, e.from)]!.y - this.car(c).y, e.path[0]!.z], Q), dt, others, e, 0.3)) { e.path.shift(); if (!e.path.length) { e.cab = null; e.rides++; this.away(p, e); } } }
    else { if (this.walk(p, e.path[0]!, dt, others, e, 0.3)) { e.does = "stand"; e.t = -(alarm ? 20 : 4 + this.random() * 14); e.stuck = 0; e.face = p.yaw + (this.random() - 0.5) * 1.6; } if (e.unseen > GONE * 2) return false; }
    /* No time gone by: as fast as they were, not a speed that is no number. */ if (dt > 0) p.vel.set((p.at.x - x0) / dt, 0, (p.at.z - z0) / dt); return true;
  }
  /** Done standing about: somewhere to go, and to the plate for it, or straight to the doors if somebody has pressed already. */
  private set(p: Walker, e: Trip): void {
    const c = e.home, k = this.stopOf(c, e.from), all = c.spec.stops.map((s, i) => (i === k || s.key ? -1 : i)).filter((i) => i >= 0); if (k < 0 || !all.length) { e.rides = 99; return; } const to = all[Math.floor(this.random() * all.length)]!; e.to = c.spec.stops[to]!.y + c.at.y; e.told = false; e.cab = null; e.t = e.stuck = 0;
    const way = e.to > e.from ? 1 : -1, plate = this.halls.plateAt(c.spec.id, k, p.at, new THREE.Vector3()), keyed = c.spec.hall?.kind === "floors"; if (!plate || (!keyed && this.halls.world.called(c.spec.id, k, way))) { e.does = "wait"; return; } e.does = "plate"; e.path = [plate.at]; e.face = plate.yaw;
  }
  private press(e: Trip): void { const c = e.home, sent = this.halls.hail(c.spec.id, this.stopOf(c, e.from), this.stopOf(c, e.to), e.by); if (sent === null) { e.does = "stand"; e.t = -6; e.rides = 99; return; } e.cab = sent ? this.halls.list.find((l) => l.spec.id === sent) ?? null : null; e.told = e.cab !== null; e.does = "wait"; e.t = e.stuck = 0; }
  /** Away from the doors, to stand about. */
  private away(p: Walker, e: Trip): void { const list = this.about(e.home, e.from), free = list.filter((s) => !this.out.some((o) => o !== e && (o.does === "stand" || o.does === "off") && o.path[0] === s)), from = free.length ? free : list; e.does = "off"; e.cab = null; e.path = [from[Math.floor(this.random() * from.length)]!]; e.t = e.stuck = 0; void p; }
  /** Before the doors: in their own place before the middle of them, then to a side of the door whose lamp lights, and in when whoever is coming out has come out. */
  private wait(p: Walker, e: Trip, dt: number, others: readonly { at: THREE.Vector3 }[]): void {
    const home = e.home, k = this.stopOf(home, e.from), way = e.to > e.from ? 1 : -1, c = e.told ? e.cab : this.lit(e, way), w = c ? this.ways(c, this.stopOf(c, e.from)) : this.ways(home, k), to = Q;
    if (c) { const kc = this.stopOf(c, e.from), side = e.slot % 2 ? 1 : -1, /* Near the wall to either side of the door, and no further along it than the next door begins: the way out of the car and the way past are both free. */ across = side * (gate(c.spec, kc).w / 2 + 0.3 + 0.55 * ((e.slot >> 1) % 2)), back = 0.5 + (e.slot > 3 ? 0.5 : 0); c.doorAt(kc, back, to); to.x += w.rx * across; to.z += w.rz * across; e.face = Math.atan2(c.doorAt(kc, 0, R).x - to.x, R.z - to.z); }
    else if (this.halls.plateAt(home.spec.id, k, p.at, R)) { this.beside(e, home, k, R, w, to); e.face = this.yawOut(home, k) + Math.PI; }
    else { const mid = this.halls.waitAt(home.spec.id, k, to, way); if (!mid) { e.does = "stand"; e.rides = 99; return; } const across = ((e.slot % 4) - 1.5) * 0.62, back = 0.5 * (e.slot % 2) + (e.slot >> 2) * 0.6; to.x += w.rx * across + w.ox * back; to.z += w.rz * across + w.oz * back; e.face = this.yawOut(home, k) + Math.PI; }
    const d = Math.hypot(to.x - p.at.x, to.z - p.at.z); if (d > (p.v > 0.05 ? 0.12 : 0.45)) this.walk(p, to, dt, others, e, 0.12); else { this.slow(p, dt); this.turn(p, e.face, dt); }
    // Nothing has come and the button is out: somebody presses again.
    if (!c) { if (e.t > 8 && !e.told && !this.halls.world.called(home.spec.id, k, way) && this.halls.plateAt(home.spec.id, k, p.at, R)) { e.does = "plate"; e.path = [R.clone()]; e.face = this.halls.plateAt(home.spec.id, k, p.at, R)!.yaw; e.t = e.stuck = 0; } return; }
    const kc = this.stopOf(c, e.from), car = this.car(c), here = car.stop === kc && car.to < 0; if (e.told && !here && car.phase !== "moving" && e.t > 60) { e.told = false; e.cab = null; e.t = 9; return; }
    /* With the doors open they need not get to where they would have waited. */ if (!here || (d > 1.2 && (car.phase !== "open" || c.doorAt(kc, 0.3, R).distanceTo(p.at) > 3))) return; if (car.phase === "closing" && !this.out.some((o) => o.cab === c && o.does === "in")) { /* It is going without them: the button again. */ if ((e.stuck += dt) > 0.3) { this.halls.hail(home.spec.id, k, this.stopOf(home, e.to), e.by); e.stuck = 0; } return; }
    // Others out first, though nobody waits till the last of them has gone off; then in, to a place of their own, one close behind another. Meanwhile the doors are held.
    if (car.phase !== "open" && !(car.phase === "opening" && car.door > 0.8)) return; const { g, x, w: wide } = gate(c.spec, kc), dz = c.spec.car.d / 2; if (this.out.some((o) => o.cab === c && ((o.does === "ride" && this.stopOf(c, o.to) === kc) || (o.does === "out" && !o.clear)))) { this.halls.world.ask({ lift: c.spec.id, by: e.by, do: "open" }); return; } const spot = this.place(c, kc); if (!spot) return; const at = g * c.into(p.at, P).x - x, by = g * (x + clamp(at, 0.3 - wide / 2, wide / 2 - 0.3) * 0.8);
    this.halls.world.ask({ lift: c.spec.id, by: e.by, do: "open" }); e.cab = c; e.does = "in"; e.local.copy(spot); e.path = [...(Math.abs(at) > wide / 2 + 0.7 ? [new THREE.Vector3(by + g * Math.sign(at) * 0.35, 0, g * (dz + 0.6))] : []), new THREE.Vector3(by, 0, g * (dz + 0.28)), new THREE.Vector3(by, 0, g * (dz - 0.3)), spot.clone()]; e.t = e.stuck = 0; e.on = false;
  }
  /** Where somebody waits while no lamp is lit: by the plate, along the wall and half a metre off it, before no door. A landing is often a corridor, and whoever waits in its line holds up everybody who comes by. */
  private beside(e: Trip, home: Cab, k: number, plate: THREE.Vector3, w: { ox: number; oz: number; rx: number; rz: number }, to: THREE.Vector3): THREE.Vector3 {
    const key = `${home.spec.id}|${k}`; let doors = this.fronts.get(key); if (!doors) { doors = this.bank(home).map((c) => ({ c, k: this.stopOf(c, e.from) })).filter((x) => x.k >= 0).map((x) => ({ at: x.c.doorAt(x.k, 0, new THREE.Vector3()), half: gate(x.c.spec, x.k).w / 2 + 0.3 })); this.fronts.set(key, doors); }
    const own = home.doorAt(k, 0, P), sgn = (plate.x - own.x) * w.rx + (plate.z - own.z) * w.rz >= 0 ? 1 : -1, free = [0.55, 1.15, -0.55, 1.75, -1.15, 2.35].map((a) => a * sgn).filter((a) => { const x = plate.x + w.rx * a, z = plate.z + w.rz * a; return !doors!.some((d) => Math.abs((x - d.at.x) * w.rx + (z - d.at.z) * w.rz) < d.half); });
    const a = free.length ? free[e.slot % free.length]! : 0.55 * sgn, row = free.length ? Math.floor(e.slot / free.length) % 2 : e.slot % 2; return to.set(plate.x + w.rx * a + w.ox * 0.5 * row, plate.y, plate.z + w.rz * a + w.oz * 0.5 * row);
  }
  /** Through the doorway to their place; back to waiting if the doors shut before they are through. */
  private board(p: Walker, e: Trip, dt: number, others: readonly { at: THREE.Vector3 }[]): void {
    const c = e.cab!, car = this.car(c), k = this.stopOf(c, e.from), z = c.into(p.at, P).z * gate(c.spec, k).g - c.spec.car.d / 2, inside = z < -0.05, to = this.stopOf(c, e.to);
    if (!inside && (car.phase === "shut" || car.phase === "moving" || car.stop !== k)) { e.does = "wait"; e.cab = null; e.told = false; e.t = 9; return; }
    // The doors have begun to shut before they are at them: they stop short, and press again.
    if (z > 0.28 && car.phase !== "open" && !(car.phase === "opening" && car.door > 0.8)) { this.slow(p, dt); if (car.phase === "closing" && (e.stuck += dt) > 0.25) { this.halls.hail(e.home.spec.id, this.stopOf(e.home, e.from), this.stopOf(e.home, e.to), e.by); e.stuck = 0; } return; }
    if (inside && to >= 0 && !car.go[to] && car.stop === k) this.halls.choose(c.spec.id, to, e.by);
    if (inside && (car.phase === "shut" || car.phase === "moving" || car.stop !== k)) { this.stay(p, e); if (to < 0 || to === car.stop) e.to = e.from; return; }
    const next = e.path[0]!; if (!this.walk(p, c.out([next.x, c.spec.stops[k]!.y - car.y, next.z], Q), dt, others, e, e.path.length > 1 ? 0.3 : 0.1)) return; e.path.shift(); if (e.path.length) return;
    c.into(p.at, e.local); e.local.y = 0; e.does = "ride"; e.on = true; e.t = e.stuck = 0; if (to < 0 || to === car.stop) e.to = e.from;
  }
  /** In a car, and riding from now on, where they stand. */
  private stay(p: Walker, e: Trip): void { const c = e.cab!, w = c.spec.car.w / 2 - 0.25, d = c.spec.car.d / 2; /* Their own place is still theirs: they get to it as the car goes. */ const own = e.local.clone(), g = gate(c.spec, this.car(c).stop).g; c.into(p.at, e.local); e.local.set(clamp(e.local.x, -w, w), 0, g * clamp(g * e.local.z, 0.25 - d, d - 0.14)); e.does = "ride"; e.on = true; e.path = [own]; e.t = 2; e.stuck = 0; }
  private slow(p: Walker, dt: number): void { p.v += clamp(-p.v, -3.2 * dt, 0); }
  /** A step towards a place, round nobody: held up by whoever is in the way, for a few seconds and then no longer. True once there. */
  private walk(p: Walker, to: THREE.Vector3, dt: number, others: readonly { at: THREE.Vector3 }[], e: Trip, near: number): boolean {
    const dx = to.x - p.at.x, dz = to.z - p.at.z, d = Math.hypot(dx, dz); if (d < near) return true; const off = Math.atan2(dx, dz), turned = wrap(off - p.yaw); this.turn(p, off, dt);
    const in_ = e.does === "in"; let v = Math.min(in_ ? Math.max(p.pace, 1.15) : p.pace, d < 0.9 && !(in_ && e.path.length > 1) ? (in_ ? 0.45 + 0.9 * d : 0.75) : 9) * clamp(1.2 - Math.abs(turned) * (in_ ? 0.6 : 0.9), 0.1, 1); if (e.stuck < (in_ ? 1.2 : 4) && this.before(p, others, p.yaw, in_ ? 0.52 : 0.7)) { v = 0; e.stuck += dt; } else if (e.does !== "plate") e.stuck = Math.max(0, e.stuck - dt * 0.4);
    p.v += clamp(v - p.v, -3.2 * dt, (in_ ? 2.6 : 1.8) * dt); const go = Math.min(d, p.v * dt), heads = d < 0.7 ? off : p.yaw; p.at.x += Math.sin(heads) * go; p.at.z += Math.cos(heads) * go; const f = this.town.floor(p.at.x, p.at.z, p.at.y + 0.6, 1.3); if (f) p.at.y += (f.y - p.at.y) * (1 - Math.exp(-14 * dt)); return false;
  }
  private turn(p: Walker, to: number, dt: number): void { p.turn += (clamp(wrap(to - p.yaw) * 3.2, -2.4, 2.4) - p.turn) * (1 - Math.exp(-9 * dt)); p.yaw += p.turn * dt; }
  /** Whether somebody is in the way, so near. */
  private before(p: Walker, others: readonly { at: THREE.Vector3 }[], yaw: number, gap: number): boolean { const x = Math.sin(yaw), z = Math.cos(yaw); return others.some((o) => { if (o.at === p.at) return false; const a = o.at.x - p.at.x, b = o.at.z - p.at.z, on = a * x + b * z; return on > 0.04 && on < gap && Math.abs(a * z - b * x) < 0.34 && Math.abs(o.at.y - p.at.y) < 0.9; }); }
}
