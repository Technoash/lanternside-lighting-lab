// A wood and canvas canoe, 4.7 m: a painted skin over cedar planking and steamed ribs, ash gunwales, caned seats, a
// carved yoke, brass along the stems, and a paddle.
import { booted, Build, C, curve, width, type Curve, type P2, type V } from "./build.js";
import { Hull, rounded } from "./hull.js";
import { coil } from "./launch.js";
import type { Craft } from "./craft.js";
const Z = 2.35, SHEER: Curve = [[-2.35, 0.012], [-2.15, 0.105], [-1.7, 0.245], [-1.0, 0.372], [0, 0.425], [1.0, 0.372], [1.7, 0.245], [2.15, 0.105], [2.35, 0.012]], SHEERY: Curve = [[-2.35, 0.50], [-2.0, 0.385], [-1.3, 0.275], [0, 0.235], [1.3, 0.275], [2.0, 0.385], [2.35, 0.50]], KEEL: Curve = [[-2.35, 0.02], [-2.1, -0.075], [-1.5, -0.112], [0, -0.120], [1.5, -0.112], [2.1, -0.075], [2.35, 0.02]], FULL: Curve = [[-2.35, 1.5], [-1.5, 2.0], [0, 2.75], [1.5, 2.0], [2.35, 1.5]];
/** How long the paddle is, and where its blade begins: from the middle of its top grip down. */ export const PADDLE = { long: 1.46, blade: 0.92 } as const;
/** Half a section moved in by k: the inside of a wall that thick. */
const inside = (row: V[], k: number): V[] => row.map((p, i) => { const a = row[Math.max(0, i - 1)]!, c = row[Math.min(row.length - 1, i + 1)]!, dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1; return i === 0 ? [0, p[1] + k, p[2]] : [Math.max(0, p[0] - (dy / l) * k), p[1] + (dx / l) * k, p[2]]; });
export const paddle = (long: number = PADDLE.long): Build => {
  // Hung from its top grip, blade down; the flat of the blade looks along z.
  const b = new Build(), y0 = -PADDLE.blade, y1 = -long; b.use("varnish", C.ash); b.ball([0, -0.004, 0], [0.047, 0.026, 0.0145], 18, 10, 0.8);
  const n = 44, rows: V[][] = []; for (let i = 0; i <= n; i++) { const u = i / n, y = -0.012 + (y1 + 0.012) * u, d = Math.max(0, (y0 - y) / (y0 - y1)), top = Math.exp(-Math.max(0, -y - 0.012) / 0.022), w = d > 0 ? 0.0145 + 0.066 * Math.sin(Math.min(1, d * 1.5) * Math.PI / 2) * Math.sqrt(Math.max(0, 1 - Math.max(0, (d - 0.55) / 0.45) ** 2.4)) : 0.0145 + 0.022 * top, t = d > 0 ? 0.0145 * (1 - Math.min(1, d * 2.2)) + 0.0050 * Math.min(1, d * 2.2) * Math.sqrt(Math.max(0.05, 1 - d ** 6)) : 0.0145 - 0.002 * top; rows.push(Array.from({ length: 18 }, (_, k): V => { const a = (k / 18) * Math.PI * 2; return [Math.cos(a) * w, y, Math.sin(a) * t]; })); }
  b.skin(rows, { round: true }); b.face(rows[n]!); return b;
};
export function canoe(): Craft {
  const hull = new Hull({ z0: -Z, z1: Z, section: rounded({ keel: KEEL, sheer: SHEER, sheerY: SHEERY, full: FULL, tumble: 0.035 }, 18), sheer: SHEER, sheerY: SHEERY, keel: KEEL, rake: 0.20, from: 1.75, stern: 0.20 }, 60), b = new Build(), R = hull.rows, WALL = 0.011;
  hull.skin(b, () => ["gel", booted(-0.5)]);
  // Planking inside, then the ribs over it, each a flat strip steamed to the shape of the hull.
  const from = hull.zs.findIndex((z) => z > -2.06), to = hull.zs.length - 1 - from, IN = R.slice(from, to + 1).map((r) => inside(r, WALL)); b.use("cedar", C.cedar); b.both(() => b.skin(IN, { flip: true }));
  for (const [r, s] of [[IN[0]!, 1], [IN[IN.length - 1]!, -1]] as const) { const f = [...r, ...[...r].reverse().slice(0, -1).map((p): V => [-p[0], p[1], p[2]])]; b.face(s > 0 ? f : f.reverse()); }
  b.use("cedar", [0.47, 0.265, 0.13]); for (let z = -1.95; z <= 1.951; z += 0.13) { const strip = (dz: number, k: number): V[] => inside(hull.at(z + dz), WALL + k), w = 0.024; b.both(() => b.skin([strip(-w, -0.001), strip(-w, 0.0055), strip(-w + 0.003, 0.0072), strip(w - 0.003, 0.0072), strip(w, 0.0055), strip(w, -0.001)], { flip: true })); }
  // Gunwales inside and out, screwed through at every other rib, and a deck of cherry in each end.
  const rail = (out: number, y: number, end: number): V[] => { const p: V[] = []; for (let i = 0; i <= 64; i++) { const z = -end + (2 * end * i) / 64; p.push([Math.max(0.004, curve(SHEER, z) + out), curve(SHEERY, z) + y, z]); } return p; }; b.use("varnish", C.ash);
  b.both(() => { b.sweep(rail(0.009, 0.001, 2.335), () => [[0.010, -0.014], [0.011, 0.004], [0.006, 0.010], [-0.021, 0.0098], [-0.021, -0.004], [-0.008, -0.014]], { up: [0, 1, 0] }); b.sweep(rail(-0.021, -0.001, 2.12), () => [[0.009, -0.013], [0.009, 0.0105], [-0.006, 0.0105], [-0.009, 0.006], [-0.009, -0.013]], { up: [0, 1, 0] }); b.detail(() => { b.use("brass", C.brass); for (let z = -1.95; z <= 1.96; z += 0.26) b.on([curve(SHEER, z) + 0.0205, curve(SHEERY, z) - 0.004, z], [1, 0, 0], () => b.lathe([[0.004, 0], [0.0035, 0.0012], [0, 0.0012]], 10)); }); b.use("varnish", C.ash); });
  for (const s of [1, -1]) { const N = 14, rows: V[][] = []; for (let i = 0; i <= N; i++) { const z = 1.80 + (0.545 * i) / N, w = Math.max(0.002, curve(SHEER, z) - 0.004); rows.push(Array.from({ length: 9 }, (_, k): V => { const u = 1 - k / 4; return [u * w, curve(SHEERY, z) + 0.008 + 0.012 * (1 - u * u), s * (z + (1 - i / N) ** 2 * 0.10 * (1 - u * u))]; })); } b.use("varnish", [0.27, 0.085, 0.045]); b.skin(rows, { flip: s < 0 }); const under = rows.map((r) => r.map((p): V => [p[0], p[1] - 0.014, p[2]])); b.skin(under, { flip: s > 0 }); b.skin([under[0]!, rows[0]!], { flip: s < 0 }); }
  // Brass along each stem.
  b.use("brass", C.brass); for (const s of [1, -1]) { const p = R[R.length - 1]!.map((q): V => [0, q[1], s * (q[2] + 0.004)]); b.sweep(p, () => [[0.0145, -0.006], [0.0135, 0.001], [0.004, 0.0055], [-0.004, 0.0055], [-0.0135, 0.001], [-0.0145, -0.006]], { up: [0, 0.2, s] }); }
  // Two seats: an ash frame hung on bolts, cane woven across it. Between them a yoke cut to a pair of shoulders, and a thwart.
  const seat = (z: number, deep: number): void => { const w = curve(SHEER, z) - 0.03, y = curve(SHEERY, z) - 0.062, h = 0.0105; b.use("varnish", C.ash); for (const e of [-1, 1]) b.block([0, y, z + e * (deep - 0.018)], [w, h, 0.018], 0.005); const half = Math.min(0.21, w - 0.05); b.both(() => { b.block([half, y - 0.001, z], [0.018, h, deep - 0.030], 0.005); for (const e of [-1, 1]) { b.use("brass", C.brass); b.rod([w - 0.022, y + 0.008, z + e * (deep - 0.018)], [w - 0.022, y + 0.058, z + e * (deep - 0.018)], 0.0045, 8); b.use("varnish", C.ash); } }); b.use("cane", [0.52, 0.39, 0.20]); b.block([0, y + h + 0.0005, z], [half + 0.012, 0.0025, deep - 0.012], 0.002, 1); };
  seat(-0.62, 0.145); seat(1.12, 0.125); b.use("varnish", C.ash); { const w = curve(SHEER, 0.12) - 0.03, y = curve(SHEERY, 0.12) - 0.022, out: P2[] = []; for (const e of [1, -1]) for (let i = 0; i <= 28; i++) { const u = (i / 28) * 2 - 1, x = e * u * w, neck = Math.exp(-((x / 0.085) ** 2)), pad = Math.exp(-(((Math.abs(x) - 0.17) / 0.07) ** 2)); out.push([x, 0.12 + e * (0.024 + 0.020 * pad) + (e < 0 ? 0.034 * neck : 0.010 * neck)]); } b.plate(out, y - 0.010, y + 0.010, 0.005); }
  { const w = curve(SHEER, -1.32) - 0.03, y = curve(SHEERY, -1.32) - 0.022; b.block([0, y, -1.32], [w, 0.0095, 0.021], 0.006); }
  // A painter on the bow deck; a second paddle lying along the ribs.
  b.use("brass", C.brass); b.on([0, curve(SHEERY, 1.93) + 0.020, 1.93], [0, 1, 0], () => b.lathe([[0.012, 0], [0.012, 0.002], [0.006, 0.004], [0, 0.004]], 14)); b.at(0, curve(SHEERY, 1.93) + 0.026, 1.93, () => b.tube(Array.from({ length: 20 }, (_, i): V => { const a = (i / 20) * Math.PI * 2; return [0, 0.013 + Math.sin(a) * 0.013, Math.cos(a) * 0.013]; }), 0.0028, 7, { closed: true })); coil(b, [0.02, hull.low + 0.03, 1.62], 0.075, 5, 0.0045, [[0.06, 0.05, 1.70], [0.05, 0.24, 1.80], [0.03, curve(SHEERY, 1.9) + 0.04, 1.88], [0, curve(SHEERY, 1.93) + 0.035, 1.93]]);
  // Name, in small gold letters by the stern.
  b.use("brass", [0.60, 0.42, 0.14]); for (const s of [1, -1]) { const t = "WILLOW", tall = 0.048, w = width(t, tall); b.write(t, tall, (x, y) => { const z = -1.55 - s * (x - w / 2), q = hull.side(z, curve(SHEERY, z) - 0.085 + y); return { p: [s * q.p[0], q.p[1], q.p[2]], n: [s * q.n[0], q.n[1], q.n[2]] }; }); }
  return {
    kind: "canoe", name: "Canoe", hull, pieces: { hull: { piece: b.done(), at: [0, 0, 0] }, paddle: { piece: paddle().done(), at: [0.12, 0.10, -0.2] } }, panes: [],
    lamps: [], seats: [{ hip: [0, 0.270, -0.60], face: 0, how: "sit", feet: [[0.14, -0.075, 0.03], [-0.14, -0.075, 0.03]], lean: 0.08 }, { hip: [0, 0.300, 1.12], face: 0, how: "sit", feet: [[0.10, -0.07, 1.68], [-0.10, -0.07, 1.68]], lean: 0.08 }], grips: null,
    ride: { mass: 98, centre: [0, 0.10, -0.42], spin: [0.95, 0.98, 0.27], thrust: { at: [0, 0, 0], most: 150, back: 100, top: 3.2, swing: 0, kind: "paddle" }, capsizes: true, wind: { area: 1.0, at: [0, 0.3, 0] }, bank: 0, slip: 0.32, keel: 0.16 },
    cleats: [[0, 0.40, 1.93], [0, 0.40, -1.93]], step: { from: [0.95, 0.25, -0.35], onto: [0.02, -0.08, -0.25] }, boxes: [[[-0.43, -0.12, -2.1], [0.43, 0.25, 2.1]]], paint: [0.018, 0.075, 0.040],
  };
}
