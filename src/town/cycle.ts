// How a bicycle goes: two wheels in line that stay up only by being steered under whoever leans on them. Nothing here
// draws, or knows the town; scripts/bike.ts runs it in node.
//
// Lean is the state everything hangs on. An upright bicycle that wants to go left must first be steered a little right,
// so that it falls left, and then be steered after its own fall. That countersteer is not put on for show: it is what
// the rider's law below does with the equation of a falling pole on a cart. The player only asks which way.
import * as THREE from "three";
import { DIM, reachOf } from "./bicycle.js";
import { GRIP, tyreOf } from "./surfaces.js";
export interface Terrain {
  /** What is under a point, looking down from `from`. */ floor(x: number, z: number, from: number, reach: number): { y: number; mat: string } | null;
  /** The shortest way out of whatever the bicycle is in, or null. */ knock(at: THREE.Vector3, yaw: number): { x: number; z: number; deep: number } | null;
  /** The nearest upright thing this way. */ ahead(o: THREE.Vector3, d: THREE.Vector3, reach: number): { distance: number; normal: THREE.Vector3 } | null;
}
/** What the player asks: `go` 0 to 1, `back` 0 to 1 (brakes, and once stopped, backward), `turn` -1 to 1 with left positive. */
export interface Ask { go: number; back: number; turn: number; /** Both brakes, hard. */ hard: boolean; /** Out of the saddle. */ stand: boolean }
export interface Air { wind: THREE.Vector3; wet: number }
/** What each of them can do: watts taking it easy, pushing, and out of the saddle for a while; the most turning force on the cranks. */
export const LEGS = [{ mass: 60, easy: 75, push: 150, sprint: 330, twist: 62 }, { mass: 78, easy: 105, push: 220, sprint: 460, twist: 80 }] as const;
const G = 9.81, L = DIM.base, R = DIM.wheel, OWN = 17, AHEAD = 0.43, TALL = 1.08, SPREAD = 1.18, SUB = 1 / 240, TAU = Math.PI * 2; /** The highest thing a wheel rolls up. */ export const KERB = 0.17;
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, wrap = (a: number): number => a - TAU * Math.round(a / TAU);
export class Cycle {
  /** Its own sizes: a motorbike goes by the same rules on others (police/machine.ts). */ protected readonly size: { rear: number; front: number; base: number; wheel: number } = DIM;
  /** On the ground, under the bottom bracket. */ readonly at = new THREE.Vector3(); /** Which way it heads, as a person's yaw: forward is (sin, 0, cos). */ yaw = 0; speed = 0; /** To the left, and how fast. */ lean = 0; leanV = 0; /** Of the front wheel; left is positive. */ steer = 0; protected steerV = 0; /** Nose up. */ pitch = 0;
  /** Heights of the ground under each wheel, as the wheel feels it: behind, in front. */ readonly rise: [number, number] = [0, 0]; private readonly fall: [number, number] = [0, 0]; /** Turned so far: behind, in front, the cranks. */ readonly roll: [number, number] = [0, 0]; crank = -0.6; crankV = 0; gear = 0; private shift = 0; protected waited = 9;
  /** The wheel is turning and the cranks are not driving it. */ free = false; /** Of what the legs can do, 0 to 1. */ effort = 0; private tired = 0; /** 0 none, 1 all the brakes there are. */ brake = 0; private pads = 0; /** How hard a tyre is being dragged over the ground. */ skid = 0; protected tail = 0; /** What the turn asks for, as it is being given. */ turn = 0;
  /** Stopped, with a foot on the ground. */ stopped = true; made = "road.asphalt"; /** Forces as they were felt last: along (speeding up is positive) and across. */ readonly felt = { along: 0, across: 0 }; /** What came of the last step, once: how hard it hit something, straight on. */ hit = 0; /** Set, nothing is looked after: a front brake can put its rider over the bars. */ raw = false; over = false;
  constructor(public who: 0 | 1 = 0) {}
  get mass(): number { return LEGS[this.who].mass + OWN; }
  /** Steps of the pedals a minute. */ get cadence(): number { return (this.crankV / TAU) * 60; }
  place(at: THREE.Vector3, yaw: number, ground: Terrain): void { this.at.copy(at); this.yaw = yaw; this.speed = this.lean = this.leanV = this.steer = this.steerV = this.pitch = this.crankV = this.skid = this.tail = this.brake = this.turn = this.effort = this.hit = 0; this.over = false; this.gear = 0; this.stopped = true; this.fall[0] = this.fall[1] = 0; this.rise[0] = this.feel(this.size.rear, ground); this.rise[1] = this.feel(this.size.front, ground); this.settle(); }
  private point(z: number, side = 0): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [this.at.x + s * z + c * side, this.at.z + c * z - s * side]; }
  private readonly under = (x: number, z: number, g: Terrain, from = this.at.y): number | null => { const h = g.floor(x, z, from + 0.42, 1.6); if (h) this.made = h.mat; return h && h.y - from < 0.4 ? h.y : null; };
  /** How high a wheel stands here: round, it meets the edge of a kerb before it is over it, and leaves one after. */
  private feel(z: number, g: Terrain): number {
    let best = -Infinity, was: number | null = null, wasZ = 0; const from = z < 0 ? this.rise[0] : this.rise[1], base = Math.abs(from - this.at.y) < 0.6 ? from : this.at.y, see = (d: number): number | null => { const [x, w] = this.point(z + d); return this.under(x, w, g, base); }, take = (d: number, y: number): void => { if (y - base > KERB && d > 0.05) return; best = Math.max(best, y + Math.sqrt(this.size.wheel ** 2 - d * d) - this.size.wheel); };
    for (let i = -3; i <= 3; i++) { const d = i * 0.09, y = see(d); if (y === null) continue; if (was !== null && Math.abs(y - was) > 0.02) { let a = wasZ, b = d, ya = was; for (let k = 0; k < 5; k++) { const m = (a + b) / 2, h = see(m) ?? ya; if (Math.abs(h - ya) < Math.abs(h - y)) { a = m; ya = h; } else b = m; } take(y > was ? b : a, Math.max(y, was)); } take(d, y); was = y; wasZ = d; } return best === -Infinity ? base : best;
  }
  private settle(): void { const [r, f] = this.rise, t = clamp(-this.size.rear / this.size.base, 0, 1); this.at.y = r + (f - r) * t; this.pitch = Math.atan2(f - r, this.size.base); }
  step(dt: number, ask: Ask, air: Air, ground: Terrain): void {
    this.hit = 0; if (dt <= 0) return; const legs = LEGS[this.who], m = this.mass, grip = GRIP[tyreOf(this.made)], mu = 0.80 * grip.mu * (1 - 0.35 * air.wet), n = Math.max(1, Math.ceil(dt / SUB)), h = dt / n, go = clamp(ask.go, 0, 1), rolling = (0.0062 + 0.5 * grip.drag) * m * G;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), head = this.speed - (air.wind.x * sin + air.wind.z * cos) * 0.55, hill = Math.sin(this.pitch); let hardest = 0; const before = this.speed;
    // Effort comes and goes over a moment. Sprinting tires, and what is left then is a good push.
    const want = go; this.effort += (want - this.effort) * (1 - Math.exp(-(go ? 5 : 11) * dt)); this.tired = clamp(this.tired + dt * (ask.stand && go && this.speed > 1 ? 1 / 16 : -1 / 22), 0, 1); const top = ask.stand ? THREE.MathUtils.lerp(legs.sprint, legs.push * 1.15, smooth(this.tired, 0.5, 1)) : /* Sitting, more is given uphill or into the wind than on the flat. */ THREE.MathUtils.lerp(legs.easy, legs.push, clamp(hill * 22 + (head > 6.5 ? (head - 6.5) * 0.22 : 0) + (this.speed < 4 ? (4 - this.speed) * 0.5 : 0), 0, 1)), twist = legs.twist * (ask.stand ? 1.75 : 1);
    // Gears: chosen for the legs, one at a time, and never while they press hardest.
    this.shift = Math.max(0, this.shift - dt); { const beat = (Math.abs(this.speed) / reachOf(this.gear)) * 60, hot = ask.stand ? 88 : 76, low = ask.stand ? 58 : 55; if (!this.shift) { if (beat > hot && this.gear < 6) { this.gear++; this.shift = 0.55; } else if (beat < low && this.gear > 0) { this.gear--; this.shift = this.brake > 0.1 ? 0.16 : 0.45; } } }
    const ease = this.shift > 0.3 && this.gear > 0 ? 0.45 : 1, reach = reachOf(this.gear);
    // Brakes. Wet rims must first be wiped. The front does most, but no more than keeps the back wheel down.
    const back = this.speed > 0.05 ? clamp(ask.back, 0, 1) : 0, pull = ask.hard ? 1 : back * 0.62; this.brake += (pull - this.brake) * (1 - Math.exp(-(pull > this.brake ? 11 : 16) * dt)); this.pads = clamp(this.pads + (this.brake > 0.1 ? dt / 0.7 : -dt / 1.5), 0, 1); const bite = 1 - air.wet * (0.62 - 0.40 * this.pads), tip = ((L - AHEAD) / TALL) * G; let slow = this.brake * bite * (this.raw ? 0.95 : 0.52) * G; const most = mu * G * (this.raw ? 1 : 0.86); let drag = 0; if (slow > most) { drag = (slow - most) / slow; slow = this.raw ? most * 0.85 : most; } /* Hard on the back brake it drags a little anyway: there is hardly any weight on it. */ if (this.brake > 0.8 && this.speed > 1.5) drag = Math.max(drag, (this.brake - 0.8) * 2.2 * (0.6 + 0.5 * air.wet)); if (this.raw && slow > tip) { this.over = true; }
    this.waited = this.stopped ? this.waited + dt : 0; this.turn += (clamp(ask.turn, -1, 1) - this.turn) * (1 - Math.exp(-6.5 * dt)); if (!ask.turn && Math.abs(this.turn) < 0.002) this.turn = 0;
    const side = (air.wind.x * cos - air.wind.z * sin) * 0.55, blown = (0.5 * 1.2 * 0.75 * side * Math.abs(side)) / (m * G);
    for (let i = 0; i < n; i++) {
      let v = this.speed; const goes = Math.abs(v), wheel = v / reach * TAU;
      // Cranks: spun up to the wheel first, and only then do they push it.
      let force = 0; if (go > 0.02 && !this.stopped && !this.over) { const catching = Math.max(0.4, wheel); this.crankV += clamp(catching - this.crankV, -40 * h, 34 * h); if (this.crankV >= wheel - 0.25) { const turnForce = Math.min(twist * this.effort, (top * this.effort * ease) / Math.max(1.2, this.crankV)); /* Legs push in beats. */ const beat = 1 - 0.55 * Math.cos(2 * (this.crank - 0.25)); force = (turnForce * TAU * beat) / reach * smooth(105 - this.cadence, 0, 14); this.crankV = Math.max(this.crankV, wheel); } } else { // Let go, the pedals come level; in a corner the outer one goes down.
        const lean = this.lean, t = this.stopped ? (this.who ? -0.62 : -0.35) : Math.abs(lean) > 0.2 ? (lean > 0 ? Math.PI / 2 : -Math.PI / 2) : 0, near = this.stopped || Math.abs(lean) > 0.2 ? wrap(t - this.crank) : wrap(2 * (t - this.crank)) / 2; this.crankV += clamp(near * 26 - this.crankV * 8.5, -60, 60) * h; }
      this.crank = wrap(this.crank + this.crankV * h);
      const air_ = 0.5 * 1.2 * (ask.stand ? 0.62 : 0.55) * head * Math.abs(head); let a = (force - (goes > 0.02 ? Math.sign(v) * (rolling + 0.35) : 0) - air_ * (goes > 0.4 ? 1 : 0) - m * G * hill * (this.stopped ? 0 : 1)) / (m * 1.03); if (goes > 0.01) a -= Math.sign(v) * slow;
      if (this.stopped) { // Feet on the ground: it stays, or is paddled backward.
        const w = ask.back > 0.1 && !ask.hard && this.waited > 1 ? -0.42 * ask.back : 0; a = clamp((w - v) * 4, -0.8, 0.8); if (go > 0.02) this.stopped = false; }
      const v1 = v + a * h; if (!this.stopped && go < 0.02 && v > 0 && v1 < 0.35) { this.stopped = true; v = Math.max(0, v1); } else v = v1; if (!this.stopped && v < -0.1) { this.stopped = true; } this.speed = v;
      // Which way, and how far over that needs. Nearly stopped, the hands and hips hold it up and the bars simply turn.
      const vv = Math.max(goes, 0.25), most_ = Math.min(0.42, 0.72 * mu) * G * (1 - 0.35 * this.brake), rate = this.turn * Math.min(vv / 1.9, most_ / vv), aim = clamp(Math.atan((vv * rate) / G) + blown, -0.45, 0.45), sure = smooth(goes, 1.3, 2.7);
      const flat = Math.atan((L * rate) / vv), held = clamp((L / (vv * vv)) * (G * Math.tan(this.lean) + TALL * SPREAD * (15 * (this.lean - aim) + 6.6 * this.leanV)), -0.9, 0.9), limit = goes < 1.5 ? 0.62 : Math.min(0.62, Math.atan((L * Math.max(mu, 0.3) * G * 1.15) / (goes * goes)) + 0.012), to = clamp(sure * held + (1 - sure) * flat, -limit, limit);
      this.steerV += ((to - this.steer) * 520 - this.steerV * 38) * h; this.steerV = clamp(this.steerV, -7, 7); this.steer += this.steerV * h;
      let cross = (v * Math.abs(v) * Math.tan(this.steer)) / L; const can = Math.sqrt(Math.max(0.04, 1 - Math.min(0.95, slow / Math.max(0.1, mu * G)) ** 2)) * mu * G; let slides = 0; if (Math.abs(cross) > can) { slides = clamp((Math.abs(cross) - can) / can, 0, 1); cross = Math.sign(cross) * can; }
      const true_ = (G * Math.sin(this.lean) - cross * Math.cos(this.lean) - ((AHEAD * v) / L) * this.steerV) / (TALL * SPREAD), helped = 42 * ((this.stopped ? 0 : aim) - this.lean) - 11 * this.leanV, k = Math.max(1 - sure, slides); this.leanV += (true_ * (1 - k) + helped * k) * h; this.lean += this.leanV * h; if (Math.abs(this.lean) > 0.62) { this.lean = Math.sign(this.lean) * 0.62; this.leanV = 0; }
      const yaw = (goes > 0.05 ? cross / v : 0) * h, s0 = Math.sin(this.yaw), c0 = Math.cos(this.yaw); // The back wheel follows; everything is measured from it.
      const x = this.at.x + s0 * this.size.rear + s0 * v * h, z = this.at.z + c0 * this.size.rear + c0 * v * h; this.yaw = wrap(this.yaw + yaw); this.at.x = x - Math.sin(this.yaw) * this.size.rear; this.at.z = z - Math.cos(this.yaw) * this.size.rear;
      const locked = drag > 0.25 && this.brake > 0.3; this.roll[0] = wrap(this.roll[0] + (locked ? 0 : (v * h) / R)); this.roll[1] = wrap(this.roll[1] + (v * h) / (R * Math.max(0.6, Math.cos(this.steer)))); hardest = Math.max(hardest, drag, slides); this.felt.across += (cross - this.felt.across) * (1 - Math.exp(-10 * h));
    }
    // A dragged back wheel steps out a little, the way the bicycle already leans away from.
    this.skid += ((goes(this.speed) > 0.8 ? hardest : 0) - this.skid) * (1 - Math.exp(-18 * dt)); { const to = this.skid * clamp(this.lean * 1.4 + 0.02, -0.16, 0.16) * smooth(this.speed, 1, 4), d = (to - this.tail) * (1 - Math.exp(-6 * dt)); this.tail += d; this.yaw = wrap(this.yaw + d); }
    this.free = this.speed > 0.4 && this.crankV < (this.speed / reach) * TAU - 0.3; this.felt.along += ((this.speed - before) / dt - this.felt.along) * (1 - Math.exp(-9 * dt)); this.bump(ground); this.stand(dt, ground); if (this.stopped && Math.abs(this.speed) < 0.004) this.speed = 0;
  }
  /** Pushed along by hand this far. What it was pushed out of, if anything, so that whoever pushes goes with it. */
  walked(x: number, z: number, dt: number, g: Terrain): { x: number; z: number } | null {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), on = x * s + z * c; this.at.x += x; this.at.z += z; this.speed += (on / dt - this.speed) * (1 - Math.exp(-12 * dt)); this.stopped = true; this.free = this.speed > 0.3; for (const k of [0, 1] as const) this.roll[k] = wrap(this.roll[k] + on / this.size.wheel); this.crankV *= Math.exp(-6 * dt); this.lean *= Math.exp(-6 * dt); this.leanV = 0; this.brake = 0; this.effort = 0; this.skid = 0; this.stand(dt, g); const k = g.knock(this.at, this.yaw); if (!k || k.deep < 1e-4) return null; const l = Math.hypot(k.x, k.z) || 1, by = Math.min(k.deep, 0.05); this.at.x += (k.x / l) * by; this.at.z += (k.z / l) * by; return { x: (k.x / l) * by, z: (k.z / l) * by };
  }
  /** Walls. Along one it slides; straight on it stops, and says how hard. */
  protected bump(g: Terrain): void {
    const f = V1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); let hit = false; const strike = (nx: number, nz: number): void => { const into = -(f.x * nx + f.z * nz) * Math.sign(this.speed || 1), v = Math.abs(this.speed); if (into > 0) { this.hit = Math.max(this.hit, v * into); if (into > 0.6) { this.speed *= Math.max(0, 1 - into * 1.1); } else { this.speed *= 1 - 0.35 * into; const along = Math.atan2(nz, -nx), t = Math.cos(along - this.yaw) > 0 ? along : along + Math.PI, d = wrap(t - this.yaw); this.yaw = wrap(this.yaw + clamp(d, -0.06, 0.06)); } } hit = true; };
    for (const y of [0.30, 0.95]) { const long = y < 0.5 ? this.size.front + this.size.wheel : 0.42, o = V2.copy(this.at); o.y += y; const h = g.ahead(o, f, long + 0.02); if (h && Math.abs(h.normal.y) < 0.5) { const l = Math.hypot(h.normal.x, h.normal.z) || 1, nx = h.normal.x / l, nz = h.normal.z / l, deep = (long + 0.02 - h.distance) * -(f.x * nx + f.z * nz); if (deep > 0) { this.at.x += nx * deep; this.at.z += nz * deep; strike(nx, nz); } } }
    for (let i = 0; i < 3; i++) { const k = g.knock(this.at, this.yaw); if (!k || k.deep < 1e-4) break; const l = Math.hypot(k.x, k.z) || 1; this.at.x += (k.x / l) * (k.deep + 0.001); this.at.z += (k.z / l) * (k.deep + 0.001); strike(k.x / l, k.z / l); } if (hit && Math.abs(this.speed) < 0.3) this.speed = 0;
  }
  /** Wheels on the ground: up as the tyre is pushed, down no faster than things fall. A step too high for a wheel is a wall. */
  protected stand(dt: number, g: Terrain): void {
    const f = V1.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); for (const [k, z] of [[0, this.size.rear], [1, this.size.front]] as const) {
      const lead = Math.sign(this.speed || 1), edge = z + lead * (k === (lead > 0 ? 1 : 0) ? this.size.wheel * 0.985 : 0), [x, w] = this.point(edge), top = g.floor(x, w, this.rise[k] + 0.75, 1.6); if (top && top.y - this.rise[k] > KERB && top.y - this.rise[k] < 0.74 && k === (lead > 0 ? 1 : 0)) { this.hit = Math.max(this.hit, Math.abs(this.speed) * 0.8); const by = Math.abs(this.speed) * dt + 0.004; this.at.x -= f.x * lead * by; this.at.z -= f.z * lead * by; this.speed *= -0.05; }
      const to = this.feel(z, g), y = this.rise[k]; if (to >= y) { const up = to - y; if (up > 0.012) this.speed *= 1 - Math.min(0.10, up * 1.1); this.rise[k] = to; this.fall[k] = Math.min(0, this.fall[k]); } else { this.fall[k] -= G * dt; const next = y + this.fall[k] * dt; if (next <= to) { this.rise[k] = to; this.fall[k] = 0; } else this.rise[k] = next; } }
    this.settle();
  }
}
const goes = Math.abs, V1 = new THREE.Vector3(), V2 = new THREE.Vector3();
