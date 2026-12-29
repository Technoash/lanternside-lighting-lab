// What feet, paws and wheels leave behind. Each landing is kept with its place, shape and time; how much of it still shows
// depends on what it is in: grass stands up again, dry sand slumps in the wind, wet sand holds until a wave comes over it,
// and a hard floor only takes the water off a wet sole. engine/gpu/tracks.ts draws what is kept near the eye.
import type { Foot } from "./surfaces.js";
export const PRINTS = ["shoe", "bare", "paw", "claw", "web", "hoof", "tyre"] as const;
export type Print = (typeof PRINTS)[number];
export interface Tread { x: number; y: number; z: number; /** The way it points, as a person's yaw. */ heading: number; /** Metres. */ length: number; width: number; /** Kilograms on it as it lands. */ weight: number; kind: Print; made: Foot; /** Left -1, right 1, neither 0. */ side?: number; /** How wet the sole is, 0 to 1. */ wet?: number; /** Whose foot this is: it goes on pressing until it is lifted or lands again. */ key?: string }
interface Kept extends Tread { born: number; /** When it was lifted; Infinity while it still presses. */ off: number; washed: number; press: number }
/** How deep each ground takes a print, 0 to 1; the seconds until a third of it is left; and the share that goes in the first few seconds, as grass springs back. */
const TAKES: Partial<Record<Foot, [number, number, number]>> = { grass: [1, 100, 0.3], sand: [1, 900, 0.08], mud: [1, 2400, 0], snow: [1, 3000, 0], dirt: [0.4, 600, 0.1], gravel: [0.3, 500, 0.1], carpet: [0.25, 12, 0.5] };
const SPRING = 5, DRIES = 35, MOST = 4096, GONE = 0.03;
/** Numbers a print has on the card. */
export const PRINT = 12;
export class Tracks {
  private readonly list: Kept[] = []; private next = 0; private readonly held = new Map<string, Kept>(); private now = 0; private turn = 0;
  /** Counts up when something new is there to draw. */ version = 0;
  tread(t: Tread): void {
    const takes = TAKES[t.made], wet = t.wet ?? 0; if (t.key) this.lift(t.key); if (!takes && wet < 0.05) return;
    // The load over the sole: a cat hardly marks what a man's heel goes deep into, but no more than in proportion to its root.
    const load = t.weight / Math.max(1e-4, t.length * t.width), k: Kept = { ...t, born: this.now, off: t.key ? Infinity : this.now, washed: 1, press: (takes?.[0] ?? 0) * Math.min(1, (load / 2200) ** 0.35) };
    if (this.list.length < MOST) this.list.push(k); else this.list[this.next] = k; this.next = (this.next + 1) % MOST; if (t.key) this.held.set(t.key, k); this.version++;
  }
  lift(key: string): void { const k = this.held.get(key); if (k) { k.off = this.now; this.held.delete(key); this.version++; } }
  /** How deep it still is, and how wet. */
  private left(k: Kept): [number, number] { const takes = TAKES[k.made], age = Math.max(0, this.now - k.off), down = Math.min(1, (this.now - k.born) / 0.07 + 0.25); return [takes ? k.press * k.washed * down * (takes[2] * Math.exp(-age / SPRING) + (1 - takes[2]) * Math.exp(-age / takes[1])) : 0, takes ? 0 : (k.wet ?? 0) * Math.exp(-(this.now - k.born) / DRIES)]; }
  /** Metres of sea over a place, if there is any: a wave takes away what it covers. A few are asked after each time. */
  step(dt: number, sea: ((x: number, y: number, z: number) => number) | null): void {
    this.now += dt; if (!sea || !this.list.length) return; for (let n = Math.min(this.list.length, 96); n > 0; n--) { this.turn = (this.turn + 1) % this.list.length; const k = this.list[this.turn]!; if (k.y > 1.6 || k.washed < GONE) continue; const deep = sea(k.x, k.y, k.z); if (deep > 0.01) { k.washed *= deep > 0.06 ? 0.15 : 0.6; this.version++; } }
  }
  /** Is anything still moving: just trodden, or springing back? */
  get lively(): boolean { for (let i = 1; i <= Math.min(24, this.list.length); i++) { const k = this.list[(this.next - i + this.list.length * 2) % this.list.length]!; if (this.now - k.born < 0.3 || (k.off < Infinity && this.now - k.off < SPRING * 2)) return true; } return false; }
  /** Every print within `reach` that still shows, oldest first, into `out`; how many. */
  fill(out: Float32Array, x: number, z: number, reach: number): number {
    let n = 0; const most = out.length / PRINT, full = this.list.length === MOST; for (let i = 0; i < this.list.length && n < most; i++) { const k = this.list[full ? (this.next + i) % MOST : i]!; if (Math.abs(k.x - x) > reach || Math.abs(k.z - z) > reach) continue; const [deep, wet] = this.left(k); if (deep < GONE && wet < GONE) continue; out.set([k.x, k.z, Math.sin(k.heading), Math.cos(k.heading), k.length, k.width, PRINTS.indexOf(k.kind), k.side ?? 0, deep, wet, k.y, k.made === "sand" || k.made === "mud" || k.made === "snow" ? 1 : 0], n++ * PRINT); } return n;
  }
  clear(): void { this.list.length = 0; this.next = 0; this.held.clear(); this.version++; }
}
