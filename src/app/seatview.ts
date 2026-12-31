// Where the camera of somebody who sits in a car stands: never with a pole or a pane right before it. Worked out in the
// car's own space, against what of it is in somebody's way (its poles, its screens, its walls).
import * as THREE from "three";
import type { MeshBVH } from "three-mesh-bvh";

/** Nothing stands nearer before the camera than this, anywhere in the picture. */ export const BARE = 0.6;
/** Half the picture's width and height, radians, a little over what the lens takes in. */ const WIDE = 0.82, HIGH = 0.5, /** A pole is as wide as this at that distance: none falls between two looks. */ FINE = 0.05;
const RAY = new THREE.Ray(), AHEAD = new THREE.Vector3(), RIGHT = new THREE.Vector3(), UP = new THREE.Vector3(), P = new THREE.Vector3();
const near = (car: MeshBVH, from: THREE.Vector3, way: THREE.Vector3, far: number): boolean => { RAY.origin.copy(from); RAY.direction.copy(way).normalize(); const h = car.raycastFirst(RAY, THREE.DoubleSide); return h !== null && h.distance < far; };
/** How many of the looks across a picture meet something too near: a fine row across its middle, which no upright slips through, and a coarse one above and below. */
export function crowded(car: MeshBVH, from: THREE.Vector3, ahead: THREE.Vector3): number {
  AHEAD.copy(ahead).normalize(); RIGHT.crossVectors(AHEAD, UP.set(0, 1, 0)).normalize(); UP.crossVectors(RIGHT, AHEAD); let n = 0; const d = new THREE.Vector3();
  for (const [v, step] of [[0, FINE], [HIGH, FINE * 4], [-HIGH, FINE * 4]] as const) for (let a = -WIDE; a <= WIDE + 1e-6; a += step) if (near(car, from, d.copy(AHEAD).addScaledVector(RIGHT, Math.tan(a)).addScaledVector(UP, Math.tan(v)), BARE * Math.hypot(1, Math.tan(a)))) n++;
  return n;
}
/** How far forward of where it stands the camera has to go for nothing to be too near: at most `most`, or failing that back (less than nought), as far as the car lets it. Where nowhere is quite bare, where the least is in the way. */
export function forward(car: MeshBVH, from: THREE.Vector3, ahead: THREE.Vector3, most: number): number {
  let best = 0, least = Infinity; const way = ahead.clone().normalize(), at = new THREE.Vector3(), tried = (t: number): boolean => { const n = crowded(car, at.copy(from).addScaledVector(way, t), way); if (n < least) { least = n; best = t; } return n === 0; };
  for (let t = 0; t <= Math.max(0, most) + 1e-6; t += 0.1) if (tried(t)) return best;
  RAY.origin.copy(from); RAY.direction.copy(way).negate(); const h = car.raycastFirst(RAY, THREE.DoubleSide), room = Math.min(1.6, (h ? h.distance : 9) - 0.25); for (let t = 0.1; t <= room; t += 0.1) if (tried(-t)) return best; return best;
}
/** Which way to look at somebody who has just sat down, as an angle from the way they face: from across the car and to one side, wherever most of the room is bare. */
export function sidelong(car: MeshBVH, head: THREE.Vector3, face: number, over = 0.3): number {
  let best = 0, most = -Infinity; const ahead = new THREE.Vector3(), at = new THREE.Vector3(), back = new THREE.Vector3();
  for (const a of [0.75, -0.75, 0.55, -0.55, 0.95, -0.95, 0.35, -0.35, 0]) { const yaw = face + a; back.set(Math.sin(yaw), 0.1, Math.cos(yaw)).normalize(); at.copy(head).add(P.set(Math.cos(yaw) * over, 0, -Math.sin(yaw) * over)); RAY.origin.copy(at); RAY.direction.copy(back); const h = car.raycastFirst(RAY, THREE.DoubleSide), room = Math.min(2.3, (h ? h.distance : 9) - 0.25); if (room < 0.8) continue; at.addScaledVector(back, room); const score = room - crowded(car, at, ahead.copy(back).negate()) - Math.abs(Math.abs(a) - 0.75) * 0.5; if (score > most + 1e-6) { most = score; best = a; } }
  return best;
}
