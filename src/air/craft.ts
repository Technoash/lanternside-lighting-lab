// The six aircraft, in figures. None of them is a real type: each is the middle of its class, from what makers publish for
// several like it (weights, spans, areas, engine power) and from textbook physics for the rest. Where a figure comes from
// is said beside it. `right` is what scripts/flight.mjs holds each to.
import { DEG, type V } from "./body.js";
import type { Engine } from "./power.js";
import type { Corner, Leg } from "./wheels.js";
import { fin, type Piece, wings } from "./wing.js";
import { airUnitSpec } from "../police/flight.js";
export type CraftKind = "light" | "heli" | "drone" | "jet" | "airliner" | "freighter" | "police";
/** How the help flies it: degrees, degrees a second, g, metres a second. */
export interface Manners { roll: number; bank: number; pitch: number; up: number; down: number; /** Never steeper to the air than this; and what it keeps to when nobody pulls. */ most: number; easy: number; /** Never faster, through the air as the wing feels it; and against sound. */ fast: number; mach: number; /** Leaves the ground at, and comes in at. */ rotate: number; approach: number; /** How steeply the nose may rise on the wheels before the tail strikes. */ tail: number; /** Seconds for a control to go from middle to full. */ slew: number; /** The most g it is built to be pulled at, and pushed. Published: 14 CFR 23.337 for a utility light plane (4.4, and 0.4 of it the other way), 25.337 for transports (2.5 and -1), and the usual 9 and -3 of its class of fighter. */ loads: [number, number]; /** How much harder than most the wires hold it to what is asked. */ grip?: number; /** Where it starts to catch itself above the ground on the way in. */ flare: number }
export interface Figure { low: number; high: number }
interface Common { name: string; mass: number; inertia: V; /** The skin's drag, face on, from above and from the side: square metres of plate. */ skin: V; /** Where that pushes. */ centre: V; corners: Corner[]; legs: Leg[]; /** Harder than this, straight in, and the flight is over. */ hurt: number; /** Where its pilot's eyes are. */ eyes: V; /** Metres: how far back a camera stands. */ size: number; floats: number }
export interface Plane extends Common { type: "plane"; pieces: Piece[]; engines: Engine[]; /** The main wing. */ wing: { area: number; span: number; y: number }; /** Air a solid of its size would swing with it, cubic metres: what makes a body alone want to fly sideways. */ bulk: number; /** Where drag climbs, and how much of it there is at the speed of sound, on the wing's area. */ wall: [number, number]; /** Drag of the wheels, and of the brakes in the air, square metres. */ legsDrag: number; brakeDrag: number; retracts: boolean; /** Seconds for the wheels, and for the flaps, all the way. */ gearTime: number; flapTime: number; stages: number[]; reverse: boolean; burner: boolean; manners: Manners }
export interface Rotor { at: V; radius: number; blades: number; chord: number; /** Turns, radians a second. */ omega: number; twist: number; slope: number; rub: number; inertia: number; /** The hub's own stiffness, newton metres for each radian the disc tilts. */ hub: number; /** Seconds the disc takes to follow. */ lag: number; /** The most the stick leans the disc, fore and aft, and sideways. */ tilt: number; across: number; low: number; high: number }
export interface Heli extends Common { type: "heli"; pieces: Piece[]; rotor: Rotor; tail: { at: V; radius: number; most: number }; watts: number }
export interface Quad extends Common { type: "quad"; /** The four rotors, and which way each turns. */ arms: [number, number, 1 | -1][]; rotor: number; /** Newtons each at full, and how it twists for its push. */ most: number; twist: number; lag: number; lean: number; fast: number; climb: number; sink: number }
export type Spec = Plane | Heli | Quad;
const gy = (m: number, x: number, y: number, z: number): V => [m * x * x, m * y * y, m * z * z];

/** Four seats, a high wing, one engine of 180 horsepower. Class: 1,000 to 1,200 kg, 16 m2, 11 m. Turning weights: radii of gyration from Roskam's class averages (0.25 span, 0.38 length, 0.39 of both). */
const light = (): Plane => ({
  type: "plane", name: "Light plane", mass: 1080, inertia: gy(1080, 1.32, 1.58, 1.10), skin: [0.36, 6.5, 5.2], centre: [0, 0.05, 0.55], bulk: 6.5, wall: [0.7, 0.05], legsDrag: 0, brakeDrag: 0, retracts: false, gearTime: 1, flapTime: 6, stages: [0, 0.33, 0.67, 1], reverse: false, burner: false,
  wing: { area: 16.2, span: 11, y: 0.95 }, size: 8.2, eyes: [-0.27, 0.62, -0.28], hurt: 5, floats: 0.9,
  pieces: [...wings("wing", { y: 0.95, z: -0.10, area: 16.2, span: 11, taper: 0.72, sweep: 0, dihedral: 1.7, set: 1.6, twist: -2.6, body: 0.55 }, { main: true, zero: -2.6 * DEG, stall: 17.2 * DEG, rub: 0.0085, even: 0.78, flap: 1.25, sharp: 42 }, { moves: { ail: 0.27 }, works: 0.42, stall: 18.6 * DEG }),
    ...wings("tail", { y: 0.12, z: 4.45, area: 3.3, span: 3.4, taper: 0.7, sweep: 4, dihedral: 0, set: 0.5, twist: 0, body: 0.12 }, { moves: { elev: -0.42 }, works: 0.62, washed: 1, blown: 0.45, side: 2, rub: 0.009, stall: 17 * DEG, under: -17 * DEG }).map((p) => ({ ...p, side: 2 as const })), fin("fin", [0, 0.85, 4.5], 1.65, 1.55, 30, { moves: { rud: -0.36 }, works: 0.62, blown: 0.6 })],
  // 134 kW at 2,700 turns a minute; push and drag of the blades as a fixed-pitch climbing propeller's, from the usual charts for a pitch of three quarters of its width.
  engines: [{ kind: "propeller", at: [0, 0.1, -2.35], watts: 134000, turns: 45, across: 1.93, inertia: 1.9, ct: 0.104, cp: 0.058, j0: 0.95, jp: 1.06 }],
  legs: [{ name: "nose", at: [0, -1.22, -1.45], give: 0.2, rest: 0.09, share: 0.2, steer: 0.42, radius: 0.19 }, { name: "left", at: [-1.28, -1.24, 0.42], give: 0.2, rest: 0.08, share: 0.4, brake: 1, radius: 0.22 }, { name: "right", at: [1.28, -1.24, 0.42], give: 0.2, rest: 0.08, share: 0.4, brake: 1, radius: 0.22 }],
  corners: [{ name: "nose", at: [0, -0.55, -2.35] }, { name: "propeller", at: [0, -0.84, -2.35] }, { name: "belly", at: [0, -0.62, 0.6] }, { name: "left wing", at: [-5.5, 1.05, 0.1] }, { name: "right wing", at: [5.5, 1.05, 0.1] }, { name: "tail", at: [0, -0.32, 5.1] }, { name: "fin", at: [0, 1.75, 5.2] }],
  manners: { roll: 45, bank: 50, pitch: 16, up: 1.5, down: 1.1, most: 14.4, easy: 10.5, fast: 80, mach: 0.6, rotate: 28, approach: 34, tail: 11, slew: 0.22, loads: [4.4, -1.76], flare: 9 },
});
/** One seat, one big engine with a burner, a cropped swept wing with sharp roots. Class: 11 to 14 tonnes half fuelled, 28 to 38 m2, 76 to 79 kN dry and 125 to 130 lit.
 *  Light, on half its fuel and with nothing hung under it, such a one pushes 1.1 to 1.2 of what it weighs: 11.5 t here is 1.13.
 *  Its drag is the clean class's, 0.0167 to 0.019 of the wing with no lift and 0.117 of the lift squared on top; how its push
 *  goes with speed and height was checked against the burner table of NASA TP-1538. Both together climb 250 m/s near the sea. */
const jet = (): Plane => ({
  type: "plane", name: "Military jet", mass: 11500, inertia: gy(11500, 2.55, 2.72, 0.98), skin: [0.25, 26, 21], centre: [0, 0.1, 0.4], bulk: 20, wall: [0.90, 0.030], legsDrag: 0.62, brakeDrag: 1.5, retracts: true, gearTime: 4, flapTime: 4, stages: [0, 0.5, 1], reverse: false, burner: true,
  wing: { area: 30, span: 9.8, y: 0.1 }, size: 15, eyes: [0, 1.13, -4.05], hurt: 7, floats: 1.2,
  pieces: [...wings("wing", { y: 0.10, z: -0.55, area: 30, span: 9.8, taper: 0.24, sweep: 32, dihedral: 0, set: 0, twist: -2, body: 0.9 }, { main: true, zero: -1 * DEG, stall: 25 * DEG, under: -18 * DEG, sharp: 14, rub: 0.0058, even: 0.86, flap: 0.8, slat: 0.6, curl: 1.1 }, { moves: { ail: 0.37 }, works: 0.42 }),
    { ...fin("rootL", [-0.85, 0.15, -2.5], 1.6, 0.8, 65, { stall: 38 * DEG, under: -38 * DEG, sharp: 10, curl: 2.6, side: 0, even: 0.6 }), up: [0, 1, 0], aspect: 1.4 }, { ...fin("rootR", [0.85, 0.15, -2.5], 1.6, 0.8, 65, { stall: 38 * DEG, under: -38 * DEG, sharp: 10, curl: 2.6, side: 0, even: 0.6 }), up: [0, 1, 0], aspect: 1.4 },
    ...wings("tail", { y: 0, z: 4.9, area: 8.6, span: 5.6, taper: 0.35, sweep: 34, dihedral: -4, set: 0, twist: 0, body: 0.8 }, { moves: { elev: -0.42, ail: 0.10 }, works: 1, washed: 0.75, rub: 0.0065, stall: 24 * DEG, under: -24 * DEG, sharp: 14 }).map((p) => ({ ...p, side: 2 as const })), fin("fin", [0, 1.95, 4.5], 6.2, 2.9, 42, { moves: { rud: -0.45 }, works: 0.5, stall: 24 * DEG, under: -24 * DEG, rub: 0.0065 }), fin("keelL", [-0.75, -0.7, 4.4], 0.75, 0.6, 40, {}, 15), fin("keelR", [0.75, -0.7, 4.4], 0.75, 0.6, 40, {}, -15)],
  engines: [{ kind: "jet", at: [0, 0, 5.6], dry: 78000, wet: 128000, bypass: 0.6, slow: 2.2, reverse: false }],
  legs: [{ name: "nose", at: [0, -1.86, -3.3], give: 0.28, rest: 0.11, share: 0.16, steer: 0.55, radius: 0.23 }, { name: "left", at: [-1.2, -1.88, 0.75], give: 0.32, rest: 0.12, share: 0.42, brake: 1, radius: 0.33 }, { name: "right", at: [1.2, -1.88, 0.75], give: 0.32, rest: 0.12, share: 0.42, brake: 1, radius: 0.33 }],
  corners: [{ name: "nose", at: [0, 0, -8.6] }, { name: "intake", at: [0, -1.05, -2.4] }, { name: "belly", at: [0, -0.95, 2.5] }, { name: "left wing", at: [-4.9, 0.1, 2.2] }, { name: "right wing", at: [4.9, 0.1, 2.2] }, { name: "nozzle", at: [0, -0.62, 6.2] }, { name: "fin", at: [0, 3.6, 6.2] }],
  manners: { roll: 240, bank: 999, pitch: 26, up: 7, down: 2.6, most: 25, easy: 18, fast: 400, mach: 1.75, rotate: 68, approach: 76, tail: 14, slew: 0.12, loads: [9, -3], grip: 5, flare: 14 },
});
/** Two engines under a swept wing, 38 m long: the size that flies most of the world's short trips. Class at a middle weight: 60 to 66 t, 122 to 129 m2, 34 to 36 m, two of 110 to 125 kN. */
const airliner = (): Plane => ({
  type: "plane", name: "Airliner", mass: 62000, inertia: gy(62000, 7.35, 8.3, 4.5), skin: [1.15, 120, 105], centre: [0, 0, 1.4], bulk: 330, wall: [0.775, 0.045], legsDrag: 2.1, brakeDrag: 1.1, retracts: true, gearTime: 8, flapTime: 16, stages: [0, 0.2, 0.45, 0.75, 1], reverse: true, burner: false,
  wing: { area: 124, span: 35, y: -1.0 }, size: 38, eyes: [-0.53, 0.95, -15.35], hurt: 5, floats: 2.6,
  pieces: [...wings("wing", { y: -1.05, z: -3.75, area: 124, span: 35, taper: 0.26, sweep: 25, dihedral: 5.5, set: 2.2, twist: -3.4, body: 1.95 }, { main: true, zero: -2.6 * DEG, stall: 14.2 * DEG, sharp: 28, rub: 0.0062, even: 0.80, flap: 1.55, slat: 1, spoil: 1 }, { moves: { ail: 0.35 }, works: 0.42, slat: 1, spoil: 0.25 }),
    ...wings("tail", { y: 0.9, z: 14.6, area: 31, span: 12.6, taper: 0.32, sweep: 30, dihedral: 6, set: -1.6, twist: 0, body: 0.9 }, { moves: { elev: -0.42 }, works: 0.66, washed: 1, rub: 0.007, stall: 16 * DEG, under: -18 * DEG }).map((p) => ({ ...p, side: 2 as const })), fin("fin", [0, 5.0, 14.9], 25, 6.1, 36, { moves: { rud: -0.44 }, works: 0.52, rub: 0.007 })],
  engines: [-5.7, 5.7].map((x) => ({ kind: "jet" as const, at: [x, -2.0, -4.6] as V, dry: 114000, wet: 114000, bypass: 6, slow: 4.6, reverse: true })),
  legs: [{ name: "nose", at: [0, -3.42, -13.0], give: 0.4, rest: 0.18, share: 0.11, steer: 1.0, radius: 0.36 }, { name: "left", at: [-3.75, -3.5, 1.62], give: 0.45, rest: 0.24, share: 0.445, brake: 0.55, radius: 0.55 }, { name: "right", at: [3.75, -3.5, 1.62], give: 0.45, rest: 0.24, share: 0.445, brake: 0.55, radius: 0.55 }],
  corners: [{ name: "nose", at: [0, -0.7, -17.6] }, { name: "belly", at: [0, -2.15, 0.5] }, { name: "left engine", at: [-5.7, -3.05, -4.8] }, { name: "right engine", at: [5.7, -3.05, -4.8] }, { name: "left wing", at: [-17.5, 0.65, 4.2] }, { name: "right wing", at: [17.5, 0.65, 4.2] }, { name: "tail", at: [0, -0.55, 13.4] }, { name: "fin", at: [0, 8.9, 19.2] }],
  manners: { roll: 17, bank: 40, pitch: 5, up: 0.9, down: 0.6, most: 12.3, easy: 9, fast: 178, mach: 0.84, rotate: 72, approach: 70, tail: 9.5, slew: 0.4, loads: [2.5, -1], flare: 22 },
});
/** Wide, with no windows: two very big engines and parcels where the seats would be. Class at a middle weight: 130 to 160 t, 260 to 290 m2, 45 to 48 m, two of 260 to 270 kN. */
const freighter = (): Plane => ({
  type: "plane", name: "Freighter", mass: 142000, inertia: gy(142000, 10.4, 11.8, 6.2), skin: [1.75, 250, 225], centre: [0, 0, 2], bulk: 900, wall: [0.79, 0.045], legsDrag: 4.4, brakeDrag: 2.4, retracts: true, gearTime: 11, flapTime: 22, stages: [0, 0.2, 0.45, 0.75, 1], reverse: true, burner: false,
  wing: { area: 278, span: 47.5, y: -1.4 }, size: 54, eyes: [-0.6, 1.55, -22.0], hurt: 5, floats: 3.4,
  pieces: [...wings("wing", { y: -1.5, z: -5.45, area: 278, span: 47.5, taper: 0.26, sweep: 30, dihedral: 6, set: 2.6, twist: -3.6, body: 2.6 }, { main: true, zero: -2.6 * DEG, stall: 14.6 * DEG, sharp: 28, rub: 0.0060, even: 0.80, flap: 1.55, slat: 1, spoil: 1 }, { moves: { ail: 0.37 }, works: 0.42, slat: 1, spoil: 0.25 }),
    ...wings("tail", { y: 1.1, z: 21.0, area: 70, span: 18.6, taper: 0.34, sweep: 33, dihedral: 6, set: -1.6, twist: 0, body: 1.2 }, { moves: { elev: -0.42 }, works: 0.66, washed: 1, rub: 0.007, stall: 16 * DEG, under: -18 * DEG }).map((p) => ({ ...p, side: 2 as const })), fin("fin", [0, 6.8, 21.3], 47, 8.3, 38, { moves: { rud: -0.44 }, works: 0.52, rub: 0.007 })],
  engines: [-8.0, 8.0].map((x) => ({ kind: "jet" as const, at: [x, -2.7, -6.9] as V, dry: 246000, wet: 246000, bypass: 5.2, slow: 5.4, reverse: true })),
  legs: [{ name: "nose", at: [0, -4.72, -18.6], give: 0.5, rest: 0.22, share: 0.1, steer: 1.05, radius: 0.5 }, { name: "left", at: [-4.75, -4.85, 2.25], give: 0.55, rest: 0.3, share: 0.45, brake: 0.55, radius: 0.6 }, { name: "right", at: [4.75, -4.85, 2.25], give: 0.55, rest: 0.3, share: 0.45, brake: 0.55, radius: 0.6 }],
  corners: [{ name: "nose", at: [0, -1, -25.0] }, { name: "belly", at: [0, -3.0, 0.5] }, { name: "left engine", at: [-8, -4.2, -7.2] }, { name: "right engine", at: [8, -4.2, -7.2] }, { name: "left wing", at: [-23.7, 1.0, 7.2] }, { name: "right wing", at: [23.7, 1.0, 7.2] }, { name: "tail", at: [0, -0.9, 19.0] }, { name: "fin", at: [0, 12.4, 27.0] }],
  manners: { roll: 14, bank: 35, pitch: 4, up: 0.8, down: 0.5, most: 12.6, easy: 9, fast: 185, mach: 0.86, rotate: 76, approach: 74, tail: 9, slew: 0.5, loads: [2.5, -1], flare: 27 },
});
/** Five seats, one turbine, three blades. Class: 1,700 to 2,300 kg, 10.2 to 10.7 m across, 430 to 630 kW, tips at 210 to 220 m a second.
 *  Its blades are hinged close to the mast (an articulated head): it leans the body mostly by where it pushes, so with nothing to carry it has a tenth of its
 *  roll control left, and it cannot be rolled round and kept up as the few with stiff hubs can. Blade travel is that of a measured light one (NASA CR-3144). */
const heli = (): Heli => ({
  type: "heli", name: "Helicopter", mass: 1950, inertia: [3400, 3000, 850], skin: [1.05, 7.5, 4.4], centre: [0, -0.1, 0.25], hurt: 5, eyes: [0.36, 0.42, -1.45], size: 10.7, floats: 1.1,
  rotor: { at: [0, 1.72, 0.03], radius: 5.35, blades: 3, chord: 0.35, omega: 40.8, twist: -10 * DEG, slope: 5.7, rub: 0.0125, inertia: 1250, hub: 14000, lag: 0.085, tilt: 9 * DEG, across: 5 * DEG, low: 6.5 * DEG, high: 20.5 * DEG }, tail: { at: [0, 0.72, 6.1], radius: 0.93, most: 2700 }, watts: 470000,
  pieces: [...wings("plane", { y: 0.55, z: 4.1, area: 0.85, span: 2.1, taper: 1, sweep: 0, dihedral: 0, set: -1.5, twist: 0, body: 0.12 }, { washed: 0, rub: 0.012, side: 2 }), fin("fin", [0, 0.85, 5.8], 0.95, 1.6, 30, { rub: 0.012 })],
  legs: ([["left front", -1.08, -1.25], ["right front", 1.08, -1.25], ["left back", -1.08, 1.05], ["right back", 1.08, 1.05]] as const).map(([name, x, z]) => ({ name, at: [x, -1.36, z] as V, give: 0.14, rest: 0.045, share: 0.25, radius: 0.05, skid: true })),
  corners: [{ name: "nose", at: [0, -0.6, -2.4] }, { name: "belly", at: [0, -0.92, 0.4] }, { name: "tail", at: [0, -0.35, 6.2] }, { name: "blades", at: [-5.3, 1.75, 0] }, { name: "blades", at: [5.3, 1.75, 0] }, { name: "blades", at: [0, 1.75, -5.3] }, { name: "mast", at: [0, 2.1, 0] }],
});
/** A camera on four small rotors. Class: 0.7 to 0.9 kg, 0.25 m between opposite motors, twice its weight and more in push, 21 m a second along, 10 up and 10 down, leaning 36 degrees at the most. */
const drone = (): Quad => ({
  type: "quad", name: "Drone", mass: 0.82, inertia: [0.0046, 0.0072, 0.0038], skin: [0.013, 0.030, 0.015], centre: [0, 0, 0], hurt: 7.5, eyes: [0, 0.0, -0.135], size: 0.35, floats: 0.06,
  arms: [[-0.105, -0.085, 1], [0.105, -0.085, -1], [-0.105, 0.085, -1], [0.105, 0.085, 1]], rotor: 0.076, most: 5.4, twist: 0.013, lag: 0.035, lean: 36, fast: 21, climb: 10, sink: 10,
  legs: ([["a", -0.09, -0.07], ["b", 0.09, -0.07], ["c", -0.09, 0.07], ["d", 0.09, 0.07]] as const).map(([name, x, z]) => ({ name, at: [x, -0.055, z] as V, give: 0.012, rest: 0.004, share: 0.25, radius: 0.01, skid: true })),
  corners: [{ name: "front", at: [0, 0, -0.18] }, { name: "back", at: [0, 0, 0.18] }, { name: "left", at: [-0.18, 0, 0] }, { name: "right", at: [0.18, 0, 0] }, { name: "top", at: [0, 0.05, 0] }],
});
export const CRAFT = { light, heli, drone, jet, airliner, freighter, police: airUnitSpec } satisfies Record<CraftKind, () => Spec>;
export const KINDS = Object.keys(CRAFT) as CraftKind[];
