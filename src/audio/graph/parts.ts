// The parts a channel strip is made from, built from data.
import type { Band, BandType, Compressor, Effect } from "../model/types.js";
import { LAYOUTS } from "../model/place.js";
import { glide, unit, type Unit } from "./slot.js";

const KIND: Record<BandType, BiquadFilterType> = { lowcut: "highpass", highcut: "lowpass", lowshelf: "lowshelf", highshelf: "highshelf", peak: "peaking", notch: "notch" };
/** Web Audio reads Q in dB for these two, and as a plain number for the rest. */
const inDb = (t: BandType): boolean => t === "lowcut" || t === "highcut";
export const bandNode = (ctx: BaseAudioContext, b: Band): BiquadFilterNode => new BiquadFilterNode(ctx, { type: KIND[b.type], frequency: b.hz, gain: b.db, Q: inDb(b.type) ? 20 * Math.log10(b.q) : b.q });
/** While this stays the same the filters only need their numbers moved. */
export const eqShape = (bands: Band[]): string => bands.filter((b) => b.on).map((b) => b.type).join();

export interface EqUnit extends Unit { set(bands: Band[], now: number): void }
export function eqUnit(ctx: BaseAudioContext, bands: Band[]): EqUnit | null {
  const nodes = bands.filter((b) => b.on).map((b) => bandNode(ctx, b)); if (!nodes.length) return null;
  nodes.reduce((a, b) => { a.connect(b); return b; });
  return { ...unit(nodes[0], nodes[nodes.length - 1], ...nodes), set: (next, now) => next.filter((b) => b.on).forEach((b, i) => { const n = nodes[i]; glide(n.frequency, b.hz, now); glide(n.gain, b.db, now); glide(n.Q, inDb(b.type) ? 20 * Math.log10(b.q) : b.q, now); }) };
}

const worklet = (ctx: BaseAudioContext, name: string, o: AudioWorkletNodeOptions = {}): AudioWorkletNode => new AudioWorkletNode(ctx, `lab-${name}`, o);
const setAll = (n: AudioWorkletNode, values: Record<string, number>, now: number): void => { for (const [name, v] of Object.entries(values)) glide(n.parameters.get(name)!, v, now, 0.03); };
/** Tells a processor it is no longer wanted, or it would run for as long as the page does. */
const end = (n: AudioWorkletNode): void => { n.port.postMessage("end"); n.port.onmessage = null; n.disconnect(); };

export interface CompUnit extends Unit { set(c: Compressor, now: number): void; /** dB taken off just now. */ cut: number }
export function compUnit(ctx: BaseAudioContext, c: Compressor): CompUnit {
  const params = (x: Compressor): Record<string, number> => ({ threshold: x.threshold, ratio: x.ratio, knee: x.knee, attack: x.attack, release: x.release, makeup: x.makeup }), n = worklet(ctx, "compressor", { parameterData: params(c) });
  const u: CompUnit = { input: n, output: n, cut: 0, set: (x, now) => setAll(n, params(x), now), dispose: () => end(n) }; n.port.onmessage = (e: MessageEvent<number>) => { u.cut = e.data; }; return u;
}

/** A snapshot's own filters, there only on channels that some snapshot dulls. */
export interface ToneUnit extends Unit { set(lowpass: number, highpass: number, now: number): void }
export function toneUnit(ctx: BaseAudioContext, lowpass: number, highpass: number): ToneUnit {
  const lo = new BiquadFilterNode(ctx, { type: "highpass", frequency: highpass, Q: -3 }), hi = new BiquadFilterNode(ctx, { type: "lowpass", frequency: Math.min(lowpass, ctx.sampleRate / 2), Q: -3 }); lo.connect(hi);
  return { ...unit(lo, hi), set: (l, h, now) => { glide(hi.frequency, Math.min(l, ctx.sampleRate / 2), now); glide(lo.frequency, h, now); } };
}

/** Left and right pulled together or pushed apart, for each such pair of speakers. */
export interface WidthUnit extends Unit { set(width: number, now: number): void }
export function widthUnit(ctx: BaseAudioContext, channels: number, width: number): WidthUnit {
  const pairs = channels === 2 ? [[0, 1]] : channels === 6 ? [[0, 1], [4, 5]] : [[0, 1], [4, 5], [6, 7]], input = new GainNode(ctx, { channelCount: channels, channelCountMode: "explicit" }), split = new ChannelSplitterNode(ctx, { numberOfOutputs: channels }), merge = new ChannelMergerNode(ctx, { numberOfInputs: channels }); input.connect(split);
  const own: GainNode[] = [], across: GainNode[] = [];
  for (const [l, r] of pairs) for (const [from, to] of [[l, r], [r, l]]) { const a = new GainNode(ctx, { gain: 0.5 + width / 2 }), b = new GainNode(ctx, { gain: 0.5 - width / 2 }); split.connect(a, from); a.connect(merge, 0, from); split.connect(b, from); b.connect(merge, 0, to); own.push(a); across.push(b); }
  for (let c = 0; c < channels; c++) if (!pairs.flat().includes(c)) split.connect(merge, c, c);
  return { ...unit(input, merge, split, ...own, ...across), set: (w, now) => { for (const g of own) glide(g.gain, 0.5 + w / 2, now); for (const g of across) glide(g.gain, 0.5 - w / 2, now); } };
}

/** The room as an effect hears it. */
export interface RoomSound { seconds: number; size: number; damping: number }
export interface EffectUnit extends Unit { set(e: Effect, room: RoomSound, now: number): void }
export function effectUnit(ctx: BaseAudioContext, e: Effect, channels: number): EffectUnit {
  if (e.type === "echo") {
    const input = new GainNode(ctx), delay = new DelayNode(ctx, { maxDelayTime: 2, delayTime: e.time }), low = new BiquadFilterNode(ctx, { type: "lowpass", frequency: e.damping, Q: -3 }), back = new GainNode(ctx, { gain: e.feedback }); input.connect(delay).connect(low).connect(back).connect(delay);
    return { ...unit(input, low, delay, back), set: (x, _room, now) => { if (x.type !== "echo") return; glide(delay.delayTime, x.time, now, 0.2); glide(low.frequency, x.damping, now); glide(back.gain, x.feedback, now); } };
  }
  const params = (x: Effect, room: RoomSound): Record<string, number> => (x.type !== "reverb" ? {} : { predelay: x.predelay, ...(x.follow ? { seconds: room.seconds, size: room.size, damping: room.damping } : { seconds: x.seconds, size: x.size, damping: x.damping }) });
  const n = worklet(ctx, "reverb", { outputChannelCount: [channels], channelCount: 2, channelCountMode: "explicit" }); setAll(n, params(e, { seconds: 0.5, size: 1, damping: 6000 }), ctx.currentTime);
  return { input: n, output: n, set: (x, room, now) => { for (const [k, v] of Object.entries(params(x, room))) glide(n.parameters.get(k)!, v, now, 0.25); }, dispose: () => end(n) };
}

export interface Level { peak: number; rms: number }
/** One listener for every channel's level. */
export class MeterBank {
  readonly levels = new Map<string, Level>(); /** The audio clock at the last reading. */ time = 0;
  private readonly node: AudioWorkletNode; private readonly taps: AudioNode[] = [];
  constructor(ctx: BaseAudioContext, sources: [string, AudioNode][]) {
    this.node = worklet(ctx, "meters", { numberOfInputs: sources.length, numberOfOutputs: 1, outputChannelCount: [1] }); this.node.connect(ctx.destination); // Its output is silence: without somewhere to go it would never be run.
    sources.forEach(([id, n], i) => { n.connect(this.node, 0, i); this.taps.push(n); this.levels.set(id, { peak: 0, rms: 0 }); }); const ids = sources.map(([id]) => id);
    this.node.port.onmessage = (e: MessageEvent<{ time: number; peak: Float32Array; rms: Float32Array }>) => { this.time = e.data.time; ids.forEach((id, i) => { const l = this.levels.get(id)!; l.peak = e.data.peak[i]; l.rms = e.data.rms[i]; }); };
  }
  dispose(): void { for (const t of this.taps) try { t.disconnect(this.node); } catch { /* The strip went first. */ } end(this.node); }
}

export interface Loudness { momentary: number; short: number; whole: number; /** dB the limiter took off at most. */ cut: number; peak: number }
export class LimiterPart {
  readonly node: AudioWorkletNode; loudness: Loudness = { momentary: -120, short: -120, whole: -120, cut: 0, peak: -120 };
  constructor(ctx: BaseAudioContext, l: { ceiling: number; release: number }) { this.node = worklet(ctx, "limiter", { parameterData: { ceiling: l.ceiling, release: l.release } }); this.node.port.onmessage = (e: MessageEvent<Loudness>) => { this.loudness = e.data; }; }
  set(l: { ceiling: number; release: number }, now: number): void { setAll(this.node, { ceiling: l.ceiling, release: l.release }, now); }
  clear(): void { this.node.port.postMessage("clear"); }
  dispose(): void { end(this.node); }
}
export const speakers = (o: "headphones" | keyof typeof LAYOUTS): number => (o === "headphones" ? 2 : LAYOUTS[o].length);
