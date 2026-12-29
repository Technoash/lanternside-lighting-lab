// The lead of the force's dog: flat web with a sprung clip at the dog's end and a padded loop at the other, drawn over the same
// string of links as the town's leads (town/animals/tack.ts), and longer.
import { loose, PART, type Loose, type P3 } from "../town/animals/shape.js"; import type { Kind } from "../town/animals/kinds.js";
import { Piece, ring, type P3 as Q3 } from "../arms/kit.js"; import { FORCE, type RGB } from "./force.js";
/** Metres from clip to hand, and the links it hangs in: as many as Lead has. */ export const LONG = 1.15, LINKS = 24;
const FIRST = 0.2, STEP = LONG / (LINKS - 1), END = FIRST + LONG;
/** The end that is held: the far end of the loop, in the frame of the lead's last link (its x along the axis a hand closes round, z the way the lead comes in). Metres. */
export const GRIP = { axis: [1, 0, 0] as P3, wide: 0.026, half: 0.0045, loop: 0.17 };
const share = (o: Loose, z: number): void => { const t = Math.min(LINKS - 1.001, Math.max(0, (z - FIRST) / STEP)), i = Math.floor(t), f = t - i; o.skin.push(i + 1, i + 2, 0, 0); o.weight.push(1 - f, f, 0, 0); };
/** Web along a line drawn in y and z: `wide` across x. */
function web(o: Loose, line: readonly (readonly [number, number])[], wide: number, thick: number, part: number): void {
  const n = line.length, v0 = o.pos.length / 3, E = [[-1, -0.6], [-1, 0.6], [-0.92, 1], [0.92, 1], [1, 0.6], [1, -0.6], [0.92, -1], [-0.92, -1]] as const; line.forEach(([y, z], i) => { const a = line[Math.max(0, i - 1)]!, b = line[Math.min(n - 1, i + 1)]!, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ty = (b[0] - a[0]) / l, tz = (b[1] - a[1]) / l; for (const [u, h] of E) { const k = (h * thick) / 2; o.pos.push((u * wide) / 2, y + tz * k, z - ty * k); const nx = Math.abs(u) === 1 ? u : u * 0.15, m = Math.hypot(nx, h) || 1; o.nor.push(nx / m, (tz * h) / m, (-ty * h) / m); o.flow.push(0, ty, tz); o.fur.push(0); o.part.push(part); share(o, z); } });
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j < 8; j++) { const a = v0 + i * 8 + j, b = v0 + i * 8 + ((j + 1) % 8), c = a + 8, d = b + 8; o.index.push(a, c, b, b, c, d); }
}
function hard(o: Loose, p: Piece, z0: number): void { const g = p.shape(), P = g.getAttribute("position").array, N = g.getAttribute("normal").array, v0 = o.pos.length / 3; for (let i = 0; i < P.length / 3; i++) { o.pos.push(P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]! + z0); o.nor.push(N[i * 3]!, N[i * 3 + 1]!, N[i * 3 + 2]!); o.flow.push(0, 0, 1); o.fur.push(0); o.part.push(PART.hard); /* All of the clip turns with the first link. */ o.skin.push(1, 0, 0, 0); o.weight.push(1, 0, 0, 0); o.index.push(v0 + i); } }
/** A bolt snap: a hook with a gate that a thumb draws back, on a swivel. Its mouth is at 0, its eye at 62. */
function clip(): Piece {
  const p = new Piece("clip", "nickel"), hook = Array.from({ length: 19 }, (_, i) => { const a = -0.55 + (i / 18) * (Math.PI + 1.0); return [Math.cos(a) * 9.5 - 0.6, 0, 9 - Math.sin(a) * 10.5] as Q3; }).reverse(); p.of("nickel", 1).sweep([...hook, [7.2, 0, 22], [4, 0, 28]], ring(2.5, 12), [0, 1, 0]); p.lathe([[24, 0], [24, 4.6], [26, 5.4], [40, 5.4], [42, 4.2], [44, 4.2], [44.6, 6.4], [48, 6.4], [49, 4.8], [49, 0]], 24, 0.4);
  p.lathe([[11.5, 0], [11.5, 1.5], [26, 1.5], [26, 0]], 12, 0.2, -8.4, 0); p.box(-11, -2.2, 26, -4.4, 2.2, 30, 0.6); p.lathe([[-0.4, 2.6], [1.6, 2.6], [2, 2], [2, 0]], 14, 0.2, -11.5, 0); return p.sweep([[-13, 0, 50.5], [-13, 0, 61], [-11, 0, 63], [11, 0, 63], [13, 0, 61], [13, 0, 50.5], [11, 0, 48.6], [-11, 0, 48.6]], ring(2.1, 10), [0, 1, 0], true);
}
export const leash: Kind = { name: "leash", bird: false, coats: 1, quills: () => [], model: () => {
  const o = loose(), from = FIRST + 0.0625, loop = END - GRIP.loop, line = (a: number, b: number, n: number, y: (t: number) => number): [number, number][] => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [y(t), a + (b - a) * t]; }); hard(o, clip(), FIRST);
  // Through the clip's eye and sewn back on itself, then the long run, then the loop.
  web(o, [...line(from + 0.062, from + 0.004, 7, () => -0.0026), [0, from - 0.0032], ...line(from + 0.004, loop, 92, (t) => 0.0026 * Math.max(0, 1 - t * 26))], 0.020, 0.0026, PART.web);
  const bow = (t: number): number => 0.030 * Math.sin(Math.PI * Math.min(1, t * 0.86)) ** 0.8; const up = line(loop - 0.045, END - 0.012, 26, (t) => 0.0022 + bow(Math.max(0, (t - 0.2) / 0.8))), y1 = up[up.length - 1]![0]; web(o, [...up, ...Array.from({ length: 7 }, (_, i) => { const a = (i + 1) / 8 * Math.PI; return [y1 * Math.cos(a), END - 0.012 + 0.012 * Math.sin(a)] as [number, number]; }), ...up.map(([y, z]) => [-y, z] as [number, number]).reverse()], GRIP.wide, GRIP.half, PART.web);
  for (const z of [from + 0.020, from + 0.030, from + 0.050, loop - 0.036, loop - 0.026, loop - 0.010]) for (const s of [1, -1]) web(o, line(z - 0.0007, z + 0.0007, 3, () => s * (z > 1 ? 0.0048 : z < from + 0.055 ? 0.0044 : 0.002)), 0.017, 0.0009, PART.thread);
  const night: RGB = [0.018, 0.021, 0.026], petrol = FORCE.petrol; return { bones: Array.from({ length: LINKS + 1 }, (_, i) => ({ name: `link${i}`, up: i - 1, at: [0, 0, i ? FIRST + (i - 1) * STEP : 0] as [number, number, number] })), lumps: [], more: o, cell: 0.01, fine: [], coats: [{ name: "force", paint: (_x, _y, z, _a, _b, _c, part) => (part === PART.hard ? [0.50, 0.49, 0.46] : part === PART.thread ? FORCE.coral : z > loop - 0.03 ? petrol : night) }], apart: [], tufts: { count: 0, wide: 1, most: 0.001 }, lods: [9000, 2600, 1500, 1500] };
} };
