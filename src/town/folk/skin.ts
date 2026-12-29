// The colour of somebody's skin, eyes, brows and hair. What lies on a vertex is worked out here once: how deep the skin
// is, its undertone, lips, cheeks, palms and nails. What is finer than a vertex the skin's shader draws from a few rows a
// person (Frame.folk, engine/gpu/folk.wgsl.ts).
import { handsOf } from "../../arms/fingers.js";
import { FOLK_ROWS } from "../../engine/gpu/folk.wgsl.js";
import type { BodyHead, File } from "../person.js";
import { get, type Folk } from "./describe.js";
type V3 = [number, number, number];
/** Where things are on a face at rest, before it was changed. */
export interface Marks { mouth: V3; /** Half the mouth's width. */ wide: number; eyes: number[][]; spot: (x: number, y: number) => V3 }
const smooth = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How much light skin gives back, fair to deep: more pigment takes blue first, then green. The present two lie on it at their marks. */
const SKIN: V3[] = [[0.50, 0.27, 0.205], [0.39, 0.185, 0.13], [0.235, 0.108, 0.066], [0.125, 0.059, 0.036], [0.056, 0.028, 0.0185]];
/** Eyes: near black, brown, amber, hazel, green, blue, grey. */ const IRIS: V3[] = [[0.030, 0.013, 0.006], [0.085, 0.036, 0.013], [0.150, 0.075, 0.024], [0.105, 0.072, 0.029], [0.056, 0.073, 0.036], [0.044, 0.068, 0.094], [0.070, 0.081, 0.086]];
/** Hair, black to fair. */ const HAIR: V3[] = [[0.010, 0.008, 0.007], [0.032, 0.018, 0.011], [0.085, 0.044, 0.021], [0.20, 0.115, 0.052], [0.42, 0.28, 0.135]];
export function along(l: V3[], t: number): V3 { const x = Math.min(l.length - 1.0001, Math.max(0, t * (l.length - 1))), i = Math.floor(x), f = x - i; return [0, 1, 2].map((k) => Math.exp(mix(Math.log(l[i]![k]!), Math.log(l[i + 1]![k]!), f))) as V3; }
const part = (f: Folk, id: string): number => get(f, id) / 100, mark = (f: Folk): number => (f.sex === "f" ? 0.24 : 0.4);
/** Green and blue to a red of one, fair to deep. */ const HUE: V3[] = [[1, 0.58, 0.44], [1, 0.52, 0.36], [1, 0.49, 0.31], [1, 0.485, 0.30], [1, 0.50, 0.33]];
/** What the skin's colour is multiplied by. */
function deeper(f: Folk): V3 { const a = along(SKIN, mark(f)), b = along(SKIN, part(f, "tone")), w = part(f, "warm"), by: V3 = [1 + 0.03 * w, 1 + (w > 0 ? 0.025 : 0.05) * w, 1 - (w > 0 ? 0.20 : 0.16) * w]; return [0, 1, 2].map((k) => (b[k]! / a[k]!) * by[k]!) as V3; }
/** One mesh's colours, changed in place; its fourth number becomes how much beard grows there. */
export function dye(who: Folk, m: BodyHead["meshes"][number], fine: Int32Array, mask: Float32Array, roots: Float32Array, T: Uint8Array, P: Float32Array, at: Marks, f: File<BodyHead>): void {
  const by = deeper(who), tone = part(who, "tone"), red = part(who, "ruddy"), paint = part(who, "lipred"), hue = part(who, "liphue"), shave = Math.max(0, -part(who, "stubble") * 2), dark = smooth(tone, 0.45, 0.9), age = part(who, "age"), lip = ([[0.20, 0.055, 0.035], [0.30, 0.030, 0.035], [0.42, 0.095, 0.115]] as V3[]), dyed: V3 = [0, 1, 2].map((k) => (hue < 0.5 ? mix(lip[0]![k]!, lip[1]![k]!, hue * 2) : mix(lip[1]![k]!, lip[2]![k]!, hue * 2 - 1))) as V3, eyes = at.eyes, mid = (eyes[0]![0]! + eyes[1]![0]!) / 2, ey = (eyes[0]![1]! + eyes[1]![1]!) / 2, apart = Math.abs(eyes[0]![0]! - eyes[1]![0]!) / 2;
  const nails = get(who, "nails") ? nailsOf(f, m) : null, nail = along([[0.42, 0.020, 0.028], [0.50, 0.12, 0.15], [0.62, 0.44, 0.38]], part(who, "nailhue")), painted = part(who, "nails");
  const under = hairUnder(who), was = mark(who), hue1 = along(HUE, tone), own = part(who, "warm"), gold: V3 = [1, 1 + (own > 0 ? 0 : 0.05) * own, 1 - 0.18 * own], /* The yellow and red patches of the skin they came with even out as it moves from its own depth. */ even = 0.62 * smooth(Math.abs(tone - was), 0, 0.22), most = who.sex === "f" ? 0.62 : 0.82; for (let i = 0; i < m.count; i++) {
    const v = m.first + i, j = fine[v]!, o = i * 4, lips = j < 0 ? 0 : mask[j * 4]!, palm = j < 0 ? 0 : mask[j * 4 + 1]!, beard = j < 0 ? 0 : mask[j * 4 + 3]!, x = P[v * 3]!, y = P[v * 3 + 1]!, z = P[v * 3 + 2]!; let c = [0, 1, 2].map((k) => (T[o + k]! / 255) ** 2) as V3;
    if (j >= 0 && roots[j * 2]) { const s = 1 - most * roots[j * 2]!; c = [c[0] / s, c[1] / s, c[2] / s]; }
    if (who.sex === "m" && shave) { const s = 0.3 * beard * shave; c = [c[0] / (1 - s), c[1] / (1 - s * 0.9), c[2] / (1 - s * 0.8)]; }
    for (let k = 0; k < 3; k++) { /* Palms and soles hold little pigment, however deep the rest; deep lips keep some of their red. */ const all = by[k]!, less = all ** (1 - 0.62 * palm * dark); c[k] = c[k]! * less * (1 + lips * dark * [0.55, 0.12, 0.25][k]!); }
    if (even && (m.name === "face" || m.name === "skin")) { const w = even * (1 - smooth(lips, 0.1, 0.5)) * (1 - 0.6 * palm), lum = 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2], h = hue1.map((q, k) => q * gold[k]!), l = 0.3 * h[0]! + 0.6 * h[1]! + 0.1 * h[2]!; for (let k = 0; k < 3; k++) c[k] = mix(c[k]!, (h[k]! / l) * lum, w); }
    // The lids came painted, dark brown and red up to the brow: most of that goes. A few of a lid's triangles by the outer corner are the body's skin, not the face's.
    if (m.name === "face" || m.name === "skin") { const e = Math.abs(x - eyes[0]![0]!) < Math.abs(x - eyes[1]![0]!) ? eyes[0]! : eyes[1]!, d = Math.hypot(x - e[0]!, y - e[1]!, z - e[2]!) / e[3]!, in_ = 1 - smooth(d, 1.06, 1.25), w = Math.max(0.92 * in_ /* the lid's inner face shows in the fold at the corner */, 0.55 * (1 - smooth(d, 1.4, 2.3)) * smooth(z - e[2]!, -0.012, -0.002)), wet = 1 - smooth(d, 1.04, 1.10), to = (who.sex === "f" ? [0.40, 0.215, 0.155] : [0.31, 0.165, 0.115]).map((q, k) => mix(q, [0.36, 0.165, 0.135][k]!, wet)); if (w > 0) for (let k = 0; k < 3; k++) c[k] = Math.max(c[k]!, mix(c[k]!, to[k]! * by[k]!, w)); }
    if (m.name === "face") {
      const near = Math.hypot((Math.abs(x - mid) - apart * 1.32) / 0.024, (y - (ey - 0.040)) / 0.021), nose = Math.hypot((x - mid) / 0.017, (y - (ey - 0.046)) / 0.016), r = red * Math.max(1 - smooth(near, 0.2, 1.5), 0.8 * (1 - smooth(nose, 0.3, 1.3))) * (z > at.mouth[2] - 0.07 ? 1 : 0); c[0] *= 1 + 0.06 * r; c[1] *= 1 - 0.32 * r; c[2] *= 1 - 0.27 * r;
      // Skin thins and darkens under an eye with the years, and lips lose colour.
      const bag = Math.hypot((Math.abs(x - mid) - apart) / 0.019, (y - (ey - 0.0175)) / 0.0085), u = age * 0.17 * (1 - smooth(bag, 0.3, 1.4)); c[0] *= 1 - u; c[1] *= 1 - u * 1.15; c[2] *= 1 - u * 0.9; const pale = age * lips * 0.22; for (let k = 0; k < 3; k++) c[k] = mix(c[k]!, [0.33, 0.17, 0.125][k]! * by[k]!, pale);
      if (paint) { const w = paint * smooth(lips, 0.35, 0.75) * 0.92, l = 0.55 + 0.45 * Math.min(1, by[0]!); for (let k = 0; k < 3; k++) c[k] = mix(c[k]!, dyed[k]! * l, w); }
    }
    if (j >= 0 && roots[j * 2 + 1]) { /* Scalp in the shade of hair, thinning out at its edge. */ const w = smooth(roots[j * 2 + 1]!, 0.12, 1) ** 1.3 * 0.86; for (let k = 0; k < 3; k++) c[k] = mix(c[k]!, c[k]! * 0.12 + under[k]! * 0.5, w); }
    if (nails) { const w = nails[i]! * painted; if (w) for (let k = 0; k < 3; k++) c[k] = mix(c[k]!, nail[k]!, w); }
    for (let k = 0; k < 3; k++) T[o + k] = Math.round(Math.sqrt(Math.min(1, Math.max(0, c[k]!))) * 255); T[o + 3] = Math.round(beard * 255);
  }
}
/** How surely each vertex of the hands' skin is a nail: the last centimetre of a finger, on the back of it. */
const nailed = new WeakMap<object, Float32Array>();
function nailsOf(f: File<BodyHead>, m: BodyHead["meshes"][number]): Float32Array | null {
  if (m.name !== "skin") return null; let o = nailed.get(f); if (o) return o; o = new Float32Array(m.count); const P = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, N = f.at(Int8Array as never, f.head.normal, 1) as Int8Array;
  for (const h of handsOf(f)) for (const [v, j] of h.main) { if (j % 3 !== 2 || j > 14 || v < m.first || v >= m.first + m.count) continue; const tip = h.tip[(j - 2) / 3]!, a = h.joint[j]!, dx = tip.x - a.x, dy = tip.y - a.y, dz = tip.z - a.z, l = Math.hypot(dx, dy, dz) || 1, s = ((P[v * 3]! - tip.x) * dx + (P[v * 3 + 1]! - tip.y) * dy + (P[v * 3 + 2]! - tip.z) * dz) / l, H = h.hinge[j]!, D = [dx / l, dy / l, dz / l] as V3, back: V3 = [H.y * D[2] - H.z * D[1], H.z * D[0] - H.x * D[2], H.x * D[1] - H.y * D[0]], b = Math.hypot(...back) || 1, face = (N[v * 4]! * back[0] + N[v * 4 + 1]! * back[1] + N[v * 4 + 2]! * back[2]) / 127 / b; o[v - m.first] = smooth(s, -0.0125, -0.0105) * smooth(-face, 0.45, 0.7); }
  nailed.set(f, o); return o;
}
/** The hair's colour if it was changed, or null for whatever was picked for them. */
export function hairOf(f: Folk): V3 | null { const l = get(f, "hairlight"), r = part(f, "hairred"); if (!l && !r) return null; const c = along(HAIR, l ? (l - 1) / 99 : 0.45); return [c[0] * (1 + 0.45 * r), c[1] * (1 - 0.22 * r), c[2] * (1 - 0.45 * r)]; }
const hairUnder = (f: Folk): V3 => { const h = hairOf(f) ?? (f.sex === "f" ? [0.155, 0.082, 0.040] : [0.050, 0.030, 0.019]), g = part(f, "grey") * 0.6; return h.map((x) => mix(x, 0.16, g)) as V3; };
/** Teeth nearer one another in colour than the ones they came with: the gaps between them were as dark as slots. Gums stay. */
export function whiten(T: Uint8Array): void { for (let i = 0; i < T.length; i += 4) { const r = T[i]!, g = T[i + 1]!, b = T[i + 2]!, tooth = 1 - smooth(r / Math.max(1, g), 1.12, 1.35), w = tooth * 0.38 * smooth(r, 30, 90); /* Off-white, not a slab of white: the shade between them stays, only softer. */ T[i] = Math.round(mix(r, 184, w) * (1 - 0.07 * tooth)); T[i + 1] = Math.round(mix(g, 172, w) * (1 - 0.10 * tooth)); T[i + 2] = Math.round(mix(b, 150, w) * (1 - 0.17 * tooth)); } }
/** What the skin's shader is told of them. In the frame: engine/gpu/light.wgsl.ts. */
export function rows(f: Folk, at: Marks): Float32Array {
  const o = new Float32Array(FOLK_ROWS * 4), by = deeper(f), hair = hairOf(f) ?? (f.sex === "f" ? [0.155, 0.082, 0.040] : [0.050, 0.030, 0.019]), age = part(f, "age"), tone = part(f, "tone"), light = 2 ** (part(f, "irislight") * 0.9), k = f.sex === "f" ? 0 : 1;
  // At their marks the eyes are just the present two's: the row of colours is bent to pass through them.
  const own = [[0.120, 0.056, 0.022], [0.072, 0.092, 0.080]][k]!, m = [0.24, 0.6][k]!, here = along(IRIS, m), t = part(f, "iris"), w = Math.exp(-(((t - m) / 0.09) ** 2)), c = along(IRIS, t).map((x, i) => x * mix(1, own[i]! / here[i]!, w) * light);
  const bd = part(f, "browdark"), dark = bd > 0 ? 1 - 0.7 * bd : 1 - 1.4 * bd, grey = part(f, "grey");
  o.set([part(f, "freckles"), Math.min(1.3, Math.max(0, age * 1.05 + part(f, "lines") * 0.45)), Math.max(0, part(f, "stubble")), 1], 0); o.set([...c, tone], 4); o.set([dark, 0, 0, grey], 8); o.set([...hair.map((x, i) => mix(Math.min(0.05, x * 0.5), [0.16, 0.16, 0.16][i]!, grey * 0.8)), age], 12);
  const [e0, e1] = at.eyes as [number[], number[]], cx = (e0[0]! + e1[0]!) / 2, ey = (e0[1]! + e1[1]!) / 2; for (let i = 1; i < 5; i++) { const s = get(f, `mole${i}`); if (!s) continue; const y = get(f, `mole${i}y`) / 100; o.set([...at.spot(cx + (get(f, `mole${i}x`) / 100) * 0.062, y < 0 ? mix(at.mouth[1] + 0.012, at.mouth[1] - 0.035, -y) : mix(at.mouth[1] + 0.012, ey + 0.058, y)), 0.0007 + (s / 100) * 0.0019], 12 + i * 4); }
  o.set([...at.mouth, at.wide], 32); o.set([...by, part(f, "freckledark")], 36); return o;
}
