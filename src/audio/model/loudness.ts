// How loud a sound is by the time it arrives, and how the rest of the mix makes room for the loudest.
import { clamp, curveAt, lerpHz, smoothstep, toDb, toGain } from "./math.js";
import type { Cue, Mix, Spatial } from "./types.js";

export const OPEN_HZ = 20000;
const BLOCKED_HZ = 600, BLOCKED_DB = -18;

/** dB lost over a distance: natural, or along a drawn curve. Always silent at `far` when natural. */
export function distanceDb(metres: number, s: Pick<Spatial, "near" | "far" | "rolloff" | "curve">): number {
  if (s.curve.length) return curveAt(s.curve, metres);
  if (metres >= s.far) return -120;
  const natural = -20 * s.rolloff * Math.log10(Math.max(metres, s.near) / s.near), edge = 1 - smoothstep((metres / s.far - 0.7) / 0.3);
  return natural + toDb(edge);
}
/** `facing` is how directly it faces the listener: 1 straight at them, -1 away. */
export function coneDb(facing: number, cone: Cue["cone"]): number {
  if (!cone) return 0;
  const angle = (Math.acos(clamp(facing, -1, 1)) * 360) / Math.PI; // Cones are whole angles, side to side.
  return cone.outerDb * smoothstep((angle - cone.inner) / Math.max(1, cone.outer - cone.inner));
}
export const blockedDb = (blocked: number, muffle: number): number => BLOCKED_DB * clamp(blocked * muffle, 0, 1);
/** Where the top end goes: walls and air both take it. */
export const cutoff = (blocked: number, muffle: number, metres: number, air: number): number =>
  Math.min(lerpHz(OPEN_HZ, BLOCKED_HZ, clamp(blocked * muffle, 0, 1)), Math.max(BLOCKED_HZ, OPEN_HZ / (1 + ((metres * air) / 60) ** 1.3)));
/** Clarity holds speech back from distance, walls and echo. */
export function forSpeech(s: Spatial, clarity: number): Spatial { return { ...s, rolloff: s.rolloff * (1 - 0.4 * clarity), muffle: s.muffle * (1 - 0.7 * clarity) }; }
export const speechSend = (clarity: number): number => -6 * clarity;
/** How placed something of a given size is, seen from here: right inside it there is no direction. */
export const placedBySize = (metres: number, size: number): number => (size <= 0 ? 1 : metres / (metres + size / 2));

/** The loudest thing heard sets the top. It rises at once and falls slowly, and only an attack lifts it. */
export class HdrWindow {
  top = 0;
  step(dt: number, heard: { loud: number; age: number }[], hdr: Mix["hdr"]): number {
    let want = hdr.top;
    if (hdr.on) for (const h of heard) want = Math.max(want, h.loud - (h.age > 0.4 ? 6 : 0));
    this.top = want >= this.top ? want : Math.max(want, this.top - hdr.release * dt);
    return this.top;
  }
}
/** What the window does to one sound, in dB, and whether it falls out of the bottom. */
export function hdrDb(loud: number, top: number, hdr: Mix["hdr"]): { db: number; out: boolean } {
  const lift = hdr.night * 0.5 * clamp(hdr.top - 10 - loud, -24, 24);
  if (!hdr.on) return { db: lift, out: false };
  const under = top - hdr.window - loud; // Fades over the last 6 dB rather than stopping.
  return { db: hdr.top - top + lift + (under > -6 ? toDb(clamp(-under / 6, 0, 1)) : 0), out: under >= 0 };
}

/** The gain that makes sounds comparable, so `loud` means the same for each: by its loudest tenth of a second, never past full scale. */
export function evenGain(channels: Float32Array[], rate: number): number {
  const span = Math.max(1, Math.round(rate / 10)); let peak = 0, loudest = 0;
  for (const d of channels) for (let at = 0; at < d.length; at += span) { let sum = 0; const end = Math.min(d.length, at + span); for (let i = at; i < end; i++) { sum += d[i] * d[i]; peak = Math.max(peak, Math.abs(d[i])); } loudest = Math.max(loudest, sum / span); }
  return peak > 0 ? Math.min(toGain(-12) / Math.sqrt(loudest), 1 / peak) : 1;
}
