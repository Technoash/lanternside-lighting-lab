import * as THREE from "three";
import type { Town } from "../town/town.js";
/**
 * A film crew for whoever is being played. It picks a shot that suits what they are doing, holds it a few seconds, and
 * cuts to another; the player goes on steering all the while, and gets the ordinary camera back the moment they look about.
 *
 * Its rules: never a shot with something in the way, or that will have something in the way a second from now; never the
 * same shot twice running; and stay on one side of somebody on the move, or they seem to turn round at every cut.
 */
export type Doing = "stand" | "walk" | "run" | "drive";
export interface Subject { at: THREE.Vector3; vel: THREE.Vector3; /** Which way they face: forward is (sin, cos). */ yaw: number; /** Eye height. */ tall: number; doing: Doing; /** What they are sitting in, which is never in its own way. */ own?: THREE.Object3D }
type Pair = readonly [number, number];
/** From the first of each pair to the second over the shot. */
export interface Shot {
  n: string; for: readonly Doing[]; s: number; /** Round from straight in front of them, in degrees. */ turn: Pair; /** Metres off, and above their feet. */ far: Pair; high: Pair; /** What it looks at, as a share of their eye height. */ look: Pair;
  /** The lens: how tall a view it takes in, in degrees, and its f-number. */ fov: Pair; stop: number; /** Stays where it is put, and turns to watch them go by. */ still?: true; /** How far off the middle they stand, toward where they came from, as a share of the picture. */ off?: number; /** Joined to the last one slowly. */ slow?: true;
}
export const SHOTS: readonly Shot[] = [
  { n: "face", for: ["stand"], s: 6, turn: [38, 30], far: [1.75, 1.6], high: [1.55, 1.55], look: [0.97, 0.97], fov: [24, 23], stop: 2, off: 0.10 },
  { n: "push in", for: ["stand"], s: 7, turn: [14, 20], far: [4.2, 2.7], high: [1.25, 1.45], look: [0.72, 0.9], fov: [32, 30], stop: 2.8, off: 0.12, slow: true },
  { n: "round", for: ["stand"], s: 8, turn: [150, 75], far: [2.7, 2.5], high: [1.65, 1.5], look: [0.85, 0.88], fov: [36, 36], stop: 2.8, slow: true },
  { n: "wide", for: ["stand", "walk"], s: 5.5, turn: [128, 118], far: [6.6, 6.2], high: [2.0, 1.8], look: [0.8, 0.8], fov: [38, 38], stop: 8, off: 0.14 },
  { n: "over the shoulder", for: ["stand", "walk"], s: 5, turn: [160, 163], far: [1.35, 1.3], high: [1.66, 1.64], look: [1.02, 1.02], fov: [40, 40], stop: 4, off: 0.2 },
  { n: "beside", for: ["walk", "run"], s: 5, turn: [82, 74], far: [3.4, 3.1], high: [1.3, 1.35], look: [0.72, 0.75], fov: [34, 34], stop: 2.8, off: 0.12 },
  { n: "leading", for: ["walk", "run"], s: 5, turn: [16, 26], far: [3.1, 2.8], high: [1.4, 1.45], look: [0.82, 0.85], fov: [32, 32], stop: 2.8, off: 0.06 },
  { n: "low behind", for: ["walk", "run"], s: 4.5, turn: [163, 158], far: [2.6, 2.9], high: [0.42, 0.5], look: [0.7, 0.75], fov: [48, 48], stop: 5.6 },
  { n: "feet", for: ["walk", "run"], s: 2.6, turn: [112, 104], far: [1.7, 1.6], high: [0.28, 0.28], look: [0.16, 0.16], fov: [30, 30], stop: 2 },
  { n: "going by", for: ["walk", "run"], s: 5, turn: [70, 70], far: [3.2, 3.2], high: [1.35, 1.35], look: [0.78, 0.78], fov: [30, 30], stop: 2.8, still: true },
  { n: "from above", for: ["walk", "run", "drive"], s: 5.5, turn: [150, 140], far: [5.2, 6], high: [3.6, 4.3], look: [0.7, 0.7], fov: [40, 40], stop: 8, slow: true },
  { n: "chase", for: ["drive"], s: 5, turn: [172, 166], far: [6.2, 6.8], high: [0.95, 1.1], look: [0.75, 0.75], fov: [46, 48], stop: 8 },
  { n: "front wheel", for: ["drive"], s: 3.6, turn: [48, 44], far: [4.2, 4.0], high: [0.5, 0.5], look: [0.5, 0.5], fov: [38, 38], stop: 4 },
  { n: "alongside", for: ["drive"], s: 4.5, turn: [94, 80], far: [6.4, 6], high: [1.1, 1.1], look: [0.6, 0.6], fov: [38, 38], stop: 5.6 },
  { n: "roadside", for: ["drive"], s: 4.5, turn: [66, 66], far: [6.5, 6.5], high: [0.7, 0.7], look: [0.7, 0.7], fov: [36, 36], stop: 5.6, still: true },
];
const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), at2 = (p: Pair, u: number): number => p[0] + (p[1] - p[0]) * u;
/** What the picture is told of the lens and the join: one over the distance in focus, how wide it is open, how much of the held picture still shows, how dark. */
export type Lens = [number, number, number, number];
export class Director {
  on = false; /** Only this shot, by name: for tests and pictures. */ only: string | null = null; readonly lens: Lens = [0, 0, 0, 0]; now: Shot | null = null; /** Asked when the picture is about to change, to keep the last one. */ onCut: () => void = () => {};
  private t = 0; private side = 1; private last = ""; private shut = 0; private rest = 0; private join = 9; private slow = false; private roll = 1; private clock = 0; private readonly spot = new THREE.Vector3(); private readonly path = new THREE.Vector3(); private yaw = 0; private pull = 1; private away = 0; private own: THREE.Object3D | undefined;
  constructor(private readonly town: Town) {}
  /** The next number between 0 and 1: the same run each time, so films can be compared. */
  private chance(): number { this.roll = (this.roll * 16807) % 2147483647; return this.roll / 2147483647; }
  private cut(slow: boolean): void { this.onCut(); this.join = 0; this.slow = slow; }
  stop(): void { if (this.now) { this.now = null; this.cut(false); } this.last = ""; }
  /** Where the camera of a shot is, `u` of the way through it, with them at `p`. */
  private stand(s: Shot, u: number, p: THREE.Vector3, yaw: number, side: number, out: THREE.Vector3): THREE.Vector3 { const a = yaw + at2(s.turn, u) * RAD * side, r = at2(s.far, u); return out.set(p.x + Math.sin(a) * r, p.y + at2(s.high, u), p.z + Math.cos(a) * r); }
  /** How much of the way from them to the camera is clear, 0 to 1. */
  private clear(from: THREE.Vector3, to: THREE.Vector3): number { const d = to.clone().sub(from), l = d.length(), all = this.town.blocks; if (this.own) this.town.blocks = all.filter((b) => b.root !== this.own); const h = this.town.block(from, d.divideScalar(l), l + 0.3, true); this.town.blocks = all; return h ? Math.max(0, (h.distance - 0.3) / l) : 1; }
  private pick(q: Subject): Shot | null {
    const list = SHOTS.filter((s) => (this.only ? s.n === this.only : s.for.includes(q.doing) && s.n !== this.last)).map((s) => ({ s, k: this.chance() })).sort((a, b) => a.k - b.k), moving = q.doing !== "stand", a = new THREE.Vector3(), eye = new THREE.Vector3(), ahead = q.vel.clone().setY(0);
    for (const side of [this.side, -this.side]) for (const { s } of list) {
      const p = s.still ? q.at.clone().addScaledVector(ahead, s.s * 0.5) : q.at; let ok = true;
      for (const t of moving ? [0, 0.6, 1.5] : [0]) for (const u of moving ? [t / s.s] : [0, 0.5, 1]) { const them = q.at.clone().addScaledVector(ahead, t); this.stand(s, u, s.still ? p : them, q.yaw, side, a); /* Their head, and their middle unless the shot is of less: a head over a car roof is no picture of anybody. */ for (const part of s.look[1] > 0.95 || q.doing === "drive" ? [0.9] : s.look[1] < 0.3 ? [0.15, 0.5] : [0.9, 0.5]) { eye.set(them.x, them.y + q.tall * part, them.z); if (this.clear(eye, a) < 1) ok = false; } if (!ok) break; }
      if (!ok) continue; if (s.still) { this.stand(s, 0, p, q.yaw, side, this.spot); const g = this.town.block(this.spot.clone().setY(this.spot.y + 1.2), new THREE.Vector3(0, -1, 0), 4, true); if (g) this.spot.y = Math.max(this.spot.y, this.spot.y + 1.2 - g.distance + 0.3); }
      if (!moving || side !== this.side) this.side = side; return s;
    }
    return null;
  }
  /** Puts the camera where the shot wants it. `looked` is how long since the player turned the view themselves. False when the ordinary camera should stand. */
  step(dt: number, cam: THREE.PerspectiveCamera, q: Subject, looked: number): boolean {
    this.own = q.own; this.join += dt; const L = this.lens; L[0] = L[1] = 0; const own = this.shoot(dt, cam, q, looked, L);
    // After the shot is chosen, not before, or the first raw frame of a new one shows. A cut keeps the last picture a tenth of a second, while the new one's light settles.
    L[2] = this.slow ? 1 - THREE.MathUtils.smoothstep(this.join, 0.02, 0.75) : this.join < 0.095 ? 1 : 0; return own;
  }
  private shoot(dt: number, cam: THREE.PerspectiveCamera, q: Subject, looked: number, L: Lens): boolean {
    if (!this.on) { if (this.now) this.stop(); return false; } if (looked < 3) { if (this.now) this.stop(); return false; }
    this.clock += dt; this.t += dt; this.rest -= dt; const far = this.path.distanceTo(q.at) > 4, k = (rate: number): number => 1 - Math.exp(-dt * rate); let fresh = false;
    if (far) this.now = null; const s0 = this.now;
    if (s0 && ((this.t > s0.s && !this.only) || this.shut > 0.3 || (s0.still && this.t > 1 && this.spot.distanceTo(q.at) > 16) || (!s0.for.includes(q.doing) && this.t > 1.2 && !this.only))) { this.last = s0.n; this.now = null; }
    if (!this.now) { if (this.rest > 0) return false; const s = this.pick(q); if (!s) { this.rest = 0.5; if (s0) this.cut(false); return false; } this.cut(Boolean(s.slow) && !far && Boolean(s0)); this.now = s; this.t = 0; this.shut = 0; fresh = true; }
    const s = this.now, u = Math.min(1, this.t / s.s), e = u * u * (3 - 2 * u) * 0.5 + u * 0.5;
    if (fresh) { this.path.copy(q.at); this.yaw = q.yaw; this.pull = 1; } else { const p = this.path, r = k(q.doing === "drive" ? 30 : 10); /* Aimed ahead by just what following costs, so at a steady speed they stay where the shot put them. */ const lead = dt / r; p.x += (q.at.x + q.vel.x * (lead - dt) - p.x) * r; p.z += (q.at.z + q.vel.z * (lead - dt) - p.z) * r; p.y += (q.at.y - p.y) * k(5); this.yaw = wrap(this.yaw + wrap(q.yaw - this.yaw) * k(q.doing === "drive" ? 3 : 1.6)); }
    const p = this.path, look = new THREE.Vector3(p.x, p.y + q.tall * at2(s.look, e), p.z), pos = s.still ? cam.position.copy(this.spot) : this.stand(s, e, p, this.yaw, this.side, cam.position);
    // Something comes between: draw in past it if that is little enough, and cut away if it is not.
    const head = new THREE.Vector3(q.at.x, q.at.y + q.tall * 0.9, q.at.z), c = this.clear(head, pos); this.shut = c < 0.72 ? this.shut + dt : 0; if (!s.still) { const to = Math.max(0.35, c); this.pull += (to - this.pull) * (to < this.pull ? k(25) : k(3)); if (this.pull < 0.999) pos.lerpVectors(look, pos, this.pull); }
    // Held in the hand, by somebody practised: slow, and less the longer the lens.
    const f = at2(s.fov, e), w = 0.0045 * (f / 40), n = this.clock, dy = w * (Math.sin(n * 0.71) + 0.5 * Math.sin(n * 1.27 + 1.1)), dp = w * 0.7 * (Math.sin(n * 0.83 + 0.4) + 0.5 * Math.sin(n * 1.51 + 2.2));
    cam.fov = f; const d = look.clone().sub(pos), l = d.length(), wide = Math.atan(Math.tan((f * RAD) / 2) * cam.aspect) * 2 * (s.off ?? 0), yaw = Math.atan2(-d.x, -d.z), pitch = Math.asin(THREE.MathUtils.clamp(d.y / l, -1, 1));
    // Room in front of them, whichever way they face across the picture.
    const across = Math.sign(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).dot(new THREE.Vector3(-d.z, 0, d.x))) || 1; cam.rotation.set(pitch + dp, yaw + dy - wide * across, 0, "YXZ"); cam.up.copy(UP);
    const focal = 0.012 / Math.tan((f * RAD) / 2), focus = Math.max(0.3, Math.abs(this.away = head.sub(pos).dot(new THREE.Vector3(0, 0, -1).applyEuler(cam.rotation)))); L[0] = 1 / (q.doing === "drive" ? Math.max(1, focus - 0.8) : focus); L[1] = (focal * focal) / (2 * s.stop * 0.024); return true;
  }
}
