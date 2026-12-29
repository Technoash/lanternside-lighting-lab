// Legs for somebody holding a weapon up: the feet go where they are steered while the chest stays on the aim, so there are steps to
// the side and backward, which nobody recorded. One stride of the recorded walk and one of the run are found, closed into rings, and
// played by the ground covered: forward, backward, or turned toward the side.
import * as THREE from "three";
import { blend, copyPose, pose, Seam, type Moves, type Pose } from "../town/motion.js";
import type { Walker } from "../town/walker.js";
type Clip = ReturnType<Moves["clip"]>;
interface Ring { clip: Clip; from: number; long: number; pace: number; raw: Pose }
const TAU = Math.PI * 2, wrap = (a: number): number => a - TAU * Math.round(a / TAU), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, UP = new THREE.Vector3(0, 1, 0);
/** The steadiest stride of about this pace: the one that ends most as it began. */
function ring(m: Moves, sex: "f" | "m", lo: number, hi: number, short: number, tall: number, wider = 0): Ring {
  const a = pose(), b = pose(); let best: Ring | null = null, least = Infinity;
  for (const clip of m.lib.head.clips) { if (clip.kind !== "move" || (clip.who !== "b" && clip.who !== sex)) continue; const n = clip.count, rows: Pose[] = []; for (let i = 0; i < n; i++) { const p = pose(); m.sample(clip, i, 0, p); rows.push(p); }
    const pace = (i: number, l: number): number | null => { let s = 0; for (let k = i; k < i + l; k++) { const p = rows[k]!; if (Math.abs(p.vx) > 0.45 + wider * 0.15 || Math.abs(p.spin) > 0.9 + wider * 0.4 || p.vz < lo * 0.75 || p.vz > hi * 1.25) return null; s += p.vz; } s /= l; return s > lo && s < hi ? s : null; };
    // From a left foot coming down, so that walk and run can be mixed.
    for (let i = 12; i < n - tall - 2; i++) { if (!(rows[i]!.feet & 1) || rows[i - 1]!.feet & 1) continue; for (let l = short; l <= tall; l++) { const s = pace(i, l); if (s === null) continue; let d = 0; for (let k = 0; k < 76; k++) d += (rows[i]!.local[k]! - rows[i + l]!.local[k]!) ** 2 + 0.5 * (rows[i + 3]!.local[k]! - rows[i + l + 3 < n ? i + l + 3 : n - 1]!.local[k]!) ** 2; if (d < least) { least = d; best = { clip, from: i, long: l, pace: s, raw: pose() }; } } } }
  void a; void b; if (best) return best; if (wider > 5) throw new Error("no steady stride among the recordings"); /* Not everybody was recorded at every pace: take the nearest there is. */ return ring(m, sex, lo * 0.88, hi * 1.12, short - 1, tall + 3, wider + 1);
}
export class Stride {
  private readonly walk: Ring; private readonly run: Ring; private readonly spare = pose(); private readonly to = pose(); private readonly was = pose(); private readonly seam = new Seam(); private readonly still = pose(); private on = false; private phase = 0; private moving = 0; private back = false; private toward = 0; private idleAt = 20; private t = 0; private readonly tilt = new THREE.Quaternion(); private readonly q = new THREE.Quaternion(); private readonly r = new THREE.Quaternion(); private readonly step = new THREE.Vector3();
  /** How low they stand, metres off the hips. */ low = 0; /** Where the stride is, 0 to 1 from the left foot coming down. */ get at(): number { return this.phase; } get pace(): number { return this.moving; }
  constructor(private readonly w: Walker, sex: "f" | "m") { this.walk = ring(w.moves, sex, 1.0, 1.75, 26, 40); this.run = ring(w.moves, sex, 2.4, 3.7, 18, 27); }
  /** One stride's pose at a phase, its last quarter melted into what came before its first. */
  private sample(g: Ring, u: number, out: Pose): void { const m = this.w.moves, x = u * g.long; m.sample(g.clip, g.from + x, 0, out); const w = smooth(u, 0.72, 1); if (w > 0.001) { m.sample(g.clip, Math.max(0, g.from + x - g.long), 0, g.raw); blend(out, g.raw, w, 0, 19); out.hip += (g.raw.hip - out.hip) * w; if (w > 0.5) out.feet = g.raw.feet; } }
  /** Off again: the next step begins from whatever is shown. */ drop(): void { this.on = false; }
  /** A frame of it. `yaw` is where the body should face to aim; `turned` how much of that the hips give away standing. */
  lead(dt: number, yaw: number, turned: number): boolean {
    const w = this.w, { goal, vel, acc, want, at, shown } = w, y = (4 * 0.6931) / 0.16 / 2, e = Math.exp(-y * dt); for (const k of ["x", "z"] as const) { const j0 = vel[k] - want[k], j1 = acc[k] + j0 * y; vel[k] = e * (j0 + j1 * dt) + want[k]; acc[k] = e * (acc[k] - j1 * y * dt); }
    this.step.copy(vel).setY(0); goal.copy(at); w.slide(goal, this.step, dt); if (this.step.distanceTo(vel) > 0.01) { vel.x = this.step.x; vel.z = this.step.z; } at.x = goal.x; at.z = goal.z; const go = Math.hypot(vel.x, vel.z); w.idle = go < 0.16 && want.lengthSq() < 0.02;
    // Legs face the way they go, or its opposite, whichever needs less twist of the spine; not changing their mind at the edge.
    const way = go > 0.12 ? wrap(Math.atan2(vel.x, vel.z) - yaw) : 0; if (go > 0.2) { if (this.back ? Math.abs(way) < 1.45 : Math.abs(way) > 1.92) this.back = !this.back; } const legs = go > 0.12 ? (this.back ? wrap(way + Math.PI) : way) : 0; this.moving += (smooth(go, 0.1, 0.7) - this.moving) * (1 - Math.exp(-14 * dt));
    this.toward += (legs * this.moving - this.toward) * (1 - Math.exp(-9 * dt)); const hips = this.toward * 0.6 + turned * (1 - this.moving), face = yaw + hips, by = wrap(face - w.yaw), most = 9 * dt; w.yaw += clamp(by * (1 - Math.exp(-16 * dt)), -most, most); w.face = w.yaw;
    const jog = smooth(go, 1.7, 2.9), one = (this.walk.pace / this.walk.long) * 0 + ((this.walk.pace * this.walk.long) / 30) * (1 - jog) + ((this.run.pace * this.run.long) / 30) * jog, short = 0.62 + 0.38 * smooth(go, 0.3, 1.6), round = go > 0.05 ? go / (one * short) : 0; this.phase = (((this.phase + (this.back ? -1 : 1) * round * dt) % 1) + 1) % 1;
    this.sample(this.walk, this.phase, this.to); if (jog > 0.01) { this.sample(this.run, this.phase, this.spare); blend(this.to, this.spare, jog, 0, 19); this.to.hip += (this.spare.hip - this.to.hip) * jog; if (jog > 0.5) this.to.feet = this.spare.feet; }
    // Standing: the recorded stand, a foot forward and a little knee.
    this.t += dt * this.idleAt; const c = w.moves.clip("idle", 0), n = c.count - 8, u = this.t % (2 * n); w.moves.sample(c, 4 + (u < n ? u : 2 * n - u), 0, this.still); const m = this.moving; if (m < 0.999) { const S = this.still; this.pitch(S, 13, -0.24); this.pitch(S, 14, 0.24); this.pitch(S, 16, 0.10); this.pitch(S, 17, 0.20); this.pitch(S, 15, 0.0); this.pitch(S, 18, -0.3); S.hip -= 0.045; blend(this.to, S, 1 - m, 0, 19); this.to.hip += (S.hip - this.to.hip) * (1 - m); this.to.px = S.px * (1 - m); this.to.pz = S.pz * (1 - m); if (m < 0.4) this.to.feet = 3; }
    // What is left of the way they go is in the thighs, about upright.
    const rest = this.toward * 0.4; if (Math.abs(rest) > 0.002) for (const b of [13, 16]) { const L = this.to.local as unknown as number[]; this.q.fromArray(L, 0); this.r.copy(this.q).invert().multiply(this.tilt.setFromAxisAngle(UP, rest)).multiply(this.q).multiply(this.q.fromArray(L, b * 4)).toArray(L, b * 4); }
    this.to.hip -= this.low; const sx = Math.sin(w.yaw), cx = Math.cos(w.yaw); this.to.vx = vel.x * cx - vel.z * sx; this.to.vz = vel.x * sx + vel.z * cx; this.to.spin = 0;
    if (!this.on) { this.on = true; this.seam.start(shown, w.was, this.to, this.to, dt, 0.13); } copyPose(shown, w.was); copyPose(this.to, shown); this.seam.apply(shown, dt); copyPose(this.to, this.was); w.loose = false; w.grip = 0; if (w.footing(dt, go) || w.act) this.on = false; goal.y = at.y; return true;
  }
  private pitch(p: Pose, b: number, a: number): void { const L = p.local as unknown as number[]; this.q.fromArray(L, b * 4).multiply(this.tilt.setFromAxisAngle(X, a)).toArray(L, b * 4); }
}
const X = new THREE.Vector3(1, 0, 0);
