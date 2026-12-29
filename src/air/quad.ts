// The camera drone: four small rotors, each only able to turn faster or slower. Holding an angle, a place or a rate of
// turning is all done by its own little computer, as in a real one; without that it cannot be flown at all.
import { clamp, DEG, ease, G, wrap } from "./body.js";
import type { CraftKind, Quad } from "./craft.js";
import { Flight, type Hands } from "./flight.js";
import { SEA_LEVEL } from "./sky.js";
export class QuadFlight extends Flight {
  /** Each motor's push, 0 to 1. */ readonly motors = [0, 0, 0, 0]; /** Turns freely over and over, with nothing held. */ acro = false; /** How far the camera looks up, radians, and evened out against the leaning. */ look = -0.12; private readonly asks = [0, 0, 0]; private readonly keep = { x: 0, y: 0, z: 0, heading: NaN, on: false, high: false, run: false }; private readonly sums = { up: 0.4, x: 0, y: 0, p: 0, q: 0, r: 0 }; private throttle = 0;
  constructor(kind: CraftKind, override readonly spec: Quad) { super(kind, spec); }
  protected fresh(flying: boolean): number { this.motors.fill(flying ? 0.38 : 0); Object.assign(this.keep, { x: this.body.at[0], y: this.body.at[1], z: this.body.at[2], heading: NaN, on: false, high: flying, run: flying }); Object.assign(this.sums, { up: 0.38, x: 0, y: 0, p: 0, q: 0, r: 0 }); this.throttle = flying ? 0.38 : 0; this.look = -0.12; return 0; }
  protected fly(dt: number, h: Hands): void {
    const b = this.body, o = this.now, k = this.keep, s = this.sums, S = this.spec, I = b.inertia, q = b.w[0], r = -b.w[1], p = -b.w[2]; if (Number.isNaN(k.heading)) k.heading = o.heading; const free = this.acro || this.help === "none"; let wq: number, wp: number, wr: number, up: number; if (h.push > 0.05) k.run = true;
    if (free) { // Sticks ask for turning, finer near the middle; the lever is the motors'.
      const e = (x: number): number => x * (0.35 + 0.65 * x * x); wq = e(h.pitch) * 540 * DEG; wp = e(h.roll) * 620 * DEG; wr = e(h.yaw) * 360 * DEG; this.throttle = clamp(this.throttle + h.push * dt * 0.9, 0, 1); up = this.throttle; k.high = k.on = false; k.heading = o.heading; s.up = up;
    } else {
      const sn = Math.sin(o.heading), cs = Math.cos(o.heading), go = b.v[0] * sn - b.v[2] * cs, across = b.v[0] * cs + b.v[2] * sn, moves = Math.hypot(h.pitch, h.roll) > 0.04, most = S.lean * DEG; let lean: number, bank: number;
      if (moves || this.help === "some") { const top = S.fast, l = Math.max(1, Math.hypot(h.pitch, h.roll)); const vg = (-h.pitch / l) * top, va = (h.roll / l) * top; /* As fast as it is pushed, and no faster. */ lean = this.help === "some" ? h.pitch * most : clamp((go - vg) * 0.085 - 0.012 * go, -most, most); bank = this.help === "some" ? h.roll * most : clamp((va - across) * 0.085 + 0.012 * across, -most, most); k.on = false; s.x *= Math.exp(-dt); s.y *= Math.exp(-dt); }
      else { if (!k.on && Math.hypot(go, across) < 0.9) { k.on = true; k.x = b.at[0] + b.v[0] * 0.3; k.z = b.at[2] + b.v[2] * 0.3; } let vx = 0, vy = 0; if (k.on) { const dx = k.x - b.at[0], dz = k.z - b.at[2]; vx = clamp((dx * sn - dz * cs) * 1.3, -3, 3); vy = clamp((dx * cs + dz * sn) * 1.3, -3, 3); } const e = go - vx, f = vy - across; if (k.on) { s.x = clamp(s.x + e * dt * 0.09, -0.45, 0.45); s.y = clamp(s.y + f * dt * 0.09, -0.45, 0.45); } lean = clamp(e * 0.13 + s.x, -most, most); bank = clamp(f * 0.13 + s.y, -most, most); }
      wq = clamp((lean - o.pitch) * 8, -5, 5); wp = clamp((bank - o.bank) * 8, -5, 5); if (Math.abs(h.yaw) > 0.03) { wr = h.yaw * 1.9; k.heading = o.heading + b.w[1] * -0.12; } else { if (this.hold.heading !== null) k.heading = this.hold.heading; wr = clamp(wrap(k.heading - o.heading) * 4, -2, 2); }
      let climb = 0; if (Math.abs(h.push) > 0.04) { climb = h.push > 0 ? h.push * S.climb : h.push * S.sink; k.high = false; } else if (!k.high && Math.abs(b.v[1]) < 0.7) { k.high = true; k.y = b.at[1] + b.v[1] * 0.2; } if (this.hold.height !== null) { if (h.push) this.hold.height = null; else { k.high = true; k.y = this.hold.height; } } if (k.high) climb = clamp((k.y - b.at[1]) * 2, -S.sink, S.climb); climb = Math.max(climb, -(0.35 + 0.9 * o.over)); const e = climb - b.v[1]; s.up = clamp(s.up + e * dt * 0.22, 0.05, 0.85); up = (s.up + e * 0.10) / Math.max(0.55, Math.cos(o.pitch) * Math.cos(o.bank));
      if (o.ground && h.push <= 0) { k.run = false; k.on = k.high = false; k.heading = o.heading; s.x = s.y = 0; } if (!k.run) { up = 0; s.up = 0.3; wq = wp = wr = 0; }
    }
    // From turning asked for, to a push asked of each motor. Sideways twist is weak: it is all there is to turn it round with.
    const w = [q, r, p], ask = [wq, wr, wp], out = this.asks, live = free ? up > 0.02 : k.run; for (let i = 0; i < 3; i++) { const e = ask[i]! - w[i]!, key = (["q", "r", "p"] as const)[i]!; s[key] = live ? clamp(s[key] + e * dt * 6, -4, 4) : 0; out[i] = I[i]! * (e * (i === 1 ? 14 : 24) + s[key] * (i === 1 ? 4 : 8)); }
    const arms = S.arms, top = S.most; up = clamp(up, live ? 0.04 : 0, 0.92); const each = arms.map(([x, z, way]) => out[0]! / (4 * Math.abs(z)) * -Math.sign(z) + out[2]! / (4 * Math.abs(x)) * -Math.sign(x) + clamp(out[1]! / (4 * S.twist), -0.18 * top, 0.18 * top) * way), hi = Math.max(...each) / top, lo = Math.min(...each) / top; if (live) { if (up + hi > 1) up = 1 - hi; if (up + lo < 0.02) up = Math.min(0.9, 0.02 - lo); } this.want = each.map((e) => (live ? clamp(up + e / top, 0, 1) : 0)); this.lever = up;
  }
  private want = [0, 0, 0, 0];
  protected forces(dt: number): void {
    const S = this.spec, b = this.body, t = this.through, rho = this.air.rho, thin = rho / SEA_LEVEL, near = this.now.over + 0.05, lift = 1 + 0.25 * ease(0.35, 0.03, near); let sum = 0; const A = Math.PI * S.rotor ** 2, hover = Math.sqrt((b.mass * G) / 4 / (2 * rho * A)), in_ = ease(0.6, 1, -t[1] / hover) * ease(2.2, 1.4, -t[1] / hover) * (1 - ease(0.4, 1, Math.hypot(t[0], t[2]) / hover)) * 0.22; this.churn += dt * 21;
    S.arms.forEach(([x, z, way], i) => { const k = 1 - Math.exp(-dt / S.lag), on = this.over ? 0 : this.want[i]!; this.motors[i]! += (on - this.motors[i]!) * k; const m = this.motors[i]!, T = Math.max(0, m * S.most * thin * lift * (1 - in_ * (0.6 + 0.4 * Math.sin(this.churn + i * 2.1))) - 0.022 * t[1] * Math.sqrt(m)); sum += m; b.push(0, T, 0, x, 0.012, z); b.m[1] -= way * m * S.most * S.twist * thin; /* Blades moving through the air hold it back. */ b.push(-0.012 * t[0] * Math.sqrt(m), 0, -0.012 * t[2] * Math.sqrt(m), x, 0.012, z); });
    const v = this.now.speed, h = 0.5 * rho * v, sk = S.skin; b.push(-h * sk[2] * t[0], -h * sk[1] * t[1], -h * sk[0] * t[2], 0, 0, 0); for (let i = 0; i < 3; i++) b.m[i]! -= b.w[i]! * 0.0009; this.now.power = sum / 4; this.now.buffet = 0; this.now.stall = 0; this.steer = 0; this.braking = 0;
  }
  private churn = 0;
}
