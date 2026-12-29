// Boats, as heard: their engines, the sea along their sides, what they hit, and a paddle. The sums are in marine.js.
import type { AudioEngine, Handle } from "../engine.js";
import type { Instrument, SoundBank } from "../bank.js";
import { glide } from "../graph/slot.js";
import { cue, layer } from "../model/defaults.js";
import { clamp, type Vec3 } from "../model/math.js";
import type { Cue, Layer } from "../model/types.js";
import marineUrl from "./marine.js?url";
import { TAKES } from "./made.js";
/** One craft, as far as an ear cares. `events` are taken off the list as they are heard. */
export interface Floating { at: Vec3; shown: boolean; engine: "prop" | "jet" | null; /** 0 off, 1 running. */ on: number; turn: number; load: number; deep: number; speed: number; /** 0 a canoe, 1 a launch. */ size: number; events: { what: "slap" | "dip" | "lift" | "knock"; at: Vec3; hard: number }[] }
const live = (kind: string, slow: number, options: Record<string, unknown> = {}): Instrument => (ctx) => { const n = new AudioWorkletNode(ctx, `town-${kind}`, { numberOfInputs: 0, outputChannelCount: [1], processorOptions: options }); return { output: n, set: (name, v, now) => { const p = n.parameters.get(name); if (p) glide(p, v, now, slow); }, stop: (at) => n.port.postMessage(at) }; };
export const afloatBank = (b: SoundBank): SoundBank => b.module(marineUrl).instrument("boat.prop", live("marine", 0.05, { of: "prop" })).instrument("boat.jet", live("marine", 0.04, { of: "jet" })).instrument("boat.wash", live("wash", 0.08));
type P = Layer["params"][number];
const as = (name: string, lo = 0, hi = 1): P => ({ from: name, to: name, curve: [[lo, lo], [hi, hi]] }), told = (from: string, curve: [number, number][]): P => ({ from, to: "told", curve }), takes = (n: string, many: number): string[] => Array.from({ length: many }, (_, i) => `${n}.${i}`), hard = (soft: number, full: number): P => ({ from: "hard", to: "level", curve: [[0, soft], [0.4, (soft * 0.35 + full * 0.65)], [1, full]] });
const engine = (of: string, name: string, loud: number): Cue => cue(`boat-${of}`, { name, channel: "cars", loud, priority: 2, loop: true, fadeIn: 0.12, fadeOut: 0.5, max: 3, full: "refuse", size: 1.2, near: 2, far: 420, layers: [layer({ sounds: [`boat.${of}`] })], params: [as("turn", 0, 1.3), as("load"), as("deep"), told("turn", [[0, -14], [0.2, -6], [0.5, -2], [1, 1.5]])] });
export const afloatCues = (): Cue[] => [
  engine("prop", "Outboard", 78), engine("jet", "Jet ski", 80),
  cue("boat-wash", { name: "Water along a hull", channel: "cars", loud: 72, priority: 1, loop: true, fadeIn: 0.3, fadeOut: 0.6, max: 4, full: "quietest", size: 2.5, near: 2, far: 160, layers: [layer({ sounds: ["boat.wash"] })], params: [as("speed", 0, 30), as("size"), as("rough"), told("speed", [[0, -28], [1.4, -23], [3, -17], [6, -6], [10, 0], [16, 3]])] }),
  cue("boat-slap", { name: "Hull on a wave", channel: "cars", loud: 78, priority: 1, max: 3, full: "quietest", size: 2, near: 2, far: 200, level: [-2, 0], layers: [layer({ sounds: takes("thud", 3), pitch: [-9, -5] }), layer({ sounds: takes("splash", 6), pitch: [-12, -7], level: [-6, -2], delay: [0.01, 0.05] }), layer({ sounds: takes("splash", 6), pitch: [-7, -2], level: [-10, -5], delay: [0.09, 0.2] })], params: [hard(-22, 2)] }),
  cue("boat-knock", { name: "Hull against something", channel: "cars", loud: 72, max: 3, full: "quietest", size: 1.2, near: 1.5, far: 90, layers: [layer({ sounds: takes("thud", 3), pitch: [-4, 0] }), layer({ sounds: takes("heel.shoes.hollow", TAKES), pitch: [-11, -7], level: [-6, -2] })], params: [hard(-18, 3)] }),
  cue("paddle-dip", { name: "Paddle", channel: "steps", loud: 58, max: 4, full: "quietest", size: 0.4, near: 1.2, far: 40, pitch: [-7, -3], level: [-3, 0], layers: [layer({ sounds: takes("splash", 6) })], params: [hard(-12, 2)] }),
  cue("paddle-lift", { name: "Drips off a paddle", channel: "steps", loud: 50, max: 4, full: "quietest", size: 0.4, near: 1.2, far: 25, layers: [0, 0.10, 0.23, 0.42].map((t, i) => layer({ sounds: takes("splash", 6), pitch: [4, 11], level: [-6 - i * 4, -2 - i * 4], delay: [t, t + 0.09] })) }),
];
const HEARD = { slap: "boat-slap", knock: "boat-knock", dip: "paddle-dip", lift: "paddle-lift" } as const, FAR = 420, away = (a: Vec3, b: Vec3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export class Afloats {
  private readonly held = new Map<Floating, { engine: Handle | null; wash: Handle | null }>();
  step(audio: AudioEngine, list: readonly Floating[], eye: Vec3, wind: number): void {
    for (const b of list) {
      let h = this.held.get(b); if (!h) this.held.set(b, (h = { engine: null, wash: null })); const d = away(b.at, eye), near = b.shown && d < FAR; for (const e of b.events) if (near) audio.cue(HEARD[e.what], { at: { ...e.at }, values: { hard: e.hard } }); b.events.length = 0;
      if (near && b.engine && b.on > 0.05) { const v = { turn: b.turn, load: b.load, deep: b.deep }; if (h.engine?.alive) h.engine.set(v); else h.engine = audio.cue(`boat-${b.engine}`, { follow: b.at, values: v }); } else if (h.engine) { h.engine.stop(); h.engine = null; }
      const v = Math.abs(b.speed), w = { speed: v, size: b.size, rough: clamp(0.25 + wind * 0.08, 0, 1) }; if (b.shown && d < (v > 1 ? 160 : 22)) { if (h.wash?.alive) h.wash.set(w); else h.wash = audio.cue("boat-wash", { follow: b.at, values: w }); } else if (h.wash) { h.wash.stop(); h.wash = null; }
    }
  }
}
