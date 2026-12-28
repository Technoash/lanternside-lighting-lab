// Test signals for the desk and the measuring scripts, all worked out here from numbers. They are not the town's sounds.
import { SoundBank, type Instrument, type Samples } from "./bank.js";
import { cue, layer } from "./model/defaults.js";
import { random, smoothstep } from "./model/math.js";
import { glide } from "./graph/slot.js";
import type { Cue } from "./model/types.js";

const fill = (rate: number, seconds: number, f: (t: number, i: number) => number): Float32Array => Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) => f(i / rate, i));
/** Noise with its top taken off. */
function dull(d: Float32Array, rate: number, hz: number): Float32Array { const a = 1 - Math.exp((-2 * Math.PI * hz) / rate); let y = 0; return d.map((x) => (y += (x - y) * a)); }
/** Joins the end to the beginning, so a loop has no seam. */
function seamless(d: Float32Array, rate: number, seconds = 0.25): Float32Array { const n = Math.round(rate * seconds), out = d.slice(0, d.length - n); for (let i = 0; i < n; i++) { const t = (i / n) * (Math.PI / 2); out[i] = d[i] * Math.sin(t) + d[out.length + i] * Math.cos(t); } return out; }
const noise = (seed: number): (() => number) => { const r = random(seed); return () => r() * 2 - 1; };

/** A short knock: a struck body and a little grit. */
const knock = (seed: number, hz: number, body: number, grit: number, top: number): Samples => (rate) => {
  const n = noise(seed), g = dull(fill(rate, 0.35, () => n()), rate, top);
  return [fill(rate, 0.35, (t, i) => smoothstep(t / 0.0008) * smoothstep((0.35 - t) / 0.05) * (body * Math.sin(2 * Math.PI * hz * t * (1 - t)) * Math.exp(-t * 28) + grit * g[i] * Math.exp(-t * 45)))];
};
const wash = (seed: number, top: number, parts: number): Samples => (rate) => Array.from({ length: parts }, (_, k) => { const n = noise(seed + k); return seamless(dull(fill(rate, 6.25, () => n()), rate, top), rate); });
/** Buzz in bursts at the pace of talk, with pauses. For setting the ducking; it says nothing. */
const pace: Samples = (rate) => {
  const r = random(21), beats: [number, number, number][] = []; let t = 0.1; while (t < 5) { const long = 0.1 + r() * 0.14; beats.push([t, long, 110 + r() * 50]); t += long + 0.03 + (r() < 0.16 ? 0.5 : 0); }
  let phase = 0; const n = noise(22);
  return [dull(fill(rate, 6, (at) => { const b = beats.find(([s, l]) => at >= s && at < s + l); if (!b) return 0; const k = (at - b[0]) / b[1]; phase += b[2] / rate; return Math.sin(Math.PI * k) * (2 * (phase % 1) - 1 + 0.15 * n()); }), rate, 1800)];
};
const motor: Instrument = (ctx) => {
  const out = new GainNode(ctx, { gain: 0.35 }), low = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 900 }), a = new OscillatorNode(ctx, { type: "sawtooth", frequency: 45 }), b = new OscillatorNode(ctx, { type: "square", frequency: 22.5 });
  a.connect(low); b.connect(low); low.connect(out); a.start(); b.start();
  return { output: out, set: (name, v, now) => { if (name !== "revs") return; const hz = v / 30; glide(a.frequency, hz, now, 0.04); glide(b.frequency, hz / 2, now, 0.04); glide(low.frequency, 400 + hz * 14, now, 0.04); }, stop: (at) => { a.stop(at); b.stop(at); } };
};

export function testBank(): SoundBank {
  const b = new SoundBank();
  for (let k = 0; k < 4; k++) { b.samples(`test.hard.${k}`, knock(30 + k, 210 + k * 17, 0.5, 0.9, 7000)); b.samples(`test.soft.${k}`, knock(40 + k, 95 + k * 9, 0.9, 0.35, 900)); }
  return b.samples("test.tick", knock(1, 1800, 0.4, 1, 14000)).samples("test.noise", wash(5, 5000, 1)).samples("test.wash", wash(9, 3500, 4)).samples("test.pace", pace)
    .samples("test.tone", (rate) => [fill(rate, 1, (t) => 0.5 * Math.sin(2 * Math.PI * 440 * t))]).samples("test.blast", (rate) => { const n = noise(61), g = dull(fill(rate, 1.4, () => n()), rate, 2500); return [g.map((x, i) => x * smoothstep(i / rate / 0.002) * Math.exp((-i / rate) * 5))]; }).instrument("test.motor", motor);
}

const names = (kind: string): string[] => [0, 1, 2, 3].map((k) => `test.${kind}.${k}`);
export const testCues = (): Cue[] => [
  cue("test-tick", { name: "Tick", channel: "town", loud: 68, layers: [layer({ sounds: ["test.tick"] })] }),
  cue("test-noise", { name: "Steady noise", channel: "town", loud: 62, loop: true, fadeIn: 0.05, fadeOut: 0.2, layers: [layer({ sounds: ["test.noise"] })] }),
  cue("test-tone", { name: "Steady tone", channel: "town", loud: 62, loop: true, fadeIn: 0.05, fadeOut: 0.2, layers: [layer({ sounds: ["test.tone"] })] }),
  cue("test-step", { name: "Steps", channel: "steps", loud: 56, pitch: [-1.5, 1.5], level: [-3, 0], max: 6, layers: [
    layer({ sounds: names("hard"), when: { surface: ["default", "asphalt", "brick", "ceramic", "concrete", "glass", "metal", "paintedmetal", "plaster", "rock", "wood"] } }), layer({ sounds: names("soft"), when: { surface: ["bark", "carpet", "cloth", "dirt", "foliage", "grass", "gravel", "mud", "sand", "snow", "water"] } }),
  ], params: [{ from: "speed", to: "level", curve: [[0.5, -8], [1.4, 0], [5, 7]] }] }),
  cue("test-pace", { name: "Talk-paced buzz", channel: "voice", loud: 65, loop: true, fadeIn: 0.02, fadeOut: 0.1, size: 0.3, cone: { inner: 120, outer: 300, outerDb: -8 }, layers: [layer({ sounds: ["test.pace"] })] }),
  cue("test-motor", { name: "Motor", channel: "cars", loud: 72, loop: true, fadeIn: 0.1, fadeOut: 0.3, size: 3, layers: [layer({ sounds: ["test.motor"] })], params: [{ from: "revs", to: "revs", curve: [[600, 600], [7000, 7000]] }, { from: "revs", to: "level", curve: [[600, -8], [4000, 0], [7000, 4]] }] }),
  cue("test-wash", { name: "Noise all round", channel: "weather", loud: 60, loop: true, place: "bed", fadeIn: 0.8, fadeOut: 0.8, max: 1, full: "refuse", layers: [layer({ sounds: ["test.wash"] })], params: [{ from: "rain", to: "level", curve: [[0, -24], [0.3, -9], [1, 0]] }] }),
  cue("test-blast", { name: "Blast", channel: "town", loud: 102, priority: 4, layers: [layer({ sounds: ["test.blast"] })] }),
  cue("test-press", { name: "Button", channel: "interface", loud: 60, place: "direct", layers: [layer({ sounds: ["test.tick"] })] }),
  cue("test-music", { name: "Tone on the music channel", channel: "music", loud: 60, place: "direct", loop: true, fadeIn: 0.3, fadeOut: 0.3, max: 1, full: "refuse", layers: [layer({ sounds: ["test.tone"] })] }),
];
