// The drone's keys. As it comes it goes where they point as seen by whoever is looking: forward is into the picture, whichever
// way the drone itself has got round to facing. Freed for flips it has the sticks of a model aircraft instead.
import type { Hands } from "../air/index.js";
export interface Asked { keys: ReadonlySet<string>; stick: { x: number; y: number }; pad: { move: { x: number; y: number }; look: { x: number; y: number }; lt: number; rt: number; held: ReadonlySet<string> } }
const lim = (x: number): number => Math.max(-1, Math.min(1, x));
/** Of its full speed, without being told to hurry: a street is easier at that. */ const EASY = 0.6;
export function droneAsks(a: Asked, acro: boolean, out: Hands): { /** How fast the view turns and tips, from keys alone, -1 to 1. */ turn: number; tip: number } {
  const on = (k: string): number => (a.keys.has(k) ? 1 : 0), x = on("ArrowRight") - on("ArrowLeft"), y = on("ArrowDown") - on("ArrowUp"), ad = on("KeyD") - on("KeyA"), ws = on("KeyW") - on("KeyS"), p = a.pad;
  if (acro) { const flat = (v: number): number => Math.sign(v) * Math.sqrt(Math.abs(v)) /* that stick is bent for looking about with */; out.roll = lim(x + a.stick.x + flat(p.look.x)); out.pitch = lim(y - a.stick.y - flat(p.look.y)); out.yaw = lim(ad + on("KeyE") - on("KeyQ") + p.move.x); out.push = lim(ws + on("Space") + p.move.y); return { turn: 0, tip: 0 }; }
  const go = lim(ws + a.stick.y + p.move.y), side = lim(ad + a.stick.x + p.move.x), l = Math.max(1, Math.hypot(go, side)), k = on("ShiftLeft") || on("ShiftRight") || a.pad.held.has("ls") ? 1 : EASY;
  out.pitch = (-go / l) * k; out.roll = (side / l) * k; out.yaw = 0; out.push = lim(on("Space") + on("KeyE") - on("KeyQ") + p.rt - p.lt); return { turn: x, tip: -y };
}
