// The town as it is this moment, turned into what is playing. It reads what the lab already knows and never changes it.
import type { AudioEngine, Handle } from "../engine.js";
import { clamp, curveAt, random, smoothstep, towards, type Curve, type Vec3 } from "../model/math.js";
import type { Values } from "../model/types.js";
import { Afloats, type Floating } from "./afloat.js";
import { Around, treesOf } from "./around.js";
import { Gearbox } from "./gearbox.js";
import type { Shoe } from "./made.js";
import { RayAcoustics, type Walls } from "./rays.js";

export interface Car { root: { position: Vec3; visible: boolean }; speed: number; heading: number; on: string; braking: boolean; /** The driver's door: how far open, 0 to 1. */ ajar?: number }
export interface Someone { sex: "f" | "m"; shoes: string; fit: string; at: Vec3 }
export interface Passer { at: Vec3; t: number; v: number; live: boolean; still: boolean; walk: { close: number[]; seconds: number } }
/** A bicycle, as far as an ear cares. `coast`: pawls a second; `rings` and `knocks` count up. */
export interface Cyclist { at: Vec3; speed: number; on: string; /** Turns of the cranks a second. */ pedal: number; coast: number; effort: number; brake: number; skid: number; rings: number; knocks: number }
interface Ground { mu: number; rough: number; loose: number; drag: number; squeal: number }
/** Something being flown, as it is heard. `horn`: which it has, and how loudly it is crying. `on`: what its wheels run on, by its name in the lab. */
export interface Flown { of: "prop" | "rotor" | "quad" | "jet" | "fan"; at: Vec3; turn: number; load: number; speed: number; pitch?: number; inside: boolean; horn: "reed" | "shaker" | null; stall: number; on: string | null; roll: number; skid: number; brake: boolean; /** Metres a second down at a touch this frame. */ touched: number }
/** What the lab hands over, once. Functions are asked again every frame. */
export interface World {
  town: Walls & { here(x: number, z: number): boolean }; protos: Parameters<typeof treesOf>[0];
  car: Car; /** Its gears and revs, if somebody else already works them out: the dial shows what is heard. */ box?: Gearbox; traffic: Car[]; parked: Car[]; people: Someone[]; passers: () => Passer[]; bikes?: readonly Cyclist[]; boats?: () => readonly Floating[]; driving: () => boolean; flying?: () => Flown | null; hour: () => number; /** The clock the wind blows by. */ clock: () => number;
  /** The sea as it stands now, where there is one: how high it is, the ground under it, how much the wave there is breaking, and how tall it stands. */ sea?: { at(x: number, z: number): { height: number; bed: number; breaking: number; swell: number } } | null;
  /** A material's name in, what a foot meets out. */ made: (mat: string) => string; grip: Record<string, Ground>;
}
export interface Step { foot?: number; at: Vec3; /** What it lands on: a name from FOOT in town/surfaces.ts. */ made: string; speed: number }

/** By the hour, 0 to 24: how busy the town is, and how much the birds have to say. Both guesses at an ordinary day. */
const BUSY: Curve = [[0, 0.22], [3, 0.05], [5, 0.15], [7, 0.75], [8.5, 1], [10, 0.75], [15, 0.8], [17.3, 1], [19, 0.7], [22, 0.42], [24, 0.22]], SONG: Curve = [[3.6, 0], [4.6, 0.9], [6, 1], [9, 0.4], [14, 0.22], [18.5, 0.45], [20.5, 0.5], [21.4, 0]];
/** Metres off the edge of the water. */ const OFF = [3, 10, 20, 34], NEAREST = 4, RAINED = 3, HEARD = 110;
/** The lab's own gusts (engine/gpu/people.wgsl.ts), so that leaves, hair and skirts are all moved by the same wind. */
export const gust = (p: Vec3, t: number): number => 0.55 + 0.45 * Math.sin(t * 0.9 + p.x * 0.7 + p.z * 0.5) * Math.sin(t * 0.37 + 1.7) + 0.35 * Math.sin(t * 2.3 + p.y * 3 + p.x * 2) + 0.18 * Math.sin(t * 5.1 + p.x * 9 + p.y * 7);
const away = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), clothOf = (fit: string): string => (/maxi|skirt/.test(fit) ? "skirt" : /tank|tee|shirt/.test(fit) ? "denim" : "light");

interface Other { car: Car; box: Gearbox; handle: Handle; was: number; pitch: number }
export class Scene {
  readonly rays: RayAcoustics; readonly around: Around; /** 0 outside, 1 in a room. */ indoors = 0; /** 0 to 1: under a roof or an awning at all. */ covered = 0;
  readonly box: Gearbox; private readonly beds = new Map<string, Handle>(); private others: Other[] = []; private readonly rained = new Map<Car, Handle>(); private readonly cycles = new Map<Cyclist, { h: Handle | null; rings: number; knocks: number }>(); private engine_: Handle | null = null; private tyres: Handle | null = null;
  private heading: number | null = null; private left = 99; private skid = 0; private pick = 0; private drip = 0; private sing = 4; private readonly dice = random(77); private readonly feet = new Map<Passer, { was: number; made: string; stale: number }>(); private readonly fell = new Map<Someone, { y: number; v: number }>(); private wasHeavy = false; private wasIn = false; private quiet = 0;
  /** Metres of water over your ears. */ under = 0; /** How hard the waves are breaking in each quarter. */ readonly falling = [0, 0, 0, 0];
  private readonly boats = new Afloats(); private readonly audio: AudioEngine; private readonly w: World;
  constructor(audio: AudioEngine, w: World) {
    this.audio = audio; this.w = w; this.box = w.box ?? new Gearbox(); this.rays = new RayAcoustics(w.town, w.made); this.around = new Around(treesOf(w.protos), w.made, (x, z) => w.town.here(x, z)); this.rays.also = (cast) => this.around.feel(cast); audio.acoustics = this.rays;
  }
  /** A bed that is there while there is anything of it. */
  private bed(id: string, much: number, values: Values): void { const h = this.beds.get(id); if (much > 0.012) { if (h?.alive) h.set(values); else { const n = this.audio.cue(id, { values }); if (n) this.beds.set(id, n); } } else if (h && much < 0.006) { h.stop(); this.beds.delete(id); } }

  frame(eye: Vec3, dt: number, s: { rain: number; wet: number; wind: number }): void {
    const { w, rays, around, audio } = this, hour = w.hour(); around.step(eye, dt);
    const over = rays.over.floors > 0, shut = over && rays.sky < 0.45 ? smoothstep((0.45 - rays.sky) / 0.2) : 0, k = towards(dt, 0.3); this.indoors += (shut - this.indoors) * k; this.covered += ((over ? 1 : 0) - this.covered) * k; const inside = this.indoors > (this.wasIn ? 0.35 : 0.6); if (inside !== this.wasIn) { this.wasIn = inside; audio.snapshot("indoors", inside); } const heavy = s.rain > (this.wasHeavy ? 0.6 : 0.72); if (heavy !== this.wasHeavy) { this.wasHeavy = heavy; audio.snapshot("heavy-rain", heavy); }
    this.water(eye); this.rain(eye, s.rain, dt); this.air(eye, s.wind, dt, hour, s.rain); this.drive(dt, s); this.door(); this.bicycles(s.wet); if (this.w.boats) this.boats.step(audio, this.w.boats(), eye, s.wind); this.fly(eye, dt, s.wet); this.traffic(eye, dt, s.wet); this.crowd(eye, dt); this.falls(dt);
  }

  private rain(eye: Vec3, rain: number, dt: number): void {
    const { around: a, rays, w } = this, cloth = this.covered * (/fabric|cloth|canvas/.test(rays.over.mat) ? 1 : 0), roof = this.covered * (1 - cloth), four = (f: (q: number) => number): Values => Object.fromEntries([0, 1, 2, 3].map((q) => [`q${q}`, clamp(f(q), 0, 1)])), on = rain > 0.004 ? 1 : 0, any = (v: number[]): number => Math.max(...v) * on;
    this.bed("rain-street", any(a.hard), { rain, ...four((q) => a.hard[q]) }); const leaves = [0, 1, 2, 3].map((q) => Math.max(a.leaves[q], a.soft[q] * 0.45)); this.bed("rain-leaves", any(leaves), { rain, ...four((q) => leaves[q]) });
    // Heard through each floor above, the roof is fainter; the panes are wherever a ray gets out of the room.
    this.bed("rain-roof", roof * on, { rain, ...four(() => roof * [0, 1, 0.3, 0.1][rays.over.floors]) }); this.bed("rain-cloth", cloth * on, { rain, ...four(() => cloth) }); this.bed("rain-glass", this.indoors * any(rays.open), { rain, ...four((q) => this.indoors * Math.min(1, rays.open[q] * 2.5)) });
    // On the cars nearest you, each from its own place.
    for (const [car, h] of this.rained) if (!on || !car.root.visible || away(car.root.position, eye) > 17 || !h.alive) { h.stop(); this.rained.delete(car); } else h.set({ rain }); if (on && (this.drip -= dt) < 0) { this.drip = 0.25; for (const car of [w.car, ...w.parked, ...w.traffic]) if (this.rained.size < RAINED && car.root.visible && !this.rained.has(car) && away(car.root.position, eye) < 13) { const h = this.audio.cue("rain-car", { follow: car.root.position, values: { rain } }); if (h) this.rained.set(car, h); } }
  }
  /** The waves in sight are the waves you hear: the loudest of a few places off the shore in each quarter. And whether you are under one. */
  private water(eye: Vec3): void {
    const { sea } = this.w, { around: a, falling, audio } = this; if (!sea) return; falling.fill(0); if (a.shore < 240) for (const e of a.edges) { if (e.far > 900) continue; let most = 0; for (const more of OFF) { const w = sea.at(eye.x + e.x * (e.far + more), eye.z + e.z * (e.far + more)); if (w.height > w.bed) most = Math.max(most, w.breaking * smoothstep((w.swell - 0.08) / 0.75)); } falling[e.quarter] = Math.max(falling[e.quarter], most); }
    const w = a.shore < 5 || eye.y < 3 ? sea.at(eye.x, eye.z) : null, was = this.under > 0; this.under = w && w.bed < w.height ? Math.max(0, w.height - eye.y) : 0; if (was !== this.under > 0) audio.snapshot("underwater", !was);
    this.bed("under", this.under > 0 ? 1 : 0, { deep: clamp(this.under / 5, 0, 1), surge: w ? clamp(0.15 + 0.7 * w.breaking + 0.35 * w.swell, 0, 1) : 0 });
  }
  private air(eye: Vec3, wind: number, dt: number, hour: number, rain: number): void {
    const { around: a, rays, audio, w, falling } = this, blow = wind * Math.max(0.08, gust(eye, this.w.clock())), open = 0.3 * rays.sky + 0.7 * Math.min(1, rays.reach.reduce((x, y) => x + y, 0) / 180), q = (v: number[]): Values => ({ q0: v[0], q1: v[1], q2: v[2], q3: v[3] });
    this.bed("wind-leaves", Math.max(...a.leaves) * Math.min(1, wind), { blow, ...q(a.leaves) }); this.bed("wind-air", wind, { blow: blow * (0.4 + 0.6 * open) * (1 - 0.6 * this.indoors), howl: clamp(1.1 - open, 0, 1) });
    this.bed("sea", Math.hypot(a.shore, Math.max(0, eye.y - 12)) < 240 ? 1 : 0, { surf: a.beach, size: clamp(0.25 + wind * 0.11, 0, 1), shore: Math.hypot(a.shore, Math.max(0, eye.y - 12)), seen: w.sea ? 1 : 0, c0: falling[0], c1: falling[1], c2: falling[2], c3: falling[3], ...q(a.sea) });
    const shut = this.indoors, busy = curveAt(BUSY, hour) * clamp(1 - (eye.y - 60) / 500, 0, 1); this.bed("town-far", 1, { busy: busy * (1 - 0.25 * rain) * (1 - 0.45 * shut), bright: clamp(busy * 0.8 + 0.15 - 0.6 * shut, 0, 1), indoors: shut });
    // A bird in a real tree, when there is one, it is light enough and it is not pouring.
    const song = curveAt(SONG, hour) * clamp(1 - rain * 3, 0, 1) * clamp(1.6 - wind / 5, 0, 1); if (song > 0.01 && (this.sing -= dt * song) < 0) { this.sing = 1.2 + 5 * this.dice(); const { trees } = a, t = trees[Math.floor(this.dice() * trees.length)]; if (t) audio.cue("bird", { at: { x: t.x, y: t.y + t.tall * 0.75, z: t.z } }); }
  }
  private drive(dt: number, s: { rain: number; wet: number; wind: number }): void {
    const { w, audio, box } = this, { car } = w, at = car.root.position, on = w.driving(); this.left = on ? 0 : this.left + dt; const running = this.left < 8, v = Math.abs(car.speed), g = w.grip[car.on]; if (!w.box) box.step(dt, car.speed, running, 9.81 * g.drag);
    // The lab turns the car no harder than its tyres hold, so it is on the edge just as it reaches that.
    let turn = this.heading === null || dt <= 0 ? 0 : (car.heading - this.heading) / dt; this.heading = car.heading; turn = Math.abs(turn) > 6 ? 0 : turn; const hold = 9.5 * g.mu, side = smoothstep(((Math.abs(turn) * v) / hold - 0.86) / 0.12), stop = car.braking && v > 6 ? 0.45 : 0; this.skid += (Math.max(side, stop) * smoothstep((v - 2.5) / 4) - this.skid) * towards(dt, 0.07); if (this.skid < 0.004) this.skid = 0;
    const works = { revs: box.revs, load: box.load }; if (box.revs > 40) { if (this.engine_?.alive) this.engine_.set(works); else this.engine_ = audio.cue("car-engine", { follow: at, values: works }); } else if (this.engine_) { this.engine_.stop(); this.engine_ = null; }
    const road = { speed: v, ...ground(g, car.on, s.wet), skid: this.skid, squeal: g.squeal, brake: car.braking && v > 0.1 ? 1 : 0 }; this.quiet = v > 0.12 ? 0 : this.quiet + dt; if (this.quiet < 0.6) { if (this.tyres?.alive) this.tyres.set(road); else if (v > 0.12) this.tyres = audio.cue("car-tyres", { follow: at, values: road }); } else if (this.tyres) { this.tyres.stop(); this.tyres = null; } this.bed("car-air", on && v > 3 ? 1 : v < 2 || !on ? 0 : 0.01, { speed: v });
  }
  private readonly doors = new Map<Car, boolean>();
  /** The driver's door of your own car, and of one just left with it still falling shut: heard as it comes off its lock, and as it meets it. */
  private door(): void { const { car } = this.w; if (!this.doors.has(car)) this.doors.set(car, false); for (const [c, was] of this.doors) { const a = c.ajar ?? 0, open = was ? a > 0.015 : a > 0.002; if (open !== was) { this.doors.set(c, open); if (c.root.visible) { const p = c.root.position, x = Math.cos(c.heading), z = Math.sin(c.heading); this.audio.cue(open ? "car-door-open" : "car-door-shut", { at: { x: p.x + 0.9 * x + 0.2 * z, y: p.y + 0.85, z: p.z - 0.9 * z + 0.2 * x } }); } } if (!open && c !== car) this.doors.delete(c); } }
  private bicycles(wet: number): void {
    const { w, audio } = this; for (const b of w.bikes ?? []) { let s = this.cycles.get(b); if (!s) this.cycles.set(b, (s = { h: null, rings: b.rings, knocks: b.knocks })); if (b.rings > s.rings) audio.cue("bike-bell", { follow: b.at }); if (b.knocks > s.knocks) audio.cue("bike-stand", { at: { ...b.at } }); s.rings = b.rings; s.knocks = b.knocks;
      const v = Math.abs(b.speed), g = w.grip[b.on]; if (v < 0.12 && b.pedal < 0.05 || !g) { if (s.h) { s.h.stop(); s.h = null; } continue; } const now = { speed: v, ...ground(g, b.on, wet), pedal: b.pedal, coast: b.coast, effort: b.effort, brake: b.brake, skid: b.skid }; if (s.h?.alive) s.h.set(now); else s.h = audio.cue("bike", { follow: b.at, values: now }); }
  }
  private flown: { of: string; far: number; pitch: number; wheels: number; crying: number } | null = null; private up: Handle | null = null; private wheels: Handle | null = null; private horn: Handle | null = null;
  /** Whatever is being flown: its engine where it is, the air going by, its wheels, and the horn. */
  private fly(eye: Vec3, dt: number, wet: number): void {
    const { w, audio } = this, f = w.flying?.() ?? null; if (this.flown && this.flown.of !== f?.of) { this.up?.stop(); this.wheels?.stop(); this.horn?.stop(); this.up = this.wheels = this.horn = null; this.flown = null; } if (!f) { this.bed("craft-air", 0, {}); return; }
    const d = away(f.at, eye), m = (this.flown ??= { of: f.of, far: d, pitch: 1, wheels: 0, crying: 0 }), going = dt > 0 ? (d - m.far) / dt : 0; m.far = d; m.pitch += ((Math.abs(going) > 300 ? m.pitch : 343 / (343 + Math.max(-170, going))) - m.pitch) * towards(dt, 0.15); const inside = f.inside ? 1 : 0, engine = { turn: f.turn, load: f.load, speed: f.speed, pitch: f.inside ? 1 : m.pitch, inside };
    if (this.up?.alive) this.up.set(engine); else if (f.turn > 0.03) this.up = audio.cue(`craft-${f.of}`, { follow: f.at, values: engine }); const by = 34 * (1 - Math.exp(-f.speed / 75)) * (f.inside ? 0.8 : d < 60 ? 1 : 0); this.bed("craft-air", by > 3 ? 1 : 0, { speed: by });
    m.wheels = f.on && f.roll > 0.3 ? 0 : m.wheels + dt; if (m.wheels < 0.4) { const g = w.grip[f.on ?? "asphalt"]!, road = { speed: f.on ? Math.min(80, f.roll) : 0, ...ground(g, f.on ?? "asphalt", wet), skid: f.skid, squeal: g.squeal, brake: f.brake ? 1 : 0, inside }; if (this.wheels?.alive) this.wheels.set(road); else if (f.on) this.wheels = audio.cue("craft-tyres", { follow: f.at, values: road }); } else if (this.wheels) { this.wheels.stop(); this.wheels = null; } if (f.touched > 0.3) audio.cue("craft-thud", { at: f.at, values: { fell: f.touched } });
    m.crying = f.stall > 0.05 ? 0 : m.crying + dt; if (f.horn && m.crying < 0.25) { const much = { much: Math.max(0.2, f.stall) }; if (this.horn?.alive) this.horn.set(much); else this.horn = audio.cue(`stall-${f.horn}`, { values: much }); } else if (this.horn) { this.horn.stop(); this.horn = null; }
  }
  /** The nearest few, one sound each. The rest are in the hum of the town. */
  private traffic(eye: Vec3, dt: number, wet: number): void {
    const { w, audio } = this; if ((this.pick -= dt) < 0) {
      this.pick = 0.25; const held = new Set(this.others.map((o) => o.car)), near = (c: Car): number => away(c.root.position, eye) * (held.has(c) ? 0.8 : 1);
      // One parked car in eight has somebody in it, waiting with the engine on: which is settled by where it stands.
      const idles = (c: Car): boolean => { const n = Math.sin(c.root.position.x * 12.9898 + c.root.position.z * 78.233) * 43758.5453; return n - Math.floor(n) < 0.125; }, list = [...w.traffic.filter((c) => near(c) < HEARD), ...w.parked.filter((c) => c.root.visible && near(c) < 30 && idles(c))].sort((a, b) => near(a) - near(b)).slice(0, NEAREST), want = new Set(list);
      this.others = this.others.filter((o) => { if (want.has(o.car) && o.handle.alive) return true; o.handle.stop(); return false; }); for (const car of list) if (!this.others.some((o) => o.car === car)) { const handle = audio.cue("car-passing", { follow: car.root.position, values: { revs: 780, load: 0.1, speed: Math.abs(car.speed) } }); if (handle) this.others.push({ car, box: new Gearbox(), handle, was: away(car.root.position, eye), pitch: 1 }); }
    }
    for (const o of this.others) { const { car } = o, g = w.grip[car.on], d = away(car.root.position, eye), going = dt > 0 ? (d - o.was) / dt : 0; o.was = d; o.pitch += ((Math.abs(going) > 45 ? 1 : 343 / (343 + going)) - o.pitch) * towards(dt, 0.12); o.box.step(dt, car.speed, true, 9.81 * g.drag); o.handle.set({ revs: o.box.revs, load: o.box.load, pitch: o.pitch, speed: Math.abs(car.speed), ...ground(g, car.on, wet) }); }
  }
  private crowd(eye: Vec3, dt: number): void {
    const seen = this.feet; for (const p of this.w.passers()) {
      if (!p.live || p.still || p.v < 0.2 || away(p.at, eye) > 16) { seen.delete(p); continue; } const { close, seconds } = p.walk, u = (((p.t / seconds) % 1) + 1) % 1; let f = seen.get(p); if (!f) { seen.set(p, (f = { was: u, made: "", stale: 0 })); continue; }
      // Their feet pass at `close`, so one comes down a quarter of the way round after each.
      const hit = close.some((c) => { const m = (c + 0.25) % 1; return f.was <= u ? f.was < m && m <= u : m > f.was || m <= u; }); f.was = u; f.stale -= dt; if (!hit) continue; if (f.stale < 0 || !f.made) { f.stale = 1.5; const h = this.w.town.cast({ x: p.at.x, y: p.at.y + 0.6, z: p.at.z }, { x: 0, y: -1, z: 0 }, 2); f.made = h ? this.w.made(h.mat) : "default"; } this.audio.cue("step-passer", { at: { x: p.at.x, y: p.at.y, z: p.at.z }, values: { surface: f.made, shoe: "shoes", speed: p.v } });
    }
  }
  /** How fast each of the two is falling, for when they land. */
  private falls(dt: number): void { if (dt > 0) for (const p of this.w.people) { const f = this.fell.get(p); if (!f) this.fell.set(p, { y: p.at.y, v: 0 }); else { const v = (f.y - p.at.y) / dt; f.y = p.at.y; f.v = v > 25 ? 0 : v > f.v ? v : f.v * Math.exp(-dt / 0.12); } } }

  step(s: Step, who: Someone): void {
    const { audio } = this, shoe = who.shoes as Shoe, fell = this.fell.get(who)?.v ?? 0, wet: Values = this.covered > 0.5 && this.indoors > 0.5 ? { wet: 0 } : {}; audio.cue(who.sex === "f" ? "step-her" : "step-him", { at: s.at, values: { surface: s.made, shoe, speed: s.speed, ...wet } }); if (fell > 2.2) { audio.cue("land", { at: s.at, values: { fell } }); this.fell.get(who)!.v = 0; }
    audio.cue(`cloth-${clothOf(who.fit)}`, { at: { x: s.at.x, y: s.at.y + 0.7, z: s.at.z }, values: { speed: s.speed } });
  }
}
/** What a tyre meets, in the terms its sound is made from. */
const ground = (g: Ground, on: string, wet: number): Values => { const soft = clamp(g.drag * 8 - 0.04, 0, 1); return { rough: on === "setts" ? 0.8 : g.rough * (g.drag > 0.02 ? 0.5 : 1), loose: g.loose, soft, film: wet * (1 - 0.8 * soft) }; };
