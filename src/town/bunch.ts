// Cloth scrunched up in a fist, as a thing by itself. A skirt's net has a point every few centimetres and a handful's folds are finer than
// that, so what has gone into the hand is drawn as this: folds that run out of the fist, and as big as there is cloth in it.
// It is made of the skirt's own stuff and starts and ends inside it. Sizes in metres, in the hand's frame: x across the palm, y up, z to her.
export const AROUND = 120, DOWN = 24;
/** Where it is made: beside her thigh, so that the weave drawn on it by place is that of the cloth there. */ export const MADE_AT = [0, 0.5, 0.2] as const;
export interface Bunch { at: Float32Array; out: Float32Array; index: Uint32Array }
/** `fold`: how wide one fold of this cloth is. A heavy one makes few and thick, a thin one many. `side` 0 or 1, so that no two are alike. */
export function bunch(fold: number, side: number): Bunch {
  const n = AROUND * DOWN, at = new Float32Array(n * 3), out = new Float32Array(n * 3), index: number[] = [], folds = Math.max(9, Math.min(14, Math.round(0.60 / fold))), seed = side * 2.1, ease = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let j = 0; j < DOWN; j++) for (let i = 0; i < AROUND; i++) {
    const s = j / (DOWN - 1), a = (i / AROUND) * Math.PI * 2, body = 0.012 + 0.016 * ease(s, 0, 0.35) + 0.012 * ease(s, 0.35, 1);
    // Folds, no two as wide or as deep, that start in the fist, fan out below it and sink into the skirt: round on the outside, and between them a crease as sharp as the stuff allows. What runs across them is slight, or it is a ball of wool.
    const turn = a + 0.22 * Math.sin(2 * a + seed) + 0.13 * Math.sin(3 * a + 1.7 * seed + 0.6) + 0.10 * Math.sin(3 * s + a + seed), w = (folds * turn) / 2 + seed, own = 0.68 + 0.32 * Math.sin(2.4 * Math.floor(w / Math.PI) + 1 + seed), ridge = Math.abs(Math.sin(w)) ** 0.8 * own, deep = 0.005 + 0.011 * ease(s, 0.04, 0.45), kink = 0.0016 * Math.sin(8 * s + 2.3 * Math.floor(w / Math.PI)) * ridge, r = body + ease(s, 0.01, 0.12) * (deep * (ridge - 0.5) + kink);
    // It hangs lower outside the hand than behind the fingers, and no two folds end level.
    const x = Math.sin(a), z = Math.cos(a), o = (j * AROUND + i) * 3; at[o] = r * x * (1.25 + 0.35 * ease(s, 0.2, 1)); at[o + 1] = 0.034 - 0.124 * s - (0.010 * x * x + 0.008 * Math.sin(2 * a + 2 * seed)) * ease(s, 0.2, 0.9); at[o + 2] = r * z * (1 - 0.35 * ease(s, 0.3, 1)) + 0.040 * ease(s, 0.42, 1);
    if (j) { const p = (j - 1) * AROUND, q = j * AROUND, i2 = (i + 1) % AROUND; index.push(p + i, q + i, q + i2, p + i, q + i2, p + i2); }
  }
  for (let t = 0; t < index.length; t += 3) { const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3] as [number, number, number], u = [0, 1, 2].map((q) => at[b + q]! - at[a + q]!), v = [0, 1, 2].map((q) => at[c + q]! - at[a + q]!), m = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]; for (const o of [a, b, c]) for (let q = 0; q < 3; q++) out[o + q]! += m[q]!; }
  let turned = 0; for (let i = 0; i < n; i++) turned += Math.sign(out[i * 3]! * at[i * 3]! + out[i * 3 + 2]! * at[i * 3 + 2]!); const way = turned < 0 ? -1 : 1; if (way < 0) for (let t = 0; t < index.length; t += 3) [index[t + 1], index[t + 2]] = [index[t + 2]!, index[t + 1]!];
  for (let i = 0; i < n; i++) { const o = i * 3, l = (way * 1) / (Math.hypot(out[o]!, out[o + 1]!, out[o + 2]!) || 1); for (let q = 0; q < 3; q++) out[o + q]! *= l; } return { at, out, index: new Uint32Array(index) };
}
