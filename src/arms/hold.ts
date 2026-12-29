// Where a hand is when it holds something: the hold says where the palm goes and which way it lies, the fingers find the rest.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { clench, grasp, type Fist, type Hand } from "./fingers.js";
import type { Model } from "./model.js";
/** The hand bone's matrix, carrying the body at rest to the weapon's own place (metres), and the fingers. */
export interface Held { hand: THREE.Matrix4; fist: Fist; on: string }
const trees = new WeakMap<Model, { bvh: MeshBVH; geometry: THREE.BufferGeometry }>();
/** Everything of a weapon that a finger can meet, as one tree. */
function treeOf(m: Model): { bvh: MeshBVH; geometry: THREE.BufferGeometry } {
  let t = trees.get(m); if (t) return t; const n = m.parts.reduce((s, p) => s + p.geometry.getAttribute("position").count, 0), pos = new Float32Array(n * 3); let o = 0; for (const p of m.parts) { const a = p.geometry.getAttribute("position").array as Float32Array; pos.set(a, o); o += a.length; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1)); trees.set(m, (t = { geometry: g, bvh: new MeshBVH(g) })); return t;
}
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
/** How far a point (metres, the weapon's own place) is from it, below nought inside. */
export function gapOf(m: Model): (q: THREE.Vector3) => number {
  const tree = treeOf(m), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, P = tree.geometry.getAttribute("position").array as Float32Array;
  return (q: THREE.Vector3): number => { const r = tree.bvh.closestPointToPoint(q, hit as never) as typeof hit | null; if (!r) return 1; const f = tree.geometry.index!.array as Uint32Array, i = f[r.faceIndex * 3]! * 3, j = f[r.faceIndex * 3 + 1]! * 3, k = f[r.faceIndex * 3 + 2]! * 3; A.fromArray(P, i); B.fromArray(P, j).sub(A); C.fromArray(P, k).sub(A); B.cross(C); A.copy(q).sub(r.point); return A.dot(B) < 0 ? -r.distance : r.distance; };
}
/** A hand already there, as rods for its fingers and its palm: the other one lies over them and not in them. */
export function rods(h: Hand, g: Held): (q: THREE.Vector3) => number {
  const at = Array.from({ length: 15 }, () => new THREE.Matrix4()); clench(h, g.fist, at); const put = (p: THREE.Vector3, j: number): THREE.Vector3 => { const q = p.clone(); if (j < 15) q.applyMatrix4(at[j]!); return q.applyMatrix4(g.hand); }, l: [THREE.Vector3, THREE.Vector3, number][] = [];
  for (let f = 0; f < 5; f++) { for (let j = 0; j < 3; j++) { const i = f * 3 + j; l.push([put(h.joint[i]!, i), j === 2 ? put(h.tip[f]!, i).lerp(put(h.joint[i]!, i), 0.3) : put(h.joint[i + 1]!, i), (f ? 0.0086 : 0.0100) - j * 0.0008]); } if (f) l.push([put(h.wrist, 15), put(h.joint[f * 3]!, 15), 0.0125]); }
  const d = new THREE.Vector3(), e = new THREE.Vector3(); return (q) => { let best = 1; for (const [a, b, r] of l) { d.copy(b).sub(a); const t = THREE.MathUtils.clamp(e.copy(q).sub(a).dot(d) / d.lengthSq(), 0, 1); best = Math.min(best, e.addScaledVector(d, -t).length() - r); } return best; };
}
/** The weapon, and whichever hand is on it first. */
export function gapFor(m: Model, name: string, other?: Hand): (q: THREE.Vector3) => number { const a = gapOf(m), o = m.holds[name]!.over; if (!o || !other || !m.holds[o]) return a; const b = rods(other, holdOn(other, m, o)); return (q) => Math.min(a(q), b(q)); }
export function holdOn(h: Hand, m: Model, name: string, other?: Hand): Held {
  const s = m.holds[name]!, along = new THREE.Vector3(...s.along).normalize(), palm = new THREE.Vector3(...s.palm); palm.addScaledVector(along, -palm.dot(along)).normalize();
  // From the hand at rest to the hand as it should lie. The third way follows from the two and from which hand it is.
  const basis = (a: THREE.Vector3, p: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeBasis(a, p, a.clone().cross(p)), turn = basis(along, palm).multiply(basis(h.along, h.palm).transpose()), hand = new THREE.Matrix4(), gapAt = gapFor(m, name, other);
  const at = new THREE.Vector3(...s.at).multiplyScalar(0.001), c = h.centre.clone().applyMatrix4(turn); hand.copy(turn).setPosition(at.x - c.x, at.y - c.y, at.z - c.z); const q = new THREE.Vector3();
  const f = grasp(h, (p) => gapAt(q.copy(p).applyMatrix4(hand)), s.most ?? [1, 1, 1, 1, 1], s.spread ?? [0, 0, 0, 0, 0]); if (s.bend) for (const [i, v] of Object.entries(s.bend)) f.bend[Number(i)] = v; return { hand, fist: f, on: s.on ?? "body" };
}
