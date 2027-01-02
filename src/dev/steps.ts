// Waits counted in game steps, for ordinary async functions. The world moves only when every function has had its turn; those that are due run one after another, always in the same order, so a run can be had again.
import { realNow } from "./host.js";
import { breathe } from "./clock.js";
export class Cancelled extends Error { constructor() { super("stopped"); } }
interface Wait { ready: () => boolean; ok: () => void; no: (e: Error) => void; from: number; within: number; what: string }
export interface Branch { fn: () => unknown; parent: Branch | null; kids: Branch[]; wait: Wait | null; done: boolean; dead: boolean; error: unknown; value: unknown; /** What to undo when it ends: a stick let go, a shape taken away. */ release: (() => void)[]; owner: Branch; /** Runs beside the rest: nobody waits for it. */ alone: boolean }
/** How long a wait lasts before it fails, in seconds of game time, unless it says. */ const LONG = 60;
export class Steps {
  /** Every script running: each is the root of its own branches. */ readonly roots: Branch[] = []; /** Whose turn it is. */ now: Branch | null = null; /** Real time a script may take between two steps before it is said to hang, in ms. */ limit = 5000; private outside = 0;
  constructor(private readonly time: () => number, /** So many seconds, in steps. */ readonly count: (seconds: number) => number = (s) => Math.max(1, Math.round(s * 60))) {}
  private branch(fn: () => unknown, parent: Branch | null): Branch { const b = { fn, parent, kids: [], wait: null, done: false, dead: false, error: null, value: undefined, release: [] } as unknown as Branch; b.owner = parent?.owner ?? b; parent?.kids.push(b); return b; }
  /** Something that takes real time and is meant to, such as a picture: the world holds still for it, however long. */
  async real<T>(p: Promise<T>): Promise<T> { this.outside++; const b = this.now; try { return await p; } finally { this.outside--; void b; } }
  private async pump(b: Branch, go: () => void): Promise<void> { const was = this.now; this.now = b; b.wait = null; go(); let n = 0, t0 = 0; while (!b.wait && !b.done) { if (++n < 300) await null; else { t0 ||= realNow(); await breathe(); if (this.outside) t0 = realNow(); else if (realNow() - t0 > this.limit) { b.error = new Error("waited for something that isn't game time"); b.done = b.dead = true; this.let(b); } } } this.now = was; }
  private let(b: Branch): void { for (const r of b.release.splice(0).reverse()) try { r(); } catch (e) { console.error(e); } }
  private start(b: Branch): Promise<void> { return this.pump(b, () => { void (async () => { try { b.value = await b.fn(); } catch (e) { if (!(e instanceof Cancelled)) b.error = e; } finally { this.let(b); b.done = true; } })(); }); }
  /** Every wait comes down to this: `ready` is asked once a step, in order. */
  until(ready: () => boolean, how: { within?: number; what?: string } = {}): Promise<void> { const b = this.now; if (!b) return Promise.reject(new Error("this wait belongs to no running script: was an await forgotten?")); if (b.dead) return Promise.reject(new Cancelled()); return new Promise((ok, no) => { b.wait = { ready, ok, no, from: this.time(), within: how.within ?? LONG, what: how.what ?? "it did not come true" }; }); }
  step(n = 1): Promise<void> { let left = Math.max(1, Math.round(n)); return this.until(() => --left <= 0, { within: Infinity }); }
  seconds(s: number): Promise<void> { const at = this.time() + s - 1e-6; return this.until(() => this.time() >= at, { within: Infinity }); }
  /** Forget it, with all that it started. */
  async kill(b: Branch): Promise<void> { if (b.done) return; b.dead = true; for (const k of [...b.kids]) await this.kill(k); const w = b.wait; if (w) await this.pump(b, () => w.no(new Cancelled())); }
  private async many(fns: readonly (() => unknown)[], one: boolean): Promise<unknown[]> { const p = this.now!; if (!p) throw new Error("called outside a running script"); const bs = fns.map((f) => this.branch(f, p)); for (const b of bs) await this.start(b); this.now = p; const over = (): boolean => bs.some((b) => b.error) || (one ? bs.some((b) => b.done) : bs.every((b) => b.done)); if (!over()) await this.until(over, { within: Infinity }); for (const b of bs) if (!b.done) await this.kill(b); this.now = p; p.kids = p.kids.filter((k) => !bs.includes(k)); const bad = bs.find((b) => b.error); if (bad) throw bad.error; return bs.map((b) => b.value); }
  together(...f: (() => unknown)[]): Promise<unknown[]> { return this.many(f, false); } first(...f: (() => unknown)[]): Promise<unknown[]> { return this.many(f, true); }
  /** Something of a script's that runs beside the rest of it: what it does when it hears something. */
  async beside(owner: Branch, fn: () => unknown): Promise<void> { if (owner.dead) return; const b = this.branch(fn, owner); b.alone = true; await this.start(b); this.settle(b); }
  private settle(b: Branch): void { if (!b.done || !b.alone) return; const o = b.owner; b.parent!.kids = b.parent!.kids.filter((k) => k !== b); if (b.error && !o.error) o.error = b.error; }
  private *leaves(b: Branch): Iterable<Branch> { for (const k of [...b.kids]) yield* this.leaves(k); if (b.wait) yield b; }
  /** Between two steps: everybody who is due has a turn. */
  async turn(): Promise<void> { for (const r of [...this.roots]) { for (const b of this.leaves(r)) { const w = b.wait; if (!w || b.done) continue; let is = false; try { is = w.ready(); } catch (e) { await this.pump(b, () => w.no(e as Error)); continue; } if (is) await this.pump(b, () => w.ok()); else if (this.time() - w.from >= w.within) await this.pump(b, () => w.no(new Error(`${w.what} within ${w.within} s`))); } for (const k of [...r.kids]) this.settle(k); if (r.error && !r.done) await this.kill(r); } }
  /** Run a script until its first wait. */
  async begin(fn: () => unknown): Promise<Branch> { const b = this.branch(fn, null); this.roots.push(b); await this.start(b); return b; }
  over(b: Branch): void { const i = this.roots.indexOf(b); if (i >= 0) this.roots.splice(i, 1); this.let(b); }
  /** Do something when the branch whose turn it is ends. */ onEnd(f: () => void): void { (this.now ?? null)?.release.push(f); }
}
