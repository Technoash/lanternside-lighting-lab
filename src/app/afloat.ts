// A camera by the water is clearly over it or clearly under it, never half in with the surface slapping up the lens. It
// goes down after somebody who dives and comes up with them, each time in one quick move; and over water it is carried by
// the waves only as much as it must be to stay clear of them.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import type { Waters } from "../town/water.js";
/** How clear of the top, over and under; how deep their eyes have to be before it follows them down, and how near the top before it comes up. */ const OVER = 0.30, UNDER = 0.42, DOWN = 0.62, UP = 0.30, /** Seconds it takes. */ PASS = 0.34, /** Metres higher than on land while it is under. */ ABOVE = 1.15;
/** The greater of two, with no corner where they cross. */ const most = (a: number, b: number, r: number): number => { const x = (a - b) / r; return b + r * (x > 20 ? x : Math.log(1 + Math.exp(x))); };
export class Afloat {
  /** Where it is meant to be, and how far it has got: 0 over, 1 under. */ below = false; share = 0; private waited = 0; private lid = NaN; private floor = NaN; private readonly was = new THREE.Vector3(1e9, 0, 0);
  constructor(private readonly waters: Waters) {}
  step(dt: number, cam: THREE.PerspectiveCamera, who: Person | null): void {
    const p = cam.position, s = who?.walker.swim, W = this.waters, here = W.level(p.x, p.z); if (!who || !s || here === null || (!s.on && s.depth <= 0 && here < p.y - 3)) { this.below = false; this.share = 0; this.lid = this.floor = NaN; return; }
    const deep = (W.level(who.eyes.x, who.eyes.z) ?? here) - who.eyes.y, turned = s.on && (this.below ? deep < UP : deep > DOWN); this.waited = turned ? this.waited + dt : 0; if (!s.on) this.below = false; else if (this.waited > (this.below ? 0.05 : 0.18)) { this.below = !this.below; this.waited = 0; }
    let hi = here, lo = here; for (const [x, z] of ROUND) { const h = W.level(p.x + x, p.z + z) ?? here; hi = Math.max(hi, h); lo = Math.min(lo, h); }
    const cut = !(this.was.distanceTo(p) < 2.5) || this.lid !== this.lid, ease = (r: number): number => (cut ? 1 : 1 - Math.exp(-dt * r)); this.was.copy(p); this.lid += cut ? 0 : (hi - this.lid) * ease(hi > this.lid ? 9 : 1.3); this.floor += cut ? 0 : (lo - this.floor) * ease(lo < this.floor ? 9 : 1.3); if (cut) { this.lid = hi; this.floor = lo; if (this.share > 0 && this.share < 1) this.share = this.below ? 1 : 0; }
    this.share = THREE.MathUtils.clamp(this.share + (this.below ? dt : -dt) / PASS, 0, 1); const u = this.share * this.share * (3 - 2 * this.share), aimed = p.y, /* Under water it looks down on them, not along them from behind the heels. */ y = aimed + ABOVE * u, over = most(y, Math.max(this.lid, here - 0.12) + OVER, 0.10), under = -most(-y, -(Math.min(this.floor, here + 0.12) - UNDER), 0.10); p.y = over + (under - over) * u;
    // Moved, it still looks at them: most of what the move took away is given back by tilting.
    const by = p.y - aimed; if (Math.abs(by) > 1e-4) cam.rotation.x = Math.max(-1.45, Math.min(1.45, cam.rotation.x - Math.atan2(by * 0.75, Math.max(1.2, Math.hypot(p.x - who.at.x, p.z - who.at.z)))));
  }
}
const ROUND = [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]] as const;
