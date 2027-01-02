// A way on foot from one place to another, felt out over a grid from the town itself: up and down stairs, round furniture, through doorways. For walking somebody there by name, and for scripts that try many places.
import * as THREE from "three";
import { Solids } from "../town/solids.js"; import type { Town } from "../town/town.js"; import type { Point } from "./kinds.js"; import { realNow } from "./host.js"; import { LabError } from "./list.js";
const S = 0.2, UP = 0.27, DOWN = 0.32, R = 0.24, HIGH = 1.7, /** What a metre up or down counts for: enough to look on the next floor before all of this one. */ TALL = 16, D = new THREE.Vector3(0, -1, 0), O = new THREE.Vector3(), V = new THREE.Vector3();
interface Spot { i: number; k: number; y: number; from: Spot | null; g: number; f: number; done: boolean }
/** The way, or null if there is none. Gives up after so many places or seconds, and says so: that is not the same as none. */
export function way(town: Town, a: Point, b: Point, most = 1500000, seconds = 25): Point[] | null {
  const t0 = realNow();
  const folk = town.bodies; town.bodies = []; const doors = [...(town.frames?.["list"] as { id: string; solid: boolean }[] | undefined ?? [])].filter((f) => f.id.startsWith("door:") && f.solid); for (const f of doors) f.solid = false; /* A door opens for whoever comes. */
  try {
    const spots = new Map<string, Spot[]>(), at = (i: number, k: number): [number, number] => [a.x + i * S, a.z + k * S], end = [Math.round((b.x - a.x) / S), Math.round((b.z - a.z) / S)] as const, free = new Map<string, boolean>();
    const floor = (x: number, z: number, y: number): number | null => { const h = town.cast(O.set(x, y + UP + 0.02, z), D, UP + DOWN + 0.02); return h && h.normal.y > 0.6 ? y + UP + 0.02 - h.distance : null; };
    const fits = (x: number, z: number, y: number): boolean => { const id = `${Math.round(x / S * 2)},${Math.round(z / S * 2)},${Math.round(y * 10)}`; let ok = free.get(id); if (ok === undefined) { ok = !town.solids.near(x, z, R).some((q) => q.top > y + 0.3 && q.y < y + HIGH && Solids.gap(q, x, z) < R); for (const up of [0.5, 1.1, 1.6]) if (ok) { const p = town.near(O.set(x, y + up, z), R, V); if (p) ok = false; } free.set(id, ok); } return ok; };
    const heap: Spot[] = [], put = (s: Spot): void => { let n = heap.push(s) - 1; while (n) { const p = (n - 1) >> 1; if (heap[p]!.f <= s.f) break; heap[n] = heap[p]!; n = p; } heap[n] = s; }, take = (): Spot => { const top = heap[0]!, l = heap.pop()!; if (heap.length) { let n = 0; for (;;) { let c = 2 * n + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1]!.f < heap[c]!.f) c++; if (heap[c]!.f >= l.f) break; heap[n] = heap[c]!; n = c; } heap[n] = l; } return top; };
    const left = (i: number, k: number, y: number): number => Math.hypot(i - end[0], k - end[1]) + Math.abs(y - b.y) * TALL, y0 = floor(a.x, a.z, a.y) ?? a.y; const first: Spot = { i: 0, k: 0, y: y0, from: null, g: 0, f: left(0, 0, y0), done: false }; spots.set("0,0", [first]); put(first); let n = 0;
    while (heap.length) {
      if (n >= most || (n % 2000 === 0 && realNow() - t0 > seconds * 1000)) throw new LabError("too_far", `no way was found in ${Math.round((realNow() - t0) / 1000)} s of looking, over ${n} places. There may be one: try a place nearer`);
      const s = take(); if (s.done) continue; s.done = true; n++; if (Math.hypot(s.i - end[0], s.k - end[1], (s.y - b.y) / S) < 2.2) { const o: Point[] = []; for (let p: Spot | null = s; p; p = p.from) { const [x, z] = at(p.i, p.k); o.unshift({ x, y: p.y, z }); } const e = o.at(-1)!, y = floor(b.x, b.z, e.y); if (y !== null && fits(b.x, b.z, y)) o.push({ x: b.x, y, z: b.z }); return thin(o, (p, q) => clear(p, q)); }
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const i = s.i + di, k = s.k + dk, [x, z] = at(i, k), y = floor(x, z, s.y); if (y === null || !fits(x, z, y)) continue; const g = s.g + Math.hypot(di, dk, (y - s.y) / S * 0.5), id = `${i},${k}`; let here = spots.get(id); if (!here) spots.set(id, (here = [])); let t = here.find((q) => Math.abs(q.y - y) < 0.3); if (t && t.g <= g + 1e-6) continue; if (t) { t.done = false; t.g = g; t.from = s; t.y = y; t.f = g + left(i, k, y); } else here.push((t = { i, k, y, from: s, g, f: g + left(i, k, y), done: false })); put(t); }
    }
    return null;
    /** Straight from one to the other, with a floor all the way and nothing beside it. */
    function clear(p: Point, q: Point): boolean { const l = Math.hypot(q.x - p.x, q.z - p.z), m = Math.max(1, Math.ceil(l / 0.15)); let y = p.y; for (let j = 1; j <= m; j++) { const x = p.x + ((q.x - p.x) * j) / m, z = p.z + ((q.z - p.z) * j) / m, f = floor(x, z, y); if (f === null || !fits(x, z, f)) return false; y = f; } return Math.abs(y - q.y) < 0.15; }
  } finally { town.bodies = folk; for (const f of doors) f.solid = true; }
}
/** Only the corners of it. */
const thin = (p: Point[], clear: (a: Point, b: Point) => boolean): Point[] => { const o = [p[0]!]; let i = 0; while (i < p.length - 1) { let j = Math.min(p.length - 1, i + 40); while (j > i + 1 && !clear(p[i]!, p[j]!)) j--; o.push(p[j]!); i = j; } return o; };
