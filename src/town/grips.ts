// The few ways a hand takes hold of something. Each is said once: where in the palm the thing lies, how far askew, and what the thumb
// does; then it is fitted to this hand and this thickness, finger by finger, until the skin touches. What is held never comes into it
// otherwise: whoever holds says where the thing is, which way it runs and how thick it is (Held, in reach.ts).
import * as THREE from "three";
import { BAKED } from "./grips.baked.js";
import { fist, laid, nameOf, wrapped, type Fist, type Hand } from "../arms/fingers.js";
type V = THREE.Vector3;
export interface Grasp { name: string; /** How far up the hand from the wrist its middle lies, as a share of the way to the middle knuckle. */ up: number; /** The thumb along it, round it over the first finger, lying beside the hand, or on the near edge of something flat. */ thumb: "along" | "round" | "beside" | "edge"; /** Half how thick something flat is, metres; `r` is then half its width. */ flat?: number; /** How far askew it may lie in the hand, radians: nearer the fingers' ends at the first finger. */ /** How near the palm comes, metres: less than nought and its flesh gives. A bar in shut fingers is held off by the folds at their roots. */ firm: number; lean: [number, number] }
export const GRASPS = {
  /** The rim of a steering wheel: across the roots of the fingers, thumb up along it. */ wheel: { name: "wheel", up: 0.90, thumb: "along", firm: -0.0012, lean: [0.24, 0.60] },
  /** A handlebar, a shaft. */ bar: { name: "bar", up: 0.82, thumb: "round", firm: 0.0014, lean: [0, 0.35] },
  /** A handful of cloth, gathered: its axis is the way the folds run, to the thumb. `open` 1 to 0 as it shuts on it. */ cloth: { name: "cloth", up: 0.84, thumb: "round", firm: 0.0014, lean: [-0.1, 0.4] },
  /** Laid down on something broad: a thigh, a tank. */ lay: { name: "lay", up: 0.80, thumb: "beside", firm: -0.0012, lean: [-0.45, 0.85] },
  /** A phone: its back across the roots of the fingers, their ends on one long edge and the thumb on the other. */ slab: { name: "slab", up: 0.86, thumb: "edge", firm: -0.0008, lean: [0.2, 1.0], flat: 0.0045 },
} satisfies Record<string, Grasp>;
/** Everything that is held in the game, by grasp, half its thickness, and its ring: fitted beforehand by scripts/grips.ts (BAKE=1), since fitting takes far longer than a frame. Something new goes here. */
export const USES: readonly (readonly [string, keyof typeof GRASPS, number, number])[] = [["rim", "wheel", 0.014, 0.180], ["lap", "lay", 0.4, 0], ["handlebar", "bar", 0.0155, 0], ["cloth", "cloth", 0.012, 0], ["motorbike", "bar", 0.0168, 0], ["paddle", "bar", 0.0145, 0], ["paddle top", "bar", 0.019, 0], ["stick", "bar", 0.021, 0], ["throttle", "bar", 0.022, 0], ["hand", "bar", 0.027, 0], ["cuff", "bar", 0.043, 0], ["forearm", "bar", 0.034, 0], ["arm", "bar", 0.052, 0], ["lead", "bar", 0.0045, 0], ["cup", "bar", 0.038, 0], ["phone", "slab", 0.036, 0], ["bag", "bar", 0.007, 0], ["door", "bar", 0.0095, 0]];
/** A grasp fitted to one hand. */ export interface Fitted { /** From the wrist to the thing's middle, in the body at rest. */ centre: V; fist: Fist }
/** Fitted at a few leanings, and for a ring at a few places round its rim as well, to go between: `at[lean][spin]`. */ export interface Fits { lean: [number, number]; spin: [number, number]; at: Fitted[][] }
/** How far round the rim of a ring a palm may lie: nought faces the ring's middle; more faces the way the fingers point. */ export const RIM: [number, number] = [-0.8, 0.8];
/** How far a point (the body at rest) is from the thing, given where its middle is in the hand: a bar, or a ring of radius `ring` whose own middle is `spin` round from where the palm faces. */
export function gapOf(h: Hand, centre: V, lean: number, r: number, ring = 0, spin = 0, flat = 0): (p: V) => number {
  const c = h.wrist.clone().add(centre), T = h.across.clone().multiplyScalar(Math.cos(lean)).addScaledVector(h.along, Math.sin(lean)), F = h.along.clone().multiplyScalar(Math.cos(lean)).addScaledVector(h.across, -Math.sin(lean)), P = h.palm, d = new THREE.Vector3(), cs = Math.cos(spin), sn = Math.sin(spin);
  return (p) => { d.copy(p).sub(c); const t = d.dot(T), f0 = d.dot(F), n0 = d.dot(P); if (flat) { const x = Math.abs(f0) - r + 0.004, y = Math.abs(n0) - flat + 0.004; return Math.hypot(Math.max(0, x), Math.max(0, y)) + Math.min(0, Math.max(x, y)) - 0.004; } if (!ring) return Math.hypot(f0, n0) - r; const n = n0 * cs - f0 * sn, f = f0 * cs + n0 * sn; return Math.hypot(Math.hypot(t, ring - n) - ring, f) - r; };
}
/** How many leanings are fitted: a plain bar costs little, and between two that are far apart a finger cuts in. */ const rows = (ring: number): number => (ring ? 5 : 9);
const kept = new WeakMap<Hand, Map<string, Fits>>();
/** This grasp in this hand. */
export function fitted(h: Hand, g: Grasp, r: number, ring = 0): Fits {
  let m = kept.get(h); if (!m) kept.set(h, (m = new Map())); const key = `${g.name},${r.toFixed(4)},${ring}`; let out = m.get(key); if (out) return out; if ((out = known(h, g, ring, key))) { m.set(key, out); return out; } const long = h.joint[6]!.clone().sub(h.wrist).dot(h.along), span = (a: [number, number], n: number): number[] => Array.from({ length: n }, (_, i) => a[0] + ((a[1] - a[0]) * i) / Math.max(1, n - 1));
  const leans = span(g.lean, rows(ring)), spins = ring ? span(RIM, 5) : [0], at: Fitted[][] = leans.map(() => []);
  const one = (i: number, j: number, near?: Fitted): Fitted => {
    const lean = leans[i]!, spin = spins[j]!, F = fist(), centre = h.along.clone().multiplyScalar(long * g.up); const t = g.flat ?? r; let lo = Math.max(0, t - 0.02), hi = t + 0.06;
    // As deep in the hand as the palm lets it: the palm at rest is hollow, so it is felt for, not looked up. Flesh gives a little.
    for (let n = 0; n < 14; n++) { const mid = (lo + hi) / 2, gap = gapOf(h, centre.clone().addScaledVector(h.palm, mid), lean, r, ring, spin, g.flat); if (h.palmSkin.some((p) => gap(p) < g.firm)) lo = mid; else hi = mid; }
    centre.addScaledVector(h.palm, hi); const gap = gapOf(h, centre, lean, r, ring, spin, g.flat); /* The middle finger first, and its neighbours by it. */ for (const f of [2, 1, 3, 4]) wrapped(h, F, f, gap, near?.fist);
    const c = h.wrist.clone().add(centre), T = h.across.clone().multiplyScalar(Math.cos(lean)).addScaledVector(h.along, Math.sin(lean)), goal = g.thumb === "beside" ? h.tip[0]!.clone().addScaledVector(h.across, -0.012) : g.thumb === "edge" ? c.addScaledVector(T, 0.034).addScaledVector(h.along, -(r + 0.007)).addScaledVector(h.palm, 0.004) : g.thumb === "along" ? c.addScaledVector(T, 0.052).addScaledVector(h.palm, (r + 0.006) * 0.75).addScaledVector(h.along, -(r + 0.006) * 0.65) : c.addScaledVector(T, 0.022).addScaledVector(h.palm, r + 0.012).addScaledVector(h.along, 0.004); laid(h, F, goal, gap, near?.fist); return (at[i]![j] = { centre, fist: F });
  };
  // From the middle outward, each from its neighbour: a way of holding halfway between two that differ would hold nothing.
  const mid = spins.length >> 1, from = leans.length >> 1; one(from, mid); for (let d = 1; d <= from; d++) { one(from - d, mid, at[from - d + 1]![mid]); one(from + d, mid, at[from + d - 1]![mid]); } for (let i = 0; i < leans.length; i++) for (let d = 1; d <= mid; d++) { one(i, mid - d, at[i]![mid - d + 1]); one(i, mid + d, at[i]![mid + d - 1]); }
  out = { lean: g.lean, spin: ring ? RIM : [0, 0], at }; m.set(key, out); return out;
}
// Kept as whole numbers: two bytes each, metres and radians by ten thousandths; three for the middle, fifteen bends, five spreads and the thumb's lift for each place.
const ONE = 24, FINE = 10000, name = (h: Hand, key: string): string => `${nameOf(h)},${key}`;
function known(h: Hand, g: Grasp, ring: number, key: string): Fits | undefined {
  const b = BAKED[name(h, key)]; if (!b) return undefined; const s = atob(b), n = new Int16Array(s.length / 2), row = ring ? 5 : 1; for (let i = 0; i < n.length; i++) n[i] = s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8);
  return { lean: g.lean, spin: ring ? RIM : [0, 0], at: Array.from({ length: rows(ring) }, (_, i) => Array.from({ length: row }, (_, j) => { const o = (i * row + j) * ONE, v = (k: number): number => n[o + k]! / FINE, F = fist(); for (let q = 0; q < 15; q++) F.bend[q] = v(3 + q); for (let q = 0; q < 5; q++) F.spread[q] = v(18 + q); F.lift = v(23); return { centre: new THREE.Vector3(v(0), v(1), v(2)), fist: F }; })) };
}
/** For the script that writes them: this hand's name for it, and the numbers. */
export function bake(h: Hand, g: Grasp, r: number, ring: number): [string, string] {
  const f = fitted(h, g, r, ring), n: number[] = []; for (const row of f.at) for (const x of row) n.push(...x.centre.toArray(), ...x.fist.bend, ...x.fist.spread, x.fist.lift ?? 0); return [name(h, `${g.name},${r.toFixed(4)},${ring}`), btoa(String.fromCharCode(...n.flatMap((v) => { const w = Math.round(v * FINE); if (Math.abs(w) > 32767) throw new Error("too far"); return [w & 255, (w >> 8) & 255]; })))];
}
const place = (v: number, s: [number, number], n: number): [number, number] => { if (n < 2) return [0, 0]; const x = Math.min(1, Math.max(0, (v - s[0]) / (s[1] - s[0]))) * (n - 1), i = Math.min(n - 2, Math.floor(x)); return [i, x - i]; };
/** Where the thing's middle is in the hand, between those that were fitted; and the fingers, if they are asked for. */
export function between(l: Fits, lean: number, spin: number, centre: V, shut?: Fist): void {
  const [i, u] = place(lean, l.lean, l.at.length), [j, w] = place(spin, l.spin, l.at[0]!.length); centre.set(0, 0, 0); if (shut) { shut.bend.fill(0); shut.spread.fill(0); shut.lift = 0; }
  for (const [a, b, s] of [[i, j, (1 - u) * (1 - w)], [i + 1, j, u * (1 - w)], [i, j + 1, (1 - u) * w], [i + 1, j + 1, u * w]] as const) { if (s <= 0) continue; const f = l.at[a]![b]!; centre.addScaledVector(f.centre, s); if (shut) { for (let q = 0; q < 15; q++) shut.bend[q]! += f.fist.bend[q]! * s; for (let q = 0; q < 5; q++) shut.spread[q]! += f.fist.spread[q]! * s; shut.lift! += (f.fist.lift ?? 0) * s; } }
}
