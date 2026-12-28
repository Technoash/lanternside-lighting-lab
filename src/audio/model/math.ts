// Small sums shared by the whole audio engine. Nothing here knows about Web Audio.
/** Any object with these three numbers, so a three.js vector can be passed as it is. */
export interface Vec3 { x: number; y: number; z: number }
/** Points from left to right: [input, output]. */
export type Curve = [number, number][];

/** A fader at or below this is off. */
export const OFF = -80;
export const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (t: number): number => { const k = clamp(t, 0, 1); return k * k * (3 - 2 * k); };
export const toGain = (db: number): number => (db <= OFF ? 0 : 10 ** (db / 20));
export const toDb = (gain: number, floor = -120): number => (gain > 0 ? Math.max(floor, 20 * Math.log10(gain)) : floor);
/** Pitch is heard as ratios, so frequencies blend as ratios too. */
export const lerpHz = (a: number, b: number, t: number): number => a * (b / a) ** t;
export const semitones = (s: number): number => 2 ** (s / 12);
/** How far to move towards a target this step, for a move that is 63% done after `seconds`. */
export const towards = (dt: number, seconds: number): number => (seconds <= 0 ? 1 : 1 - Math.exp(-dt / seconds));

/** Straight lines between points, flat beyond both ends. */
export function curveAt(points: Curve, x: number): number {
  if (!points.length) return 0;
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i], [x0, y0] = points[i - 1];
    if (x <= x1) return x1 === x0 ? y1 : lerp(y0, y1, (x - x0) / (x1 - x0));
  }
  return points[points.length - 1][1];
}

/** Repeatable random numbers from 0 to 1, so a test or a replay hears the same thing. */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const within = (rng: () => number, [lo, hi]: [number, number]): number => lo + (hi - lo) * rng();
