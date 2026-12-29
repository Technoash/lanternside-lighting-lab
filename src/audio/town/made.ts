// The town's short sounds, each worked out once from numbers: footfalls in parts, cloth, birds. Plain sums with no Web
// Audio, so they can be made on another thread (made.worker.ts) and tested in Node.
import type { Samples } from "../bank.js";
import { random, smoothstep } from "../model/math.js";

const TAU = Math.PI * 2;
type Rng = () => number;
const pitch = (r: Rng, lo: number, hi: number): number => lo * (hi / lo) ** r(), between = (r: Rng, lo: number, hi: number): number => lo + (hi - lo) * r();
const blank = (rate: number, seconds: number): Float32Array => new Float32Array(Math.round(rate * seconds));
/** Noise between two frequencies, 12 dB an octave outside them. `loud` is its size over time, whatever the frequencies. */
function hiss(d: Float32Array, rate: number, r: Rng, lo: number, hi: number, loud: (t: number) => number): void {
  const a = 1 - Math.exp((-TAU * hi) / rate), b = 1 - Math.exp((-TAU * lo) / rate), even = 2.1 / Math.sqrt(Math.max(100, hi - lo) / 24000); let y = 0, z = 0, x = 0, w = 0;
  for (let i = 0; i < d.length; i++) { y += (r() * 2 - 1 - y) * a; z += (y - z) * a; x += (z - x) * b; const h = z - x; w += (h - w) * b; const g = loud(i / rate); if (g) d[i] += (h - w) * g * even; }
}
/** One struck thing ringing down: `ring` is seconds to fall 8.7 dB. A soft blow takes `contact` seconds and leaves the top out. */
function ring(d: Float32Array, rate: number, at: number, hz: number, fall: number, loud: number, contact: number): void {
  const g = loud / (1 + (2 * hz * contact) ** 2), from = Math.round(at * rate), n = Math.min(d.length, from + Math.round(fall * 8 * rate)); for (let i = Math.max(0, from); i < n; i++) { const t = (i - from) / rate; d[i] += g * Math.sin(TAU * hz * t) * Math.exp(-t / fall) * (contact > 0 ? smoothstep(t / contact) : 1); }
}
/** To nothing at the very end, whatever is left. */
const close = (d: Float32Array, rate: number, seconds = 0.02): Float32Array[] => { const n = Math.round(rate * seconds); for (let i = 0; i < n; i++) d[d.length - 1 - i] *= smoothstep(i / n); d[0] = 0; return [d]; };

// ---- Footfalls ----
export const SHOES = ["shoes", "sandals", "thongs", "clogs"] as const;
export type Shoe = (typeof SHOES)[number];
/** What is under the foot, as far as a blow goes. */
export const FLOORS = ["hard", "hollow", "ringing", "soft"] as const;
export type Floor = (typeof FLOORS)[number];
/** What lies on it, as far as grit and rub go. */
export const TOPS = ["paving", "tile", "boards", "plate", "carpet", "grass", "gravel", "dirt", "sand"] as const;
export type Top = (typeof TOPS)[number];
export const TAKES = 4;

/** `contact`: how long the blow takes, which is how soft the sole is. `own`: what rings in the shoe itself. */
const SOLE: Record<Shoe, { contact: number; own: [number, number, number][]; slap: number }> = {
  shoes: { contact: 0.0032, own: [[190, 0.009, 0.5], [340, 0.006, 0.3]], slap: 0.10 },
  sandals: { contact: 0.0014, own: [[290, 0.008, 0.45], [620, 0.005, 0.35]], slap: 0.3 },
  thongs: { contact: 0.0022, own: [[230, 0.007, 0.4], [480, 0.005, 0.3]], slap: 0.42 },
  clogs: { contact: 0.0005, own: [[430, 0.014, 0.6], [880, 0.011, 0.6], [1510, 0.007, 0.4]], slap: 0.22 },
};
const FLOOR: Record<Floor, { thump: number; modes: [number, number, number][]; give: number }> = {
  hard: { thump: 0.3 /* Stone and road hardly move, so little of the weight is heard. */, modes: [], give: 0 },
  hollow: { thump: 0.8, modes: [[92, 0.045, 0.9], [168, 0.04, 0.7], [262, 0.03, 0.5], [415, 0.02, 0.35]], give: 0.0004 },
  ringing: { thump: 0.35, modes: [[215, 0.09, 0.35], [470, 0.12, 0.4], [905, 0.10, 0.4], [1480, 0.075, 0.3], [2360, 0.05, 0.22], [3420, 0.03, 0.14]], give: 0 },
  soft: { thump: 1, modes: [], give: 0.006 },
};
/** The heel coming down, or the ball of the foot after it, which is lighter, quicker and wider. */
const fall = (seed: number, shoe: Shoe, floor: Floor, toe: boolean): Samples => (rate) => {
  const r = random(seed), s = SOLE[shoe], f = FLOOR[floor], d = blank(rate, floor === "ringing" ? 0.6 : floor === "hollow" ? 0.32 : 0.2), contact = (s.contact + f.give) * between(r, 0.85, 1.2) * (toe ? 1.25 : 1), off = between(r, 0.94, 1.07);
  // The weight of the leg behind it, then what rings in the shoe and the floor.
  ring(d, rate, 0, (toe ? 128 : 96) * off, toe ? 0.014 : 0.021, f.thump * (toe ? 0.5 : 0.9), contact * 0.5); ring(d, rate, 0, (toe ? 205 : 158) * off, 0.012, 0.45 * f.thump, contact * 0.6);
  for (const [hz, fallen, loud] of s.own) ring(d, rate, between(r, 0, 0.0006), hz * off * between(r, 0.96, 1.04) * (toe ? 1.12 : 1), fallen, loud * between(r, 0.7, 1.1), contact * 0.6);
  for (const [hz, fallen, loud] of f.modes) ring(d, rate, between(r, 0, 0.0008), hz * between(r, 0.97, 1.03), fallen, loud * between(r, 0.5, 1.1) * (toe ? 0.7 : 1), contact * 0.5);
  // Sole and ground meeting all over at once.
  const top = Math.min(9000, 5.5 / contact), fade = toe ? 0.006 : 0.0085; hiss(d, rate, r, 260, top, (t) => (floor === "soft" ? 0.3 : toe ? 0.6 : 0.55) * smoothstep(t / contact) * Math.exp(-t / fade)); if (s.slap && floor !== "soft") hiss(d, rate, r, 700, Math.min(7000, top * 1.6), (t) => s.slap * (toe ? 1.7 : 0.7) * smoothstep(t / 0.0008) * Math.exp(-t / 0.011));
  return close(d, rate);
};
/** Grains: how many in a step, how high, how long they ring. Rub: noise between two frequencies, and how much of it. */
const TOP: Record<Top, { grains: number; hz: [number, number]; fall: [number, number]; rub: [number, number, number]; big: number }> = {
  paving: { grains: 34, hz: [1900, 8200], fall: [0.0004, 0.0014], rub: [1400, 6500, 0.16], big: 0.8 }, tile: { grains: 10, hz: [2600, 8000], fall: [0.0004, 0.0012], rub: [1800, 6000, 0.12], big: 0.5 }, boards: { grains: 8, hz: [700, 3200], fall: [0.001, 0.003], rub: [600, 3000, 0.14], big: 0.5 }, plate: { grains: 14, hz: [2100, 6900], fall: [0.002, 0.008], rub: [1800, 6000, 0.1], big: 0.6 },
  carpet: { grains: 0, hz: [500, 900], fall: [0.001, 0.002], rub: [260, 1500, 0.55], big: 0 }, grass: { grains: 26, hz: [1500, 6200], fall: [0.0005, 0.0016], rub: [900, 5200, 0.5], big: 0.35 }, gravel: { grains: 120, hz: [750, 4600], fall: [0.0009, 0.0042], rub: [600, 3800, 0.24], big: 1.1 }, dirt: { grains: 40, hz: [420, 2300], fall: [0.0008, 0.0026], rub: [300, 1900, 0.4], big: 0.6 }, sand: { grains: 60, hz: [900, 4400], fall: [0.0003, 0.0009], rub: [420, 2700, 0.6], big: 0.3 },
};
/** What the ground gives back while the foot rolls from heel to toe: most at each end of the roll. */
const grit = (seed: number, top: Top): Samples => (rate) => {
  const r = random(seed), k = TOP[top], d = blank(rate, 0.26), late = between(r, 0.085, 0.115), when = (): number => (r() < 0.55 ? 0.028 * -Math.log(1 - r() * 0.98) : late + 0.03 * -Math.log(1 - r() * 0.98)); for (let i = 0; i < k.grains; i++) ring(d, rate, Math.min(0.2, when()), pitch(r, ...k.hz), pitch(r, ...k.fall), k.big * r() ** 2.2 * 0.8, 0);
  const slow = between(r, 26, 44); hiss(d, rate, r, k.rub[0], k.rub[1], (t) => k.rub[2] * (0.7 + 0.3 * Math.sin(TAU * slow * t)) * (smoothstep(t / 0.004) * Math.exp(-t / 0.03) + 0.7 * smoothstep((t - late) / 0.02) * Math.exp(-Math.max(0, t - late) / 0.035))); return close(d, rate, 0.04);
};
/** The sole dragged a little as it leaves. */
const scuff = (seed: number, top: Top): Samples => (rate) => {
  const r = random(seed), k = TOP[top], long = between(r, 0.09, 0.17), d = blank(rate, long + 0.08), n = Math.round(k.grains * 0.8); for (let i = 0; i < n; i++) ring(d, rate, long * Math.sqrt(r()), pitch(r, ...k.hz), pitch(r, ...k.fall), k.big * r() ** 2 * 0.5, 0);
  let catches = 1, next = 0; hiss(d, rate, r, k.rub[0] * 0.9, k.rub[1], (t) => { if (t > next) { next = t + between(r, 0.003, 0.012); catches = between(r, 0.35, 1); } return (0.25 + k.rub[2]) * catches * smoothstep(t / (long * 0.6)) * smoothstep((long - t) / (long * 0.35)); }); return close(d, rate, 0.03);
};
/** Water pressed out from under, and the few drops it throws. */
const splash = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.3); hiss(d, rate, r, 900, 5600, (t) => 0.8 * smoothstep(t / 0.006) * Math.exp(-t / 0.034)); for (let i = 0; i < 16; i++) { const at = 0.012 + 0.16 * r() ** 1.6; ring(d, rate, at, pitch(r, 750, 3600), pitch(r, 0.003, 0.010), 0.32 * r() ** 1.5, 0.0006); } return close(d, rate, 0.05); };
/** A thong's sole coming back up to the heel. */
const flip = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.12); ring(d, rate, 0, pitch(r, 240, 330), 0.007, 0.5, 0.001); hiss(d, rate, r, 500, 3800, (t) => 1.1 * smoothstep(t / 0.0012) * Math.exp(-t / 0.008)); return close(d, rate); };
/** Both feet and all of somebody's weight. */
/** A thumb bell: a gear inside flicks the striker round, so it is struck again and again and then left to ring. The dome is not quite round, so each note is two and beats. */
const bell = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 1.7), blows = 5 + Math.floor(r() * 3); let at = 0; for (let k = 0; k < blows; k++) { const last = k === blows - 1, hard = 0.55 + 0.45 * r(); for (const [hz, long, loud] of [[2143, 0.30, 0.5], [2151, 0.27, 0.4], [4610, 0.17, 0.42], [4633, 0.15, 0.3], [7480, 0.07, 0.2]] as const) ring(d, rate, at, hz, last ? long : long * 0.5, loud * hard * 0.4, 0.00004); at += between(r, 0.034, 0.046) + k * 0.004; } return close(d, rate, 0.2); };
/** A sprung stand going over: a clack of steel on steel, and the bicycle settling on it. */
const stand = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.4); for (const [hz, long, loud] of [[860, 0.012, 0.6], [2240, 0.010, 0.5], [3900, 0.006, 0.35]] as const) ring(d, rate, 0, hz * between(r, 0.95, 1.05), long, loud, 0.0001); const t = between(r, 0.09, 0.13); ring(d, rate, t, between(r, 150, 210), 0.02, 0.6, 0.002); ring(d, rate, t, between(r, 1250, 1500), 0.014, 0.2, 0.0004); hiss(d, rate, r, 900, 5000, (s) => 0.5 * smoothstep(s / 0.0008) * Math.exp(-s / 0.006)); return close(d, rate, 0.05); };
/** A car's door let go: the handle's click, the lock springing back, and the seal coming off its frame. */
const unlatch = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.42), t = between(r, 0.050, 0.065); ring(d, rate, 0, 1850 * between(r, 0.96, 1.04), 0.005, 0.16, 0.0003); for (const [hz, fall, loud] of [[410, 0.012, 0.42], [1130, 0.008, 0.36], [2650, 0.005, 0.20]] as const) ring(d, rate, t, hz * between(r, 0.96, 1.04), fall, loud, 0.0004); ring(d, rate, t, between(r, 128, 142), 0.026, 0.34, 0.003); hiss(d, rate, r, 500, 3800, (s) => (s < t ? 0 : 0.17 * smoothstep((s - t) / 0.03) * Math.exp(-(s - t) / 0.055))); return close(d, rate, 0.05); };
/** And shut: a heavy panel on rubber, low and short, the lock catching twice just after, and the air pushed out of the cabin. */
const slam = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.55), t = between(r, 0.010, 0.014); for (const [hz, fall, loud] of [[74, 0.052, 1.0], [118, 0.040, 0.72], [187, 0.028, 0.58], [305, 0.018, 0.40]] as const) ring(d, rate, 0, hz * between(r, 0.96, 1.04), fall, loud, 0.0025); for (const [at, loud] of [[t, 0.30], [t + between(r, 0.020, 0.027), 0.17]] as const) for (const hz of [890, 1720, 3100]) ring(d, rate, at, hz * between(r, 0.96, 1.04), 0.006, loud * (900 / hz) ** 0.5, 0.0003); hiss(d, rate, r, 90, 900, (s) => 0.42 * smoothstep(s / 0.003) * Math.exp(-s / 0.034)); return close(d, rate, 0.06); };
const thud = (seed: number): Samples => (rate) => { const r = random(seed), d = blank(rate, 0.34); ring(d, rate, 0, between(r, 58, 72), 0.05, 1, 0.004); ring(d, rate, between(r, 0.006, 0.02), between(r, 98, 122), 0.03, 0.7, 0.003); hiss(d, rate, r, 180, 1500, (t) => 0.7 * smoothstep(t / 0.004) * Math.exp(-t / 0.024)); return close(d, rate, 0.05); };

// ---- Cloth ----
export const CLOTHS = ["skirt", "denim", "light"] as const;
/** One swing of a leg: folds sliding over one another, thickest in the middle of it. */
const swish = (seed: number, kind: (typeof CLOTHS)[number]): Samples => (rate) => { const r = random(seed), k = { skirt: { lo: 700, hi: 3300, long: 0.42, folds: 13 }, denim: { lo: 1100, hi: 4300, long: 0.2, folds: 6 }, light: { lo: 1500, hi: 5400, long: 0.26, folds: 6 } }[kind], d = blank(rate, k.long + 0.05), folds = Array.from({ length: k.folds }, () => ({ at: k.long * (0.12 + 0.68 * r()), wide: between(r, 0.012, 0.05), loud: between(r, 0.3, 1) })); hiss(d, rate, r, k.lo, k.hi, (t) => { let g = 0.35; for (const f of folds) { const u = (t - f.at) / f.wide; if (u > -3 && u < 3) g += f.loud * Math.exp(-u * u); } return g * Math.sin(Math.PI * Math.min(1, t / k.long)) ** 1.5; }); return close(d, rate, 0.03); };

// ---- Birds ----
export const BIRDS = 9;
/** A few notes, each sliding between two pitches; every bird has its own tune and keeps to it. */
const song = (seed: number): Samples => (rate) => {
  const r = random(seed), kind = seed % 3, base = [3100, 4300, 2300][kind] * between(r, 0.92, 1.1), notes: { at: number; long: number; a: number; b: number; trill: number; loud: number }[] = []; let t = 0.02;
  if (kind === 0) for (let i = 0, n = 3 + Math.floor(r() * 4); i < n; i++) { const long = between(r, 0.07, 0.16); notes.push({ at: t, long, a: base * between(r, 0.8, 1.25), b: base * between(r, 0.8, 1.25), trill: 0, loud: between(r, 0.6, 1) }); t += long + between(r, 0.03, 0.12); } else if (kind === 1) { const up = between(r, 1.15, 1.4), long = between(r, 0.035, 0.05); for (let i = 0, n = 6 + Math.floor(r() * 6); i < n; i++) { notes.push({ at: t, long, a: base * (i % 2 ? 1 : up), b: base * (i % 2 ? 0.94 : up * 1.05), trill: 0, loud: 0.7 + 0.3 * r() }); t += long + 0.055; } } else { for (let i = 0, n = 2 + Math.floor(r() * 2); i < n; i++) { const long = between(r, 0.2, 0.34); notes.push({ at: t, long, a: base * between(r, 0.9, 1.1), b: base * between(r, 0.72, 1), trill: r() < 0.4 ? between(r, 18, 28) : 0, loud: between(r, 0.7, 1) }); t += long + between(r, 0.08, 0.2); } }
  const d = blank(rate, t + 0.1); for (const n of notes) { let phase = 0; const from = Math.round(n.at * rate), N = Math.round(n.long * rate); for (let i = 0; i < N; i++) { const u = i / N, hz = (n.a + (n.b - n.a) * smoothstep(u)) * (1 + 0.012 * Math.sin(TAU * 31 * (i / rate)) + (n.trill ? 0.05 * Math.sin(TAU * n.trill * (i / rate)) : 0)); phase += (TAU * hz) / rate; d[from + i] += n.loud * Math.sin(Math.PI * u) ** 0.8 * (Math.sin(phase) + 0.12 * Math.sin(phase * 2)) * 0.5; } } return close(d, rate);
};

/** Everything, by name. */
export function recipes(): Map<string, Samples> {
  const all = new Map<string, Samples>(); let seed = 1000; const put = (name: string, takes: number, make: (seed: number) => Samples): void => { for (let k = 0; k < takes; k++) all.set(`${name}.${k}`, make(++seed)); };
  for (const s of SHOES) for (const f of FLOORS) { put(`heel.${s}.${f}`, TAKES, (n) => fall(n, s, f, false)); put(`toe.${s}.${f}`, TAKES, (n) => fall(n, s, f, true)); }
  for (const t of TOPS) { put(`grit.${t}`, TAKES + 2, (n) => grit(n, t)); put(`scuff.${t}`, TAKES, (n) => scuff(n, t)); }
  put("splash", 6, splash); put("flip", TAKES, flip); put("thud", 3, thud); put("bell", 3, bell); put("stand", 3, stand); put("unlatch", 3, unlatch); put("slam", 3, slam); for (const c of CLOTHS) put(`cloth.${c}`, 5, (n) => swish(n, c)); for (let k = 0; k < BIRDS; k++) all.set(`bird.${k}`, song(3000 + k)); return all;
}
