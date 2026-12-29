// The police motorbike in the street: drawn, met by the rays, its lamps, its engine for the ear, and handed to whoever gets
// on. How it goes is in machine.ts, what its rider does in riding.ts, its shape in motorbike.ts.
import * as THREE from "three";
import type { Follow } from "../app/follow.js";
import type { Driven } from "../app/hud/drive.js";
import type { Hands, Mountable } from "../app/mounts.js";
import { STUFF as KIT } from "../arms/kit.js";
import type { Handle } from "../audio/engine.js";
import type { LabSound } from "../audio/lab.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface, surfaceOf } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import type { Air, Ask, Terrain } from "../town/cycle.js";
import { CLASS } from "../town/materials.js";
import type { Person } from "../town/person.js";
import type { Block, Mode, Town } from "../town/town.js";
import { beamAt, LAMP, type RGB } from "./force.js";
import { GEAR } from "./gear.wgsl.js";
import { REVS } from "./machine.js";
import { makeMotor, MOTOR, type MotorModel, type MotorPart, MOTORS, type Skin } from "./motorbike.js";
import { Patrol } from "./patrol.js";
import { ROAD_KIT, ROAD_WHEEL } from "./police.wgsl.js";
import { DASH, LENS, MIRROR, MOTOR_PAINT, TYRE } from "./police.wgsl.js";
import { Rider } from "./riding.js";
/** Close to, every bolt; from further off the same shape with fewer sides. */ const NEAR = 9, SEEN = 120, /** From how far one is walked up to. */ REACH = 4.6;
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), smooth = THREE.MathUtils.smoothstep, NONE: Ask = { go: 0, back: 0, turn: 0, hard: false, stand: false };
const DOWN = new THREE.Vector3(0, -1, 0), folded = (to: readonly [number, number, number]): THREE.Quaternion => new THREE.Quaternion().setFromUnitVectors(DOWN, new THREE.Vector3(...to).sub(new THREE.Vector3(...MOTOR.stand.at)).normalize()), LEG = [folded(MOTOR.stand.up), folded(MOTOR.stand.down)] as const;
const WINK = { colour: [0.60, 0.22, 0.02] as RGB, rough: 0.14, more: 0 };
const LOOK: Record<Skin, { colour: RGB; rough: number; more: number }> = { paint: { colour: [0.66, 0.655, 0.62], rough: 0.12, more: MOTOR_PAINT }, kit: { colour: [0.03, 0.03, 0.03], rough: 0.5, more: GEAR }, tyre: { colour: [0.022, 0.021, 0.020], rough: 0.8, more: TYRE }, mirror: { colour: [0.86, 0.87, 0.88], rough: 0.02, more: MIRROR }, rim: { colour: [0.30, 0.37, 0.37], rough: 0.14, more: 0 }, lens: { colour: [0.16, 0.17, 0.19], rough: 0.07, more: LENS }, head: { colour: [0.10, 0.108, 0.115], rough: 0.05, more: 0 }, dash: { colour: [0.01, 0.01, 0.01], rough: 0.10, more: DASH }, tail: { colour: [0.30, 0.012, 0.010], rough: 0.12, more: 0 }, winkL: WINK, winkR: WINK };
interface Kept { model: MotorModel; placed: Record<MotorPart, Placed>; lens: Placed[] } let kept: Kept | null = null;
/** Made and put in the rays once, however many stand about. */
function shapeOf(v: Viewer): Kept { if (kept) return kept; const tones = Object.values(KIT) as unknown as RGB[], model = makeMotor((c) => tones[c] ?? [0.03, 0.03, 0.03]), all = v.rays.placeAll([...MOTORS.map((n) => model.rays[n]), ...model.lens]); if (!all) throw new Error("no room in the rays for a police motorbike"); return (kept = { model, placed: Object.fromEntries(MOTORS.map((n, i) => [n, all[i]!])) as Record<MotorPart, Placed>, lens: all.slice(MOTORS.length) }); }
interface Mover { part: MotorPart; group: THREE.Group; prev: THREE.IUniform<THREE.Matrix4>; levels: [THREE.Mesh[], THREE.Mesh[]] }

export class Motor implements Block {
  readonly root = new THREE.Group(); readonly ride = new Rider(); readonly boxes: [number[], number[]][] = [[[-0.30, 0, -0.96], [0.30, 1.05, 1.06]]]; lamping = false; siren: 0 | 1 | 2 = 0; lit = 0; readonly terrain: Terrain; private readonly own_: Kept; private readonly movers: Mover[] = []; private readonly of: Record<Skin, THREE.MeshStandardMaterial[]> = { paint: [], kit: [], tyre: [], mirror: [], dash: [], rim: [], lens: [], head: [], tail: [], winkL: [], winkR: [] }; private readonly glass: THREE.Mesh; private slip = 0; /** Which way it says it will turn, 1 left, and for how long it has said so; how long that has been wanted, or not. */ private sign = 0; private winks = 0; private meant = 0;
  constructor(private readonly v: Viewer, town: Town, readonly number: number) {
    const k = (this.own_ = shapeOf(v)); for (const part of MOTORS) { const group = new THREE.Group(), prev = { value: new THREE.Matrix4() }, mats = new Map<Skin, THREE.MeshStandardMaterial>(); group.matrixAutoUpdate = false; this.root.add(group); const mat = (s: Skin): THREE.MeshStandardMaterial => { let m = mats.get(s); if (!m) { const o = LOOK[s]; m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...o.colour), roughness: o.rough }); patchSurface(m, { colour: o.colour, roughness: o.rough, metalness: 0, detail: "none", metres: 1, class: CLASS.plain, more: o.more }, null, v.surface); patchGbuffer(m, v.surface, prev); if (s === "paint") surfaceOf(m).scale = part === "body" ? number : -1; else if (s === "tyre") surfaceOf(m).scale = part === "rear" ? 0.089 : 0.060; else if (s === "kit") surfaceOf(m).scale = part === "rear" || part === "front" ? ROAD_WHEEL : ROAD_KIT; mats.set(s, m); this.of[s].push(m); } return m; };
      const levels = k.model.parts[part].map((l) => l.map((x) => { const m = mat(x.skin), mesh = new THREE.Mesh(x.geometry, m); mesh.userData.pair = { rays: m, maps: m }; mesh.matrixAutoUpdate = false; mesh.receiveShadow = true; mesh.castShadow = false; group.add(mesh); return mesh; })) as unknown as [THREE.Mesh[], THREE.Mesh[]]; this.movers.push({ part, group, prev, levels }); }
    this.root.matrixAutoUpdate = false; const panes = new THREE.Group(); panes.matrixAutoUpdate = false; this.glass = new THREE.Mesh(k.model.glass.geometry, v.glassMaterial); this.glass.matrixAutoUpdate = this.glass.matrixWorldAutoUpdate = false; this.glass.userData.pane = [1, 0, 0]; panes.add(this.glass); v.addGlass(panes);
    const at = new THREE.Vector3(), knocked: Block = { root: { position: at, visible: true } as THREE.Object3D, heading: 0, speed: 0, boxes: this.boxes }; Object.defineProperty(knocked, "own", { get: () => this.own }); this.terrain = { floor: (x, z, from, reach) => town.floor(x, z, from, reach), knock: (p, yaw) => { at.copy(p); knocked.heading = yaw; knocked.self = this; return town.knock(knocked); }, ahead: (o, d, reach) => town.block(o, d, reach, false, this.own) };
  }
  get heading(): number { return this.ride.cycle.yaw; } get speed(): number { return this.ride.cycle.speed; } get own(): Person | null { return this.ride.who; } get at(): THREE.Vector3 { return this.ride.cycle.at; }
  setMode(): void { /* One material for both. */ }
  place(at: THREE.Vector3, yaw: number): void { this.ride.place(at, yaw, this.terrain); this.pose(0, false); this.commit(true); }
  private get beam(): number { return beamAt(Patrol.clock, Patrol.steady); }
  pose(dt: number, dark: boolean): void {
    const r = this.ride, c = r.cycle, /* The key is turned, or its blue lamps are going: head and tail burn for both. */ power = c.running || this.lamping, on = dark && power; this.lit = THREE.MathUtils.clamp(this.lit + (on ? dt : -dt) / 0.3, 0, 1); this.root.position.copy(c.at); const L = this.of;
    for (const m of L.lens) m.emissive.setRGB(this.beam + Math.PI, this.lamping ? 1 : 0, 0); for (const m of L.dash) m.emissive.setRGB((Math.abs(c.speed) * 3.6) / 250, c.revs, c.cog / 10); for (const m of L.head) { m.emissive.setRGB(1, 0.94, 0.84); m.emissiveIntensity = power ? Math.max(1.4, this.lit * 9) : 0; } for (const m of L.tail) { m.emissive.setRGB(1, 0.03, 0.02); m.emissiveIntensity = power ? 0.8 + 1.4 * this.lit + 5 * smooth(c.brake, 0.05, 0.3) : 0; } this.signal(dt); for (const [l, s] of [[L.winkL, 1], [L.winkR, -1]] as const) for (const m of l) { m.emissive.setRGB(1, 0.22, 0.004); m.emissiveIntensity = this.sign === s && this.winks % 0.72 < 0.40 ? 12 : 0; }
    for (const m of L.paint) m.userData.slip = this.slip; this.slip = (this.slip + Math.max(0, Math.abs(c.speed) - 2) * 0.05 * dt) % 900;
    for (const m of this.movers) { const g = m.group.matrix; if (m.part === "body") g.copy(r.frame); else if (m.part === "steer") g.copy(r.bars); else if (m.part === "slide") g.copy(r.slide); else if (m.part === "swing") g.copy(r.swing); else if (m.part === "front") g.copy(r.slide).multiply(M.makeRotationX(c.roll[1]).setPosition(0, MOTOR.wheel, MOTOR.front)); else if (m.part === "rear") g.copy(r.swing).multiply(M.makeRotationX(c.roll[0]).setPosition(0, MOTOR.wheel, MOTOR.rear)); else g.copy(r.frame).multiply(M.compose(S.set(...MOTOR.stand.at), Q.copy(LEG[0]).slerp(LEG[1], THREE.MathUtils.clamp(r.stand.x, 0, 1)), ONE)); }
  }
  /** Its indicators: a rider who means to go round a corner, and not just round a bend at speed, says so, and it goes off by itself once they are upright again. Under one and a half times a second. */
  private signal(dt: number): void { const c = this.ride.cycle, turn = this.ride.phase === "ride" && c.running && c.speed > 1 ? c.turn : 0, way = Math.abs(turn) > 0.45 && c.speed < 13 ? Math.sign(turn) : 0; this.winks += dt; this.meant = way && way !== this.sign ? this.meant + dt : !way && this.sign && Math.abs(turn) < 0.15 ? this.meant - dt : 0; if (this.meant > 0.25) { this.sign = way; this.winks = this.meant = 0; } else if (this.meant < -1.1 || (this.sign && !c.running)) { this.sign = 0; this.meant = 0; } }
  /** Where everything was, then where it is: the motion buffer is the difference. */
  commit(first: boolean): void {
    const near = this.v.camera.position.distanceTo(this.at) < NEAR ? 0 : 1; for (const m of this.movers) { m.prev.value.copy(m.group.matrixWorld); m.group.matrixWorld.copy(m.group.matrix); m.levels.forEach((l, i) => { for (const x of l) { x.visible = i === near; x.matrixWorld.copy(m.group.matrix); } }); if (first) m.prev.value.copy(m.group.matrixWorld); }
    this.glass.visible = this.root.visible; this.glass.matrixWorld.multiplyMatrices(this.movers[0]!.group.matrixWorld, this.own_.model.glass.box); const w = this.glass.userData.pane as number[]; w[1] = this.v.settings.rain ?? 0; w[2] = this.slip;
  }
  instances(): Instance[] { const k = this.own_, eighth = this.lamping ? 1 + (Math.round((this.beam / (Math.PI * 2)) * 8) % 8) : 0; return [...this.movers.map((m) => ({ structure: k.placed[m.part], matrix: m.group.matrixWorld })), { structure: k.lens[eighth]!, matrix: this.movers[0]!.group.matrixWorld }]; }
  /** The two beams, blue and red, opposite each other, from a ring round the machine that the rider sits inside: no lamp shines through anybody's back. */
  lampBeams(): DynamicLight[] { if (!this.lamping || !this.root.visible) return []; const b = this.ride.frame, l = MOTOR.lamp, way = (turn: number, c: RGB, power: number): DynamicLight => { const x = Math.sin(turn), z = Math.cos(turn), out = 1 / Math.hypot(x / MOTOR.reach[0], z / MOTOR.reach[1]); return { position: new THREE.Vector3(l[0] + x * out, l[1] - 0.25 * Math.max(0, z), l[2] + z * out).applyMatrix4(b), direction: new THREE.Vector3(x, 0.02, z).transformDirection(b), colour: new THREE.Color().setRGB(...c), power, cone: 0.70 }; }; return [way(this.beam, LAMP.blue, 46), way(this.beam + Math.PI, LAMP.red, 34)]; }
  roadBeam(): DynamicLight[] { if (this.lit < 0.02 || !this.root.visible) return []; const b = this.ride.frame; return [{ position: new THREE.Vector3(0, 0.80, 0.90).applyMatrix4(b), direction: new THREE.Vector3(0, -0.085, 1).transformDirection(b), colour: new THREE.Color(1, 0.94, 0.84), power: 44 * this.lit, cone: 0.83 }]; }
}
export class Motors implements Mountable {
  readonly what = "motor"; readonly list: Motor[] = []; say: (t: string) => void = () => {}; onFoot: (p: Person, at: THREE.Vector3) => void = () => {}; /** Its lamps' button, while somebody rides it. */ onLamps: (m: Motor) => void = () => {}; private readonly told = new Set<string>(); private readonly down = new Set<string>(); private asked: { ask: Ask; look: number; who: Person } | null = null; private readonly goal = new THREE.Vector3(); private readonly vel = new THREE.Vector3(); private far = 0; private readonly heard = new Map<Motor, Handle>();
  constructor(private readonly v: Viewer, private readonly town: Town, private readonly sound: LabSound, private readonly joins: (m: Motor) => void) {}
  /** Made the first time it is asked for. */ get(i = 0): Motor { let m = this.list[i]; if (!m) { m = new Motor(this.v, this.town, 7 + i * 5); m.root.visible = false; m.ride.onTouch = (what, at) => { if (what === "foot" && m!.own) this.onFoot(m!.own, at); }; this.list.push(m); this.joins(m); } return m; }
  setMode(_: Mode): void {}
  of(p: Person | undefined): Motor | undefined { return p && this.list.find((m) => m.ride.who === p); } holds(p: Person): boolean { return this.of(p) !== undefined; }
  private near(p: Person, d = REACH): Motor | undefined { let best: Motor | undefined; for (const m of this.list) { const l = m.at.distanceTo(p.at); if (m.root.visible && !m.ride.who && l < d) { best = m; d = l; } } return best; }
  words(p: Person): string { const r = this.of(p)?.ride; return !r ? "Get on the motorbike" : r.phase === "coming" ? "Leave the motorbike" : "Get off the motorbike"; } gap(p: Person): number { const m = this.near(p); return m ? Math.max(0, m.at.distanceTo(p.at) - 0.8) : Infinity; } private hint(k: string, t: string): void { if (this.told.has(k)) return; this.told.add(k); this.say(t); } tell(): void { this.hint("near", "E gets on the motorbike (Y on a controller)."); }
  key(p: Person): boolean { const m = this.of(p); if (m) { m.ride.key(); return true; } const n = this.near(p); if (!n || p.walker.act) return false; n.ride.take(p); this.hint("on", "W to go, S to brake, A and D to lean, Shift for all of it, Space for both brakes, B for the lamps."); return true; }
  button(p: Person, b: string): boolean { const m = this.of(p); if (!m) return false; if (b === "b") { this.onLamps(m); return true; } return b === "lt" || b === "a"; }
  act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean {
    const lamps = h.keys.has("KeyB"), once = lamps && !this.down.has("b"); if (lamps) this.down.add("b"); else this.down.delete("b"); const m = this.of(p); if (!m) return false; const r = m.ride, c = r.cycle; if (once) this.onLamps(m); if (r.phase === "coming" && h.want.lengthSq() > 0.02) { r.key(); return false; }
    this.asked = { ask: { go: Math.min(1, Math.max(0, h.go) + h.rt), back: Math.min(1, Math.max(0, -h.go) + h.lt), turn: -h.side, hard: h.space, stand: h.fast }, look: h.yaw + Math.PI - c.yaw, who: p };
    const quick = smooth(Math.abs(c.speed), 4, 30), riding = r.riding; this.far += ((riding ? 0.75 + 1.7 * quick : 0.3) - this.far) * (1 - Math.exp(-1.6 * dt)); this.goal.copy(riding ? c.at : p.walker.goal); this.vel.set(Math.sin(c.yaw) * c.speed, 0, Math.cos(c.yaw) * c.speed); if (!riding) this.vel.copy(p.walker.vel); follow.step(dt, cam, { at: riding ? c.at : p.at, goal: this.goal, vel: this.vel, tall: riding ? 1.36 + 0.14 * quick : 1.42, far: this.far, swing: riding ? 2.8 : 1 }, this.town); return true;
  }
  step(dt: number, air: Air, dark: boolean, first: boolean): void {
    for (const m of this.list) { if (!m.root.visible) { this.hush(m); m.commit(first); continue; } const a = this.asked?.who === m.ride.who ? this.asked : null; m.ride.step(dt, a?.ask ?? NONE, air, m.terrain, a?.look ?? 0); m.pose(dt, dark); m.commit(first); this.hear(m); } this.asked = null;
  }
  private hush(m: Motor): void { this.heard.get(m)?.stop(); this.heard.delete(m); }
  private hear(m: Motor): void { const e = this.sound.engine, c = m.ride.cycle, values = { revs: c.rpm, load: c.throttle }; if (!e) return; const h = this.heard.get(m); if (c.rpm < 120) { if (h) this.hush(m); } else if (h?.alive) h.set(values); else { const n = e.cue("police.motor", { follow: m.at, values }); if (n) this.heard.set(m, n); } }
  /** What the dial shows (app/hud/drive.ts): everything here is worked out by machine.ts, nothing made up for the eye. A lean to the right is positive there, and to the left here. */
  dial(p: Person | undefined): Driven | null { const m = this.of(p); if (!m || !m.ride.riding) return null; const c = m.ride.cycle; return { kmh: Math.abs(c.speed) * 3.6, revs: c.revs, red: REVS.red / REVS.most, gear: c.cog ? String(c.cog) : "N", automatic: true, lean: (-m.ride.lean * 180) / Math.PI, walking: c.speed < -0.05, name: "Police motorbike" }; }
  leave(p: Person): void { const m = this.of(p); if (m) m.place(m.at.clone(), m.ride.cycle.yaw); }
  instances(eye: THREE.Vector3): Instance[] { return this.list.filter((m) => m.root.visible && m.at.distanceTo(eye) < SEEN).flatMap((m) => m.instances()); }
  beams(): DynamicLight[] { return this.list.flatMap((m) => m.roadBeam()); }
}
