// Getting up from a bench, and finding the way back to the pavement from it. A body gets its weight over its feet first:
// feet drawn in, back tipped forward, then up off the seat with the hands on the thighs, and straight into a first step.
import * as THREE from "three";
import type { BodyHead } from "./person.js";
import { seated, type Seat } from "./sitters.js";
import { Solids } from "./solids.js";
import type { Town } from "./town.js";
type T3 = [number, number, number];
/** How many shapes it is, and how long it takes when startled and when only disturbed, seconds. */
export const RISE = 24, UP = [0.95, 1.35] as const;
const DOWN = new THREE.Vector3(0, -1, 0), V = new THREE.Vector3(), D = new THREE.Vector3();

/** Their bones on the way from `rest`, a way of sitting, to `end`, the walk as the feet pass; and how far in front of the seat's middle they then are. */
export function rising(body: { head: BodyHead }, rest: Seat, end: ArrayLike<number>[]): { bones: Float32Array[][]; ahead: number } {
  const S = body.head.skeleton, thigh = Math.abs(S[14]!.at[1]! - S[13]!.at[1]!), tall = S[13]!.at[1]!, h = rest.hip[1], F = -(thigh - 0.07), w = Math.min(0.12, Math.abs(rest.foot[1][0])), foot: Seat["foot"] = [[-w, 0.085, F], [w, 0.085, F - 0.02]], flat: Seat["palms"] = [[[0.25, -0.35, -0.9], [0.9, 0.1, 0.2]], [[-0.25, -0.35, -0.9], [-0.9, 0.1, 0.2]]];
  const keys: { at: number; seat: Seat }[] = [{ at: 0, seat: rest },
    { at: 0.36, seat: { hip: [0, h + 0.015, -0.03], lean: -0.62, hand: [[-0.13, h + 0.1, -0.37], [0.13, h + 0.1, -0.38]], palms: flat, foot, toes: 0, look: [0, -0.1] } },
    { at: 0.62, seat: { hip: [0, h + (tall - h) * 0.42, F + 0.13], lean: -0.52, hand: [[-0.15, h + 0.21, F - 0.06], [0.15, h + 0.21, F - 0.06]], palms: flat, foot, toes: 0, look: [0, -0.05] } },
    { at: 1, seat: { hip: [0, tall * 0.985, F + 0.01], lean: -0.06, hand: [[-0.23, tall - 0.07, F - 0.03], [0.23, tall - 0.07, F - 0.03]], palms: [[[0.05, -1, -0.1], [0.3, 0, -1]], [[-0.05, -1, -0.1], [-0.3, 0, -1]]], foot, toes: 0, look: [0, 0] } }];
  // One smooth line through the four, for every number in them.
  const through = (u: number, of: (s: Seat) => number): number => { const y = keys.map((k) => of(k.seat)), x = keys.map((k) => k.at), i = u < x[1]! ? 0 : u < x[2]! ? 1 : 2, slope = (k: number): number => (k <= 0 || k >= 3 ? 0 : (y[k + 1]! - y[k - 1]!) / (x[k + 1]! - x[k - 1]!)), l = x[i + 1]! - x[i]!, t = (u - x[i]!) / l; return y[i]! * (1 + 2 * t) * (1 - t) ** 2 + slope(i) * l * t * (1 - t) ** 2 + y[i + 1]! * t * t * (3 - 2 * t) + slope(i + 1) * l * t * t * (t - 1); };
  const three = (u: number, of: (s: Seat) => ArrayLike<number>): T3 => [0, 1, 2].map((c) => through(u, (s) => of(s)[c]!)) as T3, both = <T>(f: (k: 0 | 1) => T): [T, T] => [f(0), f(1)];
  const about = new THREE.Matrix4().makeRotationY(Math.PI), a = new THREE.Matrix4(), b = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), ankle = (k: number): number => p.fromArray(S[k]!.at).applyMatrix4(a.fromArray(end[k]!)).z, ahead = -F + 0.01 - (ankle(15) + ankle(18)) / 2, bones: Float32Array[][] = [];
  for (let n = 0; n < RISE; n++) {
    const u = (n + 1) / RISE, step = Math.sin(Math.PI * Math.min(1, u / 0.36)) * 0.03, B = seated(body, { hip: three(u, (s) => s.hip), lean: through(u, (s) => s.lean), hand: both((k) => three(u, (s) => s.hand[k])), palms: both((k) => both((j) => three(u, (s) => s.palms![k][j]))), foot: both((k) => { const f = three(u, (s) => s.foot[k]); f[1] += step * (k ? 0.6 : 1); return f; }), toes: through(u, (s) => s.toes ?? 0), look: [through(u, (s) => s.look?.[0] ?? 0), through(u, (s) => s.look?.[1] ?? 0)] }), on = THREE.MathUtils.smoothstep(u, 0.5, 1);
    bones.push(B.map((m, i) => { m.premultiply(about); if (!on) return Float32Array.from(m.elements); const J = S[i]!.at; b.fromArray(end[i]!); b.elements[14]! += ahead; p.fromArray(J).applyMatrix4(m).lerp(q.fromArray(J).applyMatrix4(b), on); Q.setFromRotationMatrix(m).slerp(R.setFromRotationMatrix(b), on); return Float32Array.from(a.makeRotationFromQuaternion(Q).setPosition(p).multiply(b.makeTranslation(-J[0]!, -J[1]!, -J[2]!)).elements); }));
  }
  return { bones, ahead };
}

/** Whether somebody at `at` can walk so far that way: no wall, nothing standing there, and ground all along that a foot takes in its stride. What they already stand against does not count, so long as they get no nearer to it. */
export function clear(town: Town, at: THREE.Vector3, dx: number, dz: number, far: number): boolean {
  D.set(dx, 0, dz); for (const h of [0.45, 1.1]) { const w = town.wall(V.set(at.x, at.y + h, at.z), D, far + 0.3); if (w !== null && w < far + 0.28) return false; }
  const was = new Map(town.solids.near(at.x, at.z, 1).map((s) => [s, Solids.gap(s, at.x, at.z)] as const)); let y = at.y;
  for (let k = 0.3; k < far + 0.29; k += 0.3) { const d = Math.min(k, far), x = at.x + dx * d, z = at.z + dz * d; for (const s of town.solids.near(x, z, 0.8)) if (s.top > y + 0.25 && s.y < y + 1.6 && Solids.gap(s, x, z) < Math.min(0.24, (was.get(s) ?? 9) - 0.005)) return false; const g = town.cast(V.set(x, y + 0.6, z), DOWN, 1.1); if (!g || Math.abs(g.distance - 0.6) > 0.24) return false; y += 0.6 - g.distance; }
  return true;
}
/** With no pavement in reach: of a dozen ways, the clearest that leads away from it. */
export function away(town: Town, at: THREE.Vector3, from: THREE.Vector3, yaw: number): { x: number; z: number } | null {
  const fx = at.x - from.x, fz = at.z - from.z, l = Math.hypot(fx, fz) || 1; let best: { x: number; z: number } | null = null, most = -9;
  for (let k = 0; k < 12; k++) { const a = yaw + (k * Math.PI) / 6, x = Math.sin(a), z = Math.cos(a), far = [4, 2, 0.8].find((d) => clear(town, at, x, z, d)); if (!far) continue; const s = (x * fx + z * fz) / l + far * 0.3 + Math.cos(a - yaw) * 0.35; if (s > most) { most = s; best = { x: at.x + x * far, z: at.z + z * far }; } } return best;
}
