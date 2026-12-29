// Lift and drag of one piece of a wing, tail or fin from how the air meets it, before and past the stall.
//
// An aircraft is a dozen or two of these. Each meets the air its own way: a wing that drops meets it from further below and
// lifts more, a tail that swings is pushed back, the wing deeper in a slip stalls first. So damping, dihedral, spins and
// adverse yaw are not written down anywhere: they come out of where the pieces are.
import { clamp, DEG, ease, type V } from "./body.js";
export type Ctl = "elev" | "ail" | "rud" | "canard";
export interface Piece {
  name: string; /** A quarter of the way back along its chord. */ at: V; area: number; chord: number; /** Nose of the section, and its lifting side: one long each. */ fore: V; up: V;
  /** Of the whole wing it is part of. */ aspect: number; sweep: number; /** Angle it stops lifting at: up, and down. */ stall: number; under: number; /** How suddenly. */ sharp: number; /** Angle of no lift: a curved section lifts lying flat. */ zero: number; /** Its drag at rest; how evenly it lifts. */ rub: number; even: number;
  /** Moves with these, radians at full, toward its lifting side; `works` is how much a radian of it is worth against turning the whole piece. */ moves: Partial<Record<Ctl, number>>; works: number;
  /** Has flaps, slats, spoilers, by share. */ flap: number; slat: number; spoil: number; /** How much of the propeller's wind it stands in, and of the wing's downwash. */ blown: number; washed: number; /** Lift from the curl of air off a sharp swept edge. */ curl: number; /** Which side's gust it meets: -1 left, 0 middle, 1 right, 2 the tail. */ side: -1 | 0 | 1 | 2;
  /** Of the main wing, whose lift bends the air down. */ main: boolean;
  /** How much of it has let go, 0 to 1, a moment late. */ gone: number; /** For the instruments and the noise: its angle to the air. */ angle: number;
}
const plain = { sharp: 26, zero: 0, rub: 0.0085, even: 0.8, moves: {}, works: 0.5, flap: 0, slat: 0, spoil: 0, blown: 0, washed: 0, curl: 0, side: 0 as Piece["side"], main: false, gone: 0, angle: 0, under: -13 * DEG, stall: 15 * DEG };
export interface Plan { /** Quarter-chord at the root: height, and how far back. */ y: number; z: number; area: number; span: number; /** Tip chord over root chord. */ taper: number; /** Of the quarter-chord line, degrees. */ sweep: number; dihedral: number; /** Set on at, and twisted by the tip, degrees. */ set: number; twist: number; /** Half the body's width: no wing inside it. */ body: number }
/** A pair of wings, cut into three pieces a side: two that carry flaps, and one that carries the aileron. */
export function wings(name: string, p: Plan, rest: Partial<Piece>, tips: Partial<Piece> = {}): Piece[] {
  const out: Piece[] = [], root = (2 * p.area) / (p.span * (1 + p.taper)), half = p.span / 2, cuts = [p.body / half, 0.36, 0.68, 1]; let sum = 0;
  for (const side of [-1, 1] as const) for (let i = 0; i < 3; i++) { const a = cuts[i]!, b = cuts[i + 1]!, m = (a + b) / 2, chord = root * (1 - (1 - p.taper) * m), area = chord * (b - a) * half, s = m * half, g = p.dihedral * DEG, set = (p.set + p.twist * m) * DEG, x = side * s * Math.cos(g); sum += area;
    out.push({ ...plain, ...rest, name: `${name}${side < 0 ? "L" : "R"}${i}`, at: [x, p.y + s * Math.sin(g), p.z + s * Math.tan(p.sweep * DEG)], area, chord, fore: [0, Math.sin(set), -Math.cos(set)], up: [-side * Math.sin(g), Math.cos(g) * Math.cos(set), Math.sin(set)], aspect: (p.span * p.span) / p.area, sweep: p.sweep * DEG, side, ...(i === 2 ? { flap: 0, ...tips, moves: Object.fromEntries(Object.entries({ ...rest.moves, ...tips.moves }).map(([k, v]) => [k, k === "ail" ? -side * v! : v!])) } : { moves: rest.moves?.elev !== undefined || rest.moves?.canard !== undefined ? Object.fromEntries(Object.entries(rest.moves).map(([k, v]) => [k, k === "ail" ? -side * v! : v!])) : {} }) }); }
  // What lies inside the body lifts too, near enough: the pieces carry the whole area between them.
  for (const q of out) q.area *= p.area / sum; return out;
}
export const fin = (name: string, at: V, area: number, height: number, sweep: number, rest: Partial<Piece>, lean = 0): Piece => ({ ...plain, stall: 20 * DEG, under: -20 * DEG, name, at, area, chord: area / height, fore: [0, 0, -1], up: [Math.cos(lean * DEG), -Math.sin(lean * DEG), 0], aspect: (1.55 * height * height) / area /* the body under it is a wall, and works like more fin */, sweep: sweep * DEG, side: 2, ...rest });
export interface Meets { /** Through the air, own axes: middle of mass, and the gusts apart at the left, right and tail. */ v: V; w: V; gust: V[]; rho: number; mach: number; /** Extra wind from the propeller, and how it turns. */ blow: number; swirl: number; /** Angle the wing bends the air down by at the tail. */ wash: number; /** 0 on the ground to 1 clear of it: how free the air is to be pushed down. */ free: number; flaps: number; slats: number; spoil: number; ctl: Record<Ctl, number> }
/** Lift for each radian: a slender wing's, by the usual formula, up to the speed of sound; past it, what a thin wing gives there. */
export function slope(aspect: number, sweep: number, mach: number): number {
  const low = (m: number): number => { const b = 1 - m * m, k = Math.tan(sweep); return (2 * Math.PI * aspect) / (2 + Math.sqrt(4 + (aspect * aspect * (b + k * k)) / 0.94)); }; if (mach < 0.92) return low(mach); const fast = Math.min(low(0.92), (4 / Math.sqrt(Math.max(0.2, mach * mach - 1))) * (1 - 1 / (2 * aspect))); return low(0.92) + (fast - low(0.92)) * ease(0.92, 1.2, mach);
}
const F: V = [0, 0, 0];
/** One piece's push into `f` and `m`; answers its lift coefficient, attached or not. `able` gathers how much turning a full control gives. */
export function meet(p: Piece, a: Meets, a0: number, f: V, m: V, able: Record<Ctl, number>, dt: number): number {
  const r = p.at, w = a.w, g = a.gust[p.side + 1]!; let ux = a.v[0] - g[0] + w[1] * r[2] - w[2] * r[1], uy = a.v[1] - g[1] + w[2] * r[0] - w[0] * r[2], uz = a.v[2] - g[2] + w[0] * r[1] - w[1] * r[0];
  if (p.blown) { uz -= a.blow * p.blown; ux += a.swirl * p.blown * (r[1] >= 0 ? 1 : -1) * (p.up[0] > 0.5 ? 1 : 0); }
  const c = p.fore, n = p.up, on = ux * c[0] + uy * c[1] + uz * c[2]; let into = ux * n[0] + uy * n[1] + uz * n[2]; if (p.washed) into += a.wash * p.washed * Math.abs(on);
  const s2 = on * on + into * into; if (s2 < 0.01) return 0; const s = Math.sqrt(s2), q = 0.5 * a.rho * s2 * p.area; let turned = 0; const mv = p.moves; for (const k in mv) turned += a.ctl[k as Ctl] * mv[k as Ctl]!;
  // Pushed past the speed of sound, a hinged edge works on itself alone and not on the wing before it.
  const works = p.works * (1 - 0.45 * ease(0.92, 1.15, a.mach)), flap = p.flap * a.flaps, alpha = Math.atan2(-into, on), lift = turned * works, zero = p.zero - flap * 0.21, slat = p.slat * a.slats * 7 * DEG, hi = p.stall + slat - flap * 0.035 - Math.max(0, lift) * 0.4, lo = p.under - Math.min(0, lift) * 0.4; p.angle = alpha;
  const e1 = Math.exp(clamp(-p.sharp * (alpha - hi), -40, 40)), e2 = Math.exp(clamp(p.sharp * (alpha - lo), -40, 40)), held = 1 / ((1 + 1 / e1) * (1 + 1 / e2)); p.gone += (1 - held - p.gone) * Math.min(1, dt / Math.max(0.03, (6 * p.chord) / s)); const go = p.gone, near = 1 + 0.10 * (1 - a.free);
  let cl = a0 * near * (alpha - zero + lift), cd = p.rub + 0.35 * turned * turned * p.works + flap * flap * 0.055 + p.slat * a.slats * 0.006; const si = Math.sin(alpha), co = Math.cos(alpha); if (p.curl) cl += p.curl * si * Math.abs(si) * co * Math.abs(co) * (1 - go * 0.5);
  cl = cl * (1 - 0.68 * p.spoil * a.spoil); cd += p.spoil * a.spoil * 0.085; cd += (cl * cl * (0.25 + 0.75 * a.free)) / (Math.PI * p.aspect * p.even);
  // Let go of, it is a board across the wind.
  cl += (0.80 * Math.sin(2 * alpha) + 0.12 * lift - cl) * go; cd += (p.rub + 1.35 * si * si + 0.02 * Math.abs(turned) - cd) * go; const L = q * cl, D = q * cd, iu = on / s, iv = into / s;
  for (let k = 0; k < 3; k++) F[k] = L * (n[k]! * iu - c[k]! * iv) - D * (c[k]! * iu + n[k]! * iv); f[0] += F[0]; f[1] += F[1]; f[2] += F[2];
  // Flaps down pull the middle of the lift back, and past the speed of sound so does everything.
  const back = (flap * 0.12 + 0.16 * ease(0.95, 1.25, a.mach)) * p.chord, rz = r[2] + back; m[0] += r[1] * F[2] - rz * F[1]; m[1] += rz * F[0] - r[0] * F[2]; m[2] += r[0] * F[1] - r[1] * F[0];
  const each = q * a0 * works * (1 - 0.85 * go); for (const k in mv) { const d = each * mv[k as Ctl]!; if (k === "elev" || k === "canard") able[k as Ctl] += -rz * d * n[1]; else if (k === "rud") able.rud += rz * d * n[0]; else able.ail += r[0] * d * n[1]; } return cl;
}
