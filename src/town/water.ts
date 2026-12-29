// All the water there is to be in: the sea with its waves (sea.ts), and ponds and creeks, each flat at a height of its own.
import type { Sea } from "./sea.js";
interface Pond { y: number; pts: number[]; x0: number; x1: number; z0: number; z1: number }
export class Waters {
  private readonly ponds: Pond[]; private readonly flat: boolean;
  /** `list` is the manifest's: outlines about a place. The one at a height of nought is the sea, waves or none. */
  constructor(list: { at: number[]; pts: number[] }[], readonly sea: Sea | null) {
    this.ponds = list.filter((w) => w.at[1] !== 0).map((w) => { const pts = w.pts.map((v, i) => v + w.at[i % 2 ? 2 : 0]!), xs = pts.filter((_, i) => i % 2 === 0), zs = pts.filter((_, i) => i % 2 === 1); return { y: w.at[1]!, pts, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) }; }); this.flat = !sea && list.some((w) => w.at[1] === 0);
  }
  private pond(x: number, z: number): Pond | null {
    for (const p of this.ponds) { if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue; let inside = false; const a = p.pts, n = a.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) if (a[i + 1]! > z !== a[j + 1]! > z && x < ((a[j]! - a[i]!) * (z - a[i + 1]!)) / (a[j + 1]! - a[i + 1]!) + a[i]!) inside = !inside; if (inside) return p; } return null;
  }
  /** How high the water stands over a place just now, wherever the ground is; null where there can be none. */
  level(x: number, z: number): number | null { const p = this.pond(x, z); if (p) return p.y; if (this.sea) return this.sea.near(x, z) ? this.sea.at(x, z).height : null; return this.flat ? 0 : null; }
  /** Whether it is the moving sea there. */ open(x: number, z: number): boolean { return Boolean(this.sea?.near(x, z)) && !this.pond(x, z); }
  /** How hard a wave is breaking there, 0 to 1. */
  breaking(x: number, z: number): number { return this.sea && !this.pond(x, z) && this.sea.near(x, z) ? this.sea.at(x, z).breaking : 0; }
  /** The water's own speed at a point under the top. */
  flow(x: number, y: number, z: number, out: { x: number; y: number; z: number }): void { out.x = out.y = out.z = 0; if (!this.sea || this.pond(x, z) || !this.sea.near(x, z)) return; const f = this.sea.flow(x, y, z); out.x = f[0]; out.y = f[1]; out.z = f[2]; }
}
