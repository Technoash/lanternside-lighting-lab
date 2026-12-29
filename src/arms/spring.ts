// Everything of a weapon that moves by itself hangs on these. Solved exactly, not stepped, so a slow frame lands where three quick ones would.
import * as THREE from "three";
/** One number on a spring: `hz` how quick, `damp` 1 for no overshoot, less for some. */
export class Spring {
  v = 0; to = 0; constructor(public hz: number, public damp = 1, public x = 0) { this.to = x; }
  step(dt: number): number {
    const w = this.hz * Math.PI * 2, z = this.damp, a = this.x - this.to, b = this.v; if (dt <= 0) return this.x;
    if (z >= 0.999) { const e = Math.exp(-w * dt), c = b + w * a; this.x = this.to + (a + c * dt) * e; this.v = (b - w * c * dt) * e; }
    else { const q = w * Math.sqrt(1 - z * z), e = Math.exp(-z * w * dt), s = Math.sin(q * dt), c = Math.cos(q * dt), k = (b + z * w * a) / q; this.x = this.to + e * (a * c + k * s); this.v = e * (b * c - (z * w * k + q * a) * s); }
    return this.x;
  }
  /** A knock: speed added at once. */ kick(v: number): void { this.v += v; }
  set(x: number): void { this.x = this.to = x; this.v = 0; }
}
/** Three of them, for a place or for turns. */
export class Spring3 {
  readonly x: Spring; readonly y: Spring; readonly z: Spring; constructor(hz: number, damp = 1) { this.x = new Spring(hz, damp); this.y = new Spring(hz, damp); this.z = new Spring(hz, damp); }
  aim(x: number, y: number, z: number): this { this.x.to = x; this.y.to = y; this.z.to = z; return this; }
  kick(x: number, y: number, z: number): void { this.x.kick(x); this.y.kick(y); this.z.kick(z); }
  step(dt: number, out: THREE.Vector3): THREE.Vector3 { return out.set(this.x.step(dt), this.y.step(dt), this.z.step(dt)); }
  tune(hz: number, damp: number): void { for (const s of [this.x, this.y, this.z]) { s.hz = hz; s.damp = damp; } }
  set(x: number, y: number, z: number): void { this.x.set(x); this.y.set(y); this.z.set(z); }
}
/** Numbers from a seed, the same each time: a pattern can be tested, and two shots in one frame differ. */
export class Dice { constructor(private s = 20417) {} next(): number { this.s = (this.s * 48271) % 2147483647; return this.s / 2147483647; } /** About nought, -1 to 1, mostly small. */ soft(): number { return (this.next() + this.next() + this.next()) * (2 / 3) - 1; } between(a: number, b: number): number { return a + (b - a) * this.next(); } }
