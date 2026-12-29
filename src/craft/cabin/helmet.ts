// A pilot's helmet: the shell, its visor down, the lid the visor slides under, what covers the ears, and the mask with its hose.
// In millimetres from between the eyes, the face toward -z.
import { Fit, type P2, type P3, rect, rounded } from "./kit.js";
const D = Math.PI / 180;
/** A place on the shell: how high, how far round from dead ahead (degrees), and how far off it. */
function on(y: number, a: number, off = 0): P3 { const up = (y - 30) / 133, k = up > 0 ? Math.sqrt(Math.max(0, 1 - up * up)) : 1 - 0.20 * up * up, r = 1 + off / 130, s = Math.sin(a * D), c = Math.cos(a * D); return [s * 122 * k * r, y + (up > 0 ? up * off : 0), 85 - c * 142 * k * r]; }
/** How far round the shell stands open at a height: shut over the brow, open for the face. */ const open = (y: number): number => { const t = Math.min(1, Math.max(0, (66 - y) / 26)); return 64 * Math.sqrt(t * (2 - t)); };
export function helmet(eyes: P3, /** With those already there. */ p = new Fit("helmet")): Fit {
  p.with(eyes, [0, 0, 0], (h) => {
    const Y = [161.5, 158, 151, 141, 128, 112, 96, 82, 72, 66, 65, 63, 59, 54, 48, 40, 28, 10, -10, -30, -50, -68], n = 44, arc = (y: number, off: number): P3[] => /* Only what is near the opening moves with it, or the shell would be creased all round where it opens. */ Array.from({ length: n + 1 }, (_, i) => { const a = open(y) + 0.4, k = Math.min(i, n - i), at = k < 8 ? a + ((72 - a) * k) / 8 : 72 + (216 * (k - 8)) / (n - 16); return on(y, i <= n / 2 ? at : 360 - at, off); });
    h.as("grey").loft(Y.map((y) => [...arc(y, 0), ...arc(y, -9).reverse()]).reverse(), 0.6);
    // Rubber along every edge of it.
    const side = [-66, -48, -28, -8, 12, 30, 44, 54, 60, 64]; h.hose([...side.map((y) => on(y, open(y), -3)), on(66, 0, -3), ...side.slice().reverse().map((y) => on(y, -open(y), -3))], 4.2, false, "rubber", 8); h.hose(Array.from({ length: 25 }, (_, i) => on(-68, 64 + (232 * i) / 24, -4)), 5, false, "rubber", 8);
    // The visor, cut away over the nose; and the lid it goes up under, with a knob to work it.
    const sheet = (rows: [number, number][], span: number, m: number, thick: number): P3[][] => Array.from({ length: m + 1 }, (_, i) => { const u = (i / m) * 2 - 1, at = (o: number): P3[] => rows.map(([y, off], j) => on(y + (j === 0 && rows[0]![0] < 0 ? 26 * Math.exp(-((u * 4.2) ** 2)) : 0), u * span, off + o)); return [...at(0), ...at(-thick).reverse()]; });
    h.in_("glass", (q) => q.loft(sheet([[-24, 5], [0, 7], [24, 8], [48, 8], [74, 7]], 74, 40, 2.4), 0.6)); h.in_("bezel", (q) => q.loft(sheet([[-25.5, 5.6], [-22, 5.8]], 74, 40, 3.6), 0.6));
    h.as("grey").loft(sheet([[58, 10], [60, 14], [78, 16], [100, 15], [120, 11], [128, 4]], 78, 40, 8), 0.6); for (const s of [-1, 1]) for (const y of [70, 108]) { const c = on(y, s * 66, y > 90 ? 13.4 : 15.6); h.with(c, [0, 180 - s * 62, 0], (q) => q.dzus(0, 0, 0, 3)); } h.with(on(92, 0, 15.6), [-26, 180, 0], (q) => { q.in_("rubber", (w) => w.prism(rounded(rect(-5, -22, 5, 22), 4), -4, 1.4, 0.5)); q.knob(0, -10, 1, 6.5, 9, 0, { line: false }); });
    for (const s of [-1, 1]) {
      // Over the ears; the visor turns about the button in front of them.
      h.with([s * 112, -14, 92], [0, s * 90, 0], (q) => { q.in_("grey", (w) => w.lathe([[-14, 47], [6, 46], [13, 40], [16, 30], [16.6, 0]], 32, 1.2)); q.in_("rubber", (w) => w.lathe([[-4, 48.6], [0, 48.6], [2, 46]], 32, 0.4)); q.in_("bezel", (w) => w.prism(rounded(rect(-15, -20, 15, 20), 6, 4), 15, 18.6, 1)); for (const y of [-14, 14]) q.dzus(0, y, 18.6, 2.6); });
      { const c = on(42, s * 76, 6); h.with([c[0], c[1], c[2]], [0, s * 100, 0], (q) => { q.in_("bezel", (w) => w.lathe([[-8, 15], [3, 15], [5, 12], [5.6, 0]], 24, 0.6)); q.dzus(0, 0, 5.4, 4); }); }
      // The straps that hold the mask, each to a clip on the shell.
      h.strap([[s * 33, -58, -46], [s * 66, -54, -22], [s * 96, -46, 14], [s * 113, -40, 46]], 15, [0, 1, 0.1], 1.8); h.with([s * 114, -40, 47], [0, s * 78, 0], (q) => { q.in_("nickel", (w) => w.prism(rounded(rect(-13, -11, 13, 11), 3), 2, 6, 0.9)); q.dzus(-5, 0, 6, 2.6); });
    }
    // The mask: soft against the face, a hard shell on it, a valve in front and the hose from under it.
    const ringed = (z: number, w: number, up: number, down: number, y: number): P3[] => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nose = s > 0 ? 1 - 0.42 * s * s : 1; return [w * Math.sign(c) * Math.abs(c) ** 0.85 * nose, y + (s > 0 ? up : down) * s, z + (s > 0 ? -7 * s : 5 * -s)]; });
    h.in_("rubber", (q) => q.loft([ringed(8, 47, 48, 44, -58), ringed(-14, 46, 47, 43, -58), ringed(-30, 41, 40, 39, -58)], 0.6)); h.in_("bezel", (q) => { q.loft([ringed(-22, 43.5, 41, 41, -59), ringed(-36, 41, 36, 38, -60), ringed(-52, 32, 25, 31, -62), ringed(-60, 22, 15, 22, -63), ringed(-62, 4, 3, 4, -63)], 0.6); });
    h.with([0, -63, -61], [0, 180, 0], (q) => { q.in_("rubber", (w) => w.lathe([[-2, 16], [5, 15.4], [6.6, 13], [5, 11.6]], 26, 0.4)); q.in_("dark", (w) => w.lathe([[4.6, 12], [4.7, 0]], 20, 0)); q.in_("bezel", (w) => { for (let i = -1; i <= 1; i++) w.box(-11, i * 6 - 1, 4, 11, i * 6 + 1, 6.2, 0.4); }); });
    h.with([0, -92, -42], [70, 0, 0], (q) => q.in_("nickel", (w) => w.lathe([[-8, 15], [10, 15], [12, 14]], 24, 0.5))); h.hose([[0, -98, -44], [14, -150, -78], [58, -250, -122], [116, -360, -134], [154, -443, -100]], 13, true, "rubber", 14);
    const stem: P2[] = [[-34, -96], [-22, -88]]; h.hose([[stem[0]![0], stem[0]![1] + 14, -34], [stem[1]![0] - 10, -140, -66], [30, -250, -108], [100, -365, -118], [150, -443, -90]], 2.6, false, "black", 8);
  }); return p;
}
