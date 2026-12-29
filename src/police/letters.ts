// The force's lettering: one weight, round corners, worked out from lines and arcs where it is looked at. There is no picture
// of it to run out of dots, so it is as sharp with your nose on the door as from the other end of the street.
import { FORCE, ink } from "./force.js";
type Prim = readonly ["l", number, number, number, number] | readonly ["a", number, number, number, number];
const l = (x0: number, y0: number, x1: number, y1: number): Prim => ["l", x0, y0, x1, y1];
/** Part of a ring: its middle, how wide, and which quarters of it (1 upper right, 2 upper left, 4 lower left, 8 lower right). */
const a = (x: number, y: number, r: number, quarters: number): Prim => ["a", x, y, r, quarters];
/** Half the weight of a stroke, and how tall a letter is over all, in the units the letters are drawn in. */
export const WEIGHT = 7, TALL = 48 + 2 * WEIGHT;
const O = [l(12, 48, 18, 48), l(12, 0, 18, 0), l(0, 12, 0, 36), l(30, 12, 30, 36), a(18, 36, 12, 1), a(12, 36, 12, 2), a(12, 12, 12, 4), a(18, 12, 12, 8)];
export const GLYPHS: Record<string, { wide: number; prims: Prim[] }> = {
  "0": { wide: 30, prims: O }, "1": { wide: 11, prims: [l(0, 39, 11, 48), l(11, 48, 11, 0)] }, "2": { wide: 30, prims: [a(15, 33, 15, 3), l(28, 27, 0, 0), l(0, 0, 30, 0)] }, "3": { wide: 28, prims: [a(16, 36, 12, 11), a(15, 13, 13, 13), l(10, 25, 16, 25)] }, "4": { wide: 32, prims: [l(24, 0, 24, 48), l(24, 48, 0, 14), l(0, 14, 32, 14)] },
  "5": { wide: 29, prims: [l(26, 48, 4, 48), l(4, 48, 3, 28), l(3, 28, 14, 30), a(14, 15, 15, 13)] }, "6": { wide: 30, prims: [a(15, 15, 15, 15), l(2, 22, 18, 48)] }, "7": { wide: 28, prims: [l(0, 48, 28, 48), l(28, 48, 9, 0)] }, "8": { wide: 29, prims: [a(14, 37, 11, 15), a(14, 13, 13, 15)] }, "9": { wide: 30, prims: [a(15, 33, 15, 15), l(28, 26, 12, 0)] },
  A: { wide: 34, prims: [l(0, 0, 17, 48), l(17, 48, 34, 0), l(6, 15, 28, 15)] }, C: { wide: 28, prims: [l(12, 48, 17, 48), l(12, 0, 17, 0), l(0, 12, 0, 36), a(17, 37, 11, 1), a(12, 36, 12, 2), a(12, 12, 12, 4), a(17, 11, 11, 8)] }, D: { wide: 30, prims: [l(0, 0, 0, 48), l(0, 48, 14, 48), l(0, 0, 14, 0), a(14, 32, 16, 1), a(14, 16, 16, 8), l(30, 16, 30, 32)] },
  E: { wide: 25, prims: [l(0, 0, 0, 48), l(0, 48, 25, 48), l(0, 24, 21, 24), l(0, 0, 25, 0)] }, I: { wide: 0, prims: [l(0, 0, 0, 48)] }, L: { wide: 24, prims: [l(0, 48, 0, 0), l(0, 0, 24, 0)] }, N: { wide: 32, prims: [l(0, 0, 0, 48), l(0, 48, 32, 0), l(32, 0, 32, 48)] }, O: { wide: 30, prims: O },
  P: { wide: 30, prims: [l(0, 0, 0, 48), l(0, 48, 17, 48), a(17, 35, 13, 9), l(17, 22, 0, 22)] }, R: { wide: 30, prims: [l(0, 0, 0, 48), l(0, 48, 17, 48), a(17, 35, 13, 9), l(17, 22, 0, 22), l(15, 22, 30, 0)] }, S: { wide: 29, prims: [a(17, 36, 12, 1), l(12, 48, 17, 48), a(12, 36, 12, 6), l(12, 24, 17, 24), a(17, 12, 12, 9), l(12, 0, 17, 0), a(12, 12, 12, 4)] }, T: { wide: 32, prims: [l(0, 48, 32, 48), l(16, 48, 16, 0)] },
  B: { wide: 29, prims: [l(0, 0, 0, 48), l(0, 48, 16, 48), l(0, 26, 16, 26), l(0, 0, 16, 0), a(16, 37, 11, 9), a(16, 13, 13, 9)] }, F: { wide: 25, prims: [l(0, 0, 0, 48), l(0, 48, 25, 48), l(0, 24, 21, 24)] }, G: { wide: 28, prims: [l(12, 48, 17, 48), l(12, 0, 17, 0), l(0, 12, 0, 36), a(17, 37, 11, 1), a(12, 36, 12, 2), a(12, 12, 12, 4), a(17, 11, 11, 8), l(28, 11, 28, 22), l(28, 22, 17, 22)] }, H: { wide: 30, prims: [l(0, 0, 0, 48), l(30, 0, 30, 48), l(0, 24, 30, 24)] },
  " ": { wide: 8, prims: [] }, "/": { wide: 18, prims: [l(0, 0, 18, 48)] }, J: { wide: 20, prims: [l(20, 48, 20, 10), a(10, 10, 10, 12)] }, K: { wide: 30, prims: [l(0, 0, 0, 48), l(28, 48, 0, 18), l(10, 28, 30, 0)] }, M: { wide: 38, prims: [l(0, 0, 0, 48), l(0, 48, 19, 14), l(19, 14, 38, 48), l(38, 48, 38, 0)] }, Q: { wide: 30, prims: [...O, l(18, 14, 31, 0)] }, U: { wide: 30, prims: [l(0, 48, 0, 15), l(30, 48, 30, 15), a(15, 15, 15, 12)] },
  V: { wide: 32, prims: [l(0, 48, 16, 0), l(16, 0, 32, 48)] }, W: { wide: 44, prims: [l(0, 48, 11, 0), l(11, 0, 22, 40), l(22, 40, 33, 0), l(33, 0, 44, 48)] }, X: { wide: 32, prims: [l(0, 0, 32, 48), l(0, 48, 32, 0)] }, Y: { wide: 30, prims: [l(0, 48, 15, 24), l(30, 48, 15, 24), l(15, 24, 15, 0)] }, Z: { wide: 28, prims: [l(0, 48, 28, 48), l(28, 48, 0, 0), l(0, 0, 28, 0)] },
};
const GAP = 10;
/** Where each letter of a word begins, and how wide the whole word is, for letters one unit tall. */
export function layOut(word: string): { at: number[]; wide: number } { let x = WEIGHT; const at: number[] = []; for (const c of word) { const g = GLYPHS[c]; if (!g) throw new Error(`the police have no letter ${c}`); at.push(x); x += g.wide + 2 * WEIGHT + GAP; } return { at: at.map((v) => v / TALL), wide: (x - GAP - WEIGHT) / TALL }; }
/** How far a place is from a word's ink, in letters' heights; less than nothing is in it. The same sums as the card does, for the checks. */
export function inkAt(word: string, x: number, y: number): number {
  let d = 1e3; const { at } = layOut(word); [...word].forEach((c, i) => { const px = (x - at[i]!) * TALL, py = y * TALL - WEIGHT; for (const [k, p, q, r, s] of GLYPHS[c]!.prims) d = Math.min(d, k === "l" ? ((): number => { const ex = r - p, ey = s - q, t = Math.max(0, Math.min(1, ((px - p) * ex + (py - q) * ey) / (ex * ex + ey * ey || 1))); return Math.hypot(px - p - ex * t, py - q - ey * t); })() : ((): number => { const u = px - p, v = py - q, quarter = v >= 0 ? (u >= 0 ? 1 : 2) : u < 0 ? 4 : 8; return s & quarter ? Math.abs(Math.hypot(u, v) - r) : 1e3; })()); }); return (d - WEIGHT) / TALL;
}
/** After the force's own two, what stands on its motorbikes' tyres: whose they are, what for, and how big, in front and behind. A maker of nowhere. */ export const WORDS = [FORCE.word, FORCE.name, "TARNWELL", "ALL WEATHER", "120 70 17", "180 55 17", /* The plate behind one, and its dial. */ "LN2", "7PD", "KM/H", /* What its helicopter is registered as. */ "LN 07"] as const;
/** The card is only given the letters that are used. */ const NAMES = Object.keys(GLYPHS).filter((n) => /\d/.test(n) || WORDS.some((w) => w.includes(n))), MOST = Math.max(...NAMES.map((n) => GLYPHS[n]!.prims.length));
/** A line: two ends of six bits a number. An arc: its middle, how wide, its quarters, and the top bit. */
const pack = ([k, p, q, r, s]: Prim): number => (((k === "a" ? 1 << 31 : 0) | (p << 18) | (q << 12) | (r << 6) | s) >>> 0);
const prims = NAMES.flatMap((n) => { const g = GLYPHS[n]!.prims.map(pack); while (g.length < MOST) g.push(0xffffffff); return g; }), laid = WORDS.map(layOut), start = WORDS.map((_, i) => WORDS.slice(0, i).join("").length), f = (v: number): string => v.toFixed(5);
/** Where a letter is in the card's list. */ export const named = (c: string): number => NAMES.indexOf(c);
export const LETTERS_WGSL = /* wgsl */ `
const PENS = array<u32, ${prims.length}>(${prims.map((v) => `${v}u`).join(",")});
const WORDLY = array<vec2f, ${WORDS.join("").length}>(${WORDS.flatMap((w, i) => [...w].map((c, k) => `vec2f(${NAMES.indexOf(c)}.0,${f(laid[i]!.at[k]!)})`)).join(",")});
fn penned(g: u32, q: vec2f) -> f32 { let p = vec2f(q.x, q.y - ${f(WEIGHT / TALL)}) * ${TALL}.0; var d = 1e3; var S = PENS; for (var i = 0u; i < ${MOST}u; i++) { let v = S[g * ${MOST}u + i]; if (v == 0xffffffffu) { break; } let a = vec2f(f32((v >> 18u) & 63u), f32((v >> 12u) & 63u)); let w = p - a;
    if (v >> 31u == 1u) { let quarter = select(select(8u, 4u, w.x < 0.0), select(2u, 1u, w.x >= 0.0), w.y >= 0.0); if ((v & quarter) != 0u) { d = min(d, abs(length(w) - f32((v >> 6u) & 63u))); } } else { let e = vec2f(f32((v >> 6u) & 63u), f32(v & 63u)) - a; d = min(d, length(w - e * clamp(dot(w, e) / max(dot(e, e), 1e-3), 0.0, 1.0))); } }
  return (d - ${WEIGHT}.0) / ${TALL}.0; }
/** How far a place is from a word's ink, in letters' heights. \`q\`: along and up, one letter high; 0 is the word's middle along, and its foot. */
fn inkOf(which: i32, q0: vec2f) -> f32 { let wide = array<f32, ${WORDS.length}>(${laid.map((w) => f(w.wide)).join(",")})[which]; let q = vec2f(q0.x + wide * 0.5, q0.y); if (q.y < -0.3 || q.y > 1.3 || q.x < -0.3 || q.x > wide + 0.3) { return 1.0; } let first = array<u32, ${WORDS.length}>(${start.map((s) => `${s}u`).join(",")})[which]; let count = array<u32, ${WORDS.length}>(${WORDS.map((w) => `${w.length}u`).join(",")})[which]; var d = 1.0; var W = WORDLY;
  for (var i = 0u; i < count; i++) { let w = W[first + i]; if (q.x > w.y - 0.42 && q.x < w.y + 0.95) { d = min(d, penned(u32(w.x), vec2f(q.x - w.y, q.y))); } } return d; }
/** The same for a number of one or two figures. */
fn inkOfNumber(n: i32, q: vec2f) -> f32 { if (q.y < -0.3 || q.y > 1.3 || abs(q.x) > 1.2) { return 1.0; } if (n < 10) { return penned(u32(n), vec2f(q.x + ${f(15 / TALL)}, q.y)); } let step = ${f((30 + 2 * WEIGHT + GAP) / TALL)}; return min(penned(u32(n / 10), vec2f(q.x + step * 0.5 + ${f(15 / TALL)}, q.y)), penned(u32(n % 10), vec2f(q.x - step * 0.5 + ${f(15 / TALL)}, q.y))); }
fn boxy(p: vec2f, h: vec2f, r: f32) -> f32 { let q = abs(p) - h + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
fn inked(d: f32, px: f32) -> f32 { return smoothstep(px * 0.75, -px * 0.75, d); }
/** The badge, one unit tall about its middle: a tall six-sided plate, a lantern alight on it, and two lines of water. Colour, and how much of it is there. */
fn badge(q: vec2f, px: f32) -> vec4f {
  let x = abs(q.x); let plate = max(x - 0.36, x * 0.52 + abs(q.y) * 0.854 - 0.427); if (plate > px) { return vec4f(0.0); } let coral = ${ink("coral")}; let pale = ${ink("white")}; var c = mix(coral, ${ink("petrol")}, inked(plate + 0.035, px));
  let p = q - vec2f(0.0, 0.06); let glass = boxy(p, vec2f(0.115, 0.135), 0.05); let lantern = min(min(max(glass, -(glass + 0.028)), boxy(p - vec2f(0.0, 0.165), vec2f(0.085, 0.022), 0.015)), min(boxy(p + vec2f(0.0, 0.160), vec2f(0.105, 0.022), 0.015), abs(length(p - vec2f(0.0, 0.225)) - 0.05) - 0.012)); c = mix(c, pale, inked(lantern, px));
  let y = p.y + 0.03; let flame = length(vec2f(p.x * (1.35 + 3.0 * clamp(y, -0.05, 0.12) * 4.0), y)) - 0.068; c = mix(c, ${ink("flame")}, inked(flame, px)); let wave = 0.012 * sin(q.x * 38.0); let water = max(min(abs(q.y + 0.215 + wave) - 0.010, abs(q.y + 0.262 + wave) - 0.010), x - 0.20 + max(0.0, -0.22 - q.y) * 1.2); c = mix(c, pale, inked(water, px)); return vec4f(c, inked(plate, px));
}`;
