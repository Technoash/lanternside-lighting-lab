// A police dog and whoever it works with: to heel, sit, down, wait, on and off the lead, out of the back of a car, and a bark when it
// is asked for one. How it looks and moves, and no more: it goes after nobody. It is one of the town's animals (docs/ANIMALS.md), told what to do from here.
import type { Animal, Point } from "../town/animals/body.js"; import type { Four } from "../town/animals/four.js"; import { Lead } from "../town/animals/tack.js"; import { LONG } from "./leash.js";
/** Where the lead goes on, at rest, and which bones carry that and by how much: worked out in harness.ts, and held to it by scripts/dog.ts. */
export const RINGS: Record<"collar" | "back", { at: readonly [number, number, number]; by: readonly (readonly [number, number])[] }> = { collar: { at: [-0.0015, 0.5690, 0.4146], by: [[4, 0.497], [5, 0.492]] }, back: { at: [0, 0.6339, -0.0893], by: [[1, 0.692], [2, 0.308]] } };
/** Where a place on it at rest is now. */
export function carried(f: Four, r: { at: readonly number[]; by: readonly (readonly [number, number])[] }, o: number[] = [0, 0, 0]): number[] { const m = f.bones; o[0] = o[1] = o[2] = 0; /* Made to add up to one: a hundredth short is metres, hundreds of metres from where the world is counted from. */ let all = 0; for (const [, w] of r.by) all += w; for (const [b, w] of r.by) for (let k = 0; k < 3; k++) { const i = b * 12 + k * 4; o[k]! += (w / all) * (m[i]! * r.at[0]! + m[i + 1]! * r.at[1]! + m[i + 2]! * r.at[2]! + m[i + 3]!); } return o; }
/** Who it works with: where they are, how they go, which way they face, and their left hand. */
export interface Handler { at: { x: number; y: number; z: number }; vel: { x: number; z: number }; yaw: number; hand?: { x: number; y: number; z: number } | undefined }
/** How far to the handler's left it goes, metres. */ const SIDE = 0.50;
type Order = "free" | "heel" | "sit" | "lie" | "wait" | "stand";
export class WorkingDog {
  order: Order = "free"; private who: Handler | null = null; /** Is its lead on? */ held = false; readonly lead: Lead; private still = 0; /** How fast they went a step ago, and how hard they are slowing, 0 to 1. */ private went = 0; private slowing = 0; private readonly vel = { x: 0, z: 0 }; private going = false; private asked = false; private barks = 0; private pause = 0; private out: { to: Point; then: Order; t: number } | null = null; private readonly place = [0, 0, 0];
  constructor(readonly a: Animal, /** Which ring it is led by: the back one when it leads the way. */ ring: "collar" | "back" = "collar") { if (!a.four) throw new Error("a working dog has four legs"); this.lead = new Lead(LONG, (f) => carried(f, RINGS[ring], this.place)); a.feel("calm"); a.turnTo = false; }
  /** Beside the handler's left knee, going as they go; when they stand it sits, square to them. */ heel(who: Handler): void { this.who = who; this.order = "heel"; this.going = false; this.still = 0; this.a.do("stand"); }
  sit(): void { this.stay("sit"); } lie(): void { this.stay("lie"); } stand(): void { this.stay("stand"); }
  /** Down, and its eyes on the handler until it is called. */ wait(who: Handler | null = this.who): void { this.who = who; this.stay("lie"); this.order = "wait"; }
  private stay(o: "sit" | "lie" | "stand"): void { this.order = o; this.a.stop(); this.a.do(o); }
  /** Its own dog again: whoever keeps the animals may give it a life. */ free(): void { this.a.four!.sharp = 1; this.order = "free"; this.who = null; this.held = false; this.a.do("stand"); this.a.look(null); }
  /** The lead on or off. It only goes on when the handler is by. */ clip(on: boolean): boolean { const w = this.who; if (on && (!w || Math.hypot(w.at.x - this.a.x, w.at.z - this.a.z) > LONG)) return false; this.held = on; return true; }
  /** `times` barks, a breath between them. */ bark(times = 1): void { this.barks = times; }
  /** Down from where it stands: out of the back of a car, off a wall. It lands clear of it, and then does as `then` says. */
  jump(to: Point, then: Order = "heel"): void { this.held = false; this.a.stop(); this.a.do("stand"); this.out = { to, then, t: 0 }; }
  /** About to jump, in the air, or just down. */ get jumping(): boolean { return this.out !== null; }
  get inAir(): boolean { return this.a.on === "air"; }
  step(dt: number, wind: ArrayLike<number> = [0, 0, 0]): void {
    const { a, who } = this, f = a.four!; this.pause -= dt; if (this.barks > 0 && this.pause <= 0 && !f.doing) { a.do("bark"); this.barks--; this.pause = 0.52 + 0.16 * Math.abs(Math.sin(this.barks * 2.7)); }
    if (this.out) { const o = this.out; o.t += dt; a.look([o.to[0], o.to[1] + 0.1, o.to[2]]); if (o.t > 0.45 && !f.air && o.t < 9) { a.leap(o.to); o.t = 9; } else if (o.t >= 9 && !f.air) { this.out = null; this.order = o.then; if (o.then === "sit" || o.then === "lie" || o.then === "stand") this.stay(o.then); else if (o.then === "heel" && who) this.heel(who); } }
    else if (who) { const v = Math.hypot(who.vel.x, who.vel.z), face = this.order === "heel" ? 1.35 : 1.5; if (this.order !== "stand") a.look([who.at.x, who.at.y + face, who.at.z]);
      if (this.order === "heel") {
        if (v >= 0.12) { this.still = 0; if (!this.going) { this.going = true; a.do("stand"); } /* An animal that follows leads by a third of a second; this one is to stay by the knee, whatever the pace. */ /* It sees them slow, and slows with them. */ const slows = Math.max(0, Math.min(1, (this.went - v) / dt / 6)); this.slowing += (slows - this.slowing) * (1 - Math.exp(-20 * dt)); const k = 1 - 0.45 * this.slowing; f.sharp = 2.4; this.vel.x = who.vel.x * k; this.vel.z = who.vel.z * k; a.heel({ at: who.at, vel: this.vel }, SIDE, 0.35 * v * k - 0.05 + 0.10 * this.slowing); a.look(null); }
        else { /* They stand: it goes to its place, turns square, and only then sits. */ this.still += dt; f.sharp = this.still < 1 ? 2.4 : 1; if (this.going || this.still <= dt) { this.going = false; a.stop(); this.asked = false; } const x = who.at.x + Math.cos(who.yaw) * SIDE + Math.sin(who.yaw) * 0.10, z = who.at.z - Math.sin(who.yaw) * SIDE + Math.cos(who.yaw) * 0.10, off = Math.hypot(x - a.x, z - a.z); if (f.pose !== "sit") { if (!this.asked && off > 0.28) { a.go([x, who.at.y, z], off > 3 ? "trot" : "stroll", 0.16); this.asked = true; } else if (a.busy !== "go" || this.still > 6) { /* Its place taken up by a wall or a car: near enough, after a while. */ if (a.busy === "go") a.stop(); this.asked = true; a.facing(who.yaw); if (f.speed < 0.1 && Math.abs(Math.atan2(Math.sin(who.yaw - f.yaw), Math.cos(who.yaw - f.yaw))) < 0.12) a.do("sit"); } } }
      } }
    this.went = who ? Math.hypot(who.vel.x, who.vel.z) : 0; this.lead.step(dt, f, this.held && who?.hand ? who.hand : null, wind);
  }
}
