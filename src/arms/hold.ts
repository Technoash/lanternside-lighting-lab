// Where a hand is when it holds something: the hold says where the palm goes and which way it lies, the fingers find the rest.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { clench, fist, grasp, nameOf, reachTo, wrapped, type Fist, type Hand } from "./fingers.js";
import { HOLDS } from "./holds.baked.js";
import type { Model } from "./model.js";
/** The hand bone's matrix, carrying the body at rest to the weapon's own place (metres), and the fingers. */
export interface Held { hand: THREE.Matrix4; fist: Fist; on: string; /** The first finger along the frame, its three joints. */ ready?: number[] }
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
const under = new WeakMap<object, WeakMap<Hand, (q: THREE.Vector3) => number>>();
/** The weapon, and whichever hand is on it first. */
export function gapFor(m: Model, name: string, other?: Hand): (q: THREE.Vector3) => number { const a = gapOf(m), o = m.holds[name]!.over; if (!o || !other || !m.holds[o]) return a; const first = m.holds[o]!; let l = under.get(first); if (!l) under.set(first, (l = new WeakMap())); let b = l.get(other)!; if (!b) l.set(other, (b = rods(other, holdOn(other, m, o)))); return (q) => Math.min(a(q), b(q)); }
/** A hand laid somewhere: from the body at rest to where the middle of its palm is at `at` (millimetres), its fingers along and its palm facing as said. */
export function lie(h: Hand, s: { at: readonly number[]; along: readonly number[]; palm: readonly number[] }): THREE.Matrix4 {
  const along = new THREE.Vector3(...(s.along as [number, number, number])).normalize(), palm = new THREE.Vector3(...(s.palm as [number, number, number])); palm.addScaledVector(along, -palm.dot(along)).normalize(); const basis = (a: THREE.Vector3, p: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeBasis(a, p, a.clone().cross(p)), turn = basis(along, palm).multiply(basis(h.along, h.palm).transpose()), c = h.centre.clone().applyMatrix4(turn);
  return turn.setPosition(s.at[0]! * 0.001 - c.x, s.at[1]! * 0.001 - c.y, s.at[2]! * 0.001 - c.z);
}
// Worked out beforehand (scripts/holds.ts, BAKE=1), as feeling for a weapon with every finger takes a tenth of a second or more: whole numbers of two bytes, ten thousandths of a metre or a radian.
// The hand's turn and place, fifteen bends, five spreads, the thumb's lift, whether the first finger has a place to wait, and that.
const FINE = 10000; export const keyOf = (h: Hand, m: Model, name: string): string => `${nameOf(h)},${m.name},${name}`;
export function pack(g: Held): string { const q = new THREE.Quaternion(), p = new THREE.Vector3(); g.hand.decompose(p, q, new THREE.Vector3()); const n = [...q.toArray(), ...p.toArray(), ...g.fist.bend, ...g.fist.spread, g.fist.lift ?? 0, g.ready ? 1 : 0, ...(g.ready ?? [0, 0, 0])]; return btoa(String.fromCharCode(...n.flatMap((v) => { const w = Math.round((v as number) * FINE); if (Math.abs(w) > 32767) throw new Error("too far"); return [w & 255, (w >> 8) & 255]; }))); }
function known(h: Hand, m: Model, name: string): Held | null {
  const b = HOLDS[keyOf(h, m, name)]; if (!b) return null; const s = atob(b), v = (i: number): number => (((s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8)) << 16) >> 16) / FINE, f = fist(); for (let i = 0; i < 15; i++) f.bend[i] = v(7 + i); for (let i = 0; i < 5; i++) f.spread[i] = v(22 + i); f.lift = v(27);
  return { hand: new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(v(0), v(1), v(2), v(3)).normalize()).setPosition(v(4), v(5), v(6)), fist: f, on: m.holds[name]!.on ?? "body", ...(v(28) > 0.5 && { ready: [v(29), v(30), v(31)] }) };
}
export function holdOn(h: Hand, m: Model, name: string, other?: Hand): Held {
  const kept = known(h, m, name); if (kept) return kept; const s = m.holds[name]!, along = new THREE.Vector3(...s.along).normalize(), palm = new THREE.Vector3(...s.palm); palm.addScaledVector(along, -palm.dot(along)).normalize();
  // From the hand at rest to the hand as it should lie. The third way follows from the two and from which hand it is.
  const basis = (a: THREE.Vector3, p: THREE.Vector3): THREE.Matrix4 => new THREE.Matrix4().makeBasis(a, p, a.clone().cross(p)), turn = basis(along, palm).multiply(basis(h.along, h.palm).transpose()), hand = new THREE.Matrix4(), gapAt = gapFor(m, name, other);
  const at = new THREE.Vector3(...s.at).multiplyScalar(0.001), c = h.centre.clone().applyMatrix4(turn); hand.copy(turn).setPosition(at.x - c.x, at.y - c.y, at.z - c.z); const q = new THREE.Vector3();
  const f = grasp(h, (p) => gapAt(q.copy(p).applyMatrix4(hand)), s.most ?? [1, 1, 1, 1, 1], s.spread ?? [0, 0, 0, 0, 0]); if (s.bend) for (const [i, v] of Object.entries(s.bend)) f.bend[Number(i)] = v;
  const back = hand.clone().invert(), end = (p: readonly number[]): THREE.Vector3 => new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(0.001).applyMatrix4(back); for (const i of s.wrap ?? []) wrapped(h, f, i, (p) => gapAt(q.copy(p).applyMatrix4(hand))); for (const [i, p] of Object.entries(s.tips ?? {})) reachTo(h, f, Number(i), end(p));
  let ready: number[] | undefined; if (s.ready) { const g = { bend: f.bend.slice(), spread: f.spread.slice() }; reachTo(h, g, 1, end(s.ready)); ready = [...g.bend.slice(3, 6)]; } return { hand, fist: f, on: s.on ?? "body", ...(ready && { ready }) };
}
