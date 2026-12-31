// Processor time by part of the game. Off, it is one test a mark; on, two looks at the clock.
import { realNow } from "./host.js";
export interface Part { /** Milliseconds this step, a running average, and the most in the last two seconds or so. */ now: number; ms: number; worst: number; sum: number }
export class Times {
  /** How many are looking. */ on = 0; private until = 0; /** Somebody read a number: go on counting for a few seconds, so that the next reading has one. */ look(): void { this.until = realNow() + 4000; } get live(): boolean { return this.on > 0 || (this.until > 0 && realNow() < this.until); } readonly parts = new Map<string, Part>(); private at = 0; /** What was marked in this very step. */ readonly marked = new Map<string, number>(); private n = 0;
  /** The menu's own work on one picture, kept apart from the game's. */ menu = 0;
  /** A step begins. */ begin(): void { if (!this.live) return; this.marked.clear(); this.at = realNow(); }
  /** What was done since the last mark was this. */ mark(name: string): void { if (!this.live) return; const t = realNow(); this.marked.set(name, (this.marked.get(name) ?? 0) + t - this.at); this.at = t; }
  end(): void { if (!this.live) return; const fade = ++this.n % 120 === 0; for (const [n, now] of this.marked) { let p = this.parts.get(n); if (!p) this.parts.set(n, (p = { now, ms: now, worst: now, sum: 0 })); p.now = now; p.sum += now; p.ms += (now - p.ms) * 0.05; p.worst = fade ? now : Math.max(p.worst, now); } }
  /** Something timed by itself. */ add(name: string, ms: number): void { if (!this.live) return; let p = this.parts.get(name); if (!p) this.parts.set(name, (p = { now: ms, ms, worst: ms, sum: 0 })); p.now = ms; p.sum += ms; p.ms += (ms - p.ms) * 0.05; p.worst = Math.max(p.worst * 0.995, ms); }
}
export const times = new Times();
