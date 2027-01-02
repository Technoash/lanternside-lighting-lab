// The one clock. It holds the world, runs it on by so many steps, or lets it go fast or slow. In ordinary play it gives one step a frame, as long as the frame was, exactly as the lab always has; a hosted game goes by even steps of a sixtieth.
import { gameNow, host, realNow } from "./host.js";
import { MOST } from "../app/pace.js";
export interface Stop { why: string; step: number; time: number; [more: string]: unknown }
const rest = typeof MessageChannel === "undefined" ? () => new Promise<void>((r) => setTimeout(r, 0)) : (() => { const c = new MessageChannel(), q: (() => void)[] = []; c.port1.onmessage = () => q.shift()?.(); (c.port1 as unknown as { unref?: () => void }).unref?.(); const node = (globalThis as { setImmediate?: (f: () => void) => void }).setImmediate; return () => new Promise<void>((r) => { if (node) node(r); else { q.push(r); c.port2.postMessage(0); } }); })();
/** Let whatever is waiting outside the game have its turn. */ export const breathe = rest;
export class Clock {
  /** A step, when they are even. */ dt = 1 / 60; /** The longest a browser ever gives the game, however slow it draws (main.ts): slower than this, the game itself slows down. */ static readonly MOST = MOST; private rate = 60; private lag = 0; private late = 0; private odd = 1; /** How much longer or shorter one frame is than the next, as a part of it: 0.3 is up to three tenths either way. */ uneven = 0; /** How long each step is, where something knows: a recording made in a browser. */ long: (() => number | undefined) | null = null; steps = 0; time = 0; speed = 1; /** Even steps, whatever the frame rate. */ even = host !== null; private held = false; /** What stopped the world last, for whoever asks. */ readonly stops: Stop[] = []; private readonly waiting: ((s: Stop) => void)[] = [];
  /** After each step, in order. */ readonly after: ((dt: number) => void)[] = []; /** Just before it. */ readonly before: ((dt: number) => void)[] = []; /** Scripts have their turn between steps, while there are any. */ turn: (() => Promise<void>) | null = null; /** Something still loading that the next step should wait for, in a hosted game. */ loading: (() => boolean) | null = null; /** Milliseconds spent waiting for that, so far. */ waited = 0;
  /** Told when it is paused or let go. */ onHold: (held: boolean) => void = () => {}; private busy = false; private owed = 0; /** How the frame just gone was spent: steps taken. */ took = 0;
  constructor(private readonly move: (dt: number) => void) {}
  get paused(): boolean { return this.held; } set paused(on: boolean) { if (on === this.held) return; this.held = on; this.owed = 0; this.onHold(on); }
  /** Hold the world and say why. Kept until somebody reads it. */
  stop(why: string, more: Record<string, unknown> = {}): Stop { const s: Stop = { why, step: this.steps, time: +this.time.toFixed(4), ...more }; this.paused = true; const w = this.waiting.splice(0); if (w.length) for (const f of w) f(s); else this.stops.push(s); return s; }
  /** The next stop, or one nobody has read yet. */ next(): Promise<Stop> { const s = this.stops.shift(); return s ? Promise.resolve(s) : new Promise((r) => this.waiting.push(r)); } forget(f?: (s: Stop) => void): void { if (f) { const i = this.waiting.indexOf(f); if (i >= 0) this.waiting.splice(i, 1); } }
  /** Steps as long as a browser gives that draws this many pictures a second. */ get fps(): number { return this.rate; } set fps(n: number) { if (!(n > 0)) throw new Error(`the game can't go at ${n} pictures a second`); this.rate = n; this.dt = Math.min(Clock.MOST, 1 / n); this.late = 0; }
  /** Whether steps are other than a sixtieth. */ get slow(): boolean { return this.rate !== 60 || this.uneven > 0 || this.long !== null; }
  /** So many seconds, in steps: one at least. */ count(seconds: number): number { return Math.max(1, Math.round(seconds / this.dt)); }
  private next_(): number { const l = this.long?.(); if (l !== undefined) return l; if (!this.uneven && this.rate === 60) return this.dt; /* The same odd lengths every time, without touching the game's own chances. */ this.odd = (this.odd * 48271) % 2147483647; const real = (1 / this.rate) * (1 + this.uneven * ((this.odd / 2147483647) * 2 - 1)), dt = Math.min(Clock.MOST, real); this.lag += (real - dt) * 1000; return dt; }
  /** A step always has a length: of none, the cloth would divide by it and never come back. */ private one(dt: number): void { if (!(dt > 0)) dt = this.dt; for (const f of this.before) f(dt); this.move(dt); this.steps++; this.time += dt; if (host) gameNow.ms = this.time * 1000 + this.lag; this.took++; for (const f of this.after) f(dt); }
  /** One step, with everybody's turn after it. */
  step(dt = this.next_()): void | Promise<void> { this.one(dt); if (this.turn) return this.turn(); }
  /** A frame of ordinary play has come: `real` seconds since the last. True if the world is moving. */
  frame(real: number): void | Promise<void> {
    this.took = 0; if (this.held || this.busy) return; if (!this.even && this.slow) { /* As if this browser drew fewer pictures. */ this.late += real; const want = this.late + 0.001; if (want < 1 / this.rate) return; real = Math.min(Clock.MOST, this.late); this.late = 0; } if (!this.even && this.speed === 1) { if (!this.turn) { this.one(real); return; } this.busy = true; this.one(real); return this.turn().finally(() => (this.busy = false)); }
    if (!this.even && this.speed < 1) { this.busy = true; const p = this.step(real * this.speed); if (p) return p.finally(() => (this.busy = false)); this.busy = false; return; }
    this.owed = Math.min(this.owed + real * this.speed, 0.25 * Math.max(1, this.speed)); this.busy = true; return this.pay().finally(() => (this.busy = false));
  }
  private async pay(): Promise<void> { const t0 = realNow(); while (this.owed >= this.dt * 0.999 && !this.held) { this.owed -= this.dt; const p = this.step(); if (p) await p; if (realNow() - t0 > 24) { this.owed = 0; break; } } }
  /** Run on by itself: so many steps, or until something is true or stops it. For a hosted game, and for `step` anywhere. */
  async run(o: { steps?: number; until?: (() => boolean) | null; pace?: number | null; each?: () => void | Promise<void> } = {}): Promise<{ steps: number; stopped: Stop | null; done: boolean }> {
    const most = o.steps ?? Infinity, from = this.steps; this.held = false; this.onHold(false); let slept = realNow(), stopped: Stop | null = null; const heard = (s: Stop): void => { stopped = s; }; this.waiting.push(heard); const t0 = realNow(), g0 = this.time; this.busy = true;
    try {
      while (this.steps - from < most && !this.held) {
        if (host && this.loading?.()) { const w0 = realNow(); while (this.loading()) await breathe(); this.waited += realNow() - w0; }
        const p = this.step(); if (p) await p; if (o.each) await o.each(); if (stopped) break; if (o.until?.()) return { steps: this.steps - from, stopped: null, done: true };
        if (o.pace) { const ahead = (this.time - g0) / o.pace - (realNow() - t0) / 1000; if (ahead > 0.004) { await new Promise((r) => setTimeout(r, ahead * 1000)); slept = realNow(); continue; } }
        if (realNow() - slept > 8) { await breathe(); slept = realNow(); }
      }
    } finally { this.busy = false; this.forget(heard); if (!stopped) { this.held = true; this.onHold(true); } }
    return { steps: this.steps - from, stopped, done: this.steps - from >= most };
  }
  /** Whether it is running on by itself now. */ get running(): boolean { return this.busy; }
}
