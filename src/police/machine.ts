// How the police motorbike goes: the bicycle's two wheels in line (town/cycle.ts), that fall and are steered under
// themselves, with an engine, six gears, real brakes and springs. Nothing here draws; scripts/motor.ts runs it in node.
import * as THREE from "three";
import { Cycle, type Air, type Ask, type Terrain } from "../town/cycle.js";
import { GRIP, tyreOf } from "../town/surfaces.js";
import { MOTOR } from "./motorbike.js";
const G = 9.81, L = MOTOR.base, R = MOTOR.wheel, SUB = 1 / 240, TAU = Math.PI * 2, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, wrap = (a: number): number => a - TAU * Math.round(a / TAU), RPM = 60 / TAU;
/** Machine and rider together, and where their weight is: ahead of the back axle, and above the ground. */ export const MASS = 365, AHEAD = 0.72, TALL = 0.64, /** How much harder it is to tip than a point there would be. */ SPREAD = 1.22;
/** Turns of the engine for one of the back wheel. */ export const GEARS = [11.9, 8.5, 6.75, 5.7, 5.05, 4.55] as const;
/** Turns a minute: ticking over, where the red begins, and where it gives no more. */ export const REVS = { idle: 1150, red: 8300, most: 8800 } as const;
/** The most it pulls, in newton metres, by how fast it turns. */
export const pull = (rpm: number): number => 112 * (0.62 + 0.38 * smooth(rpm, 1200, 5200) - 0.24 * smooth(rpm, 6600, REVS.most)) * (1 - smooth(rpm, REVS.most - 260, REVS.most));
/** The furthest it is ever laid over, in the dry. */ export const LAID = 0.76;
export class Machine extends Cycle {
  protected override readonly size = MOTOR; /** Turns a minute. */ rpm: number = REVS.idle; /** The engine is running. */ running = false; /** How far the twist grip is turned. */ throttle = 0; private changing = 0; private since = 9;
  /** The springs: how far the front and the back have gone down, in metres, from where they stand by themselves. */ readonly dip: [number, number] = [0, 0]; private readonly dipV: [number, number] = [0, 0]; private readonly was: [number, number] = [0, 0];
  /** 1 to 6, or 0 out of gear. */ get cog(): number { return this.stopped ? 0 : this.gear + 1; } /** Of the engine's limit, 0 to 1. */ get revs(): number { return this.rpm / REVS.most; }
  override get mass(): number { return MASS; }
  /** The engine by itself: starting, ticking over, dying away. */
  idle(dt: number, on: boolean): void { this.running = on; const to = on ? REVS.idle + (this.rpm < 200 ? 900 : 0) : 0; this.rpm += (to - this.rpm) * (1 - Math.exp(-(on ? 7 : 3.2) * dt)); this.throttle *= Math.exp(-9 * dt); this.spring(dt, 0); }
  private spring(dt: number, along: number): void {
    // Weight goes on the front as it slows and on the back as it pulls; a bump goes into the springs before the body feels it.
    const load = clamp((along * TALL) / (L * G), -0.6, 0.6), to = [load * -0.085, load * 0.070] as const, n = Math.max(1, Math.ceil(dt * 240)), h = dt / n; for (const k of [0, 1] as const) { /* 0 is the front here, 1 the back. */ const y = this.rise[k ? 0 : 1], jolt = dt > 0 ? clamp((y - this.was[k]) / dt, -3, 3) : 0; this.was[k] = y; if (Math.abs(jolt) > 0.05) this.dipV[k] += jolt * 0.55 * Math.min(1, dt * 30); for (let i = 0; i < n; i++) { this.dipV[k] += ((to[k] - this.dip[k]) * 190 - this.dipV[k] * 17) * h; this.dip[k] = clamp(this.dip[k] + this.dipV[k] * h, -0.045, 0.062); } }
  }
  override place(at: THREE.Vector3, yaw: number, ground: Terrain): void { super.place(at, yaw, ground); this.rpm = 0; this.running = false; this.throttle = 0; this.dip[0] = this.dip[1] = this.dipV[0] = this.dipV[1] = 0; this.was[0] = this.rise[1]; this.was[1] = this.rise[0]; }
  override step(dt: number, ask: Ask, air: Air, ground: Terrain): void {
    this.hit = 0; if (dt <= 0) return; const grip = GRIP[tyreOf(this.made)], mu = 1.02 * grip.mu * (1 - 0.36 * air.wet), n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n, m = MASS, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), head = this.speed - (air.wind.x * sin + air.wind.z * cos) * 0.6, hill = Math.sin(this.pitch), before = this.speed; this.running = true; let hardest = 0;
    // The twist grip follows the hand; let go, it snaps shut. `stand` asks for all of it, and gears held to the red.
    const go = clamp(ask.go, 0, 1) * (ask.stand ? 1 : 0.62), shut = this.changing > 0.06; this.throttle += (go - this.throttle) * (1 - Math.exp(-(go > this.throttle ? 7 : 16) * dt)); this.effort = this.throttle; this.since += dt; this.changing = Math.max(0, this.changing - dt); this.waited = this.stopped ? this.waited + dt : 0;
    const turns = (g: number): number => (Math.abs(this.speed) / R) * GEARS[g]! * RPM; if (!this.changing && this.since > 0.45) { const now = turns(this.gear), up = THREE.MathUtils.lerp(3300, 8100, smooth(this.throttle, 0.25, 0.98)), down = THREE.MathUtils.lerp(1750, 4700, smooth(this.throttle, 0.45, 1)); if (now > up && this.gear < 5) { this.gear++; this.changing = 0.20; this.since = 0; } else if (this.gear > 0 && now < down && turns(this.gear - 1) < 7600) { this.gear--; this.changing = 0.16; this.since = this.brake > 0.2 ? 0.15 : 0; } }
    const ratio = GEARS[this.gear]!;
    // Brakes on both wheels, and nothing locks: the back is let off when it has no weight, the front before it slides.
    const back = this.speed > 0.05 ? clamp(ask.back, 0, 1) : 0, squeeze = ask.hard ? 1 : back * 0.60; this.brake += (squeeze - this.brake) * (1 - Math.exp(-(squeeze > this.brake ? 9 : 15) * dt)); const most = Math.min(mu * 0.86, (L - AHEAD) / TALL * 0.92) * G; let slow = this.brake * 1.02 * G, drag = 0; if (slow > most) { drag = clamp((slow - most) / slow, 0, 0.35); slow = most; }
    this.turn += (clamp(ask.turn, -1, 1) - this.turn) * (1 - Math.exp(-5.2 * dt)); if (!ask.turn && Math.abs(this.turn) < 0.002) this.turn = 0;
    for (let i = 0; i < n; i++) {
      let v = this.speed; const goes = Math.abs(v), wheel = turns(this.gear);
      // The clutch slips until the wheel has caught the engine up; after that they turn together.
      const slips = wheel < REVS.idle + 1300 * this.throttle, held = shut ? wheel * (0.75 + 0.25 * Math.min(1, goes)) : slips ? REVS.idle + 3000 * this.throttle : wheel; this.rpm += (Math.max(REVS.idle * 0.96, held) - this.rpm) * (1 - Math.exp(-(shut || slips ? 13 : 34) * h));
      let force = 0; if (!this.stopped && !shut) force = (pull(this.rpm) * this.throttle * ratio * 0.93) / R - (slips || slow > 0.3 ? 0 : (1 - Math.min(1, this.throttle * 4)) * (6 + this.rpm * 0.0021) * ratio / R) * smooth(goes, 0.6, 2.5); const top = Math.min(mu * 0.80, (AHEAD / TALL) * 0.62) * m * G; force = Math.min(force, top);
      let a = (force - (goes > 0.02 ? Math.sign(v) * (0.016 + 0.4 * grip.drag) * m * G : 0) - 0.5 * 1.2 * 0.62 * head * Math.abs(head) * (goes > 0.4 ? 1 : 0) - m * G * hill * (this.stopped ? 0 : 1)) / (m * 1.05); if (goes > 0.01) a -= Math.sign(v) * slow;
      if (this.stopped) { /* Feet on the ground: it stays, or is walked backward. */ const w = ask.back > 0.1 && !ask.hard && this.waited > 1 ? -0.5 * ask.back : 0; a = clamp((w - v) * 4, -0.8, 0.8); if (this.throttle > 0.06) this.stopped = false; }
      const v1 = v + a * h; if (!this.stopped && go < 0.02 && v > 0 && v1 < 0.5) { this.stopped = true; v = Math.max(0, v1); } else v = v1; if (!this.stopped && v < -0.1) this.stopped = true; this.speed = v;
      // How far over a turn needs it to be; the front wheel is steered the wrong way first to get it there.
      const vv = Math.max(goes, 0.25), side = Math.min(Math.tan(ask.stand ? LAID : 0.60), 0.80 * mu) * G * (1 - 0.40 * this.brake), rate = this.turn * Math.min(vv / 4.6, side / vv), aim = clamp(Math.atan((vv * rate) / G), -LAID, LAID), sure = smooth(goes, 1.8, 4.2), flat = Math.atan((L * rate) / vv);
      // No quicker from side to side than somebody can throw it.
      const want = clamp(4.0 * (aim - this.lean), -1.55, 1.55), fall = 7.2 * (this.leanV - want), law = clamp((L / (vv * vv)) * (G * Math.tan(this.lean) + (TALL * SPREAD * fall) / Math.cos(this.lean)), -0.7, 0.7), limit = goes < 2 ? 0.40 : Math.min(0.40, Math.atan((L * Math.max(mu, 0.3) * G * 1.2) / (goes * goes)) + 0.012), to = clamp(sure * law + (1 - sure) * flat, -limit, limit);
      this.steerV += ((to - this.steer) * 900 - this.steerV * 52) * h; this.steerV = clamp(this.steerV, -6, 6); this.steer += this.steerV * h;
      let cross = (v * Math.abs(v) * Math.tan(this.steer)) / L; const can = Math.sqrt(Math.max(0.06, 1 - Math.min(0.94, slow / Math.max(0.1, mu * G)) ** 2)) * mu * G; let slides = 0; if (Math.abs(cross) > can) { slides = clamp((Math.abs(cross) - can) / can, 0, 1); cross = Math.sign(cross) * can; }
      const free = (G * Math.sin(this.lean) - cross * Math.cos(this.lean)) / (TALL * SPREAD), helped = 40 * ((this.stopped ? 0 : aim) - this.lean) - 11 * this.leanV, k = Math.max(1 - sure, slides); this.leanV += (free * (1 - k) + helped * k) * h; this.lean = clamp(this.lean + this.leanV * h, -LAID - 0.03, LAID + 0.03);
      const yaw = (goes > 0.05 ? cross / v : 0) * h, s0 = Math.sin(this.yaw), c0 = Math.cos(this.yaw), z0 = MOTOR.rear, x = this.at.x + s0 * z0 + s0 * v * h, z = this.at.z + c0 * z0 + c0 * v * h; this.yaw = wrap(this.yaw + yaw); this.at.x = x - Math.sin(this.yaw) * z0; this.at.z = z - Math.cos(this.yaw) * z0;
      this.roll[0] = wrap(this.roll[0] + (v * h) / R); this.roll[1] = wrap(this.roll[1] + (v * h) / (R * Math.max(0.6, Math.cos(this.steer)))); hardest = Math.max(hardest, drag, slides); this.felt.across += (cross - this.felt.across) * (1 - Math.exp(-10 * h));
    }
    this.skid += ((Math.abs(this.speed) > 0.8 ? hardest : 0) - this.skid) * (1 - Math.exp(-18 * dt)); this.felt.along += ((this.speed - before) / dt - this.felt.along) * (1 - Math.exp(-11 * dt)); this.bump(ground); this.stand(dt, ground); this.spring(dt, this.felt.along); if (this.stopped && Math.abs(this.speed) < 0.004) this.speed = 0;
  }
}
