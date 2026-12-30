// The player's side of walking: where they want to go, the recording that takes them there, and the special moves
// (hop, leap, running jump, fall), which are recordings too. Past the chest in water swim.ts has them, and climb.ts has
// them for as long as they are getting up, over or down something.
import * as THREE from "three";
import type { Climber } from "./climb.js";
import { blend, copyPose, Moves, pose, Seam, type Pose } from "./motion.js";
import { Stance } from "./stance.js";
import type { Bather, Swim } from "./swim.js";
export interface Ground { /** Height of what is under a point, or null for nothing near. */ under(p: THREE.Vector3, from: number, reach: number): number | null; /** Distance to a wall this way, or null, and which way it faces. */ ahead(p: THREE.Vector3, dir: THREE.Vector3, reach: number, normal?: THREE.Vector3): number | null; /** Out of whatever is thinner or lower than looking ahead finds. */ apart?(p: THREE.Vector3, v: THREE.Vector3, dt: number): void }
type Clip = ReturnType<Moves["clip"]>;
/** The fastest steady run each has, metres a second. */ const RUN = [4.9, 5.4];
/** Up steps a walk loses this much of its speed and steps this much quicker, which together make its stride about one step long. */ const SLOW = 0.45, QUICK = 0.3;
/** The hardest anybody brakes, sets off or turns, m/s². */ const GRIP = 12;
/** The quickest anybody turns on the spot. */ const SPIN = 3.7; /** Turning about: how slow is slow enough to push off again. */ const SLOWED = 0.9;
const LN2 = 0.6931, TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export type Act = "hop" | "leap" | "runjump" | "vault" | "climb" | "fall";
export class Walker {
  /** Where the body is shown, and which way it faces. */ readonly at = new THREE.Vector3(); yaw = 0; /** What the player asks for, in metres a second over the ground. */ readonly want = new THREE.Vector3(); readonly shown: Pose = pose(); act: Act | null = null; talking = 0;
  /** Hands on something: where, and how much. */ readonly hands = [new THREE.Vector3(), new THREE.Vector3()]; grip = 0; /** Getting up, over and down things, for whoever does. */ climber: Climber | null = null; /** Feet off the ground on purpose. */ loose = false; idle = true; /** Up and down, -1 to 1: only water has any. */ rise = 0; readonly goal = new THREE.Vector3(); readonly vel = new THREE.Vector3(); readonly acc = new THREE.Vector3(); face = 0; private faceV = 0; /** Somebody else moves the legs while this says so: sideways and backward steps with a weapon up (arms/gait.ts). */ lead: ((dt: number) => boolean) | null = null;
  private clip: Clip; private t = 0; private side = 0; private seek = 0; private quiet = 1; /** Recordings end at a run. Faster than that they are played faster, over the ground and in the legs alike, so feet still stay where they land. */ private rate = 1; private talkWay = 1; readonly was: Pose = pose(); private readonly raw: Pose = pose(); private readonly before: Pose = pose(); private readonly talk: Pose = pose(); private readonly seam = new Seam(); private hush = 0; private talkT = 3; /** How much the hands are talking. */ get speaking(): number { return this.hush; } private asked = new THREE.Vector3(); private rnd = 7;
  private fallV = 0; private hold = false; private pace = 1; private drop = 0;
  /** How they stand when they stand. */ stance: Stance; private readonly balls = new Float32Array(6);
  constructor(public moves: Moves, private readonly ground: Ground, private readonly who: number, readonly swim: Swim | null = null) { this.stance = new Stance(moves.joints, moves.toes, moves.sex, who); this.clip = moves.clip("idle", who); this.t = 20; }
  /** Turning on the spot, radians a second, to the left. */ round = 0;
  /** Limbs of other lengths, on somebody who goes on with what they were doing. */ fitted(m: Moves): void { const s = this.stance; this.moves = m; this.stance = new Stance(m.joints, m.toes, m.sex, this.who); this.stance.hush = s.hush; this.stance.free = s.free; this.stance.age = s.age; Object.assign(this.stance.may, s.may); if ((this.stance.mate = s.mate)) s.mate!.mate = this.stance; this.stance.settle(this.at, this.yaw); }
  /** Face this way without going anywhere. */ turn(yaw: number): void { this.face = yaw; }
  place(p: THREE.Vector3, yaw: number): void { this.at.copy(p); this.goal.copy(p); this.yaw = this.face = yaw; this.round = 0; this.vel.set(0, 0, 0); this.acc.set(0, 0, 0); this.want.set(0, 0, 0); this.swim?.reset(); this.climber?.stop(); this.act = null; this.idle = true; this.grip = 0; this.hold = false; this.clip = this.moves.clip("idle", this.who); this.t = 20; this.side = this.who; this.stance.settle(p, yaw); this.stance.step(0, p, yaw, this.shown); copyPose(this.shown, this.was); }
  private random(): number { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }
  /** Carry on from another moment, melting into it. */
  private cut(clip: Clip, t: number, side: number, half: number, dt: number): void { this.moves.sample(clip, t, side, this.raw); this.moves.sample(clip, Math.max(0, t - dt * 30 * (clip.kind === "move" ? this.rate : 1)), side, this.before); this.seam.start(this.shown, this.was, this.raw, this.before, dt, half); this.clip = clip; this.t = t; this.side = side; this.kept = 0; }
  /** Come to a stand, on the feet as they are. */
  private rest(half: number, dt: number): void { this.idle = true; this.moves.feet(this.shown, this.balls); this.balls[0]! += this.shown.px; this.balls[3]! += this.shown.px; this.balls[2]! += this.shown.pz; this.balls[5]! += this.shown.pz; this.stance.begin(this.balls, this.at, this.yaw); this.stance.step(0, this.at, this.yaw, this.raw); copyPose(this.raw, this.before); this.seam.start(this.shown, this.was, this.raw, this.before, dt, half); this.clip = this.moves.clip("idle", this.who); this.t = 20; this.side = this.who; }
  /** Space: whatever makes sense from here. */
  jump(dt: number): void {
    if (this.act || this.climber?.ask()) return; const wet = this.swim && (this.swim.on || this.swim.depth > 0.75), go = Math.hypot(this.vel.x, this.vel.z);
    if (wet) return; if (go > 2.1) { const c = this.moves.clip("runjump"); this.cut(c, Math.max(0, c.air![0] - 5), 0, 0.1, dt); this.begin("runjump", go); } else if (go > 0.5) { const c = this.moves.clip("leap"); this.cut(c, Math.max(0, c.air![0] - 7), 0, 0.12, dt); this.begin("leap", Math.max(1.3, go)); } else { const c = this.moves.clip("hop"); this.cut(c, 1, 0, 0.12, dt); this.begin("hop", 0); }
  }
  private begin(a: Act, speed: number): void { this.act = a; this.led = null; this.idle = false; this.hold = false; this.fallV = 0; this.pace = speed; this.drop = this.at.y; }
  step(dt: number): void {
    if (dt <= 0 || this.climber?.step(dt) || (this.swim && this.afloat(dt, this.swim))) return; if (!this.act && this.lead?.(dt)) { this.finish(dt); return; } const { goal, vel, acc, at } = this, want = this.climbing(dt);
    // The player's own point: it springs toward what is asked, and walls stop it.
    const y = (4 * LN2) / 0.24 / 2, e = Math.exp(-y * dt), asks = want.lengthSq() > 0.02, vx0 = vel.x, vz0 = vel.z; for (const k of ["x", "z"] as const) { const j0 = vel[k] - want[k], j1 = acc[k] + j0 * y; vel[k] = e * (j0 + j1 * dt) + want[k]; acc[k] = e * (acc[k] - j1 * y * dt); } /* No harder than feet can hold the ground: turning about at a sprint takes a plant and a push, and that takes its time. */ const pull = Math.hypot(vel.x - vx0, vel.z - vz0) / dt; if (pull > GRIP) { const u = GRIP / pull; vel.x = vx0 + (vel.x - vx0) * u; vel.z = vz0 + (vel.z - vz0) * u; const l = Math.hypot(acc.x, acc.z); if (l > GRIP) acc.multiplyScalar(GRIP / l); }
    if (asks && this.want.lengthSq() > 0.02) { const to = this.face + wrap(this.toward() - this.face), yy = (4 * LN2) / 0.2 / 2, ee = Math.exp(-yy * dt), j0 = this.face - to, j1 = this.faceV + j0 * yy; this.face = ee * (j0 + j1 * dt) + to; this.faceV = ee * (this.faceV - j1 * yy * dt); } else this.faceV *= Math.exp(-10 * dt);
    if (this.act) { this.special(dt); this.finish(dt); return; }
    this.slide(goal, vel, dt); const sharp = this.asked.distanceTo(want) > 0.5; this.asked.lerp(want, 1 - Math.exp(-6 * dt)); this.seek -= dt; this.kept += dt; this.quiet = asks || Math.hypot(vel.x, vel.z) > 0.12 ? 0 : this.quiet + dt;
    /* Some recordings of braking end stock still, astride: as soon as the legs have stopped they stand up out of it, and do not wait there. */ const legs = Math.hypot(this.shown.vx, this.shown.vz); this.stuck = !asks && !this.idle && legs < 0.05 && pull < 6 ? this.stuck + dt : 0; if (!this.idle && ((this.quiet > 0.35 && legs < 0.3) || this.stuck > 0.09)) { this.stuck = 0; this.rest(0.24, dt); }
    if (this.idle && asks) { this.idle = false; this.seek = 0; }
    const pace = Math.hypot(vel.x, vel.z), own = this.clip.pace; /* Between two made strides, the nearer one a little quicker or slower. */ this.rate += ((own && !this.idle && pace < RUN[this.who]! ? clamp(pace / own, 0.82, 1.2) : clamp(pace / RUN[this.who]!, 1, 1.4)) * (1 + QUICK * this.stair) * this.heavy - this.rate) * (1 - Math.exp(-8 * dt));
    if (!this.idle && this.clip.beat && this.t > this.clip.count - 13) this.t -= this.clip.beat * Math.floor((this.t - 1) / this.clip.beat);
    const last = this.t > this.clip.count - 3; if (!this.idle && ((this.seek <= 0 && (!sharp || this.kept > 0.15)) || last || (sharp && this.seek < 0.07 && this.kept > 0.15))) { this.seek = 0.1; if (last || !this.steady(dt)) this.match(dt, last, y); }
    if (this.idle) this.stance.step(dt, at, this.yaw, this.raw); else { this.t += dt * 30 * this.rate; this.moves.sample(this.clip, this.t, this.side, this.raw); } copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt);
    // Go where the recording goes, leaning toward the player's point; never far from it.
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), still = this.idle ? 0 : this.rate, vx = this.shown.vx * still, vz = this.shown.vz * still, go = Math.hypot(vx, vz); at.x += (vx * c + vz * s) * dt; at.z += (-vx * s + vz * c) * dt; this.yaw += this.shown.spin * still * dt;
    const dx = goal.x - at.x, dz = goal.z - at.z, d = Math.hypot(dx, dz), /* A walk sways from foot to foot: that much is its own, and pulling it straight would drag the feet. */ step = Math.min(Math.max(0, d - (this.idle ? 0 : 0.022)) * (1 - Math.exp((-LN2 / 0.15) * dt)), (0.45 * go + 0.12) * dt); if (d > 1e-5) { const over = Math.max(step, d - 0.17); at.x += (dx / d) * over; at.z += (dz / d) * over; } const turn = wrap(this.face - this.yaw), /* Left far behind it hurries, and never jumps: somebody told to face another way was round in a frame. */ most = (1.4 + go + Math.min(9, 16 * Math.max(0, Math.abs(turn) - 0.7))) * dt; if (this.idle && !asks) { /* On the spot nobody spins: a half turn takes over a second, begun and ended gently, and the feet go along. */ const to = Math.sign(turn) * Math.min(SPIN, Math.abs(turn) * 5); this.round += clamp(to - this.round, -18 * dt, 18 * dt); this.yaw += this.round * dt; } else { const by = clamp(turn * (1 - Math.exp((-LN2 / 0.14) * dt)), -most, most); this.yaw += by; this.round += (0 - this.round) * (1 - Math.exp(-8 * dt)); } this.stance.round = this.idle ? this.round : 0; this.stance.left = this.idle ? wrap(this.face - this.yaw) : 0;
    if (this.footing(dt, go)) return; goal.y = at.y; this.landing -= dt; this.loose = this.landing > 0; this.finish(dt);
  }
  /** Down on to whatever is under them, or off it: true if that has become a climb down. Aiming, somebody else walks them (arms/gait.ts), and still needs this. */
  footing(dt: number, go: number): boolean {
    const { at } = this; const g = this.ground.under(at, at.y + 0.75, this.swim && this.swim.waters.level(at.x, at.z) !== null ? 16 : 4 /* off a pier it is the bed that is under them */); if (g === null) return false; if (at.y - g > 0.32 && this.climber?.off(at.y - g)) return true; if (at.y - g > 0.5) { const k = this.moves.clip("runjump"); this.cut(k, k.air![0] + 6, 0, 0.18, dt); this.begin("fall", go); this.hold = true; } else at.y += (g - at.y) * (1 - Math.exp(-13 * dt)); return false;
  }
  /** What is asked, less what stairs take off a walk: at a walk's own pace the stride is two steps long, and nobody goes up like that. */
  private readonly pacing = new THREE.Vector3(); private steep = 0; /** Walking up steps, 0 to 1. */ stair = 0; private about = false; /** What they braked with. It ends in standing, so it is not what they push off with. */ private spent: Clip | null = null; private spentFor = 0; /** Seconds since the last cut: somebody turning hard changes their mind every frame, and legs that follow every change go nowhere. */ private kept = 1;
  private climbing(dt: number): THREE.Vector3 {
    const { want, at } = this, go = want.length(); let up = 0; if (go > 0.1 && go < 2.2 && !this.act) { const h = (d: number): number => { const g = this.ground.under(this.ahead.copy(at).addScaledVector(want, d / go), at.y + 0.75, 1.5); return g === null ? 0 : (g - at.y) / d; }; up = Math.max(0, Math.min(h(0.45), h(0.9))); if (up > 0.9) up = 0; }
    this.steep += (up - this.steep) * (1 - Math.exp(-5 * dt)); this.stair = go < 2.2 ? smooth(this.steep, 0.1, 0.4) : 0; this.pacing.copy(want).multiplyScalar(1 - SLOW * this.stair);
    // Turning about at a run: first they brake, still facing the way they were going, and only then plant a foot and push off the other way.
    const v = this.vel, fast = Math.hypot(v.x, v.z), back = go > 0.5 ? (v.x * want.x + v.z * want.z) / (go * Math.max(fast, 1e-6)) : 0; this.about = !this.act && back < (this.about ? 0 : -0.5) && fast > (this.about ? SLOWED : 2.3); if (this.about) { this.pacing.set(0, 0, 0); this.spent = this.clip; this.spentFor = 0.5; } else if ((this.spentFor -= dt) < 0) this.spent = null;
    // Water: the same stride played slower, so that the legs are seen to push through it, and stepping where a wave shoves.
    const s = this.swim; this.heavy = 1; if (s && s.depth > 0.04) { const w = s.wade(), l = this.pacing.length(); this.heavy = w.slow; if (l > 0) this.pacing.multiplyScalar((Math.min(l, w.most) * w.slow) / l); this.pacing.add(s.shove(this.pushed)); } return this.pacing;
  }
  /** Which way they mean to face: where they are asked to go, not where a wave is pushing them. They lean into that, and lose ground. */
  private toward(): number { const w = this.want; return w.lengthSq() > 0.02 && !this.about ? Math.atan2(w.x, w.z) : this.face; }
  private readonly pushed = new THREE.Vector3(); private heavy = 1; private readonly feeler = new THREE.Vector3();
  /** In water: whether it has them, and then the whole of the step. */
  private afloat(dt: number, s: Swim): boolean {
    const { at } = this, y = s.on ? s.y + 0.35 : at.y + 0.75, floor = (x: number, z: number): number | null => this.ground.under(this.feeler.set(x, y, z), y, 14), me: Bather = { at, goal: this.goal, vel: this.vel, want: this.want, yaw: this.yaw, shown: this.shown, rise: this.rise };
    const got = s.feel(dt, me, s.on || this.act ? floor(at.x, at.z) : at.y); if (!s.on) { if (got !== "float" || (this.act && at.y + s.rest * 0.75 > s.level)) return false; }
    if (s.on && got === "stand") { // The feet find the bottom: the same body, now said to stand there.
      const g = floor(at.x, at.z) ?? at.y, up = s.y - s.rest - g; at.y = g; this.goal.copy(at); this.shown.hip += up; this.was.hip += up; s.stop(); this.face = this.yaw; this.faceV = 0; this.acc.set(0, 0, 0); this.asked.set(0, 0, 0); this.rate = 1; this.landing = 0.6; const v = this.vel, l = Math.hypot(v.x, v.z); if (l > 0.7) v.multiplyScalar(0.7 / l); this.idle = this.want.lengthSq() < 0.02; if (this.idle) this.rest(0.34, dt); else { this.climbing(dt); this.match(dt, true, (4 * LN2) / 0.24 / 2); this.seam.half = 0.3; this.seek = 0.3; } return false;
    }
    const fresh = !s.on; if (fresh) { s.start(me, this.act ? this.fallV : 0); const up = this.shown.hip; this.shown.hip = 0; this.was.hip -= up; this.act = null; this.grip = 0; this.hold = false; }
    me.shown = this.raw; s.step(dt, me, (p, v, t) => this.slide(p, v, t), floor); this.yaw = this.face = me.yaw; if (fresh) this.seam.start(this.shown, this.was, this.raw, this.raw, dt, 0.32);
    copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt); this.idle = false; this.loose = true; this.quiet = 0; this.hush *= Math.exp(-4 * dt); return true;
  }
  /** Seconds until the feet are trusted to the ground again. */ private landing = 0;
  /** Seconds the legs have been still with nothing asked of them. */ private stuck = 0;
  private readonly ahead = new THREE.Vector3();
  /** Going straight on, faster or slower: the stride made for that pace, taken up at the same moment of it. A search would waver between two that are as good. */
  private steady(dt: number): boolean {
    const c = this.clip, go = Math.hypot(this.vel.x, this.vel.z), to = this.pacing.length(); if (!c.beat || c.name.includes("r", 4) || go < 0.4 || to < 0.4 || Math.abs(to - go) > 1.7 || this.stair > 0.2 || Math.abs(wrap(this.face - this.yaw)) > 0.2 || Math.abs(wrap(this.toward() - this.face)) > 0.2) return false;
    const runs = c.name.startsWith("run"), run = go > (runs ? 1.95 : 2.2) /* people walk on a little faster than they would slow to a walk */, off = (s: Clip): number => Math.abs(Math.log(go / s.pace!)); let best = c, least = run === runs ? off(c) - 0.025 : Infinity; for (const s of this.moves.strides) if (s.name.startsWith("run") === run && off(s) < least) { best = s; least = off(s); }
    if (best !== c) { const u = this.t / c.beat + (this.side ? 0.5 : 0), h = u * 2 - Math.floor(u * 2); /* A walk breaks into a run, and a run falls back to a walk, as a foot lands. */ if (run !== runs && h > 0.24) { this.seek = 0; return true; } this.rate *= c.pace! / best.pace!; this.cut(best, (1 + u - Math.floor(u)) * best.beat!, 0, run === runs ? 0.13 : 0.2, dt); } return true;
  }
  /** Played faster, a recording's next second is over sooner: ask where the player will be by then. */
  private match(dt: number, must: boolean, y: number): void {
    const { goal, vel, acc, at } = this, want = this.pacing, path: number[] = [], heads: number[] = [], c = Math.cos(this.yaw), s = Math.sin(this.yaw), asks = want.lengthSq() > 0.02, to = this.toward(); for (const u of [1 / 3, 2 / 3, 1]) { const t = u / this.rate, e = Math.exp(-y * t), one = (k: "x" | "z"): number => { const j0 = vel[k] - want[k], j1 = acc[k] + j0 * y; return e * (-j1 / (y * y) + (-j0 - j1 * t) / y) + j1 / (y * y) + j0 / y + want[k] * t + goal[k] - at[k]; }, x = one("x"), z = one("z"), h = wrap(this.face + wrap(to - this.face) * (1 - Math.exp(-6.5 * t)) - this.yaw); path.push(x * c - z * s, x * s + z * c); heads.push(Math.sin(h), Math.cos(h)); }
    const stray = (!this.about && this.spent === this.clip) || !this.idle && this.stair < 0.2 && this.clip.pace !== undefined && Math.abs(Math.hypot(vel.x, vel.z) / this.clip.pace - 1) > 0.19; // The wrong pace of stride: not that one again.
    const halts = !asks && Math.hypot(want.x, want.z) < 0.1, now = this.clip.kind === "move" ? (this.clip.first + Math.floor(this.t)) * 2 + this.side : -1, got = this.moves.find(this.moves.ask(this.shown, this.was, dt * this.rate, [...path, ...heads]), must || stray || (halts && this.clip.made) ? -1 : now, stray ? this.clip : undefined, halts), f = this.moves.frame(got.id); if (f.clip === this.clip && f.side === this.side && Math.abs(f.at - this.t) < 6 && !must) return;
    // From one steady stride to another: the same moment of it to the fraction, and to itself not at all.
    let on = f.at; const a = this.clip.beat, b = f.clip.beat; if (a && b) { const off = wrap((this.t / a + (f.side === this.side ? 0 : 0.5) - f.at / b) * TAU) / TAU; if (Math.abs(off) < 0.12) { if (f.clip === this.clip && f.side === this.side && !must) return; on = Math.max(0, f.at + off * b); } } this.cut(f.clip, on, f.side, 0.13, dt);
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
  /** A recorded jump, for the arms (leap.ts): seconds since the feet left, less than nothing before that, how long they are off the ground, and which knee leads. */
  get jumping(): { since: number; lasts: number; spot: boolean; lead: 0 | 1 } | null {
    if (this.act !== "hop" && this.act !== "leap" && this.act !== "runjump") return null; const [a, b] = this.clip.air!; if (this.led === null) { this.moves.sample(this.clip, a + 3, this.side, this.before); const fore = (k: number): number => new THREE.Vector3(0, -1, 0).applyQuaternion(new THREE.Quaternion().fromArray(this.before.local as unknown as number[], k * 4)).z; this.led = fore(13) > fore(16) ? 0 : 1; }
    return { since: (this.t - a) / 30, lasts: (b - a) / 30, spot: this.act === "hop", lead: this.led }; } private led: 0 | 1 | null = null;
  private special(dt: number): void {
    const { at } = this; this.grip *= Math.exp(-14 * dt); this.loose = true;
    const [a, b] = this.clip.air!, air = this.t >= a && this.t < b, f = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); if (!this.hold) this.t += dt * 30; this.moves.sample(this.clip, this.t, this.side, this.raw); copyPose(this.shown, this.was); copyPose(this.raw, this.shown); this.seam.apply(this.shown, dt);
    const after = this.t > b + 4, v = this.act === "hop" ? 0 : after ? THREE.MathUtils.lerp(this.pace, Math.min(this.pace, Math.hypot(this.want.x, this.want.z)), smooth(this.t, b + 4, b + 14)) : this.pace; const go = f.clone().multiplyScalar(v); this.slide(at, go, dt); this.yaw += clamp(wrap(this.face - this.yaw) * (1 - Math.exp(-3 * dt)), -dt, dt);
    const g = this.ground.under(at, at.y + 0.75, 40) ?? this.drop; if ((air || this.hold) && g > at.y) at.y += (g - at.y) * (1 - Math.exp(-16 * dt));
    if (this.t >= b - 1 || this.hold) { if (at.y - g > 0.06) { this.hold = true; this.fallV = Math.min(this.fallV - 9.8 * dt, -1.2); at.y = Math.max(g, at.y + this.fallV * dt); } else { /* From a height, the legs take it. */ if (this.hold && this.climber?.landed(-this.fallV)) return; if (this.hold) this.t = b; this.hold = false; at.y += (g - at.y) * (1 - Math.exp(-14 * dt)); } }
    this.loose = air || this.hold; const done = this.t > Math.min(this.clip.count - 4, b + (this.want.lengthSq() > 0.02 ? 9 : 26)); this.goal.copy(at); if (done) { this.vel.copy(go); this.vel.y = 0; this.end(dt); }
  }
  /** On again from wherever something else has left them: `shown` and `was` already say how they are. */
  resume(at: THREE.Vector3, yaw: number, v: THREE.Vector3, dt: number): void { this.at.copy(at); this.goal.copy(at); this.yaw = yaw; this.vel.copy(v).setY(0); this.asked.copy(this.want); this.pacing.copy(this.want); this.rate = 1; this.landing = 0; this.quiet = 0; this.hold = false; this.fallV = 0; this.loose = false; this.idle = false; this.end(dt); }
  /** Turned by what they stand on. */ veer(by: number): void { this.face += by; }
  /** Back to the recordings, from whatever is shown now. */ end(dt: number): void { this.act = null; this.grip = 0; this.acc.set(0, 0, 0); this.face = this.yaw; this.faceV = 0; this.seek = 0; if (this.want.lengthSq() > 0.02) this.match(dt, true, (4 * LN2) / 0.24 / 2); else this.rest(0.25, dt); }
  /** The back and head of somebody talking, over whatever the legs are doing. The hands have their own way (stance.ts): the recorded one had both up all the time. */
  private finish(dt: number): void { this.stance.speak(dt, this.idle && !this.act ? this.talking : 0); this.hush += ((this.idle && !this.act ? this.talking : this.talking * 0.25) - this.hush) * (1 - Math.exp(-3 * dt)); if (this.hush < 0.01) return; const c = this.moves.clip("talk", this.who); this.talkT += dt * 27 * this.talkWay; if (this.talkT > c.count - 4) this.talkWay = -1; if (this.talkT < 3) this.talkWay = 1; this.moves.sample(c, this.talkT, this.who, this.talk); blend(this.shown, this.talk, this.hush * 0.4, 1, 5); }
}
