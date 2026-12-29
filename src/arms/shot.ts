// What a round does between the muzzle and wherever it ends: it falls and slows, goes through what is thin, and skips off what it meets
// at a shallow angle. No three.js scene and no browser: scripts/arms.mts runs it against the sums in a book.
import * as THREE from "three";
import type { Dice } from "./spring.js";
export const G = 9.81;
/** A kind of round: metres a second, kilograms, what the air takes from it (share of its speed a metre), and its width in metres. */
export interface Round { speed: number; mass: number; drag: number; wide: number; /** Lead alone, or with a hard core: how well it keeps going inside things. */ hard: number; pellets?: number; /** Half the angle pellets leave in, radians. */ cone?: number }
export interface Struck { distance: number; normal: THREE.Vector3; mat: string; /** What was hit, if it is more than the town. */ what?: unknown }
export interface Field { /** The first thing on a way, whichever side of it faces us. */ cast(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null; /** A material's own kind (surfaces.ts, footOf). */ kind(mat: string): string }
/** What each kind of stuff does to a round: joules a metre for a round as wide as the first rifle's; how thick a single drawn sheet of it stands for; the shallowest angle, as a sine, that it will not turn away; what share of its speed a skip keeps. */
export const STUFF: Record<string, { stop: number; sheet: number; skip: number; keep: number }> = {
  wood: { stop: 5600, sheet: 0.022, skip: 0.10, keep: 0.5 }, bark: { stop: 6500, sheet: 0.2, skip: 0.08, keep: 0.4 }, foliage: { stop: 60, sheet: 0.01, skip: 0, keep: 0 }, cloth: { stop: 900, sheet: 0.004, skip: 0, keep: 0 }, carpet: { stop: 900, sheet: 0.01, skip: 0, keep: 0 },
  glass: { stop: 16000, sheet: 0.006, skip: 0.09, keep: 0.6 }, metal: { stop: 330000, sheet: 0.0016, skip: 0.30, keep: 0.72 }, paintedmetal: { stop: 330000, sheet: 0.0012, skip: 0.27, keep: 0.7 }, plaster: { stop: 5200, sheet: 0.013, skip: 0.06, keep: 0.4 }, ceramic: { stop: 32000, sheet: 0.012, skip: 0.16, keep: 0.5 },
  brick: { stop: 21000, sheet: 0.11, skip: 0.17, keep: 0.5 }, concrete: { stop: 30000, sheet: 0.15, skip: 0.20, keep: 0.58 }, rock: { stop: 36000, sheet: 0.3, skip: 0.22, keep: 0.6 }, asphalt: { stop: 26000, sheet: 0.3, skip: 0.18, keep: 0.55 },
  gravel: { stop: 12000, sheet: 0.5, skip: 0.10, keep: 0.35 }, dirt: { stop: 7000, sheet: 1, skip: 0.10, keep: 0.4 }, grass: { stop: 7000, sheet: 1, skip: 0.10, keep: 0.4 }, sand: { stop: 9000, sheet: 1, skip: 0.08, keep: 0.35 }, mud: { stop: 6000, sheet: 1, skip: 0.06, keep: 0.3 }, snow: { stop: 1500, sheet: 1, skip: 0.04, keep: 0.4 }, water: { stop: 5200, sheet: 3, skip: 0.13, keep: 0.7 }, body: { stop: 2600, sheet: 0.24, skip: 0, keep: 0 }, default: { stop: 26000, sheet: 0.2, skip: 0.15, keep: 0.5 },
};
const WIDE = 0.0076;
/** What an ordinary sheet of this takes from this round, in joules, `thick` metres of it. */
export const toll = (r: Round, kind: string, thick: number): number => (STUFF[kind] ?? STUFF.default!).stop * thick * (r.wide / WIDE) ** 2 / r.hard;
export type Met = { at: THREE.Vector3; normal: THREE.Vector3; way: THREE.Vector3; kind: string; mat: string; speed: number; did: "stopped" | "through" | "skipped"; what?: unknown; /** Where it came out, going through. */ out?: THREE.Vector3; /** Joules left behind. */ gave: number };
export class Flight {
  readonly at = new THREE.Vector3(); readonly v = new THREE.Vector3(); gone = 0; age = 0; done = false; readonly from = new THREE.Vector3(); /** Hits so far. */ hits = 0;
  constructor(readonly round: Round, at: THREE.Vector3, way: THREE.Vector3, speed = round.speed) { this.at.copy(at); this.from.copy(at); this.v.copy(way).normalize().multiplyScalar(speed); }
  get energy(): number { return 0.5 * this.round.mass * this.v.lengthSq(); }
  /** On by this much time, through whatever is in the way. */
  step(dt: number, field: Field, dice: Dice, met: (m: Met) => void, far = 900): void {
    const next = new THREE.Vector3(), d = new THREE.Vector3(); let left = dt;
    for (let n = 0; left > 1e-7 && !this.done && n < 64; n++) {
      // The air's pull goes with the square of the speed: solved along the way for the piece of time, the fall added in the middle of it.
      const h = Math.min(left, 1 / 240), s = this.v.length(), slow = 1 / (1 + this.round.drag * s * h); next.copy(this.at); const run = Math.log(1 / slow) / Math.max(1e-9, this.round.drag * s); next.addScaledVector(this.v, run); next.y -= 0.5 * G * h * h; d.copy(next).sub(this.at); const l = d.length(); d.divideScalar(l); const hit = field.cast(this.at, d, l);
      if (!hit) { this.at.copy(next); this.v.multiplyScalar(slow); this.v.y -= G * h * (0.5 + 0.5 * slow); this.gone += l; left -= h; this.age += h; if (this.gone > far || this.v.lengthSq() < 900) this.done = true; continue; }
      const part = hit.distance / l; this.at.addScaledVector(d, hit.distance); this.v.multiplyScalar(1 / (1 + this.round.drag * s * h * part)); this.v.y -= G * h * part; this.gone += hit.distance; left -= h * part; this.age += h * part; this.strike(hit, field, dice, met);
    }
  }
  private strike(hit: Struck, field: Field, dice: Dice, met: (m: Met) => void): void {
    const kind = hit.what && field.kind(hit.mat) === "body" ? "body" : field.kind(hit.mat), S = STUFF[kind] ?? STUFF.default!, speed = this.v.length(), way = this.v.clone().divideScalar(speed), n = hit.normal.clone().normalize(); if (n.dot(way) > 0) n.negate(); const into = -n.dot(way), was = this.energy, base = { at: this.at.clone(), normal: n, way, kind, mat: hit.mat, speed, ...(hit.what !== undefined && { what: hit.what }) }; this.hits++;
    if (into < S.skip * (0.8 + 0.4 * dice.next()) && this.hits < 5) { // It leaves flatter than it came, and tumbling, so not quite straight.
      const out = way.clone().addScaledVector(n, into * (1.25 + 0.5 * dice.next())).normalize(), side = new THREE.Vector3().crossVectors(n, way).normalize(); out.addScaledVector(side, dice.soft() * 0.05).addScaledVector(n, Math.abs(dice.soft()) * 0.03).normalize(); this.v.copy(out).multiplyScalar(speed * S.keep * (0.85 + 0.15 * (1 - into / Math.max(S.skip, 1e-3)))); this.at.addScaledVector(n, 0.004); met({ ...base, did: "skipped", gave: was - this.energy }); if (this.v.lengthSq() < 3600) this.done = true; return;
    }
    // Through it, if it is thin enough. From just inside, the next face is its other side if that looks away from us; if not, it was a single sheet, and stands for as much as such a sheet has.
    const cost = toll(this.round, kind, 1), from = this.at.clone().addScaledVector(way, 0.0012), back = field.cast(from, way, 1.5), thick = back && back.normal.dot(way) > 0.02 ? back.distance + 0.0012 : S.sheet / Math.max(0.2, into);
    const gave = cost * thick; if (gave >= was * 0.97 || this.hits > 6) { met({ ...base, did: "stopped", gave: was }); this.done = true; return; }
    const bend = 0.035 * (gave / was); this.v.multiplyScalar(Math.sqrt(1 - gave / was)); const w = this.v.length(); this.v.add(new THREE.Vector3(dice.soft(), dice.soft(), dice.soft()).multiplyScalar(bend * w)); this.at.addScaledVector(way, (back && back.normal.dot(way) > 0.02 ? thick : 0) + 0.003); this.gone += thick; met({ ...base, did: "through", out: this.at.clone(), gave });
  }
}
/** The angle, radians up from the sights' own line, at which the bore must point for a round to cross that line `zero` metres out, starting `below` metres under it. */
export function zeroed(r: Round, below: number, zero: number): number {
  let a = below / zero; for (let i = 0; i < 12; i++) { const y = height(r, a, zero) - below; a -= y / zero; } return a;
}
/** How high over its own start a round is, `x` metres out, fired `a` radians up. Flat fire, against the square of the speed. */
export function height(r: Round, a: number, x: number): number { const k = r.drag, s = Math.exp(k * x), p = k * r.speed * Math.cos(a); return Math.tan(a) * x - (G / (2 * p * p)) * ((s * s - 1) / 2 - Math.log(s)); }
export const speedAt = (r: Round, x: number): number => r.speed * Math.exp(-r.drag * x);
export const timeTo = (r: Round, x: number): number => (Math.exp(r.drag * x) - 1) / (r.drag * r.speed);
/** One way out of a cone: as likely anywhere on its round end, but for a little more in the middle. */
export function strew(way: THREE.Vector3, half: number, dice: Dice, out = new THREE.Vector3()): THREE.Vector3 { const r = Math.tan(half) * dice.next() ** 0.62, a = dice.next() * Math.PI * 2, up = Math.abs(way.y) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), x = new THREE.Vector3().crossVectors(way, up).normalize(), y = new THREE.Vector3().crossVectors(x, way); return out.copy(way).addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).normalize(); }
