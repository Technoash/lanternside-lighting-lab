// What the controller's motors say. In a car it is the game's own mix: the engine very lightly, the ground under the wheels, tyres
// that slide or drag, each gear going in, and a thump for whatever is run into. The rest is in the same measure: shots, landings,
// the shaking before a stall, and a hull coming down on the water.
import type { Pad } from "./pad.js";
/** What there is to feel in this frame. Speeds in metres a second. */
export interface Felt {
  car?: { speed: number; /** Of its most, 0 to 1. */ revs: number; load: number; gear: number; /** How rough the ground is (town/surfaces.ts). */ rough: number; /** Across, against what the tyres hold: past 1 they slide. */ slip: number; /** The brakes hard on. */ brake: boolean; y: number };
  bike?: { speed: number; rough: number; hit: number }; boat?: { rev: number; slam: number }; craft?: { buffet: number; touched: number; rolling: number; scraping: number; over: boolean };
  /** Somebody on foot: how high they are, and not while the water has them. */ foot?: { y: number; who: number };
}
const LAST = 50, clamp = (x: number, a = 0, b = 1): number => Math.max(a, Math.min(b, x)), smooth = (x: number, a: number, b: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export class Rumble {
  on = true; /** The player's own measure of all of it. */ strength = 0.7; /** What was sent last, for the checks. */ readonly sent = { light: 0, heavy: 0 }; private at = 1; private readonly thumps: { light: number; heavy: number; left: number }[] = []; private was: Felt = {}; private falls = 0; private up = 0; private grain = 0; private shift = 0;
  constructor(private readonly pad: Pad) {}
  /** One blow, 0 to 1 on each motor, for so many seconds. */ hit(heavy: number, light = heavy * 0.5, left = 0.18): void { if (heavy > 0.02 || light > 0.02) this.thumps.push({ light: clamp(light), heavy: clamp(heavy), left }); }
  step(dt: number, f: Felt): void {
    if (dt <= 0) return; const w = this.was; this.was = f; let light = 0, heavy = 0, lock = 0; this.grain = (this.grain * 16807 + 1) % 2147483647; const rnd = 0.6 + 0.8 * (this.grain / 2147483647);
    if (f.car) {
      const c = f.car, o = w.car, v = Math.abs(c.speed); light += 0.03 + 0.07 * c.revs * c.revs * (0.5 + 0.5 * c.load); heavy += Math.min(0.6, Math.max(0, c.rough - 0.12) * 0.75 * smooth(v, 0.5, 12)) * rnd; const slide = smooth(c.slip, 1, 1.4) * smooth(v, 2, 5); light += 0.35 * slide; heavy += 0.15 * slide; if (c.brake && v > 2) { lock = 0.45 * smooth(v, 2, 7); heavy += lock; }
      if (o) { const climbs = (c.y - o.y) / dt, bump = Math.abs(climbs - this.up); this.up += (climbs - this.up) * Math.min(1, dt * 6); if (Math.abs(climbs) < 8 && v > 0.5) heavy += Math.min(0.6, Math.max(0, bump - 0.25)); if (c.gear !== o.gear) this.shift = 0.06; const jolt = Math.abs(c.speed - o.speed); if (jolt > 1.2 && jolt / dt > 25) this.hit(Math.min(1, jolt / 8)); } if (this.shift > 0) { this.shift -= dt; heavy += 0.25; }
    } else this.up = this.shift = 0;
    if (f.bike) { const b = f.bike; heavy += Math.min(0.4, Math.max(0, b.rough - 0.12) * 0.5 * smooth(Math.abs(b.speed), 0.5, 7)) * rnd; if (b.hit > 0.6) this.hit(b.hit / 6); }
    if (f.boat) { light += 0.03 + 0.08 * f.boat.rev * f.boat.rev; if (w.boat && f.boat.slam > w.boat.slam + 0.5) this.hit(f.boat.slam / 3.2, f.boat.slam / 8, 0.14); }
    if (f.craft) { const c = f.craft; light += 0.55 * c.buffet * rnd + 0.4 * c.scraping; heavy += 0.3 * c.buffet * rnd + 0.4 * c.scraping + Math.min(0.12, c.rolling * 0.002) * rnd; if (c.touched > 0.35) this.hit(c.touched / 3); if (c.over && w.craft && !w.craft.over) this.hit(1, 1, 0.4); }
    if (f.foot && w.foot && w.foot.who === f.foot.who) { const v = (f.foot.y - w.foot.y) / dt; /* Slower than a moment ago, having fallen: that was the ground. A kerb is not a fall, and being put somewhere else is not one either. */ if (v < -25 || v > 25) this.falls = 0; else { if (this.falls > 3.6 && -v < this.falls * 0.9) this.hit((this.falls - 2.5) / 7); this.falls = v < 0 ? -v : 0; } } else this.falls = 0;
    for (const t of this.thumps) { light += t.light; heavy += t.heavy; t.left -= dt; } for (let i = this.thumps.length - 1; i >= 0; i--) if (this.thumps[i]!.left <= 0) this.thumps.splice(i, 1);
    // Sent again before the last has run out, so that it is felt as one; and only to a hand that is there.
    const s = this.on && this.pad.last === "pad" && this.pad.on ? this.strength : 0, l = clamp(light) * s, h = clamp(heavy) * s, o = this.sent; this.at += dt * 1000; if (l < 0.005 && h < 0.005) { if (o.light || o.heavy) this.stop(); return; }
    if (this.at > LAST * 0.7 || Math.abs(l - o.light) > 0.02 || Math.abs(h - o.heavy) > 0.02) { this.pad.shake(l, h, LAST, lock * s, 0); o.light = l; o.heavy = h; this.at = 0; }
  }
  stop(): void { this.pad.still(); this.sent.light = this.sent.heavy = 0; this.at = 1e3; }
}
