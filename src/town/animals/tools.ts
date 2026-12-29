// Small helps for colouring a coat: soft edges and a noise that is the same everywhere it is asked for.
import { clamp, ease, mix, ramp } from "./math.js";
export { clamp, ease, mix, ramp };
const hash = (x: number, y: number, z: number): number => { let h = (Math.imul(x, 747796405) + Math.imul(y, 2891336453) + Math.imul(z, 1181783497)) | 0; h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 8) / 16777216; };
export const smooth = (x: number, y: number, z: number): number => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = ease(x - i), v = ease(y - j), w = ease(z - k), f = (c: number): number => mix(mix(hash(i, j, c), hash(i + 1, j, c), u), mix(hash(i, j + 1, c), hash(i + 1, j + 1, c), u), v); return mix(f(k), f(k + 1), w); };
export type RGB = readonly [number, number, number];
export const blend = (a: RGB, b: RGB, t: number): RGB => { const u = clamp(t, 0, 1); return [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; };
export const shade = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
