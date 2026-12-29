// Who sits in them. The pilot whose eyes the camera borrows has a head of its own joint, so it can be left out from there.
import { type Sat, thin, type Thin } from "../town/sitters.js";
import { type Joint, type V } from "./build.js";
export interface Crew { him: Thin; her: Thin; few: [Thin, Thin] }
let all: Promise<Crew | null> | undefined;
/** Whoever has come so far. */ export let aboard: Crew | null = null;
export const crew = (): Promise<Crew | null> => (all ??= Promise.all([thin("m", "shirt", "sidepart"), thin("f", "tank", "bun"), thin("m", "shirt", "sidepart", 0.22), thin("f", "tank", "bun", 0.22)]).then(([him, her, a, b]) => (aboard = { him, her, few: [a, b] }), (e) => { console.warn("nobody to fly it", e); return null; }));
export interface Wear { top: string; legs: string; hair: string; /** On the head: over the ears, or a pilot's helmet. */ head?: "phones" | "helmet" }
/** Seats somebody. What is above the neck goes on `head`. Answers where their eyes are. */
export function place(j: Joint, head: Joint, who: Sat, wear: Wear, by: V = [0, 0, 0]): V {
  const mats = { skin: "skin", top: wear.top, legs: wear.legs, shoes: "shoe", hair: wear.hair }, e = who.eyes, up = e[1] - 0.13, p = (a: Float32Array, i: number): V => [a[i]! + by[0], a[i + 1]! + by[1], a[i + 2]! + by[2]], eyes: V = [e[0] + by[0], e[1] + by[1], e[2] + by[2]];
  for (const q of who.parts) { if (q.kind === "hair" && wear.head === "helmet") continue; const mat = mats[q.kind]; for (let i = 0; i < q.at.length; i += 9) { const a = p(q.at, i), b = p(q.at, i + 3), c = p(q.at, i + 6), t = (k: number): V => [q.tint[i + k]!, q.tint[i + k + 1]!, q.tint[i + k + 2]!], mid = (q.at[i + 1]! + q.at[i + 4]! + q.at[i + 7]!) / 3, on = q.kind === "hair" || mid > up ? head : j; on.tri(mat, a, b, c, t(0), t(3), t(6)); if (q.kind === "hair") on.tri(mat, a, c, b, t(0), t(6), t(3)); } }
  if (wear.head === "phones") { for (const s of [-1, 1]) head.pebble("coaming", [eyes[0] + s * 0.083, eyes[1] - 0.015, eyes[2] + 0.085], [0.018, 0.042, 0.034], 12, 0.8); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI, b = ((i + 1) / 10) * Math.PI, at = (w: number): V => [eyes[0] + Math.cos(w) * 0.089, eyes[1] + 0.01 + Math.sin(w) * 0.135, eyes[2] + 0.085]; head.tube("coaming", at(a), at(b), 0.007, 6); } head.tube("coaming", [eyes[0] - 0.09, eyes[1] - 0.04, eyes[2] + 0.07], [eyes[0] - 0.03, eyes[1] - 0.085, eyes[2] - 0.035], 0.004, 6); }
  if (wear.head === "helmet") { head.pebble("white", [eyes[0], eyes[1] + 0.035, eyes[2] + 0.085], [0.122, 0.135, 0.142], 26); head.pebble("pane", [eyes[0], eyes[1] + 0.012, eyes[2] + 0.052], [0.112, 0.058, 0.125], 24); head.pebble("dark", [eyes[0], eyes[1] - 0.075, eyes[2] - 0.022], [0.048, 0.046, 0.05], 14); }
  return eyes;
}
