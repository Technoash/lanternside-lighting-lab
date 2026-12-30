// The short hairs of a face that never hang: brows, and lashes grown from the edge of whichever lids they are on. Worked out
// once with a head of hair. Each keeps to the skin at its root through every shape the face makes (HAIR_MOVE, extras.wgsl.ts).
import type { BodyHead, File } from "../person.js";
type V3 = [number, number, number];
/** Points a hair, and the shapes of a face. */ const S = 20, SHAPES = 16;
/** How many of a hair file's short hairs, the last of them, are lashes; the rest are brows (tools/person/groom.py). */ export const FILED = { f: 168, m: 88 } as const;
export interface Short { n: number; brows: number; points: Float32Array; /** Which way is out, and how far off the skin. */ out: Float32Array; /** Sixteen moves a hair, one hair after another. */ moves: Float32Array; /** Metres across at the root. */ wide: Float32Array }
export interface Lashes { /** -1 sparse, 0 as they grow, 1 made up. */ much: number; /** 0 to 1. */ age: number }
const smooth = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** `brow`: the brows as combed. */
export function short(f: File<BodyHead>, sex: "f" | "m", brow: { n: number; points: Float32Array; out: Float32Array }, look: Lashes): Short {
  const points: number[] = [], out: number[] = [], moves: number[] = [], wide: number[] = []; let seed = sex === "f" ? 4231 : 977; const rnd = (): number => (seed = (Math.imul(seed, 48271) >>> 0) % 2147483647) / 2147483647, bell = (): number => rnd() + rnd() + rnd() - 1.5;
  const h = f.head, P = f.at(Float32Array as never, h.rest, 4) as Float32Array, L = f.at(Uint32Array as never, h.link, 4) as Uint32Array, R = f.at(Uint32Array as never, h.face, 4) as Uint32Array, face = h.meshes.find((m) => m.name === "face")!, high = Math.min(h.eyes[0]![1], h.eyes[1]![1]) + 0.004, skin: number[] = []; for (let v = face.first; v < face.first + face.count; v++) if (P[v * 3 + 1]! > high && P[v * 3 + 1]! < high + 0.05 && P[v * 3 + 2]! > h.eyes[0]![2] - 0.03) skin.push(v);
  /** The skin a brow's hair stands on: it goes where that goes. */ const under6 = (x: number, y: number, z: number): [number, number][] => { const o: [number, number][] = skin.map((v): [number, number] => [v, (P[v * 3]! - x) ** 2 + (P[v * 3 + 1]! - y) ** 2 + (P[v * 3 + 2]! - z) ** 2]).sort((a, b) => a[1] - b[1]).slice(0, 6).map(([v, d]) => [((L[v]! & 0x1fffffff) - 1) * 4, 1 / (d + 1e-6)]), sum = o.reduce((s, q) => s + q[1], 0); return o.map(([r, w]) => [r, w / sum]); };
  // Each brow hair, and between it and a neighbour another: twice as many, half as thick.
  const B = brow.points, root = (i: number, k: number): number => B[i * S * 3 + k]!;
  for (let i = 0; i < brow.n; i++) {
    const near: number[] = []; for (let j = 0; j < brow.n; j++) if (j !== i && Math.hypot(root(i, 0) - root(j, 0), root(i, 1) - root(j, 1), root(i, 2) - root(j, 2)) < 0.0024) near.push(j); if (!near.length) continue; // One far from all the others is a stray mark, not a brow.
    for (const [j, t, long] of [[i, 0, 1], [near[Math.floor(rnd() * near.length)]!, 0.35 + 0.3 * rnd(), 0.8 + 0.3 * rnd()]] as const) { for (let s = 0; s < S; s++) for (let k = 0; k < 3; k++) { const at = s * 3 + k, r = root(i, k) * (1 - t) + root(j, k) * t; points.push(r + ((B[i * S * 3 + at]! - root(i, k)) * (1 - t) + (B[j * S * 3 + at]! - root(j, k)) * t) * long); } for (let s = 0; s < S * 4; s++) out.push(brow.out[i * S * 4 + s]!); { const o = points.length - S * 3, w = under6(points[o]!, points[o + 1]!, points[o + 2]!); for (let q = 0; q < SHAPES; q++) { const m: V3 = [0, 0, 0]; for (const [row, s] of w) { const g = move(R, row, q); for (let k = 0; k < 3; k++) m[k]! += g[k]! * s; } moves.push(...m); } } wide.push(0.000105 * (0.8 + 0.4 * rnd())); }
  }
  const brows = wide.length, mid = (h.eyes[0]![0] + h.eyes[1]![0]) / 2, many = (1 - 0.35 * look.age) * (1 + 0.35 * look.much), grown = (1 - 0.15 * look.age) * (1 + 0.16 * look.much), thick = 1 - 0.25 * look.age + 0.2 * look.much;
  for (const e of h.eyes) {
    // Skin round the ball, by its angle sideways and up. Between the lids there is none: that gap, column by column, is where the two edges are.
    const near: { v: number; a: number; b: number; r: number }[] = []; for (let v = face.first; v < face.first + face.count; v++) { const x = P[v * 3]! - e[0], y = P[v * 3 + 1]! - e[1], z = P[v * 3 + 2]! - e[2], d = Math.hypot(x, y, z), r = d / e[3]; if (z > 0 && r > 1.02 && r < 1.3) near.push({ v, a: Math.atan2(x, z), b: Math.asin(y / d), r }); }
    const cols: [number, number, number][] = []; for (let a = -0.95; a <= 0.951; a += 0.05) { const l = near.filter((q) => Math.abs(q.a - a) < 0.07 && q.b > -0.95 && q.b < 0.6).sort((p, q) => p.b - q.b); let most = 0.13, at = -1; for (let i = 1; i < l.length; i++) { const gap = l[i]!.b - l[i - 1]!.b; if (gap > most && l[i]!.b > -0.35 && l[i - 1]!.b < 0.1) { most = gap; at = i; } } if (at > 0) cols.push([a, l[at - 1]!.b, l[at]!.b]); }
    if (cols.length < 8) continue; const from = cols[0]![0], to = cols[cols.length - 1]![0], outer = Math.sign(e[0] - mid);
    for (const upper of [true, false]) {
      const curve = fit(cols.map((c) => [c[0], c[upper ? 2 : 1]])), edge = (a: number): number => curve[0]! + a * (curve[1]! + a * (curve[2]! + a * (curve[3]! + a * curve[4]!))), lid = near.filter((q) => (q.b > (edge(q.a) + edgeOf(cols, q.a)) / 2) === upper), side = upper ? 1 : -1;
      const n = Math.round((upper ? (sex === "f" ? 96 : 88) : sex === "f" ? 30 : 20) * many), full = (upper ? (sex === "f" ? 0.0070 : 0.0063) : sex === "f" ? 0.0027 : 0.0022) * grown; let tuft = 0, left = 0;
      /* Between the lashes, fine short ones at the very edge: from a metre off they are the soft dark line. */ const under = upper ? Math.round(n * 0.9) : 0;
      for (let j = 0; j < n + under; j++) {
        const small = j >= n, i = small ? ((j - n + 0.5) / under) * n : j, u0 = (i + 0.5 + 0.35 * bell()) / n, a = from + (to - from) * (0.02 + 0.96 * Math.min(1, Math.max(0, u0))), u = ((a - (from + to) / 2) / ((to - from) / 2)) * outer; /* -1 by the nose, 1 at the outer corner */ if (left-- <= 0) { left = 2 + Math.floor(rnd() * 3.5); tuft = a + ((to - from) / n) * left * 0.5; }
        const row = small ? 0 : Math.floor(rnd() * 3), b = edge(a) + side * (0.012 + 0.020 * row), w = near8(lid, a, b); let r = 0; for (const [q, s] of w) r += q.r * s; r = Math.max(r, 1.09);
        const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), O: V3 = [sa * cb, sb, ca * cb], X: V3 = [ca, 0, -sa], U: V3 = [-sa * sb, cb, -ca * sb], x0: V3 = [0, 1, 2].map((k) => e[k]! + O[k]! * (r * e[3] - 0.0002)) as V3;
        const l = full * (small ? 0.34 : 1) * (0.55 + 0.45 * Math.exp(-(((u - 0.32) / 0.62) ** 2))) * (upper ? 1 : 0.8 + 0.2 * smooth(u, -0.6, 0.4)) * (0.9 + 0.13 * bell()), fan = outer * (0.62 * Math.sign(u) * Math.abs(u) ** 1.4 + 0.10) + 0.05 * bell(), curl = (sex === "f" ? 1 : 0.62) * (1 + 0.25 * bell()), gather = ((tuft - a) * r * e[3] * 0.62) / l, D: V3[] = [];
        for (let s = 0; s < S; s++) { const t = s / (S - 1), go = upper ? t * (1 - 0.20 * t) : t * (1 - 0.34 * t), up = upper ? (-0.30 * t + 0.92 * t * t) * curl : -(0.22 * t + 0.50 * t * t - 0.18 * t ** 3), over = fan * t + gather * t * t; D.push([0, 1, 2].map((k) => (O[k]! * go + U[k]! * up + X[k]! * over) * l) as V3); }
        for (const d of D) { points.push(x0[0] + d[0], x0[1] + d[1], x0[2] + d[2]); out.push(...O, 0.018); }
        for (let q = 0; q < SHAPES; q++) { const m: V3 = [0, 0, 0]; for (const [p, s] of w) { const g = move(R, ((L[p.v]! & 0x1fffffff) - 1) * 4, q); for (let k = 0; k < 3; k++) m[k]! += g[k]! * s; } moves.push(...m); }
        wide.push((upper ? (sex === "f" ? 0.000128 : 0.000120) : 0.000044) * thick * (0.85 + 0.3 * rnd()));
      }
    }
  }
  return { n: wide.length, brows, points: Float32Array.from(points), out: Float32Array.from(out), moves: Float32Array.from(moves), wide: Float32Array.from(wide) };
}
type Skin = { v: number; a: number; b: number; r: number };
/** The other way round: halfway between the lids at an angle. */
function edgeOf(cols: [number, number, number][], a: number): number { let best = cols[0]!; for (const c of cols) if (Math.abs(c[0] - a) < Math.abs(best[0] - a)) best = c; return (best[1] + best[2]) / 2; }
/** The skin of one lid nearest a place, and how much each counts. Outer skin only: the lid's inner face slides behind the ball. */
function near8(l: Skin[], a: number, b: number): [Skin, number][] { const o = l.filter((q) => q.r > 1.07).map((q): [Skin, number] => [q, (q.a - a) ** 2 + (q.b - b) ** 2]).sort((x, y) => x[1] - y[1]).slice(0, 8).map(([q, d]): [Skin, number] => [q, 1 / (d + 0.0006)]), sum = o.reduce((s, x) => s + x[1], 0); return o.map(([q, w]) => [q, w / sum]); }
/** A move as pack.py packs it. */
function move(R: Uint32Array, row: number, j: number): V3 { const o = row + (j >> 1) * 4 + (j & 1) * 2, a = R[o]!, b = R[o + 1]!, s = (x: number): number => (((x & 0x1fff) << 19) >> 19) * (0.04 / 4095); return [s(a), s(a >>> 13), s((a >>> 26) | ((b & 0x7f) << 6))]; }
/** The quartic nearest some points, found again without those it leaves far off. */
function fit(p: [number, number][]): number[] {
  let c: number[] = [], keep = p; for (let turn = 0; turn < 3; turn++) { const m = Array.from({ length: 5 }, () => new Array<number>(6).fill(0)); for (const [x, y] of keep) for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) m[i]![j]! += x ** (i + j); m[i]![5]! += y * x ** i; } for (let i = 0; i < 5; i++) { m[i]![i]! += 1e-7; for (let j = 0; j < 5; j++) if (j !== i) { const k = m[j]![i]! / m[i]![i]!; for (let q = i; q < 6; q++) m[j]![q]! -= k * m[i]![q]!; } } c = m.map((r, i) => r[5]! / r[i]!); const off = p.map(([x, y]) => Math.abs(y - c.reduce((s, k, i) => s + k * x ** i, 0))), most = Math.max(0.03, off.slice().sort((a, b) => a - b)[Math.floor(p.length * 0.75)]! * 2); keep = p.filter((_, i) => off[i]! <= most); } return c;
}
