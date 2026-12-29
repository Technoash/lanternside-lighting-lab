// The figures of the force's helicopter, for the flight model (air/heli.ts). Nobody's type: the middle of what makers publish
// for several of its class. Its shape is heli.ts.
import type { Heli } from "../air/craft.js";
import type { V } from "../air/body.js";
import { fin, wings } from "../air/wing.js";
const DEG = Math.PI / 180;
/** Seven or eight seats, two turbines, four blades, a fan inside its fin. Class: 2,500 to 3,000 kg, 10.2 to 11 m across, 2 of 380 to 500 kW, tips at 210 to 220 m a
 *  second. Its head is stiffer than the light one's, as four-bladed ones without hinges are. */
export const airUnitSpec = (): Heli => ({
  type: "heli", name: "Police helicopter", mass: 2650, inertia: [6700, 6000, 1650], skin: [1.35, 9.5, 6.2], centre: [0, -0.05, 0.30], hurt: 5, eyes: [0.38, 0.42, -1.72], size: 12.2, floats: 1.6,
  rotor: { at: [0, 1.93, 0.03], radius: 5.35, blades: 4, chord: 0.36, omega: 40.6, twist: -10 * DEG, slope: 5.7, rub: 0.0118, inertia: 1750, hub: 22000, lag: 0.075, tilt: 9 * DEG, across: 5 * DEG, low: 6.5 * DEG, high: 23 * DEG }, tail: { at: [0, 0.62, 6.42], radius: 0.56, most: 3900 }, watts: 860000,
  pieces: [...wings("plane", { y: 0.60, z: 4.75, area: 1.05, span: 2.4, taper: 1, sweep: 0, dihedral: 0, set: -1.5, twist: 0, body: 0.14 }, { washed: 0, rub: 0.012, side: 2 }), fin("fin", [0, 1.30, 6.55], 1.35, 1.9, 30, { rub: 0.012 })],
  legs: ([["left front", -1.14, -1.45], ["right front", 1.14, -1.45], ["left back", -1.14, 1.15], ["right back", 1.14, 1.15]] as const).map(([name, x, z]) => ({ name, at: [x, -1.46, z] as V, give: 0.14, rest: 0.045, share: 0.25, radius: 0.05, skid: true })),
  corners: [{ name: "nose", at: [0, -0.6, -2.7] }, { name: "belly", at: [0, -1.0, 0.4] }, { name: "tail", at: [0, -0.12, 6.5] }, { name: "blades", at: [-5.3, 1.96, 0] }, { name: "blades", at: [5.3, 1.96, 0] }, { name: "blades", at: [0, 1.96, -5.3] }, { name: "mast", at: [0, 2.3, 0] }],
});
