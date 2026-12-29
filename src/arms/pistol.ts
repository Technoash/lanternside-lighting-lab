// The Pell 9: a double-stack service pistol with a steel slide, an alloy frame, ribbed side panels and a hammer to be seen. Millimetres, the
// bore along z, the trigger at nought.
import { Piece, rect, ring, rounded, type P2, type P3 } from "./kit.js";
import type { Model } from "./model.js";
import { cartridge, oval } from "./rifle.js";
export function pistol(): Model {
  const SY = 23.4, LEAN = -14.6, b = new Piece("body", "anod"), slide = new Piece("bolt", "blued");
  // The frame: rails under the slide, a dust cover with a place for a lamp, the guard and the tang.
  b.of("anod", 0.8).side(rounded([[-104, -33], [-99, -36.5], [-34, -36.5], [-24, -40], [44, -40], [52, -30], [80, -30], [86, -24], [92, -17.8], [84, -16.6], [-104, -16.6]], [2, 3, 6, 4, 8, 8, 6, 4, 2.4, 1, 1]), -11.6, 11.6, 1.1);
  b.both((p) => { p.of("anod", 0.7).side(rounded([[-34, -34], [44, -36], [40, -20], [-30, -20]], [4, 6, 3, 3]), 11.4, 12.5, 0.6); for (const z of [-94, -82, -70]) p.of("dark").side(rounded(rect(z - 3.6, -34.6, z + 1.4, -30.6), 0.6), 11, 11.72, 0).of("anod"); p.side(rounded(rect(-100, -29.6, -48, -27), 0.8), 11.4, 12.4, 0.4); });
  b.of("anod", 1).sweep([[0, -37, -31], [0, -46, -33.2], [0, -54, -30.5], [0, -58, -22], [0, -59, -4], [0, -57, 9], [0, -51.5, 20], [0, -44, 27], [0, -38, 32]] as P3[], rounded(rect(-5.4, -1.9, 5.4, 1.9), 1.6, 3)); for (let i = 0; i < 6; i++) b.of("dark").with([0, -53 + i * 2.8, -31.6 - (i > 2 ? 1.4 : 0.2 + i * 0.5)], [0, 0, 0], (p) => p.box(-4, -0.4, -1.2, 4, 0.4, 0.2, 0));
  // The grip: a frame of alloy with panels let into it.
  const N = 22, g: P3[][] = []; for (let i = 0; i <= N; i++) { const t = i / N, y = -22 - t * 100, z = 53 + t * 27.5, d = 21.4 - 1.6 * Math.sin(t * Math.PI) + 1.6 * t, back = 2.6 * Math.exp(-(((t - 0.16) / 0.13) ** 2)) * -1 + 2.2 * Math.exp(-(((t - 0.62) / 0.22) ** 2)), w = 12.0 + 0.7 * Math.sin(t * 2.8), rib = i > 4 && i < N - 1 ? (i % 2 ? -0.35 : 0.15) : 0; g.push(oval(d, -w, w, 0.62, 30).map(([a, c]) => [c, y, z + a + (a > 0 ? back : 0) * Math.abs(a / d) + rib * Math.max(0, -a / d) * 1.4] as P3)); }
  b.of("anod", 0.5).loft(g, 0.7, (j, i) => (j > N - 1 || (j > 2 && (i < 2 || i > 28 || i === 14 || i === 15)) ? 0.5 : 0)); b.loft([g[N]!, g[N]!.map(([x, , z]) => [x * 0.9, -124.2, 80.5 + (z - 80.5) * 0.94] as P3)], 0.4, (j) => (j ? 1 : 0.7)); b.of("dark").with([0, -124.3, 80.5], [LEAN, 0, 0], (p) => p.box(-9.8, -0.1, -15, 9.8, 0.1, 15, 0));
  const line: P2[] = rounded([[46, -42], [65, -40], [71.5, -48], [71, -62], [91, -117], [86, -120], [64, -120], [58, -112], [48, -78], [39.5, -56]], [6, 5, 4, 8, 3, 4, 3, 4, 10, 6], 4);
  b.both((p) => { p.of("polymer", 0.9).side(line, 11, 13.7, 1.4); p.of("polymer", 0.55); for (let i = 0; i < 13; i++) { const y = -52 - i * 4.9, z0 = 46 + (i / 12) * 16.4 + (i < 2 ? 1 : 0), z1 = 67.4 + (i / 12) * 18.6; p.side(rounded([[z0, y], [z1, y + 1.4], [z1 + 0.5, y - 1.1], [z0 + 0.6, y - 2.5]], 0.9, 2), 13.3, 14.25, 0.5); } p.of("raw", 0.4).screw(13.8, -47, 59.5, 3, 1, 0.35, 62).screw(13.8, -115.4, 78, 3, 1, 0.35, -24); });
  b.of("park", 1).both((p) => p.screw(12.5, -27, 14, 2, 0, 0.5).screw(12.5, -31, -14, 1.7, 0, 0.5)); b.of("park").with([-10.4, -52, 38], [0, 0, 0], (p) => p.with([0, 0, 0], [0, 180, 0], (q) => q.screw(0, 0, 0, 4.1, 0, 2, 0))); // The button that lets the magazine go.
  // Slide catch on the left; safety lever at the back, on both sides.
  b.of("park").with([0, 0, 0], [0, 0, 0], (p) => p.side(rounded([[-6, -26], [30, -24], [38, -19], [38, -15.4], [28, -16.6], [-6, -20]], [2, 2, 1, 1, 2, 2]), -14.6, -12.2, 0.5)); for (let i = 0; i < 5; i++) b.box(-15.2, -20.6, 28 + i * 2, -14.2, -16, 28.9 + i * 2, 0.2);
  // The barrel, which stays, and the block over the round.
  b.of("raw", 0.4).pipe(-6, -121.5, 7.5, 4.55, 40, 32); b.of("raw", 0.7).side(rounded([[-48, -11], [2, -11], [2, 12.6], [-48, 12.6]], 1), -9.6, 9.6, 0.8); b.mark("9 X 20", 9.66, 2.2, -10, 3.2, "dark"); b.of("park").lathe([[-20, 0], [-20, 2.5], [-117.4, 2.5], [-117.4, 0]], 14, 0.3, 0, -12.1);
  b.with([0, 0, 0], [0, 180, 0], (p) => p.mark("HALLMARSH", 12.56, -25.4, 28, 2.5)); b.mark("NO 9 1187", 12.56, -31.4, 34, 2.8);
  // The slide: hollow in front for the barrel, open on the right over the round, scored behind.
  const S = (r = 12.9, top = 16.8): P2[] => rounded([[-r, -16.2], [r, -16.2], [r, 5.6], [r - 3.6, top], [-r + 3.6, top], [-r, 5.6]], [0.6, 0.6, 2, 2.4, 2.4, 2], 3), hole = ring(8.0, 30), rod = ring(2.9, 16, 0, -12.1);
  slide.of("blued", 1).prism(S(), -118, -48, 0.9, [hole, rod]); slide.prism(rounded([[-12.9, -16.2], [12.9, -16.2], [12.9, -3], [9.9, -3], [9.9, -11.4], [-9.9, -11.4], [-9.9, 12.9], [-1, 12.9], [-1, 16.8], [-9.3, 16.8], [-12.9, 5.6]], [0.5, 0.5, 0.8, 0.8, 0, 0, 0, 0.6, 0.6, 2.4, 2], 2), -48.2, 2.2, 0.35); slide.prism(S(12.9), 2, 33, 0.7); slide.prism(S(12.1, 16.4), 32.6, 70, 0.2).prism(S(12.9), 69.6, 79.5, 0.9);
  slide.both((p) => { for (let i = 0; i < 9; i++) p.of("blued", 1).side([[34.2 + i * 4, -15.4], [36.3 + i * 4, -15.4], [39.4 + i * 4, 5.4], [37.3 + i * 4, 5.4]], 11.9, 12.95, 0.45); for (let i = 0; i < 5; i++) p.side([[-112 + i * 4, -10], [-110 + i * 4, -10], [-107.6 + i * 4, 5], [-109.6 + i * 4, 5]], 12.7, 13.2, 0.25); p.of("dark").side(rounded(rect(-88, -13.4, -50, -12.8), 0.2), 12.8, 12.94, 0).of("blued"); });
  slide.of("raw", 0.8).side(rounded([[2.6, 3], [26, 4.2], [26, 8], [2.6, 8.6]], 1), 12.0, 13.3, 0.4).of("park"); slide.of("dark").lathe([[79.4, 0], [79.4, 5.2], [79.62, 5.2], [79.62, 0]], 20, 0, 0, 2); slide.of("raw", 0.4).lathe([[79.4, 0], [79.4, 2.3], [80.1, 2.1], [80.1, 0]], 16, 0.2, 0, 2);
  slide.of("blued"); slide.mark("PELL 9", 12.96, -4.6, -56, 5.2); slide.with([0, 0, 0], [0, 180, 0], (p) => p.mark("HALLMARSH WORKS", 12.96, -3.4, 84, 3.4).mark("9X20", 12.96, -11, 36, 3));
  // A flat along the top, scored against glare, and the sights in their dovetails.
  slide.of("dark").box(-3.4, 16.7, -96, 3.4, 16.86, 50, 0).of("blued", 0.8); for (let i = 0; i < 24; i++) if (i < 8 || i > 18) slide.box(-3.3, 16.7, -94 + i * 6, 3.3, 17.02, -90.6 + i * 6, 0.12);
  slide.of("park", 0.7).side([[56, 16.4], [73, 16.4], [72, SY - 0.3], [70.8, SY + 0.0], [66.2, SY + 0.0], [58, 19.6]], -11, -1.75, 0.45).side([[56, 16.4], [73, 16.4], [72, SY - 0.3], [70.8, SY], [66.2, SY], [58, 19.6]], 1.75, 11, 0.45).side([[56, 16.4], [73, 16.4], [72.6, SY - 3.4], [58, 19.0]], -3, 3, 0.2); slide.of("white").both((p) => p.prism(ring(0.95, 16, 5.1, SY - 3), 72.45, 72.62, 0));
  slide.of("park", 0.7).side([[-112, 16.4], [-98.6, 16.4], [-100.6, SY - 0.1], [-101.4, SY], [-103.6, SY], [-110, 18.4]], -1.6, 1.6, 0.35); slide.of("glow").with([0, SY - 3, -100.0], [16, 0, 0], (p) => p.prism(ring(0.98, 16), -0.15, 0.12, 0));
  // Trigger, hammer, magazine.
  const trigger = new Piece("trigger", "park"); trigger.of("park", 0.7).loft(Array.from({ length: 13 }, (_, i) => { const t = i / 12, y = -34 - t * 21, z = 5 + 5 * Math.sin(t * 2.4) - 11 * t * t; return oval(3.2 - t * 0.9, -4.3, 4.3, 0.6, 18).map(([a, c]) => [c, y, z + a] as P3); }), 0.7);
  const hammer = new Piece("hammer", "raw"); hammer.of("blued", 1.4).side(rounded([[70, -20], [79, -21], [83.5, -7], [92, 3.5], [91, 8.4], [86, 9.6], [81.6, 6], [78, -4], [71, -14]], [3, 3, 5, 3, 2, 2, 3, 6, 3]), -3.8, 3.8, 0.7, [ring(2.2, 14, 86.4, 4.4)]); for (let i = 0; i < 4; i++) hammer.with([0, 9.0 - i * 1.6, 87.6 + i * 1.35], [40, 0, 0], (p) => p.box(-3.6, -0.3, -0.6, 3.6, 0.3, 0.6, 0.2));
  const mag = new Piece("mag", "blued"); mag.with([0, -34, 53.4], [LEAN, 0, 0], (p) => {
    const loop = (y: number, w: number, d: number, s = 0.4): P3[] => oval(d, -w, w, s, 26).map(([z, x]) => [x, y, z] as P3); p.of("blued", 1).loft([loop(8, 6.6, 15.4), loop(-4, 10.2, 16.2), loop(-90, 10.2, 16.2)], 0.5, (j) => (j ? 0.1 : 1)); p.of("polymer", 0.8).loft([loop(-89, 12.4, 19.6, 0.5), loop(-90, 13.2, 20.4, 0.5), loop(-97.4, 13.2, 20.4, 0.5), loop(-98.8, 11.8, 19, 0.5)], 0.5, (j) => (j ? 0.8 : 0.3)); p.of("dark").both((q) => { for (let i = 0; i < 6; i++) q.with([10.24, -22 - i * 11, 9], [0, 90, 0], (r) => r.prism(ring(1.6, 12), -0.03, 0.03, 0)); });
    p.with([0.6, 9.6, 12.4], [-LEAN * 0.2, 0, 0], (q) => cartridge(q, 4.95, 4.8, 15, 16, 20, 9.4, "copper")); });
  return {
    name: "Pell 9", parts: [b, slide, trigger, hammer, mag].map((p) => p.build()),
    joints: { bolt: { at: [0, 0, 0], axis: [0, 0, 1], slide: 40 }, trigger: { at: [0, -33, 5], axis: [1, 0, 0], turn: 17 }, hammer: { at: [0, -17, 75], axis: [1, 0, 0], turn: 46 }, mag: { at: [0, -34, 55], axis: [1, 0, 0], turn: 0 } },
    holds: {
      grip: { spread: [0.01, -0.11, -0.1, -0.08, -0.03], most: [0.9, -0.98, 1, 1, 1], at: [7.2, -61.7, 80.6], along: [0.022, 0.111, -0.994], palm: [-0.926, 0.265, -0.267], wrap: [2, 3, 4], tips: { 0: [-17, -36, 46], 1: [-3, -38, -2] }, ready: [17, -14, -22] },
      fore: { spread: [0.23, -0.13, -0.09, 0.19, 0.09], most: [0.79, 1, 1, 1, 1], at: [-38.3, -65.4, 59.8], along: [0.456, 0.136, -0.88], palm: [0.774, 0.426, 0.469], wrap: [1, 2, 3, 4], tips: { 0: [-17, -24, -14] }, over: "grip" },
      mag: { spread: [-0.16, -0.02, 0.08, 0.02, 0.13], most: [0.83, 1, 1, 1, 1], at: [-10.1, -112.8, 81.5], along: [0.201, 0.13, -0.971], palm: [0.95, 0.181, 0.255], on: "mag", wrap: [1, 2, 3, 4], tips: { 0: [-15, -84, 58] } },
      /* Over the top of the slide, held open, to draw it that little further and let it go. */ catch: { at: [0, 26, 96], along: [0.97, -0.12, -0.2], palm: [0.10, -0.99, 0.05], bend: { 0: 0.1, 1: 0.2, 2: 0.2, 3: 0.75, 4: 0.75, 5: 0.35, 6: 0.8, 7: 0.75, 8: 0.35, 9: 0.8, 10: 0.75, 11: 0.35, 12: 0.75, 13: 0.75, 14: 0.35 } },
    },
    sights: { eye: [0, SY + 0.1, 545], rear: [0, SY, 70], front: [0, SY, -102.4], kind: 0 }, muzzle: [0, 0, -121.5], eject: [9, 12, -26], throwTo: [1, 0.85, 0.35], butt: [0, -40, 90], long: 125,
  };
}
