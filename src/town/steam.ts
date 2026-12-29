// Steam off the pans of a street kitchen: a few soft puffs at a time (arms/sparks.ts), from the nearest pans only.
import * as THREE from "three";
import { Kind, type Sparks } from "../arms/sparks.js";
const FAR = 26, MOST = 4, P = new THREE.Vector3(), W = new THREE.Vector3();
export class Steam {
  private readonly pans: { at: THREE.Vector3; much: number; owed: number; far: number }[];
  constructor(pans: number[][] = []) { this.pans = pans.map(([x, y, z, much]) => ({ at: new THREE.Vector3(x, y, z), much: much ?? 1, owed: Math.random(), far: 0 })); }
  step(dt: number, eye: THREE.Vector3, sparks: Sparks): void {
    if (dt <= 0 || !this.pans.length) return; for (const p of this.pans) p.far = p.at.distanceTo(eye); const near = this.pans.filter((p) => p.far < FAR).sort((a, b) => a.far - b.far).slice(0, MOST), d = sparks.dice;
    // It leaves fast and thin, slows as it cools, and is gone within two metres: damp air holds it a little longer than dry.
    for (const p of near) { p.owed += dt * 11 * p.much; for (; p.owed > 1; p.owed--) { P.copy(p.at); P.x += d.soft() * 0.11; P.z += d.soft() * 0.11; W.set(d.soft() * 0.10, 0.55 + 0.35 * d.next(), d.soft() * 0.10); sparks.add(Kind.puff, P, { v: W, size: 0.055 + 0.03 * d.next(), grow: 0.26, life: 1.5 + 1.1 * d.next(), ink: [0.95, 0.94, 0.92], a: 0.13 * Math.min(1, (FAR - p.far) / 6), sun: 0, drag: 0.8, fall: -0.18, spin: d.soft() * 0.7 }); } }
  }
}
