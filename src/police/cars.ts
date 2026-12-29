// The police's cars as shapes: the town's own three bodies with their windows cut open, and a cabin, a cage and lamps put in
// them. Metres from the middle of the floor, x to the right, y up, nose toward -z; the driver sits on the right.
import * as THREE from "three";
import { add, Joint, type Part, traced, type V } from "../craft/build.js";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { along, BELT, type CarKind, EDGE, makeCar, RINGS, section, SHAPES } from "../town/car.js";
import { CLASS } from "../town/materials.js";
import { headAt } from "./force.js";
import { LENS, LINING } from "./police.wgsl.js";
/** What a cabin is made of. `ray`: how a ray sees it; null, and light goes through. */
export interface Stuff { colour: V; rough: number; more?: number; ray?: null }
export const STUFF: Record<string, Stuff> = {
  lining: { colour: [1, 1, 1], rough: 0.86, more: LINING, ray: null }, lens: { colour: [0.16, 0.17, 0.19], rough: 0.07, more: LENS }, mesh: { colour: [0.030, 0.031, 0.033], rough: 0.5, ray: null },
  dash: { colour: [0.030, 0.031, 0.034], rough: 0.82 }, soft: { colour: [0.052, 0.055, 0.060], rough: 0.9 }, seat: { colour: [0.036, 0.042, 0.050], rough: 0.92 }, bench: { colour: [0.085, 0.09, 0.095], rough: 0.45 }, floor: { colour: [0.030, 0.030, 0.031], rough: 0.95 }, black: { colour: [0.010, 0.010, 0.011], rough: 0.4 }, dark: { colour: [0.022, 0.022, 0.024], rough: 0.62 }, steel: { colour: [0.24, 0.24, 0.25], rough: 0.38 }, belt: { colour: [0.10, 0.10, 0.10], rough: 0.85 }, key: { colour: [0.30, 0.31, 0.31], rough: 0.6 }, coral: { colour: [0.55, 0.09, 0.05], rough: 0.5 },
};
export type Fit = "marked" | "unmarked";
export interface PoliceModel { kind: CarKind; fit: Fit; car: ReturnType<typeof makeCar>; cabin: Part[]; wheel: { parts: Part[]; at: V; lean: number }; screen: { at: V; half: [number, number]; lean: number; turn: number }; lens: Part[]; /** Where the two beams leave from. */ lamp: V; rays: { cabin: Traced; wheel: Traced; /** Dark, and then with the blue beam pointing each of eight ways. */ lens: Traced[] } }
export interface Traced { structure: Structure; quant: Quant }
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** Half the room there is between the sides at a height, `off` in from the skin. */
export function room(kind: CarKind, y: number, z: number, off = 0.05): number { const s = section(kind, z); for (let i = 0; i + 1 < s.length; i++) { const a = s[i]!, b = s[i + 1]!; if (y >= a[1] && y <= b[1] && b[1] > a[1]) return Math.max(0, lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])) - off); } return y < s[0]![1] ? s[0]![0] - off : 0; }
/** How high the roof is over a place. */
export function over(kind: CarKind, x: number, z: number): number { const s = section(kind, z); x = Math.abs(x); for (let i = s.length - 1; i > EDGE; i--) { const a = s[i]!, b = s[i - 1]!; if (x >= a[0] && x <= b[0]) return lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0] || 1)); } return s[EDGE]![1]; }
/** The skin again, `d` further in, from where each strip begins to where it ends. */
function within(kind: CarKind, d: number, from: number, to: number, z0: number, z1: number, put: (q: [V, V, V, V], j: number, u: [number, number], h: [number, number]) => void): void {
  const zs = RINGS.filter((z) => z > z0 && z < z1); zs.unshift(z0); zs.push(z1); const ring = (z: number): V[] => { const s = section(kind, z) as V[]; return s.map((p, i) => { const a = s[Math.max(0, i - 1)]!, b = s[Math.min(s.length - 1, i + 1)]!, x = b[1] - a[1], y = a[0] - b[0], l = Math.hypot(x, y) || 1; return [Math.max(0, p[0] - (x / l) * d), p[1] - (y / l) * d, z] as V; }); }, high = (z: number): number => { const s = section(kind, z); return Math.hypot(s[EDGE]![0] - s[BELT]![0], s[EDGE]![1] - s[BELT]![1]); };
  for (let i = 0; i + 1 < zs.length; i++) { const a = ring(zs[i]!), b = ring(zs[i + 1]!); for (let j = from; j < to; j++) put([a[j]!, b[j]!, b[j + 1]!, a[j + 1]!], j, [(j - BELT) / (EDGE - BELT), (j + 1 - BELT) / (EDGE - BELT)], [high(zs[i]!), high(zs[i + 1]!)]); }
}
const flip = (p: V): V => [-p[0], p[1], p[2]];
function seat(j: Joint, x: number, y: number, z: number): void {
  j.pebble("seat", [x, y, z - 0.01], [0.245, 0.080, 0.265], 28, 0.42); j.pebble("seat", [x, y + 0.03, z - 0.03], [0.15, 0.062, 0.20], 24, 0.6); for (const s of [-1, 1]) { j.pebble("soft", [x + s * 0.212, y + 0.045, z - 0.01], [0.042, 0.052, 0.235], 16, 0.7); }
  // The back: rings from its foot to its shoulders, each a rounded slab that leans, wider at the ribs and drawn in at the top.
  const slab = (up: number, wide: number, thick: number): V[] => Array.from({ length: 24 }, (_, i): V => { const a = (i / 24) * Math.PI * 2, q = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.5, c = Math.cos(a), f = Math.sin(a); return [x + q(c) * wide, y + up, z + 0.235 + up * 0.17 + q(f) * thick - (f < 0 ? 0.030 * Math.abs(q(c)) ** 6 : 0)]; });
  j.loft([[-0.02, 0.17, 0.045], [0.02, 0.20, 0.062], [0.16, 0.222, 0.066], [0.36, 0.235, 0.064], [0.50, 0.225, 0.058], [0.585, 0.185, 0.046], [0.615, 0.13, 0.026]].map(([u, w, t]) => slab(u!, w!, t!)), "seat", { caps: [true, true] }); j.pebble("soft", [x, y + 0.745, z + 0.350], [0.130, 0.088, 0.048], 24, 0.75); for (const s of [-1, 1]) j.tube("steel", [x + s * 0.05, y + 0.59, z + 0.335], [x + s * 0.05, y + 0.70, z + 0.350], 0.006, 8); j.box("dark", [x, y - 0.13, z + 0.02], [0.19, 0.07, 0.22]);
}
/** The bar on the roof: lamps all round under one clear lens, on a dark tray with a lid. */
function bar(j: Joint, kind: CarKind, y: number, z: number, wide: number): void {
  const prof = (k: number): [number, number][] => { const out: [number, number][] = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + 0.196, q = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.42; out.push([q(Math.cos(a)) * 0.140 * k, q(Math.sin(a)) * 0.030]); } return out; }, xs = [-1, -0.985, -0.93, -0.80, -0.5, -0.11, 0.11, 0.5, 0.80, 0.93, 0.985, 1], k = [0.52, 0.66, 0.86, 1, 1, 1, 1, 1, 1, 0.86, 0.66, 0.52];
  j.loft(xs.map((x, i) => prof(k[i]!).map(([a, b]): V => [x * wide, y + 0.043 + b, z + a])), (i) => (i === 5 ? "dark" : "lens"), { caps: [true, true], cap: "lens" });
  for (const [h, t, s] of [[0.012, 0.012, 1.005], [0.078, 0.007, 0.97]] as const) j.loft(xs.map((x, i) => prof(k[i]! * s).map(([a, b]): V => [x * wide * s, y + h + (b / 0.030) * t, z + a])), "dark", { caps: [true, true] }); for (const s of [-1, 1]) { const x = s * wide * 0.72, foot = Math.min(over(kind, Math.abs(x) + 0.045, z - 0.05), over(kind, Math.abs(x) + 0.045, z + 0.05)) - 0.003; j.box("dark", [x, (y + 0.004 + foot) / 2, z], [0.045, (y + 0.004 - foot) / 2, 0.05]); }
}
function cabin(kind: CarKind, fit: Fit): Omit<PoliceModel, "car" | "rays" | "kind" | "fit"> {
  const S = SHAPES[kind], j = new Joint("cabin"), lit = new Joint("lens"), low = along(S.floor, 0), belt = (z: number): number => along(S.belt, z), top = (z: number): number => along(S.top, z), sy = low + (kind === "tall" ? 0.31 : 0.245);
  // The skin from inside, its windows where the outside has them.
  within(kind, 0.014, BELT, EDGE, -1.02, S.glass[3] + 0.03, (q, _, u, h) => { const t: [V, V, V, V] = [[u[0], h[0], 0.2], [u[0], h[1], 0.2], [u[1], h[1], 0.2], [u[1], h[0], 0.2]]; j.quad("lining", q[0], q[1], q[2], q[3], t); j.quad("lining", flip(q[3]), flip(q[2]), flip(q[1]), flip(q[0]), [t[3], t[2], t[1], t[0]]); });
  within(kind, 0.014, EDGE, 19, -1.02, S.glass[3] + 0.03, (q) => { const t: V = [1, 1, 0.55]; j.quad("lining", q[0], q[1], q[2], q[3], [t, t, t, t]); j.quad("lining", flip(q[3]), flip(q[2]), flip(q[1]), flip(q[0]), [t, t, t, t]); });
  within(kind, 0.05, 0, BELT, -0.98, 1.12, (q) => { const t: V = [1, 1, 0.9]; j.quad("lining", q[0], q[1], q[2], q[3], [t, t, t, t]); j.quad("lining", flip(q[3]), flip(q[2]), flip(q[1]), flip(q[0]), [t, t, t, t]); });
  j.box("floor", [0, low + 0.04, 0.06], [0.77, 0.012, 1.04]); j.box("dark", [0, low + 0.14, -0.05], [0.10, 0.11, 0.62]); for (const x of [-0.37, 0.37]) seat(j, x, sy, 0);
  // Behind the cage: one hard moulded bench, that can be hosed down.
  j.box("bench", [0, sy - 0.03, 0.80], [0.60, 0.055, 0.22], 0.09); j.box("bench", [0, sy + 0.25, 1.040], [0.60, 0.27, 0.045], 0.20); for (const x of [-0.30, 0.30]) { j.pebble("bench", [x, sy + 0.02, 0.79], [0.20, 0.035, 0.19], 12, 0.7); for (const s of [-1, 1]) j.box("belt", [x + s * 0.12, sy + 0.30, 0.992], [0.022, 0.26, 0.004], 0.20); }
  { const y = belt(1.2) - 0.035, w = room(kind, y, 1.35, 0.03); j.box("soft", [0, y, 1.42], [w, 0.012, 0.36]); j.box("dark", [0, (y + low) / 2, 1.10], [Math.min(room(kind, y - 0.1, 1.1), room(kind, low + 0.02, 1.1)) - 0.04, (y - low) / 2, 0.012]); }
  // The dashboard: one shape from side to side, a hood over the dials.
  { const b = belt(-0.8), w = room(kind, b - 0.04, -0.8, 0.02), front = top(-0.97) - 0.045, line: [number, number][] = [[-1.0, front], [-0.84, Math.min(front + 0.05, b + 0.035)], [-0.68, b + 0.030], [-0.60, b - 0.005], [-0.585, b - 0.05], [-0.635, b - 0.17], [-0.70, b - 0.27], [-0.80, b - 0.40], [-1.0, b - 0.42]]; j.loft([-1, -0.96, 0.96, 1].map((x, i) => line.map(([z, y]): V => [x * Math.min(w, room(kind, y, z, 0.02)), y - (i % 3 ? 0 : 0.012), z])), "dash", { caps: [true, true] });
    j.pebble("dash", [0.37, b + 0.045, -0.66], [0.17, 0.05, 0.10], 16, 0.7); j.box("black", [0.37, b + 0.030, -0.566], [0.14, 0.036, 0.006], 0.25); j.box("dark", [0, b - 0.16, -0.60], [0.125, 0.12, 0.035], 0.22); for (let i = 0; i < 4; i++) j.box("key", [-0.075 + i * 0.05, b - 0.215, -0.566], [0.017, 0.010, 0.006], 0.22);
    // The radio, its handset on a hook and the lead that hangs from it.
    j.box("black", [0, b - 0.135, -0.563], [0.092, 0.030, 0.012], 0.22); for (const x of [-0.07, 0.07]) j.turn("key", [x, b - 0.135, -0.556], [0, 0.2, 1], [[0, 0.011], [0.018, 0.010], [0.020, 0.002]], 12); j.box("dark", [-0.155, b - 0.10, -0.555], [0.028, 0.042, 0.016], 0.1); j.pebble("black", [-0.155, b - 0.085, -0.538], [0.018, 0.018, 0.005], 10); let was: V = [-0.155, b - 0.142, -0.552]; for (let i = 1; i <= 44; i++) { const t = i / 44, a = i * 1.25, p: V = [lerp(-0.155, -0.03, t) + Math.cos(a) * 0.008, b - 0.142 - 0.10 * Math.sin(Math.PI * t) + 0.03 * t, -0.552 + Math.sin(a) * 0.008]; j.tube("black", was, p, 0.0022, 4); was = p; } }
  // The cage: a frame to the roof, sheet to the shoulder and mesh above it.
  { const z = 0.485, y0 = low + 0.10, mid = belt(z) - 0.10, y1 = top(z) - 0.045, w = (y: number): number => room(kind, y, z, 0.055), rows = Array.from({ length: 9 }, (_, i) => lerp(mid, y1, i / 8)); for (const s of [-1, 1]) { for (let i = 0; i + 1 < rows.length; i++) j.tube("dark", [s * w(rows[i]!), rows[i]!, z], [s * w(rows[i + 1]!), rows[i + 1]!, z], 0.013, 7); j.tube("dark", [s * w(y0 + 0.05), y0, z], [s * w(mid), mid, z], 0.013, 7); } for (const y of [mid, y1]) j.tube("dark", [-w(y), y, z], [w(y), y, z], 0.013, 7); j.tube("dark", [0, y0, z], [0, y1, z], 0.012, 7);
    const sheet = [y0, y0 + 0.2, mid - 0.15, mid].map((y): V[] => [[-w(y), y, z - 0.004], [w(y), y, z - 0.004], [w(y), y, z + 0.004], [-w(y), y, z + 0.004]]); j.loft(sheet, "bench", { caps: [true, true] }); for (let y = mid + 0.045; y < y1 - 0.02; y += 0.045) j.tube("mesh", [-w(y), y, z], [w(y), y, z], 0.0022, 4); for (let x = -w(mid) + 0.045; x < w(mid); x += 0.045) { let t = mid; while (t + 0.01 < y1 && w(t + 0.01) > Math.abs(x)) t += 0.01; if (t > mid + 0.02) j.tube("mesh", [x, mid, z], [x, t, z], 0.0022, 4); } }
  { const m: V = [0, top(-0.18) - 0.075, -0.20]; j.pebble("black", m, [0.115, 0.032, 0.014], 14, 0.7); j.tube("dark", add(m, [0, 0.02, -0.01]), [0, top(-0.15) - 0.02, -0.18], 0.008, 6); }
  // A clip between the seats for papers, a torch and a flask: somebody works in here.
  j.box("key", [0.0, low + 0.262, -0.02], [0.075, 0.006, 0.11]); j.tube("black", [0.07, low + 0.285, 0.12], [0.07, low + 0.285, 0.33], 0.018, 10); j.tube("coral", [-0.045, low + 0.25, 0.22], [-0.045, low + 0.41, 0.22], 0.034, 12);
  const wheelAt: V = [0.37, belt(-0.6) + 0.015, -0.42], turned = new Joint("steering", wheelAt), lean = 0.42; turned.turn("black", wheelAt, [0, 0, 1], Array.from({ length: 11 }, (_, i): [number, number] => { const a = (-i / 10) * Math.PI * 2; return [Math.sin(a) * 0.014, 0.178 + Math.cos(a) * 0.014]; }), 30); turned.pebble("dash", add(wheelAt, [0, 0, -0.01]), [0.062, 0.055, 0.022], 14, 0.7); for (const [x, y] of [[-1, 0.12], [1, 0.12], [0, -1]] as const) turned.box("dash", add(wheelAt, [x * 0.11, y * 0.11, -0.006]), x ? [0.065, 0.013, 0.007] : [0.015, 0.06, 0.007]); j.tube("dark", add(wheelAt, [0, -0.01, -0.02]), add(wheelAt, [0, -0.10, -0.24]), 0.03, 8);
  // The screen by the driver, on an arm, with its keys below.
  const screen = { at: [0.075, belt(-0.6) + 0.085, -0.525] as V, half: [0.128, 0.082] as [number, number], lean: 0.20, turn: 0.30 }; j.tube("dark", [0.06, belt(-0.6) - 0.05, -0.60], add(screen.at, [0, -0.01, -0.03]), 0.014, 7);
  // Lamps: the bar, or where nobody looks for them; and in the grille on every one.
  const nose = 0.585 + (kind === "tall" ? 0.13 : 0); for (const s of [-1, 1]) { lit.box("lens", [s * 0.20, nose, -2.226], [0.062, 0.013, 0.012]); j.box("black", [s * 0.20, nose, -2.219], [0.070, 0.020, 0.012]); } let lamp: V = [0, nose + 0.05, -2.45];
  if (fit === "marked") { const z = kind === "saloon" ? 0.12 : 0.05, y = top(z) + 0.030; bar(lit, kind, y, z, kind === "tall" ? 0.60 : 0.55); lamp = [0, y + 0.045, z]; for (const [x, l] of [[-0.22, 0.34], [0.26, 0.22]] as const) { const Z = S.glass[2] - 0.10; j.tube("black", [x, top(Z) - 0.01, Z], [x, top(Z) + l, Z + l * 0.34], 0.0035, 6, 0.002); j.pebble("black", [x, top(Z) + 0.004, Z], [0.022, 0.012, 0.03], 10); } }
  else { lit.box("lens", [-0.30, top(-0.20) - 0.072, -0.235], [0.16, 0.013, 0.010]); lit.box("lens", [0.30, top(-0.20) - 0.072, -0.235], [0.16, 0.013, 0.010]); lit.box("lens", [0, belt(1.2) + 0.010, S.glass[3] - 0.17], [0.30, 0.014, 0.010]); }
  return { cabin: [...j.parts(), ...lit.parts().filter((p) => p.mat !== "lens")], lens: lit.parts().filter((p) => p.mat === "lens"), wheel: { parts: turned.parts(), at: wheelAt, lean }, screen, lamp };
}
/** The lamps as rays see them. `beam`: where the blue one points, or null for dark. */
function lensRays(parts: Part[], beam: number | null): Traced {
  const pos: number[] = [], data: number[] = []; for (const p of parts) { const a = p.geometry.getAttribute("position").array; for (let i = 0; i < a.length; i += 9) { const v = (k: number): V => [a[i + k * 3]!, a[i + k * 3 + 1]!, a[i + k * 3 + 2]!], A = v(0), B = v(1), C = v(2), u: V = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w: V = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], x = u[1] * w[2] - u[2] * w[1], z = u[0] * w[1] - u[1] * w[0], facing = Math.atan2(-x, -z), blue = beam === null ? 0 : headAt(facing, beam), red = beam === null ? 0 : headAt(facing, beam + Math.PI); pos.push(...A, ...B, ...C); data.push(pack565(0.16, 0.17, 0.19), blue || red ? CLASS.glow : CLASS.plain, blue ? (255 << 8) | 3 : 3); } }
  const box = new THREE.Box3().setFromArray(pos), size = box.getSize(new THREE.Vector3()).toArray(), quant: Quant = { min: box.min.toArray(), size }, n = pos.length / 3; return { structure: buildStructure({ positions: Uint16Array.from(pos, (v, i) => Math.round(((v - quant.min[i % 3]!) / size[i % 3]!) * 65535)), stride: 3, index: Uint32Array.from({ length: n }, (_, i) => i), attributes: Uint16Array.from(data) }, quant).structure, quant };
}
export function makePolice(kind: CarKind, fit: Fit): PoliceModel {
  const c = cabin(kind, fit), tone = (mat: string): V | null => { const s = STUFF[mat]!; return s.ray === null ? null : s.colour; };
  return { kind, fit, car: makeCar(kind, true), ...c, rays: { cabin: traced(c.cabin, tone)!, wheel: traced(c.wheel.parts, tone)!, lens: [null, 0, 1, 2, 3, 4, 5, 6, 7].map((k) => lensRays(c.lens, k === null ? null : (k / 8) * Math.PI * 2)) } };
}
