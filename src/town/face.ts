// A face with something going on behind it: it blinks, looks about and at whoever is near,
// and now and then smiles or lifts its brows.
import * as THREE from "three";
import type { Person } from "./person.js";
const clamp = THREE.MathUtils.clamp;
export class Face {
  private t = 0; private blinkAt = 1.4; private lookAt = 0; private readonly look = new THREE.Vector2(); readonly gaze = new THREE.Vector2(); private readonly mood = [0, 0, 0]; private readonly wish = [0.15, 0, 0]; private moodAt = 0; private seed: number; private readonly near = new THREE.Vector3();
  constructor(private readonly me: Person) { this.seed = 11 + me.who * 97; }
  private rnd(): number { this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647; return this.seed / 2147483647; }
  /** One frame on: written into the frame's faces, last frame's beside it. */
  step(dt: number, camera: THREE.Vector3, out: Float32Array): void {
    const o = this.me.who * 16, d = Math.min(dt, 0.1), moving = this.me.speed.lengthSq() > 0.1; this.t += d;
    // Eyes jump, then hold. Mostly at you if you are close enough to talk to.
    const n = this.near.copy(camera).sub(this.me.eyes), far = n.length(), side = Math.atan2(n.x, n.z) - this.me.yaw, turn = Math.atan2(Math.sin(side), Math.cos(side)), up = Math.asin(clamp(n.y / Math.max(far, 0.01), -1, 1)), sees = far < 5 && Math.abs(turn) < 0.95 && !moving;
    if (this.t > this.lookAt) { const you = sees && this.rnd() < 0.72; this.lookAt = this.t + (you ? 1.2 + 2.6 * this.rnd() : 0.5 + 1.4 * this.rnd()); const w = (this.rnd() - 0.5) * (you ? 0.05 : 0.7), h = (this.rnd() - 0.5) * (you ? 0.04 : 0.24); this.look.set(you ? turn + w : w, you ? up + h : h - 0.03); if (Math.abs(this.look.x - this.gaze.x) > 0.3 && this.rnd() < 0.6) this.blinkAt = Math.min(this.blinkAt, this.t); }
    this.gaze.lerp(this.look, 1 - Math.exp(-38 * d));
    if (this.t > this.moodAt) { this.moodAt = this.t + 2 + 4 * this.rnd(); const r = this.rnd(); this.wish[0] = r < 0.45 ? 0.35 + 0.5 * this.rnd() : 0.08 * this.rnd(); this.wish[1] = this.rnd() < 0.25 ? 0.3 + 0.5 * this.rnd() : 0; this.wish[2] = this.rnd() < 0.3 ? 0.3 * this.rnd() : 0; }
    const ease = 1 - Math.exp(-3.2 * d); for (let i = 0; i < 3; i++) this.mood[i]! += (this.wish[i]! - this.mood[i]!) * ease;
    // A lid shuts in under a tenth of a second and opens in twice that; it also follows the eye down.
    const b = this.t - this.blinkAt; let shut = 0; if (b >= 0) { shut = b < 0.08 ? b / 0.08 : b < 0.11 ? 1 : Math.max(0, 1 - (b - 0.11) / 0.17); if (b > 0.3) this.blinkAt = this.t + (this.rnd() < 0.14 ? 0.12 : 1.8 + 3.8 * this.rnd()); } shut = shut * shut * (3 - 2 * shut);
    // The head has gone part of the way (person.ts), so the eyes need only do the rest.
    const x = clamp(this.gaze.x - this.me.turned.x, -0.55, 0.55), y = clamp(this.gaze.y + this.me.turned.y, -0.3, 0.26), down = clamp(-y * 0.9 + 0.04, 0, 0.35), lid = Math.max(shut, down); out[o] = lid; out[o + 1] = this.mood[0]!; out[o + 2] = this.mood[1]! + Math.max(0, y) * 0.6; out[o + 3] = Math.max(0, this.mood[2]! - lid); out[o + 8] = x; out[o + 9] = y;
  }
}
