// The Corvane 62: a long-stroke rifle with a pressed-steel receiver, birch furniture and a curved thirty-round magazine.
// The bore is the z axis, the muzzle toward -z, the trigger at nought. All in millimetres.
import { gripOf, guardOf, oval, triggerOf } from "./common.js";
import { Piece, rect, ring, rounded, type P2, type P3 } from "./kit.js";
import type { Model } from "./model.js";
export { oval };
/** Rounds of a cartridge: length of case, its width, the bullet beyond it. Points at -z from the middle of its base. */
export function cartridge(p: Piece, r: number, neck: number, body: number, shoulder: number, long: number, tip: number, bullet: "copper" | "raw" = "copper"): void {
  p.of("brass", 0.3).lathe([[0, 0], [0, r * 0.94], [-1.2, r], [-1.6, r * 0.86], [-2.8, r * 0.86], [-3.4, r * 0.985], [-body, r * 0.93], [-shoulder, neck], [-long, neck], [-long, neck * 0.9]], 16, 0.12);
  p.of(bullet, 0.2).lathe([[-long + 0.5, neck * 0.96], [-long - tip * 0.35, neck * 0.95], [-long - tip * 0.6, neck * 0.80], [-long - tip * 0.82, neck * 0.48], [-long - tip, neck * 0.12], [-long - tip, 0]], 14, 0, 0, 0, 0.6);
}
export function rifle(): Model {
  const SY = 56, body = new Piece("body", "blued"), b = body;
  // The receiver: a pressed box, with a rolled lower edge, a dimple over the magazine and rivets that show.
  b.of("blued").side(rounded([[-204, -33], [78, -33], [78, 5], [66, 8], [-204, 8]], [2, 5, 3, 3, 1]), -16.3, 16.3, 0.9);
  b.side(rounded(rect(-196, -35.2, 72, -31.6), 0.8), -17.1, 17.1, 0.5);
  b.both((p) => {
    p.side(rounded(rect(-132, -23, -74, -5), 8.9, 5), 16, 16.9, 0.7).side(rounded(rect(-198, -27, -148, 3), 3), 16, 17.3, 0.8).side(rounded([[44, -29], [74, -29], [74, 2], [56, 2]], 3), 16, 17.0, 0.6);
    for (const [z, y] of [[-190, -4], [-190, -19], [-158, -19], [-158, -4], [52, -22], [66, -8], [22, -27], [-28, -27]] as const) p.of("blued", 1.2).screw(z < -140 ? 17.2 : z > 44 ? 16.9 : 16.2, y, z, 2.6, 0, 0.9);
    p.of("park").screw(16.2, -13, -2, 2.4, 0, 0.7).screw(16.2, -13, 24, 2.4, 0, 0.7).of("blued");
  });
  b.of("raw", 0.4).screw(16.5, -13, 38, 3.4, 1, 0.4, 70).of("blued");
  b.of("dark").box(-13, -35.5, -140, 13, -35.25, -76, 0).of("blued");
  // The cover over the works, ribbed across; its right side is cut away for the bolt.
  const arch = (h: number, r: number, right = 7): P2[] => { const o: P2[] = [[-r, 7]]; for (let i = 0; i <= 14; i++) { const a = Math.PI - (i / 14) * Math.PI, x = Math.cos(a) * r, y = 12 + Math.sin(a) ** 0.75 * (h - 12); if (x > 0 && y < right) break; o.push([x, y]); } o.push([r, right]); if (right > 7) o.push([r - 1.2, right], [-r + 1.2, right - 3], [-r + 1.2, 7]); return o.reverse(); };
  b.of("blued", 0.9).prism(arch(26.5, 15.6), -46, 74, 0.8, [], 0.7).prism(arch(26.5, 15.6, 19.5), -152, -46, 0.5, [], 0.7).prism(arch(26.5, 15.6), -204, -151, 0.5, [], 0.7);
  for (const z of [-6, 12, 30, 48]) b.prism(arch(27.6, 16.4), z, z + 7, 0.9, [], 0.7); for (const z of [-140, -118, -96, -74]) b.prism(arch(27.6, 16.4, 20.5), z, z + 7, 0.9, [], 0.7);
  b.of("park").lathe([[74, 0], [74, 5.6], [77, 5.6], [78.5, 4.4], [78.5, 0]], 20, 0.4, 0, 17).of("dark").box(-13.8, 7, -151, 4, 17, -47, 0).box(4, 7.8, -204, 14, 9, -47, 0).of("blued");
  // Rear block, its sight drum and the lever that holds the gas tube.
  b.side(rounded([[-240, -33], [-203, -33], [-203, 30], [-210, 40], [-232, 40], [-240, 30]], [1, 1, 3, 3, 3, 3]), -15.2, 15.2, 0.8);
  b.both((p) => p.side(rounded([[-232, 38], [-206, 38], [-208, SY + 3.4], [-214, SY + 5], [-222, SY + 5], [-228, SY]], 2.5), 8.6, 11.4, 0.7)); b.of("park").side(rounded(rect(-226, 38, -210, 47), 2), -8.6, 8.6, 0.6);
  b.with([0, 47, -218], [0, 90, 0], (p) => p.lathe([[-8.4, 0], [-8.4, 5.4], [8.4, 5.4], [8.4, 0]], 24, 0.5)).of("blued", 0.35);
  { // The notch, a round-bottomed U: cut into a plate that leans back a little, so that light does not catch on it.
    const U: P2[] = [[-8.2, 46], [8.2, 46], [8.2, SY - 1.2], [7, SY], [1.55, SY], [1.55, SY - 1.6]]; for (let i = 1; i < 8; i++) { const a = (i / 8) * Math.PI; U.push([Math.cos(a) * 1.55, SY - 1.6 - Math.sin(a) * 1.55]); } U.push([-1.55, SY - 1.6], [-1.55, SY], [-7, SY], [-8.2, SY - 1.2]); b.prism(U, -219, -217, 0.15); b.of("white").both((p) => p.prism(ring(0.75, 14, 3.5, SY - 2.6), -216.98, -216.95, 0)).of("blued"); }
  b.of("park").with([-15.6, 26, -222], [0, 0, 0], (p) => p.side(rounded([[-6, -5], [14, -8], [16, -4], [2, 5], [-6, 5]], 2), -2.4, 0, 0.6)).screw(15.2, 26, -222, 4, 0, 1.4).of("blued");
  // Barrel, gas system and what hangs on them.
  b.lathe([[-238, 0], [-238, 11.5], [-262, 11.5], [-262, 8.6], [-430, 8.2], [-505, 7.6], [-600, 7.3], [-600, 0]], 30, 0.4);
  b.with([0, 27, 0], [0, 0, 0], (p) => p.lathe([[-238, 0], [-238, 9.2], [-262, 9.2], [-262, 8], [-502, 8], [-502, 0]], 24, 0.4)); for (const z of [-462, -474, -486]) b.of("dark").both((p) => p.with([0, 27, z], [0, 90, 22], (q) => q.prism(ring(1.5, 12), 7.6, 8.06, 0))); b.of("blued");
  b.side(rounded([[-534, -11], [-502, -11], [-498, 0], [-498, 37], [-508, 37], [-522, 22], [-534, 12]], [2, 2, 3, 3, 4, 4, 3]), -9.6, 9.6, 1.1).both((p) => p.screw(9.6, -4, -526, 1.8, 0, 0.5));
  b.lathe([[-446, 0], [-446, 2.7], [-588, 2.7], [-592, 3.6], [-600, 3.6], [-602, 2.4], [-602, 0]], 14, 0.4, 0, -15);
  // Front sight: a post between two ears, on a ring round the barrel.
  b.side(rounded([[-590, -21], [-566, -21], [-560, -9], [-560, 9], [-566, 26], [-570, 43], [-586, 43], [-590, 22]], [3, 3, 4, 4, 5, 2, 2, 4]), -8.4, 8.4, 1);
  b.both((p) => p.with([0, 0, 0], [0, 0, 0], (q) => q.prism(rounded([[5.4, 41], [8.6, 41], [10.4, 50], [10, 62], [7.4, 66.5], [6.4, 65.4], [8, 60.5], [8.2, 51]], [0.3, 1, 2, 2, 0.8, 0.8, 2, 2]), -584, -571, 0.5))); b.of("park", 0.2).lathe([[-581.6, 0], [-581.6, 3], [-574.4, 3], [-574.4, 0]].map(([z, r]) => [z!, r!] as P2), 16, 0.3, 0, 0).of("blued", 0.2);
  b.with([0, 0, -578], [-90, 0, 0], (p) => p.lathe([[42, 0], [42, 2.6], [47.5, 2.6], [47.5, 1.05], [SY, 1.0], [SY, 0]], 18, 0.12)).of("blued");
  // Brake: three slots to each side and a lip cut on the slant.
  b.pipe(-598, -648, 10.6, 5.2, 24, 32); b.lathe([[-606, 10.6], [-607, 11.4], [-611, 11.4], [-612, 10.6]], 30, 0.3).of("dark").both((p) => { for (const z of [-619, -628, -637]) p.with([0, 0, z], [0, 90, 24], (q) => q.prism(rounded(rect(-2.1, -5.6, 2.1, 5.6), 2), 7, 10.42, 0)); }).of("blued");
  // Wood: under, with a swell for the palm and two grooves for the fingers; and over the gas tube.
  const low = (z: number, w: number, lo: number, hi = 6): P3[] => oval(w, lo, hi, 0.6).map(([x, y]) => [x, y, z] as P3); b.of("wood", 0.8);
  b.loft([low(-262, 17.5, -29, 5), low(-263.2, 19, -30.5, 6), low(-275, 21, -33), low(-300, 23.4, -36.5), low(-335, 24.2, -38), low(-375, 23.2, -36.5), low(-410, 21, -32.5), low(-429, 19.4, -29), low(-431, 18, -27.6, 5)], 0.6, (j) => (j === 0 || j === 8 ? 0.7 : 0));
  const high = (z: number, w: number, hi: number): P3[] => oval(w, 15, hi, 0.62).map(([x, y]) => [x, y, z] as P3); b.loft([high(-263, 14.6, 41), high(-264.4, 16, 42.4), high(-300, 16.8, 43.6), high(-380, 16.4, 43), high(-429, 14.8, 41), high(-430.6, 13.6, 40)], 0.6, (j) => (j === 0 || j === 5 ? 0.7 : 0));
  b.of("dark").both((p) => { for (const z of [-300, -330, -360, -390]) p.side(rounded(rect(z - 10, 9, z + 10, 13.4), 2), 13, 15.6, 0).side(rounded(rect(z - 9, -3, z + 9, 1.2), 2), 20, z === -390 ? 22.15 : z === -300 ? 23.35 : 23.75, 0); });
  b.of("blued"); for (const [z0, z1] of [[-262.5, -254], [-445, -430.5]] as const) b.prism(rounded([[-18.6, -30], [18.6, -30], [18.6, 6], [15.6, 14], [15, 38], [9, 42.6], [-9, 42.6], [-15, 38], [-15.6, 14], [-18.6, 6]], [9, 9, 3, 3, 5, 4, 4, 5, 3, 3]), z0, z1, 1).box(-19.4, -3, z0 + 2, 19.4, 3, z1 - 2, 0.6);
  b.of("park").with([-20, -8, -438], [0, 90, 0], (p) => p.sweep(Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return [Math.cos(a) * 8, -10 + Math.sin(a) * 9, 0] as P3; }), ring(1.5, 8), [0, 0, 1], true)).of("wood", 0.8);
  // The stock.
  const st = (z: number, w: number, lo: number, hi: number, sq = 0.62): P3[] => oval(w, lo, hi, sq).map(([x, y]) => [x, y, z] as P3);
  b.loft([st(78, 14.5, -31, 4), st(79.5, 15.6, -32, 5), st(96, 15.8, -34, 4), st(118, 15.6, -39, 2), st(150, 16.6, -50, -1), st(195, 18, -68, -5), st(245, 19.4, -90, -9), st(290, 20.4, -112, -13), st(304, 20.4, -118, -14)], 0.6, (j) => (j < 2 ? 0.5 : 0));
  b.of("park", 1).loft([st(304, 20.8, -118.6, -13.4), st(308.6, 20.8, -118.8, -13.2), st(310, 19.4, -117.4, -14.6)], 0.5, (j) => (j > 0 ? 1 : 0)); b.with([0, 0, 0], [0, 0, 0], (p) => { for (const y of [-34, -98]) p.with([0, y, 310], [0, -90, 0], (q) => q.of("raw", 0.4).screw(0, 0, 0, 4, 1, 0.3, 50)); });
  b.of("blued").both((p) => p.side(rounded([[76, -30], [100, -24], [112, -16], [100, -8], [76, 0]], [1, 4, 6, 4, 1]), 14.6, 16.8, 0.6).screw(16.8, -16, 100, 2.8, 1, 0.5, 15)); b.of("park").with([-19, -58, 214], [0, 0, 0], (p) => p.side(rounded(rect(-16, -5, 16, 5), 4.8), -1.4, 0.6, 0.6).of("dark").side(rounded(rect(-11, -2, 11, 2), 1.9), -1.45, -1.4, 0));
  gripOf(b);
  // Guard round the trigger, and the catch behind the magazine.
  guardOf(b.of("blued")).of("park", 1).side(rounded([[-68, -34], [-60, -34], [-58, -52], [-66, -62], [-71, -60], [-66, -48]], 2), -5.5, 5.5, 0.7).of("blued");
  // What is stamped on it: the maker, the pattern, a number, and the selector's three places.
  b.mark("CORVANE 62", 17.32, -8.5, -151.5, 4.4).mark("H.W.  0417", 17.32, -19, -152, 3.2); b.with([0, 0, 0], [0, 180, 0], (p) => p.mark("HALLMARSH WORKS", 16.35, -29.5, -40, 3).mark("7.6X40  NO 20417", 16.35, 0.6, 62, 2.6)); b.mark("S", 16.36, 1.5, 6, 3.4).mark("*", 16.36, -11, -36, 3.4).mark("1", 16.36, -25, -36, 3.4, "red");

  // The bolt and its handle, seen through the slot and worn bright.
  const bolt = new Piece("bolt", "raw"); bolt.of("raw", 0.6).side(rounded([[-158, 8.6], [-48, 8.6], [-48, 18.6], [-150, 18.6], [-158, 15]], 1.4), 4.5, 13.6, 0.7).of("blued", 1.4).side(rounded(rect(-152, 11, -100, 16.4), 2), 13.4, 14.2, 0.4).of("raw", 0.8);
  bolt.side(rounded([[-150, 9.4], [-136, 9.4], [-136, 16.6], [-150, 16.6]], 2), 13, 22, 0.8).with([22, 13, -143], [0, 74, 8], (p) => p.lathe([[-3, 0], [-3, 4.4], [9, 3.7], [14, 4.9], [20, 5.1], [23, 3.6], [23, 0]], 18, 0.6));
  const trigger = triggerOf();
  const lever = new Piece("lever", "blued"); lever.of("blued", 1.3).side(rounded([[20, -18], [30, -18], [30, -7], [4, -4], [-52, 3], [-56, 8], [-60, 8], [-60, 2], [-50, -3], [2, -11]], [4, 4, 4, 3, 2, 1, 1, 2, 2, 3]), 17.4, 19, 0.5).side(rounded(rect(-60, 1, -53, 8), 1.5), 18.6, 24, 0.7).with([0, -13, 24], [0, 0, 0], (p) => p.screw(18.8, 0, 0, 5.4, 0, 1));

  // The magazine: pressed steel on a curve, ribbed along it, three of its thirty to be seen at the lips.
  const mag = new Piece("mag", "park"), R = 262, cz = -110 - R, arc = (a: number, out: number, y0 = -16): P3 => [0, y0 - Math.sin(a) * (R + out), cz + Math.cos(a) * (R + out)], loop = (a: number, w: number, d0: number, d1: number): P3[] => oval(w, d0, d1, 0.36, 28).map(([x, d]) => { const q = arc(a, d); return [x, q[1], q[2]] as P3; }), L = 0.80, N = 26;
  mag.of("park", 0.9).loft([...Array.from({ length: N + 1 }, (_, i) => loop((i / N) * L, 12.4, -28, 29))], 0.5, () => 0); mag.loft([loop(L, 13.4, -29.4, 30.4), loop(L + 0.022, 13.4, -29.4, 30.4), loop(L + 0.026, 12.2, -28, 29)], 0.5, (j) => (j > 0 ? 1 : 0.4));
  mag.both((p) => { for (const d of [-17, -4, 9]) p.loft(Array.from({ length: 21 }, (_, i) => { const a = 0.13 + (i / 20) * (L - 0.2), e = Math.min(1, i / 1.5, (20 - i) / 1.5), q = arc(a, d), r = arc(a, d + 7); return [[11.6, q[1], q[2]], [12.3 + 1.2 * e, q[1] + (r[1] - q[1]) * 0.25, q[2] + (r[2] - q[2]) * 0.25], [12.3 + 1.2 * e, q[1] + (r[1] - q[1]) * 0.75, q[2] + (r[2] - q[2]) * 0.75], [11.6, r[1], r[2]]] as P3[]; }), 0.35, (_, i) => (i === 1 || i === 2 ? 0.35 : 0), false); });
  { const back = Array.from({ length: 22 }, (_, i) => arc(0.1 + (i / 21) * (L - 0.12), 29.6)); mag.sweep(back, rounded(rect(-5, -1.4, 5, 1.4), 1), [1, 0, 0]); } mag.of("dark").box(-10, -15.9, -138, 10, -15.6, -82, 0); mag.of("park", 1).box(-13, -26, -80, 13, -19, -76, 0.6);
  mag.with([1.5, -11.5, -84], [-4, 0, 0], (p) => cartridge(p, 5.6, 4.2, 30, 34, 39, 16)); mag.with([-5.6, -17, -84], [-4, 0, 0], (p) => cartridge(p, 5.6, 4.2, 30, 34, 39, 16));
  return {
    name: "Corvane 62", parts: [body, bolt, trigger, lever, mag].map((p) => p.build()),
    joints: { bolt: { at: [0, 0, 0], axis: [0, 0, 1], slide: 96 }, trigger: { at: [0, -28, 4], axis: [1, 0, 0], turn: 16 }, lever: { at: [0, -13, 24], axis: [1, 0, 0], turn: -26 }, mag: { at: [0, -20, -140], axis: [1, 0, 0], turn: 30 } },
    holds: {
      grip: { spread: [0.16, 0.04, -0.04, 0.01, 0.03], most: [0.97, -0.84, 1, 1, 1], at: [16.2, -65.4, 84.6], along: [-0.315, 0.206, -0.926], palm: [-0.919, 0.313, -0.237], wrap: [2, 3, 4], tips: { 0: [-17, -36, 46], 1: [-3, -38, -2] }, ready: [17, -14, -22] }, fore: { spread: [0.18, -0.2, -0.02, 0.02, 0.08], most: [0.07, 1, 1, 1, 1], at: [7.7, -37.6, -325.2], along: [0.421, 0.028, -0.907], palm: [0.271, 0.962, 0.017], wrap: [1, 2, 3, 4], tips: { 0: [-35, -16, -374.3] } }, mag: { at: [-10.5, -112.3, -122.6], along: [-0.099, 0.256, -0.962], palm: [0.888, -0.282, 0.363], on: "mag", spread: [-0.16, 0.08, 0.19, -0.15, -0.11], most: [1, 1, 1, 1, 1] }, let: { at: [80.6, 10.2, -79.7], along: [-0.961, 0.2, -0.191], palm: [-0.214, 0.296, 0.931], most: [0.3, 0.3, 0.3, 0.3, 0.3] }, handle: { at: [76.6, 10.2, -175.7], along: [-0.961, 0.2, -0.191], palm: [-0.214, 0.296, 0.931], on: "bolt", most: [0.53, 0.68, 0.62, 0.33, 0.39], spread: [-0.08, -0.19, -0.18, 0.15, -0.08] },
    },
    sights: { eye: [0, SY + 0.25, 148], rear: [0, SY, -218], front: [0, SY, -578], kind: 0 }, muzzle: [0, 0, -648], eject: [15, 14, -100], throwTo: [1, 0.55, -0.15], butt: [0, -64, 310], long: 650,
  };
}
