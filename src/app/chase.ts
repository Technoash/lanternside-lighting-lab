// The view from behind an aircraft. It is carried round with the nose and never told an angle, so there is no straight up
// or upside down at which it could jump: a loop takes it over the top, and in a roll the aircraft turns in front of it.
import * as THREE from "three";
const F = new THREE.Vector3(), N = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), T = new THREE.Vector3(), R = new THREE.Quaternion(), WAS = new THREE.Quaternion();
const ease = (a: number, b: number, x: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export interface Rides { /** How quickly it swings after the nose, of the way a second. */ quick: number; /** How far it leans over with the aircraft, 0 to 0.45. */ lean: number; /** Hangs level behind something that tips to move, until it tips right over. */ level: boolean }
export class Chase {
  readonly at = new THREE.Quaternion(); private turning = 0;
  /** Looking where the aircraft looks, at once. */
  cut(body: THREE.Quaternion, o: Rides): void { this.nose(body, o); A.set(0, 1, 0); if (Math.abs(N.y) > 0.98) A.set(0, 1, 0).applyQuaternion(body); B.crossVectors(N, A).normalize(); A.crossVectors(B, N); this.at.setFromRotationMatrix(new THREE.Matrix4().makeBasis(B, A, F.copy(N).negate())); this.turning = 0; }
  private nose(body: THREE.Quaternion, o: Rides): void { N.set(0, 0, -1).applyQuaternion(body); if (o.level) { N.y *= 0.25 + 0.75 * N.y * N.y; N.normalize(); } }
  /** `pitching`: how fast the nose comes up, radians a second. */
  step(dt: number, body: THREE.Quaternion, pitching: number, o: Rides): THREE.Quaternion {
    if (!(dt > 0)) return this.at; WAS.copy(this.at); this.nose(body, o); F.set(0, 0, -1).applyQuaternion(this.at); this.turning += (Math.abs(pitching) - this.turning) * (1 - Math.exp(-dt * 2.5));
    const c = Math.max(-1, Math.min(1, F.dot(N))), off = Math.acos(c); if (off > 1e-5) { A.crossVectors(F, N); if (A.lengthSq() < 1e-8) A.set(1, 0, 0).applyQuaternion(this.at); this.at.premultiply(R.setFromAxisAngle(A.normalize(), off * (1 - Math.exp(-dt * o.quick)))); F.set(0, 0, -1).applyQuaternion(this.at); }
    // Which way is up in the picture: mostly the sky's, a little the aircraft's; and in a loop whichever it was, all the way round.
    B.set(0, 1, 0).applyQuaternion(body); T.set(0, 1 - o.lean, 0).addScaledVector(B, o.lean); T.addScaledVector(F, -T.dot(F)); const worth = Math.min(1, T.lengthSq() * 3), loop = ease(0.1, 0.22, this.turning) * Math.max(ease(0.3, 0.6, Math.abs(N.y)), ease(0.3, -0.1, B.y));
    if (worth > 1e-4) { A.set(0, 1, 0).applyQuaternion(this.at); T.normalize(); const by = Math.atan2(B.crossVectors(A, T).dot(F), Math.max(-1, Math.min(1, A.dot(T)))); const most = dt * 1.5; this.at.premultiply(R.setFromAxisAngle(F, Math.max(-most, Math.min(most, by * (1 - Math.exp(-dt * 2.6 * worth * (1 - loop))))))); }
    this.at.normalize(); if (WAS.dot(this.at) < 0) this.at.set(-this.at.x, -this.at.y, -this.at.z, -this.at.w); return this.at;
  }
}
