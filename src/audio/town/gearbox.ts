// The car has no gears or revs of its own, only a speed. This works them out for the ear and for the dial: an automatic
// with six gears, and the throttle worked out backwards from how the car sped up. They change nothing about how it drives.
import { clamp, towards } from "../model/math.js";

const RATIOS = [3.7, 2.15, 1.45, 1.08, 0.86, 0.72], FINAL = 4.05, WHEEL = 0.31, SHIFT = 0.24;
export const IDLE = 780, MOST = 6200;
const revsAt = (speed: number, gear: number): number => ((Math.abs(speed) / WHEEL) * 60 * RATIOS[gear] * FINAL) / (2 * Math.PI);
export class Gearbox {
  gear = 0; revs = 0; /** 0 on the overrun, 1 flat out. */ load = 0; private shifting = 0; private since = 9; private was: number | null = null; private pull = 0; private rise = 0;
  /** `drag`: how hard the ground holds the car back, in metres a second squared. */
  step(dt: number, speed: number, on: boolean, drag = 0): this {
    if (dt <= 0) return this; const v = Math.abs(speed), gain = this.was === null ? 0 : (v - this.was) / dt; this.was = v; this.since += dt; this.shifting = Math.max(0, this.shifting - dt);
    if (!on) { this.revs += (0 - this.revs) * towards(dt, 0.28); if (this.revs < 25) this.revs = 0; this.load = 0; this.gear = 0; return this; }
    // vehicles.ts: it gains 7.5 (1 - v / 42) for a full throttle, and always loses 0.12 v and the ground's drag. A knock is not a throttle.
    const asked = Math.abs(gain) > 14 ? 0 : clamp((gain + v * 0.12 + drag) / (7.5 * Math.max(0.15, 1 - v / 42)), 0, 1); this.pull += (asked - this.pull) * towards(dt, 0.09);
    // Once it stops gaining there is nothing left to hold a low gear for.
    this.rise += (clamp(gain, 0, 8) - this.rise) * towards(dt, 0.6); const eager = this.pull * (0.5 + 0.5 * clamp(this.rise / 1.2, 0, 1));
    // Up late when pushed and early when not; down well under that, so it never hunts.
    const up = 2150 + 3500 * eager ** 1.3, down = 1150 + 1500 * eager ** 2; if (this.since > 0.7) { if (this.gear < RATIOS.length - 1 && revsAt(v, this.gear) > up) this.change(1); else if (this.gear > 0 && revsAt(v, this.gear) < down && revsAt(v, this.gear - 1) < up * 0.86) this.change(-1); }
    // Pulling away, the clutch slips: the engine is ahead of the wheels.
    const want = clamp(Math.max(revsAt(v, this.gear), IDLE + (this.gear === 0 ? 1500 * this.pull * clamp(1 - v / 7, 0, 1) : 0)), IDLE, MOST);
    this.revs += (want - this.revs) * towards(dt, this.shifting ? 0.09 : this.revs < 400 ? 0.12 : 0.055); this.load = this.pull * (this.shifting > 0 ? 0.25 : 1); return this;
  }
  private change(by: number): void { this.gear += by; this.since = 0; this.shifting = SHIFT; }
}
