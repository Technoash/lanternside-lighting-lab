// Directions: where a sound is from the listener's own point of view, and what share each speaker plays.
import { clamp, lerp, type Vec3 } from "./math.js";
import type { Output } from "./types.js";

export interface Listener { at: Vec3; forward: Vec3; up: Vec3 }
/** From the listener: x to the right, y up, z behind, length 1. */
export interface Seen { x: number; y: number; z: number; metres: number }
const dot = (a: Vec3, b: Vec3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (v: Vec3, or: Vec3): Vec3 => { const l = Math.hypot(v.x, v.y, v.z); return l > 1e-6 ? { x: v.x / l, y: v.y / l, z: v.z / l } : or; };

export function seenFrom(l: Listener, p: Vec3): Seen {
  const f = unit(l.forward, { x: 0, y: 0, z: -1 }), r = unit(cross(f, l.up), { x: 1, y: 0, z: 0 }), u = cross(r, f), to = { x: p.x - l.at.x, y: p.y - l.at.y, z: p.z - l.at.z }, metres = Math.hypot(to.x, to.y, to.z);
  if (metres < 1e-3) return { x: 0, y: 0, z: -1, metres: 0 };
  return { x: dot(to, r) / metres, y: dot(to, u) / metres, z: -dot(to, f) / metres, metres };
}
/** The compass turn of the listener, clockwise from -z, in radians. */
export const headingOf = (l: Listener): number => Math.atan2(l.forward.x, -l.forward.z);

/** Each speaker's angle in degrees, clockwise from the front, in the order Web Audio sends them out. Null is the bass speaker. */
export const LAYOUTS: Record<Exclude<Output, "headphones">, (number | null)[]> = {
  stereo: [-30, 30], "5.1": [-30, 30, 0, null, -110, 110], "7.1": [-30, 30, 0, null, -145, 145, -90, 90],
};
const wrap = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Equal power between the two speakers either side. */
export function ringGains(degrees: number, layout: (number | null)[]): number[] {
  const out = layout.map(() => 0), ring = layout.flatMap((a, i) => (a === null ? [] : [{ a, i }])).sort((p, q) => p.a - q.a);
  for (let k = 0; k < ring.length; k++) {
    const from = ring[k], to = ring[(k + 1) % ring.length], gap = ((to.a - from.a + 360) % 360) || 360, into = (wrap(degrees) - from.a + 360) % 360;
    if (into <= gap) { const t = (into / gap) * (Math.PI / 2); out[from.i] = Math.cos(t); out[to.i] = Math.sin(t); return out; }
  }
  return out;
}
const level = (g: number[]): number[] => { const p = Math.hypot(...g); return p > 0 ? g.map((x) => x / p) : g; };
/** Overhead belongs to every speaker; not placed at all belongs to the front pair. */
export function objectGains(d: Seen, placed: number, layout: (number | null)[]): number[] {
  const flat = clamp(Math.hypot(d.x, d.z), 0, 1), ring = ringGains((Math.atan2(d.x, -d.z) * 180) / Math.PI, layout), all = 1 / Math.sqrt(layout.filter((a) => a !== null).length);
  return level(layout.map((a, i) => (a === null ? 0 : lerp(i < 2 ? Math.SQRT1_2 : 0, lerp(all, ring[i], flat), placed))));
}
/** For a sound that is all round: gains[from][to]. Its parts sit at even angles in the world and stay there as the head turns. */
export function bedGains(parts: number, heading: number, layout: (number | null)[]): number[][] {
  const even = 1 / Math.sqrt(Math.max(1, parts)), total = layout.filter((a) => a !== null).length;
  return Array.from({ length: parts }, (_, k) => {
    if (parts === 1) return layout.map((a) => (a === null ? 0 : 1 / Math.sqrt(total)));
    const angle = parts === 2 ? (k ? 90 : -90) : -135 + (360 / parts) * k, rel = wrap(angle - (heading * 180) / Math.PI);
    if (layout.length === 2) { const right = 0.5 + 0.5 * Math.sin((rel * Math.PI) / 180); return [Math.sqrt(1 - right) * even, Math.sqrt(right) * even]; }
    return ringGains(rel, layout).map((g) => g * even);
  });
}
