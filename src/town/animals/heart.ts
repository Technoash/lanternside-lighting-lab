// How an animal feels, and what it is like by nature. A game sets a feeling by its plain name; it comes over the animal as fast as
// that feeling does (fright at once, sleep slowly), and shows in how it is held: tail, ears, neck, legs, pace, pupils and hackles.
import { dice, mix, toward } from "./math.js";
export const FEELINGS = ["calm", "happy", "curious", "wary", "afraid", "playful", "sleepy", "cross"] as const;
export type Feeling = (typeof FEELINGS)[number];
/** What it is like, each 0 to 1, and it never changes: how brave, how full of go, how fond of company, how much it minds everything. `tempo`: its own time, so that no two are in step. */
export interface Nature { bold: number; lively: number; warm: number; keen: number; tempo: number }
export const natureOf = (seed: number, o: { bold: number; lively: number; warm: number }): Nature => { const r = dice(seed * 7 + 311), near = (x: number): number => Math.min(1, Math.max(0, x + (r() - 0.5) * 0.5)); r(); return { bold: near(o.bold), lively: near(o.lively), warm: near(o.warm), keen: 0.25 + 0.75 * r(), tempo: 0.86 + 0.28 * r() }; };
/** How a feeling is worn. `tail` how high, `wag` how far and `beat` how often a second, `ears` 1 pricked and -1 flat, `neck` up or down, `low` sunk on its legs, `spring` how much bounce in its step, `lids` how far its eyes are shut, `pupil` how wide, `raised` its hackles, `quick` how often its eyes move. */
export interface Wear { tail: number; wag: number; beat: number; ears: number; neck: number; low: number; arch: number; spring: number; lids: number; pupil: number; raised: number; quick: number }
const wear = (tail: number, wag: number, beat: number, ears: number, neck: number, low: number, arch: number, spring: number, lids: number, pupil: number, raised: number, quick: number): Wear => ({ tail, wag, beat, ears, neck, low, arch, spring, lids, pupil, raised, quick });
const DOG: Record<Feeling, Wear> = {
  calm: wear(0, 0.16, 1.0, 0, 0, 0, 0, 1, 0.17, 0.5, 0, 1), happy: wear(0.45, 1, 2.5, -0.12, 0.06, 0, 0, 1.35, 0.24, 0.55, 0, 1.3), curious: wear(0.28, 0.28, 1.4, 1, 0.14, 0, 0, 1.1, 0.12, 0.55, 0, 1.6), wary: wear(-0.25, 0.05, 0.9, -0.35, -0.06, 0.035, 0.03, 0.7, 0.10, 0.62, 0.15, 2.1),
  afraid: wear(-1.0, 0.02, 1, -1, -0.28, 0.12, 0.12, 0.5, 0.05, 0.75, 0.25, 2.6), playful: wear(0.62, 1, 3.1, 0.35, 0.08, 0.02, 0, 1.7, 0.13, 0.6, 0, 1.8), sleepy: wear(-0.28, 0.04, 0.6, -0.15, -0.20, 0.01, 0.03, 0.7, 0.55, 0.45, 0, 0.35), cross: wear(0.55, 0.14, 4.2, -0.55, -0.10, 0.02, -0.02, 0.6, 0.27, 0.55, 1, 0.6),
}, CAT: Record<Feeling, Wear> = {
  calm: wear(0, 0.30, 0.30, 0, 0, 0, 0, 1, 0.19, 0.40, 0, 1), happy: wear(2.15, 0.20, 0.5, 0.15, 0.10, -0.01, 0.04, 1.15, 0.40, 0.45, 0, 0.8), curious: wear(0.85, 0.35, 0.45, 1, 0.16, 0, 0, 1, 0.08, 0.62, 0, 1.7), wary: wear(-0.12, 0.40, 0.55, -0.25, -0.10, 0.07, 0, 0.8, 0.10, 0.72, 0.1, 2.0),
  afraid: wear(-0.55, 0.12, 0.8, -1, -0.24, 0.17, 0.10, 0.6, 0.03, 1, 0.6, 2.4), playful: wear(0.18, 0.75, 0.9, 0.8, 0, 0.05, 0, 1.4, 0.06, 0.95, 0.05, 1.8), sleepy: wear(-0.1, 0.12, 0.2, -0.1, -0.12, 0, 0.06, 0.8, 0.70, 0.30, 0, 0.3), cross: wear(0.05, 1, 1.1, -0.95, -0.12, 0.05, 0.12, 0.7, 0.26, 0.80, 0.7, 0.7),
};
const COMES: Record<Feeling, number> = { calm: 1.6, happy: 0.4, curious: 0.25, wary: 0.3, afraid: 0.12, playful: 0.3, sleepy: 3, cross: 0.25 };
export class Heart {
  name: Feeling = "calm"; how = 1; readonly now: Wear; private readonly all: Record<Feeling, Wear>; constructor(readonly cat: boolean) { this.all = cat ? CAT : DOG; this.now = { ...this.all.calm }; }
  set(name: Feeling, how = 1): void { this.name = name; this.how = how; }
  step(dt: number): void { const c = this.all.calm, w = this.all[this.name], n = this.now, k = toward(dt, COMES[this.name]); for (const q in n) { const i = q as keyof Wear; n[i] += (mix(c[i], w[i], this.how) - n[i]) * k; } }
}
