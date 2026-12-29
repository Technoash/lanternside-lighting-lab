// What moves in the middle of a face beyond its sixteen shapes: the wings of the nose, its tip, the cheeks, the chin and the
// throat, and one side a little more than the other. Each is a soft push round a place, worked out here for whoever's face
// it is; the card adds them to every point near by (PLAY_WGSL), skin and its slope together.
import type { BodyHead, File } from "../person.js";
type V3 = [number, number, number];
/** Pushes a person has, and rows of four in the frame: how uneven and whether any of this is on, then two a push. */
export const PUSHES = 8, PLAY_ROWS = 1 + 2 * PUSHES;
export const PLAY_WGSL = /* wgsl */ `
/** How much of shape j a place takes: one side of a face is never quite as quick as the other. */
fn uneven(j: u32, x: f32, who: u32) -> f32 { let u = F.play[who * ${PLAY_ROWS}u]; let s = clamp((x - F.eyes[who * 2u].x * 0.5 - F.eyes[who * 2u + 1u].x * 0.5) / 0.014, -1.0, 1.0); if (j == 1u || j == 5u || j == 8u || j == 13u) { return 1.0 + u.x * s; } if (j == 2u || j == 12u || j == 14u) { return 1.0 + u.y * s; } return 1.0; }
fn played(p0: vec3f, n0: ptr<function, vec3f>, who: u32) -> vec3f {
  let o = who * ${PLAY_ROWS}u; var p = p0; if (F.play[o].w < 0.5) { return p; }
  for (var i = 0u; i < ${PUSHES}u; i++) { let c = F.play[o + 1u + i * 2u]; let a = F.play[o + 2u + i * 2u].xyz; let q = (p0 - c.xyz) / c.w; let d = dot(q, q); if (d > 5.0) { continue; } let g = exp(-d) * (1.0 - d * 0.2) ; p += a * g; *n0 += q * (2.0 * g / c.w * dot(a, *n0)); }
  return p;
}`;
export interface Nose { tip: V3; wide: number }
const found = new WeakMap<object, { nose: Nose; /** Between the eyes. */ mid: V3 }>();
/** Where somebody's nose is, from the skin itself. */
export function noseOf(f: File<BodyHead>): { nose: Nose; mid: V3 } {
  let o = found.get(f); if (o) return o; const P = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, [a, b] = f.head.eyes as unknown as [number[], number[]], mid = [0, 1, 2].map((k) => (a[k]! + b[k]!) / 2) as V3, tip: V3 = [mid[0], mid[1] - 0.04, mid[2] + 0.03], skin = f.head.meshes.filter((m) => m.name === "face" || m.name === "skin"); let far = -9;
  for (const m of skin) for (let i = m.first; i < m.first + m.count; i++) { const x = P[i * 3]! - mid[0], y = P[i * 3 + 1]! - mid[1], z = P[i * 3 + 2]!; if (Math.abs(x) < 0.012 && y < -0.012 && y > -0.058 && z > far) { far = z; tip[0] = P[i * 3]!; tip[1] = P[i * 3 + 1]!; tip[2] = z; } }
  let wide = 0; for (const m of skin) for (let i = m.first; i < m.first + m.count; i++) { const y = P[i * 3 + 1]! - tip[1], z = P[i * 3 + 2]! - tip[2]; if (y > -0.009 && y < 0.004 && z < -0.012 && z > -0.019) { const x = Math.abs(P[i * 3]! - tip[0]); if (x < 0.026) wide = Math.max(wide, x); } }
  o = { nose: { tip, wide: wide || 0.015 }, mid }; found.set(f, o); return o;
}
/** How far each goes now, 0 to about 1. */
export interface Play { smileSide: number; browSide: number; flare: number; tip: number; cheek: [number, number]; chin: number; swallow: number; on: boolean }
/** The pushes, written where the frame keeps them. `mouth`: its middle, and half its width. */
export function push(f: File<BodyHead>, mouth: ArrayLike<number>, p: Play, out: Float32Array, o: number): void {
  out[o] = p.smileSide; out[o + 1] = p.browSide; out[o + 2] = 0; out[o + 3] = p.on ? 1 : 0; if (!p.on) return; const { nose: { tip, wide } } = noseOf(f), eyes = f.head.eyes; let k = o + 4;
  const put = (x: number, y: number, z: number, r: number, dx: number, dy: number, dz: number): void => { out[k] = x; out[k + 1] = y; out[k + 2] = z; out[k + 3] = r; out[k + 4] = dx; out[k + 5] = dy; out[k + 6] = dz; out[k + 7] = 0; k += 8; };
  for (const [i, e] of eyes.slice(0, 2).entries()) { const s = Math.sign(e[0] - tip[0]) || 1, c = p.cheek[i]!; put(tip[0] + s * wide, tip[1] - 0.002, tip[2] - 0.016, 0.0070, s * 0.0014 * p.flare, 0.0004 * p.flare, 0); put(e[0] + s * 0.004, e[1] - 0.029, e[2] + 0.012, 0.0165, s * 0.0008 * c, 0.0030 * c, 0.0026 * c); }
  put(tip[0], tip[1], tip[2], 0.0095, 0, -0.0013 * p.tip, -0.0003 * p.tip); put(mouth[0]!, mouth[1]! - 0.023, mouth[2]!, 0.0115, 0, 0.0014 * p.chin, 0.0010 * p.chin); put(mouth[0]!, mouth[1]! - 0.082, mouth[2]! - 0.050, 0.0170, 0, 0.0055 * p.swallow, 0.0016 * p.swallow); put(0, -9, 0, 1, 0, 0, 0);
}
