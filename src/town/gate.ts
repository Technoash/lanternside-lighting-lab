// How a gate moves (a boom, a rolling shutter, a leaf on a post), as plain data and plain sums, after town/door.ts. This is
// the world maker's own motion (kit/gate/motion.mjs there) with types: change both or neither. A gate opens only when it is
// asked, waits, stays open over whatever stands on its loop, and goes back if anything comes under it all the same.
// Bodies and cars are in the gate's own metres: x across the way, y up, z along it; a car's front is -z, as the lab has it.
type P3 = [number, number, number];
export interface GateLeaf { name: string; box: { lo: number[]; hi: number[] }; slide?: number[]; /** Goes up, and is wound away at `top`. */ roll?: { up: number; top: number }; /** An arm about an axis along z; `joint`: its outer half, which stays level. */ lift?: { at: number[]; turn: number; most: number; joint?: number[] }; /** A leaf on its post; `joint`: a second one hung on the first. */ fold?: { at: number[]; turn: number; most: number; joint?: number[] } }
export interface GateMotion { type: "gate"; leaves: GateLeaf[]; zone: { x: number[]; z: number[] }; speed: { open: number; close: number; gain: number; brake: number; wait: number; after: number }; open?: number }
/** A gate of a world, as its maker wrote it. `from`: the side of it (the sign of z) cars come from, if it lets them through one way only. */
export interface GateSpec { id: string; at: number[]; leaves: { proto: string; name: string }[]; spec: GateMotion; from?: number }
export interface GateState { open: number; v: number; wait: number; phase: "shut" | "opening" | "open" | "held" | "closing"; hit: boolean }
export interface GateBody { x: number; z: number; r: number; h?: number }
export interface GateCar { x: number; z: number; yaw: number; long: number; wide: number; h: number; /** Along its nose, metres a second. */ speed?: number }
export interface About { bodies?: readonly GateBody[]; cars?: readonly GateCar[] }

const near = (v: number): number => Math.round(v * 1e6) / 1e6, clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const begin = (spec: GateMotion): GateState => ({ open: near(spec.open ?? 0), v: 0, wait: 0, phase: (spec.open ?? 0) > 0 ? "open" : "shut", hit: false });

/** Where a point of a leaf stands at `open`. Null: wound away. */
function put(m: GateLeaf, open: number): (p: P3) => P3 | null {
  if (m.slide) { const g = m.slide; return (p) => [p[0] + g[0]! * open, p[1] + g[1]! * open, p[2] + g[2]! * open]; }
  if (m.roll) { const r = m.roll; return (p) => { const y = p[1] + r.up * open; return y > r.top ? null : [p[0], y, p[2]]; }; }
  if (m.lift) { const a = m.lift.turn * m.lift.most * open, s = Math.sin(a), c = Math.cos(a), x = m.lift.at[0]!, y = m.lift.at[1]!, j = m.lift.joint; return (p) => { if (j) { const u = j[0]! - x, v = j[1]! - y; return [p[0] + u * c - v * s + x - j[0]!, p[1] + u * s + v * c + y - j[1]!, p[2]]; } return [x + (p[0] - x) * c - (p[1] - y) * s, y + (p[0] - x) * s + (p[1] - y) * c, p[2]]; }; }
  const F = m.fold!, a = F.turn * F.most * open, turn = ([x, z]: [number, number], at: number[], t: number): [number, number] => { const s = Math.sin(t), c = Math.cos(t), cx = at[0]!, cz = at[1]!; return [cx + (x - cx) * c + (z - cz) * s, cz - (x - cx) * s + (z - cz) * c]; };
  return (p) => { let q: [number, number] = [p[0], p[2]]; if (F.joint) q = turn(q, F.joint, -2 * a); q = turn(q, F.at, a); return [q[0], p[1], q[1]]; };
}
/** Each leaf: turned about `about` (`yaw` round the upright, `roll` round z), then moved by `move`. */
export function pose(spec: GateMotion, o: number): { name: string; move: number[]; yaw: number; roll: number; about: number[]; hide: boolean }[] {
  return spec.leaves.map((m) => {
    const still = { name: m.name, move: [0, 0, 0], yaw: 0, roll: 0, about: [0, 0, 0], hide: false }; if (m.slide) return { ...still, move: m.slide.map((v) => v * o) }; if (m.roll) return { ...still, move: [0, m.roll.up * o, 0], hide: m.box.lo[1]! + m.roll.up * o > m.roll.top - 0.02 };
    if (m.lift?.joint) { const j = m.lift.joint, q = put(m, o)([j[0]!, j[1]!, 0])!; return { ...still, move: [q[0] - j[0]!, q[1] - j[1]!, 0] }; } if (m.lift) return { ...still, roll: m.lift.turn * m.lift.most * o, about: [m.lift.at[0]!, m.lift.at[1]!, 0] };
    const F = m.fold!, a = F.turn * F.most * o, j = F.joint; if (!j) return { ...still, yaw: a, about: [F.at[0]!, 0, F.at[1]!] }; const q = put(m, o)([j[0]!, 0, j[1]!])!; return { ...still, yaw: -a, about: [j[0]!, 0, j[1]!], move: [q[0] - j[0]!, 0, q[2] - j[1]!] };
  });
}
/** How deep the worst of these stands in a leaf at `open`, in metres; 0: nothing touches. */
export function touched(spec: GateMotion, open: number, { bodies = [], cars = [] }: About): number {
  let worst = 0; for (const m of spec.leaves) {
    const f = put(m, open), lo = m.box.lo as P3, hi = m.box.hi as P3, n = Math.max(1, Math.ceil((hi[0] - lo[0]) / 0.1)), rows = m.fold || m.slide ? [lo[1], (lo[1] + hi[1]) / 2] : [lo[1]], t = (hi[2] - lo[2]) / 2;
    for (let i = 0; i <= n; i++) for (const y of rows) {
      const p = f([lo[0] + ((hi[0] - lo[0]) * i) / n, y, (lo[2] + hi[2]) / 2]); if (!p) continue;
      for (const b of bodies) if (p[1] < (b.h ?? 1.8)) { const dx = p[0] - b.x, dz = p[2] - b.z; worst = Math.max(worst, b.r + t - Math.sqrt(dx * dx + dz * dz)); }
      for (const c of cars) if (p[1] < c.h && p[1] > 0.05) { const s = Math.sin(c.yaw), q = Math.cos(c.yaw), x = p[0] - c.x, z = p[2] - c.z; worst = Math.max(worst, Math.min(c.wide / 2 + t - Math.abs(x * q - z * s), c.long / 2 + t - Math.abs(x * s + z * q))); }
    }
  } return worst;
}
const half = (c: GateCar): [number, number] => { const s = Math.abs(Math.sin(c.yaw)), q = Math.abs(Math.cos(c.yaw)); return [(c.wide * q + c.long * s) / 2, (c.wide * s + c.long * q) / 2]; };
/** Is anything on the loop, in the line the gate shuts? */
export function inZone(spec: GateMotion, { bodies = [], cars = [] }: About): boolean {
  const { x, z } = spec.zone, over = (px: number, pz: number, rx: number, rz: number): boolean => px + rx > x[0]! && px - rx < x[1]! && pz + rz > z[0]! && pz - rz < z[1]!; return bodies.some((b) => over(b.x, b.z, b.r, b.r)) || cars.some((c) => over(c.x, c.z, ...half(c)));
}
/** How far from its loop's line a car's nose is seen. */ const SEES = 5;
/** Does a car come to it: in its lane, near, and going or, standing, looking its way? One that has gone through and drives off does not. */
export function wanted(spec: GateMotion, cars: readonly GateCar[], from?: number): boolean {
  const mid = (spec.zone.z[0]! + spec.zone.z[1]!) / 2; return cars.some((c) => { const v = c.speed ?? 0, way = -Math.cos(c.yaw) * (v < -0.3 ? -1 : 1), z = c.z - mid, [rx, rz] = half(c); return Math.abs(way) > 0.6 && way * z < 0 && (!from || from * z > 0) && Math.abs(z) - rz < SEES && c.x + rx * 0.5 > spec.zone.x[0]! && c.x - rx * 0.5 < spec.zone.x[1]!; });
}
export function step(spec: GateMotion, s: GateState, { ask = false, bodies = [], cars = [], lock = false }: About & { ask?: boolean; lock?: boolean } = {}, dt = 1 / 60): GateState {
  const all = { bodies, cars }, there = s.open > 0 && inZone(spec, all), K = spec.speed; let wait = ask && !lock ? K.wait : there ? Math.max(s.wait, K.after) : Math.max(0, s.wait - (s.open >= 1 ? dt : 0));
  const opening = wait > 0, end = opening ? 1 - s.open : s.open, want = (opening ? 1 : -1) * Math.min(opening ? K.open : K.close, Math.sqrt(2 * K.brake * end)), dv = K.gain * dt * (s.v * want < 0 ? 4 : 1);
  let v = Math.abs(want) < Math.abs(s.v) && want * s.v >= 0 ? want : clamp(want, s.v - dv, s.v + dv), open = clamp(s.open + v * dt, 0, 1), hit = false;
  if (open !== s.open && touched(spec, open, all) > touched(spec, s.open, all) + 1e-9) { if (open < s.open) wait = K.wait; open = s.open; v = 0; hit = true; }
  if (end < 0.002) { open = opening ? 1 : 0; v = 0; }
  return { open: near(open), v: near(v), wait: near(wait), phase: open >= 1 ? (there ? "held" : "open") : open <= 0 ? "shut" : v < 0 ? "closing" : "opening", hit };
}
