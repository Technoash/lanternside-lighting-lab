// Being in the water: how deep somebody stands in it and what it does to a walk, and past the chest, swimming. The body is a
// float with some weight to it, on the true waves: it rises and falls with them, lies along their slope, goes where the
// water goes, and is knocked about by the ones that break. What its limbs do is in strokes.ts.
import * as THREE from "three";
import type { Pose } from "./motion.js";
import { lay, surge, type Round, type Stroke } from "./strokes.js";
import type { Waters } from "./water.js";
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, RAD = Math.PI / 180, TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion();
/** Metres of water, for somebody 1.7 tall: afloat past the first, or at once past the second; standing again under the third, if it is no more than the fourth just now. A wave going by is not enough to change it either way. */
const FLOAT = 1.26, LIFTED = 1.6, STAND = 1.02, SHALLOW = 1.14;
/** Seconds a breath lasts, and to get it back. */ const BREATH = 24, AGAIN = 6;
/** Metres a second over still water: easy, flat out, and under it. */ const PACE = { f: [0.82, 1.5, 0.95], m: [0.88, 1.68, 1.05] } as const;
/** Seconds for one round of each stroke. */ const TIME: Record<"f" | "m", Record<Stroke, number>> = { f: { tread: 1.75, breast: 2.15, crawl: 1.32 }, m: { tread: 1.6, breast: 2.2, crawl: 1.4 } };
/** What the water is asked about somebody's place. */
export interface Bather { at: THREE.Vector3; goal: THREE.Vector3; vel: THREE.Vector3; want: THREE.Vector3; yaw: number; shown: Pose; /** Up and down, -1 to 1. */ rise: number }
export class Swim {
  /** Afloat, standing no more. */ on = false; /** Eyes under the top (person.ts knows where they are). */ under = false; /** 1 is a full breath. */ breath = 1;
  /** How deep it is where they are: just now, and over the last few seconds. Nothing on land. */ depth = 0; deep = 0; /** How high the water stands there. */ level = 0; /** The same, less its quicker ups and downs: what a camera should keep to. */ calm = 0; /** How hard the wave they are in is breaking. */ breaking = 0; /** The water's speed about them. */ readonly flow = new THREE.Vector3();
  /** Wanting to be below. */ diving = false; /** Each stroke's share, and how far round it is. */ readonly share: Record<Stroke, number> = { tread: 1, breast: 0, crawl: 0 }; readonly phase: Record<Stroke, number> = { tread: 0, breast: 0, crawl: 0 };
  /** Hips, and how fast they rise. */ y = 0; vy = 0; /** How far the body lies over: 0 upright, a quarter turn face down. */ pitch = 0; private pitchV = 0; private lean = 0; private leanV = 0; private spin = 0; private since = 0; private t = 0; private wasLevel = 0; private rising = 0; private readonly own = new THREE.Vector3(); private readonly near = new THREE.Vector3(); private readonly brought = new THREE.Vector3(); private lift = 0; private fold = 0; /** Which way the head is turned to breathe, -1 to 1. */ side = 0; private breaths = 0; private gone = 0; /** Turned about by breaking water, 0 to 1. */ tossed = 0;
  constructor(readonly waters: Waters, public round: Record<Stroke, Round>, private readonly sex: "f" | "m", /** Height of the hips over the soles, and of the chin. */ readonly rest: number, private readonly chin: number) {}
  private get size(): number { return this.chin / 1.42; }
  reset(): void { this.on = this.under = this.diving = false; this.depth = this.deep = 0; this.breath = 1; this.flow.set(0, 0, 0); this.brought.set(0, 0, 0); this.since = 9; this.gone = 9; this.own.set(0, 0, 0); }
  /** Feel for the water, before each step. `ground` is the height of what is under them. Says whether to start swimming, or to stand. */
  feel(dt: number, p: Bather, ground: number | null): "float" | "stand" | null {
    const { at } = p, w = this.waters.level(at.x, at.z); this.since += dt; this.gone += dt; if (w === null || ground === null) { this.depth = 0; this.deep *= Math.exp(-dt * 2); this.flow.set(0, 0, 0); this.breaking = 0; if (!this.on) return null; } else {
      const was = this.level; this.level = w; this.depth = Math.max(0, w - ground); if (this.gone > 5) { this.deep = this.depth; this.calm = w; } this.gone = 0; this.deep += (this.depth - this.deep) * (1 - Math.exp(-dt / 2.4)); this.calm += (w - this.calm) * (1 - Math.exp(-dt / 1.1)); if (dt > 0) this.rising += (clamp((w - was) / dt, -2.5, 2.5) - this.rising) * (1 - Math.exp(-dt * 12)); this.breaking = this.depth > 0.1 ? this.waters.breaking(at.x, at.z) : 0;
      this.waters.flow(at.x, this.on ? this.y : Math.min(w, ground + 0.6), at.z, this.near); if (this.depth <= 0.02) this.near.set(0, 0, 0); /* What the waves carry in has to go out again, and does, low down and all the time: nearly as much is taken off as they have brought on the whole, or nobody would ever get out past them. */ this.brought.lerp(this.near, 1 - Math.exp(-dt / 5)); this.near.x -= this.brought.x * 0.8; this.near.z -= this.brought.z * 0.8; this.flow.lerp(this.near, 1 - Math.exp(-dt / 0.25)); }
    const k = this.size; if (!this.on) return this.since > 1 && (this.deep > FLOAT * k || (this.depth > LIFTED * k && this.deep > 0.9 * k) || this.depth > 1.9 * k || (p.rise < -0.5 && this.depth > 0.95 * k)) ? "float" : null;
    return this.since > 1.5 && this.deep < 0.9 * k && this.depth < 0.75 * k ? "stand" : this.since > 1.5 && !this.diving && p.rise >= -0.5 && this.deep < STAND * k && this.depth < SHALLOW * k ? "stand" : null;
  }
  /** What wading leaves of a walk: the most it can be, and how slowly the legs go through it. */
  wade(): { most: number; slow: number } { const d = this.depth / this.size; return { most: d < 0.12 ? 9 : 1.15 + 3.4 * (1 - smooth(d, 0.1, 0.75)), slow: 1 - 0.18 * smooth(d, 0.12, 0.5) - 0.34 * smooth(d, 0.45, 1.15) }; }
  /** What the water does to somebody standing in it: metres a second they are made to step, once it is more than they can brace against. */
  shove(out: THREE.Vector3): THREE.Vector3 { const d = clamp(this.depth / this.size, 0, 1.4), force = Math.hypot(this.flow.x, this.flow.z), grip = 1.9 - 1.25 * smooth(d, 0.35, 1.2), over = smooth(force, grip, grip + 0.7) * smooth(d, 0.15, 0.6); return out.set(this.flow.x, 0, this.flow.z).multiplyScalar(over * (0.35 + 0.3 * smooth(d, 0.5, 1.2))); }
  /** Off their feet, with the hips where they are. */
  start(p: Bather, vy = 0): void { this.on = true; this.since = 0; this.y = p.at.y + this.rest + p.shown.hip; this.vy = vy; this.own.copy(p.vel).setY(0); const l = this.own.length(); if (l > 1.6) this.own.multiplyScalar(1.6 / l); this.pitch = 0.15; this.pitchV = this.lean = this.leanV = this.spin = this.lift = this.fold = this.side = 0; this.wasLevel = this.level; this.diving = p.rise < -0.5 || vy < -3.5 /* a fall carries them under */ || this.y < this.level - this.chin + this.rest - 0.5; this.share.tread = 1; this.share.breast = this.share.crawl = 0; this.phase.breast = 0.62; this.phase.crawl = 0.3; }
  stop(): void { this.on = this.diving = false; this.since = 0; }
  /** One step of swimming. `slide` moves a point along whatever is in its way, `floor` is the height of the bed under a point. */
  step(dt: number, p: Bather, slide: (p: THREE.Vector3, v: THREE.Vector3, dt: number) => void, floor: (x: number, z: number) => number | null): void {
    const { at, want } = p, S = this.share, ease = (rate: number): number => 1 - Math.exp(-dt * rate), ask = Math.hypot(want.x, want.z), pace = PACE[this.sex], fast = ask > 3.4; this.t += dt;
    // Breath: below a quarter of it nobody stays down, whatever is asked.
    this.breath = clamp(this.breath + (this.under ? -dt / BREATH : dt / AGAIN), 0, 1); if (this.breath < 0.25) this.lift = 1; else if (this.breath > 0.6 && !this.under) this.lift = 0; const rise = this.lift ? 1 : p.rise;
    if (rise < -0.3 && !this.diving) { this.diving = true; } const afloat = !this.diving;
    // Turning: the body comes round, and goes where it points; turned right about, it hardly goes at all until it has.
    const off = ask > 0.1 ? wrap(Math.atan2(want.x, want.z) - p.yaw) : 0, quick = 2.3 - 0.7 * S.breast - 0.9 * S.crawl; this.spin += (clamp(off * 2.6, -quick, quick) - this.spin) * ease(5); p.yaw += this.spin * dt; const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), along = ask > 0.1 ? Math.max(0, Math.cos(off)) ** 1.5 : 0;
    // Pushed on by each kick and pull, and carried between: their speed itself comes and goes with the stroke.
    const beat = 1 + S.breast * (surge(this.phase.breast) - 1) + 0.09 * S.crawl * Math.cos(2 * TAU * (this.phase.crawl - 0.2)), go = ask < 0.1 ? 0 : this.diving ? pace[2] * (fast ? 1.3 : 1) : fast ? pace[1] : pace[0] * Math.min(1, ask / 1.25), v = this.own, down = this.diving && Math.abs(this.vy) > 0.4 ? 0.75 : 1, r = ease(go > 0 ? 1.7 : 1.1); v.x += (fx * go * along * down - v.x) * r; v.z += (fz * go * along * down - v.z) * r; const speed = Math.hypot(v.x, v.z);
    const all = MOVE.copy(v).multiplyScalar(beat).add(this.flow).setY(0), had = CAME.copy(all); at.y = this.y - this.rest; p.goal.copy(at); slide(p.goal, all, dt); at.x = p.goal.x; at.z = p.goal.z; /* A wall takes its part from the stroke too. */ v.x += clamp(all.x - had.x, -2, 2); v.z += clamp(all.z - had.z, -2, 2); if (v.x * fx + v.z * fz < -0.4) v.multiplyScalar(1 - ease(4)); p.vel.copy(v).multiplyScalar(beat);
    // Which stroke. Under water it is always the long easy one, legs doing most.
    const to: Stroke = ask < 0.1 && !(this.diving && Math.hypot(speed, this.vy) > 0.55) ? "tread" : fast && !this.diving ? "crawl" : "breast"; let sum = 0; for (const k of KINDS) { S[k] += ((k === to ? 1 : 0) - S[k]) * ease(k === to ? 3.4 : 3); if (S[k] < 0.004 && k !== to) S[k] = 0; sum += S[k]; } for (const k of KINDS) S[k] /= sum;
    const T = TIME[this.sex], effort = 0.72 + 0.28 * clamp(speed / pace[0], 0, 1.2); this.phase.tread += (dt / T.tread) * (1 + 0.35 * this.tossed); this.phase.breast += (dt / T.breast) * effort * (this.diving ? 0.86 : 1); this.phase.crawl += (dt / T.crawl) * (0.82 + 0.18 * clamp(speed / pace[1], 0, 1.1)); if (S.crawl < 0.01) this.phase.crawl = 0.3; if (S.breast < 0.01) this.phase.breast = 0.62;
    // Up and down. Afloat, a spring to the water's height under the length of the body; below, wherever they swim to, and slowly up if they do nothing.
    const reach = 0.55 * Math.sin(Math.min(this.pitch, Math.PI / 2)), lev = (d: number): number => this.waters.level(at.x + fx * d, at.z + fz * d) ?? this.level, front = lev(reach + 0.15), back = lev(-reach - 0.15), mean = (this.level * 2 + front + back) / 4;
    const sits = S.tread * (this.chin - 0.05 - this.rest) + S.breast * 0.09 + S.crawl * 0.075 - 0.065 * S.breast * Math.cos(TAU * (this.phase.breast - 0.92)) - 0.02 * S.tread * Math.cos(2 * TAU * this.phase.tread), aim = mean - sits, lifted = clamp((mean - this.wasLevel) / Math.max(dt, 1e-3), -3, 3); this.wasLevel = mean;
    if (afloat) { this.vy += ((aim - this.y) * 15 + (lifted - this.vy) * 4.6) * dt; /* Nobody lets a wave they can see go over their head. */ const low = aim - 0.07 - 0.06 * (1 - S.tread) - this.y; if (low > 0) this.vy = Math.min(this.vy + low * 90 * dt, Math.max(this.vy, lifted + 1.6)); }
    else { const by = rise > 0.3 ? 1.15 * (fast ? 1.25 : 1) : rise < -0.3 ? -1.0 * (fast ? 1.2 : 1) : 0.32 + 0.2 * (1 - this.breath); this.vy += (by + this.flow.y * 0.8 - this.vy) * ease((rise ? 2.4 : 1.6) + 1.3 * Math.max(0, Math.abs(this.vy) - 1.4)); if (this.y > aim - 0.12 && rise > -0.3 && this.since > 0.5) this.diving = false; if (this.y > aim + 0.05) this.vy = Math.min(this.vy, 0); }
    this.y += this.vy * dt;
    // Never into the bed: whichever part hangs lowest keeps clear of it.
    const long = Math.cos(this.pitch), bed = floor(at.x, at.z), ahead = floor(at.x + fx * 0.75 * Math.sin(this.pitch), at.z + fz * 0.75 * Math.sin(this.pitch)), clear = Math.max(bed === null ? -1e4 : bed + 0.2 + 0.46 * Math.max(0, long) + 0.18 * S.breast * (this.diving ? 0.3 : 1), ahead === null ? -1e4 : ahead + 0.26 + 0.75 * Math.max(0, -long)); if (this.y < clear) { this.y += (clear - this.y) * ease(9); this.vy = Math.max(this.vy, 0); }
    // How the body lies: along the way it goes, and along the water's slope.
    const slope = (front - back) / (2 * reach + 0.3), a = at.x + fz * 0.4, b = at.z - fx * 0.4, across = ((this.waters.level(a, b) ?? this.level) - (this.waters.level(2 * at.x - a, 2 * at.z - b) ?? this.level)) / 0.8, prone = Math.sin(clamp(this.pitch, 0, Math.PI / 2)), path = Math.atan2(-(this.vy - this.flow.y * 0.8), Math.max(speed, 0.2));
    const flat = 13 * RAD * S.tread + 72 * RAD * S.breast + 86 * RAD * S.crawl - Math.atan(slope) * (0.15 + 0.8 * prone), dive = Math.hypot(speed, this.vy) > 0.25 && to !== "tread" ? clamp(Math.PI / 2 + path, 0.2, 2.65) : 0.5, lies = afloat ? flat : dive;
    // White water rolls whoever is in it, and lets go of them.
    const rough = afloat || this.y > this.level - 0.9 ? this.breaking * smooth(Math.hypot(this.flow.x, this.flow.z), 0.8, 2.4) : 0; this.tossed += (rough - this.tossed) * ease(rough > this.tossed ? 6 : 0.9); const toss = this.tossed, n = this.t;
    const stiff = afloat ? 13 : 9; this.pitchV += ((lies - this.pitch) * stiff - this.pitchV * 2 * 0.85 * Math.sqrt(stiff) + toss * 6 * Math.sin(n * 3.1 + 1)) * dt; this.pitchV = clamp(this.pitchV, -2.6, 2.6); this.pitch += this.pitchV * dt; const tips = Math.atan(clamp(across, -1, 1)) * (0.3 + 0.45 * prone) - this.spin * (0.10 + 0.16 * prone); this.leanV += ((tips - this.lean) * 16 - this.leanV * 5.6 + toss * 9 * Math.sin(n * 4.3)) * dt; this.lean += this.leanV * dt;
    /* Going under starts with the head and shoulders, and the legs come after. */ this.fold += (clamp(this.pitchV * 0.3, -0.45, 0.6) - this.fold) * ease(7);
    this.pose(dt, p.shown, afloat); at.y = this.y - this.rest; p.goal.copy(at);
  }
  private pose(dt: number, out: Pose, afloat: boolean): void {
    let first = true, done = 0; for (const k of KINDS) { const w = this.share[k]; if (w <= 0) continue; done += w; lay(this.round[k], this.phase[k], first ? 1 : w / done, out); first = false; }
    const L = out.local as unknown as number[], turn = (b: number, q: THREE.Quaternion, before = true): void => { Q1.fromArray(L, b * 4); if (before) Q1.premultiply(q); else Q1.multiply(q); Q1.toArray(L, b * 4); }, f = this.fold;
    // The fold is taken off the hips and given to the back and the thighs, so the chest leads and the legs trail.
    turn(0, Q0.setFromAxisAngle(X, this.pitch - f * 0.45)); turn(0, Q0.setFromAxisAngle(Z, this.lean)); for (const b of [1, 2]) turn(b, Q0.setFromAxisAngle(X, f * 0.4)); 
    // The head: eyes ahead and out of the water at an easy stroke; face down at a fast one, with a turn to the side for air every other round, as that side's arm comes over; looking where they go when under.
    const S = this.share, u = this.phase.crawl, k = this.sex === "f" ? 1 : -1, at = u + (k > 0 ? 0 : 0.5), n = Math.floor(at); if (n !== this.breaths) this.breaths = n; const air = n % 2 === 0 ? smooth(at - n, 0.0, 0.1) * (1 - smooth(at - n, 0.24, 0.4)) : 0; this.side += (air * k * S.crawl - this.side) * (1 - Math.exp(-dt * 16));
    const lift = afloat ? S.tread * 0.1 + S.breast * (0.98 - 0.12 * Math.cos(TAU * (this.phase.breast - 0.35))) + S.crawl * 0.34 * (1 - Math.abs(this.side)) : clamp(this.pitch - 0.7, -0.2, 0.55); 
    turn(3, Q0.setFromAxisAngle(X, -lift * 0.42)); turn(4, Q0.setFromAxisAngle(X, -lift * 0.58)); if (Math.abs(this.side) > 0.001) { turn(3, Q0.setFromAxisAngle(Y, this.side * 0.42)); turn(4, Q0.setFromAxisAngle(Y, this.side * 0.62)); }
    out.hip = 0; out.vx = out.vz = out.spin = 0; out.feet = 0; out.px = out.pz = 0;
  }
  /** Which side of the water's top each hand should be: 1 over it, -1 under, and how far through its time over. (person.ts puts it there.) */
  hand(k: 0 | 1): { over: number; share: number } { const u = this.phase.crawl + (k ? 0.5 : 0), f = u - Math.floor(u), over = smooth(f, 0.0, 0.06) * (1 - smooth(f, 0.29, 0.35)); return { over: over * this.share.crawl, share: f }; }
}
const KINDS = ["tread", "breast", "crawl"] as const, MOVE = new THREE.Vector3(), CAME = new THREE.Vector3();
