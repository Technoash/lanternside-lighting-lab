// The two ways anything changes without a click: a number glides, a part is faded over.
import { toGain } from "../model/math.js";

export const FADE = 0.03;
const goals = new WeakMap<AudioParam, number>();
/** Glide to a value: 63% there after `seconds`. Asking again for the same value costs nothing. */
export function glide(p: AudioParam, value: number, now: number, seconds = 0.015): void {
  if (!Number.isFinite(value)) return; const goal = goals.get(p);
  if (goal !== undefined && Math.abs(goal - value) <= Math.abs(goal) * 0.002 + 1e-6 && (value !== 0 || goal === 0)) return;
  goals.set(p, value); p.setTargetAtTime(value, now, seconds);
}
/** Jump: only for a part that is silent. */
export function place(p: AudioParam, value: number, now: number): void { goals.set(p, value); p.cancelScheduledValues(now); p.setValueAtTime(value, now); }
export const glideDb = (g: GainNode, db: number, now: number, seconds?: number): void => glide(g.gain, toGain(db), now, seconds);

/** Work for later by the audio clock, so it holds for a rendering that is not live as well. */
export class Later {
  private jobs: { at: number; run: () => void }[] = [];
  add(at: number, run: () => void): void { this.jobs.push({ at, run }); }
  step(now: number): void { if (!this.jobs.length) return; const due = this.jobs.filter((j) => j.at <= now); if (!due.length) return; this.jobs = this.jobs.filter((j) => j.at > now); for (const j of due) j.run(); }
  /** At the end of everything: do it all now. */
  flush(): void { this.step(Infinity); }
}

/** A piece of the graph with a way in and a way out. */
export interface Unit { input: AudioNode; output: AudioNode; dispose(): void }
export const unit = (input: AudioNode, output: AudioNode, ...rest: AudioNode[]): Unit => ({ input, output, dispose: () => { for (const n of [input, output, ...rest]) n.disconnect(); } });

/** A place in the chain whose contents can be changed while sound goes through it. Empty, it is a wire. */
export class Slot {
  readonly input: GainNode; readonly output: GainNode;
  private readonly ctx: BaseAudioContext; private readonly later: Later;
  private now: { gate: GainNode; unit: Unit | null };
  constructor(ctx: BaseAudioContext, later: Later, first: Unit | null = null) {
    this.ctx = ctx; this.later = later; this.input = new GainNode(ctx); this.output = new GainNode(ctx); this.now = this.wire(first); this.now.gate.gain.value = 1;
  }
  get unit(): Unit | null { return this.now.unit; }
  private wire(u: Unit | null): { gate: GainNode; unit: Unit | null } {
    const gate = new GainNode(this.ctx, { gain: 0 }); if (u) { this.input.connect(u.input); u.output.connect(gate); } else this.input.connect(gate); gate.connect(this.output); return { gate, unit: u };
  }
  swap(next: Unit | null, fade = FADE): void {
    const old = this.now, t = this.ctx.currentTime; this.now = this.wire(next); glide(this.now.gate.gain, 1, t, fade / 5); glide(old.gate.gain, 0, t, fade / 5);
    this.later.add(t + fade * 2, () => this.drop(old));
  }
  private drop(o: { gate: GainNode; unit: Unit | null }): void { this.input.disconnect(o.unit ? o.unit.input : o.gate); o.unit?.dispose(); o.gate.disconnect(); }
  dispose(): void { this.input.disconnect(); this.now.unit?.dispose(); this.now.gate.disconnect(); this.output.disconnect(); }
}
