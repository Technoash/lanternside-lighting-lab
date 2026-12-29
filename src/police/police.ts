// The police as the rest of the lab meets them: their vehicles, brought out when they are asked for.
import * as THREE from "three";
import type { Handle } from "../audio/engine.js";
import type { LabSound } from "../audio/lab.js";
import type { Car } from "../app/vehicles.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Viewer } from "../engine/viewer.js";
import type { Mode, Town } from "../town/town.js";
import type { CarKind } from "../town/car.js";
import type { Fit } from "./cars.js";
import { FORCE, type RGB } from "./force.js";
import { Motors } from "./motors.js";
import { Patrol } from "./patrol.js";
import { fitOf } from "./roles.js";
import { openWardrobe } from "./uniform.js";
/** What can be asked for: the shape, whether it is marked, its paint and its number. */
export const FLEET: Record<string, { name: string; kind: CarKind; fit: Fit; paint: RGB; number: number }> = {
  patrol: { name: "Patrol car", kind: "saloon", fit: "marked", paint: FORCE.white, number: 27 }, second: { name: "Second patrol car", kind: "saloon", fit: "marked", paint: FORCE.white, number: 41 }, carrier: { name: "Carrier", kind: "tall", fit: "marked", paint: FORCE.white, number: 63 }, unmarked: { name: "Unmarked car", kind: "hatch", fit: "unmarked", paint: [0.035, 0.042, 0.050], number: 18 },
};
/** Who walks the beat: no two alike in face, clothes and build together. */
export const BEAT = ([["f", "beat", "ponytail", 1, 0, 0.99], ["m", "jacket", "crop", 0, 2, 1.05], ["m", "traffic", "buzz", 3, 1, 0.97], ["f", "traffic", "bun", 0, 3, 1.02], ["m", "summer", "sidepart", 2, 1, 1.07], ["f", "jacket", "bob", 3, 1, 0.96], ["m", "armoured", "crop", 4, 0, 1.06], ["f", "armoured", "bun", 2, 1, 1.0]] as const).map(([sex, role, groom, tone, hair, build]) => ({ sex, fit: fitOf(role), groom, tone, hair, build }));
export type Lamps = "off" | "on" | "siren" | "quick";
/** How many vehicles throw real beams at once: the nearest. The lenses of the rest still glow. */ const BEAMING = 2;
/** Anything of theirs with lamps and a siren. */ export interface Lamped { readonly root: THREE.Object3D; lamping: boolean; siren: 0 | 1 | 2; lampBeams(): DynamicLight[] }
export class Police {
  /** Their motorbikes, which are got onto like anything else (app/mounts.ts). */ readonly motors: Motors;
  readonly cars: Patrol[] = []; private readonly by = new Map<string, Patrol>(); private readonly heard = new Map<Lamped, { call: number; h: Handle }>();
  constructor(private readonly v: Viewer, private readonly town: Town, private readonly roads: number[][][], private readonly sound: LabSound, /** The rest of the lab's lists take it in. */ private readonly joins: (c: Car) => void, private readonly mode: () => Mode) { Patrol.steady = matchMedia("(prefers-reduced-motion: reduce)").matches; openWardrobe(); this.motors = new Motors(v, town, sound, (m) => { town.blocks.push(m); v.roots.keep(m.root); }); this.motors.onLamps = (m) => this.next(m); }
  /** The one asked for, made the first time. */
  get(id: string): Patrol { let c = this.by.get(id); if (!c) { const f = FLEET[id]!; c = new Patrol(this.v, f.kind, f.fit, new THREE.Color().setRGB(...f.paint), f.number); c.root.visible = false; c.setMode(this.mode()); this.by.set(id, c); this.cars.push(c); this.joins(c); } return c; }
  put(c: Car, x: number, z: number, heading: number): void { const top = this.town.cast(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0), 200); c.root.position.set(x, top ? 60 - top.distance : c.root.position.y, z); c.heading = heading; c.speed = 0; c.up.set(0, 1, 0); c.root.visible = true; c.settle(this.town, 1); c.pose(0); c.commit(true); }
  /** The nearest place in a lane, keeping left and facing the way the lane goes, with nothing else on it. */
  lane(at: THREE.Vector3, not: Car): { x: number; z: number; h: number } {
    let best = { x: at.x, z: at.z, h: 0 }, least = 1e9; for (const l of this.roads) for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, L = Math.hypot(dx, dz) || 1; if (Math.abs((a[0]! + b[0]!) / 2 - at.x) + Math.abs((a[1]! + b[1]!) / 2 - at.z) > L + 120) continue; for (let s = 0; s < L; s += 2) for (const way of [1, -1]) { const h = Math.atan2(-dx * way, -dz * way), x = a[0]! + (dx * s) / L - Math.cos(h) * 1.7, z = a[1]! + (dz * s) / L + Math.sin(h) * 1.7, d = Math.hypot(x - at.x, z - at.z); if (d < 3 || d > least) continue; if (this.town.blocks.some((o) => (o as unknown) !== not && o.root.visible && Math.hypot(o.root.position.x - x, o.root.position.z - z) < 5.5)) continue; least = d; best = { x, z, h }; } } return best;
  }
  lamps(c: Lamped, to: Lamps): void { c.lamping = to !== "off"; c.siren = to === "siren" ? 1 : to === "quick" ? 2 : 0; }
  static state(c: Lamped): Lamps { return !c.lamping ? "off" : c.siren === 1 ? "siren" : c.siren === 2 ? "quick" : "on"; }
  /** One button's worth: nothing, lamps, lamps and the long call, the quick call, nothing. */
  next(c: Lamped): Lamps { const all: Lamps[] = ["off", "on", "siren", "quick"], to = all[(all.indexOf(Police.state(c)) + 1) % 4]!; this.lamps(c, to); return to; }
  /** Before anything is moved. `driven`: the car the player sits in. */
  step(dt: number, driven: Lamped | Car | null): void {
    Patrol.clock += dt; const a = this.sound.engine; if (!a) return; for (const c of this.lamped) { const was = this.heard.get(c), want = c.root.visible ? c.siren : 0; if (was && (was.call !== want || !was.h.alive)) { was.h.stop(); this.heard.delete(c); } if (want && !this.heard.has(c)) { const h = a.cue(want === 1 ? "police.long" : "police.quick", { at: { ...this.at(c) }, values: { within: c === driven ? 1 : 0 } }); if (h) this.heard.set(c, { call: want, h }); } const now = this.heard.get(c); if (now) { now.h.move(this.at(c)); now.h.set({ within: c === driven ? 1 : 0 }); } }
  }
  private get lamped(): Lamped[] { return [...this.cars, ...this.motors.list]; }
  private at(c: Lamped): { x: number; y: number; z: number } { const p = c.root.position; return { x: p.x, y: p.y + 1.4, z: p.z }; }
  beams(eye: THREE.Vector3): DynamicLight[] { return this.lamped.filter((c) => c.lamping && c.root.visible).sort((a, b) => a.root.position.distanceTo(eye) - b.root.position.distanceTo(eye)).slice(0, BEAMING).flatMap((c) => c.lampBeams()).concat(this.motors.beams()); }
}
