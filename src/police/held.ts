// What the police carry on their belts, as it is in the hand: a baton that slides out to its full length, a torch, a stun gun. Built and
// held as the weapons are (arms/kit.ts, arms/blows.ts): millimetres, the fist round nought, and looks only: what a blow or a jolt does to anybody is
// not settled here. The same things shut in their pouches are in gear.ts.
import type { Person } from "../town/person.js";
import { oval } from "../arms/common.js";
import { type Carry, HAND_GUN } from "../arms/handling.js";
import { Piece, rect, ring, rounded, type P2, type P3 } from "../arms/kit.js";
import { GEAR } from "./gear.wgsl.js";
import type { Hold, Model } from "../arms/model.js";
import { type Free, type Moves, PISTOL } from "../arms/moves.js";
import type { Kit } from "../arms/rig.js";
import { bare, blows } from "../arms/spec.js";
/** Fingers shut round a tube 25 mm thick. */ const ROUND = { 3: 0.42, 4: 0.96, 5: 0.60, 6: 0.45, 7: 1.05, 8: 0.66, 9: 0.47, 10: 1.07, 11: 0.67, 12: 0.53, 13: 1.05, 14: 0.64 };
/** The left hand while the right one is busy: open, held off in front. */ const OFF: Free = { at: [-150, -190, -300], along: [0.40, 0.60, -0.69], palm: [0.80, -0.35, 0.25], shut: [0.2, 0.35, 0.42, 0.48, 0.52], still: true };
const FORE: Hold = { at: [-150, -120, 60], along: [0.5, 0.35, -0.8], palm: [0.6, -0.1, 0.4], most: [0.2, 0.3, 0.35, 0.4, 0.45] };
const model = (name: string, parts: Piece[], joints: Model["joints"], grip: Hold, more: Partial<Model> = {}): Model => ({ name, parts: parts.map((p) => p.build()), joints, holds: { grip, fore: FORE }, sights: { eye: [0, 60, 300], rear: [0, 60, 10], front: [0, 60, -10], kind: 0 }, muzzle: [0, 0, -40], eject: [0, 0, 0], throwTo: [1, 0, 0], butt: [0, -40, 60], long: 160, skin: GEAR, ...more });
const up = (p: Piece, f: (q: Piece) => void): void => { p.with([0, 0, 0], [-90, 0, 0], f); };

/** Three steel tubes, each inside the one before; `mid` and `tip` slide out one after the other when it is flicked. Nought is the middle of the grip. */
export const REACH = { mid: 168, tip: 164 };
export function batonOut(): Model {
  const b = new Piece("body", "rubber"), mid = new Piece("mid", "blued"), tip = new Piece("tip", "blued"), n = 40;
  up(b, (q) => {
    q.of("rubber", 0.35).lathe([[-86, 0], [-86, 9], [-84, 12], [-80, 13], [-74, 13], [-70, 12.2], [74, 12.0], [78, 12.8], [84, 13.2], [90, 13.0], [93, 11.6], [94, 9.4]], n, 0.7);
    // Foam, cut in rings where the fingers lie.
    for (let i = 0; i < 17; i++) q.of("rubber", 0.6).lathe([[-60 + i * 7.6, 12.1], [-59 + i * 7.6, 13.0], [-55.6 + i * 7.6, 13.0], [-54.6 + i * 7.6, 12.1]], n, 0.35);
    q.of("blued", 1).lathe([[-93, 0], [-93, 7], [-91.6, 8.6], [-86, 8.6]], n, 0.6).lathe([[93, 0], [93, 10.3], [97, 10.5], [104, 10.5], [106, 9.9], [106.4, 9.2]], n, 0.6); q.of("raw", 0.6).lathe([[-94.4, 0], [-94.4, 3], [-93, 3.4]], 20, 0.3);
  }); b.of("dark", 0); for (let i = 0; i < 24; i++) b.with([0, 0, 0], [0, i * 15, 0], (q) => q.box(-0.35, 98, 10.35, 0.35, 103, 10.62, 0)); b.mark("STEADFAST 21", 12.06, 80, 14, 2.4, "enamel", 0.12);
  up(mid, (q) => { q.of("blued", 0.8).lathe([[-66, 8.0], [-60, 8.9], [98, 8.4], [101, 8.8], [106, 8.8], [107.6, 8.0], [108, 7.0]], n, 0.5); });
  up(tip, (q) => { q.of("blued", 0.8).lathe([[-60, 5.6], [-56, 6.7], [96, 6.0], [98, 6.3], [99, 8.2], [102, 9.6], [108, 10.2], [113, 9.6], [116.4, 7.0], [117.6, 3.4], [117.8, 0]], n, 0.6); });
  return model("Baton", [b, mid, tip], { mid: { at: [0, 0, 0], axis: [0, 1, 0], slide: REACH.mid }, tip: { at: [0, 0, 0], axis: [0, 1, 0], slide: REACH.mid + REACH.tip } }, { at: [12.6, -6, 9], along: [-0.40, 0.14, -0.905], palm: [-0.905, 0, -0.42], spread: [-0.30, 0, 0, 0, 0], bend: { ...ROUND, 0: -0.25, 1: 0.70, 2: 0.80 } }, { long: 380 });
}

/** A torch as long as a forearm is wide: it lies along nought to nought, its light toward -z, the thumb on the switch behind the head. */
export const LENS: P3 = [0, 0, -108];
export function torchOut(): Model {
  const b = new Piece("body", "anod"), n = 48; b.with([0, 0, 0], [0, 180, 0], (q) => {
    q.of("anod", 1).lathe([[-74, 0], [-74, 8.6], [-72, 11.4], [-68, 12.5], [-58, 12.5], [-56, 11.6], [-53, 11.6], [-51, 12.5], [46, 12.5], [49, 11.7], [52, 11.7], [55, 13.2], [62, 13.6], [70, 17.4], [76, 18.8], [102, 18.8], [104, 19.4], [108.6, 19.4], [109.6, 18.6], [109.8, 16.8], [107.4, 16.2]], n, 0.7); q.of("rubber", 0.4).lathe([[-77.4, 0], [-77.2, 5.4], [-74, 7]], 28, 0.4);
    // The glass, the bowl behind it that throws the light forward, and the small bright thing at its bottom.
    q.of("nickel", 0).lathe([[107.0, 16.3], [100, 14.4], [92, 10.6], [87, 6.2], [86, 2.6]].map(([z, r]) => [z, r] as P2), n, 0); });
  // Knurled where it is held: small diamonds, cut both ways.
  b.of("anod", 1); for (let i = 0; i < 36; i++) for (const [z0, z1] of [[-42, -8], [2, 40]] as const) for (const s of [-1, 1]) b.sweep(Array.from({ length: 5 }, (_, k) => { const a = (i / 36 + (s * k) / 60) * Math.PI * 2; return [Math.cos(a) * 12.55, Math.sin(a) * 12.55, z0 + ((z1 - z0) * k) / 4] as P3; }), [[-0.55, 0], [0, 0.5], [0.55, 0]], [Math.cos((i / 36) * 6.2832), Math.sin((i / 36) * 6.2832), 0]);
  for (let i = 0; i < 12; i++) b.with([0, 0, 0], [0, 0, i * 30], (q) => q.of("anod", 1).box(-2.0, 18.4, -98, 2.0, 19.8, -80, 0.6, 0)); b.of("polymer", 1).with([0, 12.2, -44], [-90, 0, 0], (q) => q.lathe([[-1, 7.6], [1.6, 7.4], [2.4, 6.6], [2.4, 5.4]], 28, 0.4)); b.of("rubber", 0.3).with([0, 12.2, -44], [-90, 0, 0], (q) => q.lathe([[1.4, 5.6], [2.6, 5.0], [3.4, 3.2], [3.6, 0]], 28, 0.3));
  const glass = new Piece("lens", "glass"); glass.with([0, 0, 0], [0, 180, 0], (q) => q.lathe([[107.2, 16.2], [108.0, 9], [108.3, 0]], n, 0));
  /* Shown in place of the glass while it is on. */ const shine = new Piece("shine", "beam"); shine.with([0, 0, 0], [0, 180, 0], (q) => q.lathe([[107.3, 15.6], [108.1, 9], [108.4, 0]], n, 0));
  return model("Torch", [b, glass, shine], {}, { at: [11, 6.5, 6], along: [-0.42, -0.90, -0.12], palm: [-0.90, 0.42, 0.02], bend: ROUND }, { muzzle: LENS, long: 200 });
}

/** One hand round the grip, and the other over it, as on the pistol. */ const STUN: Record<string, Hold> = { grip: { at: [4, -50, 69], along: [0.60, -0.10, -0.79], palm: [-0.79, -0.2, -0.58], bend: { 0: 0, 1: 0.2, 2: 0.2, 3: -0.12, 4: 0.12, 5: 0.1, 6: 0.36, 7: 0.78, 8: 0.42, 9: 0.42, 10: 0.88, 11: 0.5, 12: 0.45, 13: 0.9, 14: 0.5 } },
  fore: { at: [-25, -67, 34], along: [0.25, -0.20, -0.94], palm: [0.94, 0, 0.25], spread: [-0.72, 0, 0, 0, 0], bend: { 0: 0, 1: 0, 2: -0.1, 3: 0.5, 4: 0.75, 5: 0.35, 6: 0.55, 7: 0.8, 8: 0.35, 9: 0.55, 10: 0.8, 11: 0.35, 12: 0.55, 13: 0.8, 14: 0.35 } } };
/** The stun gun: a bright body so that nobody takes it for the other thing, a square nose with two doors, a grip for the whole hand. */
export function stunOut(): Model {
  const b = new Piece("body", "yellow"), t = new Piece("trigger", "polymer"), nose = new Piece("nose", "polymer"), g: P3[][] = [];
  const side = (l: P2[], w: number, r: number | number[], edge: number): void => { b.side(rounded(l, r, 5), -w, w, edge); };
  b.of("yellow", 0.6); side([[-64, -26], [-64, 26], [-52, 31], [26, 31], [52, 20], [58, 4], [50, -10], [22, -26]], 15.5, [4, 4, 8, 10, 8, 8, 8, 6], 3.4);
  // The grip: polymer over a yellow frame, drawn in behind the trigger.
  for (let i = 0; i <= 26; i++) { const k = i / 26, y = -20 - k * 94, z = 34 + k * 26, r = 1 + 0.06 * Math.sin(k * 9.4); g.push(oval(19.5 * r, -11.8 * r, 11.8 * r, 0.62, 30).map(([a, c]) => [c, y - a * 0.10, z + a * (1 - 0.14 * Math.sin(k * 3.1))] as P3)); } b.of("polymer", 0.4).loft(g, 0.72, (j) => (j > 24 ? 0.7 : 0));
  b.both((p) => { p.of("rubber", 0.2); for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) p.with([11.6, -42 - i * 6.6, 30 + i * 1.85 + j * 6.0], [0, 0, 0], (q) => q.box(-0.6, -2.2, -2.2, 0.85, 2.2, 2.2, 0.4, 0.6)); });
  b.of("polymer", 1).sweep([[0, -26, -20], [0, -46, -19], [0, -56, -10], [0, -58, 4], [0, -52, 18], [0, -44, 26]], rounded(rect(-5.5, -2, 5.5, 2), 1.4, 2), [1, 0, 0]);
  // Shoulders, joins, screws; the window in its back with what is left, a safety each side, a row of ribs on top.
  b.both((p) => { p.of("dark", 0).side(rounded([[-60, 6], [-60, 8], [22, 8], [22, 6]], 0.6), 15.4, 15.62, 0); p.of("polymer", 1).side(rounded([[-40, -18], [-40, 0], [8, 0], [14, -18]], 4), 15.3, 16.8, 0.7); p.of("raw", 0.5); for (const [z, y] of [[-34, -13], [6, -6], [40, 16], [-54, 20]] as const) p.screw(15.6, y, z, 2.2, 6, 0.7); p.of("polymer", 1).with([15.6, 15, 26], [0, 90, 0], (q) => q.prism(rounded(rect(-9, -3.6, 5, 3.6), 3), 0, 2.6, 0.6)); p.of("ready", 0).with([15.7, 15, 14], [0, 90, 0], (q) => q.lathe([[0, 1.6], [0.7, 1.4], [0.9, 0]], 16, 0.1)); });
  b.of("polymer", 1); for (let i = 0; i < 12; i++) b.box(-7, 30.4, -44 + i * 5.4, 7, 32.4, -41.2 + i * 5.4, 0.5); b.with([0, 14, 55.4], [16, 0, 0], (q) => { q.of("polymer", 1).box(-11, -10, -2, 11, 10, 2, 1, 3); q.of("screen", 0).box(-8.6, -7, 1.9, 8.6, 7, 2.3, 0.1, 1.6); q.of("enamel", 0).with([0, 0, 2.4], [0, -90, 0], (r) => r.mark("98", 0, -4, 5.4, 8.4, "enamel", 0.13)); });
  b.of("polymer", 1).box(-3, 32, -56, 3, 37, -50, 0.8, 1); b.both((p) => p.of("polymer", 1).box(2.6, 31, 20, 6, 37, 27, 0.8, 1)); b.mark("WARDEN X4", 15.7, 19.5, 6, 5, "night", 0.15); b.with([0, 0, 0], [0, 180, 0], (q) => q.mark("WARDEN X4", 15.7, 19.5, 52, 5, "night", 0.15));
  // The nose comes off: two doors one above the other, the lamp and the small red light between them and the frame.
  nose.of("polymer", 1).with([0, 0, 0], [0, 0, 0], (q) => { q.prism(rounded(rect(-14, -22, 14, 24), 3.4, 4), -84, -63, 1.4); q.of("anod", 0.4); for (const y of [-10.6, 11.6]) { q.prism(rounded(rect(-11.4, y - 9, 11.4, y + 9), 1.8, 3), -86, -84.2, 0.6); q.of("raw", 0.6); for (const x of [-7, 7]) q.lathe([[-84, 1.5], [-88, 1.4], [-88.6, 0]], 14, 0.2, x, y); q.of("anod", 0.4); } q.of("coral", 0.2).both((r) => r.side(rounded(rect(-80, -16, -70, 18), 2), 13.9, 14.6, 0.3)); });
  nose.of("glass", 0).lathe([[-64, 4.6], [-66.4, 4.4], [-67, 0]], 24, 0.2, 0, -30); nose.of("polymer", 1).prism(ring(6.2, 26, 0, -30), -66, -40, 0.6);
  t.of("polymer", 0.6).loft(Array.from({ length: 9 }, (_, i) => { const k = i / 8, y = -26 - k * 22, z = -2 + 6 * Math.sin(k * 2.8); return rounded(rect(-4.4, z - 2.6, 4.4, z + 2.6), 1.6, 3).map(([x, q]) => [x, y, q] as P3); }), 0.7);
  return model("Stun gun", [b, nose, t], { trigger: { at: [0, -26, 0], axis: [1, 0, 0], turn: 14 } }, STUN.grip!, { holds: STUN, muzzle: [0, 0, -88], sights: { eye: [0, 37, 430], rear: [0, 37, 24], front: [0, 37, -53], kind: 0 }, butt: [0, -40, 80], long: 150 });
}

export const BATON_CARRY: Carry = { hip: [0.130, -0.190, -0.35, 26, 10, -16], run: [0.16, -0.25, -0.27, 34, 14, -26], low: [0.19, -0.37, -0.20, -64, 8, -8], near: [0.11, -0.20, -0.22, 40, 12, -16], left: OFF };
export const TORCH_CARRY: Carry = { hip: [0.170, -0.215, -0.34, -4, 5, 0], run: [0.18, -0.27, -0.26, -16, 14, 0], low: [0.19, -0.34, -0.24, -20, 4, 0], near: [0.13, -0.22, -0.24, 12, 6, 0], left: { ...OFF, at: [-175, -330, -190], along: [0.25, 0.10, -0.96] } };
const CLOTH: Moves["draw"]["events"] = [[0.02, "cloth"]];
/** Out of its pouch shut, and flicked down and out: the weight of the tip pulls the rest after it. Put away it is knocked shut first. */
export const BATON: Moves = {
  draw: { long: 0.78, hold: 0.60, pos: [[0, 0.07, -0.34, 0.12], [0.24, 0.02, 0.05, 0.02], [0.36, 0.05, 0.02, -0.06], [0.46, 0.03, -0.06, -0.04], [0.78, 0, 0, 0]], rot: [[0, -60, 0, -20], [0.24, 24, -4, -4], [0.36, -44, -10, -28], [0.46, -58, -12, -34], [0.78, 0, 0, 0]], joints: { mid: [[0, 0], [0.33, 0], [0.385, 1], [9, 1]], tip: [[0, 0], [0.33, 0], [0.42, 1], [9, 1]] }, events: [...CLOTH!, [0.30, "swing"], [0.39, "home"]] },
  away: { long: 0.52, hold: 0.52, pos: [[0, 0, 0, 0], [0.14, -0.05, 0.03, 0.04], [0.24, -0.05, -0.03, 0.04], [0.52, 0.07, -0.36, 0.12]], rot: [[0, 0, 0, 0], [0.14, -96, 0, 0], [0.24, -100, 0, 0], [0.52, -50, 0, -20]], joints: { mid: [[0, 1], [0.19, 1], [0.27, 0], [9, 0]], tip: [[0, 1], [0.19, 1], [0.25, 0], [9, 0]] }, events: [[0.02, "cloth"], [0.20, "back"]] },
  one: { long: 0.78, hold: 0.44, aims: false, pos: [[0, 0, 0, 0], [0.16, 0.07, 0.10, 0.07], [0.27, -0.02, 0.03, -0.16], [0.34, -0.15, -0.02, -0.10], [0.46, -0.16, -0.03, -0.02], [0.78, 0, 0, 0]], rot: [[0, 0, 0, 0], [0.16, 34, -30, -30], [0.27, -62, 4, 10], [0.34, -78, 58, 22], [0.46, -60, 76, 18], [0.78, 0, 0, 0]], events: [[0.17, "swing"], [0.29, "hit"]] },
  two: { long: 0.80, hold: 0.46, aims: false, pos: [[0, -0.10, 0, 0], [0.14, -0.17, 0.06, 0.02], [0.25, -0.02, 0.04, -0.16], [0.33, 0.10, 0, -0.08], [0.45, 0.11, 0, 0], [0.80, 0, 0, 0]], rot: [[0, -30, 60, 10], [0.14, -30, 92, 34], [0.25, -70, 6, 20], [0.33, -74, -50, 12], [0.45, -46, -58, 0], [0.80, 0, 0, 0]], events: [[0.15, "swing"], [0.275, "hit"]] },
  hard: { long: 0.94, hold: 0.60, aims: false, pos: [[0, 0, 0, 0], [0.24, 0.04, 0.17, 0.09], [0.35, -0.02, 0.02, -0.17], [0.42, -0.03, -0.10, -0.15], [0.56, -0.03, -0.11, -0.10], [0.94, 0, 0, 0]], rot: [[0, 0, 0, 0], [0.24, 58, -8, -16], [0.35, -66, 0, 4], [0.42, -98, 0, 6], [0.56, -94, 0, 4], [0.94, 0, 0, 0]], events: [[0.25, "swing"], [0.375, "hit"]] },
};
/** The thumb presses its switch as it comes up; `one` turns it off and on. */
export const TORCH: Moves = { draw: { long: 0.44, hold: 0.24, pos: [[0, 0.06, -0.32, 0.10], [0.28, 0, 0.012, 0], [0.44, 0, 0, 0]], rot: [[0, -54, 0, 0], [0.28, 4, 0, 0], [0.44, 0, 0, 0]], events: [...CLOTH!, [0.30, "lever"]] }, away: { long: 0.28, hold: 0.28, pos: [[0, 0, 0, 0], [0.28, 0.06, -0.34, 0.10]], rot: [[0, 0, 0, 0], [0.28, -54, 0, 0]], events: CLOTH! }, one: { long: 0.22, hold: 0.16, pos: [[0, 0, 0, 0], [0.08, 0, -0.004, 0.004], [0.22, 0, 0, 0]], rot: [[0, 0, 0, 0], [0.08, 1.6, 0, 0], [0.22, 0, 0, 0]], events: [[0.07, "lever"]] } };
/** For the lab's list of what can be taken up. */
export const HELD: Record<string, () => Kit> = {
  baton: () => ({ spec: blows("baton", "Baton", 0.6, { reach: 1.45, wide: 0.24, gives: 90, stands: 0.05 }, "none"), model: batonOut(), moves: BATON, carry: BATON_CARRY }),
  stun: () => ({ spec: { ...bare("stun", "Stun gun", 0.9), how: "semi", mag: 2, hip: 9, own: 3, move: 6, air: 20, lens: 54, raise: 0.2 }, model: stunOut(), moves: { draw: PISTOL.draw!, away: PISTOL.away!, strike: PISTOL.strike!, inspect: PISTOL.inspect! }, carry: HAND_GUN }),
  torch: () => ({ spec: blows("torch", "Torch", 0.45, { reach: 0, wide: 0, gives: 0, stands: 0 }, "none"), model: torchOut(), moves: TORCH, carry: TORCH_CARRY }),
};
/** What hangs on a belt is not there while it is in the hand. Its name on the belt (gear.ts), by its name in the hand. */
const WORN: Record<string, string> = { torch: "torch", stun: "taser", baton: "baton", pistol: "pistol" };
export function stowed(people: readonly Person[], who: Person | undefined, id: string | null, /** Whose handcuffs are out of their case. */ cuffs: Person | null = null): void { for (const p of people) for (const m of p.root.children) { const [, thing] = ((m.userData.group as string | undefined) ?? "").split(":"); if (thing) m.visible = !((p === who && WORN[id ?? ""] === thing) || (thing === "cuffs" && p === cuffs)); } }
