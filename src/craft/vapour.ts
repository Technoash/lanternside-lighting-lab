// What an aircraft leaves behind it in the air: the white threads off its wingtips when it pulls hard or flies through
// damp, the trails of its engines high up, smoke off the tyres as they touch, and the flame of a jet's burner. All are
// ribbons turned to face the eye, a stretch at a time (kind 3 in gpu/craft.wgsl.ts); the flame has a depth of its own.
import * as THREE from "three";
import type { PlaneFlight } from "../air/index.js";
import type { Viewer } from "../engine/viewer.js";
import { type Aircraft, quad } from "./aircraft.js";
import type { V } from "./build.js";
interface Dot { at: THREE.Vector3; born: number; strong: number }
interface Thread { from: V; dots: Dot[]; kind: "tip" | "pipe" | "tyre"; seed: number; since: number }
/** How long each lasts, how often it is written down, and how wide it starts and how fast it spreads. Real engine trails want the cold of 8 km; ours start at 3, or nobody would see one. */
const KINDS = { tip: { life: 1.5, every: 0.07, wide: 0.05, grows: 0.42 }, pipe: { life: 22, every: 0.6, wide: 1.0, grows: 0.85 }, tyre: { life: 2.4, every: 0.05, wide: 0.5, grows: 2.1 } }, MOST = 150;
export class Vapour {
  readonly group = new THREE.Group(); private readonly all: THREE.Mesh[] = []; private threads: Thread[] = []; private of: Aircraft | null = null; private time = 0; private smoke = 0; private readonly p = new THREE.Vector3(); private readonly d = new THREE.Vector3();
  constructor(v: Viewer) { this.group.name = "vapour"; for (let i = 0; i < MOST; i++) { const m = new THREE.Mesh(quad(), v.glassMaterial); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.userData.pane = [3, 0, 0]; this.all.push(m); this.group.add(m); } }
  clear(): void { this.threads = []; this.of = null; for (const m of this.all) m.visible = false; }
  step(dt: number, a: Aircraft, rain: number): void {
    const f = a.flight, o = f.now, plane = f.type === "plane" ? (f as PlaneFlight) : null; if (a !== this.of) { this.clear(); this.of = a; const s = a.shape, add = (kind: Thread["kind"], from: V): void => { this.threads.push({ from, kind, dots: [], seed: this.threads.length * 1.7 + 0.3, since: 9 }); }; for (const t of s.tips) add("tip", t); for (const q of s.pipes) add("pipe", q.at); if (plane) for (const l of f.spec.legs) if (l.brake) add("tyre", [l.at[0], l.at[1] + 0.15, l.at[2] + l.radius]); }
    this.time += dt; if (f.touched > 0.12 && o.speed > 18) this.smoke = 0.35; else this.smoke -= dt; const damp = Math.min(1, o.cloud * 1.6 + rain * 0.5), pull = Math.max(0, Math.min(1, (o.g - 3) / 3)), wet = damp > 0.15 && (o.g > 1.2 || (plane && plane.flaps > 0.4)) ? damp * 0.5 : 0, on = { tip: o.speed > 45 ? Math.max(pull * 0.75, wet) : 0, pipe: o.height > 3000 && o.power > 0.25 ? 0.85 : 0, tyre: this.smoke > 0 ? Math.min(0.85, o.speed / 75) : 0 };
    let n = 0; for (const t of this.threads) {
      const k = KINDS[t.kind], here = this.p.set(...t.from).applyMatrix4(a.root.matrixWorld); t.since += dt; const last = t.dots[t.dots.length - 1]; if (on[t.kind] > 0.02 || (last && last.strong > 0)) { if (t.since > k.every) { t.dots.push({ at: here.clone(), born: this.time, strong: on[t.kind] > 0.02 ? on[t.kind] : 0 }); t.since = 0; } } while (t.dots[0] && this.time - t.dots[0].born > k.life) t.dots.shift();
      if (t.kind === "tyre") for (const q of t.dots) q.at.y += dt * 0.6; /* it is hot */
      const see = (q: Dot): number => { const u = (this.time - q.born) / k.life; return q.strong * (1 - u) * Math.min(1, u * 12 + 0.25); }, wide = (q: Dot): number => k.wide + (this.time - q.born) * k.grows; for (let i = 0; i < t.dots.length && n < MOST - 1; i++) { const A = t.dots[i]!, B = t.dots[i + 1] ?? { at: here, born: this.time, strong: on[t.kind] > 0.02 ? on[t.kind] : 0 }; if (A.strong + B.strong > 0.01) this.lay(n++, A.at, B.at, wide(A), wide(B), see(A), see(B), t.seed); }
    }
    if (plane && f.lever > 1.02 && !f.over && n < MOST) for (const q of a.shape.pipes) { const long = (1.6 + 17 * Math.min(0.2, f.lever - 1.02)) * (0.95 + 0.05 * Math.sin(this.time * 71)); /* It begins inside the pipe. */ this.p.set(q.at[0], q.at[1], q.at[2] - q.r).applyMatrix4(a.root.matrixWorld); this.d.set(q.at[0], q.at[1], q.at[2] + long).applyMatrix4(a.root.matrixWorld); this.lay(n++, this.p, this.d, q.r * 1.96, 0, 0.9, 0, -1); }
    for (let i = n; i < MOST; i++) this.all[i]!.visible = false;
  }
  private lay(i: number, a: THREE.Vector3, b: THREE.Vector3, wa: number, wb: number, sa: number, sb: number, seed: number): void { const m = this.all[i]!; m.visible = true; m.matrixWorld.set(b.x - a.x, wa, sb, a.x, b.y - a.y, wb, seed, a.y, b.z - a.z, sa, 0, a.z, 0, 0, 0, 1); }
}
