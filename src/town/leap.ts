// Arms in a recorded jump. The recordings were made by somebody hopping with the elbows at their sides; a jump that is meant
// is thrown upward by the arms. They go back as the hips sink, up and forward ahead of the feet, out for balance, and down as
// the knees give. Climbs (moves.ts) write their own. The times and angles are from the paper named in docs/READY.md.
import * as THREE from "three";
import type { Person } from "./person.js";
import { read, solve } from "./ride.js";
import { clamp, natural, newPose, smooth, Track, vec } from "./score.js";
type V = THREE.Vector3;
/** Wrist from the shoulder, in arms' lengths: out to its own side, up, forward. A run throws the arm opposite the leading knee the higher; on the spot both go right up. */
const SPOT = { back: [0.30, -0.80, -0.46], up: [0.26, 0.80, 0.42], other: [0.26, 0.78, 0.44] }, RUN = { back: [0.34, -0.74, -0.44], up: [0.26, 0.46, 0.64], other: [0.36, 0.08, 0.64] }, OUT = [0.66, -0.10, 0.36], DOWN = [0.42, -0.60, 0.42];
const UP = vec(0, 1), FORE = vec(0, 0, 1), Q = new THREE.Quaternion(), T = new THREE.Quaternion(), A = vec(), B = vec(), C = vec(), D = vec(), N = vec();
export class Leap {
  private track: [Track, Track] | null = null; /** When they set about it. */ private from = 0; private readonly o = newPose(); private readonly n: number[] = [];
  private write(lead: number, lasts: number, spot: boolean): void {
    const S = spot ? SPOT : RUN, top = spot ? 0.03 : 0.05; this.track = [0, 1].map((k) => new Track().key(-0.17, S.back).key(top, k === lead ? S.other : S.up).key(Math.max(top + 0.12, lasts * 0.72), OUT).key(lasts + 0.05, DOWN).key(lasts + 0.30, [0.32, -0.86, 0.16])) as [Track, Track]; }
  /** After the walk has posed them, and before anything in the hands is laid in them. */
  step(p: Person): void {
    const j = p.walker.jumping, f = p.climb?.fit; if (!f) return; if (!j) this.track = null; else if (!this.track) { this.write(j.lead, j.lasts, j.spot); this.from = Math.max(j.since, -0.42); }
    const want = j ? smooth(j.since, this.from, this.from + (j.spot ? 0.22 : 0.16)) * (1 - smooth(j.since, j.lasts + 0.06, j.lasts + 0.28)) : 0; if (!j || want < 0.002) return;
    const o = this.o; Q.setFromAxisAngle(UP, p.yaw);
    /* A shoulder goes up after its arm. */ for (const k of [0, 1]) { const c = k ? 9 : 5, up = this.track![k]!.at(j.since, this.n)[1]!; p.Q[c]!.multiply(T.setFromAxisAngle(FORE, (k ? -1 : 1) * 0.36 * want * smooth(up, -0.1, 0.6))); p.J[c + 1]!.copy(f.at[c + 1]!).sub(f.at[c]!).applyQuaternion(p.Q[c]!).add(p.J[c]!); }
    read(f, p.J, p.Q, o); for (const k of [0, 1]) { const s = k ? -1 : 1, h = o.hand[k]!, a = this.track![k]!.at(j.since, this.n), arm = f.upper[k]! + f.fore[k]!, root = p.J[k ? 10 : 6]!, d = D.copy(h.p).sub(root).normalize(), own = natural(d, false, k, o.back[2]!, N), turn = Math.atan2(B.crossVectors(own, h.pole).dot(d), own.dot(h.pole)) * (1 - want); mix(h.p, A.set(s * a[0]!, a[1]!, a[2]!).multiplyScalar(arm).applyQuaternion(Q).add(root), root, want); /* The elbow goes round with it, and never flips over. */ d.copy(h.p).sub(root).normalize(); natural(d, false, k, o.back[2]!, h.pole).applyAxisAngle(d, turn); }
    solve(f, o, p.J, p.Q, 0, want); }
}
/** Round the shoulder, not through it. */
function mix(p: V, to: V, root: V, w: number): void { const x = B.copy(p).sub(root), y = C.copy(to).sub(root), lx = x.length(), ly = y.length(); p.copy(x.multiplyScalar(1 / Math.max(1e-4, lx)).lerp(y.multiplyScalar(1 / Math.max(1e-4, ly)), clamp(w, 0, 1)).normalize().multiplyScalar(lx + (ly - lx) * w)).add(root); }
