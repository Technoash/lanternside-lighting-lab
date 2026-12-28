// From "this happened" to what is played: which recordings, at what pitch and level, and what the game's values do to them.
import { curveAt, within } from "./math.js";
import type { Cue, Layer, Param, Values, When } from "./types.js";

export interface PlannedLayer { sound: string; db: number; pitch: number; delay: number; params: Param[] }
export interface Plan { cue: Cue; db: number; pitch: number; layers: PlannedLayer[] }
export interface Applied { db: number; /** dB that it has already taken off or put on by itself: for the loudness window, not for the sound. */ told: number; pitch: number; lowpass: number; set: Record<string, number> }

export function matches(when: When, values: Values): boolean {
  return Object.entries(when).every(([name, want]) => {
    const v = Object.hasOwn(values, name) ? values[name] : undefined; if (v === undefined) return false;
    return typeof want[0] === "number" ? typeof v === "number" && v >= want[0] && v <= (want[1] as number) : (want as string[]).includes(String(v));
  });
}
/** A value the game has not given changes nothing. */
export function applyParams(params: Param[], values: Values): Applied {
  const out: Applied = { db: 0, told: 0, pitch: 0, lowpass: Infinity, set: {} };
  for (const p of params) {
    const v = Object.hasOwn(values, p.from) ? values[p.from] : undefined; if (typeof v !== "number" || !Number.isFinite(v)) continue;
    const y = curveAt(p.curve, v);
    if (p.to === "level") out.db += y; else if (p.to === "told") out.told += y; else if (p.to === "pitch") out.pitch += y; else if (p.to === "lowpass") out.lowpass = Math.min(out.lowpass, y); else out.set[p.to] = y;
  }
  return out;
}

/** Remembers what each cue played last, so nothing repeats at once and nothing fires too often. */
export class CueDeck {
  private cues = new Map<string, Cue>();
  private readonly bags = new Map<string, { left: number[]; last: number }>();
  private readonly fired = new Map<string, number>();
  private readonly rng: () => number;
  constructor(cues: Cue[], rng: () => number) { this.rng = rng; this.load(cues); }
  load(cues: Cue[]): void { this.cues = new Map(cues.map((c) => [c.id, c])); this.bags.clear(); }
  get(id: string): Cue | undefined { return this.cues.get(id); }
  list(): Cue[] { return [...this.cues.values()]; }
  /** Null when there is no such cue, it is too soon, or no layer fits. */
  plan(id: string, values: Values, now: number): Plan | null {
    const cue = this.cues.get(id); if (!cue || now - (this.fired.get(id) ?? -Infinity) < cue.cooldown) return null;
    const layers: PlannedLayer[] = [];
    cue.layers.forEach((l, i) => {
      if (!l.sounds.length || !matches(l.when, values) || (l.chance < 1 && this.rng() >= l.chance)) return;
      layers.push({ sound: l.sounds[this.pick(`${id}/${i}`, l)], db: within(this.rng, l.level), pitch: within(this.rng, l.pitch), delay: within(this.rng, l.delay), params: l.params });
    });
    if (!layers.length) return null;
    this.fired.set(id, now);
    return { cue, db: within(this.rng, cue.level), pitch: within(this.rng, cue.pitch), layers };
  }
  private pick(key: string, l: Layer): number {
    const n = l.sounds.length; if (n === 1) return 0;
    let bag = this.bags.get(key); if (!bag) this.bags.set(key, (bag = { left: [], last: -1 }));
    if (l.pick === "order") return (bag.last = (bag.last + 1) % n);
    if (l.pick === "random") { let k = Math.floor(this.rng() * (bag.last < 0 ? n : n - 1)); if (bag.last >= 0 && k >= bag.last) k++; return (bag.last = k); }
    // Every one is heard before any comes round again, and a new round never opens with the one just heard.
    if (!bag.left.length) bag.left = l.sounds.map((_, i) => i);
    const open = bag.left.filter((i) => i !== bag.last || bag.left.length === 1), k = open[Math.floor(this.rng() * open.length)];
    bag.left = bag.left.filter((i) => i !== k); return (bag.last = k);
  }
}
