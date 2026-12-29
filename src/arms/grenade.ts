// Three things to throw, and how they are thrown: the right hand has it, the left takes the ring out, and the arm goes back with it for as
// long as one waits. Millimetres; the middle of the body at nought, upright, its lever down the right side and its ring on the left.
import type { Carry } from "./handling.js";
import { Piece, ring, rounded, type P2, type P3 } from "./kit.js";
import type { Model } from "./model.js";
import type { Free, Moves } from "./moves.js";
import type { Load } from "./throwing.js";
const TAU = Math.PI * 2;
/** The top they all have: a cap, the striker's box, a lever bent down the side, and a split pin through it with a ring. `y` where it screws in, `r` how far out the lever lies. */
function fuse(b: Piece, spoon: Piece, pin: Piece, y: number, r: number, low: number): void {
  const up = (p: Piece, f: (q: Piece) => void): Piece => p.with([0, y, 0], [-90, 0, 0], f);
  up(b.of("raw", 0.6), (q) => q.lathe([[-2, 0], [-2, 13.5], [3, 13.5], [4, 12], [6, 12], [6, 9.6], [17, 9.6], [18, 8.6], [18, 0]], 30, 0.5)); for (let i = 0; i < 20; i++) b.with([0, y + 0.6, 0], [0, i * 18, 0], (q) => q.box(13.1, -1.8, -0.8, 13.9, 1.8, 0.8, 0.2));
  b.of("park", 0.9).box(-7, y + 14, -7.4, 8, y + 25, 7.4, 1.1).of("raw", 0.5).with([1, y + 20, 7.4], [0, -90, 0], (q) => q.screw(0, 0, 0, 1.8, 0, 0.5));
  const path: P3[] = [[-6, y + 25.6, 0], [4, y + 26.2, 0], [12, y + 25, 0], [r - 6, y + 17, 0], [r + 1.5, y + 4, 0], [r + 2.4, y - 14, 0], [r + 2.6, (y + low) / 2, 0], [r + 2.2, low + 8, 0], [r + 5.5, low, 0]];
  spoon.of("park", 1).sweep(path, rounded([[-6.4, -0.6], [6.4, -0.6], [6.4, 0.6], [4.4, 0.6], [3.8, 1.5], [-3.8, 1.5], [-4.4, 0.6], [-6.4, 0.6]], 0.3, 2), [0, 0, 1]);
  // The pin goes across behind the lever's bend; its ring hangs to the left, where the other hand comes.
  const wire = ring(1.0, 8) as P2[]; pin.of("raw", 0.8).with([0, y + 20.5, 0], [0, 0, 0], (q) => { q.sweep([[-9, 0, 4.2], [0, 0, 4.2], [9.4, 0, 4.2], [12, 1.8, 4.6]], wire, [0, 1, 0]); q.sweep(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU; return [-22 + Math.cos(a) * 13, -3 + Math.sin(a) * 4, 4.2 + Math.sin(a) * 12.4] as P3; }), wire, [0, 1, 0], true); });
}
const HOLDS = (r: number, up: number): Model["holds"] => ({ grip: { at: [r * 0.70, up - 6, r * 0.70], along: [-0.62, 0.10, -0.78], palm: [-0.76, 0.02, -0.65], most: [1, 1, 1, 1, 1], spread: [0.1, 0.02, 0, -0.03, -0.06], bend: { 0: 0.15, 1: 0.35, 2: 0.45, 3: 0.10, 4: 0.52, 5: 0.35, 6: 0.16, 7: 0.50, 8: 0.35, 9: 0.18, 10: 0.52, 11: 0.35, 12: 0.24, 13: 0.55, 14: 0.35 } }, fore: { at: [-150, -120, 60], along: [0.5, 0.35, -0.8], palm: [0.6, -0.1, 0.4], most: [0.1, 0.1, 0.15, 0.2, 0.25] } });
const finish = (name: string, parts: Piece[], r: number, up: number, long: number): Model => ({ name, parts: parts.map((p) => p.build()), joints: { pin: { at: [0, 40, 0], axis: [0, 0, 1], turn: 0 }, spoon: { at: [-6, 60, 0], axis: [0, 0, 1], turn: 34 } }, holds: HOLDS(r, up), sights: { eye: [0, 90, 300], rear: [0, 90, 10], front: [0, 90, -10], kind: 0 }, muzzle: [0, 0, -40], eject: [0, 60, 0], throwTo: [1, 1, 0], butt: [0, -40, 60], long });
export function frag(): Model {
  const b = new Piece("body", "olive"), spoon = new Piece("spoon", "park"), pin = new Piece("pin", "raw"), R = 31.5; b.with([0, -6, 0], [-90, 0, 0], (q) => {
    // Cast in two halves with a seam, and shallow grooves so that a wet hand keeps hold of it.
    const line: P2[] = [[-34, 0], [-34, 10]]; for (let i = 0; i <= 22; i++) { const a = -1.28 + (i / 22) * 2.5, g = i > 3 && i < 20 && i % 4 === 0 ? -1.3 : 0; line.push([Math.sin(a) * 34.5, Math.cos(a) * R + g]); } line.push([34, 11], [40, 11]); q.of("olive", 0.8).lathe(line, 48, 0.2, 0, 0, 0.5); q.of("olive", 1).lathe([[-0.9, R - 1], [-0.7, R + 0.5], [0.7, R + 0.5], [0.9, R - 1]], 48, 0.2); });
  b.of("tan", 0.2).with([0, -6, 0], [-90, 0, 0], (q) => q.lathe([[20.6, 25.3], [20.6, 25.75], [23.6, 23.35], [23.6, 22.9]], 48, 0)); b.with([0, 0, 0], [0, 62, 0], (q) => { q.mark("FRAG", R + 0.1, 0, 12, 5, "tan", 0.14); q.mark("HM 31", R + 0.05, -9, 10, 3.6, "tan", 0.13); }); fuse(b, spoon, pin, 32, 29.5, -24); return finish("Frag", [b, spoon, pin], R, -6, 80);
}
/** A tube: `r` and `h`, ends, holes and a band to know it by. */
function tube(name: string, r: number, h: number, band: "white" | "red", text: string, holes: boolean): Model {
  const b = new Piece("body", "anod"), spoon = new Piece("spoon", "park"), pin = new Piece("pin", "raw"), t = h / 2; b.with([0, 0, 0], [-90, 0, 0], (q) => {
    if (holes) { // Steel round a charge, open where the light gets out.
      q.of("dark", 0).lathe([[-t + 8, 0], [-t + 8, r - 5], [t - 8, r - 5], [t - 8, 0]], 32, 0); q.of("park", 1).prism(rounded(ring(r + 2, 6), 2.2), -t, -t + 13, 1.1).prism(rounded(ring(r + 2, 6), 2.2), t - 13, t, 1.1, []); for (let k = 0; k < 6; k++) q.with([0, 0, 0], [0, 0, k * 60 + 30], (w) => w.of("park", 0.8).box(r - 6, -4.6, -t + 12, r - 1.2, 4.6, t - 12, 0.9, 1.2)); for (const z of [-t + 34, 0, t - 34]) q.lathe([[z - 7, r - 5.4], [z - 7, r - 0.8], [z + 7, r - 0.8], [z + 7, r - 5.4], [z - 7, r - 5.4]], 40, 0.8); q.of(band, 0.3).lathe([[-4, r - 0.9], [-4, r - 0.6], [4, r - 0.6], [4, r - 0.9]], 40, 0); }
    else { q.of("olive", 0.7).lathe([[-t, 0], [-t, r - 3], [-t + 1.5, r - 1], [-t + 3, r + 0.6], [-t + 5, r + 0.6], [-t + 6, r], [t - 6, r], [t - 5, r + 0.6], [t - 3, r + 0.6], [t - 1.5, r - 1], [t, r - 4], [t, 0]], 48, 0.5); q.of(band, 0.3).lathe([[t - 22, r], [t - 22, r + 0.12], [t - 13, r + 0.12], [t - 13, r]], 48, 0); q.of("dark", 0); for (let k = 0; k < 4; k++) q.with([Math.cos(k * 1.571 + 0.78) * r * 0.66, Math.sin(k * 1.571 + 0.78) * r * 0.66, t], [0, 0, 0], (w) => w.prism(ring(3.4, 16), -0.1, 0.06, 0)); }
  });
  if (!holes) b.with([0, 0, 0], [0, 62, 0], (q) => { q.mark(text, r + 0.06, 6, 19, 7, "white", 0.13); q.mark("HM 44", r + 0.06, -6, 11, 4, "white", 0.13); }); fuse(b, spoon, pin, t, r - 1, -t * 0.55); return finish(name, [b, spoon, pin], r + 1, holes ? 0 : -2, h);
}
export const flash = (): Model => tube("Flash", 22.5, 118, "white", "FLASH", true), smoke = (): Model => tube("Smoke", 31, 136, "white", "SMOKE", false);
export const HAND_CARRY: Carry = { hip: [0.115, -0.135, -0.36, 6, 8, -10], run: [0.13, -0.24, -0.28, -10, 20, 4], low: [0.13, -0.30, -0.26, -16, 16, 4], near: [0.10, -0.16, -0.24, 16, 10, -6] };
const away: Free = { at: [-240, -520, -140], along: [0.35, 0.3, -0.88], palm: [0.7, -0.5, 0.3], shut: [0, 0.1, 0.15, 0.2, 0.25], still: true }, out: Free = { at: [-170, -60, -420], along: [0.25, 0.35, -0.9], palm: [0.45, -0.88, -0.2], shut: [-0.2, -0.1, 0, 0.05, 0.1], still: true }, down: Free = { at: [-240, -480, -220], along: [0.3, 0.1, -0.9], palm: [0.75, -0.6, 0.1], shut: [0, 0.15, 0.2, 0.25, 0.3], still: true };
const COCKED = [0.115, 0.175, 0.22] as const, BACK = [46, -22, -26] as const, GONE: [number, number, number, number, number, number, number][] = [[0, -260, -330, 160, 0, 0, 60], [9, -260, -330, 160, 0, 0, 60]];
/** `draw` runs straight on into the pull; `ready` lasts while the key is held; then `throw`, or `toss` for a short one from below. */
const throwOf = (y: number): Moves => { const ringed: Free = { at: [-72, y + 13, 44], along: [0.74, 0.40, -0.54], palm: [0.48, -0.10, 0.86], shut: [0.35, 0.72, 0.85, 0.95, 1], on: "pin" }; return {
  draw: { long: 0.80, hold: 0.80, aims: false, pos: [[0, 0.06, -0.30, 0.08], [0.24, -0.052, 0.040, 0.030], [0.42, -0.050, 0.046, 0.030], [0.50, -0.030, 0.050, 0.026], [0.80, ...COCKED]], rot: [[0, -40, 10, -20], [0.24, 12, -8, 10], [0.42, 14, -10, 12], [0.50, 16, -12, 4], [0.80, ...BACK]], left: [{ t: 0, by: 0, to: away }, { t: 0.30, by: 0.27, to: ringed, out: [-0.02, -0.03, 0.01] }, { t: 0.80, by: 0.28, to: out, out: [-0.05, 0, 0.02] }], loose: { pin: [[0, 0, 0, 0, 0, 0, 0], [0.36, 0, 0, 0, 0, 0, 0], [0.42, -16, 2, 0, 0, 0, 6], [0.52, -120, -40, 20, 0, 0, 30], [0.66, -230, -250, 120, 0, 0, 55], [0.80, -260, -330, 160, 0, 0, 60]] }, events: [[0.02, "cloth"], [0.30, "grab"], [0.385, "pin"], [0.79, "cocked"]] },
  ready: { long: 99, hold: 99, aims: false, pos: [[0, ...COCKED], [0.5, 0.118, 0.182, 0.235], [99, 0.118, 0.182, 0.235]], rot: [[0, ...BACK], [99, ...BACK]], left: [{ t: 0, by: 0, to: out }], loose: { pin: GONE } },
  throw: { long: 0.62, hold: 0.62, aims: false, pos: [[0, ...COCKED], [0.07, 0.042, 0.085, 0.308], [0.17, 0.053, 0.263, -0.142], [0.215, -0.121, 0.13, -0.328], [0.33, -0.086, -0.166, -0.223], [0.45, -0.112, -0.36, -0.017], [0.62, -0.10, -0.42, 0.06]], rot: [[0, ...BACK], [0.07, 22, -28, -25], [0.17, 0, -41, -3], [0.215, -24, 35, -15], [0.33, -32, 5, 35], [0.62, -70, 24, 20]], left: [{ t: 0, by: 0, to: out }, { t: 0.36, by: 0.32, to: down, out: [-0.03, 0, 0.05] }], loose: { pin: GONE }, events: [[0.10, "swing"], [0.205, "throw"], [0.30, "cloth"]] },
  toss: { long: 0.66, hold: 0.66, aims: false, pos: [[0, ...COCKED], [0.16, 0.06, -0.20, 0.10], [0.24, 0.01, -0.12, -0.10], [0.30, -0.03, -0.02, -0.18], [0.46, -0.04, 0.03, -0.16], [0.66, -0.02, -0.34, 0.02]], rot: [[0, ...BACK], [0.16, -38, 0, 0], [0.24, -10, 4, 2], [0.30, 28, 6, 4], [0.46, 40, 8, 6], [0.66, -30, 10, 8]], left: [{ t: 0, by: 0, to: out }, { t: 0.36, by: 0.32, to: down, out: [-0.03, 0, 0.05] }], loose: { pin: GONE }, events: [[0.18, "swing"], [0.29, "throw"], [0.36, "cloth"]] },
}; };
export const THROWS: Record<Load, Moves> = { frag: throwOf(32), flash: throwOf(59), smoke: throwOf(68) };
export const MODELS: Record<Load, () => Model> = { frag, flash, smoke };
