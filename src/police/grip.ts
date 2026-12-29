// Hands that shut on round things: a grip, a wrist, an upper arm. The hand is put where its palm touches, and each finger closes
// until its own skin meets the thing (arms/fingers.ts), once for each hand and thickness.
import * as THREE from "three";
import { clench, fist, grasp, handsOf, type Fist } from "../arms/fingers.js";
import type { Person } from "../town/person.js";
import { hand, type Build, type Limb } from "../town/ride.js";
type V = THREE.Vector3; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), OPEN = fist(), AT = Array.from({ length: 15 }, () => new THREE.Matrix4());
/** The skin of a palm gives this much. */ const GIVES = 0.004; /** What is held lies toward the fingers from the middle of the palm, the further the thicker it is: the thumb needs room behind it. */ const ahead = (thick: number): number => 0.008 + 0.4 * thick;
/**
 * A hand `k` round something that runs through `on` along `axis`, `thick` from its middle to its skin, with the palm on the side `side`. Of the
 * two ways the fingers can go round it, the one nearer `way`.
 */
export function round(p: Person, f: Build, k: number, on: V, axis: V, side: V, thick: number, way: V, out: Limb): Limb {
  const h = handsOf(p.body)[k as 0 | 1], out_ = A.copy(side).addScaledVector(axis, -side.dot(axis) / axis.lengthSq()).normalize(), along = B.copy(axis).cross(out_).normalize(); if (along.dot(way) < 0) along.negate();
  hand(f, k, along.clone(), out_.clone().negate(), out.q); out.p.copy(on).addScaledVector(out_, thick - GIVES).sub(C.copy(h.centre).addScaledVector(h.along, ahead(thick)).sub(h.wrist).applyQuaternion(out.q)); return out;
}
/** Only the thumb's three joints, as `clench` does all. */
const T1 = new THREE.Matrix4(), T2 = new THREE.Quaternion(), T3 = new THREE.Quaternion(); function thumb(h: ReturnType<typeof handsOf>[0], p: Fist, out: THREE.Matrix4[]): void { for (let j = 0; j < 3; j++) { const a = h.joint[j]!, m = out[j]!; T2.setFromAxisAngle(h.hinge[j]!, p.bend[j]!); if (!j) T2.premultiply(T3.setFromAxisAngle(h.along, p.spread[0]!)); m.makeRotationFromQuaternion(T2); B.copy(a).applyQuaternion(T2); m.setPosition(a.x - B.x, a.y - B.y, a.z - B.z); if (j) m.premultiply(T1.copy(out[j - 1]!)); } }
/** Where the middle of what a hand is shut on is, the body at rest: the same place that `shut` closes the fingers about. */
export function inPalm(p: Person, k: number, thick: number, out: V): V { const h = handsOf(p.body)[k as 0 | 1]; return out.copy(h.centre).addScaledVector(h.along, ahead(thick)).addScaledVector(h.palm, thick - GIVES); }
const kept = new WeakMap<object, Map<string, Fist>>();
/** The fingers for that. `most`: how far each may close, the thumb first. */
export function shut(p: Person, k: number, thick: number, most: readonly number[] = [1, 1, 1, 1, 1], /** Where the middle of it is from the wrist, along the hand and out of the palm, if the hand is not laid on it by `round`. */ held?: { along: number; deep: number }): Fist {
  let l = kept.get(p.body); if (!l) kept.set(p.body, (l = new Map())); const key = `${k} ${thick} ${most.join()}`; let f = l.get(key); if (f) return f; const h = handsOf(p.body)[k as 0 | 1], mid = held ? h.wrist.clone().addScaledVector(h.along, held.along).addScaledVector(h.palm, held.deep) : h.centre.clone().addScaledVector(h.along, ahead(thick)).addScaledVector(h.palm, thick - GIVES), q = new THREE.Vector3();
  const gap = (x: V): number => { q.copy(x).sub(mid); return q.addScaledVector(h.across, -q.dot(h.across)).length() - thick; };
  // A thumb goes round the other way, and does not close on one hinge as a finger does: of all it can do, what lays it on the thing, clear of the first finger, and does not leave it sticking out beside the hand. Looked for once.
  f = grasp(h, gap, most, [0, 0, 0, 0, 0]); clench(h, f, AT); const near = [3, 4, 5].map((j) => (j === 5 ? h.tip[1]! : h.joint[j + 1]!).clone().applyMatrix4(AT[j]!)), t = fist(); let best = Infinity; const kept_ = [0, 0, 0, 0];
  for (let s = -8; s <= 8; s++) for (let a = -4; a <= 6; a++) for (let b = -1; b <= 5; b++) for (let c = 0; c <= 5; c++) {
    t.spread[0] = s * 0.15; t.bend[0] = a * 0.12; t.bend[1] = b * 0.15; t.bend[2] = c * 0.17; thumb(h, t, AT); let miss = (s * s * 0.0225 + a * a * 0.0144 + b * b * 0.0225 + c * c * 0.015) * 0.004; for (const j of [1, 2]) for (const x of h.pads[j]!) miss += Math.max(0, -gap(A.copy(x).applyMatrix4(AT[j]!))) * 1.5; if (miss > best) continue;
    const tip = C.copy(h.tip[0]!).applyMatrix4(AT[2]!), knuckle = B.copy(h.joint[2]!).applyMatrix4(AT[1]!); miss += Math.abs(gap(tip) - 0.008) + 0.5 * Math.abs(gap(knuckle) - 0.010) + Math.abs(A.copy(tip).sub(h.centre).dot(h.across) - 0.018) * 0.45 + Math.max(0, 0.012 - A.dot(h.palm)) + Math.max(0, 0.014 - A.copy(knuckle).sub(h.centre).dot(h.across)); for (const n of near) miss += Math.max(0, 0.021 - tip.distanceTo(n)) + Math.max(0, 0.021 - knuckle.distanceTo(n)); if (miss < best) { best = miss; [kept_[0], kept_[1], kept_[2], kept_[3]] = [t.spread[0]!, t.bend[0]!, t.bend[1]!, t.bend[2]!]; }
  } f.spread[0] = kept_[0]!; for (let i = 0; i < 3; i++) f.bend[i] = kept_[i + 1]! * most[0]!;
  l.set(key, f); return f;
}
const NOW = fist();
/** Fingers part of the way from one shape to another. Nothing at all is a hand at rest. */
export function fingers(p: Person, k: number, a: Fist | null, b: Fist | null, u: number): void { const x = a ?? OPEN, y = b ?? OPEN; for (let i = 0; i < 15; i++) NOW.bend[i] = x.bend[i]! + (y.bend[i]! - x.bend[i]!) * u; for (let i = 0; i < 5; i++) NOW.spread[i] = x.spread[i]! + (y.spread[i]! - x.spread[i]!) * u; clench(handsOf(p.body)[k as 0 | 1], NOW, AT); for (let i = 0; i < 15; i++) p.fingers[k * 15 + i]!.copy(AT[i]!); }
/** Back to rest: whoever lets go of something does this once. */ export function loosen(p: Person): void { for (const m of p.fingers) m.identity(); }
/** A hand not doing anything much, a little shut. */ export const slack = (u: number): Fist => { const f = fist(); for (let i = 0; i < 15; i++) f.bend[i] = [0.5, 0.75, 0.95, 0.62, 1.36, 0.95][i < 3 ? i : 3 + (i % 3)]! * u; return f; };
