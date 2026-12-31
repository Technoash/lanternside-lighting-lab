// When each window and lamp is lit. Every pane and lamp carries its own random
// (vertex colour R, worlds/lanternside/_build/kits/lib.mjs); a light is on when
// that random is under the share of its kind lit at this hour, so as the share
// rises lights come on one by one in a fixed random order, and go off in the
// reverse order as it falls.
//
// The shaders (windows.ts, glow.ts) make the same decisions per fragment. The
// functions here are their CPU mirrors, for the lamp pool and the tests; a
// change to one is a change to both.

/**
 * The share of a building's panes lit at each hour, relative to the share at
 * 21:00 (which is its occupancy, G): one row per class, 25 values for 00..24.
 * Between the morning and the evening a row is level: a share that wavers has windows
 * go on and off all day, for no reason anybody could see.
 * Measured against nothing but a city at night; tuned by eye.
 */
// prettier-ignore
const PROFILES = {
  //            0     1     2     3     4     5     6     7     8     9    10    11    12    13    14    15    16    17    18    19    20    21    22    23    24
  home:       [0.5,  0.3,  0.15, 0.07, 0.06, 0.09, 0.28, 0.45, 0.25, 0.1,  0.1,  0.1,  0.1,  0.1,  0.1,  0.1,  0.1,  0.14, 0.5,  0.82, 0.96, 1,    0.92, 0.72, 0.5],
  commerce:   [0.25, 0.25, 0.25, 0.25, 0.25, 0.25, 0.3,  0.6,  0.95, 1,    1,    1,    1,    1,    1,    1,    1,    1,    1,    1,    1,    1,    0.6,  0.35, 0.25],
  office:     [0.25, 0.22, 0.2,  0.2,  0.2,  0.25, 0.6,  1.6,  2.7,  3,    3,    3,    3,    3,    3,    3,    3,    2.8,  2.2,  1.4,  1.1,  1,    0.75, 0.4,  0.25],
} as const;

export type OccupancyClass = keyof typeof PROFILES | "vacant";

/**
 * Which profile an occupancy belongs to. The kits write the occupancy itself
 * (lib.mjs `OCCUPANCY`), so the class is read back from its value: shops, cafés
 * and the mall are lit near 1, homes, flats and hotels 0.5–0.9, offices and
 * civic 0.2–0.5, industry below that, and vacant buildings 0.
 */
export function classOf(occupancy: number): OccupancyClass {
  if (occupancy <= 0.01) {
    return "vacant";
  }
  if (occupancy >= 0.88) {
    return "commerce";
  }
  if (occupancy >= 0.5) {
    return "home";
  }
  return "office";
}

function profileAt(row: readonly number[], hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  const i = Math.floor(h);
  const f = h - i;
  return row[i]! + (row[i + 1]! - row[i]!) * f;
}

/** The profiles at `hour`, as the shaders' `vec3 uOccupancy`: home, commerce, office. */
export function profilesAt(hour: number, out: [number, number, number] = [0, 0, 0]): [number, number, number] {
  out[0] = profileAt(PROFILES.home, hour);
  out[1] = profileAt(PROFILES.commerce, hour);
  out[2] = profileAt(PROFILES.office, hour);
  return out;
}

/** The share of panes of `occupancy` lit at `hour`. */
export function litShare(occupancy: number, hour: number): number {
  const cls = classOf(occupancy);
  if (cls === "vacant") {
    return 0;
  }
  return Math.min(1, occupancy * profileAt(PROFILES[cls], hour));
}

/** Whether a pane with its own `random` is lit. */
export function paneLit(random: number, occupancy: number, hour: number): boolean {
  return random < litShare(occupancy, hour);
}

/** `glow`'s kinds, as lib.mjs `GLOW_KIND` writes them into B. */
import { lampOf, type LampKind } from "../lighting/lamps.js";
export type GlowKind = "street" | "porch" | "sign" | "interior" | "signal" | "always" | LampKind;

/**
 * Signal (0.9) and always (0.95) are 230 and 242 in an 8-bit vertex colour, so
 * they part at the midpoint, never at a round number between them.
 */
export const ALWAYS_FROM = 0.925;

export function glowKindOf(b: number): GlowKind {
  return lampOf(b) ?? (b < 0.2 ? "street" : b < 0.4 ? "porch" : b < 0.6 ? "sign" : b < 0.8 ? "interior" : b <= ALWAYS_FROM ? "signal" : "always");
}

/** Street lamps switch on between these sun elevations, in degrees, by their random: a few minutes of a dusk. */
export const STREET_ON: readonly [number, number] = [-1, 3];
/** A room with a window wants its lamps once the sun is as low as this, degrees: some rooms sooner than others. */
export const ROOM_ON: readonly [number, number] = [6, 12];
/** Elevation over which a lamp warms up once switched, degrees: a sodium lamp's few minutes. */
export const WARM_UP = 0.8;

const fract = (x: number): number => x - Math.floor(x);
const smoothstep = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Hours since noon, so an evening's hours compare in order across midnight: 21:00 is 9, 02:00 is 14. */
function sinceNoon(hour: number): number {
  return (((hour - 12) % 24) + 24) % 24;
}

/**
 * How lit one `glow` lamp is, 0 to 1. Street lamps follow the light alone;
 * porches and signs come on with the dusk and some go off late at night; an
 * interior's ceiling panels follow the shops' hours; signals never go off.
 */
export function lampLevel(kind: GlowKind, random: number, sunElevation: number, hour: number): number {
  const dusk = (lo: number, hi: number): number => {
    const threshold = lo + (hi - lo) * random;
    return 1 - smoothstep(threshold - WARM_UP, threshold, sunElevation);
  };
  const late = sinceNoon(hour);
  switch (kind) {
    case "shade":
    case "down": {
      // A home. Everybody is up between 06:30 and a bedtime of their own (22:30 to 00:30); in one of twelve a lamp burns all night.
      // Below half (roomlamps.ts) daylight does not get into the room, so it wants its lamps for as long as they are up.
      // From half on it has a window: its lamps are for when the sun is too low for it, once in the morning and once in the
      // evening, and not between.
      const up = (hour >= 6.5 && hour < 12) || late < 10.5 + 2 * fract(random * 3.7);
      const own = fract(random * 2), dim = random < 0.5 || sunElevation < ROOM_ON[0] + (ROOM_ON[1] - ROOM_ON[0]) * own;
      return (up ? dim : fract(random * 23.3) < 0.08) ? 1 : 0;
    }
    default: // The other lamps of lamps.ts
    case "street":
      return dusk(STREET_ON[0], STREET_ON[1]);
    case "porch": {
      // Two in five are switched off at bedtime, between 22:30 and 01:00.
      const off = fract(random * 7.31) < 0.4 && late > 10.5 + 2.5 * fract(random * 3.7) && late < 18;
      return off ? 0 : dusk(-4, 2);
    }
    case "sign": {
      // Seven in ten go off when the shop shuts, 21:30 to midnight; the rest burn all night.
      const off = fract(random * 5.3) < 0.7 && late > 9.5 + 2.5 * fract(random * 11.1) && late < 19;
      return off ? 0 : dusk(0, 6);
    }
    case "interior":
      return random < Math.min(1, profileAt(PROFILES.commerce, hour)) ? 1 : 0;
    case "signal":
    case "always":
    case "work":
      return 1;
  }
}

/** A junction's signal cycle, seconds: green, then amber, then red while the cross street has its green and amber. */
export const SIGNAL_GREEN = 20;
export const SIGNAL_AMBER = 3;
export const SIGNAL_CYCLE = 2 * (SIGNAL_GREEN + SIGNAL_AMBER);
/** Lenses within one cell this size share a junction's clock, until the layout's junction phases drive them. */
export const SIGNAL_CELL = 25;

/** A signal lens, as `glow`'s R codes it for kind "signal" (furniture/traffic.mjs `LENS_CODE`). */
export type Lens = "red" | "amber" | "green" | "ped-stop" | "ped-walk";

export function lensOf(r: number): Lens {
  return r < 0.2 ? "red" : r < 0.4 ? "amber" : r < 0.6 ? "green" : r < 0.8 ? "ped-stop" : "ped-walk";
}

/** The phase of the signals facing along one road: green, amber or red. */
export function signalPhase(seconds: number): "green" | "amber" | "red" {
  const t = ((seconds % SIGNAL_CYCLE) + SIGNAL_CYCLE) % SIGNAL_CYCLE;
  return t < SIGNAL_GREEN ? "green" : t < SIGNAL_GREEN + SIGNAL_AMBER ? "amber" : "red";
}

/**
 * Whether a lens is lit, at `seconds` on its junction's clock (offset already
 * applied). `crossing` is true for a lens facing along x rather than z: the
 * cross street, half a cycle behind. A pedestrian walks with the traffic
 * beside it, so across the road that has its red.
 */
export function lensLit(lens: Lens, seconds: number, crossing: boolean): boolean {
  const phase = signalPhase(seconds + (crossing ? SIGNAL_CYCLE / 2 : 0));
  switch (lens) {
    case "red":
      return phase === "red";
    case "amber":
      return phase === "amber";
    case "green":
      return phase === "green";
    case "ped-walk":
      return phase === "green";
    case "ped-stop":
      return phase !== "green";
  }
}
