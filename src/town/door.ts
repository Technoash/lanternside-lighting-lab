// How a door moves, as plain data and plain sums: the same doors, the same bodies and the same clock give the same result
// on every machine. Only + - * / and square roots are used in a step, and the state is rounded after each one; sines come
// in only when a pose is asked for. This is the world maker's own motion (kit/doors/motion.mjs there) with types: change
// both or neither. No clock, no randomness, nothing of the renderer's: a server uses the same file.
/** Metres in the door's own frame: the middle of its hole at the floor, x along the wall. An outer door that slides has +z to the street; one that turns has it to the room, the way it opens. */
export interface DoorLeaf { name: string; box: { lo: number[]; hi: number[] }; /** So far when it is open. */ slide?: number[]; /** The pin it turns about, which way (1 or -1) and how far, radians. */ hinge?: { at: number[]; turn: number; most: number } }
export interface DoorMotion {
  type: "sliding" | "hinged"; leaves: DoorLeaf[]; /** Metres of clear way when it is open. */ clear: number; open?: number;
  /** Hinged: how far it opens, whether it shuts by itself, and the arm that shuts it. */ most?: number; closer?: boolean; arms?: { name: string; arm: { at: number[]; rail: number; len: number; way: number } }[];
  /** Sliding: how far a leaf runs, where somebody is seen, and the line the leaves run on. */ travel?: number; sensor?: { wide: number; deep: number; z: number }; zi?: number;
}
/** One door of a world, as its maker wrote it: `still` stands as any prop does; a leaf is a prop that stands nowhere until it is moved. */
export interface DoorSpec { id: string; at: number[]; still: string; leaves: { proto: string; name: string }[]; spec: DoorMotion; /** Opens over the pavement. */ outward?: boolean }
export interface DoorState { /** 0 shut to 1 open. */ open: number; v: number; wait: number; phase: "shut" | "opening" | "open" | "closing" | "ajar"; /** Something stopped it this step. */ hit: boolean }
/** An upright round body, in the door's metres. */ export interface DoorBody { x: number; z: number; r: number }
export interface DoorAsk { bodies?: readonly DoorBody[]; /** A hand on it: 1 opens, -1 shuts. */ push?: number; hold?: boolean; lock?: boolean }

const near = (v: number): number => Math.round(v * 1e6) / 1e6, clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const HINGED = { turn: 2.6, eager: 9, close: 0.85, latch: 0.32, latchAt: 0.13, wait: 1.0, drag: 3 };
export const SLIDING = { open: 0.7, close: 0.35, gain: 1.6, brake: 1.6, wait: 1.4 };
export const begin = (spec: DoorMotion): DoorState => ({ open: near(spec.open ?? 0), v: 0, wait: 0, phase: (spec.open ?? 0) > 0 ? "open" : "shut", hit: false });

/** Each leaf's box as it stands at `open`: its middle, its turn and half its size. */
export function solids(spec: DoorMotion, open: number): { name: string; at: number[]; yaw: number; half: number[] }[] {
  return spec.leaves.map(({ name, box, slide, hinge }) => {
    const c = box.lo.map((v, i) => (v + box.hi[i]!) / 2), half = box.lo.map((v, i) => (box.hi[i]! - v) / 2); if (slide || !hinge) return { name, at: c.map((v, i) => v + (slide?.[i] ?? 0) * open), yaw: 0, half };
    const a = hinge.turn * hinge.most * open, s = Math.sin(a), q = Math.cos(a), x = c[0]! - hinge.at[0]!, z = c[2]! - hinge.at[2]!; return { name, at: [hinge.at[0]! + x * q + z * s, c[1]!, hinge.at[2]! - x * s + z * q], yaw: a, half };
  });
}
/** How deep the worst of these bodies stands in a leaf at `open`, in metres; 0 if none does. */
export function pressed(spec: DoorMotion, open: number, bodies: readonly DoorBody[]): number {
  let worst = 0; for (const b of solids(spec, open)) { const s = Math.sin(b.yaw), c = Math.cos(b.yaw); for (const p of bodies) { const x = p.x - b.at[0]!, z = p.z - b.at[2]!, u = x * c - z * s, v = x * s + z * c, dx = Math.max(Math.abs(u) - b.half[0]!, 0), dz = Math.max(Math.abs(v) - b.half[2]!, 0), d = Math.sqrt(dx * dx + dz * dz); if (d < p.r) worst = Math.max(worst, p.r - d); } } return worst;
}
/** Where each thing that moves is: turned by `yaw` about `about`, then moved by `move`. */
export function pose(spec: DoorMotion, open: number): { name: string; move: number[]; yaw: number; about: number[] }[] {
  const L = spec.leaves.map((l) => (l.hinge && !l.slide ? { name: l.name, move: [0, 0, 0], yaw: l.hinge.turn * l.hinge.most * open, about: l.hinge.at } : { name: l.name, move: (l.slide ?? [0, 0, 0]).map((v) => v * open), yaw: 0, about: [0, 0, 0] }));
  // A closer's arm: its spindle goes with the leaf, its roller stays on the rail.
  const arms = spec.arms ?? []; arms.forEach(({ name, arm }, i) => { const h = spec.leaves[arms.length > 1 ? i : 0]!.hinge!, a = h.turn * h.most * open, x = arm.at[0]! - h.at[0]!, z = arm.at[2]! - h.at[2]!, s = Math.sin(a), c = Math.cos(a), px = h.at[0]! + x * c + z * s, pz = h.at[2]! - x * s + z * c, k = clamp((arm.rail - pz) / arm.len, -1, 1); L.push({ name, move: [px, 0, pz], yaw: arm.way > 0 ? -Math.asin(k) : Math.PI + Math.asin(k), about: [0, 0, 0] }); });
  return L;
}
export const step = (spec: DoorMotion, s: DoorState, ask: DoorAsk = {}, dt = 1 / 60): DoorState => (spec.type === "sliding" ? slides(spec, s, ask, dt) : swings(spec, s, ask, dt));
/** By itself: opens when somebody is near, waits, closes slowly, and opens again if anybody is in the way. */
function slides(spec: DoorMotion, s: DoorState, { bodies = [], hold = false, lock = false }: DoorAsk, dt: number): DoorState {
  const K = SLIDING, T = spec.travel!, eye = spec.sensor!, there = !lock && (hold || bodies.some((b) => Math.abs(b.x) < eye.wide / 2 + b.r && Math.abs(b.z - eye.z) < eye.deep + b.r)), way = bodies.some((b) => Math.abs(b.x) < spec.clear / 2 + b.r && Math.abs(b.z - spec.zi!) < 0.12 + b.r), go = there || (way && s.open > 0.02); let { wait } = s; wait = go ? K.wait : Math.max(0, wait - dt);
  // The speed it may have: as fast as it can still stop at the end.
  const opening = go || (wait > 0 && s.phase !== "closing" && s.open > 0), end = opening ? 1 - s.open : s.open, most = Math.min(opening ? K.open : K.close, Math.sqrt(2 * K.brake * Math.max(0, end * T))), want = opening ? most : -most, dv = K.gain * dt * (s.v * want < 0 ? 3 : 1);
  let v = Math.abs(want) < Math.abs(s.v) && want * s.v >= 0 ? want : clamp(want, s.v - dv, s.v + dv), open = clamp(s.open + (v * dt) / T, 0, 1), hit = false;
  if (open < s.open && pressed(spec, open, bodies) > pressed(spec, s.open, bodies) + 1e-9) { open = s.open; v = 0; wait = K.wait; hit = true; }
  if (end * T < 0.0012) { open = opening ? 1 : 0; v = 0; }
  return { open: near(open), v: near(v), wait: near(wait), phase: open >= 1 ? "open" : open <= 0 ? "shut" : v < 0 ? "closing" : "opening", hit };
}
/** By a hand or by its closer: quick to a hand, slow to close, slower at the last to latch. A body stops it; it never goes through one. */
function swings(spec: DoorMotion, s: DoorState, { bodies = [], push = 0, hold = false, lock = false }: DoorAsk, dt: number): DoorState {
  const K = HINGED, M = spec.most!, p = lock && s.open <= 0 ? 0 : clamp(push, -1, 1), wait = p > 0 || hold ? K.wait : Math.max(0, s.wait - dt), left = s.open * M; let want = 0;
  if (p) want = p * K.turn * (p > 0 ? clamp((1 - s.open) * 8, 0.05, 1) : 1); else if (spec.closer && !hold && wait <= 0 && left > 0) want = -(left < K.latchAt ? K.latch : K.close);
  const gain = (p || (spec.closer && wait <= 0) ? K.eager : K.drag) * dt; let v = clamp(want, s.v - gain, s.v + gain), open = clamp(s.open + (v * dt) / M, 0, 1), hit = false;
  if (open !== s.open && bodies.length && pressed(spec, open, bodies) > pressed(spec, s.open, bodies) + 1e-9) { // Up to the body, not into it.
    let a = s.open, b = open; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (pressed(spec, m, bodies) > pressed(spec, s.open, bodies) + 1e-9) b = m; else a = m; } open = a; v = 0; hit = true; }
  if (open <= 0 || open >= 1) v = 0; return { open: near(open), v: near(v), wait: near(wait), phase: open <= 0 ? "shut" : open >= 1 ? "open" : v < 0 ? "closing" : v > 0 ? "opening" : "ajar", hit };
}
/** The side (+1 or -1 along z) a hinged leaf opens to. */
export function swingsTo(l: DoorLeaf): number { const h = l.hinge; if (!h) return 0; const far = (Math.abs(l.box.lo[0]! - h.at[0]!) > Math.abs(l.box.hi[0]! - h.at[0]!) ? l.box.lo[0]! : l.box.hi[0]!) - h.at[0]!; return -Math.sign(far * h.turn) || 1; }
