// Two hands on a steering wheel that goes round further than arms do. Each goes with the rim as far as its arm likes, then lets go and
// takes hold again on the other side of where it began, never both at once, and the wheel turns no faster than the hands that turn it; on a long straight one of them comes down to the lap.
/** How far a hand goes with the rim, and where it takes hold again, in radians from a quarter to three: up over the top, and down, where knees are. */
const UP = { most: 1.5, back: 1.1 }, DOWN = { most: 0.5, back: 0.4 }, /** Seconds from letting go to holding again: at ease, and with a good way still to turn. */ MOVE = 0.30, QUICK = 0.21, /** The fastest a wheel is turned, radians a second. */ FAST = 8, clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v)), ease = (t: number): number => t * t * (3 - 2 * t);
export class Steer {
  /** Where each hand is round the rim, from its own side of it, the way the wheel is turned to the left. */ readonly at = [0, 0];
  /** How far each has come down to the lap. */ readonly rest = [0, 0];
  private readonly t = [1, 1]; private readonly from = [0, 0]; private readonly to = [0, 0]; private was = NaN; private rate = 0; private calm = 0; private straight = 0; lap = false; private turn = 0; private move = MOVE; /** How far the wheel has been turned: what it was asked for, or as near as the hands have got. */ angle = 0;
  /** How far off the rim, 0 to 1. */ off(k: number): number { return Math.sin(Math.PI * this.t[k]!); }
  /** Its fingers are round the rim. */ shut(k: number): boolean { return (this.t[k]! < 0.12 || this.t[k]! > 0.72) && this.rest[k]! < 0.12; }
  private go(k: number, to: number): void { this.t[k] = 0; this.from[k] = this.at[k]!; this.to[k] = to; }
  /** `want`: how far the wheel is to be turned. `on`: they sit there and hold it. */
  step(dt: number, want: number, on: boolean, speed: number): void {
    const from = this.angle, left = want - from; let d = dt > 0 ? clamp(left * (1 - Math.exp(-16 * dt)), -FAST * dt, FAST * dt) : 0;
    if (on && !Number.isNaN(this.was)) for (const k of [0, 1]) { /* A hand that has hold of it at the end of its reach stops it until the other has hold too, or it may let go itself. */ if (this.t[k]! < 1 || this.rest[k]! > 0) continue; const up = k ? 1 : -1, a = this.at[k]! * up, e = d * up; d = clamp(e, Math.min(0, -DOWN.most - 0.06 - a), Math.max(0, UP.most + 0.06 - a)) * up; }
    const angle = this.angle = from + d; if (Math.abs(left) > 0.5) this.move = QUICK; else if (this.t[0]! >= 1 && this.t[1]! >= 1) this.move = MOVE;
    if (!on || Number.isNaN(this.was)) { this.was = angle; this.at.fill(clamp(angle, -0.3, 0.3)); this.t.fill(1); this.rest.fill(0); this.rate = this.calm = this.straight = 0; this.lap = false; return; } if (dt <= 0) return;
    this.was = angle; this.rate += (d / dt - this.rate) * (1 - Math.exp(-12 * dt)); this.calm = Math.abs(this.rate) < 0.35 ? this.calm + dt : 0; this.straight = Math.abs(angle) < 0.12 && speed > 5 ? this.straight + dt : 0;
    for (const k of [0, 1]) {
      const up = k ? 1 : -1; if (this.t[k]! < 1) { /* The place it is going to goes on turning too. */ this.to[k] = clamp(this.to[k]! + d, -1.2, 1.2); this.t[k] = Math.min(1, this.t[k]! + dt / this.move); this.at[k] = this.from[k]! + (this.to[k]! - this.from[k]!) * ease(this.t[k]!); continue; }
      const high = (this.at[k]! + d) * up; this.at[k] = clamp(high, -DOWN.most - 0.06, UP.most + 0.06) * up;
      if (this.t[1 - k]! < 1 || this.rest[1 - k]! > 0.05) continue; /* At the end of its reach with more to come; or near it, and the other has further to go: so that the wheel need not wait. */ const more = want - angle, on_ = more * up > 0, room = on_ ? UP.most - high : DOWN.most + high, other = -this.at[1 - k]! * up, spare = on_ ? DOWN.most + other : UP.most - other;
      if (Math.abs(more) > 0.02 && (room < 0.02 || (Math.abs(more) > 0.6 && room < 0.8 && spare > room + 0.2))) this.go(k, (on_ ? -DOWN.back : UP.back) * up);
      else if (this.calm > 0.5 && Math.abs(this.at[k]! - clamp(angle, -0.3, 0.3)) > 0.32) this.go(k, clamp(angle, -0.3, 0.3)); }
    // Nothing to do for a good while: the hand further from the door has a rest, for as long as the road is straight.
    if (this.straight === 0 || this.straight > 26 + 6 * Math.sin(this.turn * 2.4)) { if (this.lap) { this.turn++; this.straight = 0; } this.lap = false; } else if (this.straight > 9 + 4 * Math.sin(this.turn * 1.7)) this.lap = true;
    this.rest[0] = clamp(this.rest[0]! + (this.lap ? dt / 0.9 : -dt / 0.45), 0, 1); if (this.rest[0]! > 0.98) this.at[0] = clamp(angle, -0.3, 0.3);
  }
}
