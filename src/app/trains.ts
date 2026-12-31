// The trains of a world: their cars drawn, seen by the rays and stood in, their doors, their seats, their lamps. Where a
// train is and how far open its doors are is town/railrun.ts, which follows from the clock; what a floor that moves does
// with whoever is on it is town/frames.ts. A car is one floor; while its doors are shut a whole side of them is one shape.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { PANE_ROOM } from "../engine/gpu/craft.wgsl.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import { Frame, type Frames, type Rider } from "../town/frames.js";
import type { Person } from "../town/person.js";
import { Line, type Moved, placeOf, Rail, type RailPlan, leafAt, type Sees } from "../town/railrun.js";
import type { Mode, Town } from "../town/town.js";
import type { TrainSpec } from "../town/types.js";
import { type Pencil, pencil } from "./doors.js";
import type { Follow } from "./follow.js";
import type { Mountable } from "./mounts.js";
import type { Seated } from "./seated.js";
import { forward, sidelong } from "./seatview.js";
import { type Ears, TrainSound } from "./trainsound.js";

/** To where a train is drawn, told to the rays, and lit; how many of the lamps that move it may have at once, and how many while a lift has its own (agreed with whoever makes those). */ const SEEN = 700, TRACED = 150, LIT = 40, LAMPS = 6, FEWER = 3;
/** How near a free seat has to be to sit down on it. */ const REACH = 1.1;
/** Its glass, to an eye that is inside it. */ const ROOM = [PANE_ROOM, 0, 0];
/** What becomes of a player the train cannot stop for: "back" puts them on the nearest platform, unhurt; "none" leaves them to the train. A choice for whoever makes the game: change it here. */ export const RULES: { onTrack: "back" | "none" } = { onTrack: "back" };
const A = new THREE.Vector3(), B = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), BEFORE = new THREE.Matrix4(), UNDER = ["hop", "leap", "runjump", "fall"];
/** Something of it that moves as one. */
interface Mover { frame: Frame; meshes: THREE.Mesh[]; prev: THREE.IUniform<THREE.Matrix4>; placed: Placed | null; shown: boolean }
interface Seat { x: number; z: number; yaw: number }
interface Car { along: number; turned: boolean; body: Mover; /** Its doorways shut, on +x and on -x. */ sides: [Mover, Mover]; /** Two to a doorway, for whichever side opens. */ leaves: Mover[]; plate: Frame; seats: Seat[]; lamps: TrainSpec["kinds"][string]["lamps"]; first: number }

export class Train {
  readonly cars: Car[] = []; readonly line: Line; readonly rail: Rail; readonly plan: RailPlan; /** Where it is this tick. */ now: Moved = { s: 0, v: 0, a: 0 };
  constructor(readonly spec: TrainSpec, town: Town, frames: Frames, draw: Pencil) {
    this.plan = { id: spec.id, ...spec.run }; this.line = new Line(spec.line.start, spec.line.pieces); this.rail = new Rail(this.plan);
    const shape = (name: string) => { const s = town.shape(name); if (!s) throw new Error(`train ${spec.id}: the world has no shape called ${name}`); return s; }, hard = new Map<string, MeshBVH>(), solid = (name: string): MeshBVH => { let b = hard.get(name); if (!b) { const s = shape(name), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(s.positions, 3)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); hard.set(name, (b = new MeshBVH(g))); } return b; };
    const mover = (id: string, seen: string, way: string, parent: Frame | null): Mover => { const s = shape(seen), prev = { value: new THREE.Matrix4() }; return { frame: frames.add(new Frame(`train:${spec.id}:${id}`, solid(way), "metal", parent)), prev, placed: s.placed, shown: true, meshes: s.parts.map((p) => { const m = draw(p.geometry, p.mat, p.decal, prev); /* Its lamps are made to glow here: what moves carries no colour of a lamp in its corners. */ if (p.mat === "signage.face" && m.userData.pair) for (const x of Object.values(m.userData.pair as Record<Mode, THREE.MeshStandardMaterial>)) { x.emissive.setRGB(1, 0.96, 0.9); x.emissiveIntensity = 4; } return m; }) }; };
    spec.cars.forEach((c, k) => {
      const kind = spec.kinds[c.kind]!, body = mover(`${k}`, kind.body, kind.solid, null), side = (i: 0 | 1): Mover => { const m = mover(`${k}:side${i}`, spec.shut, spec.shut, body.frame); if (i) m.frame.local.makeRotationY(Math.PI); return m; };
      const plate = frames.add(new Frame(`train:${spec.id}:${k}:plate`, solid(spec.plate), "metal", body.frame)); plate.solid = false;
      this.cars.push({ along: c.along, turned: c.turned, body, sides: [side(0), side(1)], leaves: spec.door.at.flatMap((_, d) => [0, 1].map((h) => mover(`${k}:leaf${d}${h}`, spec.leaf, spec.leaf, body.frame))), plate, seats: kind.seats.map(([x, , z, yaw]) => ({ x: x!, z: z!, yaw: yaw! })), lamps: kind.lamps, first: k * spec.door.at.length });
    });
    this.pose(0);
  }
  /** Which doorway of the train, counted along the line, a car's own is. */ private doorOf(c: Car, d: number): number { const n = this.spec.door.at.length; return c.first + (c.turned ? n - 1 - d : d); }
  /** The side of a car that is at the platform: 1 for its own +x. */ private sideOf(c: Car): 1 | -1 { return (this.plan.stops[this.rail.state.stop]!.side * (c.turned ? -1 : 1)) as 1 | -1; }
  open(door: number, t: number): number { const r = this.rail.state; return r.does === "stand" ? leafAt(this.plan, r.leaves[door]!, t) : 0; }
  /** All of its frames, where the clock has them. */
  pose(t: number): void {
    const { door } = this.spec; this.now = placeOf(this.plan, this.rail.state, t);
    for (const c of this.cars) {
      const at = this.line.carried(this.now.s + c.along, this.spec.bogie), side = this.sideOf(c); c.body.frame.local.makeRotationY(at.yaw + (c.turned ? Math.PI : 0)).setPosition(at.x, this.spec.y, at.z);
      let any = false; door.at.forEach((z, d) => { const u = this.open(this.doorOf(c, d), t), e = u * u * (3 - 2 * u); any ||= u > 0; for (const h of [0, 1]) c.leaves[d * 2 + h]!.frame.local.makeTranslation(side * door.x, 0, z + (h ? 1 : -1) * (door.w / 4 + (e * door.w) / 2)); });
      for (const i of [0, 1] as const) { const m = c.sides[i]!; m.shown = m.frame.solid = !(any && side === (i ? -1 : 1)); } for (const l of c.leaves) l.shown = l.frame.solid = any; c.plate.solid = any; if (any) c.plate.local.makeRotationY(side > 0 ? 0 : Math.PI);
    }
  }
  get movers(): Mover[] { return this.cars.flatMap((c) => [c.body, ...c.sides, ...c.leaves]); }
  /** Which car somebody is in; `was`: by where the floors were a tick ago, for a body they have not yet taken along. */
  within(p: THREE.Vector3, was = false): Car | null { for (const c of this.cars) { if (was) A.copy(p).applyMatrix4(BEFORE.copy(c.body.frame.was).invert()); else c.body.frame.into(p, A); if (Math.abs(A.x) < this.spec.half && Math.abs(A.z) < this.spec.long / 2 + 0.5 && A.y > -0.4 && A.y < 2.2) return c; } return null; }
  /** Somebody down on the track: how far along it. Null for anybody else, on a platform's edge or in the train too. */
  onTrack(p: THREE.Vector3): number | null { const y = p.y - (this.spec.y - this.spec.floor); if (y < -1 || y > this.spec.floor * 0.6) return null; const n = this.line.near(p.x, p.z); return Math.abs(n.off) < this.spec.half + 0.25 && n.s > -20 && n.s < this.line.long + 20 ? n.s : null; }
  /** Is somebody in a doorway, near enough for a leaf to meet them? */
  inDoor(door: number, bodies: readonly THREE.Vector3[]): boolean { const n = this.spec.door.at.length, c = this.cars[Math.floor(door / n)]!, d = door % n, z = this.spec.door.at[c.turned ? n - 1 - d : d]!, side = this.sideOf(c); for (const b of bodies) { c.body.frame.into(b, B); if (Math.abs(B.z - z) < this.spec.door.w / 2 + 0.1 && side * B.x > this.spec.door.x - 0.3 && side * B.x < this.spec.door.x + 0.32 && B.y > -0.4 && B.y < 1.9) return true; } return false; }
  /** On the platform by a place on the track, well back from its edge. */
  safe(s: number): { at: THREE.Vector3; yaw: number } { const P = this.spec.platform, q = this.plan.stops.reduce((a, b) => (Math.abs(b.s - s) < Math.abs(a.s - s) ? b : a)), on = Math.min(q.s + P.half - 2, Math.max(q.s - P.half + 2, s)), l = this.line.at(on), off = q.side * (P.near + 1.6); return { at: new THREE.Vector3(l.x + Math.cos(l.yaw) * off, P.top, l.z - Math.sin(l.yaw) * off), yaw: l.yaw - (q.side * Math.PI) / 2 }; }
}

export class Trains implements Mountable {
  /** Among what one key does it is something to sit down on, as a lift's button is to press. */ readonly what = "lift"; readonly list: Train[] = []; readonly root = new THREE.Group(); readonly glass = new THREE.Group(); time = 0; say: (t: string) => void = () => {}; private said = "";
  constructor(viewer: Viewer, private readonly town: Town, frames: Frames, specs: readonly TrainSpec[], private readonly sat: Seated) { sat.looks = (dt, p, cam, follow) => this.look(dt, p, cam, follow); this.root.matrixAutoUpdate = this.glass.matrixAutoUpdate = false; const draw = pencil(viewer, this.root, this.glass); for (const s of specs) { try { this.list.push(new Train(s, town, frames, draw)); } catch (e) { console.error(e); } } }
  /** What its trains are heard through, once there is something; and the switch for all their sounds. */ listen: () => Ears | null = () => null; sounds = true; private readonly voices: TrainSound[] = [];
  setMode(mode: Mode): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = (o.userData.pair as Record<Mode, THREE.Material>)[mode]; }); }
  /** Once a tick, before the floors settle and anybody walks. `walks`: the feet of the camera that walks with nobody seen, if it does; `back`: puts it somewhere. */
  step(dt: number, people: readonly Person[], bodies: readonly THREE.Vector3[], walks: THREE.Vector3 | null, back: (at: THREE.Vector3, yaw: number) => void): void {
    this.time += dt; const all = walks ? [...bodies, walks] : bodies;
    for (const t of this.list) {
      const down = all.map((b) => t.onTrack(b)).filter((s): s is number => s !== null), sees: Sees = { inDoor: (d) => t.inDoor(d, all), ahead: (way, nose) => down.reduce((m, s) => { const gap = (s - nose) * way; return gap > -0.5 && gap < m ? gap : m; }, Infinity) };
      if (dt > 0) t.rail.step(this.time, sees); t.pose(this.time); if (RULES.onTrack !== "back" || Math.abs(t.now.v) < 0.05) continue;
      // Too near for any brake: back up on to the platform, unhurt.
      const near = (p: THREE.Vector3): number | null => { const s = t.onTrack(p); return s !== null && Math.abs(s - t.now.s) < t.plan.half + 0.7 + Math.abs(t.now.v) * dt ? s : null; }; for (const p of people) { const s = p.walker.act === "climb" ? null : near(p.at); if (s !== null) { const q = t.safe(s); p.place(q.at, q.yaw); this.say("Too close: you are back on the platform."); } } const s = walks && near(walks); if (typeof s === "number") { const q = t.safe(s); back(q.at, q.yaw); }
    }
  }
  /** Asked when the floors have moved and nobody has yet been taken along. Somebody who sits in a car, or is in the air in one, is still that car's: their feet are on no floor, and it takes them along all the same. */
  keeps(p: Person, r: Rider): boolean { const sits = this.sat.holds(p); if (!sits && !(p.walker.act && UNDER.includes(p.walker.act))) return false; for (const t of this.list) { const c = t.within(p.walker.at, true); if (c) { r.frame = c.body.frame; return true; } } return false; }
  /** After the frames have settled: what is drawn goes where they are. */
  after(eye: THREE.Vector3, first = false): void { this.list.forEach((t, k) => { const v = (this.voices[k] ??= new TrainSound(t)); v.on = this.sounds; v.step(this.listen(), this.time, eye); }); for (const t of this.list) { /* Seen from in it, its glass mirrors the car. */ const inside = t.within(eye) !== null; for (const m of t.movers) { const e = m.frame.now, on = m.shown && A.setFromMatrixPosition(e).distanceTo(eye) < SEEN; m.prev.value.copy(first ? e : m.frame.was); for (const x of m.meshes) { x.visible = on; if (!x.userData.pair) x.userData.pane = inside ? ROOM : undefined; x.matrixWorld.copy(e); x.matrix.copy(e); } } } }
  instances(eye: THREE.Vector3): Instance[] { const out: Instance[] = []; for (const t of this.list) for (const c of t.cars) { if (A.setFromMatrixPosition(c.body.frame.now).distanceTo(eye) > TRACED) continue; for (const m of [c.body, ...c.sides, ...c.leaves]) if (m.shown && m.placed) out.push({ structure: m.placed, matrix: m.frame.now }); } return out; }
  /** What its lamps throw: four in the car the eye is in or nearest, one in each of two more; fewer while others need theirs. */
  beams(eye: THREE.Vector3, others = 0): DynamicLight[] {
    const most = others ? FEWER : LAMPS, near = this.list.flatMap((t) => t.cars).map((c) => { c.body.frame.into(eye, A); return { c, d: Math.hypot(A.x, A.y, Math.max(0, Math.abs(A.z) - 10)) }; }).filter((x) => x.d < LIT).sort((a, b) => a.d - b.d); let left = most; const out: DynamicLight[] = [];
    near.slice(0, 3).forEach(({ c }, i) => { const n = Math.min(left, i ? 1 : others ? 2 : 4); if (n <= 0) return; left -= n; const k = c.lamps.length / n; for (let j = 0; j < n; j++) { const a = c.lamps[Math.floor((j + 0.5) * k)]!, z = n === 1 ? 0 : c.lamps.slice(j * k, (j + 1) * k).reduce((s, l) => s + l.at[2]!, 0) / k; out.push({ position: new THREE.Vector3(a.at[0]!, a.at[1]!, z).applyMatrix4(c.body.frame.now), direction: DOWN, colour: new THREE.Color().setRGB(a.colour[0]!, a.colour[1]!, a.colour[2]!), power: a.power * k, cone: 0, reach: 12 }); } }); return out;
  }

  /** The nearest free seat to somebody in a car. */
  private seat(p: Person): { t: Train; c: Car; s: Seat; d: number } | null { let best: { t: Train; c: Car; s: Seat; d: number } | null = null; for (const t of this.list) { const c = t.within(p.at); if (!c) continue; const at = c.body.frame.into(p.at, new THREE.Vector3()); for (const s of c.seats) { const d = Math.hypot(s.x - at.x, s.z - at.z); if (d < REACH && (!best || d < best.d) && !this.taken(c, s, p)) best = { t, c, s, d }; } } return best; }
  /** Two players, and later the street's people. */ private readonly who = new Map<Person, { c: Car; s: Seat }>(); private taken(c: Car, s: Seat, p: Person): boolean { for (const [q, o] of this.who) if (q !== p && o.c === c && o.s === s && this.sat.holds(q)) return true; return false; }
  /** The camera of whoever sits: about their head, where the seat is now, and the player's to turn. */ private readonly sits = { at: new THREE.Vector3(), goal: new THREE.Vector3(), vel: new THREE.Vector3(), tall: 1.12 }; /** Who it was last for, and how far it has moved up past what stood before it. */ private seen: Seat | null = null; private up = 0;
  private look(dt: number, p: Person, cam: THREE.PerspectiveCamera, follow: Follow): void { const o = this.who.get(p); if (!o) return; this.sits.goal.copy(this.sits.at.set(o.s.x, 0, o.s.z).applyMatrix4(o.c.body.frame.now)); /* Sat down since on something that is no train's. */ if (this.sits.at.distanceTo(p.at) > 1.5) { this.who.delete(p); this.seen = null; return; } const f = o.c.body.frame, car = f.shape!, head = f.into(A.copy(this.sits.at).setY(this.sits.at.y + this.sits.tall), new THREE.Vector3()), fresh = this.seen !== o.s; if (fresh) { this.seen = o.s; follow.behind(o.s.yaw + f.yaw + sidelong(car, head, o.s.yaw)); } follow.step(dt, cam, this.sits, this.town);
    /* A pole or a pane right before it: up past that, and back again without hurry. */ const eye = f.into(cam.position, new THREE.Vector3()), way = cam.getWorldDirection(new THREE.Vector3()).transformDirection(BEFORE.copy(f.now).invert()), to = forward(car, eye, way, eye.distanceTo(head) - 0.55); this.up = fresh ? to : this.up + (to - this.up) * (1 - Math.exp(-Math.min(dt, 0.1) * (Math.abs(to) > Math.abs(this.up) ? 22 : 3))); cam.position.addScaledVector(cam.getWorldDirection(A), this.up);
  }
  holds(): boolean { return false; } gap(p: Person): number { return this.sat.holds(p) ? Infinity : (this.seat(p)?.d ?? Infinity); }
  key(p: Person): boolean { const q = this.seat(p); if (!q) return false; const f = q.c.body.frame; this.who.set(p, q); this.seen = null; this.sat.sit(p.sex === "m" ? 1 : 0, p, new THREE.Vector3(q.s.x, 0, q.s.z).applyMatrix4(f.now), q.t.spec.seat, q.s.yaw + f.yaw, { lean: 0.12, ahead: 0.44 }); return true; }
  words(): string { return "Sit down"; }
  tell(p: Person): void { const w = this.gap(p) < Infinity ? "E sits down (Y on a controller). Walk to get up." : ""; if (w === this.said) return; this.said = w; if (w) this.say(w); }
  act(): boolean { return false; } button(): boolean { return false; } leave(): void {}
}
