// The bicycles in the town: drawn, seen by the rays, lit at night and handed to whoever gets on. How one goes is in
// town/cycle.ts, and what its rider does in town/ride.ts.
import * as THREE from "three";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { pack565 } from "../engine/rays/format.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { chain, clipParts, DIM, makeBike, PARTS, PHASES, seatAt, type BikeModel, type BikePart, type PartName } from "../town/bicycle.js";
import type { Air, Ask, Terrain } from "../town/cycle.js";
import { CLASS, specOf } from "../town/materials.js";
import type { Person } from "../town/person.js";
import { Ride } from "../town/ride.js";
import { tyreOf, type Tyre } from "../town/surfaces.js";
import type { Block, Mode, Town } from "../town/town.js";
import type { Follow } from "./follow.js";
import type { Hands, Mountable } from "./mounts.js";
interface Mover { part: PartName; group: THREE.Group; prev: THREE.IUniform<THREE.Matrix4>; meshes: THREE.Mesh[] }
const /** Clicks a turn of the free wheel. */ PAWLS = 18, TAU = Math.PI * 2, DOWN = new THREE.Vector3(0, -1, 0), X = new THREE.Vector3(1, 0, 0), M = new THREE.Matrix4(), S = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), smooth = THREE.MathUtils.smoothstep;
const folded = (to: readonly [number, number, number]): THREE.Quaternion => new THREE.Quaternion().setFromUnitVectors(DOWN, new THREE.Vector3(...to).sub(new THREE.Vector3(...DIM.stand.at)).normalize()), LEG = [folded(DIM.stand.up), folded(DIM.stand.down)] as const;
/** The chain by gear and by how far along it is: made when first wanted, and shared. */
const chains = new Map<number, BikePart[]>(), chainOf = (gear: number, phase: number): BikePart[] => { const k = gear * PHASES + phase; let c = chains.get(k); if (!c) { chains.set(k, (c = chain(gear, phase))); } return c; };

export class Bike implements Block {
  readonly root = new THREE.Group(); readonly ride = new Ride(); /** What of it is in the way: hardly wider than somebody's hips. */ readonly boxes: [number[], number[]][] = [[[-0.14, 0, -0.80], [0.14, 0.96, 0.98]]]; readonly thin = true; lit = 0; private readonly movers: Mover[] = []; private readonly links: THREE.Mesh[] = []; private readonly lens: { m: THREE.MeshStandardMaterial; front: boolean }[] = []; /** Times the bell has been rung, and the stand knocked: for sound. */ rings = 0; knocks = 0;
  readonly terrain: Terrain; private readonly clip: Mover;
  constructor(viewer: Viewer, model: BikeModel, private readonly placed: Record<PartName, Placed>, readonly paint: THREE.Color, private readonly town: Town) {
    const own = (part: PartName, list: BikePart[]): Mover => {
      const group = new THREE.Group(), prev = { value: new THREE.Matrix4() }; group.matrixAutoUpdate = false; this.root.add(group); const meshes = list.map((p) => {
        const s = specOf(p.mat), make = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: s.class === CLASS.painted ? paint : new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0 }, null, viewer.surface); if (p.mat === "bike.lamp") this.lens.push({ m, front: part === "steer" }); return m; }, pair = { rays: make(), maps: make() }; patchGbuffer(pair.rays, viewer.surface, prev);
        const mesh = new THREE.Mesh(p.geometry, pair.rays); mesh.userData.pair = pair; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = false; group.add(mesh); return mesh; }); const m = { part, group, prev, meshes }; this.movers.push(m); return m;
    };
    for (const part of PARTS) { own(part, model.parts[part]); if (part === "pedal") own(part, model.parts.pedal); } this.links.push(...own("frame", chainOf(3, 0)).meshes); /** For a skirt. */ this.clip = own("frame", clipParts()); this.clip.group.visible = false; this.root.matrixAutoUpdate = false;
    const at = new THREE.Vector3(), knocked: Block = { root: { position: at, visible: true } as THREE.Object3D, heading: 0, speed: 0, boxes: this.boxes }; Object.defineProperty(knocked, "own", { get: () => this.own });
    this.terrain = { floor: (x, z, from, reach) => town.floor(x, z, from, reach), knock: (p, yaw) => { at.copy(p); knocked.heading = yaw; knocked.self = this; return town.knock(knocked); }, ahead: (o, d, reach) => town.block(o, d, reach, false, this.own) };
  }
  get heading(): number { return this.ride.cycle.yaw; } get speed(): number { return this.ride.cycle.speed; } /** Whoever has hold of it does not bump into it. */ get own(): Person | null { return this.ride.who; } /** What it is on, for its sound. */ get on(): Tyre { return tyreOf(this.ride.cycle.made); }
  /** For the ear, asked every frame. */ get at(): THREE.Vector3 { return this.ride.cycle.at; } get pedal(): number { return Math.max(0, this.ride.cycle.cadence / 60); } get coast(): number { const c = this.ride.cycle; return c.free ? Math.max(0, PAWLS * (Math.abs(c.speed) / (TAU * DIM.wheel) - (this.pedal * DIM.ring) / DIM.sprockets[c.gear]!)) : 0; } get effort(): number { return this.ride.cycle.effort; } get brake(): number { return this.ride.cycle.brake; } get skid(): number { return this.ride.cycle.skid; }
  setMode(mode: Mode): void { for (const m of this.movers) for (const x of m.meshes) x.material = (x.userData.pair as Record<Mode, THREE.Material>)[mode]; }
  place(at: THREE.Vector3, yaw: number): void { this.ride.place(at, yaw, this.terrain); this.pose(0, false); this.commit(true); }
  /** Lamps come on by themselves, but only with somebody there. */
  pose(dt: number, dark: boolean): void {
    const r = this.ride, c = r.cycle, on = dark && r.phase !== "parked" && r.phase !== "coming"; this.lit = THREE.MathUtils.clamp(this.lit + (on ? dt : -dt) / 0.4, 0, 1); for (const { m, front } of this.lens) { if (front) m.emissive.setRGB(1, 0.92, 0.78); else m.emissive.setRGB(1, 0.03, 0.02); m.emissiveIntensity = this.lit * (front ? 9 : /* Brighter as it brakes. */ 2.6 + 3 * c.brake); }
    this.root.position.copy(c.at); let k = 0; for (const m of this.movers) { const g = m.group.matrix, spin = (x: number, y: number, z: number, a: number, base = r.frame): void => { g.copy(base).multiply(M.makeRotationX(a).setPosition(x, y, z)); };
      if (m === this.clip) continue; if (m.part === "frame") g.copy(r.frame); else if (m.part === "steer") g.copy(r.bars); else if (m.part === "front") spin(0, DIM.wheel, DIM.front, c.roll[1], r.bars); else if (m.part === "rear") spin(0, DIM.wheel, DIM.rear, c.roll[0]); else if (m.part === "cogs") spin(0, DIM.wheel, DIM.rear, c.roll[0]); else if (m.part === "crank") spin(0, DIM.bottom, 0, c.crank); else if (m.part === "saddle") g.copy(r.frame).multiply(M.makeTranslation(seatAt(r.seat.x, S)));
      else if (m.part === "stand") g.copy(r.frame).multiply(M.compose(S.fromArray(DIM.stand.at as unknown as number[]), Q.copy(LEG[0]).slerp(LEG[1], r.stand.u), ONE)); else { const side = k++, a = c.crank + (side ? 0 : Math.PI); spin(side ? -DIM.pedal : DIM.pedal, DIM.bottom - DIM.crank * Math.sin(a), DIM.crank * Math.cos(a), r.pedal[side]!); } }
    const u = ((((c.crank / TAU) * DIM.ring) / 2) % 1 + 1) % 1, link = chainOf(c.gear, Math.floor(u * PHASES) % PHASES); this.links.forEach((m, i) => { m.geometry = link[i]!.geometry; });
  }
  /** Where everything was, then where it is: the motion buffer is the difference. */
  commit(first: boolean): void { for (const m of this.movers) { if (m === this.clip) continue; m.prev.value.copy(m.group.matrixWorld); m.group.matrixWorld.copy(m.group.matrix); for (const x of m.meshes) x.matrixWorld.copy(m.group.matrix); if (first) m.prev.value.copy(m.group.matrixWorld); } }
  /** The clip on a rider's skirt goes where the cloth has got to, once that is known. */
  clasp(): void { const { group: g, prev, meshes } = this.clip, p = this.ride.who, was = g.visible; g.visible = !!p?.clipped; if (!g.visible) return; prev.value.copy(was ? g.matrixWorld : p!.clip); g.matrixWorld.copy(p!.clip); for (const x of meshes) x.matrixWorld.copy(p!.clip); }
  instances(): Instance[] { const colour = pack565(this.paint.r, this.paint.g, this.paint.b); return this.movers.filter((m) => m.meshes[0] !== this.links[0] && m !== this.clip).map((m) => ({ structure: this.placed[m.part], matrix: m.group.matrixWorld, colour })); }
  beams(): DynamicLight[] { if (this.lit < 0.02) return []; const b = this.ride.bars; return [{ position: new THREE.Vector3(0, 0.782, 0.545).applyMatrix4(b), direction: new THREE.Vector3(0, -0.13, 1).transformDirection(b), colour: new THREE.Color(1, 0.92, 0.78), power: 26 * this.lit, cone: 0.86 }]; }
}
/** From how far one is walked up to. */ const REACH = 4.6;
export class Bikes implements Mountable {
  readonly what = "bike"; holds(p: Person): boolean { return this.of(p) !== undefined; } gap(p: Person): number { const b = this.near(p); return b ? Math.max(0, b.ride.cycle.at.distanceTo(p.at) - 0.6) : Infinity; } words(p: Person): string { const r = this.of(p)?.ride; return !r ? "Get on the bicycle" : r.phase === "coming" ? "Leave the bicycle" : r.riding ? "Get off the bicycle" : "Stand it here"; } tell(): void { this.hint("near", "E gets on the bicycle (Y on a controller)."); }
  readonly list: Bike[] = []; /** Something worth telling the player. */ say: (t: string) => void = () => {}; private told = new Set<string>(); private readonly down = new Set<string>(); private asked: { ask: Ask; look: number; walk: THREE.Vector3; who: Person } | null = null; private readonly goal = new THREE.Vector3(); private readonly vel = new THREE.Vector3(); private far = 0; onFoot: (p: Person, at: THREE.Vector3) => void = () => {};
  constructor(private readonly viewer: Viewer, private readonly town: Town) {
    const model = makeBike(), placed = {} as Record<PartName, Placed>; for (const n of PARTS) placed[n] = viewer.rays.place(model.rays[n].structure, model.rays[n].quant)!;
    for (const c of [[0.030, 0.135, 0.120], [0.42, 0.115, 0.045]] as const) { const b = new Bike(viewer, model, placed, new THREE.Color().setRGB(c[0], c[1], c[2]), town); b.root.visible = false; b.ride.onTouch = (what, at) => { if (what === "stand") b.knocks++; else if (what === "foot" && b.own) this.onFoot(b.own, at); }; this.list.push(b); }
  }
  /** The one somebody has hold of. */ of(p: Person | undefined): Bike | undefined { return p && this.list.find((b) => b.ride.who === p); }
  /** How much water it stands in. */ private deep(b: Bike): number { const { at } = b.ride.cycle; return Math.max(0, (this.town.waters?.level(at.x, at.z) ?? -1e9) - at.y); }
  private near(p: Person, d = REACH): Bike | undefined { let best: Bike | undefined; for (const b of this.list) { const l = b.ride.cycle.at.distanceTo(p.at); if (b.root.visible && !b.ride.who && l < d && this.deep(b) < 0.5) { best = b; d = l; } } return best; }
  private hint(k: string, t: string): void { if (this.told.has(k)) return; this.told.add(k); this.say(t); }
  /** Get on, get off, or let go of it. False when there is none here to do that with. */
  key(p: Person | undefined): boolean { if (!p) return false; const b = this.of(p); if (b) { if (b.ride.phase === "ride") this.hint("off", "Walk to wheel it along. The same key again stands it there; Space or A gets back on."); b.ride.key(); return true; } const n = this.near(p); if (!n || p.walker.act) return false; n.ride.take(p, true); this.hint("on", "W to pedal, S to brake, A and D to steer, Shift to stand on the pedals, B for the bell."); return true; }
  /** A controller's button, if it means something to somebody on a bicycle. */
  button(p: Person | undefined, b: string): boolean { const mine = this.of(p); if (!mine) return false; if (b === "b") { this.ring(mine); return true; } return b === "lt" || b === "a"; }
  ring(b: Bike): void { if (b.ride.riding) b.rings++; }
  /** The player's hands, once a frame, before anything moves. True while they are a rider's. */
  act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean {
    const once = (k: string, on: boolean): boolean => { const was = this.down.has(k); if (on) this.down.add(k); else this.down.delete(k); return on && !was; }; const bell = once("b", h.keys.has("KeyB")), space = once("s", h.space), b = this.of(p); if (!b) return false; const r = b.ride, c = r.cycle; if (bell) this.ring(b); if (r.phase === "coming" && h.want.lengthSq() > 0.02) { r.key(); return false; } if (space) r.mount();
    const riding = r.riding; this.asked = { ask: { go: Math.min(1, Math.max(0, h.go) + h.rt), back: Math.min(1, Math.max(0, -h.go) + h.lt), turn: -h.side, hard: h.space && r.phase === "ride", stand: h.fast }, look: h.yaw + Math.PI - c.yaw, walk: h.want, who: p };
    // Low and close when it is slow, higher and farther back when it is fast.
    const v = Math.abs(c.speed), quick = smooth(v, 2, 7), to = riding ? 0.15 + 1.15 * quick : 0.1; this.far += (to - this.far) * (1 - Math.exp(-1.8 * dt)); this.goal.copy(riding ? c.at : p.walker.goal); this.vel.set(Math.sin(c.yaw) * c.speed, 0, Math.cos(c.yaw) * c.speed); if (!riding) this.vel.copy(p.walker.vel); follow.step(dt, cam, { at: riding ? c.at : p.at, goal: this.goal, vel: this.vel, tall: riding ? 1.30 + 0.16 * quick : 1.42, far: this.far, swing: riding ? 2.4 : 1 }, this.town); return true;
  }
  step(dt: number, air: Air, dark: boolean, first: boolean): void {
    for (const b of this.list) { if (!b.root.visible) continue; const a = this.asked?.who === b.ride.who ? this.asked : null; b.ride.flood(this.deep(b), dt); b.ride.step(dt, a?.ask ?? NONE, air, b.terrain, a?.look ?? 0, a?.walk); b.pose(dt, dark); b.commit(first); } this.asked = null;
  }
  /** Somebody is about to be somewhere else: they let go. */
  leave(p: Person): void { const b = this.of(p); if (b) b.place(b.ride.cycle.at.clone(), b.ride.cycle.yaw); }
  /** Bring one to somebody who asks for it, and they get on. False where there is no room to stand one. */
  fetch(p: Person): boolean { if (this.of(p)) return true; const free = this.list.filter((b) => !b.ride.who).sort((x, y) => y.ride.cycle.at.distanceTo(p.at) - x.ride.cycle.at.distanceTo(p.at))[0]; const b = this.near(p) ?? (free && this.standBy(p.at, p.yaw, free, 2) ? free : undefined); if (!b) return false; b.ride.take(p, true); return true; }
  /** Stand one near a place, on the level, with room round it. */
  standBy(p: THREE.Vector3, yaw: number, b: Bike, least = 3.4): boolean {
    const { town } = this, o = new THREE.Vector3(), d = new THREE.Vector3(), at = new THREE.Vector3(); /* Off the road if there is anywhere else: one left in the lane stops the car dead, unseen behind its bonnet. */ for (const road of [false, true]) for (let r = least; r < least + 5; r += 0.5) for (let i = 0; i < 18; i++) { const a = yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (TAU / 18), x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r, on = town.floor(x, z, p.y + 0.5, 1), y = on?.y; if (y === undefined || Math.abs(y - p.y) > 0.3 || (!road && tyreOf(on!.mat).startsWith("asphalt"))) continue; for (const turn of [Math.PI / 2, 0.8, -0.8, 0]) { const h = yaw + turn, s = Math.sin(h), c = Math.cos(h), level = [[0, 0.7], [0, -0.5], [0.4, 0], [0.6, -0.4], [-0.4, 0]].every(([u, v]) => Math.abs((town.floor(x + c * u! + s * v!, z - s * u! + c * v!, y + 0.5, 1.2)?.y ?? 99) - y) < 0.035); if (!level) continue; /* Nor at the edge of a drop: a platform's is where people wait. */ if (!noDrop(town, x, y, z)) continue; at.set(x, y, z); if (b.terrain.knock(at, h)) continue; let free = true; for (const up of [0.4, 1.0]) for (let j = 0; j < 10 && free; j++) free = !town.block(o.set(x, y + up, z), d.set(Math.sin((j / 10) * TAU), 0, Math.cos((j / 10) * TAU)), 1.15, false, p); /* Facing somewhere to ride off to. */ for (const up of [0.45, 1.0]) for (const side of [-0.3, 0.3]) if (free && town.block(o.set(x + c * side, y + up, z - s * side), d.set(s, 0, c), 5, false, p)) free = false; /* And somewhere they can walk to it from. */ if (free && town.block(o.set(p.x, p.y + 0.9, p.z), d.set(x - p.x, 0, z - p.z).normalize(), r - 1, false, p)) free = false; if (!free) continue; b.root.visible = true; b.place(at, h); return true; } } return false;
  }
  /** After a journey, one is waiting. */
  settle(p: Person): void { const free = this.list.filter((b) => !b.ride.who); if (!free.length || free.some((b) => b.root.visible && b.ride.cycle.at.distanceTo(p.at) < 25)) return; const b = free.sort((x, y) => y.ride.cycle.at.distanceTo(p.at) - x.ride.cycle.at.distanceTo(p.at))[0]!; this.standBy(p.at, p.yaw, b); }
}
const O = new THREE.Vector3();
/** Whether nothing falls away near a place: ground all round it, as far off as a platform's yellow line and a bicycle's length are. */
export const noDrop = (town: Pick<Town, "floor"> & Partial<Pick<Town, "frames">>, x: number, y: number, z: number): boolean => { for (const r of [1.2, 2.2]) for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, f = town.floor(x + Math.sin(a) * r, z + Math.cos(a) * r, y + 0.5, 40); /* A train stands there now and a drop is left when it goes. */ if (town.frames?.cast(O.set(x + Math.sin(a) * r, y + 0.5, z + Math.cos(a) * r), DOWN, 1.2)) return false; /* None at all: within a wall or a bank, and nothing to fall off. */ if (f && f.y < y - 0.6) return false; } return true; };
const NONE: Ask = { go: 0, back: 0, turn: 0, hard: false, stand: false };
