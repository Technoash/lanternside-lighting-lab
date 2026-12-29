// The player's side of walking: where they want to go, the recording that takes them there, and the special moves
// (jump, vault, climb, fall), which are recordings bent to fit what is in the way. Past the chest in water, swim.ts has them.
import * as THREE from "three";
import { blend, copyPose, Moves, pose, Seam, type Pose } from "./motion.js";
import type { Bather, Swim } from "./swim.js";
export interface Ground { /** Height of what is under a point, or null for nothing near. */ under(p: THREE.Vector3, from: number, reach: number): number | null; /** Distance to a wall this way, or null, and which way it faces. */ ahead(p: THREE.Vector3, dir: THREE.Vector3, reach: number, normal?: THREE.Vector3): number | null; /** Out of whatever is thinner or lower than looking ahead finds. */ apart?(p: THREE.Vector3, v: THREE.Vector3, dt: number): void }
type Clip = ReturnType<Moves["clip"]>;
/** The fastest each is recorded running steadily, metres a second. */ const RUN = [3.6, 4.0];
/** Up steps a walk loses this much of its speed and steps this much quicker, which together make its stride about one step long. */ const SLOW = 0.45, QUICK = 0.3;
const LN2 = 0.6931, TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export type Act = "hop" | "leap" | "runjump" | "vault" | "climb" | "fall";
export class Walker {
  /** Where the body is shown, and which way it faces. */ readonly at = new THREE.Vector3(); yaw = 0; /** What the player asks for, in metres a second over the ground. */ readonly want = new THREE.Vector3(); readonly shown: Pose = pose(); act: Act | null = null; talking = 0;
  /** Hands on something: where, and how much. */ readonly hands = [new THREE.Vector3(), new THREE.Vector3()]; grip = 0; /** Feet off the ground on purpose. */ loose = false; idle = true; /** Up and down, -1 to 1: only water has any. */ rise = 0; readonly goal = new THREE.Vector3(); readonly vel = new THREE.Vector3(); readonly acc = new THREE.Vector3(); face = 0; private faceV = 0; /** Somebody else moves the legs while this says so: sideways and backward steps with a weapon up (arms/gait.ts). */ lead: ((dt: number) => boolean) | null = null;
  private clip: Clip; private t = 0; private side = 0; private seek = 0; private quiet = 1; /** Recordings end at a run. Faster than that they are played faster, over the ground and in the legs alike, so feet still stay where they land. */ private rate = 1; private way = 1; private talkWay = 1; readonly was: Pose = pose(); private readonly raw: Pose = pose(); private readonly before: Pose = pose(); private readonly talk: Pose = pose(); private readonly seam = new Seam(); private hush = 0; private talkT = 3; /** How much the hands are talking. */ get speaking(): number { return this.hush; } private asked = new THREE.Vector3(); private rnd = 7;
  private fallV = 0; private hold = false; private lift = 0; private pace = 1; private start = new THREE.Vector3(); private wall = new THREE.Vector3(); private top = 0; private u = 0; private span = 1; private phase = 0; private drop = 0;
  constructor(readonly moves: Moves, private readonly ground: Ground, private readonly who: number, readonly swim: Swim | null = null) { this.clip = moves.clip("idle", who); this.t = 20; }
  place(p: THREE.Vector3, yaw: number): void { this.at.copy(p); this.goal.copy(p); this.yaw = this.face = yaw; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.want.set(0, 0, 0); this.swim?.reset(); this.act = null; this.idle = true; this.grip = 0; this.hold = false; this.lift = 0; this.clip = this.moves.clip("idle", this.who); this.t = 20; this.side = this.who; this.moves.sample(this.clip, this.t, this.who, this.shown); copyPose(this.shown, this.was); }
  /** Face this way without going anywhere. */ turn(yaw: number): void { this.face = yaw; }
  private random(): number { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }
  /** Carry on from another moment, melting into it. */
  private cut(clip: Clip, t: number, side: number, half: number, dt: number): void { this.moves.sample(clip, t, side, this.raw); this.moves.sample(clip, Math.max(0, t - dt * 30 * (clip.kind === "move" ? this.rate : 1)), side, this.before); this.seam.start(this.shown, this.was, this.raw, this.before, dt, half); this.clip = clip; this.t = t; this.side = side; }
  /** Space: whatever makes sense from here. */
  jump(dt: number): void {
    if (this.act) return; const wet = this.swim && (this.swim.on || this.swim.depth > 0.75), go = Math.hypot(this.vel.x, this.vel.z), f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), p = this.at, reach = 1.0 + go * 0.5; let near: number | null = null; for (const y of [0.35, 0.7, 1.1]) { const d = this.ground.ahead(p.clone().setY(p.y + y), f, reach); if (d !== null && (near === null || d < near)) near = d; }
    if (near !== null) {
      const over = (d: number): number | null => { const h = this.ground.under(p.clone().addScaledVector(f, near! + d), p.y + 2.45, 3.4); return h === null ? null : h - p.y; }, h = Math.max(over(0.015) ?? -9, over(0.08) ?? -9, over(0.22) ?? -9), far = over(0.95) ?? 9; this.wall.copy(p).addScaledVector(f, near);
      if (!wet && h > 0.3 && h < 1.15 && far < h - 0.25 && far > -0.6 && go > 1) { const c = this.moves.clip("vault", 0), [a, b] = c.air!, v = Math.max(1.8, go); this.top = h; this.cut(c, clamp((a + b) / 2 - ((near + 0.12) / v) * 30, 0, a), 0, 0.1, dt); this.begin("vault", v); return; }
      if (h > 0.3 && h < 2.3 && far > h - 0.35 && far < h + 0.35) { this.top = h; this.swim?.stop(); this.start.copy(p); this.u = 0; this.phase = 0; this.span = 0.75 + 0.42 * h; const s = new THREE.Vector3(f.z, 0, -f.x); for (const k of [0, 1]) this.hands[k]!.copy(this.wall).addScaledVector(f, 0.05).addScaledVector(s, k ? -0.23 : 0.23).setY(p.y + h + 0.03); const c = this.moves.clip("hop"); this.cut(c, 2, 0, 0.1, dt); this.begin("climb", 0); return; }
    }
    if (wet) return; if (go > 2.1) { const c = this.moves.clip("runjump"); this.cut(c, Math.max(0, c.air![0] - 5), 0, 0.1, dt); this.begin("runjump", go); } else if (go > 0.5) { const c = this.moves.clip("leap"); this.cut(c, Math.max(0, c.air![0] - 7), 0, 0.12, dt); this.begin("leap", Math.max(1.3, go)); } else { const c = this.moves.clip("hop"); this.cut(c, 1, 0, 0.12, dt); this.begin("hop", 0); }
  }
  private begin(a: Act, speed: number): void { this.act = a; this.idle = false; this.hold = false; this.fallV = 0; this.lift = 0; this.pace = speed; this.drop = this.at.y; }
  step(dt: number): void {
    if (dt <= 0 || (this.swim && this.afloat(dt, this.swim))) return; if (!this.act && this.lead?.(dt)) { this.finish(dt); return; } const { goal, vel, acc, at } = this, want = this.climbing(dt);
    // The player's own point: it springs toward what is asked, and walls stop it.
    const y = (4 * LN2) / 0.24 / 2, e = Math.exp(-y * dt), asks = want.lengthSq() > 0.02; for (const k of ["x", "z"] as const) { const j0 = vel[k] - want[k], j1 = acc[k] + j0 * y; vel[k] = e * (j0 + j1 * dt) + want[k]; acc[k] = e * (acc[k] - j1 * y * dt); }
    if (asks && this.want.lengthSq() > 0.02) { const to = this.face + wrap(this.toward() - this.face), yy = (4 * LN2) / 0.2 / 2, ee = Math.exp(-yy * dt), j0 = this.face - to, j1 = this.faceV + j0 * yy; this.face = ee * (j0 + j1 * dt) + to; this.faceV = ee * (this.faceV - j1 * yy * dt); } else this.faceV *= Math.exp(-10 * dt);
    if (this.act) { this.special(dt); this.finish(dt); return; }
    this.slide(goal, vel, dt); const sharp = this.asked.distanceTo(want) > 0.5; this.asked.lerp(want, 1 - Math.exp(-6 * dt)); this.seek -= dt; this.quiet = asks || Math.hypot(vel.x, vel.z) > 0.12 ? 0 : this.quiet + dt;
    if (this.quiet > 0.35 && !this.idle && Math.hypot(this.shown.vx, this.shown.vz) < 0.3) { const c = this.moves.clip("idle", this.who); this.idle = true; this.cut(c, 4 + this.random() * c.count * 0.5, this.who, 0.28, dt); }
    if (this.idle && asks) { this.idle = false; this.seek = 0; }
    this.rate += (clamp(Math.hypot(vel.x, vel.z) / RUN[this.who]!, 1, 1.4) * (1 + QUICK * this.stair) * this.heavy - this.rate) * (1 - Math.exp(-8 * dt));
    const last = this.t > this.clip.count - 3; if (this.idle) { /* Forward, then back again: standing has no seam. */ if (last) this.way = -1; else if (this.t < 3) this.way = 1; } else if (this.seek <= 0 || last || (sharp && this.seek < 0.07)) { this.seek = 0.1; this.match(dt, last, y); }
    this.t += dt * (this.idle ? 21 * this.way : 30 * this.rate); this.moves.sample(this.clip, this.t, this.side, this.raw); copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt);
    // Go where the recording goes, leaning toward the player's point; never far from it.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), still = this.idle ? 0 : this.rate, vx = this.shown.vx * still, vz = this.shown.vz * still, go = Math.hypot(vx, vz); at.x += (vx * c + vz * s) * dt; at.z += (-vx * s + vz * c) * dt; this.yaw += this.shown.spin * still * dt;
    const dx = goal.x - at.x, dz = goal.z - at.z, d = Math.hypot(dx, dz), step = Math.min(d * (1 - Math.exp((-LN2 / 0.15) * dt)), (0.45 * go + 0.12) * dt); if (d > 1e-5) { const over = Math.max(step, d - 0.17); at.x += (dx / d) * over; at.z += (dz / d) * over; } const turn = wrap(this.face - this.yaw), by = clamp(turn * (1 - Math.exp((-LN2 / 0.14) * dt)), -(1.4 + go) * dt, (1.4 + go) * dt); this.yaw += Math.abs(turn) - Math.abs(by) > 0.7 ? turn - Math.sign(turn) * 0.7 : by;
    const g = this.ground.under(at, at.y + 0.75, this.swim && this.swim.waters.level(at.x, at.z) !== null ? 16 : 4 /* off a pier it is the bed that is under them */); if (g !== null) { if (at.y - g > 0.5) { const k = this.moves.clip("runjump"); this.cut(k, k.air![0] + 6, 0, 0.18, dt); this.begin("fall", go); this.hold = true; } else at.y += (g - at.y) * (1 - Math.exp(-13 * dt)); } goal.y = at.y; this.landing -= dt; this.loose = this.landing > 0; this.finish(dt);
  }
  /** What is asked, less what stairs take off a walk: at a walk's own pace the stride is two steps long, and nobody goes up like that. */
  private readonly pacing = new THREE.Vector3(); private steep = 0; /** Walking up steps, 0 to 1. */ stair = 0;
  private climbing(dt: number): THREE.Vector3 {
    const { want, at } = this, go = want.length(); let up = 0; if (go > 0.1 && go < 2.2 && !this.act) { const h = (d: number): number => { const g = this.ground.under(this.ahead.copy(at).addScaledVector(want, d / go), at.y + 0.75, 1.5); return g === null ? 0 : (g - at.y) / d; }; up = Math.max(0, Math.min(h(0.45), h(0.9))); if (up > 0.9) up = 0; }
    this.steep += (up - this.steep) * (1 - Math.exp(-5 * dt)); this.stair = go < 2.2 ? smooth(this.steep, 0.1, 0.4) : 0; this.pacing.copy(want).multiplyScalar(1 - SLOW * this.stair);
    // Water: the same stride played slower, so that the legs are seen to push through it, and stepping where a wave shoves.
    const s = this.swim; this.heavy = 1; if (s && s.depth > 0.04) { const w = s.wade(), l = this.pacing.length(); this.heavy = w.slow; if (l > 0) this.pacing.multiplyScalar((Math.min(l, w.most) * w.slow) / l); this.pacing.add(s.shove(this.pushed)); } return this.pacing;
  }
  /** Which way they mean to face: where they are asked to go, not where a wave is pushing them. They lean into that, and lose ground. */
  private toward(): number { const w = this.want; return w.lengthSq() > 0.02 ? Math.atan2(w.x, w.z) : this.face; }
  private readonly pushed = new THREE.Vector3(); private heavy = 1; private readonly feeler = new THREE.Vector3();
  /** In water: whether it has them, and then the whole of the step. */
  private afloat(dt: number, s: Swim): boolean {
    const { at } = this, y = s.on ? s.y + 0.35 : at.y + 0.75, floor = (x: number, z: number): number | null => this.ground.under(this.feeler.set(x, y, z), y, 14), me: Bather = { at, goal: this.goal, vel: this.vel, want: this.want, yaw: this.yaw, shown: this.shown, rise: this.rise };
    const got = s.feel(dt, me, s.on || this.act ? floor(at.x, at.z) : at.y); if (!s.on) { if (got !== "float" || this.act === "climb" || (this.act && at.y + s.rest * 0.75 > s.level)) return false; }
    if (s.on && got === "stand") { // The feet find the bottom: the same body, now said to stand there.
      const g = floor(at.x, at.z) ?? at.y, up = s.y - s.rest - g; at.y = g; this.goal.copy(at); this.shown.hip += up; this.was.hip += up; s.stop(); this.face = this.yaw; this.faceV = 0; this.acc.set(0, 0, 0); this.asked.set(0, 0, 0); this.rate = 1; this.landing = 0.6; const v = this.vel, l = Math.hypot(v.x, v.z); if (l > 0.7) v.multiplyScalar(0.7 / l); this.idle = this.want.lengthSq() < 0.02; if (this.idle) this.cut(this.moves.clip("idle", this.who), 30, this.who, 0.34, dt); else { this.climbing(dt); this.match(dt, true, (4 * LN2) / 0.24 / 2); this.seam.half = 0.3; this.seek = 0.3; } return false;
    }
    const fresh = !s.on; if (fresh) { s.start(me, this.act ? this.fallV : 0); const up = this.shown.hip; this.shown.hip = 0; this.was.hip -= up; this.act = null; this.grip = 0; this.hold = false; this.lift = 0; }
    me.shown = this.raw; s.step(dt, me, (p, v, t) => this.slide(p, v, t), floor); this.yaw = this.face = me.yaw; if (fresh) this.seam.start(this.shown, this.was, this.raw, this.raw, dt, 0.32);
    copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt); this.idle = false; this.loose = true; this.quiet = 0; this.hush *= Math.exp(-4 * dt); return true;
  }
  /** Seconds until the feet are trusted to the ground again. */ private landing = 0;
  private readonly ahead = new THREE.Vector3();
  /** Played faster, a recording's next second is over sooner: ask where the player will be by then. */
  private match(dt: number, must: boolean, y: number): void {
    const { goal, vel, acc, at } = this, want = this.pacing, path: number[] = [], heads: number[] = [], c = Math.cos(this.yaw), s = Math.sin(this.yaw), asks = want.lengthSq() > 0.02, to = this.toward(); for (const u of [1 / 3, 2 / 3, 1]) { const t = u / this.rate, e = Math.exp(-y * t), one = (k: "x" | "z"): number => { const j0 = vel[k] - want[k], j1 = acc[k] + j0 * y; return e * (-j1 / (y * y) + (-j0 - j1 * t) / y) + j1 / (y * y) + j0 / y + want[k] * t + goal[k] - at[k]; }, x = one("x"), z = one("z"), h = wrap(this.face + wrap(to - this.face) * (1 - Math.exp(-6.5 * t)) - this.yaw); path.push(x * c - z * s, x * s + z * c); heads.push(Math.sin(h), Math.cos(h)); }
    const now = this.clip.kind === "move" ? (this.clip.first + Math.floor(this.t)) * 2 + this.side : -1, got = this.moves.find(this.moves.ask(this.shown, this.was, dt * this.rate, [...path, ...heads]), must ? -1 : now), f = this.moves.frame(got.id); if (f.clip === this.clip && f.side === this.side && Math.abs(f.at - this.t) < 6 && !must) return; this.cut(f.clip, f.at, f.side, 0.13, dt);
  }
  /** Along walls, whichever way they face, and never nearer than a shoulder: what is taken from the speed is only the part of it that goes into the wall. */
  slide(p: THREE.Vector3, v: THREE.Vector3, dt: number): void { this.along(p, v, dt); this.ground.apart?.(p, v, dt); }
  private along(p: THREE.Vector3, v: THREE.Vector3, dt: number): void {
    const n = new THREE.Vector3(), d = new THREE.Vector3(), from = new THREE.Vector3(), wall = new THREE.Vector3();
    for (let turn = 0; ; turn++) {
      const l = Math.hypot(v.x, v.z); if (l * dt < 1e-5) return; if (turn === 4) { v.x = v.z = 0; return; } d.set(v.x / l, 0, v.z / l); let room = 1e9, into = 0;
      for (const h of [0.5, 1.2]) for (const s of [0, -0.2, 0.2]) { const far = this.ground.ahead(from.set(p.x + d.z * s, p.y + h, p.z - d.x * s), d, l * dt + 0.75, n); if (far === null) continue; n.y = 0; if (n.lengthSq() < 1e-6) continue; n.normalize(); let c = d.dot(n); if (c > 0) { n.negate(); c = -c; } const gap = far * -c - 0.28 + (s ? 0.08 : 0); if (gap < room && l * dt * -c > Math.max(0, gap)) { room = gap; into = l * -c; wall.copy(n); } }
      if (room === 1e9) { p.addScaledVector(d, l * dt); return; } const off = into - Math.max(0, room) / dt + 1e-4; v.x += wall.x * off; v.z += wall.z * off;
    }
  }
  private special(dt: number): void {
    const { at } = this; this.grip *= Math.exp(-14 * dt); this.loose = true; if (this.act === "climb") { this.climb(dt); return; }
    const [a, b] = this.clip.air!, air = this.t >= a && this.t < b, f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (!this.hold) this.t += dt * 30; this.moves.sample(this.clip, this.t, this.side, this.raw); copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt);
    const after = this.t > b + 4, v = this.act === "hop" ? 0 : after ? THREE.MathUtils.lerp(this.pace, Math.min(this.pace, Math.hypot(this.want.x, this.want.z)), smooth(this.t, b + 4, b + 14)) : this.pace; const go = f.clone().multiplyScalar(v); if (this.act === "vault" && !after) at.addScaledVector(go, dt); else this.slide(at, go, dt); this.yaw += clamp(wrap(this.face - this.yaw) * (1 - Math.exp(-3 * dt)), -dt, dt);
    const g = this.ground.under(at, at.y + (this.act === "vault" ? 1.5 : 0.75), 40) ?? this.drop; if (this.act === "vault") { const u = clamp((this.t - a) / (b - a), 0, 1); this.lift = Math.max(0, this.top - 0.45) * Math.sin(Math.PI * u); if (this.t < b) at.y = this.drop; else at.y += (Math.min(g, this.drop + 0.4) - at.y) * (1 - Math.exp(-14 * dt)); } else if (air || this.hold) { if (g > at.y) at.y += (g - at.y) * (1 - Math.exp(-16 * dt)); }
    if (this.t >= b - 1 && this.act !== "vault") { if (at.y - g > 0.06) { this.hold = true; this.fallV = Math.min(this.fallV - 9.8 * dt, -1.2); at.y = Math.max(g, at.y + this.fallV * dt); } else { if (this.hold) this.t = b; this.hold = false; at.y += (g - at.y) * (1 - Math.exp(-14 * dt)); } } else if (this.hold) { this.fallV -= 9.8 * dt; at.y = Math.max(g, at.y + this.fallV * dt); if (at.y - g < 0.03) { this.hold = false; this.t = b; } }
    this.loose = air || this.hold; this.shown.hip += this.lift; const done = this.t > Math.min(this.clip.count - 4, b + (this.want.lengthSq() > 0.02 ? 9 : 26)); this.goal.copy(at); if (done) { this.vel.copy(go); this.vel.y = 0; this.end(dt); }
  }
  /** Up on to something: hands to the edge, pull, a knee over, stand. */
  private climb(dt: number): void {
    const { at } = this, c = this.moves.clip("hop"), f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); this.u += dt / this.span; const u = this.u, crouch = 7, tall = c.air![0], to = (n: number, t: number, half: number): void => { if (this.phase === n) { this.phase++; this.cut(c, t, 0, half, dt); } }; if (u > 0.16) to(0, tall, 0.1); if (u > 0.52) to(1, crouch, 0.14); if (u > 0.82) to(2, crouch + 1, 0.12); if (this.phase === 3) this.t = Math.max(1, this.t - dt * 20); this.moves.sample(c, this.t, 0, this.raw); copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt);
    const near = this.wall.clone().addScaledVector(f, -0.30), over = this.wall.clone().addScaledVector(f, 0.36), a = smooth(u, 0.02, 0.2), b = smooth(u, 0.52, 0.9); at.x = THREE.MathUtils.lerp(THREE.MathUtils.lerp(this.start.x, near.x, a), over.x, b); at.z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(this.start.z, near.z, a), over.z, b); at.y = this.start.y + this.top * smooth(u, 0.17, 0.78); this.grip = smooth(u, 0.06, 0.18) * (1 - smooth(u, 0.66, 0.84)); this.goal.copy(at); this.loose = u < 0.8; if (u >= 1) { at.y = this.start.y + this.top; this.vel.set(0, 0, 0); this.end(dt); }
  }
  /** Back to the recordings, from whatever is shown now. */ end(dt: number): void { this.act = null; this.lift = 0; this.grip = 0; this.acc.set(0, 0, 0); this.face = this.yaw; this.faceV = 0; this.seek = 0; if (this.want.lengthSq() > 0.02) this.match(dt, true, (4 * LN2) / 0.24 / 2); else { this.idle = true; const c = this.moves.clip("idle", this.who); this.cut(c, 4 + this.random() * c.count * 0.5, this.who, 0.25, dt); } }
  /** Hands and shoulders of somebody talking, over whatever the legs are doing. */
  private finish(dt: number): void { this.hush += ((this.idle && !this.act ? this.talking : this.talking * 0.25) - this.hush) * (1 - Math.exp(-3 * dt)); if (this.hush < 0.01) return; const c = this.moves.clip("talk", this.who); this.talkT += dt * 27 * this.talkWay; if (this.talkT > c.count - 4) this.talkWay = -1; if (this.talkT < 3) this.talkWay = 1; this.moves.sample(c, this.talkT, this.who, this.talk); blend(this.shown, this.talk, this.hush * 0.55, 1, 5); blend(this.shown, this.talk, this.hush * 0.85, 5, 13); }
}
