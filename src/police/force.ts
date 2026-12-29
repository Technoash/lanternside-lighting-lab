// Who the police here are, in one place: another town changes its force by changing this. An invented force of an invented
// town (docs/POLICE.md): no real one's name, badge, colours or markings.
export type RGB = [number, number, number];
export const FORCE = { name: "LANTERNSIDE", word: "POLICE", /** Linear colours. */ white: [0.66, 0.655, 0.62] as RGB, petrol: [0.008, 0.075, 0.092] as RGB, coral: [0.72, 0.115, 0.065] as RGB, flame: [0.95, 0.56, 0.12] as RGB, night: [0.012, 0.017, 0.024] as RGB };
/** What the lamps throw. Neither is pure: a pure one looks black through anything coloured, and hurts to look at. */
export const LAMP: Record<"blue" | "red" | "white", RGB> = { blue: [0.05, 0.20, 1], red: [1, 0.055, 0.03], white: [1, 0.95, 0.88] };
/** Seconds for the two beams to go once round a vehicle. Every vehicle keeps to one clock, so more of them do not flash more often. */
export const TURN = 1.7;
/** The most times a second any one place may be lit up. */ export const MOST_FLASHES = 3;
/** Which way the blue beam points, in radians from straight ahead, turning to the left; the red one is always opposite. Steady: blue to the left, red to the right. */
export const beamAt = (seconds: number, steady: boolean): number => (steady ? Math.PI / 2 : ((seconds / TURN) % 1) * Math.PI * 2);
/** How bright a lamp head is that faces `facing`, for one beam pointing `beam`: 0 to 1. */
export const headAt = (facing: number, beam: number): number => { const c = Math.cos(facing - beam); return c <= 0.1 ? 0 : Math.min(1, (c - 0.1) / 0.5); };
/** One of its colours as the card reads it, darker or lighter by `by`. */
export const ink = (name: "white" | "petrol" | "coral" | "flame" | "night", by = 1): string => `vec3f(${FORCE[name].map((x) => (x * by).toFixed(4)).join(", ")})`;
