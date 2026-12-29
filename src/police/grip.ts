// Fingers said outright: part of the way from one shape to another, slack, or back at rest. What a hand is round is asked for elsewhere
// (town/reach.ts): the grip, the tank, a wrist, the lead's loop.
import * as THREE from "three";
import { clench, fist, handsOf, type Fist } from "../arms/fingers.js";
import type { Person } from "../town/person.js";
const OPEN = fist(), AT = Array.from({ length: 15 }, () => new THREE.Matrix4());
const NOW = fist();
/** Fingers part of the way from one shape to another. Nothing at all is a hand at rest. */
export function fingers(p: Person, k: number, a: Fist | null, b: Fist | null, u: number): void { const x = a ?? OPEN, y = b ?? OPEN; for (let i = 0; i < 15; i++) NOW.bend[i] = x.bend[i]! + (y.bend[i]! - x.bend[i]!) * u; for (let i = 0; i < 5; i++) NOW.spread[i] = x.spread[i]! + (y.spread[i]! - x.spread[i]!) * u; clench(handsOf(p.body)[k as 0 | 1], NOW, AT); for (let i = 0; i < 15; i++) p.fingers[k * 15 + i]!.copy(AT[i]!); }
/** Back to rest: whoever lets go of something does this once. */ export function loosen(p: Person): void { for (const m of p.fingers) m.identity(); }
/** A hand not doing anything much, a little shut. */ export const slack = (u: number): Fist => { const f = fist(); for (let i = 0; i < 15; i++) f.bend[i] = [0.5, 0.75, 0.95, 0.62, 1.36, 0.95][i < 3 ? i : 3 + (i % 3)]! * u; return f; };
