// The air: how thick and how cold it is at a height, and how it moves. The numbers are the International Standard Atmosphere's.
import type { V } from "./body.js";
export interface Air { /** kg a cubic metre */ rho: number; /** Metres a second. */ sound: number; /** Against sea level. */ thin: number; /** Kelvin. */ warm: number }
export const SEA_LEVEL = 1.225;
export function airAt(height: number, o: Air = { rho: 0, sound: 0, thin: 0, warm: 0 }): Air {
  const h = Math.max(-500, Math.min(20000, height)), low = Math.min(h, 11000), T = 288.15 - 0.0065 * low; let p = 101325 * (T / 288.15) ** 5.25588; if (h > 11000) p *= Math.exp((-9.80665 * (h - 11000)) / (287.053 * T));
  o.rho = p / (287.053 * T); o.sound = Math.sqrt(1.4 * 287.053 * T); o.thin = o.rho / SEA_LEVEL; o.warm = T; return o;
}
const hash = (x: number, y: number, z: number, n: number): number => { let h = (Math.imul(x, 747796405) + Math.imul(y, 2891336453) + Math.imul(z, 1181783497) + Math.imul(n, 3266489917)) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 2147483648 - 1; };
function lumps(x: number, y: number, z: number, n: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), s = (t: number): number => t * t * (3 - 2 * t), u = s(x - i), v = s(y - j), w = s(z - k), m = (a: number, b: number, t: number): number => a + (b - a) * t, r = (b: number, c: number): number => m(hash(i, j + b, k + c, n), hash(i + 1, j + b, k + c, n), u); return m(m(r(0, 0), r(1, 0), v), m(r(0, 1), r(1, 1), v), w);
}
/** Which way the lab's wind blows (viewer.ts, windNow), one long. */ const WAY = [0.8 / Math.hypot(0.8, 0.6), 0.6 / Math.hypot(0.8, 0.6)] as const;
const SIZES = [[420, 0.75], [110, 0.6], [28, 0.4]] as const;
/** The wind at a place: the lab's own near the ground, stronger higher up, with gusts carried along on it. `rough` adds the churning inside a cloud, metres a second. */
export function windAt(o: V, x: number, y: number, z: number, t: number, wind: number, over: number, rough = 0): V {
  // Against the ground the air is held back: the usual power of a seventh, given at ten metres, and no more of it above five hundred.
  const up = Math.max(1, Math.min(500, over)), mean = wind * (up / 10) ** 0.143, stir = 0.16 * wind + rough; o[0] = WAY[0] * mean; o[1] = 0; o[2] = WAY[1] * mean; if (stir < 0.01) return o;
  const X = x - o[0] * t, Z = z - o[2] * t, flat = Math.min(1, over / 40); for (let i = 0; i < 3; i++) { const [size, much] = SIZES[i]!, a = X / size, b = y / size + i * 17, c = Z / size + t * 0.02, k = stir * much * 1.7; o[0] += lumps(a, b, c, i * 3) * k; o[1] += lumps(a, b, c, i * 3 + 1) * k * (0.25 + 0.6 * flat); o[2] += lumps(a, b, c, i * 3 + 2) * k; } return o;
}
