// Legs that take part in what the arms do: a throw begins at the back foot. The weight goes from it to the front one, which steps out toward
// what is aimed at, and the hips come round before the chest does. Laid over whatever the legs were doing, standing or in the middle of a stride.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import { along, type K4 } from "./moves.js";
import { Spring3 } from "./spring.js";
const D = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0), clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep;
export class Footwork {
  /** Hips turned away, radians on top of how they stand; the weight, -1 the right foot to 1 the left; what of it there is at all. */ private readonly now = new Spring3(2.2, 1); private readonly out = new THREE.Vector3(); private readonly o = [0, 0, 0]; private busy = false;
  /** The left foot's way ahead of where it would stand, metres, along the ground: now, where this step began and where it goes, and how far through the step. */ private ahead = 0; private from = 0; private to = 0; private u = 1; private lasts = 0.2; /** The way it steps, kept while it is out. */ private yaw = 0;
  /** How far each foot stands from where the pose would have it: down it stays, lifted it goes there. */ private readonly held = [new THREE.Vector3(), new THREE.Vector3()];
  /** How far it carries the hips, metres in the world: what is held goes along at once. */ readonly shift = new THREE.Vector3();
  constructor(private readonly p: Person) {}
  get active(): boolean { return this.busy || this.u < 1 || Math.abs(this.ahead) > 0.002 || Math.abs(this.now.x.x) + Math.abs(this.now.y.x) > 0.004; }
  /** Which feet are off the ground by its doing, as bits. */ get aloft(): number { return this.u > 0.04 && this.u < 0.96 ? 1 : 0; }
  /** `keys`: a clip's legs at `t`, or none; `aim` the way the body faces for it; `moving` how much of a stride there is already. */
  step(dt: number, sink: number, keys: K4[] | null, t: number, aim: number, moving: number): void {
    this.shift.set(0, 0, 0);
    const n = this.now, still = 1 - moving; if (keys) { along(keys, t, this.o); if (!this.busy && Math.abs(this.ahead) < 0.01) this.yaw = aim; n.x.x += (this.o[0]! * D - n.x.x) * (1 - Math.exp(-40 * dt)); n.y.x += (this.o[1]! - n.y.x) * (1 - Math.exp(-40 * dt)); n.x.to = n.x.x; n.y.to = n.y.x; n.x.v = n.y.v = 0; } else if (this.active) { n.aim(0, 0, 0); n.step(dt, this.out); } this.busy = keys !== null; if (!this.active) { this.ahead = 0; for (const h of this.held) h.set(0, 0, 0); return; }
    const p = this.p, { J, Q } = p, S = p.body.head.skeleton, turn = n.x.x * (1 - 0.45 * moving), w = n.y.x;
    // One step at a time: out when the clip says, back under the body once the weight has come off it.
    if (this.u >= 1) { let to = keys ? this.o[2]! * still : Math.abs(w) < 0.45 ? 0 : this.to; if (moving > 0.5) to = 0; if (to > this.to + 0.03) while (to > 0.03 && !this.clear(to)) to -= 0.1; if (Math.abs(to - this.to) > 0.03) { this.from = this.ahead; this.to = Math.max(0, to); this.u = 0; this.lasts = keys && t < 0.1 ? 0.165 : 0.24; } }
    if (this.u < 1) { this.u = Math.min(1, this.u + dt / this.lasts); this.ahead = this.from + (this.to - this.from) * smooth(this.u, 0, 1); } if (moving > 0.5) this.ahead *= Math.exp(-10 * dt);
    // Where the feet are before anything above them moves.
    const L = A.copy(J[15]!), R = B.copy(J[18]!), fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); L.x += fx * this.ahead; L.z += fz * this.ahead; /* The ground is where it was, however far the hips have given. */ L.y += sink; R.y += sink; for (const k of [0, 1]) { const h = this.held[k]!; if (p.standing(k)) h.add(p.stood(k)); else h.multiplyScalar(Math.exp(-13 * dt)); (k ? R : L).add(h); } if (this.u < 1) L.y += 0.06 * Math.sin(Math.PI * this.u) * Math.min(1, Math.abs(this.to - this.from) / 0.2);
    // The hips over the foot that bears, turned and tipped; lower as the feet are further apart.
    const F = w > 0 ? L : R, k = 0.62 * Math.abs(w) * still, root = C.copy(J[0]!), dx = (F.x + 0.03 * fx - root.x) * k, dz = (F.z + 0.03 * fz - root.z) * k, q = Qa.setFromAxisAngle(UP, -turn).multiply(Qb.setFromAxisAngle(V.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), (w > 0 ? 9 * w : 3 * w) * D * (1 - 0.5 * moving)));
    for (let b = 0; b <= 12; b++) { Q[b]!.premultiply(q); J[b]!.sub(root).applyQuaternion(q).add(root); } for (const b of [13, 16]) J[b]!.sub(root).applyQuaternion(q).add(root);
    // The back foot comes round on its ball after the hips, heel up, as the weight leaves it.
    const rolled = Math.max(0, w) * still, heel = 34 * D * smooth(rolled, 0.1, 0.9), pivot = -clamp(-turn * 0.75, 0, 0.7) * still; if (rolled > 0.01 || pivot < -0.01) { const ball = V.copy(p.carried(18, p.body.head.sole[1]![1]!, V)).sub(J[18]!).add(R), f = V2.set(0, 0, 1).applyQuaternion(Q[18]!).setY(0).normalize(), r = Qb.setFromAxisAngle(UP, -pivot).multiply(Qc.setFromAxisAngle(V3.set(f.z, 0, -f.x), heel)); R.sub(ball).applyQuaternion(r).add(ball); Q[18]!.premultiply(r); }
    if (this.ahead > 0.01) { /* The foot that stepped points where it went. */ const f = V2.set(0, 0, 1).applyQuaternion(Q[15]!), by = this.yaw + 0.05 - Math.atan2(f.x, f.z); Q[15]!.premultiply(Qb.setFromAxisAngle(UP, (by - 2 * Math.PI * Math.round(by / (2 * Math.PI))) * Math.min(1, this.ahead / 0.25))); }
    let low = 0; for (const [b, a] of [[13, L], [16, R]] as const) { const l = V.copy(J[b]!), long = Math.hypot(S[b]!.at[0] - S[b + 1]!.at[0], S[b]!.at[1] - S[b + 1]!.at[1], S[b]!.at[2] - S[b + 1]!.at[2]) + Math.hypot(S[b + 1]!.at[0] - S[b + 2]!.at[0], S[b + 1]!.at[1] - S[b + 2]!.at[1], S[b + 1]!.at[2] - S[b + 2]!.at[2]), most = long * 0.985, flat = Math.min(most, Math.hypot(l.x + dx - a.x, l.z + dz - a.z)); low = Math.max(low, l.y - a.y - Math.sqrt(most * most - flat * flat)); }
    this.shift.set(dx, -low, dz); for (let b = 0; b <= 12; b++) { J[b]!.x += dx; J[b]!.z += dz; J[b]!.y -= low; } for (const b of [13, 16]) { const h = J[b]!; h.x += dx; h.z += dz; h.y -= low; const a = b === 13 ? L : R; /* The thigh turns out with the hips, half way to where its foot points. */ Q[b]!.premultiply(Qb.setFromAxisAngle(UP, -turn * 0.5)); J[b + 1]!.copy(V.set(S[b + 1]!.at[0] - S[b]!.at[0], S[b + 1]!.at[1] - S[b]!.at[1], S[b + 1]!.at[2] - S[b]!.at[2]).applyQuaternion(Q[b]!)).add(h); Q[b + 1]!.premultiply(Qb); J[b + 2]!.copy(V.set(S[b + 2]!.at[0] - S[b + 1]!.at[0], S[b + 2]!.at[1] - S[b + 1]!.at[1], S[b + 2]!.at[2] - S[b + 1]!.at[2]).applyQuaternion(Q[b + 1]!)).add(J[b + 1]!); a.y -= sink; p.reach(b, a, 1); }
  }
  /** Something to step on there, about as high as here, and nothing in the way. */
  private clear(by: number): boolean { const p = this.p, g = p.ground, f = V.copy(p.J[15]!).setY(p.at.y), d = V2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), wall = g.ahead?.(V3.copy(f).setY(p.at.y + 0.35), d, by + 0.3); if (wall !== null && wall !== undefined && wall < by + 0.2) return false; f.addScaledVector(d, by + 0.08); const y = g.under(f, p.at.y + 0.5, 1.1); return y !== null && Math.abs(y - p.at.y) < 0.2; }
}
const [A, B, C, V, V2, V3] = Array.from({ length: 6 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], [Qa, Qb, Qc] = Array.from({ length: 3 }, () => new THREE.Quaternion()) as [THREE.Quaternion, THREE.Quaternion, THREE.Quaternion];
