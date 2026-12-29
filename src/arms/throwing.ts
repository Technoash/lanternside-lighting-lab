// Things that are thrown: how a grenade flies, bounces, rolls and lies; what its blast reaches; how much of a flash an eye takes.
// Nothing here knows of a scene or a clock: scripts/arms.mts runs it as it stands.
import * as THREE from "three";
import { G, type Field } from "./shot.js";
import type { Dice } from "./spring.js";
export type Load = "frag" | "flash" | "smoke";
export interface Lobbed { load: Load; /** Seconds from the lever going to the bang. */ fuse: number; /** Kilograms and half its width in metres. */ mass: number; wide: number; /** How much of its speed a hard floor gives back, and what rolling costs it in metres a second each second. */ spring: number; roll: number; /** Metres a second out of the hand, standing. */ hand: number }
export const LOADS: Record<Load, Lobbed> = {
  frag: { load: "frag", fuse: 3.6, mass: 0.42, wide: 0.031, spring: 0.34, roll: 1.5, hand: 17.5 }, flash: { load: "flash", fuse: 1.7, mass: 0.26, wide: 0.022, spring: 0.42, roll: 1.1, hand: 18.5 }, smoke: { load: "smoke", fuse: 1.6, mass: 0.52, wide: 0.032, spring: 0.30, roll: 1.2, hand: 17 },
};
/** How much of a bounce is left on what it lands on, and how much harder it is to roll there. */
const FLOOR: Record<string, [number, number]> = { grass: [0.45, 3.2], dirt: [0.5, 2.6], sand: [0.15, 6], mud: [0.12, 7], snow: [0.1, 7], carpet: [0.6, 2.6], foliage: [0.3, 3], cloth: [0.3, 3], gravel: [0.5, 4], wood: [1.1, 1], metal: [1.15, 0.9], water: [0, 9] };
const TICK = 1 / 240, D = new THREE.Vector3(), N = new THREE.Vector3(), T = new THREE.Vector3();
export class Lob {
  readonly at = new THREE.Vector3(); readonly v = new THREE.Vector3(); readonly q = new THREE.Quaternion(); readonly spin = new THREE.Vector3(); age = 0; bounces = 0; lying = false; gone = false; private left = 0; private kind = "";
  /** `cooked` seconds of its fuse have already burnt in the hand. */
  constructor(readonly what: Lobbed, at: THREE.Vector3, v: THREE.Vector3, readonly dice: Dice, cooked = 0) { this.at.copy(at); this.v.copy(v); this.age = cooked; this.spin.set(-14 + 4 * dice.soft(), 5 * dice.soft(), 6 * dice.soft()); }
  /** On by this much time, in steps that do not depend on the frame. `hit` says how hard and on what; `end`, that the fuse is through. */
  step(dt: number, field: Field, hit: (speed: number, kind: string, what?: unknown) => void, end: () => void): void {
    this.left += dt; while (this.left >= TICK && !this.gone) { this.left -= TICK; this.age += TICK; this.tick(field, hit); if (this.age >= this.what.fuse) { this.gone = true; end(); } }
  }
  private tick(field: Field, hit: (speed: number, kind: string, what?: unknown) => void): void {
    const r = this.what.wide, v = this.v; if (this.lying) { // Is what it lies on still there?
      if (Math.round(this.age / TICK) % 24 === 0 && !field.cast(this.at, D.set(0, -1, 0), r * 2)) this.lying = false; else return; }
    v.y -= G * TICK; v.multiplyScalar(1 - 0.0022 * v.length() * TICK); const l = v.length() * TICK; if (l < 1e-9) return; D.copy(v).normalize(); const h = field.cast(this.at, D, l + r);
    if (!h) { this.at.addScaledVector(v, TICK); this.turn(); return; }
    N.copy(h.normal).normalize(); if (N.dot(D) > 0) N.negate(); const into = -v.dot(N), kind = field.kind(h.mat), [give, rough] = FLOOR[kind] ?? [1, 1]; this.kind = kind; this.at.addScaledVector(D, Math.max(0, h.distance - r)); this.at.addScaledVector(N, Math.max(0, r - (h.distance - Math.max(0, h.distance - r)) * -D.dot(N)));
    if (into > 0.5) { // It is no ball: it comes off a little to one side of where a ball would, and the turning goes with the skid.
      this.bounces++; hit(into, kind, h.what); T.copy(v).addScaledVector(N, into).multiplyScalar(0.70 - 0.05 * Math.min(4, rough - 1)); const aside = 0.13 * into * this.dice.soft(); v.copy(T).addScaledVector(N, into * this.what.spring * give * (0.85 + 0.3 * this.dice.next())); v.addScaledVector(T.crossVectors(N, D), aside); this.spin.crossVectors(N, v).multiplyScalar(0.6 / r).addScaledVector(N, 6 * this.dice.soft()); }
    else { v.addScaledVector(N, into); const s = v.length(), slow = this.what.roll * rough * TICK; if (N.y > 0.7 && s <= slow + 0.004) { v.set(0, 0, 0); this.spin.set(0, 0, 0); if (N.y > 0.96) this.lying = true; } else { v.multiplyScalar(Math.max(0, 1 - slow / Math.max(s, 1e-6))); this.at.addScaledVector(v, TICK); this.spin.crossVectors(N, v).multiplyScalar(1 / r); } }
    this.turn();
  }
  private turn(): void { const w = this.spin.length(); if (w < 1e-4) return; this.q.premultiply(QT.setFromAxisAngle(T.copy(this.spin).divideScalar(w), w * TICK)).normalize(); }
  /** What it last touched. */ get on(): string { return this.kind; }
}
const QT = new THREE.Quaternion();
/** Out of the hand: where the eye looks, a little up, and with whoever throws it. `soft` is a toss from below. */
export function thrown(w: Lobbed, way: THREE.Vector3, carried: THREE.Vector3, soft: boolean): THREE.Vector3 { const v = way.clone().normalize(); v.y += soft ? 0.24 : 0.13; return v.normalize().multiplyScalar(w.hand * (soft ? 0.45 : 1)).addScaledVector(carried, 0.8); }
/** Where it would go, for a line drawn ahead of it: points each `every` seconds up to its first touch. */
export function arc(at: THREE.Vector3, v: THREE.Vector3, field: Field, every = 0.05, most = 60): THREE.Vector3[] { const p = at.clone(), u = v.clone(), out = [p.clone()]; for (let i = 0; i < most; i++) { u.y -= G * every * 0.5; D.copy(u).normalize(); const l = u.length() * every, h = field.cast(p, D, l); if (h) { out.push(p.clone().addScaledVector(D, h.distance)); break; } p.addScaledVector(u, every); u.y -= G * every * 0.5; out.push(p.clone()); } return out; }
export const REACH = { /** Metres: as bad as it gets inside the first, nothing past the second. */ frag: [2.6, 13] as const, flash: [3.5, 32] as const };
/** How much of a blast gets to a body standing at `feet`: less with distance, and by the share of it that is not behind something. */
export function blast(at: THREE.Vector3, feet: THREE.Vector3, high: number, field: Field): number {
  const from = at.clone(); from.y += 0.12; let open = 0; for (const h of [0.15, 0.5, 0.88]) { const to = feet.clone(); to.y += high * h; const d = to.sub(from), l = d.length(); if (l < 0.35 || !cover(from, d.divideScalar(l), l - 0.3, field)) open++; }
  const d = Math.hypot(at.x - feet.x, Math.max(0, at.y - feet.y - high, feet.y - at.y), at.z - feet.z), [a, b] = REACH.frag, k = Math.min(1, Math.max(0, (b - d) / (b - a))); return (open / 3) * k * k;
}
/** Something solid on the way. Glass and people do not count. */
function cover(o: THREE.Vector3, d: THREE.Vector3, far: number, field: Field): boolean { const p = o.clone(); let left = far; for (let i = 0; i < 6 && left > 0; i++) { const h = field.cast(p, d, left); if (!h) return false; const k = field.kind(h.mat); if (k !== "glass" && k !== "body" && k !== "foliage") return true; p.addScaledVector(d, h.distance + 0.01); left -= h.distance + 0.01; } return false; }
/** What a flash does to somebody whose eye is at `eye`, looking along `look`: how blind (0 to 1), and how deaf. The ears do not mind where one looks, nor much what is in the way. */
export function dazzle(at: THREE.Vector3, eye: THREE.Vector3, look: THREE.Vector3, field: Field): { blind: number; deaf: number } {
  const d = eye.clone().sub(at), l = Math.max(d.length(), 0.01), hidden = cover(at.clone().addScaledVector(d, Math.min(0.06, l * 0.5) / l), d.clone().divideScalar(l), l - 0.12, field), [a, b] = REACH.flash, far = Math.min(1, Math.max(0, (b - l) / (b - a))), c = -d.dot(look) / (l * look.length());
  // Straight ahead all of it; at the edge of sight half; behind one, only what the street throws back.
  const seen = 0.10 + 0.90 * THREE.MathUtils.smoothstep(c, -0.25, 0.72); return { blind: hidden ? 0.05 * far : far ** 1.3 * seen, deaf: far ** 1.6 * (hidden ? 0.45 : 1) };
}
/** How blind one still is, `t` seconds on: a while of nothing, then slowly back. */
export const blindness = (much: number, t: number): number => { const hold = 1.3 * much * much, fade = 0.5 + 3.1 * much; return t < hold ? much : much * Math.exp(-(((t - hold) / fade) ** 1.4) * 2.2); };
