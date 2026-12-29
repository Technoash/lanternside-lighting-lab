// What the inside of an aircraft is fitted out with: panels in sections, switches, knobs, keys, lamps, dials, bezels, vents,
// hoses, straps. Built with the pencil the weapons are drawn with (arms/kit.ts), in millimetres, and painted by
// gpu/cabin.wgsl.ts. Every fitting stands at nought and rises along +z, toward whoever uses it.
import type * as THREE from "three";
import { codeOf, type P2, type P3, Piece, rect, ring, rounded, STUFF } from "../../arms/kit.js";
import { CELLS, wideOf } from "../../engine/gpu/glyphs.js";
export { type P2, type P3, rect, ring, rounded };
/** What it is made of, in the order gpu/cabin.wgsl.ts knows it, and what a ray takes it for. */
export const CABIN = {
  panel: [0.030, 0.032, 0.035], grey: [0.082, 0.090, 0.096], metal: [0.42, 0.41, 0.39], knob: [0.022, 0.022, 0.023], key: [0.034, 0.035, 0.037], breaker: [0.012, 0.012, 0.012], bezel: [0.016, 0.016, 0.018], rubber: [0.016, 0.016, 0.016],
  black: [0.045, 0.046, 0.050], white: [0.62, 0.60, 0.55], dark: [0.004, 0.004, 0.004], glass: [0.010, 0.012, 0.018], cushion: [0.060, 0.068, 0.045], leather: [0.090, 0.050, 0.030], red: [0.42, 0.030, 0.022], stripes: [0.35, 0.24, 0.02],
  strap: [0.150, 0.138, 0.098], hood: [0.028, 0.028, 0.030], amber: [0.045, 0.028, 0.014], green: [0.014, 0.036, 0.018], alarm: [0.045, 0.014, 0.012], smoked: [0.030, 0.028, 0.026], nickel: [0.55, 0.54, 0.51], quilt: [0.090, 0.098, 0.080],
  attitude: [0.05, 0.05, 0.05], speed: [0.02, 0.02, 0.02], height: [0.02, 0.02, 0.02], gauge: [0.02, 0.02, 0.02], compass: [0.02, 0.02, 0.02], mirror: [0.30, 0.33, 0.36], readout: [0.010, 0.020, 0.014], grip: [0.050, 0.050, 0.052],
} as const satisfies Record<string, readonly [number, number, number]>;
export type Made = keyof typeof CABIN; export const MADE = Object.keys(CABIN) as Made[];
/** The pencil's own names, by number: a fitting borrows the number, and the paint reads it as one of the above. */ const LENT = Object.keys(STUFF) as (keyof typeof STUFF)[];
/** What a ray takes a triangle for, by its tint. */
export const cabinTone = (t: number): readonly [number, number, number] => CABIN[MADE[Math.round(t * 32)] ?? "dark"];
/** The pencil's bare triangle, which it keeps to itself. */ interface Raw { tri(a: P3, b: P3, c: P3, q: unknown[], soft: number): void; group: number }
const T = Math.PI * 2;
export class Fit extends Piece {
  /** Letters, by the triangles they are on: which cell of the sheet, and where on it each corner lies. */ private readonly ink: { from: number; cell: number; uv: number[] }[] = []; /** Faces of dials. */ private readonly face: { from: number; uv: number[] }[] = [];
  constructor(name = "fit") { super(name); this.as("panel"); }
  as(m: Made, wear = 1): this { return this.of(LENT[MADE.indexOf(m)]!, wear); }
  get made(): Made { return MADE[codeOf(this.stuff)]!; }
  /** For a moment, made of something else. */ in_(m: Made, f: (p: this) => void, wear = 1): this { const was = this.stuff, w = this.wear; this.as(m, wear); f(this); this.stuff = was; this.wear = w; return this; }
  /** Draw `f` at a place on what lies in front. */ at(x: number, y: number, f: (p: this) => void, turn = 0, z = 0): this { return this.with([x, y, z], [0, 0, turn], f); }
  /** How high what is lettered stands: letters lie just over it, or the two would fight for the same place. */ rise = 0;
  /** Lettering, its middle (or its left or right end) at x, y; `h` high. */
  text(words: string, x: number, y: number, h = 2.6, how: "mid" | "left" | "right" = "mid", z = this.rise + 0.22): this {
    const gap = 0.17, wide = [...words].reduce((w, c) => w + (c === " " ? 0.42 : wideOf(c) + gap), -gap) * h; let at = how === "left" ? x : how === "right" ? x - wide : x - wide / 2;
    for (const c of words) { if (c === " ") { at += 0.42 * h; continue; } const n = CELLS.indexOf(c), w = wideOf(c), a = w / 2 + gap * 0.48, mid = at + (w * h) / 2; if (n >= 0) { const from = this.triangles; this.quad2([mid - a * h, y - h * 0.58, z], [mid + a * h, y - h * 0.58, z], [mid + a * h, y + h * 0.58, z], [mid - a * h, y + h * 0.58, z]); const u0 = 0.5 - a, u1 = 0.5 + a, v0 = 0, v1 = 1; this.ink.push({ from, cell: n, uv: [u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1] }); } at += (w + gap) * h; }
    return this;
  }
  /** One flat four-sided face, looking the way its corners turn. */
  quad2(a: P3, b: P3, c: P3, d: P3): this { const t = this as unknown as Raw, k = { stuff: this.stuff, worn: 0, open: 1 }; t.group++; t.tri(a, b, c, [k, k, k], 0.9); t.tri(a, c, d, [k, k, k], 0.9); return this; }
  /** A round face that is painted by where on it a place lies, each side of nought: a dial. */
  dialface(r: number, z: number, n = 32): this { for (let i = 0; i < n; i++) { const a = (i / n) * T, b = ((i + 1) / n) * T, from = this.triangles, t = this as unknown as Raw, k = { stuff: this.stuff, worn: 0, open: 1 }; t.group++; t.tri([0, 0, z], [Math.cos(a) * r, Math.sin(a) * r, z], [Math.cos(b) * r, Math.sin(b) * r, z], [k, k, k], 0.9); this.face.push({ from, uv: [0.5, 0.5, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2, 0.5 + Math.cos(b) / 2, 0.5 + Math.sin(b) / 2] }); } return this; }
  /** The same on a face with corners. */
  window(w: number, h: number, z: number): this { const from = this.triangles; this.quad2([-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]); this.face.push({ from, uv: [0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1] }); return this; }
  override shape(): THREE.BufferGeometry {
    const g = super.shape(), t = g.getAttribute("tint").array as Uint8Array, B = (v: number): number => Math.round(Math.min(1, Math.max(0, v)) * 255), put = (l: { from: number; uv: number[] }): void => { for (let i = 0; i * 2 < l.uv.length; i++) { const o = (l.from * 3 + i) * 4; t[o + 1] = B(l.uv[i * 2]!); t[o + 2] = B(l.uv[i * 2 + 1]!); } };
    for (const l of this.face) put(l); for (const l of this.ink) { put(l); for (let i = 0; i < 6; i++) t[(l.from * 3 + i) * 4 + 3] = l.cell; } return g;
  }
  /** The pencil tells out from in by the way from the first loop to the last. Bent round like a handle, a run sets off another way than it ends up: it is laid in halves, smooth across the join. */
  override loft(loops: readonly (readonly P3[])[], soft = 0.75, worn: (loop: number, i: number) => number = () => 0, caps = true): this {
    const n = loops[0]!.length, mid = (l: readonly P3[]): P3 => l.reduce<P3>((s, q) => [s[0] + q[0] / n, s[1] + q[1] / n, s[2] + q[2] / n], [0, 0, 0]), c = loops.map(mid), way = (i: number): P3 => [c[i]![0] - c[0]![0], c[i]![1] - c[0]![1], c[i]![2] - c[0]![2]], dot = (a: P3, b: P3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; let nn: P3 = [0, 0, 0]; for (let i = 0; i < n; i++) { const a = loops[0]![i]!, b = loops[0]![(i + 1) % n]!, q = cross([a[0] - c[0]![0], a[1] - c[0]![1], a[2] - c[0]![2]], [b[0] - c[0]![0], b[1] - c[0]![1], b[2] - c[0]![2]]); nn = [nn[0] + q[0], nn[1] + q[1], nn[2] + q[2]]; }
    const first = way(1), last = way(loops.length - 1), l = (v: P3): number => Math.hypot(...v) || 1, bent = loops.length > 4 && dot(nn, first) * dot(nn, last) <= 0 && Math.abs(dot(nn, first)) > 0.3 * l(nn) * l(first); if (!bent) return super.loft(loops, soft, worn, caps);
    const h = loops.length >> 1, t = this as unknown as Raw; this.loft(loops.slice(0, h + 1), soft, worn, caps); t.group--; return this.loft(loops.slice(h), soft, (j, i) => worn(j + h, i), caps);
  }
  /** How finely round things are cut, and whether small ones have their edges taken off: 1 as they should be, 0 for a slower card. */ static fine = 1;
  override lathe(line: readonly P2[], n = 28, edge = 0.3, x = 0, y = 0, soft = 0.86): this { return Fit.fine ? super.lathe(line, n, edge, x, y, soft) : super.lathe(line, Math.max(6, Math.round(n * 0.55)), 0, x, y, soft); }
  /** One head of a rivet. */ rivet(r: number): this { return this.in_("nickel", (q) => q.lathe([[0, r], [r * 0.3, r * 0.8], [r * 0.42, 0]], 8, 0)); }
  // The fittings.
  /** A quarter-turn fastener, its slot at an angle of its own. */
  dzus(x: number, y: number, z = 0, r = 3.6): this { return this.at(x, y, (p) => { p.in_("dark", (q) => q.lathe([[0.02, r + 0.9], [0.04, 0]], 10, 0)); p.in_("nickel", (q) => { q.lathe([[0, r], [0.8, r * 0.94], [1.1, 0]], 12, 0); }); p.in_("dark", (q) => q.with([0, 0, 1.1], [0, 0, (x * 37 + y * 91) % 180], (w) => w.quad2([-r * 0.8, -0.45, 0.05], [r * 0.8, -0.45, 0.05], [r * 0.8, 0.45, 0.05], [-r * 0.8, 0.45, 0.05]))); }, 0, z); }
  /** A section of a panel, with its corners fastened down. */
  section(x0: number, y0: number, x1: number, y1: number, o: { thick?: number; r?: number; holes?: P2[][]; screws?: boolean | P2[]; z?: number } = {}): this { const h = o.thick ?? 2.2, z = o.z ?? 0; this.prism(rounded(rect(x0, y0, x1, y1), o.r ?? 2.5, 3), z, z + h, 0.5, o.holes ?? []); const s = o.screws === false ? [] : Array.isArray(o.screws) ? o.screws : ([[x0 + 6.5, y0 + 6.5], [x1 - 6.5, y0 + 6.5], [x1 - 6.5, y1 - 6.5], [x0 + 6.5, y1 - 6.5]] as P2[]); for (const [x, y] of s) this.dzus(x, y, z + h, 3); return this; }
  /** A toggle: a nut, a collar and a bat that leans up, down or stands. */
  toggle(x: number, y: number, z: number, lean: -1 | 0 | 1 = 1, k = 1): this { return this.with([x, y, z], [0, 0, 0], (p) => { p.in_("nickel", (q) => { q.prism(ring(6.2, 6), 0, 2, 0.35, [], 0.3); q.lathe([[2, 4.3], [4.6, 4.3], [5.2, 3.2], [5.2, 0]], 14, 0); q.with([0, 0, 4.4], [-17 * lean, 0, 0], (w) => w.lathe([[0, 1.55], [6, 1.7], [13, 2.7], [15.6, 2.7], [16.8, 1.7], [17.1, 0]], 12, 0)); }); }, [k, k, k]); }
  /** The lid over a switch that is not thrown by accident, shut or lifted. */
  guard(x: number, y: number, z: number, made: Made = "red", up = false): this { return this.with([x, y + 11, z + 3], [up ? -72 : 0, 0, 0], (p) => p.in_(made, (q) => { q.with([0, -11, 0], [0, 0, 0], (w) => { w.side(rounded([[-1, -13], [-19, -12], [-21, 2], [-15, 12], [-1, 13]] as P2[], 2.4, 3).map(([a, b]) => [-a, b] as P2), -8.4, 8.4, 0.7); }); q.in_("nickel", (w) => w.with([0, 0.5, 0.5], [0, 90, 0], (e) => e.lathe([[-9.5, 0], [-9.5, 1.5], [9.5, 1.5], [9.5, 0]], 10, 0.2))); })); }
  /** A knob with a knurled edge and a line that says where it stands. */
  knob(x: number, y: number, z: number, r = 8, high = 12, turn = 0, o: { skirt?: number; made?: Made; line?: boolean } = {}): this {
    return this.with([x, y, z], [0, 0, turn], (p) => p.in_(o.made ?? "knob", (q) => { if (o.skirt) q.lathe([[0, o.skirt], [2.2, o.skirt], [3.2, r + 0.4]], 28, 0.4); const n = Math.max(10, Math.round(r * (Fit.fine ? 2 : 1))), line: P2[] = Array.from({ length: n * 4 }, (_, i) => { const a = (i / (n * 4)) * T, k = [0, 0.055, 0.055, 0][i % 4]!; return [Math.cos(a) * r * (1 - k), Math.sin(a) * r * (1 - k)]; }); q.prism(line, 0.5, high - 0.8, 0.5, [], 0.9); q.lathe([[high - 0.8, r * 0.93], [high, r * 0.84], [high + 0.15, 0]], 24, 0.3); if (o.line !== false) q.in_("white", (w) => { w.prism(rect(-0.55, r * 0.22, 0.55, r * 0.80), high + 0.1, high + 0.2, 0); w.with([0, r * 0.955, high * 0.5], [90, 0, 0], (e) => e.prism(rect(-0.5, -high * 0.36, 0.5, high * 0.36), -0.08, 0.05, 0)); }); }));
  }
  /** A key to push, with its word on it. */
  push(x: number, y: number, z: number, w = 12, h = 9, words = "", o: { high?: number; size?: number; made?: Made } = {}): this { const t = o.high ?? 3; return this.at(x, y, (p) => { p.in_("dark", (q) => q.prism(rounded(rect(-w / 2 - 0.7, -h / 2 - 0.7, w / 2 + 0.7, h / 2 + 0.7), 1.8, 2), -0.01, 0.05, 0)); p.in_(o.made ?? "key", (q) => { q.prism(rounded(rect(-w / 2, -h / 2, w / 2, h / 2), 1.4, 3), 0, t, 0.6); if (words) q.text(words, 0, 0, o.size ?? Math.min(3, h * 0.36), "mid", t + 0.2); }); }, 0, z); }
  /** A lamp with a word on it, set in a frame. */
  lamp(x: number, y: number, z: number, w: number, h: number, words: string, made: Made = "smoked", size = 2.4): this { return this.at(x, y, (p) => { p.in_("bezel", (q) => q.prism(rounded(rect(-w / 2 - 1.3, -h / 2 - 1.3, w / 2 + 1.3, h / 2 + 1.3), 1.3, 2), 0, 2.2, 0.4)); p.in_(made, (q) => { q.prism(rounded(rect(-w / 2, -h / 2, w / 2, h / 2), 0.8, 2), 1, 2.9, 0.35); const l = words.split("|"); l.forEach((s, i) => q.text(s, 0, ((l.length - 1) / 2 - i) * size * 1.35, size, "mid", 3.12)); }); }, 0, z); }
  /** A small round lamp that is pushed to try it. */
  bulb(x: number, y: number, z: number, made: Made, r = 3.4): this { return this.at(x, y, (p) => { p.in_("nickel", (q) => q.lathe([[0, r + 1.8], [2.4, r + 1.8], [3, r + 0.8], [3, 0]], 18, 0.3)); p.in_(made, (q) => q.lathe([[2.4, r], [4.2, r * 0.92], [5.4, r * 0.55], [5.8, 0]], 16, 0.2)); }, 0, z); }
  /** A round instrument: a square flange with its corners off, a ring, the face let in, a knob at a corner. */
  dial(x: number, y: number, z: number, r: number, made: Made, knob = true): this {
    return this.at(x, y, (p) => { const f = r + 5, c = f * 0.42; p.in_("bezel", (q) => { q.prism(rounded([[f, c], [c, f], [-c, f], [-f, c], [-f, -c], [-c, -f], [c, -f], [f, -c]] as P2[], 2, 2), 0, 2.4, 0.5, [ring(r + 0.2, 40)]); q.lathe([[2.4, r + 3.4], [4.8, r + 2.6], [5.4, r + 1.2], [4.4, r], [0.3, r - 0.4]], 40, 0.25); });
      p.in_(made, (q) => q.dialface(r, 0.45, 40)); for (const [a, b] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) if (!(knob && a === -1 && b === -1)) p.dzus(a * f * 0.74, b * f * 0.74, 2.4, 2.1); if (knob) p.knob(-f * 0.76, -f * 0.76, 2.4, 4, 8, 20, { line: false }); }, 0, z);
  }
  /** The frame of a screen: raised, its inner edge sloping down to the glass, rows of keys along its sides, a rocker at two corners. */
  bezel(x: number, y: number, z: number, w: number, h: number, o: { rim?: number; high?: number; side?: number; foot?: number; keys?: string[] } = {}): this {
    const b = o.rim ?? 21, H = o.high ?? 9; return this.at(x, y, (p) => { p.in_("bezel", (q) => { const out = rounded(rect(-w - b, -h - b, w + b, h + b), 7, 4), hole = rounded(rect(-w - 3, -h - 3, w + 3, h + 3), 3, 3), in_ = rounded(rect(-w, -h, w, h), 1.5, 3); q.prism(out, 0, H, 1.1, [hole]); q.loft([hole.map(([a, c]): P3 => [a, c, H - 1.0]), in_.map(([a, c]): P3 => [a, c, 1.2])].map((l) => l.slice().reverse()), 0.75, () => 0, false); });
      const n = o.side ?? 5, m = o.foot ?? 5, say = o.keys ?? [], k = (i: number, c: number, span: number): number => ((i + 0.5) / c - 0.5) * span; let at = 0; for (const s of [-1, 1]) for (let i = 0; i < n; i++) p.push(s * (w + b * 0.56), -k(i, n, h * 1.75), H, 10, 9, say[at++] ?? "", { high: 2.6, size: 2.3 }); for (const s of [1, -1]) for (let i = 0; i < m; i++) p.push(k(i, m, w * 1.75), s * (h + b * 0.56), H, 10.5, 8.5, say[at++] ?? "", { high: 2.6, size: 2.3 });
      for (const a of [-1, 1]) for (const c of [-1, 1]) if (a * c < 0) p.dzus(a * (w + b - 5.5), c * (h + b - 5.5), H, 2.4); else p.at(a * (w + b * 0.56), c * (h + b * 0.56), (q) => { q.in_("key", (e) => { e.side(rounded([[0, -6], [2.6, -6], [1.6, 0], [2.6, 6], [0, 6]] as P2[], 0.6, 2).map(([u, v]) => [u, v] as P2), -3.6, 3.6, 0.5); }); q.in_("white", (e) => { e.prism([[-1.1, 2.4], [1.1, 2.4], [0, 4.4]], 2.3, 2.75, 0); e.prism([[-1.1, -2.4], [0, -4.4], [1.1, -2.4]], 2.3, 2.75, 0); }); }, 0, H); }, 0, z);
  }
  /** A circuit breaker: a black button with its rating on a white-ringed collar. */
  breaker(x: number, y: number, z: number, amps: string, out = false): this { return this.at(x, y, (p) => { p.in_("nickel", (q) => q.lathe([[0, 5], [1.4, 5], [2.2, 4], [2.2, 0]], 12, 0)); p.in_("breaker", (q) => { q.lathe([[2, 3.1], [out ? 9 : 5.2, 3.1], [out ? 9.6 : 5.8, 2.5], [out ? 9.7 : 5.9, 0]], 12, 0); q.text(amps, 0, 0, 2.3, "mid", out ? 9.9 : 6.1); }); }, 0, z); }
  /** An air vent: a ball in a ring, with slats across it. */
  vent(x: number, y: number, z: number, r = 17): this { return this.at(x, y, (p) => { p.in_("bezel", (q) => q.lathe([[0, r + 6], [3, r + 5], [5, r + 1.6], [3.4, r]], 30, 0.4)); p.in_("dark", (q) => q.lathe([[0.4, r], [0.5, 0]], 24, 0)); p.with([0, 0, 1], [14, -10, 0], (q) => q.in_("knob", (e) => { for (let i = -2; i <= 2; i++) { const y0 = i * r * 0.34, l = Math.sqrt(Math.max(0, r * r * 0.86 - y0 * y0)); e.with([0, y0, 2.5], [28, 0, 0], (w) => w.box(-l, -0.7, -3.2, l, 0.7, 3.2, 0.3)); } e.box(-1.1, -r * 0.8, 2, 1.1, r * 0.8, 5.4, 0.3); })); }, 0, z); }
  /** A sheet bent through rows of points and as thick as asked, its open side away from `up`. */
  shell(rows: P3[][], thick: P3): this { const back = rows.map((r) => r.map((q): P3 => [q[0] - thick[0], q[1] - thick[1], q[2] - thick[2]])); return this.loft(rows.map((r, i) => [...r, ...back[i]!.slice().reverse()]), 0.72, (_, i) => (i === 0 || i === r_(rows) - 1 ? 0.8 : 0)); }
  /** A hose with rings round it, through a few points. */
  hose(path: P3[], r: number, ribs = true, made: Made = "rubber", n = 10): this { const pts = smooth(path, ribs ? Math.max(8, Math.round(long(path) / (r * 0.62))) : Math.max(8, Math.round(long(path) / 14))), sec = ring(1, n); return this.in_(made, (q) => { const loops: P3[][] = pts.map((c, i) => { const a = pts[Math.max(0, i - 1)]!, b = pts[Math.min(pts.length - 1, i + 1)]!, d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), h: P3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(h, d)), w = cross(d, u), R = r * (ribs && i % 2 ? 0.86 : 1); return sec.map(([x, y]): P3 => [c[0] + (u[0] * x + w[0] * y) * R, c[1] + (u[1] * x + w[1] * y) * R, c[2] + (u[2] * x + w[2] * y) * R]); }); q.loft(loops, ribs ? 0.3 : 0.7); }); }
  /** A strap along a few points, flat across `side`, with a hem at both edges. */
  strap(path: P3[], wide: number, side: P3, thick = 1.6, made: Made = "strap"): this { return this.in_(made, (q) => q.sweep(smooth(path, Math.max(6, Math.round(long(path) / 12))), [[-wide / 2, 0], [-wide / 2, thick], [-wide * 0.42, thick * 1.35], [wide * 0.42, thick * 1.35], [wide / 2, thick], [wide / 2, 0]], side)); }
}
const r_ = (rows: P3[][]): number => rows[0]!.length, unit = (a: P3): P3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = (p: P3[]): number => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1]![0], q[1] - p[i - 1]![1], q[2] - p[i - 1]![2]) : 0), 0);
/** So many points along a curve through a few. */
export function smooth(p: P3[], n: number): P3[] { if (p.length < 3) return Array.from({ length: n + 1 }, (_, i): P3 => [0, 1, 2].map((k) => p[0]![k]! + (p[p.length - 1]![k]! - p[0]![k]!) * (i / n)) as P3); const at = (i: number): P3 => p[Math.max(0, Math.min(p.length - 1, i))]!; return Array.from({ length: n + 1 }, (_, i): P3 => { const u = (i / n) * (p.length - 1), k = Math.min(p.length - 2, Math.floor(u)), t = u - k, [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)]; return [0, 1, 2].map((m) => 0.5 * (2 * b[m]! + (c[m]! - a[m]!) * t + (2 * a[m]! - 5 * b[m]! + 4 * c[m]! - d[m]!) * t * t + (3 * b[m]! - a[m]! - 3 * c[m]! + d[m]!) * t * t * t)) as P3; }); }
