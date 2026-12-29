// The siren, worked out in code: two calls of this force's own, each an endless loop. The long one leans up slowly and lets
// itself down; the quick one is two rising notes and a rest between them.
import type { SoundBank } from "../audio/bank.js";
import { cue, layer } from "../audio/model/defaults.js";
import type { Cue } from "../audio/model/types.js";
const smooth = (t: number): number => t * t * (3 - 2 * t);
/** How high it is, in hertz, `t` of the way round (0 to 1), and how loud. Both begin where they end, or the loop would click. */
export const CALLS = {
  long: { seconds: 5.2, at: (t: number): [number, number] => [560 + 640 * (t < 0.42 ? smooth(t / 0.42) : t < 0.52 ? 1 : 1 - smooth((t - 0.52) / 0.48)), 1] },
  quick: { seconds: 0.92, at: (t: number): [number, number] => { const h = t % 0.5, k = h * 2, up = t < 0.5 ? 0 : 1; return [(up ? 830 : 660) + 210 * smooth(Math.min(1, k * 1.25)), k < 0.06 ? smooth(k / 0.06) : k > 0.86 ? smooth((1 - k) / 0.14) : 1]; } },
} as const;
export type Call = keyof typeof CALLS;
/** A horn driven hard: a whole number of waves fits the loop, whatever the pitch does on the way. */
export function voice(which: Call, rate: number): Float32Array[] {
  const { seconds, at } = CALLS[which], n = Math.round(seconds * rate), out = new Float32Array(n), f = new Float64Array(n); let sum = 0; for (let i = 0; i < n; i++) sum += f[i] = at(i / n)[0] / rate; const fit = Math.round(sum) / sum; let p = 0;
  for (let i = 0; i < n; i++) { const w = p * Math.PI * 2, hz = f[i]! * rate; let s = 0; for (let k = 1; k <= 7 && hz * k < rate * 0.42; k++) { const throat = Math.exp(-(((hz * k - 1750) / 1500) ** 2)); s += (Math.sin(w * k + k * k * 0.3) / k) * (0.35 + throat); } out[i] = Math.tanh(s * 1.3) * 0.7 * at(i / n)[1]; p += f[i]! * fit; } return [out];
}
export function policeBank(bank: SoundBank): SoundBank { for (const w of Object.keys(CALLS) as Call[]) bank.samples(`police.${w}`, (rate) => voice(w, rate)); return bank; }
export const policeCues = (): Cue[] => [cue("police.motor", { name: "Motorbike", channel: "cars", loud: 80, priority: 2, loop: true, fadeIn: 0.05, fadeOut: 0.3, max: 2, full: "refuse", size: 1.2, layers: [layer({ sounds: ["engine"] })], params: [{ from: "revs", to: "revs", curve: [[0, 0], [9000, 9000]] }, { from: "load", to: "load", curve: [[0, 0], [1, 1]] }, { from: "revs", to: "level", curve: [[300, -10], [1100, -5], [3000, 0], [8000, 7]] }, { from: "load", to: "level", curve: [[0, -5], [0.3, 0], [1, 4]] }] }), ...(Object.keys(CALLS) as Call[]).map((w) => cue(`police.${w}`, { name: w === "long" ? "Siren, long call" : "Siren, quick call", channel: "cars", loud: 98, priority: 2, loop: true, fadeIn: 0.06, fadeOut: 0.25, max: 2, full: "refuse", size: 1, near: 3, far: 700, layers: [layer({ sounds: [`police.${w}`] })], params: [{ from: "within", to: "level", curve: [[0, 0], [1, -17]] }] }))];
