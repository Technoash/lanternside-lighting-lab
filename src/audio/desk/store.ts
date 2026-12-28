// The mix being worked on: two versions to compare, every step undoable, kept between visits.
import type { AudioEngine } from "../engine.js";
import { checkMix, parseMix } from "../model/check.js";
import type { Mix } from "../model/types.js";

export type Side = "A" | "B";
interface Moment { side: Side; A: Mix; B: Mix }
const HERE = "sound-desk", SAVED = "sound-desk-presets";
const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, v: string): boolean => { try { localStorage.setItem(key, v); return true; } catch { return false; } };

export class Store {
  notes: string[] = [];
  private readonly engine: AudioEngine; private readonly told = new Set<() => void>(); private now: Moment; private past: Moment[] = []; private next: Moment[] = []; private last = { key: "", at: 0 }; private saving = 0;
  constructor(engine: AudioEngine, start: Mix) {
    this.engine = engine; let first = start; const kept = read(HERE); if (kept) { const r = parseMix(kept); if (r.value) first = r.value; else this.notes = ["The mix from your last visit could not be read, so this is the usual one."]; }
    this.now = { side: "A", A: first, B: start }; this.engine.load(first);
  }
  get mix(): Mix { return this.now[this.now.side]; }
  get side(): Side { return this.now.side; }
  get canUndo(): boolean { return this.past.length > 0; }
  get canRedo(): boolean { return this.next.length > 0; }
  onChange(f: () => void): void { this.told.add(f); }
  /** Change the mix. Moves of one control (the same key) close together are undone as one. */
  edit(key: string, change: (m: Mix) => void): void { const m = structuredClone(this.mix); change(m); this.put(key, checkMix(m)); }
  /** Take on a whole mix: a preset, or something pasted. */
  replace(key: string, input: unknown): void { this.put(key, checkMix(input)); }
  private put(key: string, r: { value: Mix; notes: string[] }): void {
    const at = performance.now(), joined = key === this.last.key && at - this.last.at < 700; if (!joined) { this.past.push(this.now); if (this.past.length > 200) this.past.shift(); }
    this.last = { key, at }; this.next = []; this.now = { ...this.now, [this.now.side]: r.value }; this.notes = r.notes; this.apply();
  }
  undo(): void { const m = this.past.pop(); if (m) { this.next.push(this.now); this.go(m); } }
  redo(): void { const m = this.next.pop(); if (m) { this.past.push(this.now); this.go(m); } }
  private go(m: Moment): void { this.now = m; this.last.key = ""; this.notes = []; this.apply(); }
  show(side: Side): void { if (side !== this.side) this.go({ ...this.now, side }); }
  /** Make the other side the same as this one. */
  match(): void { this.past.push(this.now); this.next = []; this.go({ ...this.now, A: this.mix, B: this.mix }); }
  private apply(): void {
    for (const n of this.engine.load(this.mix)) if (!this.notes.includes(n)) this.notes.push(n);
    clearTimeout(this.saving); this.saving = window.setTimeout(() => write(HERE, JSON.stringify(this.mix)), 300); for (const f of this.told) f();
  }
  presets(): Record<string, string> { try { const v: unknown = JSON.parse(read(SAVED) ?? "{}"); return v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter((e): e is [string, string] => typeof e[1] === "string")) : {}; } catch { return {}; } }
  save(name: string): boolean { return write(SAVED, JSON.stringify({ ...this.presets(), [name]: JSON.stringify({ ...this.mix, name }) })); }
  forget(name: string): void { const all = this.presets(); delete all[name]; write(SAVED, JSON.stringify(all)); }
}
