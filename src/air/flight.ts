// One aircraft in the air of the town. Everything that moves it is a push on it from the air, its engines or the ground;
// the help only moves the controls, as a pilot would, and never the aircraft.
import { Body, clamp, G, type V, wrap } from "./body.js";
import { type CraftKind, type Spec } from "./craft.js";
import { airAt, type Air, SEA_LEVEL, windAt } from "./sky.js";
import { Foot, type Ground, scrape, wade } from "./wheels.js";
/** What the player's hands ask for, -1 to 1: nose up, right wing down, nose right, and more or less push (or up and down). */
export interface Hands { pitch: number; roll: number; yaw: number; push: number; brake: boolean }
export const still = (): Hands => ({ pitch: 0, roll: 0, yaw: 0, push: 0, brake: false });
/** The town, as far as an aircraft needs it. */
export interface Around { /** What is under a place, looking down from `from`. */ floor(x: number, z: number, from: number): Ground | null; /** How high the water is there now, if there is any. */ sea(x: number, z: number): number | null; /** How thick the cloud is, 0 to 1. */ cloud(x: number, y: number, z: number): number; /** Metres a second. */ wind: number; time: number }
/** How much is done for the pilot: all of it, with limits; only steadying, as it comes; or nothing. */
export type Help = "full" | "some" | "none"; export const HELPS: Help[] = ["some", "full", "none"];
const STEP = 1 / 240;
export abstract class Flight {
  readonly body: Body; readonly feet: Foot[]; help: Help = "some"; /** Why it is over, if it is. */ over: string | null = null; /** Set to hold a height above the sea, a heading in radians, a speed by the dial. */ readonly hold: { height: number | null; heading: number | null; speed: number | null } = { height: null, heading: null, speed: null };
  /** The dials. Metres and metres a second, radians. `dial` is speed as the air pushes on it, which is what lifts. */ readonly now = { speed: 0, dial: 0, mach: 0, height: 0, over: 99, climb: 0, heading: 0, pitch: 0, bank: 0, angle: 0, slip: 0, g: 1, power: 0, stall: 0, ground: false, cloud: 0, buffet: 0, limit: "" as "" | "slow" | "fast" };
  /** Where its lever is, 0 to 1, and past 1 the burner is lit. */ lever = 0; brake = false; readonly air: Air = airAt(0); /** Through the air, its own axes. */ readonly through: V = [0, 0, 0]; /** The wind where its middle, its two sides and its tail are, own axes, the last three against the first. */ readonly gusts: V[] = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]; protected readonly windHere: V = [0, 0, 0];
  /** Metres a second into the ground at the last touch, for whoever makes the noise. */ touched = 0; /** Scraping, and wading, 0 to 1. */ scraping = 0; wading = 0; protected left = 0;
  /** What was asked of it last. */ readonly asked: Hands = still();
  constructor(readonly kind: CraftKind, readonly spec: Spec) { this.body = new Body(spec.mass, [...spec.inertia]); this.feet = spec.legs.map((l) => new Foot(l, spec.mass)); }
  /** Put it somewhere, going some way, with nothing left over from before. */
  start(at: V, heading: number, speed = 0, flying = speed > 0): void {
    const b = this.body; b.at[0] = at[0]; b.at[1] = at[1]; b.at[2] = at[2]; b.v[0] = Math.sin(heading) * speed; b.v[1] = 0; b.v[2] = -Math.cos(heading) * speed; b.w.fill(0); b.felt[0] = 0; b.felt[1] = G; b.felt[2] = 0; this.over = null; this.left = 0; this.hold.height = this.hold.heading = this.hold.speed = null; this.scraping = this.wading = this.touched = 0; for (const f of this.feet) f.in_ = f.load = f.roll = 0; this.lever = 0; airAt(at[1], this.air); b.face(heading, this.fresh(flying, speed)); this.now.ground = !flying; this.read(); if (flying) this.settle();
  }
  /** Found flying: everything as it would be had it flown like this for a while. */ protected settle(): void { /* Rotors hang where they are put. */ }
  /** Everything of its own as it is at the start, on the ground or in the air; answers how far its nose is up. */ protected abstract fresh(flying: boolean, speed: number): number;
  /** Move the controls. */ protected abstract fly(dt: number, h: Hands): void;
  /** Push on it. */ protected abstract forces(dt: number): void;
  /** How far down its middle stands with its wheels just touching. */ get stands(): number { return -Math.min(...this.spec.legs.map((l) => l.at[1] + l.rest * 0.9)); }
  private readonly p: V = [0, 0, 0]; private readonly u: V = [0, 0, 0]; private readonly under: (Ground | null)[] = []; private readonly seas: (number | null)[] = [];
  protected get wheelsOut(): number { return 1; }
  step(dt: number, hands: Hands, w: Around): void {
    if (!(dt > 0)) return; const b = this.body, s = this.spec, c = s.corners; dt = Math.min(dt, 0.1);
    airAt(b.at[1], this.air); const middle = w.floor(b.at[0], b.at[2], b.at[1] + 0.5), sea = w.sea(b.at[0], b.at[2]), low = Math.max(middle?.y ?? -1e9, sea ?? -1e9); this.now.over = low > -1e8 ? Math.max(0, b.at[1] - this.stands - low) : Math.max(0, b.at[1]);
    const near = b.at[1] - low < s.size * 0.8 + 6 + Math.abs(b.v[1]) * dt * 2; this.feet.forEach((f, i) => { if (!near || this.wheelsOut < 0.97) { f.under = null; return; } const p = b.place(this.p, s.legs[i]!.at); f.under = w.floor(p[0], p[2], p[1] + Math.max(0.6, s.legs[i]!.give * 2)); }); c.forEach((q, i) => { if (!near) { this.under[i] = null; this.seas[i] = null; return; } const p = b.place(this.p, q.at); this.under[i] = w.floor(p[0], p[2], p[1] + Math.min(0.8, 0.04 + s.size * 0.4) /* a small one under a ledge is not on it */ + Math.max(0, -b.v[1]) * dt * 2); this.seas[i] = w.sea(p[0], p[2]); });
    const cloud = (this.now.cloud = w.cloud(b.at[0], b.at[1], b.at[2])), rough = cloud * 2.6, over = this.now.over + 2, half = s.size * 0.4, side = [[0, 0, 0], [-half, 0, 0], [half, 0, 0], [0, 0, half * 1.1]] as V[]; side.forEach((q, i) => { const p = b.place(this.p, q); windAt(this.u, p[0], p[1], p[2], w.time, w.wind, over, rough); if (!i) { this.windHere[0] = this.u[0]; this.windHere[1] = this.u[1]; this.windHere[2] = this.u[2]; } b.own(this.gusts[i]!, this.u[0] - this.windHere[0], this.u[1] - this.windHere[1], this.u[2] - this.windHere[2]); });
    this.brake = hands.brake; Object.assign(this.asked, hands); let hit = 0, scraped = 0, wet = 0; this.touched = 0; const n = Math.max(1, Math.ceil(dt / STEP - 1e-6)), h = dt / n, share = 1 / Math.max(3, c.length - 2);
    for (let i = 0; i < n; i++) {
      this.read(); if (!this.over) this.fly(h, hands); this.forces(h); let on = 0;
      for (const f of this.feet) { const came = f.step(b, h, this.steer, this.over ? 1 : this.braking); if (came > this.touched) this.touched = came; if (f.load > 0) on++; } if (this.touched > s.hurt) hit = Math.max(hit, this.touched); this.now.ground = on > 0;
      for (let k = 0; k < c.length; k++) { const g = this.under[k]; if (g) { const x = scrape(b, c[k]!.at, g, share); if (x > 0) { scraped = 1; if (x > s.hurt * 0.8) hit = Math.max(hit, x); } } const y = this.seas[k]; if (y !== null && y !== undefined) { const x = wade(b, c[k]!.at, y, share, s.floats); if (x > 0) { wet = 1; if (x > s.hurt * 1.4) hit = Math.max(hit, x); } } }
      b.step(h); if (!Number.isFinite(b.at[0] + b.at[1] + b.at[2] + b.v[0] + b.v[1] + b.v[2] + b.w[0] + b.q[3])) { this.over = "lost"; b.v.fill(0); b.w.fill(0); b.at[1] = 500; b.face(0); break; }
    } this.scraping = scraped; this.wading = wet; if (hit && !this.over) this.over = wet ? "It hit the water too hard" : "It hit the ground too hard"; if (wet && !this.over && this.type !== "quad" && Math.hypot(...b.v) < 4) this.over = "It is down on the water"; if (wet && !this.over && this.type === "quad") this.over = "It is in the water"; this.read();
  }
  get type(): Spec["type"] { return this.spec.type; }
  /** Which way the nosewheel points, -1 to 1, and how hard the brakes are on. */ protected steer = 0; protected braking = 0;
  /** Something other than the ground: a wall, a tree. `n` points out of it. Answers whether that ended it. */
  strike(at: V, n: V, deep: number): boolean {
    const b = this.body, v = b.speedOf(this.p, at), into = -(v[0] * n[0] + v[1] * n[1] + v[2] * n[2]), all = Math.hypot(v[0], v[1], v[2]); b.at[0] += n[0] * deep; b.at[1] += n[1] * deep; b.at[2] += n[2] * deep; if (into <= 0) return false;
    const r = b.own(this.u, n[0], n[1], n[2]), I = b.inertia, x = at[1] * r[2] - at[2] * r[1], y = at[2] * r[0] - at[0] * r[2], z = at[0] * r[1] - at[1] * r[0], j = (into * 1.25) / (1 / b.mass + (x * x) / I[0] + (y * y) / I[1] + (z * z) / I[2]); for (let i = 0; i < 3; i++) b.v[i]! += (n[i]! * j) / b.mass; b.w[0] += (x * j) / I[0]; b.w[1] += (y * j) / I[1]; b.w[2] += (z * j) / I[2]; for (let i = 0; i < 3; i++) b.w[i] = clamp(b.w[i]!, -12, 12);
    if (into > this.spec.hurt || (this.type !== "quad" && all > 14)) this.over ??= "It hit something"; return this.over !== null;
  }
  private readonly tilt: V = [0, 0, 0];
  protected read(): void {
    const b = this.body, t = this.through, o = this.now; b.own(t, b.v[0] - this.windHere[0], b.v[1] - this.windHere[1], b.v[2] - this.windHere[2]); const s = Math.hypot(t[0], t[1], t[2]); o.speed = s; o.dial = s * Math.sqrt(this.air.rho / SEA_LEVEL); o.mach = s / this.air.sound; o.height = b.at[1]; o.climb = b.v[1]; o.angle = s > 2 ? Math.atan2(-t[1], -t[2]) : 0; o.slip = s > 2 ? Math.asin(clamp(t[0] / s, -1, 1)) : 0; const a = b.attitude(this.tilt); o.heading = a[0]; o.pitch = a[1]; o.bank = a[2]; o.g = b.felt[1] / G;
  }
  /** How it is climbing, radians. */ protected get path(): number { const v = this.body.v; return Math.atan2(v[1], Math.max(3, Math.hypot(v[0], v[2]))); }
  /** Asked to hold a height: how fast to climb for it. */
  protected towards(most: number): number { return this.hold.height === null ? 0 : clamp((this.hold.height - this.body.at[1]) * 0.16, -most, most); }
  protected turnTo(): number { return this.hold.heading === null ? 0 : wrap(this.hold.heading - this.now.heading); }
  /** Start or stop holding what it is doing now. */
  toggleHold(): boolean { const h = this.hold, on = h.height === null; h.height = on ? this.body.at[1] : null; h.heading = on ? this.now.heading : null; h.speed = on ? this.now.dial : null; return on; }
}
