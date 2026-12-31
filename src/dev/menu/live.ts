// One loop for everything that changes by itself: numbers are written straight to the page, a few times a second, without React. What it takes is timed and shown, so that the menu never hides its own cost.
import { realNow } from "../host.js"; import { times } from "../times.js";
interface Job { f: () => void; every: number; due: number }
export class Live {
  private readonly jobs = new Set<Job>(); private going = false; /** Milliseconds a picture, on average. */ ms = 0; private readonly tail: (() => void)[] = [];
  /** Do this every so many milliseconds until the answer is called. The first time is at once. */
  add(f: () => void, every = 100): () => void { const j: Job = { f, every, due: 0 }; this.jobs.add(j); try { f(); } catch { /* It may not be there yet: it is asked again. */ } j.due = realNow() + every * (0.6 + 0.4 * ((this.jobs.size * 0.37) % 1)); this.start(); return () => void this.jobs.delete(j); }
  /** Say how often it should be asked from now on: for whoever finds that it takes long. */ static slow(took: number, least: number): number { return Math.max(least, took * 25); }
  private start(): void { if (this.going) return; this.going = true; const go = (): void => { if (!this.jobs.size) { this.going = false; times.menu = this.ms = 0; return; } requestAnimationFrame(go); this.turn(); }; requestAnimationFrame(go); }
  /** What is due now. */
  turn(all = false): void { const t0 = realNow(); for (const j of [...this.jobs]) { if (!all && j.due > t0) continue; j.due = t0 + j.every; try { j.f(); } catch { /* What it shows has gone. */ } } for (const f of this.tail) f(); this.ms += (realNow() - t0 - this.ms) * 0.05; times.menu = this.ms; }
}
