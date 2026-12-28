// The nodes behind one playing sound. Kept and used again, all but the part that places it: the browser's head
// filter goes on sounding from its old direction for about 45 ms (measured), so each start gets a new one.
//   sources → pre → walls and air → dry → place → channel
//               └→ wet → channel's reverb sends
import { toGain } from "../model/math.js";
import type { Strip } from "./strip.js";
import { glide, place, Slot, type Later, type Unit } from "./slot.js";

export interface Playing { output: AudioNode; /** Speed, where 1 is as recorded. */ rate(value: number, now: number): void; level(gain: number, now: number): void; set(name: string, value: number, now: number): void; stop(at: number): void }

export class Chain {
  private readonly pre: GainNode; private readonly filter: BiquadFilterNode; private readonly dry: GainNode; private readonly wet: GainNode; private readonly ctx: BaseAudioContext; private readonly later: Later;
  private seat: Slot | null = null; private sources: Playing[] = [];
  constructor(ctx: BaseAudioContext, later: Later) {
    this.ctx = ctx; this.later = later; this.pre = new GainNode(ctx); this.filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 20000, Q: -3 }); this.dry = new GainNode(ctx, { gain: 0 }); this.wet = new GainNode(ctx, { gain: 0 });
    this.pre.connect(this.filter).connect(this.dry); this.pre.connect(this.wet);
  }
  get unit(): Unit | null { return this.seat?.unit ?? null; }
  /** Sound begins at once at its true level, so an attack stays sharp; `fade` is for coming in part-way. */
  begin(strip: Strip, unit: Unit, sources: Playing[], parts: number, dryDb: number, wetDb: number, hz: number, fade: number): void {
    const t = this.ctx.currentTime; this.sources = sources; this.pre.channelCount = parts; this.pre.channelCountMode = "explicit"; this.pre.channelInterpretation = parts > 2 ? "discrete" : "speakers";
    this.seat = new Slot(this.ctx, this.later, unit); this.dry.connect(this.seat.input); this.seat.output.connect(strip.input); this.wet.connect(strip.wetInput); place(this.filter.frequency, hz, t);
    for (const [g, db] of [[this.dry, dryDb], [this.wet, wetDb]] as const) if (fade > 0) { place(g.gain, 0, t); glide(g.gain, toGain(db), t, fade / 3); } else place(g.gain, toGain(db), t);
    for (const s of sources) s.output.connect(this.pre);
  }
  reseat(unit: Unit): void { this.seat?.swap(unit); }
  set(dryDb: number, wetDb: number, hz: number, now: number, seconds: number): void { glide(this.dry.gain, toGain(dryDb), now, seconds); glide(this.wet.gain, toGain(wetDb), now, seconds); glide(this.filter.frequency, hz, now, 0.03); }
  /** Fade out, then `free` when it can be used again. */
  end(fade: number, free: (c: Chain) => void): void {
    const t = this.ctx.currentTime, { sources, seat } = this; glide(this.dry.gain, 0, t, fade / 6); glide(this.wet.gain, 0, t, fade / 6); for (const s of sources) s.stop(t + fade * 1.5); this.sources = [];
    this.later.add(t + fade * 1.5 + 0.02, () => { for (const s of sources) s.output.disconnect(); this.dry.disconnect(); this.wet.disconnect(); seat?.dispose(); if (this.seat === seat) this.seat = null; free(this); });
  }
  dispose(): void { for (const s of this.sources) { s.stop(0); s.output.disconnect(); } this.seat?.dispose(); for (const n of [this.pre, this.filter, this.dry, this.wet]) n.disconnect(); }
}
