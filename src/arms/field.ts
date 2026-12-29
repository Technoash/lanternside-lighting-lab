// What a round can meet: the town as it is built, its clear glass, trees and street furniture, cars, people, and whatever has been put up to be shot at.
import * as THREE from "three";
import { footOf } from "../town/surfaces.js";
import type { Town } from "../town/town.js";
import type { Field, Struck } from "./shot.js";
/** Something that knows it has been hit. */
export interface Thing { ray(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null }
const L = new THREE.Vector3(), D = new THREE.Vector3();
export class TownField implements Field {
  readonly things = new Set<Thing>(); /** Nobody shoots themselves. */ me: unknown = null; constructor(private readonly town: Town) {}
  kind(mat: string): string { return mat === "body" || mat === "paper" ? (mat === "paper" ? "cloth" : "body") : mat === "steel" ? "metal" : footOf(mat); }
  cast(o: THREE.Vector3, d: THREE.Vector3, far: number): Struck | null {
    const T = this.town; let best: Struck | null = T.cast(o, d, far), to = best ? best.distance : far; const nearer = (h: Struck | null): void => { if (h && h.distance < to) { best = h; to = h.distance; } };
    { const h = T.pane(o, d, to); if (h) nearer({ ...h, mat: "glass" }); } nearer(T.solids.ray(o, d, to, false, 0));
    for (const c of T.blocks) { if (!c.root.visible) continue; const p = c.root.position; if (p.distanceToSquared(o) > (to + 4) ** 2) continue; const a = Math.cos(c.heading), s = Math.sin(c.heading), x = o.x - p.x, z = o.z - p.z; L.set(x * a - z * s, o.y - p.y, x * s + z * a); D.set(d.x * a - d.z * s, d.y, d.x * s + d.z * a);
      for (const [lo, hi] of c.boxes) { let near = -1e9, end = 1e9, axis = 0; for (let k = 0; k < 3; k++) { const q = L.getComponent(k), v = D.getComponent(k) || 1e-9, t0 = (lo[k]! - q) / v, t1 = (hi[k]! - q) / v; if (Math.min(t0, t1) > near) { near = Math.min(t0, t1); axis = k; } end = Math.min(end, Math.max(t0, t1)); } const inside = near < 0; if (end < Math.max(near, 0) || (inside && end < 0)) continue; const t = inside ? end : near; if (t >= to) continue; const n = new THREE.Vector3().setComponent(axis, (inside ? 1 : -1) * Math.sign(D.getComponent(axis))); nearer({ distance: t, normal: new THREE.Vector3(n.x * a + n.z * s, n.y, -n.x * s + n.z * a), mat: "car.paint", what: c }); } }
    for (const b of T.bodies) { if (b.who === this.me) continue; const x = o.x - b.at.x, z = o.z - b.at.z, r = 0.2, a = d.x * d.x + d.z * d.z, e = x * d.x + z * d.z, c = x * x + z * z - r * r; if (a < 1e-9) continue; const h = e * e - a * c; if (h <= 0) continue; const s = Math.sqrt(h), t = c > 0 ? (-e - s) / a : (-e + s) / a; if (t < 0 || t >= to) continue; const y = o.y + d.y * t - b.at.y; if (y < 0 || y > 1.78) continue; const k = c > 0 ? 1 : 1; nearer({ distance: t, normal: new THREE.Vector3(((x + d.x * t) / r) * k, 0, ((z + d.z * t) / r) * k), mat: "body", what: b }); }
    for (const t of this.things) nearer(t.ray(o, d, to)); return best;
  }
}
