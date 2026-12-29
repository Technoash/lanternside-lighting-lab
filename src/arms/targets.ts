// Things put up to be shot at: how each takes a hit and what it does after. Where they stand and how they look is somebody else's business.
import * as THREE from "three";
import type { Thing } from "./field.js";
import type { Met, Struck } from "./shot.js";
const O = new THREE.Vector3(), D = new THREE.Vector3(), ACROSS = new THREE.Vector3();
/** A steel plate hung from a bar on two chains: it rings, and swings by what the round gave it. */
export class Plate implements Thing {
  /** Radians from hanging straight, and how fast. */ a = 0; w = 0; readonly turn: number; onHit: (at: THREE.Vector3, big: number, hard: number) => void = () => {}; private readonly mass: number;
  /** `bar` is the middle of the bar it hangs from, `yaw` the way it faces, `drop` from bar to its middle, `half` its half width. A round plate unless `square`. */
  constructor(readonly bar: THREE.Vector3, readonly yaw: number, readonly drop: number, readonly half: number, readonly square = false, readonly thick = 0.012) { this.turn = yaw; this.mass = 7850 * thick * half * half * (square ? 4 : Math.PI); }
  /** Its middle, and the way its face looks. */ middle(out: THREE.Vector3): THREE.Vector3 { return out.set(Math.sin(this.yaw) * Math.sin(this.a) * this.drop, -Math.cos(this.a) * this.drop, Math.cos(this.yaw) * Math.sin(this.a) * this.drop).add(this.bar); }
  face(out: THREE.Vector3): THREE.Vector3 { return out.set(Math.sin(this.yaw) * Math.cos(this.a), Math.sin(this.a), Math.cos(this.yaw) * Math.cos(this.a)); }
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null {
    const n = this.face(new THREE.Vector3()), c = this.middle(O), down = n.dot(d); if (Math.abs(down) < 1e-5) return null; const side = o.x * n.x + o.y * n.y + o.z * n.z - c.dot(n) > 0 ? 1 : -1, t = (c.dot(n) + (side * this.thick) / 2 - o.dot(n)) / down; if (t <= 1e-6 || t > far) return null;
    D.copy(o).addScaledVector(d, t).sub(c); ACROSS.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); const x = D.dot(ACROSS), y = Math.sqrt(Math.max(0, D.lengthSq() - x * x - D.dot(n) ** 2)); if (this.square ? Math.max(Math.abs(x), y) > this.half : Math.hypot(x, y) > this.half) return null; return { distance: t, normal: n.multiplyScalar(side), mat: "steel", what: this };
  }
  /** A lump of lead stops dead on it: all of its push goes in, at the height it struck. Pushes add up. */
  struck(m: Met): "hit" { const push = m.speed > 0 ? (2 * m.gave) / m.speed : 0, arm = Math.max(0.05, this.bar.y - m.at.y), I = this.mass * this.drop * this.drop + (this.mass * this.half * this.half) / 4; this.w += (push * arm * m.way.dot(this.face(D))) / I; this.onHit(m.at, this.half, m.gave); return "hit"; }
  step(dt: number): void { let left = Math.min(dt, 0.1); while (left > 1e-6) { const h = Math.min(left, 1 / 240); left -= h; this.w += (-(9.81 / this.drop) * Math.sin(this.a) - 0.35 * this.w) * h; this.a += this.w * h; if (Math.abs(this.a) > 1.45) { this.a = 1.45 * Math.sign(this.a); this.w *= -0.3; } } }
}
/** Paper on a frame, which may run to and fro on a rail. A round goes through it and hardly knows. Holes are kept in its own place, so that they go with it. */
export class Sheet implements Thing {
  readonly at = new THREE.Vector3(); readonly holes: { x: number; y: number; ring: number }[] = []; private s = 0; private way = 1; private v = 0;
  /** `wide` and `high` half sizes; `rail` how far to the side it goes, at `pace` metres a second. */
  constructor(readonly home: THREE.Vector3, readonly yaw: number, readonly wide = 0.26, readonly high = 0.37, readonly rail = 0, readonly pace = 1.6) { this.at.copy(home); }
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null { const n = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), down = n.dot(d); if (Math.abs(down) < 1e-5) return null; const t = (this.at.dot(n) - o.dot(n)) / down; if (t <= 1e-6 || t > far) return null; D.copy(o).addScaledVector(d, t).sub(this.at); if (Math.abs(this.across(D)) > this.wide || Math.abs(D.y) > this.high) return null; return { distance: t, normal: n.multiplyScalar(down > 0 ? -1 : 1), mat: "paper", what: this }; }
  private across(p: THREE.Vector3): number { return p.x * Math.cos(this.yaw) - p.z * Math.sin(this.yaw); }
  /** Ten in the middle, down to nothing off the last ring. */ struck(m: Met): "hit" { D.copy(m.at).sub(this.at); const x = this.across(D), y = D.y, ring = Math.max(0, 10 - Math.floor(Math.hypot(x, y) / (this.wide / 10))); this.holes.push({ x, y, ring }); if (this.holes.length > 60) this.holes.shift(); return "hit"; }
  /** It slows before each end and is off again. */
  step(dt: number): void { if (!this.rail) return; const left = this.rail - this.s * this.way, top = Math.min(this.pace, Math.sqrt(Math.max(0, 2 * 2.5 * left)) + 0.02); this.v = Math.min(top, this.v + 2.5 * dt); this.s += this.way * this.v * dt; if (this.s * this.way >= this.rail - 1e-3) { this.s = this.rail * this.way; this.way *= -1; this.v = 0; } this.at.set(this.home.x + Math.cos(this.yaw) * this.s, this.home.y, this.home.z - Math.sin(this.yaw) * this.s); }
}
/** A bottle: there, and then not. */
export class Bottle implements Thing {
  whole = true; onBreak: (at: THREE.Vector3, way: THREE.Vector3) => void = () => {};
  constructor(readonly foot: THREE.Vector3, readonly wide = 0.036, readonly high = 0.27) {}
  ray(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null {
    if (!this.whole) return null; const x = o.x - this.foot.x, z = o.z - this.foot.z, a = d.x * d.x + d.z * d.z, b = x * d.x + z * d.z; let best: Struck | null = null; if (a < 1e-9) return null;
    // The body of it, and the neck above, a third as wide.
    for (const [r, lo, hi] of [[this.wide, 0, 0.64], [this.wide * 0.37, 0.64, 1]] as const) { const h = b * b - a * (x * x + z * z - r * r); if (h <= 0) continue; const t = (-b - Math.sqrt(h)) / a, y = (o.y + d.y * t - this.foot.y) / this.high; if (t <= 1e-6 || t > far || y < lo || y > hi || (best && best.distance < t)) continue; best = { distance: t, normal: new THREE.Vector3((x + d.x * t) / r, 0, (z + d.z * t) / r), mat: "glass", what: this }; } return best;
  }
  struck(m: Met): "down" { this.whole = false; this.onBreak(m.at, m.way); return "down"; }
}
