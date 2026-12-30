// What a skirt is made of, as numbers the net on the card moves by (engine/gpu/people.wgsl.ts): one set for each kind of cloth.
export interface Cloth {
  /** How much longer a thread gets when pulled hard, as a part of its length. Woven cotton hardly does. */ give: number;
  /** How far each point goes along with its neighbours, 0 to 1: a stiff cloth makes few broad folds, and they keep their place. */ bend: number;
  /** Against cotton. The air moves a heavy cloth less. */ weight: number;
  /** How well it holds on a leg it lies against. */ grip: number;
  /** How soon its own swinging dies away, in parts a second: the threads rub on each other. */ calm: number;
  /** The hem is doubled cloth, and so is a seam between two tiers: this many times as stiff and as heavy as the rest. */ hem: number;
}
export const CLOTHS = {
  cotton: { give: 0.012, bend: 0.30, weight: 1, grip: 0.55, calm: 3.2, hem: 2.2 },
  linen: { give: 0.010, bend: 0.38, weight: 1.15, grip: 0.50, calm: 3.6, hem: 2 },
  jersey: { give: 0.030, bend: 0.14, weight: 0.95, grip: 0.65, calm: 2.6, hem: 1.5 },
  satin: { give: 0.012, bend: 0.12, weight: 0.8, grip: 0.15, calm: 1.8, hem: 1.6 },
  denim: { give: 0.008, bend: 0.55, weight: 2.1, grip: 0.65, calm: 4.5, hem: 1.8 },
} satisfies Record<string, Cloth>;
/** Which outfit is of what, and at what parts of its length tiers are sewn together. */
const MADE: Record<string, { of: keyof typeof CLOTHS; seams?: number[]; /** Cut close. */ close?: boolean }> = { maxi: { of: "cotton", seams: [1 / 3, 2 / 3] }, skirt: { of: "linen" }, dress: { of: "jersey", close: true }, /* Looks cut from patterns (clothes/looks.ts): both hang straight, a metre round. */ "wear-gallery": { of: "cotton", close: true }, "wear-supper": { of: "satin", close: true } };
/** A look goes by its name whatever colours it comes in. */ const madeOf = (fit: string): (typeof MADE)[string] | undefined => MADE[fit.split(".")[0]!];
/** For one point, `down` of the way from the waist to the hem of a skirt `long` metres: give, bend, grip, how much the air moves it; and how soon it is calm. */
export function point(fit: string, down: number, long: number): [number, number, number, number, number] {
  const m = madeOf(fit) ?? { of: "cotton" as const }, c = CLOTHS[m.of], near = (at: number, wide: number): number => Math.max(0, 1 - Math.abs(down - at) * long / wide), sewn = Math.max(near(1, 0.07), ...(m.seams ?? []).map((s) => 0.6 * near(s, 0.045))), more = 1 + (c.hem - 1) * sewn;
  return [c.give, Math.min(0.85, c.bend * more), c.grip, 1 / (c.weight * more), c.calm];
}
/** How wide one fold of a skirt is where it is scrunched up. */ export const foldOf = (fit: string): number => 0.028 + 0.11 * CLOTHS[(madeOf(fit) ?? { of: "cotton" as const }).of].bend;
/** How somebody takes a skirt up by hand (gather.ts), metres on a body at rest. */
export interface Hold { /** Held up with a clip in the end; a close dress stays by itself. */ clip: boolean; /** What each handful takes hold of, from the first. */ rows: number[]; /** How far round the front it is taken in by each, toward her middle and away. What is between the hands has to be more than the way from one to the other, or it is a rope and not a swag. */ wide: number[]; /** Half of what is left between them. */ swag: number; /** A row's own half height. */ band: number; /** How far round from the front each hand takes it, where it brings that to, and how high. The hands end nearer each other than the cloth they took, so that it sags between them. */ round: number; near: number; /** Where they first take it, bent down to it. */ low: number; high: number; /** Where both bunches come together: how far round, and how high. */ meet: [number, number]; /** How far up her thigh it lies as she rides. Any nearer her hips and a thigh that comes up level puts it in her waist. */ lap: number; /** Cloth in one pleat: a heavy one makes few. */ fold: number; /** What hangs at her sides and behind would trail when the front is up: how far round each hand goes for it, what height of it it takes, and how far to either side; and for a close one, how far round it stays, which is between where the front was taken and the back: any nearer the front and it is drawn tight under her seat. */ behind?: { round: number; rows: number[]; wide: number; rest?: number; /** How far the hem behind is up in the end. */ up: number } }
/** `hem` is how high it ends. A long one takes three handfuls a side, others two; and it ends below the knee, for she has to ride in it and no more. */
export function holdOf(fit: string, hem: number): Hold {
  const close = madeOf(fit)?.close ?? false, all = { band: 0.021, lap: 0.61, fold: foldOf(fit) };
  /* A close one has no cloth to spare across: small handfuls, at the sides, so that front and back come up together, and no further than her knees. */ if (close && hem < 0.3) return { ...all, clip: false, rows: [0.64, 0.60], wide: [0.035, 0.045], swag: 0.115, round: 0.96, near: 0.84, low: 0.56, high: 0.69, meet: [-0.62, 0.73], behind: { round: 1.75, rows: [0.62, 0.58], wide: 0.055, rest: 1.2, up: 0.10 } };
  if (hem < 0.3) return { ...all, clip: true, rows: [0.64, 0.58, 0.53], wide: [0.085, 0.095, 0.10], swag: 0.088, round: 0.80, near: 0.50, low: 0.55, high: 0.75, meet: [-0.62, 0.73], behind: { round: 1.60, rows: [0.55, 0.48], wide: 0.07, up: 0.20 } };
  const up = close ? 0.10 : 0.015, high = 0.70; return { ...all, lap: 0.62, clip: !close, rows: close ? [high - 0.06, high - up] : [0.765, 0.75], wide: [0.07, 0.08], swag: 0.085, round: 0.80, near: 0.50, low: high - up * 0.6, high, meet: [-0.62, close ? 0.72 : 0.68] };
}
/** A skirt's threads: where each point of the net is at rest, the first point on the shortest way up to the waist (itself, if the body holds it there), and how long that way is. `pin` is the end of it. What is not of a skirt has none. */
export interface Weave { at: Float32Array; next: Int32Array; pin: Int32Array; long: Float32Array; /** With what is not a skirt too. */ all: Float32Array }
const woven = new WeakMap<object, Weave>();
export function weave(f: { head: { net: { count: number; at: [number, number]; slack: [number, number]; links: [number, number] } }; at: <T>(kind: new (b: ArrayBuffer) => T, s: [number, number], bytes: number) => T }): Weave {
  const old = woven.get(f); if (old) return old; const n = f.head.net, at = f.at(Float32Array as never, n.at, 4) as Float32Array, sl = f.at(Float32Array as never, n.slack, 4) as Float32Array, li = f.at(Float32Array as never, n.links, 4) as Float32Array;
  const pin = new Int32Array(n.count).map((_, i) => i), next = pin.slice(), all = new Float32Array(n.count).map((_, i) => (sl[i * 3]! < 0.0035 ? 0 : Infinity)); for (let more = true; more; ) { more = false; for (let i = 0; i < n.count; i++) for (let j = 0; j < 16; j++) { const a = li[(i * 16 + j) * 2]!; if (a < 0) continue; const l = all[a]! + Math.hypot(at[i * 3]! - at[a * 3]!, at[i * 3 + 1]! - at[a * 3 + 1]!, at[i * 3 + 2]! - at[a * 3 + 2]!); if (l < all[i]! - 1e-6) { all[i] = l; pin[i] = pin[a]!; next[i] = a; more = true; } } }
  const w = { at, next, pin, all, long: all.map((l, i) => (sl[i * 3 + 2]! > 0.5 ? l : Infinity)) }; woven.set(f, w); return w;
}
