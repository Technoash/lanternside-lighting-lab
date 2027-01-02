// Lamps that are not the town's own few: a market's tubes, bare bulbs and paper lanterns. Each has a code, written in the
// blue of its glow (0 to 255) under all that a street lamp may have. One table says what each gives to a room, and what it
// looks like to an eye or a ray. They come on with the dusk, as street lamps do.
export type LampKind = "tube" | "bulb" | "cream" | "orange" | "red" | "board" | "blue" | "green" | "pink" | "yellow" | "violet" | "room" | "cool" | "shade" | "down" | "work" | "neon";
/** `power` and `reach` as lights.ts has them. `glows`: how bright its own surface is, in that colour; an eye or a camera is dazzled by all of them. */
export const LAMPS: Record<LampKind, { code: number; power: number; reach: number; colour: [number, number, number]; glows: number }> = {
  // A white tube: two of them light a stall as well as a street lamp lights its street.
  tube: { code: 8, power: 4.2, reach: 12, colour: [0.86, 0.96, 1.0], glows: 34 },
  // A bare bulb of 25 watts, and here three or four that hang together.
  bulb: { code: 10, power: 1.7, reach: 9, colour: [1, 0.66, 0.34], glows: 46 },
  // Paper with a bulb in it: all of it is dim and none of it is dark.
  cream: { code: 12, power: 0.75, reach: 7, colour: [1, 0.74, 0.42], glows: 1.9 }, orange: { code: 14, power: 0.6, reach: 7, colour: [1, 0.42, 0.11], glows: 1.9 }, red: { code: 16, power: 0.4, reach: 6, colour: [1, 0.13, 0.05], glows: 1.7 },
  // A sign lit from inside.
  board: { code: 18, power: 2.4, reach: 9, colour: [0.95, 0.98, 1.0], glows: 12 },
  // Paper and coloured glass again.
  blue: { code: 20, power: 0.45, reach: 7, colour: [0.10, 0.34, 1], glows: 1.8 }, green: { code: 22, power: 0.5, reach: 7, colour: [0.12, 1, 0.30], glows: 1.7 },
  pink: { code: 9, power: 0.42, reach: 7, colour: [1, 0.08, 0.42], glows: 1.7 }, yellow: { code: 11, power: 0.65, reach: 7, colour: [1, 0.70, 0.06], glows: 1.8 }, violet: { code: 13, power: 0.36, reach: 7, colour: [0.46, 0.14, 1], glows: 1.7 },
  // Not a lamp but a lit room as its window shows it from the street, warm or white: its tint says where the curtains are.
  room: { code: 15, power: 0.3, reach: 5, colour: [1, 0.62, 0.30], glows: 0.42 }, cool: { code: 17, power: 0.3, reach: 5, colour: [0.80, 0.93, 1], glows: 0.36 },
  // A home's own lamps, which keep a home's hours and not the street's (HOME below). Under a shade or in a globe of opal glass: a 60 watt bulb's light, thrown wide
  // and warm. And a small lamp let into a ceiling, brighter than its size and thrown downward.
  shade: { code: 19, power: 1.4, reach: 9, colour: [1, 0.76, 0.5], glows: 7 }, down: { code: 21, power: 1.6, reach: 7, colour: [1, 0.85, 0.66], glows: 38 },
  // A white tube over a place of work with no windows: a loading dock, a car park. It burns day and night.
  work: { code: 23, power: 7, reach: 12, colour: [0.94, 0.98, 1.0], glows: 20 },
  // A bent glass tube of neon: red unless a hue says otherwise.
  neon: { code: 7, power: 0.9, reach: 8, colour: [1, 0.08, 0.05], glows: 9 },
};
/** Colours a lamp may be given instead of its kind's own (`LampSpec.hue`): white light by its temperature, and the colours of neon.
 * A fitting and a triangle hold one by its place in this list, from 1: add only at the end. Face, rays, sampled light and far points all read it. */
export const HUES: readonly (readonly [string, readonly [number, number, number]])[] = [
  ["2200k", [1, 0.58, 0.24]], ["2700k", [1, 0.69, 0.38]], ["3000k", [1, 0.76, 0.49]], ["3500k", [1, 0.83, 0.63]], ["4000k", [1, 0.89, 0.76]], ["5000k", [1, 0.96, 0.93]], ["6500k", [0.86, 0.92, 1]],
  ["neon-red", [1, 0.08, 0.05]], ["neon-blue", [0.08, 0.3, 1]], ["neon-pink", [1, 0.07, 0.5]], ["neon-green", [0.08, 1, 0.3]], ["neon-violet", [0.5, 0.1, 1]], ["neon-amber", [1, 0.5, 0.03]], ["neon-cyan", [0.05, 0.85, 1]],
];
/** A hue's number, and 0 for no hue or one this table does not have. */
export const hueOf = (name: string | undefined): number => HUES.findIndex((h) => h[0] === name) + 1;
/** The lamps of a home: on in the morning and from late afternoon to bedtime, and through the day in about half the rooms that are lived in. */
export const HOME: readonly LampKind[] = ["shade", "down"];
/** Lamps that are never off. */
export const DAY: readonly LampKind[] = ["work"];
export const LAMP_CODES: [number, number] = [6, 24];
export const lampOf = (blue: number): LampKind | null => { const c = Math.round(blue * 255); if (c < LAMP_CODES[0] || c > LAMP_CODES[1]) return null; for (const [k, l] of Object.entries(LAMPS)) if (l.code === c) return k as LampKind; return null; };
const FIRST = Math.min(...Object.values(LAMPS).map((l) => l.code)), N = Math.max(...Object.values(LAMPS).map((l) => l.code)) - FIRST + 1, BY = Array.from({ length: N }, (_, i) => Object.values(LAMPS).find((l) => l.code === FIRST + i));
/** lampGlow(code): what one gives off when it is on. */
export const LAMPS_WGSL = /* wgsl */ `
const LAMP_GLOWS = array<vec3f, ${N}>(${BY.map((l) => `vec3f(${(l?.colour ?? [0, 0, 0]).map((v) => (v * (l?.glows ?? 0)).toFixed(3)).join(", ")})`).join(", ")});
const HUE_COUNT = ${HUES.length}u;
const HUE_COLOURS = array<vec3f, ${HUES.length}>(${HUES.map((h) => `vec3f(${h[1].map((v) => v.toFixed(3)).join(", ")})`).join(", ")});
const LAMP_BRIGHT = array<f32, ${N}>(${BY.map((l) => (l?.glows ?? 0).toFixed(3)).join(", ")});
/** Whether a glow's code is one of a home's lamps: those look their hours up in a row of their own. */
fn lampHome(blue: f32) -> bool { let c = i32(blue * 255.0 + 0.5); return ${HOME.map((k) => `c == ${LAMPS[k].code}`).join(" || ")}; }
fn lampDay(blue: f32) -> bool { let c = i32(blue * 255.0 + 0.5); return ${DAY.map((k) => `c == ${LAMPS[k].code}`).join(" || ")}; }
fn lampCode(blue: f32) -> i32 { return select(-1, i32(blue * 255.0 + 0.5) - ${FIRST}, blue > ${(LAMP_CODES[0] / 255).toFixed(4)} && blue < ${(LAMP_CODES[1] / 255).toFixed(4)}); }
`;
