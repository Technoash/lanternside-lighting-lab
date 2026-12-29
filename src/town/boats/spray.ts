// The water a craft throws about: sheets off its bow, a burst when it comes down hard, a jet's plume, a propeller's wash, drips
// off a paddle; and the white water it leaves behind. Only thought about here: the card draws it (engine/gpu/spray.ts, wake.ts).
import * as THREE from "three";
import type { Afloat } from "./float.js";
import type { Craft, Kind } from "./craft.js";
/** Where white water goes: engine/gpu/seaPass.ts. */ export interface Whitens { trail(x: number, z: number, X: number, Z: number, wide: number, Wide: number, foam: number, Foam: number): void; stir(x: number, z: number, wide: number, foam: number): void }
/** Metres its waves stand at most, and the speed at which they do. */ export const WAVES: Partial<Record<Kind, [number, number]>> = { launch: [0.34, 4.6], ski: [0.32, 5], canoe: [0.07, 1.3] };
const smooth = (x: number, a: number, b: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, N = 12, V = (): THREE.Vector3 => new THREE.Vector3(), [P, F, S, W, B] = [V(), V(), V(), V(), V()] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], r = Math.random, about = (x: number): number => (r() - 0.5) * 2 * x;
/** What each craft remembers from the last frame. */ interface Was { aft: THREE.Vector3; owed: number[]; hit: number; new: boolean }
export class Spray {
  /** Place, speed, size, growth, age, life, thickness, kind, the height of the sea under it. */ private readonly at: Float32Array; private next = 0; private alive = 0; private readonly was = new WeakMap<Afloat, Was>();
  constructor(private readonly most: number) { this.at = new Float32Array(most * 16); }
  add(p: THREE.Vector3, v: THREE.Vector3, size: number, grow: number, life: number, thick: number, mist: number, sea: number): void { this.at.set([p.x, p.y, p.z, v.x, v.y, v.z, size, grow, 0, life, thick, mist, sea, r() * 50, 0, 0], this.next * 16); this.next = (this.next + 1) % this.most; this.alive = 2; }
  /** Born at some moment within this frame, where the craft then was: else a fast one leaves a ball for each frame. */
  private born(b: Afloat, dt: number, p: THREE.Vector3, v: THREE.Vector3, size: number, grow: number, life: number, thick: number, mist: number, sea: number): void { const ago = r() * dt, i = this.next * 16, a = this.at; this.add(p, v, size, grow, life, thick, mist, sea); a[i]! += (v.x - b.vel.x) * ago; a[i + 1]! += v.y * ago; a[i + 2]! += (v.z - b.vel.z) * ago; a[i + 8] = Math.min(ago, life * 0.5); }
  /** What one craft throws up in this frame, and the foam it leaves. `on` is how hard its engine works. */
  from(dt: number, b: Afloat, craft: Craft, white: Whitens | null, eye: THREE.Vector3, level: (x: number, z: number) => number): void {
    let w = this.was.get(b); if (!w) this.was.set(b, (w = { aft: V(), owed: [0, 0, 0, 0], hit: 0, new: true })); if (dt <= 0) return; const l = craft.hull.lines, half = b.shape.wide, v = Math.abs(b.speed), astern = b.speed < 0, jet = craft.ride.thrust.kind === "jet", paddled = craft.ride.thrust.kind === "paddle", far = eye.distanceTo(b.at);
    F.set(0, 0, 1).applyQuaternion(b.q); S.set(1, 0, 0).applyQuaternion(b.q); b.point([0, 0, l.z0 + 0.15], P); const X = P.x, Z = P.z, jump = w.new || Math.hypot(X - w.aft.x, Z - w.aft.z) > 3; const x0 = w.aft.x, z0 = w.aft.z; w.aft.copy(P); w.new = false; if (jump || far > 220) return;
    // White water: churned astern by what drives it, and laid down on both sides by the bow wave.
    const front = Math.max(l.z0 + 0.6, Math.min(l.z1 - 0.3, b.front > -5 ? b.front + 0.25 : l.z1 - 0.3)), work = b.rev * b.bite, wash = paddled ? 0 : Math.min(1, 0.95 * smooth(v, 2, 7) * (0.35 + 0.65 * work) + 0.75 * work * smooth(b.rev, 0.1, 0.7)), breath = 0.82 + 0.18 * Math.sin(b.at.x * 1.7 + b.at.z * 2.3);
    if (white && far < 200) {
      if (wash > 0.04) white.trail(x0, z0, X, Z, half * 0.62, half * 0.62, wash * breath, wash * breath); const arm = paddled ? 0.10 * smooth(v, 0.9, 2) : 0.72 * smooth(v, 2.5, 8);
      if (arm > 0.02 && !astern && b.at.y - b.water.height < 0.6) for (const s of [1, -1]) { const h0 = craft.hull.sheer(front) * 0.92, long = front - l.z0 + 0.3, out = half + long * 0.17; b.point([s * h0, 0, front], P); const ax = P.x, az = P.z; b.point([s * out, 0, l.z0 - 0.3], P); white.trail(ax, az, P.x, P.z, 0.10 + 0.05 * half, 0.16 + 0.14 * half, arm * breath, arm * 0.7 * breath); }
    }
    if (far > 110 || (b.over && !b.righting)) return; const few = far > 45 ? 0.5 : 1, many = (i: number, rate: number): number => { w!.owed[i]! += rate * few * dt; const n = Math.floor(w!.owed[i]!); w!.owed[i]! -= n; return Math.min(n, 14); }, big = few < 1 ? 1.35 : 1;
    // Off the bow: thrown out and a little forward, higher where a wave is met.
    const throws = paddled ? 0 : smooth(v, 3.2, 9) * (b.at.y - b.water.height < 0.5 ? 1 : 0), hard = Math.min(1, b.slam / 3.2), burst = b.slam > w.hit + 0.5 ? Math.round(16 * hard * few) : 0; w.hit = b.slam;
    if (!paddled) for (const s of [1, -1]) for (let n = many(s > 0 ? 0 : 1, 105 * throws) + burst; n > 0; n--) {
      const z = front - r() * (burst ? 1.8 : 1.3), x = s * (craft.hull.sheer(z) * 0.93 + 0.05); b.point([x, 0, z], P); P.y = level(P.x, P.z) + 0.04 + r() * 0.05; const k = 0.7 + r() * 0.6, lift = (0.10 * v + 1.5 * hard + 0.35) * k, out = (0.17 * v + 1.7 * hard + 0.3) * k;
      W.copy(b.vel).multiplyScalar(0.62 + r() * 0.2).addScaledVector(S, s * out); W.y = lift + Math.max(0, b.vel.y * 0.3); this.born(b, dt, P, W, (0.07 + 0.06 * r()) * big, 0.60 + 0.5 * hard, 0.42 + r() * 0.40, 0.72, 0, P.y - 0.05); if (r() < 0.22) this.born(b, dt, P, W.multiplyScalar(0.8), 0.22 * big, 0.95, 0.8 + r() * 0.5, 0.10 + 0.08 * hard, 1, P.y - 0.1);
    }
    // Behind it: a jet stands up out of the water, a propeller only makes it boil.
    if (!paddled && b.bite > 0.05) for (let n = many(2, jet ? 130 * smooth(b.rev, 0.1, 0.8) : 60 * smooth(b.rev * v, 1.5, 7)); n > 0; n--) {
      b.point([about(jet ? 0.05 : half * 0.35), 0, l.z0 - 0.05], P); P.y = level(P.x, P.z) + 0.03; const st = b.steer; B.copy(F).multiplyScalar(Math.cos(st)).addScaledVector(S, Math.sin(st)); W.copy(b.vel).multiplyScalar(jet ? 0.55 : 0.5).addScaledVector(B, jet ? -3.4 * b.rev : -1.2 * b.rev).addScaledVector(S, about(jet ? 0.35 : 0.8)); W.y = jet ? (2.0 + 2.3 * b.rev) * (0.6 + 0.5 * r()) : 0.7 + r() * (0.5 + v * 0.06);
      this.born(b, dt, P, W, (jet ? 0.08 : 0.13) * big, jet ? 0.55 : 0.5, jet ? 0.7 + r() * 0.35 : 0.35 + r() * 0.3, 0.75, 0, P.y - 0.05); if (r() < (jet ? 0.25 : 0.12)) this.born(b, dt, P, W, 0.2 * big, 0.8, 0.9 + r() * 0.5, 0.11, 1, P.y - 0.1);
    }
  }
  /** A blade goes in or comes out. */
  dip(at: THREE.Vector3, into: boolean, hard: number, white: Whitens | null): void { white?.stir(at.x, at.z, into ? 0.5 : 0.36, 0.30 + 0.35 * hard); for (let i = into ? 4 : 5; i > 0; i--) { W.set(about(0.7), 0.5 + r() * (into ? 1.5 * hard + 0.3 : 0.4), about(0.7)); this.add(P.set(at.x + about(0.08), at.y + 0.03, at.z + about(0.08)), W, 0.035 + r() * 0.03, 0.22, 0.3 + r() * 0.2, 0.55, 0, at.y - 0.03); } }
  /** Everything in the air goes on its way; then it is written out for the card, and how many there are is given back. */
  step(dt: number, wind: THREE.Vector3, out: Float32Array): number {
    if (this.alive <= 0) return 0; this.alive -= dt; const a = this.at; let n = 0; for (let i = 0; i < a.length; i += 16) {
      const life = a[i + 9]!; if (!(life > 0)) continue; const age = (a[i + 8]! += dt); if (age >= life) { a[i + 9] = 0; continue; } if (a[i + 11]! > 1.5) { /* Air under water: up at its own pace, never straight, and gone at the top (kept where a drop has what it falls back to). */ if (a[i + 1]! > a[i + 12]! - 0.015) { a[i + 9] = 0; continue; } const k = 1 - Math.exp(-dt * 5), w = a[i + 13]! + age * 9; a[i + 3]! += (0.10 * Math.sin(w) - a[i + 3]!) * k; a[i + 5]! += (0.10 * Math.cos(w * 0.83) - a[i + 5]!) * k; a[i + 4]! += (0.26 + 9 * a[i + 6]! - a[i + 4]!) * k; for (let c = 0; c < 3; c++) a[i + c]! += a[i + 3 + c]! * dt; out.set([a[i]!, a[i + 1]!, a[i + 2]!, a[i + 6]!, 0, 0, 0, a[i + 13]!, a[i + 10]! * Math.min(1, (life - age) * 4), age / life, 2, 0], n++ * N); continue; }
      const mist = a[i + 11]! > 0.5, drag = Math.exp(-dt * (mist ? 3.2 : 1.1)); for (const [k, w] of [[0, wind.x], [2, wind.z]] as const) a[i + 3 + k] = w + (a[i + 3 + k]! - w) * drag; a[i + 4] = a[i + 4]! * drag - (mist ? 0.7 : 9.81) * dt; for (let k = 0; k < 3; k++) a[i + k]! += a[i + 3 + k]! * dt; if (a[i + 1]! < a[i + 12]! && a[i + 4]! < 0) { a[i + 9] = 0; continue; }
      const u = age / life, size = a[i + 6]! + a[i + 7]! * (1 - (1 - u) * (1 - u)) * 0.6, thick = a[i + 10]! * Math.min(1, u * 9 + 0.35) * (1 - u * u); out.set([a[i]!, a[i + 1]!, a[i + 2]!, size, a[i + 3]! * 0.012, a[i + 4]! * 0.012, a[i + 5]! * 0.012, a[i + 13]!, thick, u, a[i + 11]!, 0], n++ * N);
    } return n;
  }
}
