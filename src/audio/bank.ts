// The sounds themselves, by name: recordings, sounds worked out in code, and live instruments such as an engine.
import { evenGain } from "./model/loudness.js";
import type { Playing } from "./graph/chain.js";
import { glide } from "./graph/slot.js";

/** One array for each part. More than two parts is a sound from all round, its parts spaced evenly from left behind. */
export type Samples = (rate: number) => Float32Array[];
/** A sound with no recording: it runs until stopped, and is steered by its own named controls. */
export type Instrument = (ctx: BaseAudioContext) => { output: AudioNode; set(name: string, value: number, now: number): void; stop(at: number): void };
interface Held { buffer: AudioBuffer; gain: number }
export interface Ready { name: string; parts: Float32Array[]; gain: number }
/** Makes sounds somewhere else, such as on another thread, so that the page does not stand still for them. */
export type Workshop = (rate: number) => Promise<Ready[]>;

const bufferOf = (ctx: BaseAudioContext, parts: Float32Array[]): AudioBuffer => { const b = ctx.createBuffer(parts.length, parts[0].length, ctx.sampleRate); parts.forEach((p, i) => b.copyToChannel(p as Float32Array<ArrayBuffer>, i)); return b; };

export class SoundBank {
  private readonly makers = new Map<string, Samples>(); private readonly files = new Map<string, string>(); private readonly instruments = new Map<string, Instrument>(); private readonly held = new Map<string, Held>(); private readonly modules = new Set<string>(); private readonly workshops: Workshop[] = [];
  samples(name: string, make: Samples): this { this.makers.set(name, make); this.held.delete(name); return this; }
  /** Outside recordings must be CC0 and listed in NOTICE.md. */
  file(name: string, url: string): this { this.files.set(name, url); this.held.delete(name); return this; }
  instrument(name: string, make: Instrument): this { this.instruments.set(name, make); return this; }
  /** A file for the audio thread that some instrument needs. */
  module(url: string): this { this.modules.add(url); return this; }
  /** Tried first for anything it can make; whatever does not come is made here. */
  workshop(w: Workshop): this { this.workshops.push(w); return this; }
  names(): string[] { return [...this.makers.keys(), ...this.files.keys(), ...this.instruments.keys()]; }
  /** Makes and fetches everything before it is wanted. Gives back the names that failed: the rest still play. */
  async prepare(ctx: BaseAudioContext): Promise<string[]> {
    const failed: string[] = [];
    await Promise.all([...this.modules].map((url) => ctx.audioWorklet.addModule(url)));
    for (const w of this.workshops) try { for (const r of await w(ctx.sampleRate)) if (this.makers.has(r.name) && !this.held.has(r.name)) this.hold(r.name, bufferOf(ctx, r.parts), r.gain); } catch { /* Made here instead. */ }
    for (const [name, make] of this.makers) if (!this.held.has(name)) { try { this.hold(name, bufferOf(ctx, make(ctx.sampleRate))); } catch { failed.push(name); } }
    await Promise.all([...this.files].filter(([name]) => !this.held.has(name)).map(async ([name, url]) => { try { const r = await fetch(url); if (!r.ok) throw new Error(String(r.status)); this.hold(name, await ctx.decodeAudioData(await r.arrayBuffer())); } catch { failed.push(name); } }));
    return failed;
  }
  private hold(name: string, buffer: AudioBuffer, gain?: number): void { this.held.set(name, { buffer, gain: gain ?? evenGain(Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)), buffer.sampleRate) }); }
  has(name: string): boolean { return this.held.has(name) || this.instruments.has(name); }
  /** Seconds; an instrument has no end. */
  length(name: string): number { return this.held.get(name)?.buffer.duration ?? Infinity; }
  parts(name: string): number { return this.held.get(name)?.buffer.numberOfChannels ?? 1; }
  start(ctx: BaseAudioContext, name: string, o: { when: number; offset: number; loop: boolean; rate: number; gain: number }): Playing {
    const live = this.instruments.get(name), h = this.held.get(name), out = new GainNode(ctx, { gain: o.gain * (h?.gain ?? 1) }), level = (g: number, now: number): void => glide(out.gain, g * (h?.gain ?? 1), now, 0.02);
    if (live) { const i = live(ctx); i.output.connect(out); return { output: out, level, rate: (v, now) => i.set("rate", v, now), set: i.set, stop: (at) => { i.stop(at); } }; }
    if (!h) throw new Error(`No sound called ${name}`);
    const s = new AudioBufferSourceNode(ctx, { buffer: h.buffer, loop: o.loop, playbackRate: o.rate }); s.connect(out); s.start(o.when, o.loop ? o.offset % h.buffer.duration : Math.min(o.offset, h.buffer.duration));
    return { output: out, level, rate: (v, now) => glide(s.playbackRate, v, now, 0.02), set: () => {}, stop: (at) => { try { s.stop(at); } catch { /* Ended by itself. */ } } };
  }
}
