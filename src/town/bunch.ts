// Cloth scrunched up in a fist, as a thing by itself. A skirt's net has a point every few centimetres and a handful's folds are finer than
// that, so what has gone into the hand is drawn as this: loops that spill out over the fist on both sides, and under it the length that was
// taken up, in deep folds that spread like a fan, doubled over on themselves, with an edge that hangs uneven.
// It is made of the skirt's own stuff and starts inside it. Sizes in metres, in the hand's frame: x across the palm, y up, z to her.
import { BUNCH_AT } from "../engine/gpu/people.wgsl.js";
/** Rows of points: what hangs below the hand, its edge turned in, and the loops. */ const FALL = 30, IN = 5, LOOP = 19; export const AROUND = 96;
/** What spills over: where the middle of each goes, thumb to +x, from inside the fist out over it and down into what hangs there; how wide it gets, and which way its width lies. The big one past the thumb, one in front of the first knuckle, one past the little finger. */
const LOOPS: { way: [number, number, number][]; wide: number; thick: number; flat: [number, number, number] }[] = [
  { way: [[0.004, -0.012, 0], [0.030, 0.012, -0.003], [0.050, 0.030, -0.007], [0.066, 0.025, -0.010], [0.076, -0.002, -0.011], [0.079, -0.046, -0.010], [0.075, -0.096, -0.004], [0.058, -0.155, 0.006]], wide: 0.044, thick: 0.017, flat: [0.35, 0, 1] },
  { way: [[0.004, -0.006, 0], [0.034, 0.006, -0.014], [0.048, 0.014, -0.034], [0.050, 0.000, -0.053], [0.044, -0.042, -0.064], [0.030, -0.092, -0.062], [0.014, -0.150, -0.046]], wide: 0.046, thick: 0.015, flat: [1, 0.1, 0.45] },
  { way: [[-0.004, -0.012, 0], [-0.030, -0.002, -0.004], [-0.050, 0.005, -0.009], [-0.063, -0.008, -0.012], [-0.069, -0.046, -0.012], [-0.066, -0.092, -0.006], [-0.050, -0.145, 0.004]], wide: 0.038, thick: 0.015, flat: [-0.45, 0, 1] },
];
export const DOWN = FALL + IN + LOOP * LOOPS.length;
/** Where it is made: beside her thigh, so that the weave drawn on it by place is that of the cloth there. */ export const MADE_AT = BUNCH_AT;
export interface Bunch { at: Float32Array; out: Float32Array; index: Uint32Array; /** How much light gets to it, 0 to 1: little down in a crease or by the hand. Folds this fine are nothing to the light that comes from all round, and in the shade they would not show at all. */ open: Float32Array }
/** `fold`: how wide one fold of this cloth is. A heavy one makes few and thick, a thin one many. `side` 0 or 1, so that no two are alike. */
export function bunch(fold: number, side: number): Bunch {
  const n = AROUND * DOWN, at = new Float32Array(n * 3), out = new Float32Array(n * 3), light = new Float32Array(n), index: number[] = [], folds = Math.max(7, Math.min(12, Math.round(0.54 / fold))), seed = side * 2.1, thumb = side ? -1 : 1;
  const ease = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, set = (row: number, i: number, x: number, y: number, z: number, l: number): void => { const o = (row * AROUND + i) * 3; at[o] = x; at[o + 1] = y; at[o + 2] = z; light[row * AROUND + i] = l; }, join = (row: number, turn: boolean): void => { for (let i = 0; i < AROUND; i++) { const p = (row - 1) * AROUND, q = row * AROUND, i2 = (i + 1) % AROUND, [l, m] = turn ? [i2, i] : [i, i2]; index.push(p + l, q + l, q + m, p + l, q + m, p + m); } };
  // What hangs under it. Each fold has its own width, depth and length; and the cloth was taken up handful over handful, so down its length it is doubled over twice, a lip hanging over what comes out from under it.
  for (let i = 0; i < AROUND; i++) {
    const a = (i / AROUND) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a);
    for (let j = 0; j < FALL + IN; j++) {
      const s = j < FALL ? j / (FALL - 1) : 1 - 0.05 * (j - FALL + 1), inner = j < FALL ? 0 : 1, turn = a + 0.24 * Math.sin(2 * a + seed) + 0.14 * Math.sin(3 * a + 1.7 * seed + 0.6) + 0.12 * Math.sin(3.2 * s + a + seed), w = (folds * turn) / 2 + seed, f = Math.floor(w / Math.PI), crest = Math.abs(Math.sin(w)), own = 0.66 + 0.34 * Math.sin(2.4 * f + 1 + seed), ridge = crest ** 0.75 * own;
      const lip = (u: number): number => { const k = u - Math.floor(u); return k < 0.8 ? ease(k, 0, 0.75) : 1 - ease(k, 0.8, 1); }, tier = lip(2.6 * s + 0.16 * Math.sin(2 * a + seed)) * ease(s, 0.12, 0.3), fan = ease(s, 0.05, 1), deep = 0.004 + 0.022 * ease(s, 0.05, 0.6);
      const rx = 0.018 + 0.020 * ease(s, 0, 0.22) + 0.046 * fan, rz = 0.016 + 0.014 * ease(s, 0, 0.25) + 0.018 * fan, grow = deep * (ridge - 0.45) + 0.010 * tier - inner * (0.004 + 0.003 * (j - FALL)), long = 0.205 + (0.010 + 0.020 * Math.sin(1.9 * f + 0.8 + seed)) * crest ** 2 + 0.026 * Math.sin(a + 1 + seed);
      set(j, i, x * (rx + grow * 1.25) + thumb * 0.008 * s, 0.034 - long * s, z * (rz + grow) + 0.012 * ease(s, 0.2, 1), inner ? 0.06 : (0.25 + 0.75 * ease(crest, 0.05, 0.7)) * (0.40 + 0.60 * ease(s, 0, 0.25)) * (0.55 + 0.45 * tier) );
    }
  }
  for (let j = 1; j < FALL + IN; j++) join(j, false);
  // The loops: doubled cloth, flat and soft, its few pleats running the way it goes, thinner where it goes into the hand.
  LOOPS.forEach((L, q) => {
    const P = (t: number): number[] => { const m = L.way.length - 1, u = Math.min(m - 1e-6, t * m), i = Math.floor(u), k = u - i, g = (d: number): [number, number, number] => L.way[Math.min(m, Math.max(0, i + d))]!; return [0, 1, 2].map((c) => { const [p0, p1, p2, p3] = [g(-1)[c]!, g(0)[c]!, g(1)[c]!, g(2)[c]!]; return 0.5 * (2 * p1 + (p2 - p0) * k + (2 * p0 - 5 * p1 + 4 * p2 - p3) * k * k + (3 * p1 - p0 - 3 * p2 + p3) * k ** 3) * (c ? 1 : thumb); }); }, pleats = Math.max(4, Math.round(folds * 0.55)) + (q === 1 ? 1 : 0), more = 1 + 0.12 * Math.sin(3 * q + 2 * seed);
    for (let j = 0; j < LOOP; j++) {
      const t = j / (LOOP - 1), c = P(t), a0 = P(Math.max(0, t - 0.02)), a1 = P(Math.min(1, t + 0.02)), T = unit([0, 1, 2].map((k) => a1[k]! - a0[k]!)), F = [L.flat[0] * thumb, L.flat[1], L.flat[2]], d = dot(F, T), W = unit(F.map((v, k) => v - T[k]! * d)), N = cross(T, W), /* A doubled edge is round, and closes. */ shut = Math.sqrt(Math.max(0.0004, 1 - ease(t, 0.86, 1.02))), wide = L.wide * (0.34 + 0.66 * ease(t, 0.05, 0.9)) * more * (0.55 + 0.45 * shut), thick = L.thick * (0.75 + 0.35 * Math.sin(Math.PI * t)) * shut;
      for (let i = 0; i < AROUND; i++) {
        const a = (i / AROUND) * Math.PI * 2, turn = a + 0.36 * Math.sin(a + seed + q + 2.4 * t) + 0.20 * Math.sin(2 * a + 1.3 * seed + 2 * q - 2.1 * t), w = (pleats * turn) / 2 + 0.7 * seed + q, crest = Math.abs(Math.sin(w)), /* A fold is deep for a while and then runs out. */ much = 0.5 + 0.5 * Math.sin(2 * a + 5.2 * t + 1.7 * q + seed), k = 1 + (0.22 + 0.40 * t) * ((1 - much * (1 - crest ** 0.8)) * (0.72 + 0.28 * Math.sin(2.1 * Math.floor(w / Math.PI) + q + seed) * crest) - 0.55) + 0.13 * t * Math.sin(11 * t + 2 * a + 2 * q + seed), u = Math.cos(a) * wide * k, v = Math.sin(a) * thick * k;
        set(FALL + IN + q * LOOP + j, i, c[0]! + W[0]! * u + N[0]! * v, c[1]! + W[1]! * u + N[1]! * v, c[2]! + W[2]! * u + N[2]! * v, (1 - (0.25 + 0.55 * much) * (1 - ease(crest, 0, 0.7))) * (0.35 + 0.65 * ease(t, 0.05, 0.3)));
      }
      if (j) join(FALL + IN + q * LOOP + j, true);
    }
  });
  // Which way each faces; and, part by part, that this is outward.
  const add = (o: number, m: number[], k: number): void => { for (let q = 0; q < 3; q++) out[o + q]! += m[q]! * k; }, starts = [0, ...LOOPS.map((_, q) => FALL + IN + q * LOOP), DOWN]; for (let part = 0; part + 1 < starts.length; part++) {
    const from = starts[part]! * AROUND, to = starts[part + 1]! * AROUND, tris: number[] = []; for (let t = 0; t < index.length; t += 3) if (index[t]! >= from && index[t]! < to) tris.push(t); let faces = 0; const normal = (t: number): number[] => { const [a, b, c] = [index[t]! * 3, index[t + 1]! * 3, index[t + 2]! * 3] as [number, number, number]; return cross([0, 1, 2].map((q) => at[b + q]! - at[a + q]!), [0, 1, 2].map((q) => at[c + q]! - at[a + q]!)); };
    for (const t of tris) { const row = Math.floor(index[t]! / AROUND); if (!part && row >= FALL - 1) continue; const c = [0, 0, 0]; for (let i = 0; i < AROUND; i++) for (let q = 0; q < 3; q++) c[q]! += at[(row * AROUND + i) * 3 + q]! / AROUND; faces += dot(normal(t), [0, 1, 2].map((q) => at[index[t]! * 3 + q]! - c[q]!)); }
    for (const t of tris) { if (faces < 0) [index[t + 1], index[t + 2]] = [index[t + 2]!, index[t + 1]!]; const m = normal(t); for (let q = 0; q < 3; q++) add(index[t + q]! * 3, m, 1); }
  }
  for (let i = 0; i < n; i++) { const u = unit([out[i * 3]!, out[i * 3 + 1]!, out[i * 3 + 2]!]); out.set(u, i * 3); } return { at, out, index: new Uint32Array(index), open: light };
}
const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, cross = (a: number[], b: number[]): number[] => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!], unit = (a: number[]): number[] => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return a.map((v) => v / l); };
