// The force's dog: a working shepherd, built on the town's own dogs (town/animals/fourlegs.ts) and moving as they do. It is
// broader and closer coupled than the town's shepherd, with a face and muscles of its own laid over the common ones.
import { joints, model, Q, type Build } from "../town/animals/fourlegs.js";
import type { Pet } from "../town/animals/pets.js";
import { headed, FACE, mask } from "../town/animals/shepherd.js";
import { PART, type Lump, type Model, type P3, type Paint } from "../town/animals/shape.js";
import { dress, keyOf, type Worn } from "./harness.js";
import { blend, ramp, shade, smooth, type RGB } from "../town/animals/tools.js";
export const PATROL: Build = { tall: 0.64, long: 0.83, chest: { wide: 0.375, deep: 0.425 }, tuck: 0.12, bone: 1.12, meat: 1.06, elbow: 0.505, neck: { long: 0.345, thick: 1.14, up: 0.79 }, ...FACE, tail: { long: 0.70, thick: 0.040, up: -1.15, curl: 1.0 }, coat: { back: 0.030, belly: 0.034, leg: 0.010, feather: 0.040, tail: 0.072, neck: 0.044, head: 0.0085, ear: 0.007, beard: 0 }, cat: false, tufts: 60000, wide: 0.07 };
/** What this one has beyond any dog: shoulders, forechest, thighs, stoppers and dewclaws. */
function sculpt(b: Build): Lump[] {
  const j = joints(b), h = b.tall, D = b.long * h, zc = D / 2, w = b.chest.wide * h * 0.5, c = b.coat, out: Lump[] = [], add = (bone: number, at: P3, r: P3, k: number, more: Partial<Lump> = {}): void => { out.push({ bone, group: 0, at, r, k, ...more }); };
  // Breastbone standing forward, the withers standing above the back, and the croup (the whole top line is let down behind in `bare`).
  add(Q.chest, [0, 0.665 * h, zc + 0.070 * h], [w * 0.52, 0.090 * h, 0.075 * h], 0.05 * h, { flow: [0, -1, 0.1], fur: c.neck }); add(Q.chest, [0, 0.893 * h, zc - 0.115 * h], [0.052 * h, 0.085 * h, 0.115 * h], 0.05 * h, { flow: [0, -0.3, -1], fur: c.back }); add(Q.pelvis, [0, 0.855 * h, -zc - 0.02 * h], [w * 0.66, 0.070 * h, 0.13 * h], 0.05 * h, { tilt: 0.42, flow: [0, -0.3, -1], fur: c.back });
  // The ruff: fuller under the jaw's corners and down the sides of the neck.
  for (const s of [1, -1]) { const n = j[Q.nape]!.at; add(Q.nape, [s * 0.050 * h, n[1] - 0.005 * h, n[2] + 0.015 * h], [0.062 * h, 0.105 * h, 0.075 * h], 0.05 * h, { flow: [s * 0.3, -0.8, -0.6], fur: c.neck }); }
  // Legs: a blade that shows, the point of the elbow, a tendon standing behind the wrist, the pad above it, a dewclaw.
  for (const [n, s] of [[0, 1], [1, -1]] as const) { const F = Q.fore + n * 5, g = 3 + n, el = j[F + 2]!.at, wr = j[F + 3]!.at, sh = j[F + 1]!.at, on = (bone: number, group: number, at: P3, r: P3, k: number, more: Partial<Lump> = {}): void => { out.push({ bone, group, at, r, k, fur: c.leg, flow: [0, -1, -0.3], ...more }); };
    on(F, g, [sh[0] + s * 0.010 * h, sh[1] + 0.10 * h, sh[2] - 0.055 * h], [0.040 * h, 0.125 * h, 0.060 * h], 0.05 * h, { tilt: -0.35, flow: [0, -0.8, -0.8], fur: c.back }); on(F + 1, g, [el[0], el[1] + 0.016 * h, el[2] - 0.024 * h], [0.021 * h, 0.030 * h, 0.022 * h], 0.022 * h); on(F + 2, g, [wr[0], wr[1], wr[2]], [0.0275 * h, 0.036 * h, 0.029 * h], 0.045 * h); on(F + 3, g, [wr[0], wr[1] - 0.030 * h, wr[2] - 0.026 * h], [0.009 * h, 0.011 * h, 0.010 * h], 0.012 * h, { part: PART.nose, fur: 0 }); on(F + 3, g, [wr[0] - s * 0.028 * h, wr[1] - 0.045 * h, wr[2] + 0.008 * h], [0.011 * h, 0.022 * h, 0.012 * h], 0.010 * h); out.push({ bone: F + 3, group: g, at: [wr[0] - s * 0.032 * h, wr[1] - 0.064 * h, wr[2] + 0.014 * h], b: [wr[0] - s * 0.030 * h, wr[1] - 0.080 * h, wr[2] + 0.022 * h], r: [0.0058 * h, 0.0022 * h, 1], k: 0.002 * h, part: PART.claw, fur: 0 });
    const B = Q.hind + n * 4, gb = 1 + n, st = j[B + 1]!.at, hk = j[B + 2]!.at; on(B, gb, [st[0] + s * 0.004 * h, st[1] + 0.10 * h, st[2] - 0.075 * h], [0.056 * h, 0.120 * h, 0.105 * h], 0.05 * h, { fur: c.back * 0.6 + c.feather * 0.3, flow: [0, -1, -0.45] }); on(B + 1, gb, [hk[0], hk[1] + 0.012 * h, hk[2] - 0.020 * h], [0.018 * h, 0.026 * h, 0.020 * h], 0.018 * h); }
  return out;
}
const TAN: RGB = [0.255, 0.138, 0.062], FAWN: RGB = [0.39, 0.270, 0.158], GREY: RGB = [0.155, 0.112, 0.074], BLACK: RGB = [0.016, 0.0135, 0.0125];
/** Dark sable: grey and tan under black tips, a black mask, tan legs with a dark line down the front of each. */
const sable: Paint = (() => { const b = PATROL, h = b.tall, D = b.long * h, hd = joints(b)[Q.head]!.at, H = b.head.long * h; return (x, y, z, nx, ny, nz, part, bone) => {
  const ear = bone >= Q.ear && bone < Q.tail; if (part === PART.nose) return [0.014, 0.0125, 0.0125]; if (part === PART.skin) return ear ? [0.135, 0.082, 0.068] : [0.020, 0.015, 0.0145]; if (part === PART.claw) return [0.032, 0.027, 0.024]; if (part === PART.tongue) return [0.46, 0.15, 0.15]; if (part === PART.eye) return [0.02, 0.02, 0.02];
  const up = y / h, along = z / D + 0.5, n = smooth(x * 14, y * 14, z * 14) - 0.5, fine = smooth(x * 70, y * 110, z * 40) - 0.5, tail = bone >= Q.tail && bone < Q.hind, leg = bone >= Q.hind ? ramp(0.60, 0.50, up) : 0, f = (z - hd[2]) / H, br = (y - hd[1]) / H, wd = Math.abs(x) / H;
  const saddle = up + 0.075 * n - 0.055 * ramp(0.65, 1.0, along) - 0.115 * ramp(0.86, 1.06, up) + 0.018 * Math.sin(along * 9), low = ramp(-0.35, -0.95, ny), trunk = blend(blend(blend(TAN, FAWN, 0.8 * low + 0.25 * ramp(0.62, 0.50, up)), GREY, 0.55 * ramp(0.52, 0.66, up)), BLACK, 0.92 * ramp(0.60, 0.80, saddle) + 0.10 * fine);
  const limb = blend(blend(TAN, FAWN, 0.35 * ramp(0.30, 0.05, up)), BLACK, 0.34 * ramp(0.35, 0.95, nz) * ramp(0.45, 0.30, up) + 0.45 * ramp(0.045, 0.02, up) + 0.10 * n); let c = blend(trunk, limb, leg);
  if (tail) c = blend(blend(TAN, GREY, 0.4), BLACK, 0.42 + 0.5 * ramp(-0.3, 0.6, ny) + 0.5 * ramp(0.36, 0.24, up));
  else if (ear) c = nz > 0.1 && wd < 0.5 ? blend(FAWN, GREY, 0.45) : blend(TAN, BLACK, 0.80);
  else if (bone === Q.head || bone === Q.jaw || bone === Q.nape) { const face = blend(blend(TAN, FAWN, 0.5 * ramp(0.00, -0.12, br) * ramp(0.46, 0.25, f)), BLACK, mask(f, br, wd, n, fine, b.eye)); c = blend(c, face, ramp(-0.02, 0.22, f + 0.45 * Math.max(0, -0.02 - br) + 0.10 * n)); }
  return shade(c, 0.92 + 0.22 * (fine + 0.5)); }; })();
const H = PATROL.head.long * PATROL.tall;
/** How far the top line falls from the withers to the root of the tail, as a share of its height. */
const FALL = 0.045;
/** The dog with nothing on. */
export function bare(): Model { const m = headed(PATROL, model(PATROL, [{ name: "sable", paint: sable }])), h = PATROL.tall, zc = (PATROL.long * h) / 2, down = (p: P3): P3 => [p[0], p[1] - FALL * h * Math.min(1, Math.max(0, (zc - 0.10 * h - p[2]) / (PATROL.long * h))) ** 1.2 * ramp(0.60 * h, 0.84 * h, p[1]), p[2]], lumps = [...m.lumps, ...sculpt(PATROL)].map((l) => (l.group === 0 && l.bone <= Q.chest ? { ...l, at: down(l.at), ...(l.b && { b: down(l.b) }) } : l)); return { ...m, lumps, cell: 0.0115 * h, fine: m.fine.map(([a, f, t, s]) => [a, f, t, a !== 0 && s === 0.0105 * H ? 0.0088 * H : s] as [number, number, number, number]), lods: [34000, 11000, 3600, 900] }; }
export function dressed(): { model: Model; worn: Worn } {
  const m = bare(), h = PATROL.tall, zc = (PATROL.long * h) / 2, j = joints(PATROL), a = j[Q.neck]!.at, b = j[Q.head]!.at, at = (t: number): P3 => [0, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], w = dress(m, { front: zc - 0.115, back: zc - 0.365, girth: zc - 0.205, hind: zc - 0.330, mid: 0.445, neck: at(0.60), run: [0, b[1] - a[1], b[2] - a[2]] });
  for (const k of ["pos", "nor", "skin", "weight", "flow", "fur", "part"] as const) for (const x of w.more[k]) m.more[k].push(x); const v0 = m.more.pos.length / 3 - w.more.pos.length / 3; for (const i of w.more.index) m.more.index.push(i + v0);
  const paint: Paint = (x, y, z, nx, ny, nz, part, bone) => (part >= PART.web ? w.tint.get(keyOf(x, y, z)) ?? [0.02, 0.02, 0.02] : sable(x, y, z, nx, ny, nz, part, bone)); return { worn: w, model: { ...m, coats: [{ name: "sable", paint }], worn: w.worn, lods: [34000 + w.more.index.length / 3, 15000, 4600, 1100] } };
}
export const patrol: Pet = { name: "patrol", build: PATROL, coats: 1, mass: 35, stroll: 1.35, top: 13, iris: [0.060, 0.026, 0.010], gloss: 0.55, banded: 0.8, lively: 0.35, bold: 1, voice: 270, model: () => dressed().model };
