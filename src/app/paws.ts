// Where paws, claws and webs tread: each foot of every animal near the eye, once as it lands, into the one book of prints that people's shoes go in.
import type { Kept, Menagerie } from "../town/animals/menagerie.js"; import type { Places } from "../town/animals/places.js"; import { footOf, underfoot } from "../town/surfaces.js"; import type { Tracks } from "../town/tracks.js";
const NEAR = 40;
export class Paws {
  private readonly down = new Map<string, { wet: number; on: boolean; seen: number }>(); private turn = 0;
  constructor(private readonly tracks: Tracks, private readonly places: Places) {}
  /** One foot, now: is it on the ground, and where. */
  private tread(key: string, on: boolean, at: ArrayLike<number>, mat: string | undefined, t: { heading: number; length: number; width: number; weight: number; kind: "paw" | "claw" | "web"; side: number }): void {
    let k = this.down.get(key); if (!k) this.down.set(key, (k = { wet: 0, on: false, seen: 0 })); k.seen = this.turn; if (on === k.on) return; k.on = on; if (!on) { this.tracks.lift(key); return; }
    const [x, y, z] = [at[0]!, at[1]!, at[2]!], under = this.places.wash(x, z) > 0.01; k.wet = under ? 1 : k.wet * 0.8; const name = mat || this.places.floor(x, z, y + 0.2, 0.6)?.mat; this.tracks.tread({ x, y, z, ...t, made: underfoot(name ? footOf(name) : "default", y, this.places.shore), wet: under ? 0 : k.wet, key });
  }
  private one(k: Kept): void {
    const { a } = k, f = a.four, b = a.fowl; if (f) { const h = f.h, cat = f.pet.build.cat, long = h * (cat ? 0.135 : 0.118) * Math.min(1.15, f.pet.build.bone), v = Math.abs(f.speed), load = (f.pet.mass / 4) * (1.3 + 0.25 * Math.min(6, v)); f.feet.forEach((q, i) => this.tread(`${a.id}a.${i}`, !q.up && f.hands[i]!.w <= 0 && !f.flying, q.c, q.mat, { heading: q.yaw, length: long * (i > 1 ? 1.06 : 0.96), width: long * (cat ? 0.95 : 0.84), weight: load * (i > 1 ? 1.2 : 0.8), kind: "paw", side: i & 1 ? 1 : -1 })); }
    else if (b) { const g = b.kind.build.leg, long = g.toe * (g.web ? 1.05 : 1.45); b.feet.forEach((q, i) => this.tread(`${a.id}a.${i}`, b.mode === "stand" && !q.up && !b.edge, q.c, undefined, { heading: q.yaw, length: long, width: long * (g.web ? 0.95 : 0.8), weight: b.kind.mass * 0.9, kind: g.web ? "web" : "claw", side: i ? 1 : -1 })); }
  }
  step(all: Menagerie): void { this.turn++; for (const k of all.all) if (k.far < NEAR) this.one(k); for (const [key, k] of this.down) if (k.seen !== this.turn) { if (k.on) this.tracks.lift(key); this.down.delete(key); } }
}
