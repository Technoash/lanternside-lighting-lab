// Legs, tyres and brakes; and what happens where anything else touches the ground or the sea.
import { type Body, clamp, G, type V } from "./body.js";
export interface Leg { name: string; /** Where the tyre meets the ground with the leg hanging. */ at: V; /** How far it gives, and how far it has given standing still. */ give: number; rest: number; /** Share of the weight it stands under. */ share: number; steer?: number; brake?: number; castor?: boolean; radius: number; /** A runner, not a wheel. */ skid?: boolean }
export interface Ground { y: number; n: V; /** What a tyre holds, against dry asphalt, and what it costs to roll. */ mu: number; drag: number; soft?: boolean }
export class Foot {
  /** Metres it is pushed in. */ in_ = 0; load = 0; private side = 0; private along = 0; under: Ground | null = null; /** Radians a second, for the drawing. */ roll = 0; /** How hard it slides, metres a second. */ slip = 0; turned = 0; readonly k: number; readonly c: number;
  constructor(readonly leg: Leg, mass: number) { const w = mass * leg.share; this.k = (w * G) / leg.rest; this.c = 2 * 0.38 * Math.sqrt(this.k * w); }
  private readonly p: V = [0, 0, 0]; private readonly v: V = [0, 0, 0]; private readonly t: V = [0, 0, 0]; private readonly o: V = [0, 0, 0];
  /** `most`: the brake, 0 to 1. Answers how hard it has come down, metres a second. */
  step(b: Body, dt: number, steer: number, brake: number): number {
    const g = this.under, l = this.leg; if (!g) { this.off(dt); return 0; } const p = b.place(this.p, l.at), n = g.n, deep = (g.y - p[1]) * n[1]; if (deep <= 0) { this.off(dt); return 0; }
    const was = this.in_, v = b.speedOf(this.v, l.at), vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; this.in_ = deep; const over = Math.max(0, deep - l.give), load = Math.max(0, this.k * deep + this.k * 9 * over - this.c * vn * (vn > 0 ? 1.5 : 1)); this.load = load;
    this.turned = l.steer ? steer * l.steer : 0; const f = b.out(this.t, Math.sin(this.turned), 0, -Math.cos(this.turned)), fn = f[0] * n[0] + f[1] * n[1] + f[2] * n[2]; let fx = f[0] - n[0] * fn, fy = f[1] - n[1] * fn, fz = f[2] - n[2] * fn; const fl = 1 / Math.max(1e-6, Math.hypot(fx, fy, fz)); fx *= fl; fy *= fl; fz *= fl; const sx = fy * n[2] - fz * n[1], sy = fz * n[0] - fx * n[2], sz = fx * n[1] - fy * n[0];
    // The tread clings and is bent: along by the brake, sideways by where it is dragged, and lets go past what the ground holds.
    const on = v[0] * fx + v[1] * fy + v[2] * fz, off = v[0] * sx + v[1] * sy + v[2] * sz, hold = 0.85 * g.mu * load, relax = l.skid ? 0 : Math.abs(on) / 0.35, k = (load * 30), damp = Math.sqrt(k * b.mass * l.share) * 0.9;
    const stop = l.skid ? hold * 0.6 : Math.min(hold, (l.brake ?? 0) * brake * load * 0.42 + load * (0.014 + g.drag)); this.along += on * dt; let F = -k * this.along - damp * on; if (Math.abs(F) > stop) { F = clamp(F, -stop, stop); this.along = -F / k; }
    if (l.castor) this.side = 0; else this.side += (off - relax * this.side) * dt; const room = Math.sqrt(Math.max(0, hold * hold - F * F)); let S = l.castor ? 0 : -k * this.side - damp * off * (1 / (1 + relax * 0.05)); if (Math.abs(S) > room) { S = clamp(S, -room, room); this.side = -S / k; } this.slip = Math.abs(S) >= room * 0.98 && room > 0 ? Math.abs(off) : 0; if (!l.skid) this.roll = on / l.radius;
    const o = b.own(this.o, n[0] * load + fx * F + sx * S, n[1] * load + fy * F + sy * S, n[2] * load + fz * F + sz * S), at = l.at; b.push(o[0], o[1], o[2], at[0], at[1] + deep, at[2]); return was <= 0 ? Math.max(0, -vn) : 0;
  }
  private off(dt: number): void { this.in_ = this.load = this.side = this.along = this.slip = 0; this.roll *= Math.exp(-dt * 0.4); }
}
/** A corner of the aircraft that ought not to touch anything. */
export interface Corner { name: string; at: V }
const P: V = [0, 0, 0], S: V = [0, 0, 0], O: V = [0, 0, 0];
/** It scrapes; answers how hard it hit, metres a second straight in. */
export function scrape(b: Body, at: V, g: Ground, share: number): number {
  const p = b.place(P, at), n = g.n, deep = (g.y - p[1]) * n[1]; if (deep <= 0) return 0; const v = b.speedOf(S, at), vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], w = b.mass * share, k = (w * G) / 0.02, load = clamp(k * Math.min(deep, 0.6) - 1.1 * Math.sqrt(k * w) * vn, 0, w * Math.max(G * 14, (-vn / 0.02) * 1.2) /* found deep inside something, it is eased out and not fired out */), tx = v[0] - n[0] * vn, ty = v[1] - n[1] * vn, tz = v[2] - n[2] * vn, l = Math.hypot(tx, ty, tz), F = (0.42 * load * Math.min(1, l / 0.3)) / Math.max(l, 1e-3);
  const o = b.own(O, n[0] * load - tx * F, n[1] * load - ty * F, n[2] * load - tz * F); b.push(o[0], o[1], o[2], at[0], at[1], at[2]); return Math.max(0, -vn);
}
/** It lies in water, which holds it up and holds it back. */
export function wade(b: Body, at: V, sea: number, share: number, floats: number): number {
  const p = b.place(P, at), deep = sea - p[1]; if (deep <= 0) return 0; const v = b.speedOf(S, at), w = b.mass * share, l = Math.hypot(v[0], v[1], v[2]), wet = Math.min(1, deep / floats), lift = w * G * Math.min(2.4, (deep / floats) * 1.6), drag = w * wet * Math.min(26, 0.55 + 0.09 * l), up = w * wet * Math.min(40, 2.5 + 0.8 * Math.abs(v[1])); const o = b.own(O, -v[0] * drag, lift - v[1] * up, -v[2] * drag); b.push(o[0], o[1], o[2], at[0], at[1], at[2]); return Math.max(0, -v[1]);
}
