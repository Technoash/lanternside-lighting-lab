// The lettering on whatever moves: names, numbers, plates and the figures on screens. The letters are our own, drawn here as
// outlines (upright strokes heavier than level ones, round letters a little taller than flat ones), and set into lines with
// the space each pair needs. The sheet holds, for every point, how far it is from the edge of the ink, so an edge is sharp
// however near the eye comes; and beside it how much ink there is, whose smaller copies are what far lettering fades into.
type P = readonly [number, number]; type Poly = P[];
/** A piece of a letter: ink laid down, or cut out of what is there. A letter stands a hundred high. */ interface Piece { ink: boolean; line: Poly }
/** How thick upright and level strokes are. */ const S = 17, H = 14.2, OVER = 1.6;
const ink = (...line: P[]): Piece => ({ ink: true, line }), cut = (...line: P[]): Piece => ({ ink: false, line }), but = (p: Piece): Piece => ({ ink: false, line: p.line });
const bar = (x: number, y: number, w: number, h: number): Piece => ink([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
/** Rounder than a box and squarer than a circle. */
const round = (x: number, y: number, rx: number, ry: number, n = 48, a0 = 0, a1 = Math.PI * 2, e = 2.28): Poly => Array.from({ length: n }, (_, i): P => { const a = a0 + ((a1 - a0) * i) / (a1 - a0 > 6 ? n : n - 1), q = (v: number): number => Math.sign(v) * Math.abs(v) ** (2 / e); return [x + q(Math.cos(a)) * rx, y + q(Math.sin(a)) * ry]; });
const ring = (x: number, y: number, rx: number, ry: number, s = S, h = H): Piece[] => [ink(...round(x, y, rx, ry)), cut(...round(x, y, rx - s, ry - h))];
/** Flat to the left, round to the right. */
const bowl = (x0: number, x1: number, y0: number, y1: number, turn: number): Piece => ink([x0, y0], ...round(turn, (y0 + y1) / 2, x1 - turn, (y1 - y0) / 2, 26, -Math.PI / 2, Math.PI / 2), [x0, y1]);
/** A pen along curves, `[x, y, width]` where it starts and then two handles and an end for each. */
function pen(from: [number, number, number], ...to: [number, number, number, number, number, number, number][]): Piece {
  const l: Poly = [], r: Poly = []; let [x, y, w] = from; const N = 12, put = (px: number, py: number, dx: number, dy: number, k: number): void => { const q = Math.hypot(dx, dy) || 1; l.push([px - (dy / q) * k * 0.5, py + (dx / q) * k * 0.5]); r.push([px + (dy / q) * k * 0.5, py - (dx / q) * k * 0.5]); };
  for (const [a, b, c, d, e, f, v] of to) { for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t; put(u * u * u * x + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * e, u * u * u * y + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f, u * u * (a - x) + 2 * u * t * (c - a) + t * t * (e - c), u * u * (b - y) + 2 * u * t * (d - b) + t * t * (f - d), w + (v - w) * t * t * (3 - 2 * t)); } x = e; y = f; w = v; }
  return ink(...l, ...r.reverse());
}
const turned = (p: Piece[], w: number): Piece[] => p.map((q) => ({ ink: q.ink, line: q.line.map(([x, y]): P => [w - x, 100 - y]) }));
const SIX: Piece[] = [pen([48.5, 81, 15.5], [45, 89.5, 39, 94, 32, 94, H], [17, 94, 11.5, 72, 11.5, 36, S]), ...ring(30, 31.4, 27, 33)];
/** Width, room to its left, room to its right, and its pieces. */
const GLYPHS: Record<string, [number, number, number, Piece[]]> = {
  A: [73, 1, 1, [ink([0, 0], [27, 100], [46, 100], [73, 0]), cut([18.4, 0], [23.8, 20], [49.2, 20], [54.6, 0]), cut([27.4, 33.6], [45.6, 33.6], [36.5, 68])]],
  B: [64, 8, 4, [bowl(0, 59.5, 46, 100, 34), bowl(0, 64, 0, 55, 34), but(bowl(S, 43, 57.6, 86.2, 32)), but(bowl(S, 46.5, H, 44.2, 32))]],
  C: [70, 4, 3, [...ring(37, 50, 37, 50 + OVER), cut([44, 65], [90, 78], [90, 22], [44, 35])]],
  D: [71, 8, 4, [bowl(0, 71, 0, 100, 27), but(bowl(S, 71 - S, H, 100 - H, 28))]],
  E: [54, 8, 3, [bar(0, 0, S, 100), bar(0, 0, 54, H), bar(0, 43.4, 49, H), bar(0, 100 - H, 53, H)]],
  F: [52, 8, 1, [bar(0, 0, S, 100), bar(0, 41, 47, H), bar(0, 100 - H, 52, H)]],
  G: [73, 4, 7, [...ring(37, 50, 37, 50 + OVER), cut([44, 48], [90, 48], [90, 78], [44, 65]), ink([54, 14], [63, 14], [73, 32], [73, 52], [39, 52], [39, 38.8], [56, 38.8], [56, 26])]],
  H: [71, 8, 8, [bar(0, 0, S, 100), bar(71 - S, 0, S, 100), bar(0, 43, 71, H)]],
  I: [S, 8, 8, [bar(0, 0, S, 100)]],
  J: [46, 2, 8, [pen([37.5, 100, S], [37.5, 76, 37.5, 52, 37.5, 31, S], [37.5, 14, 31, 6.2, 20.5, 6.2, H], [12, 6.2, 6.5, 11, 3.5, 20, 15])]],
  K: [69, 8, 1, [bar(0, 0, S, 100), ink([S - 2, 33], [S - 2, 55], [46, 100], [67, 100]), ink([25.5, 51], [38, 64.5], [69, 0], [49, 0])]],
  L: [51, 8, 1, [bar(0, 0, S, 100), bar(0, 0, 51, H)]],
  M: [85, 8, 8, [bar(0, 0, 16, 100), bar(69, 0, 16, 100), ink([0, 100], [19.5, 100], [51.5, 15], [34.5, 15]), ink([85, 100], [65.5, 100], [33.5, 15], [50.5, 15])]],
  N: [72, 8, 8, [bar(0, 0, 16.5, 100), bar(55.5, 0, 16.5, 100), ink([0, 100], [18.5, 100], [72, 0], [53.5, 0])]],
  O: [77, 4, 4, ring(38.5, 50, 38.5, 50 + OVER)],
  P: [61, 8, 2, [bowl(0, 61, 39, 100, 33), but(bowl(S, 61 - S, 39 + H, 100 - H, 32)), bar(0, 0, S, 100)]],
  Q: [77, 4, 3, [...ring(38.5, 50, 38.5, 50 + OVER), ink([39, 26], [55, 26], [77, -5], [59, -5])]],
  R: [65, 8, 2, [bowl(0, 61, 41, 100, 33), but(bowl(S, 61 - S, 41 + H, 100 - H, 32)), bar(0, 0, S, 100), ink([26, 46], [44, 46], [65, 0], [45.5, 0])]],
  S: [63, 4, 4, [pen([53.5, 74, 15.5], [50.5, 87, 43, 94, 32, 94, H], [19, 94, 11.5, 86.5, 11.5, 75, 16], [11.5, 60, 23, 56, 32, 52, 16.5], [43, 47, 53.5, 42.5, 53.5, 27, 17], [53.5, 13.5, 44.5, 6, 31.5, 6, H], [18.5, 6, 11, 13.5, 8.5, 27, 15.5])]],
  T: [62, 2, 2, [bar(0, 100 - H, 62, H), bar(31 - S / 2, 0, S, 100)]],
  U: [71, 7, 7, [pen([S / 2, 100, S], [S / 2, 78, S / 2, 58, S / 2, 37, S], [S / 2, 15, 19, 5.8, 35.5, 5.8, H], [52, 5.8, 71 - S / 2, 15, 71 - S / 2, 37, S], [71 - S / 2, 58, 71 - S / 2, 78, 71 - S / 2, 100, S])]],
  V: [70, 1, 1, [ink([0, 100], [18.4, 100], [35, 27], [51.6, 100], [70, 100], [44.3, 0], [25.7, 0])]],
  W: [102, 1, 1, [ink([0, 100], [17.6, 100], [29, 29], [43, 100], [59, 100], [73, 29], [84.4, 100], [102, 100], [82.6, 0], [64, 0], [51, 66], [38, 0], [19.4, 0])]],
  X: [70, 1, 1, [ink([0, 0], [20, 0], [69, 100], [49, 100]), ink([1, 100], [21, 100], [70, 0], [50, 0])]],
  Y: [69, 1, 1, [ink([0, 100], [19, 100], [34.5, 57], [50, 100], [69, 100], [43, 39], [43, 0], [26, 0], [26, 39])]],
  Z: [61, 3, 3, [bar(1, 100 - H, 59, H), bar(0, 0, 61, H), ink([0, 0], [20, 0], [60, 100], [40, 100])]],
  "0": [60, 3, 3, ring(30, 50, 27.5, 50 + OVER, 16.5)],
  "1": [60, 3, 3, [bar(26, 0, S, 100), ink([26, 100], [30, 100], [30, 79], [8, 69], [8, 84])]],
  "2": [60, 3, 3, [pen([12.5, 71, 15.5], [13.5, 86, 20.5, 94, 31, 94, H], [42.5, 94, 48.5, 86.5, 48.5, 75, 16.5], [48.5, 58, 33, 47, 15, 8, S]), bar(5, 0, 52, H)]],
  "3": [60, 3, 3, [pen([10.5, 78, 15.5], [13.5, 88.5, 20, 94, 29.5, 94, H], [41, 94, 47, 87, 47, 76, 16.5], [47, 63, 39, 54, 23, 54, 13.5]), pen([23, 54, 13.5], [41, 54, 49.5, 43.5, 49.5, 29.5, 17], [49.5, 14.5, 41.5, 6, 28.5, 6, H], [17, 6, 10, 12, 7.5, 24, 15.5])]],
  "4": [60, 3, 3, [ink([33, 100], [51, 100], [51, 0], [35, 0], [35, 20], [2, 20], [2, 35]), cut([35, 34], [35, 80], [16.5, 34]), bar(35, 20, 23, 14)]],
  "5": [60, 3, 3, [bar(11, 100 - H, 42, H), ink([11, 100], [26.5, 100], [23.5, 54], [8.5, 46]), pen([14, 49, 13], [18, 56.5, 24, 60, 30.5, 60, 13.6], [43, 60, 49.5, 49, 49.5, 34, 17], [49.5, 17, 41.5, 6, 28, 6, H], [17, 6, 10, 12, 7.5, 24, 15.5])]],
  "6": [60, 3, 3, SIX],
  "7": [60, 3, 3, [ink([5, 100], [56, 100], [56, 87], [30, 0], [11.5, 0], [38, 100 - H], [5, 100 - H])]],
  "8": [60, 3, 3, [ink(...round(30, 75, 24, 26.4)), ink(...round(30, 28, 27.5, 29.6)), cut(...round(30, 74.6, 9, 13.2, 36, 0, Math.PI * 2, 2.1)), cut(...round(30, 28.2, 11.2, 15.8, 36, 0, Math.PI * 2, 2.1))]],
  "9": [60, 3, 3, turned(SIX, 60)],
  "-": [36, 5, 5, [bar(0, 42, 36, H)]], ".": [S, 5, 5, [bar(0, 0, S, S)]],
  "%": [92, 3, 3, [...ring(21, 73, 21, 28, 13, 11), ...ring(71, 27, 21, 28, 13, 11), ink([22, 0], [35, 0], [70, 100], [57, 100])]],
};
/** Pairs whose shapes leave a hole between them. */ const PAIRS: Record<string, number> = { AT: -9, TA: -9, LT: -11, LY: -10, AV: -10, VA: -10, AY: -10, FA: -8, PA: -9, TO: -3, RT: -3, FR: 0, LO: -3, KO: -4, LD: 0, RS: -1, DA: -3 };
/** What is written, in the order the shaders ask for it (WORDS below). */
const NAMES = ["LANTERNSIDE", "HALFMOON FREIGHT", "MP LTR", "MP HRN", "MP GLD", "MP FLG", "16", "PUSH", "FLAPS", "WHEELS", "CLIMB", "KT", "FT"] as const; export type Written = (typeof NAMES)[number];
/** One letter to a cell, for figures and plates. */ export const CELLS = "0123456789ABCDEFGHJKLNPRSTUVXY-.%IMOQWZ"; /** How wide a letter is, for its height. */ export const wideOf = (c: string): number => (GLYPHS[c]?.[0] ?? 40) / 100;
/** A letter's height on the sheet, the room round it, and the sheet. */ const CAP = 80, PAD = 16, ROW = CAP + PAD * 2, WIDE = 2048, CELL = 92; const PER = Math.floor(WIDE / CELL);
const line = (words: string, track = 6): { at: [string, number][]; wide: number } => { let x = 0; const at: [string, number][] = []; [...words].forEach((c, i) => { if (c === " ") { x += 56; return; } const g = GLYPHS[c]!, before = words[i - 1]; if (before && before !== " ") x += g[1] + GLYPHS[before]![2] + track + (PAIRS[before + c] ?? 0); at.push([c, x]); x += g[0]; }); return { at, wide: x }; };
const set = (() => { const out: { x: number; row: number; line: ReturnType<typeof line> }[] = []; const left: number[] = []; for (const n of NAMES) { const l = line(n, n.length > 10 ? 9 : 6), w = Math.ceil((l.wide * CAP) / 100) + PAD * 2; let r = left.findIndex((x) => x + w <= WIDE); if (r < 0) r = left.push(0) - 1; out.push({ x: left[r]! + PAD, row: r, line: l }); left[r]! += w; } return { lines: out, rows: left.length }; })();
const HIGH = (set.rows + Math.ceil(CELLS.length / PER)) * ROW;
export const word = (n: Written): string => `${NAMES.indexOf(n)}u`; /** How long a line is, in letters' heights. */ export const long = (n: Written): number => set.lines[NAMES.indexOf(n)]!.line.wide / 100;
/** A piece's sides, laid out to be gone through quickly, and the box they are in. */
const sides = (l: Poly): { e: Float64Array; box: [number, number, number, number] } => { const e = new Float64Array(l.length * 5), xs = l.map((p) => p[0]), ys = l.map((p) => p[1]); l.forEach(([bx, by], i) => { const [ax, ay] = l[(i || l.length) - 1]!, dx = bx - ax, dy = by - ay; e.set([ax, ay, dx, dy, dx || dy ? 1 / (dx * dx + dy * dy) : 0], i * 5); }); return { e, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; };
/** How far a point is from a piece's edge; less than nought inside. No further than `most` is asked after. */
function away({ e, box }: ReturnType<typeof sides>, x: number, y: number, most: number): number {
  if (x < box[0] - most || y < box[1] - most || x > box[2] + most || y > box[3] + most) return most; let d = 1e9, inside = false;
  for (let i = 0; i < e.length; i += 5) { const ay = e[i + 1]!, ex = e[i + 2]!, ey = e[i + 3]!, wx = x - e[i]!, wy = y - ay; let t = (wx * ex + wy * ey) * e[i + 4]!; t = t < 0 ? 0 : t > 1 ? 1 : t; const dx = wx - ex * t, dy = wy - ey * t, q = dx * dx + dy * dy; if (q < d) d = q; if (ay > y !== ay + ey > y && wx < (ex * wy) / ey) inside = !inside; } return inside ? -Math.sqrt(d) : Math.sqrt(d);
}
export interface Sheet { wide: number; high: number; /** Texels from the edge of the ink, and how much of the texel is ink; row 0 is the foot. */ data: Float32Array }
export function sheet(): Sheet {
  const data = new Float32Array(WIDE * HIGH * 2), k = 100 / CAP, FAR = PAD * 0.9; for (let i = 0; i < data.length; i += 2) data[i] = FAR; const made = new Map<string, { w: number; d: Float32Array }>();
  const letter = (c: string): { w: number; d: Float32Array } => { let m = made.get(c); if (m) return m; const g = GLYPHS[c]!, all = g[3].map((p) => ({ ink: p.ink, ...sides(p.line) })), w = Math.ceil(g[0] / k) + PAD * 2 + 2, d = new Float32Array(w * ROW); for (let y = 0; y < ROW; y++) for (let x = 0; x < w; x++) { const px = (x + 0.5 - PAD) * k, py = (y + 0.5 - PAD) * k; let a = 1e9; for (const p of all) { const q = away(p, px, py, FAR * k); a = p.ink ? Math.min(a, q) : Math.max(a, -q); } d[y * w + x] = a / k; } made.set(c, (m = { w, d })); return m; };
  // Whole texels only: a letter is the same wherever it is set, and is worked out once.
  const put = (c: string, x0: number, row: number): void => { const m = letter(c); for (let y = 0; y < ROW; y++) for (let x = 0; x < m.w; x++) { const X = x0 - PAD + x; if (X < 0 || X >= WIDE) continue; const i = ((row * ROW + y) * WIDE + X) * 2; data[i] = Math.min(data[i]!, m.d[y * m.w + x]!); } };
  for (const l of set.lines) for (const [c, x] of l.line.at) put(c, Math.round(l.x + x / k), l.row); [...CELLS].forEach((c, i) => put(c, Math.round((i % PER) * CELL + CELL / 2 - GLYPHS[c]![0] / k / 2), set.rows + Math.floor(i / PER)));
  for (let i = 0; i < data.length; i += 2) data[i + 1] = Math.max(0, Math.min(1, 0.5 - data[i]!)); return { wide: WIDE, high: HIGH, data };
}
/** Needs \`glyphs\` and \`rich\`, and ownX and ownY: how far on the thing's own skin the next pixel across and the next one up are. */
export const GLYPHS_WGSL = /* wgsl */ `
const LINES = array<vec3f, ${NAMES.length}>(${set.lines.map((l) => `vec3f(${l.x}.0, ${l.row * ROW + PAD}.0, ${(l.line.wide / 100).toFixed(4)})`).join(", ")});
var<private> ownX: vec3f; var<private> ownY: vec3f;
/** How much ink there is at a place on the sheet, in texels. \`gx\` and \`gy\`: how far on it the next pixels are. */
fn inkAt(p: vec2f, gx: vec2f, gy: vec2f) -> f32 {
  let size = vec2f(${WIDE}.0, ${HIGH}.0); let k = exp2(F.lens.w); let a = gx * k; let b = gy * k; let foot = max(length(a), length(b)); let s = textureSampleGrad(glyphs, rich, p / size, a / size, b / size).rg; if (foot > 1.0) { return s.g; }
  // Close up: which way the edge runs, and so how wide a pixel is across it.
  let e = 0.75; let n = vec2f(textureSampleLevel(glyphs, rich, (p + vec2f(e, 0.0)) / size, 0.0).r, textureSampleLevel(glyphs, rich, (p + vec2f(0.0, e)) / size, 0.0).r) - textureSampleLevel(glyphs, rich, p / size, 0.0).r; let g = n / max(length(n), 1e-4); let w = max(length(vec2f(dot(g, a), dot(g, b))), 1e-4);
  return mix(saturate(0.5 - s.r / w), s.g, smoothstep(0.6, 1.0, foot));
}
/** A line of lettering. \`q\`: along it from its first letter and up from its foot, in letters' heights; \`gx\`, \`gy\`: the same for the next pixels. */
fn written(q: vec2f, line: u32, gx: vec2f, gy: vec2f) -> f32 { let l = LINES[line]; if (q.x < -0.1 || q.x > l.z + 0.1 || q.y < -0.12 || q.y > 1.12) { return 0.0; } return inkAt(l.xy + q * ${CAP}.0, gx * ${CAP}.0, gy * ${CAP}.0); }
/** One letter or figure, \`q\` from the middle of its foot. */
fn letter(q: vec2f, n: u32, gx: vec2f, gy: vec2f) -> f32 { if (abs(q.x) > 0.52 || q.y < -0.12 || q.y > 1.12) { return 0.0; } return inkAt(vec2f((f32(n % ${PER}u) + 0.5) * ${CELL}.0, f32(${set.rows}u + n / ${PER}u) * ${ROW}.0 + ${PAD}.0) + q * ${CAP}.0, gx * ${CAP}.0, gy * ${CAP}.0); }
`;
