// How each weapon behaves, in numbers of our own: found by feel in the lab, from what such a thing weighs and does, and from no other game.
import type { Round } from "./shot.js";
export type How = "auto" | "semi" | "pump" | "bolt" | "hand" | "melee";
export interface Spec {
  id: string; name: string; how: How; /** Rounds a minute, and in a magazine; what is carried besides. */ rate: number; mag: number; spare: number; round: Round; /** Metres the sights are set to. */ zero: number;
  /** Half angles in milliradians: the weapon's own, from the hip standing, and what is added walking flat out, in the air, and by each shot; how fast that last one goes again, a second. */ own: number; hip: number; move: number; air: number; heat: number; cool: number; most: number;
  /** What each shot does to the view, in milliradians: up, and to the side by a list that is learnt; how much of it stays; how much is chance. */ up: number[]; side: number[]; stays: number; chance: number;
  /** What it does to the weapon in the hands: back in metres a second, up and round in radians a second. */ back: number; flip: number; roll: number;
  /** Kilograms, which set how it swings; seconds to the eye; the lens while there (degrees, 60 without); how it is carried when it is away. */ heavy: number; raise: number; lens: number; away: "back" | "hip" | "none"; /** Seconds: with a round still in it, and from empty. */ reload: [number, number]; one?: boolean;
  /** What a blow is: metres it reaches, half the width it sweeps in radians, what it gives in joules, and how long it stands in what it meets. */ blow?: { reach: number; wide: number; gives: number; stands: number; edge?: boolean };
}
export const SPECS: Record<string, Spec> = {
  rifle: { id: "rifle", name: "Corvane 62", how: "auto", rate: 610, mag: 30, spare: 120, round: { speed: 722, mass: 0.0081, drag: 0.00128, wide: 0.0076, hard: 1.15 }, zero: 100, own: 0.9, hip: 21, move: 17, air: 34, heat: 5.2, cool: 5.5, most: 30,
    up: [9.5, 8.6, 8.8, 8.2, 7.2, 6.2, 5.2, 4.4, 3.8, 3.4], side: [0.6, -0.8, -1.4, 1.2, 2.6, 3.2, 2.8, 1.2, -1.4, -3.2, -3.8, -3.2, -1.6, 1.0, 2.6, 2.4], stays: 0.62, chance: 0.2, back: 1.65, flip: 1.9, roll: 1.5, heavy: 3.9, raise: 0.29, lens: 46, away: "back", reload: [2.45, 3.25] },
  // Flat and quick, and easy to hold: for the length of a street.
  carbine: { id: "carbine", name: "Tessel C4", how: "auto", rate: 780, mag: 30, spare: 150, round: { speed: 885, mass: 0.004, drag: 0.00135, wide: 0.0057, hard: 1.1 }, zero: 100, own: 0.7, hip: 18, move: 15, air: 32, heat: 3.8, cool: 6.5, most: 24,
    up: [6.2, 5.9, 5.8, 5.4, 4.8, 4.2, 3.6, 3.2, 3.0, 2.8], side: [-0.4, 0.6, 1.0, -0.8, -1.8, -2.2, -1.4, 0.4, 2.0, 2.6, 1.8, -0.4, -2.0, -1.6], stays: 0.58, chance: 0.18, back: 1.15, flip: 1.3, roll: 1.1, heavy: 3.1, raise: 0.25, lens: 46, away: "back", reload: [2.1, 2.75] },
  // Small rounds, a great many of them, and little left of them past forty metres.
  smg: { id: "smg", name: "Wicket 9", how: "auto", rate: 940, mag: 32, spare: 160, round: { speed: 395, mass: 0.0075, drag: 0.0052, wide: 0.009, hard: 0.7 }, zero: 50, own: 2.2, hip: 13, move: 9, air: 24, heat: 2.6, cool: 7.5, most: 20,
    up: [4.6, 4.5, 4.4, 4.2, 3.8, 3.2, 2.8, 2.5, 2.3, 2.2], side: [0.8, 1.2, -0.6, -1.8, -1.2, 1.0, 2.2, 1.6, -0.8, -2.2, -1.8, 0.6], stays: 0.52, chance: 0.26, back: 0.85, flip: 1.1, roll: 1.3, heavy: 2.4, raise: 0.21, lens: 50, away: "back", reload: [1.95, 2.5] },
  pistol: { id: "pistol", name: "Pell 9", how: "semi", rate: 420, mag: 16, spare: 64, round: { speed: 365, mass: 0.0075, drag: 0.0054, wide: 0.009, hard: 0.7 }, zero: 25, own: 2.6, hip: 15, move: 9, air: 26, heat: 7, cool: 7, most: 26,
    up: [13, 12.5, 12, 11, 10.5], side: [0.8, -1.0, 1.4, -0.6, -1.6, 1.2, 1.8, -1.4], stays: 0.36, chance: 0.22, back: 0.75, flip: 4.6, roll: 1.2, heavy: 1.1, raise: 0.19, lens: 52, away: "hip", reload: [1.55, 1.95] },
  // Nine lead balls that keep together for the width of a room.
  shotgun: { id: "shotgun", name: "Marl 12", how: "pump", rate: 72, mag: 7, spare: 35, round: { speed: 402, mass: 0.0035, drag: 0.0074, wide: 0.0084, hard: 0.6, pellets: 9, cone: 0.021 }, zero: 25, own: 2, hip: 16, move: 10, air: 24, heat: 6, cool: 5, most: 18,
    up: [38, 38, 38], side: [3, -4, 2, 5, -3, -5, 4], stays: 0.30, chance: 0.15, back: 3.6, flip: 4.2, roll: 2.4, heavy: 3.5, raise: 0.28, lens: 52, away: "back", reload: [0.62, 0.62], one: true },
  // One round at a time, and each of them goes where it was sent.
  sniper: { id: "sniper", name: "Longmere .300", how: "bolt", rate: 46, mag: 5, spare: 25, round: { speed: 868, mass: 0.0123, drag: 0.00068, wide: 0.0078, hard: 1.25 }, zero: 200, own: 0.12, hip: 55, move: 30, air: 60, heat: 12, cool: 4, most: 24,
    up: [30, 30, 30], side: [4, -3, 5, -5, 2, -4], stays: 0.22, chance: 0.12, back: 4.2, flip: 3.4, roll: 2.0, heavy: 6.4, raise: 0.40, lens: 40, away: "back", reload: [2.9, 3.6] },
  marksman: { id: "marksman", name: "Sorrel SM", how: "semi", rate: 330, mag: 20, spare: 80, round: { speed: 806, mass: 0.0095, drag: 0.00092, wide: 0.0078, hard: 1.2 }, zero: 100, own: 0.35, hip: 34, move: 22, air: 44, heat: 9, cool: 5, most: 30,
    up: [17, 16.5, 16, 15.5, 15], side: [1.6, -2.4, 2.8, -1.2, -3.0, 2.2, 3.0, -2.6], stays: 0.42, chance: 0.18, back: 2.4, flip: 2.5, roll: 1.6, heavy: 4.7, raise: 0.33, lens: 42, away: "back", reload: [2.5, 3.2] },
};
/** Things without a trigger: only how they are carried and how heavy they are. */
export const bare = (id: string, name: string, heavy: number): Spec => ({ id, name, how: "hand", rate: 60, mag: 0, spare: 0, round: { speed: 1, mass: 1, drag: 0, wide: 0.01, hard: 1 }, zero: 1, own: 4, hip: 4, move: 0, air: 0, heat: 0, cool: 1, most: 1, up: [0], side: [0, 0, 0, 0, 0], stays: 0, chance: 0, back: 0, flip: 0, roll: 0, heavy, raise: 0.25, lens: 60, away: "none", reload: [0, 0] });
Object.assign(SPECS, { frag: bare("frag", "Frag", 0.4), flash: bare("flash", "Flash", 0.3), smoke: bare("smoke", "Smoke", 0.5) });
export const blows = (id: string, name: string, heavy: number, blow: NonNullable<Spec["blow"]>, away: Spec["away"]): Spec => ({ ...bare(id, name, heavy), how: "melee", blow, away });
Object.assign(SPECS, { knife: blows("knife", "Hallmarsh 7", 0.35, { reach: 1.25, wide: 0.20, gives: 70, stands: 0.05, edge: true }, "hip"), bat: blows("bat", "Bat", 1.6, { reach: 1.65, wide: 0.28, gives: 190, stands: 0.075 }, "back"), fists: blows("fists", "Fists", 0.3, { reach: 1.1, wide: 0.08, gives: 60, stands: 0.05 }, "none") });
/** The view's kick for shot `n` of a burst: up and right, milliradians. The list's end goes round. */
export function kick(s: Spec, n: number, soft: () => number): [number, number] { const u = s.up[Math.min(n, s.up.length - 1)]!, d = s.side[n < s.side.length ? n : 4 + ((n - 4) % (s.side.length - 4))]!; return [u * (1 + soft() * s.chance), d + soft() * s.chance * u * 0.55]; }
/** How far off a round may go, half angle in milliradians, by how it is held: `aim` 0 at the hip to 1 at the eye, `pace` metres a second. */
export function spread(s: Spec, aim: number, pace: number, air: boolean, heat: number, low = 0): number { const e = aim * aim * (3 - 2 * aim), hip = s.hip * (1 - 0.25 * low) + s.move * Math.min(1, pace / 5) + heat; return s.own + hip * (1 - e) + (s.move * 0.09 * Math.min(1, pace / 2.5) + heat * 0.05) * e + (air ? s.air * (1 - 0.5 * e) : 0); }
