// Who sits in them. The pilot whose eyes the camera borrows has a head of its own joint, so it can be left out from there.
import { type Sat, thin, type Thin } from "../town/sitters.js";
import { Joint, type V } from "./build.js";
import { helmet } from "./cabin/helmet.js";
export interface Crew { him: Thin; her: Thin; few: [Thin, Thin] }
let all: Promise<Crew | null> | undefined;
/** Whoever has come so far. */ export let aboard: Crew | null = null;
export const crew = (): Promise<Crew | null> => (all ??= Promise.all([thin("m", "shirt", "sidepart", 1, true), thin("f", "tank", "bun", 1, true), thin("m", "shirt", "sidepart", 0.22), thin("f", "tank", "bun", 0.22)]).then(([him, her, a, b]) => (aboard = { him, her, few: [a, b] }), (e) => { console.warn("nobody to fly it", e); return null; }));
export interface Wear { top: string; legs: string; hair: string; /** On the head: over the ears, or a pilot's helmet. */ head?: "phones" | "helmet"; /** Covered to the neck and the finger ends, in this. */ all?: string }
/** Seats somebody. What is above the neck goes on `head`, and what of their arms goes with a control on joints of its own, added to `all`. Answers where their eyes are. */
export function place(j: Joint, head: Joint, who: Sat, wear: Wear, by: V = [0, 0, 0], all?: Joint[]): V {
  const mats = { skin: "skin", top: wear.top, legs: wear.legs, shoes: "shoe", hair: wear.hair }, e = who.eyes, up = e[1] - 0.13, p = (a: Float32Array, i: number): V => [a[i]! + by[0], a[i + 1]! + by[1], a[i + 2]! + by[2]], eyes: V = [e[0] + by[0], e[1] + by[1], e[2] + by[2]];
  const limbs = who.limbs.map((l) => { const n = new Joint(l.name, [...l.at], [...l.axis], j); n.moves = l.moves.map((m) => ({ ...m })); all!.push(n); return n; }), to = (n: number): Joint => (n ? limbs[n - 1]! : j);
  if (who.grips) j.holds = who.grips;
  // Stiff pieces come apart a little as they turn: the triangles along a join go with both sides of it, and slide over each other instead of showing a slit. Smoothed as if it were all one.
  const laps: number[][] = []; if (limbs.length) {
    const key = (a: V): string => a.map((x) => Math.round(x * 2e3)).join(), tris: { t: V[]; k: string[]; n: number }[] = [], where = new Map<string, Set<number>>(), touch = (k: string, n: number): void => { let l = where.get(k); if (!l) where.set(k, (l = new Set())); l.add(n); };
    for (const q of who.parts) if (q.kind !== "hair") for (let i = 0; i < q.limb.length; i++) { const t = [0, 3, 6].map((c) => p(q.at, i * 9 + c)); tris.push({ t, k: t.map(key), n: q.limb[i]! }); }
    const beside = (x: { k: string[]; n: number }): number[] => [...new Set(x.k.flatMap((k) => [...(where.get(k) ?? [])]))].filter((n) => n !== x.n);
    for (const x of tris) for (const k of x.k) touch(k, x.n); laps.push(...tris.map((x) => beside(x).filter((n) => n < x.n))); /* The piece nearer the body moves least. */ tris.forEach((x, i) => { for (const n of laps[i]!) for (const k of x.k) touch(k, n); }); tris.forEach((x, i) => { for (const n of beside(x)) if (!laps[i]!.includes(n)) to(n).ghost(x.t[0]!, x.t[1]!, x.t[2]!); });
  } let lap = 0;
  for (const q of who.parts) { if (q.kind === "hair" && wear.head === "helmet") continue; const mat = mats[q.kind]; for (let i = 0; i < q.at.length; i += 9) { const a = p(q.at, i), b = p(q.at, i + 3), c = p(q.at, i + 6), t = (k: number): V => [q.tint[i + k]!, q.tint[i + k + 1]!, q.tint[i + k + 2]!], mid = (q.at[i + 1]! + q.at[i + 4]! + q.at[i + 7]!) / 3, on = q.kind === "hair" || mid > up ? head : to(q.limb[i / 9]!); if (wear.all && q.kind === "skin" && mid < up) { on.tri(wear.all, a, b, c); for (const n of laps[lap++] ?? []) to(n).tri(wear.all, a, b, c); continue; } on.tri(mat, a, b, c, t(0), t(3), t(6)); if (q.kind !== "hair") for (const n of laps[lap++] ?? []) to(n).tri(mat, a, b, c, t(0), t(3), t(6)); if (q.kind === "hair") on.tri(mat, a, c, b, t(0), t(6), t(3)); } }
  if (wear.head === "phones") { for (const s of [-1, 1]) head.pebble("coaming", [eyes[0] + s * 0.083, eyes[1] - 0.015, eyes[2] + 0.085], [0.018, 0.042, 0.034], 12, 0.8); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI, b = ((i + 1) / 10) * Math.PI, at = (w: number): V => [eyes[0] + Math.cos(w) * 0.089, eyes[1] + 0.01 + Math.sin(w) * 0.135, eyes[2] + 0.085]; head.tube("coaming", at(a), at(b), 0.007, 6); } head.tube("coaming", [eyes[0] - 0.09, eyes[1] - 0.04, eyes[2] + 0.07], [eyes[0] - 0.03, eyes[1] - 0.085, eyes[2] - 0.035], 0.004, 6); }
  if (wear.head === "helmet") { head.fit = helmet([eyes[0] * 1000, eyes[1] * 1000, eyes[2] * 1000]); }
  return eyes;
}
