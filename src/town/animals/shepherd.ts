// A shepherd's head, for the town's own and for the force's: a wedge from every side, where the common one (fourlegs.ts) is a ball
// with a muzzle on it. The numbers are the breed's published ones (FORM), and scripts/dogform.ts measures the head against them.
import { joints, Q, type Build } from "./fourlegs.js";
import { flap, loose, PART, type Loose, type Lump, type Model, type P3 } from "./shape.js";
import { ramp } from "./tools.js";
/** From the breed's standard: head 40% of the height at the withers, skull and muzzle half each, the skull as wide as it is long and
 * narrowing to the nose, forehead and bridge close to parallel with a slope between them; chest 45 to 48% of the height, trunk 10 to 17%
 * longer than high, neck about 45 degrees, croup about 23. Where the standard says only "wedge", "deep" or "slightly", the figure is ours. */
export const FORM = { head: 0.40, skull: 0.50, wide: 0.50, chest: [0.45, 0.48], trunk: [1.10, 1.17], neck: 45, croup: 23, /** Ours, in shares of the head: how deep the muzzle is at its root and near its end, how wide the head is at the cheekbones, eyes, root and end of the muzzle. */ deep: [0.29, 0.19], across: { cheeks: 0.46, eyes: 0.34, root: 0.27, tip: 0.18 }, /** Degrees between the two top lines, at most. */ lines: 12 } as const;
/** Eyes and ears as this head carries them; the rest of a head's measurements are not asked for. */
export const FACE: Pick<Build, "head" | "muzzle" | "eye" | "ear"> = { head: { long: 0.405, wide: 0.47, stop: 0.3, dome: 0 }, muzzle: { long: 0.50, wide: 0.115, deep: 0.140, lips: 0.1 }, eye: { size: 0.039, apart: 0.122, ahead: 0.432, up: 0.080, out: 0.56 }, ear: { kind: "prick", long: 0.38, wide: 0.188 } };
/** Every lump of the head, in shares of its length from the joint behind the skull. */
export function headLumps(b: Build): Lump[] {
  const o = joints(b)[Q.head]!.at, H = b.head.long * b.tall, out: Lump[] = [], p = (x: number, y: number, z: number): P3 => [x * H, o[1] + y * H, o[2] + z * H], fur = b.coat.head, soft = 0.055 * H, back: P3 = [0, 0.2, -1];
  const egg = (at: P3, r: P3, k = soft, more: Partial<Lump> = {}): void => { out.push({ bone: Q.head, group: 0, at: p(...at), r: [r[0] * H, r[1] * H, r[2] * H], k, flow: back, fur, ...more }); }, cone = (at: P3, to: P3, ra: number, rb: number, wide: number, k: number, more: Partial<Lump> = {}): void => { out.push({ bone: Q.head, group: 0, at: p(...at), b: p(...to), r: [ra * H, rb * H, wide], k, flow: back, fur, ...more }); };
  // The skull: widest between the ears, its top nearly flat and falling a little to the brow.
  egg([0, 0.030, 0.190], [0.215, 0.175, 0.250]); egg([0, 0.076, 0.325], [0.158, 0.118, 0.165]); egg([0, 0.060, 0.020], [0.130, 0.120, 0.120], soft, { fur: fur * 1.6 }); egg([0, 0.090, 0.485], [0.070, 0.050, 0.125]);
  // The muzzle: one deep wedge, its bridge straight, closing on the nose; it grows out from under the eyes and has no root to be seen.
  cone([0, 0.002, 0.520], [0, 0.006, 0.895], 0.121, 0.082, 0.88, 0.06 * H); egg([0, 0.078, 0.690], [0.052, 0.030, 0.250], 0.05 * H);
  for (const s of [1, -1]) {
    egg([s * 0.172, -0.012, 0.300], [0.052, 0.070, 0.155], soft, { yaw: -0.26 * s, flow: [s * 0.35, -0.25, -1] }); /* The corner of the lips: it lies over the jaw, so that the mouth ends in a fold and not in a hole. */ egg([s * 0.066, -0.092, 0.470], [0.040, 0.058, 0.130], 0.045 * H, { flow: [s * 0.3, -0.5, -1] }); egg([s * 0.134, -0.080, 0.215], [0.076, 0.108, 0.135], soft, { flow: [s * 0.3, -0.4, -1], fur: fur * 1.5 });
    egg([s * 0.082, -0.020, 0.525], [0.050, 0.082, 0.130], 0.06 * H, { yaw: -0.16 * s }); egg([s * 0.045, -0.062, 0.700], [0.034, 0.054, 0.200], 0.035 * H, { flow: [s * 0.2, -0.6, -0.8] }); egg([s * 0.088, 0.128, 0.408], [0.050, 0.028, 0.066], 0.05 * H, { yaw: b.eye.out * s * 0.6 }); egg([s * 0.105, 0.105, 0.130], [0.075, 0.070, 0.085], soft, { flow: [s * 0.3, 0.8, -0.4] });
  }
  // The nose is the end of the muzzle and not a thing put on it: two thirds of it lie inside.
  egg([0, 0.040, 0.946], [0.050, 0.038, 0.040], 0.026 * H, { part: PART.nose, flow: [0, 0, -1], fur: 0 }); for (const s of [1, -1]) { egg([s * 0.026, 0.036, 0.984], [0.013, 0.0105, 0.018], 0.004 * H, { cut: true, part: PART.nose }); egg([s * 0.043, 0.026, 0.968], [0.012, 0.0045, 0.018], 0.003 * H, { cut: true, part: PART.nose }); } egg([0, -0.024, 0.980], [0.0035, 0.040, 0.030], 0.004 * H, { cut: true, part: PART.nose });
  // Throat, and the mouth cut from under the muzzle: a line that runs back to below the eye.
  egg([0, -0.105, 0.190], [0.125, 0.095, 0.200], 0.08 * H, { flow: [0, -0.5, -1], fur: fur * 1.8 }); egg([0, -0.208, 0.830], [0.240, 0.090, 0.330], 0.010 * H, { cut: true, part: PART.skin });
  // The jaw is firm: nearly as wide as what it closes on, with a chin.
  const jaw = { bone: Q.jaw, group: 5, flow: [0, -0.25, -1] as P3 }; cone([0, -0.128, 0.270], [0, -0.112, 0.845], 0.066, 0.043, 1.40, 0.03 * H, jaw); egg([0, -0.108, 0.866], [0.050, 0.040, 0.046], 0.025 * H, jaw); egg([0, -0.030, 0.720], [0.066, 0.040, 0.230], 0.008 * H, { ...jaw, cut: true, part: PART.skin });
  // Eyes: the ball sits deep, under a brow, and the lids open as an almond that stands up at its outer end.
  for (const s of [1, -1]) { const { size: r, out: turn } = b.eye, at: P3 = [s * b.eye.apart, b.eye.up, b.eye.ahead], a = turn * s, ax = Math.cos(a), az = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a); egg(at, [r * 1.30, r * 1.05, r * 1.06], 0.045 * H, { yaw: a }); for (const [on, up, w, h] of [[0, 0, 0.86, 0.52], [0.62, 0.20, 0.48, 0.24], [-0.62, -0.18, 0.46, 0.22]] as const) { const x = s * on * r; egg([at[0] + ax * x + fx * r, at[1] + (up + 0.04) * r, at[2] + az * x + fz * r], [w * r, h * r, 0.72 * r], 0.0035 * H, { cut: true, part: PART.skin, yaw: a }); } }
  return out;
}
/** Its ears: a leaf rolled into a cup, widest a third of the way up, thick and firm where it leaves the skull and turned forward. */
export function pricked(b: Build, more: Loose): Loose {
  const hd = joints(b)[Q.head]!.at, H = b.head.long * b.tall, o = loose(), of = (i: number): boolean => [0, 1].some((k) => more.skin[i * 4 + k]! >= Q.ear && more.skin[i * 4 + k]! < Q.tail), n = more.pos.length / 3, now = new Int32Array(n).fill(-1);
  for (let i = 0; i < n; i++) if (!of(i)) { now[i] = o.pos.length / 3; for (const k of ["pos", "nor", "flow"] as const) o[k].push(...more[k].slice(i * 3, i * 3 + 3)); for (const k of ["skin", "weight"] as const) o[k].push(...more[k].slice(i * 4, i * 4 + 4)); o.fur.push(more.fur[i]!); o.part.push(more.part[i]!); } for (let t = 0; t < more.index.length; t += 3) if (now[more.index[t]!]! >= 0) o.index.push(now[more.index[t]!]!, now[more.index[t + 1]!]!, now[more.index[t + 2]!]!);
  const L = b.ear.long * H, half = b.ear.wide * H * 0.74, R = 22, A = 18; for (const s of [1, -1]) { const bone = Q.ear + (s > 0 ? 0 : 2), wide = (t: number): number => half * (0.62 + 0.38 * Math.sin(Math.min(1, t / 0.30) * Math.PI / 2)) * Math.max(0, 1 - Math.max(0, (t - 0.30) / 0.70) ** 1.7) ** 0.85, foot: P3 = [s * 0.128 * H, hd[1] + 0.090 * H, hd[2] + 0.150 * H], v0 = o.pos.length / 3;
    const at = (t: number, u: number): P3 => { const w = wide(t), roll = 1.35 - 0.95 * t, r = w / Math.sin(roll), a = u * roll, x = r * Math.sin(a), z = -r * (Math.cos(a) - Math.cos(roll)), y = L * (1.12 * t - 0.02) - 0.03 * H * u * u * (1 - t), c = Math.cos(0.36), q = Math.sin(0.36); return [foot[0] + s * (x * c + z * q + 0.16 * L * t + 0.02 * L * Math.sin(t * 3)), foot[1] + y, foot[2] - x * q + z * c + 0.04 * L * t]; };
    flap(o, R, A, 0.019 * H, s > 0 ? at : (t, u) => at(t, -u), (t) => [t < 0.12 ? Q.head : bone, t < 0.12 ? bone : bone + 1, t < 0.12 ? ramp(0, 0.12, t) : ramp(0.2, 0.75, t)], PART.fur, PART.skin, b.coat.ear, [0, 1, -0.25]);
    // Hair grows inside too, over the edges and thickest at the foot, so that only a tongue of skin shows.
    for (let q = 0; q < 2; q++) for (let r = 0; r <= R; r++) for (let i = 0; i <= A; i++) { const k = v0 + (q * (R + 1) + r) * (A + 1) + i, u = Math.abs((i / A) * 2 - 1), t = r / R; if (o.part[k] === PART.skin && u > 0.62 * Math.min(1, Math.max(0, (t - 0.16) / 0.30)) ** 0.6) { o.part[k] = PART.fur; o.fur[k] = 0.016 * (1 - 0.6 * t); } } }
  return o;
}
/** The common body with this head in place of its own. */
export function headed(b: Build, m: Model): Model { return { ...m, lumps: [...m.lumps.filter((l) => l.bone !== Q.head && l.bone !== Q.jaw), ...headLumps(b)], more: pricked(b, m.more) }; }
/** How dark a shepherd's face is, 0 to 1, by where on it: `f` from behind the skull to the nose, `up` and `wide` in shares of the head. `n`, `fine`: broad and fine noise, -0.5 to 0.5.
 * The mask is black at nose and lips, runs up the bridge and between the eyes, and frays into the forehead with lighter hairs all through it. */
export function mask(f: number, up: number, wide: number, n: number, fine: number, eye: Build["eye"]): number {
  const bridge = ramp(0.15, 0.00, wide + 0.05 * n) * ramp(0.02, 0.07, up), front = ramp(0.50, 0.74, f + 0.10 * n - 0.55 * Math.max(0, wide - 0.07) + 0.10 * bridge), brow = 0.85 * bridge * ramp(0.10, 0.52, f + 0.20 * n) + 0.42 * ramp(0.10, 0.17, up + 0.05 * n) * ramp(0.14, 0.34, f), rim = ramp(0.085, 0.030, Math.hypot(wide - eye.apart - 0.012, (up - eye.up) * 1.25, (f - eye.ahead - 0.015) * 0.75)), lip = 0.92 * ramp(0.028, 0.010, Math.abs(up + 0.108)) * ramp(0.44, 0.56, f), spot = 0.35 * ramp(0.030, 0.012, Math.hypot(wide - 0.075, up - 0.145, (f - 0.40) * 0.7));
  const most = Math.max(front, brow - spot, 0.95 * rim, lip); return Math.min(0.97, Math.max(0, most - 0.55 * ramp(0.16, 0.42, fine) * ramp(0.99, 0.55, most) * ramp(0.05, 0.3, most))); }
