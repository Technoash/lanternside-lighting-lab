// Where the sun and moon are at an hour, and what the sky and its lights look
// like for it: the curves of the day, as one plain `DayState`.
//
// World axes: +x east, +y up, -z north (yaw 0 faces north). Colours are linear
// RGB in three's working space. Light intensities are in the DSL's units (the
// `intensity:` of a `light`), so `buildLight`'s scales apply to them as to an
// authored light.

import * as THREE from "three";

/** Merrowport's latitude, degrees north. */
export const LATITUDE = 38;
/** Solar declination, degrees: 0 is an equinox, which puts sunset near 19:00 on the clock below. */
export const DECLINATION = 0;
/** Clock hours ahead of solar time (summer time): solar noon falls at 13:00. */
export const CLOCK_OFFSET = 1;
/** How far the moon's hour angle trails the sun's, degrees: a waxing gibbous, up from late afternoon to before dawn. */
export const MOON_LAG = 150;

const DEG = Math.PI / 180;

/** Unit vector toward a body at hour angle `h` (degrees, 0 at its transit) and declination `dec`. */
function bodyDirection(h: number, dec: number, out: THREE.Vector3): THREE.Vector3 {
  const lat = LATITUDE * DEG;
  const H = h * DEG;
  const d = dec * DEG;
  const east = -Math.cos(d) * Math.sin(H);
  const north = Math.sin(d) * Math.cos(lat) - Math.cos(d) * Math.cos(H) * Math.sin(lat);
  const up = Math.sin(d) * Math.sin(lat) + Math.cos(d) * Math.cos(H) * Math.cos(lat);
  return out.set(east, up, -north).normalize();
}

/** The sun's hour angle at clock `hour`, degrees. */
function sunHourAngle(hour: number): number {
  return (hour - CLOCK_OFFSET - 12) * 15;
}

export function sunDirection(hour: number, out = new THREE.Vector3()): THREE.Vector3 {
  return bodyDirection(sunHourAngle(hour), DECLINATION, out);
}

export function moonDirection(hour: number, out = new THREE.Vector3()): THREE.Vector3 {
  return bodyDirection(sunHourAngle(hour) - MOON_LAG, DECLINATION, out);
}

/** Elevation above the horizon of a unit direction, degrees. */
export function elevationOf(direction: THREE.Vector3): number {
  return Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1)) / DEG;
}

/** A curve over the sun's elevation: [degrees, value] knots, ascending, linear between and clamped outside. */
type Knots = readonly (readonly [number, number])[];

export function sample(knots: Knots, x: number): number {
  const first = knots[0]!;
  const last = knots[knots.length - 1]!;
  if (x <= first[0]) {
    return first[1];
  }
  if (x >= last[0]) {
    return last[1];
  }
  for (let i = 1; i < knots.length; i++) {
    const [x1, y1] = knots[i]!;
    if (x <= x1) {
      const [x0, y0] = knots[i - 1]!;
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return last[1];
}

/** The same over colours, given as sRGB hex and mixed in linear. */
type ColourKnots = readonly (readonly [number, string])[];

function sampleColour(knots: ColourKnots, x: number, out: THREE.Color): THREE.Color {
  const first = knots[0]!;
  const last = knots[knots.length - 1]!;
  if (x <= first[0]) {
    return out.set(first[1]);
  }
  if (x >= last[0]) {
    return out.set(last[1]);
  }
  for (let i = 1; i < knots.length; i++) {
    const [x1, c1] = knots[i]!;
    if (x <= x1) {
      const [x0, c0] = knots[i - 1]!;
      return out.set(c0).lerp(SCRATCH.set(c1), (x - x0) / (x1 - x0));
    }
  }
  return out.set(last[1]);
}

const SCRATCH = new THREE.Color();

// The curves, by the sun's elevation in degrees. Tuned by eye against the
// screenshots in progress-shots/daynight/.
const SUN_INTENSITY: Knots = [
  [-1.5, 0],
  [0, 0.1],
  [3, 0.55],
  [8, 1.05],
  [15, 1.4],
  [21, 1.55],
  [50, 1.6],
];
const SUN_COLOUR: ColourKnots = [
  [-1, "#ff6a2e"],
  [2, "#ff9450"],
  [6, "#ffbe86"],
  [12, "#ffdab4"],
  [25, "#ffeedb"],
  [45, "#fff8f0"],
];
/** The moon fades in only once the sun has gone, so the key light never jumps between them. */
const MOON_BY_SUN: Knots = [
  [-9, 1],
  [-1.5, 0],
];
const MOON_INTENSITY = 0.035;
const MOON_COLOUR = "#9db5e0";

const HORIZON: ColourKnots = [
  [-16, "#0b0e17"],
  [-9, "#191f33"],
  [-5, "#3d4670"],
  [-1.5, "#8f7576"],
  [1, "#d29a78"],
  [5, "#dcbc9e"],
  [14, "#d6c6b0"],
];
const ZENITH: ColourKnots = [
  [-16, "#04060c"],
  [-9, "#0b1124"],
  [-5, "#1e2a4e"],
  [0, "#46588a"],
  [6, "#6f8ab4"],
  [20, "#87a2c4"],
];
/** Haze at night is lit from below by the city, so it keeps a little warmth the clear sky loses. */
const FOG: ColourKnots = [
  [-16, "#121218"],
  [-9, "#1c1d27"],
  [-5, "#3a3f5c"],
  [-1.5, "#837173"],
  [1, "#bf9a82"],
  [5, "#d3bba2"],
  [14, "#d6c6b0"],
];
/** The sky's fill, as a hue (its brightness is SKY_FILL). */
const FILL_COLOUR: ColourKnots = [
  [-12, "#4c5e8c"],
  [-4, "#6070a8"],
  [0, "#c8a8a0"],
  [8, "#d8cbbc"],
  [20, "#e4dcd0"],
];
/** The sky's fill relative to a clear day's. */
const SKY_FILL: Knots = [
  [-14, 0.05],
  [-8, 0.08],
  [-4, 0.22],
  [0, 0.5],
  [6, 0.8],
  [15, 1],
];
/** Exposure relative to the world's own: the eye opening up after dark. */
const EXPOSURE: Knots = [
  [-14, 2.0],
  [-8, 2],
  [-3, 1.55],
  [2, 1.15],
  [10, 1],
  // A high sun already lights the ground more by its angle: the eye stops down.
  [25, 0.92],
  [50, 0.82],
];
const STARS: Knots = [
  [-14, 1],
  [-6, 0],
];
/** How dark it is for the lamps: 0 in daylight, 1 in full night. */
const NIGHT: Knots = [
  [-12, 1],
  [-6, 0.85],
  [-2, 0.55],
  [2, 0.2],
  [8, 0],
];

/** Lamps' photocells switch around here; headlights follow the same rule. */
export const LIGHTS_ON_ELEVATION = 2;

/**
 * Everything the clock decides about the sky and its lights at one hour. The
 * day-night system owns one and refreshes it in place every frame: a sky, an
 * environment map or a fog that wants to follow the day reads it (and is told
 * through `DayNight.onSky`).
 */
export interface DayState {
  hour: number;
  /** Unit vector toward the sun. */
  readonly sunDirection: THREE.Vector3;
  /** Unit vector toward the moon. */
  readonly moonDirection: THREE.Vector3;
  /** Degrees above the horizon; negative below it. */
  sunElevation: number;
  moonElevation: number;
  /** DSL units, before the world's own scale. 0 once it has set. */
  sunIntensity: number;
  readonly sunColour: THREE.Color;
  moonIntensity: number;
  readonly moonColour: THREE.Color;
  /** The sky straight up and at the horizon, linear and ready to display (the sky is not tone-mapped). */
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  /** The fog's colour: the horizon's by day, the city's haze by night. */
  readonly fog: THREE.Color;
  /** The sky's ambient fill: its hue, and its strength relative to a clear day's (1). */
  readonly fillColour: THREE.Color;
  fill: number;
  /** Multiplies the world's `exposure`. */
  exposure: number;
  /** 0 to 1: how visible the stars are. */
  stars: number;
  /** 0 in daylight, 1 in full night: how dark it is for anything lit at night. */
  night: number;
  /** Street lamps and headlights are on. */
  lightsOn: boolean;
}

export function newDayState(): DayState {
  return {
    hour: 12,
    sunDirection: new THREE.Vector3(0, 1, 0),
    moonDirection: new THREE.Vector3(0, -1, 0),
    sunElevation: 90,
    moonElevation: -90,
    sunIntensity: 0,
    sunColour: new THREE.Color(),
    moonIntensity: 0,
    moonColour: new THREE.Color(MOON_COLOUR),
    zenith: new THREE.Color(),
    horizon: new THREE.Color(),
    fog: new THREE.Color(),
    fillColour: new THREE.Color(),
    fill: 1,
    exposure: 1,
    stars: 0,
    night: 0,
    lightsOn: false,
  };
}

/**
 * Fill `state` for `hour`. `daySky` is the world's own `sky:`, which stands for
 * the clear day's horizon and fog, so a world keeps its haze at noon.
 */
export function skyAt(hour: number, daySky: THREE.Color | undefined, state: DayState): DayState {
  state.hour = hour;
  sunDirection(hour, state.sunDirection);
  moonDirection(hour, state.moonDirection);
  const e = elevationOf(state.sunDirection);
  state.sunElevation = e;
  state.moonElevation = elevationOf(state.moonDirection);

  state.sunIntensity = sample(SUN_INTENSITY, e);
  sampleColour(SUN_COLOUR, e, state.sunColour);
  state.moonIntensity = MOON_INTENSITY * sample(MOON_BY_SUN, e) * THREE.MathUtils.smoothstep(state.moonElevation, -1, 12);

  sampleColour(HORIZON, e, state.horizon);
  sampleColour(ZENITH, e, state.zenith);
  sampleColour(FOG, e, state.fog);
  if (daySky) {
    // Toward the world's own colour as the day comes up, all of it from 14 degrees.
    const k = THREE.MathUtils.smoothstep(e, 4, 14);
    state.horizon.lerp(daySky, k);
    state.fog.lerp(daySky, k);
  }
  sampleColour(FILL_COLOUR, e, state.fillColour);
  state.fill = sample(SKY_FILL, e);
  state.exposure = sample(EXPOSURE, e);
  state.stars = sample(STARS, e);
  state.night = sample(NIGHT, e);
  // A little hysteresis, so a car's lights cannot flicker at the threshold.
  state.lightsOn = state.lightsOn ? e < LIGHTS_ON_ELEVATION + 0.5 : e < LIGHTS_ON_ELEVATION - 0.5;
  return state;
}

/** The fill's hue on a clear day: `skyParameters` reports its tint against it. */
const DAY_FILL = new THREE.Color(FILL_COLOUR[FILL_COLOUR.length - 1]![1]);

/**
 * A procedural or image sky's parameters for this state, named as engine/sky's
 * `SkyState` names them, so a sky can be driven with
 * `dayNight.setSkyDriver({ apply: (s) => sky.set(skyParameters(s, out)) })`.
 * `out` is filled in place.
 */
export interface SkyParameters {
  sunDirection: THREE.Vector3;
  sunColor: THREE.Color;
  moonDirection: THREE.Vector3;
  /** The sky's light level, 1 at a clear day. */
  brightness: number;
  /** The sky's colour against the day's: warm at golden hour, blue at dusk. */
  tint: THREE.Color;
  /** 0 by day, 1 once the stars are out. */
  night: number;
}

export function skyParameters(state: DayState, out: SkyParameters): SkyParameters {
  out.sunDirection.copy(state.sunDirection);
  out.sunColor.copy(state.sunColour);
  out.moonDirection.copy(state.moonDirection);
  out.brightness = state.fill;
  out.tint.setRGB(state.fillColour.r / DAY_FILL.r, state.fillColour.g / DAY_FILL.g, state.fillColour.b / DAY_FILL.b);
  out.night = THREE.MathUtils.smoothstep(-state.sunElevation, 2, 12);
  return out;
}
