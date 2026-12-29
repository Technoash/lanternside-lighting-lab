// The shape of a hull, said once: the skin that is drawn, how it floats, and where the sea must not be drawn all come from it.
import { curve, type Build, type Curve, type Made, type P2, type V } from "./build.js";
/** Squares of the table of half-widths: along, and up. */ export const ALONG = 24, UP = 8;
export interface Lines {
  /** Stern and stem. */ z0: number; z1: number; /** Half a cross-section at z, from the keel up to the sheer, the same number of points everywhere. */ section: (z: number) => P2[]; sheer: Curve; sheerY: Curve; keel: Curve;
  /** How far the foot of the stem lies behind its head, and from where on the bow begins to lean. */ rake: number; from: number; /** The same at the stern, for a craft that is sharp at both ends. */ stern?: number;
}
const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export class Hull {
  /** Every point of the skin on the port side: by station, then from the keel up. */ readonly rows: V[][]; readonly zs: number[]; readonly low: number; readonly high: number; private readonly table: Float32Array; private readonly nz = 72; private readonly ny = 32;
  constructor(readonly lines: Lines, stations = 56) {
    const l = lines, L = l.z1 - l.z0; this.zs = Array.from({ length: stations + 1 }, (_, i) => { const t = i / stations; return l.z0 + L * (l.stern ? t - 0.10 * Math.sin(t * Math.PI * 2) / Math.PI : 1 - (1 - t) ** 1.25); });
    this.rows = this.zs.map((z) => this.at(z)); let lo = 9, hi = -9; for (const r of this.rows) for (const p of r) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } this.low = lo; this.high = hi;
    // Half-widths on an even grid of places along and heights, for whoever asks where the skin is.
    this.table = new Float32Array((this.nz + 1) * (this.ny + 1)); for (let j = 0; j <= this.ny; j++) { const y = lo + ((hi - lo) * j) / this.ny, line: P2[] = this.rows.map((r) => { let x = 0, z = r[0]![2]; if (y >= r[0]![1]) { const n = r.length - 1; x = r[n]![0]; z = r[n]![2]; for (let k = 0; k < n; k++) if (y <= r[k + 1]![1]) { const a = r[k]!, b = r[k + 1]!, t = (y - a[1]) / Math.max(1e-6, b[1] - a[1]); x = a[0] + (b[0] - a[0]) * t; z = a[2] + (b[2] - a[2]) * t; break; } } return [z, x]; });
      for (let i = 0; i <= this.nz; i++) { const z = l.z0 + (L * i) / this.nz; let k = 0; while (k < line.length - 2 && z > line[k + 1]![0]) k++; const a = line[k]!, b = line[k + 1]!, t = (z - a[0]) / Math.max(1e-6, b[0] - a[0]); this.table[j * (this.nz + 1) + i] = t < -0.02 || t > 1.02 ? 0 : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, t)); } }
  }
  /** Half a section, leaning as the stem does. */
  at(z: number): V[] { const l = this.lines, s = l.section(z), y0 = s[0]![1], y1 = s[s.length - 1]![1], bow = l.rake * step(l.from, l.z1, z), aft = l.stern ? l.stern * step(-l.from, l.z0, z) : 0; return s.map(([x, y]) => { const h = Math.max(0, 1 - (y - y0) / Math.max(1e-6, y1 - y0)); return [x, y, z - bow * h ** 1.5 + aft * h ** 1.5]; }); }
  /** Half as wide as the hull is at a place and a height, outside. */
  half(z: number, y: number): number { const l = this.lines, u = ((z - l.z0) / (l.z1 - l.z0)) * this.nz, v = ((y - this.low) / (this.high - this.low)) * this.ny; if (u < 0 || u > this.nz || v < 0) return 0; const i = Math.min(this.nz - 1, Math.floor(u)), j = Math.min(this.ny - 1, Math.floor(Math.min(v, this.ny))), f = u - i, g = Math.min(1, v - j), w = this.nz + 1, t = this.table; return (t[j * w + i]! * (1 - f) + t[j * w + i + 1]! * f) * (1 - g) + (t[(j + 1) * w + i]! * (1 - f) + t[(j + 1) * w + i + 1]! * f) * g; }
  sheer(z: number): number { return curve(this.lines.sheer, z); } sheerY(z: number): number { return curve(this.lines.sheerY, z); }
  /** A place on the topside: how far along and how high, and which way the skin faces there (port side). */
  side(z: number, y: number): { p: V; n: V } { const e = 0.03, x = this.half(z, y), dz = (this.half(z + e, y) - this.half(z - e, y)) / (2 * e), dy = (this.half(z, y + e) - this.half(z, y - e)) / (2 * e), l = Math.hypot(1, dy, dz); return { p: [x, y, z], n: [1 / l, -dy / l, -dz / l] }; }
  /** The outer skin, both sides. */
  skin(b: Build, made: (j: number, z: number, y: number) => [Made, V]): void { const n = this.rows[0]!.length; b.both(() => b.skin(this.rows, { made: (i, j) => made(j, this.zs[i]!, (this.rows[i]![j]![1] + this.rows[i]![Math.min(n - 1, j + 1)]![1]) / 2) })); }
  /** A table small enough for the card: half-widths at ALONG places by UP heights, closer together towards the keel where a flat floor widens at once, then the box it covers and the height of the sheer. */
  get outline(): Float32Array { const l = this.lines, o = new Float32Array(ALONG * UP); for (let j = 0; j < UP; j++) { const up = (this.high - this.low) * (j / (UP - 1)) ** 2, y = this.low + up + 0.06 * Math.max(0, 1 - up / 0.10); /* generous at the bottom, where the hull hides it: a thin film over a flat floor is seen at once */ for (let i = 0; i < ALONG; i++) o[j * ALONG + i] = this.half(l.z0 + ((l.z1 - l.z0) * i) / (ALONG - 1), y); } return o; }
}
/** A hard-chined section: a V with spray rails, a flat along the chine, and topsides that curve out to the sheer. */
export const chined = (o: { keel: Curve; chine: Curve; chineY: Curve; sheer: Curve; sheerY: Curve; /** How far the topsides belly out; less than nothing, a hollow flare. */ belly: Curve; rails: number[]; flat: number; /** Where the bottom paint stops. */ boot?: number }) => (z: number): P2[] => {
  const k = curve(o.keel, z), cx = curve(o.chine, z), cy = curve(o.chineY, z), sx = curve(o.sheer, z), sy = curve(o.sheerY, z), m = curve(o.belly, z), out: P2[] = [], on = Math.min(1, cx / 0.3), at = (t: number): P2 => [0.012 + (cx - 0.012) * t, k + (cy - k) * (t + 0.10 * Math.sin(t * Math.PI))]; out.push([0, k], at(0.03));
  let was = 0.03; for (const r of o.rails) { out.push(at((was + r) / 2), at(r - 0.02)); const a = at(r), w = 0.026 * on, h = 0.012 * on; out.push([a[0], a[1] - 0.001], [a[0] + w, a[1] - h * 0.2], [a[0] + w * 1.12, a[1] + h * 1.5]); was = r + 0.07; } out.push(at((was + 0.96) / 2), at(0.97)); const f = o.flat * on; out.push([cx, cy], [cx + f, cy - f * 0.12], [cx + f * 1.05, cy + f * 0.35]);
  const x0 = cx + f * 1.05, y0 = cy + f * 0.35, N = 9; for (let i = 1; i <= N; i++) { const t = i / N; out.push([x0 + (sx - x0) * t + m * Math.sin(t * Math.PI), y0 + (sy - y0) * t]); } return out.map(([x, y]): P2 => [Math.max(0, x), y]);
};
/** A round-bilged section: `full` is 2 for an ellipse, more for a flatter floor and straighter sides. */
export const rounded = (o: { keel: Curve; sheer: Curve; sheerY: Curve; full: Curve; /** How far the sides come in again above the widest part. */ tumble?: number }, n = 18) => (z: number): P2[] => { const k = curve(o.keel, z), sx = curve(o.sheer, z), sy = curve(o.sheerY, z), p = curve(o.full, z); return Array.from({ length: n + 1 }, (_, i): P2 => { const a = (i / n) * Math.PI / 2, x = Math.sin(a) ** (2 / p), h = 1 - Math.cos(a) ** (2 / p); return [sx * x * (1 + (o.tumble ?? 0) * Math.sin(Math.min(1, h * 1.3) * Math.PI) * step(0.05, 0.3, sx)), k + (sy - k) * h]; }); };
