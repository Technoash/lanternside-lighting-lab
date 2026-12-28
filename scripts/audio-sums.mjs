// What can be said about a sound without hearing it. Used by the tests and by audio-town.mjs.
export const RATE = 48000, db = (x) => 20 * Math.log10(Math.max(x, 1e-9)), rms = (d, a = 0, z = d.length) => { let s = 0; for (let i = a; i < z; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, z - a)); }, peak = (d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
/** In place, a power of two long. */
export function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const w = (-2 * Math.PI) / len, half = len >> 1, C = new Float64Array(half), S = new Float64Array(half); for (let k = 0; k < half; k++) { C[k] = Math.cos(w * k); S[k] = Math.sin(w * k); } for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) { const a = i + k, b = a + half, x = re[b] * C[k] - im[b] * S[k], y = re[b] * S[k] + im[b] * C[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
export function power(d, size = 8192) { const out = new Float64Array(size / 2); let n = 0; for (let at = 0; at + size <= Math.max(size, d.length); at += size / 2) { const re = new Float64Array(size), im = new Float64Array(size); for (let i = 0; i < size; i++) re[i] = (d[at + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size)); fft(re, im); for (let k = 0; k < size / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k]; n++; } return out.map((x) => (x / n) * (8 / 3) * 2 / (size * size)); }
export const OCTAVES = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
/** dB in each octave. */
export const octaves = (d, centres = OCTAVES) => { const p = power(d), hz = RATE / (p.length * 2); return centres.map((c) => { let s = 0; for (let k = Math.ceil(c / Math.SQRT2 / hz); k < (c * Math.SQRT2) / hz; k++) s += p[k]; return 10 * Math.log10(s + 1e-18); }); };
const A = (f) => { const f2 = f * f; return 2 + 20 * Math.log10((12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2))); };
/** As loud as an ear would make it, in dB against full scale. */
export const weighed = (d) => { const p = power(d), hz = RATE / (p.length * 2); let s = 0; for (let k = 1; k < p.length; k++) s += p[k] * 10 ** (A(k * hz) / 10); return 10 * Math.log10(s + 1e-18); };
/** Hz below which half the power lies, by ear's weighting. */
export const middle = (d) => { const p = power(d), hz = RATE / (p.length * 2), w = Array.from(p, (x, k) => (k ? x * 10 ** (A(k * hz) / 10) : 0)), all = w.reduce((a, x) => a + x, 0); let s = 0; for (let k = 0; k < w.length; k++) if ((s += w[k]) >= all / 2) return k * hz; return 0; };
export const crest = (d) => db(peak(d) / rms(d));
/** Does it come round again? The highest likeness between the sound and itself later on, from `from` seconds: 1 is the same again. Of its own wave, and of its loudness. */
export function again(d, from, step = 480) {
  const like = (x, lag0) => { const n = x.length, size = 2 ** Math.ceil(Math.log2(n * 2)), re = new Float64Array(size), im = new Float64Array(size), mean = x.reduce((a, b) => a + b, 0) / n; for (let i = 0; i < n; i++) re[i] = x[i] - mean; fft(re, im); for (let i = 0; i < size; i++) { re[i] = re[i] * re[i] + im[i] * im[i]; im[i] = 0; } fft(re, im); let best = 0, at = 0; for (let lag = lag0; lag < n * 0.6; lag++) { const v = (re[lag] / re[0]) * (n / (n - lag)); if (v > best) { best = v; at = lag; } } return [best, at]; };
  const env = Float64Array.from({ length: Math.floor(d.length / step) }, (_, i) => Math.log(rms(d, i * step, (i + 1) * step) + 1e-6)), [w, at] = like(d, Math.round(from * RATE)), [e, eat] = like(env, Math.round((from * RATE) / step)); return { wave: w, waveAt: at / RATE, loudness: e, loudnessAt: (eat * step) / RATE };
}
/** The sharpest jump from one sample to the next, against the size of the sound round about. A cut in a steady sound stands far above the rest. */
export const jump = (d) => { let worst = 0; for (let i = 2; i < d.length; i++) worst = Math.max(worst, Math.abs(d[i] - 2 * d[i - 1] + d[i - 2])); return worst; };
export function wav(channels, rate = RATE) { const n = channels[0].length, c = channels.length, b = Buffer.alloc(44 + n * c * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * c * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(c, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * c * 2, 28); b.writeUInt16LE(c * 2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * c * 2, 40); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[k][i])) * 32767), 44 + (i * c + k) * 2); return b; }

// The audio thread, played by hand: live.js as it stands, a block at a time.
const made = {};
let times = 0;
/** Loaded afresh each time, so that its random numbers start from the same place: what one sound does never hangs on what was played before it. */
export const live = async () => { Object.assign(globalThis, { sampleRate: RATE, currentTime: 0, AudioWorkletProcessor: class { constructor() { this.port = { postMessage() {} }; } }, registerProcessor: (n, c) => { made[n] = c; } }); await import(`../src/audio/town/live.js?${times++}`); return made; };
/** `values`: numbers, or functions of the time. */
export async function play(name, options, seconds, values, parts = 1) {
  const P = (await live())[`town-${name}`], p = new P({ processorOptions: options }), N = Math.ceil((seconds * RATE) / 128), out = Array.from({ length: parts }, () => new Float32Array(N * 128)), par = Object.fromEntries((P.parameterDescriptors ?? []).map((d) => [d.name, new Float32Array([d.defaultValue])])), t0 = process.hrtime.bigint();
  for (let b = 0; b < N; b++) { const t = (b * 128) / RATE; globalThis.currentTime = t; for (const k in values) par[k][0] = typeof values[k] === "function" ? values[k](t) : values[k]; if (p.process([], [out.map((c) => c.subarray(b * 128, b * 128 + 128))], par) === false) break; }
  out.cost = Number(process.hrtime.bigint() - t0) / 1000 / N; return out;
}
