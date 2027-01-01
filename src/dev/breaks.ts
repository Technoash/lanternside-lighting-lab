// Breakpoints, and a short memory of whatever is looked at, so that a stop shows how it came to that and not only where it ended.
import type { Clock, Stop } from "./clock.js";
import { type Happening, LabError, type List, type Row } from "./list.js";
/** The last so many readings of one number. */
export class Track { readonly t: Float64Array; readonly v: Float32Array; n = 0; constructor(readonly name: string, readonly read: () => unknown, size: number, /** How many want it. */ public users = 1) { this.t = new Float64Array(size); this.v = new Float32Array(size); } put(time: number): void { const i = this.n++ % this.t.length; let x: unknown; try { x = this.read(); } catch { x = NaN; } this.t[i] = time; this.v[i] = typeof x === "number" ? x : typeof x === "boolean" ? (x ? 1 : 0) : NaN; }
  /** Oldest first: times, and values. */ last(seconds = Infinity): [number[], (number | null)[]] { const size = this.t.length, k = Math.min(this.n, size), a: number[] = [], b: (number | null)[] = [], end = k ? this.t[(this.n - 1) % size]! : 0; for (let i = this.n - k; i < this.n; i++) { const t = this.t[i % size]!; if (end - t > seconds) continue; a.push(t); const v = this.v[i % size]!; b.push(Number.isFinite(v) ? v : null); } return [a, b]; } }
export class Memory {
  readonly tracks = new Map<string, Track>(); constructor(private readonly list: List, private readonly clock: Clock) { clock.after.push(() => { if (this.tracks.size) for (const t of this.tracks.values()) t.put(clock.time); }); }
  /** Keep what a value was: 120 seconds at 60 steps a second. */ keep(path: string, read?: () => unknown): () => void { let t = this.tracks.get(path); if (t) t.users++; else { const r = read ?? this.list.find(path).read; this.tracks.set(path, (t = new Track(path, r, 7200))); t.put(this.clock.time); } return () => { if (--t!.users <= 0) this.tracks.delete(path); }; }
  /** The last seconds of everything kept, thinned out for reading. */ said(seconds = 10, most = 60): Record<string, { t: number[]; v: (number | null)[] }> { return Object.fromEntries([...this.tracks].filter(([, k]) => k.last()[1].some((v) => v !== null)).map(([n, k]) => { const [t, v] = k.last(seconds), by = Math.max(1, Math.ceil(t.length / most)); return [n, { t: t.filter((_, i) => i % by === 0).map((x) => +x.toFixed(2)), v: v.filter((_, i) => i % by === 0).map((x) => (x === null ? null : +x.toFixed(3))) }]; })); }
}
export type Test = (e?: Record<string, unknown>, who?: object | null) => unknown;
export interface BreakAsk { /** An event: `lifts.arrive`, or of one thing: `lifts.main.arrive`. */ on?: string; when?: Test | null; /** The words of `when`, to show. */ text?: string; flips?: string; above?: [string, number]; below?: [string, number]; for?: number; after?: number; once?: boolean; keep?: string[]; then?: "pause" | "note" | "shot"; error?: boolean }
export interface Break extends BreakAsk { id: string; hits: number; says: string; on_: boolean }
interface Held extends Break { rows: Row[]; row: Row | null; was: unknown; since: number | null; fired: boolean; drop: (() => void)[]; thing: object | null; event: string }
export class Breaks {
  readonly all = new Map<string, Held>(); private next = 1; private hearing: (() => void) | null = null; /** Every time one was met, newest last. */ readonly log: Record<string, unknown>[] = []; onHit: (b: Break, s: Record<string, unknown>) => void = () => {};
  constructor(private readonly list: List, private readonly clock: Clock, private readonly memory: Memory) { clock.after.push(() => { if (this.all.size) this.look(); }); }
  add(o: BreakAsk): Break {
    const id = `b${this.next++}`, rows = (o.keep ?? []).map((p) => this.list.find(p)), path = o.flips ?? o.above?.[0] ?? o.below?.[0], row = path ? this.list.find(path) : null; let thing: object | null = null, event = "";
    if (o.on) { const p = o.on.split("."); event = p.at(-1)!; const kind = p[0]!, of = this.list.eventsOf(kind); if (!of[event] && !["touch", "part", "enter", "leave"].includes(event)) throw new LabError("unknown_event", `there is no event called ${o.on}`, Object.keys(of).map((e) => `${kind}.${e}`)); if (p.length === 3) thing = this.list.one(kind, p[1]!); event = `${kind}.${event}`; }
    if (!o.on && !o.when && !row && !o.error) throw new LabError("missing", "a breakpoint needs something to wait for: an event, a value or a condition");
    const says = o.error ? "an error in the game" : [o.on, o.text, o.flips && `${o.flips} flips`, o.above && `${o.above[0]} above ${o.above[1]}`, o.below && `${o.below[0]} below ${o.below[1]}`].filter(Boolean).join(" and ") + (o.for ? ` for ${o.for} s` : "");
    const b: Held = { ...o, id, hits: 0, says, on_: true, rows, row, was: row ? row.read() : undefined, since: null, fired: false, drop: [], thing, event }; for (const p of [...(o.keep ?? []), ...(path ? [path] : [])]) b.drop.push(this.memory.keep(p)); this.all.set(id, b); this.ears(); this.touching(b, o.on ?? ""); return b;
  }
  /** Set by whoever works out touches: they are only worked out for those that are waited for. */ watch: (kind: string, thing: object | null) => () => void = () => () => {};
  private touching(b: Held, on: string): void { if (/\.(touch|part)$/.test(on)) b.drop.push(this.watch(on.split(".")[0]!, b.thing)); }
  private ears(): void { const want = [...this.all.values()].some((b) => b.on); if (want && !this.hearing) this.hearing = this.list.hear((h) => this.heard(h)); else if (!want && this.hearing) { this.hearing(); this.hearing = null; } }
  remove(id: string): void { const b = this.all.get(id); if (!b) throw new LabError("unknown_break", `there is no breakpoint ${id}`, [...this.all.keys()]); for (const f of b.drop) f(); this.all.delete(id); this.ears(); } clear(): void { for (const id of [...this.all.keys()]) this.remove(id); }
  private heard(h: Happening): void { for (const b of this.all.values()) if (b.on_ && b.on && b.event === h.name && (!b.thing || b.thing === h.who) && (!b.when || this.ask(b, h))) this.hit(b, { event: h.name, who: h.who ? this.list.said(h.who) : null, e: this.list.said(h.data) }); }
  private ask(b: Held, h?: Happening): boolean { try { return Boolean(b.when!(h?.data, h?.who)); } catch (e) { b.on_ = false; this.hit(b, { broken: `the condition failed: ${(e as Error).message}` }); return false; } }
  /** An error in the game itself. */ error(says: string): void { for (const b of this.all.values()) if (b.error && b.on_) this.hit(b, { error: says }); }
  private look(): void {
    for (const b of this.all.values()) {
      if (!b.on_ || b.on || b.error) continue; let is: boolean; if (b.row) { let x: unknown; try { x = b.row.read(); } catch { continue; } if (b.flips) { is = Boolean(x) !== Boolean(b.was); b.was = x; if (is) this.hit(b, { value: this.list.said(x) }); continue; } is = b.above ? (x as number) > b.above[1] : (x as number) < b.below![1]; if (b.when && is) is = this.ask(b); } else is = this.ask(b);
      if (!is) { b.since = null; b.fired = false; continue; } if (b.fired) continue; b.since ??= this.clock.time; if (this.clock.time - b.since >= (b.for ?? 0) - 1e-9) { b.fired = true; this.hit(b, {}); }
    }
  }
  private hit(b: Held, why: Record<string, unknown>): void {
    b.hits++; if (b.hits <= (b.after ?? 0)) return; const s = { break: b.id, says: b.says, step: this.clock.steps, time: +this.clock.time.toFixed(3), ...why, ...(b.rows.length && { kept: Object.fromEntries(b.rows.map((r) => [r.path, this.list.said(r.read())])) }), ...(this.memory.tracks.size && { before: this.memory.said(10) }) };
    this.log.push(s); if (this.log.length > 500) this.log.shift(); if (b.once) { b.on_ = false; } this.onHit(b, s); if ((b.then ?? "pause") !== "note") this.clock.stop("breakpoint", s);
  }
  said(): Record<string, unknown>[] { return [...this.all.values()].map((b) => ({ id: b.id, stops: b.says, hits: b.hits, on: b.on_, then: b.then ?? "pause", ...(b.after && { after: b.after }), ...(b.once && { once: true }) })); }
}
export type { Stop };
