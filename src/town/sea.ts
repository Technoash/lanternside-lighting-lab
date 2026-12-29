// The sea's shape at any place and moment: one sum, worked out here for whoever is in the water and in
// engine/gpu/sea.wgsl.ts for the picture. Change one, change the other: scripts/sea.mjs checks that they agree.
//
// A swell comes in from open water. How long it takes to reach each place is worked out beforehand (scripts/seabed.mjs), and
// that alone bends its crests round to the beach and bunches them as it slows. Where a wave grows too tall for the water
// under it, it breaks; what is left of it runs up the sand and drains back. Shorter waves of the wind's own lie across it.
/** Three numbers for each square: the ground's height, how much later than over deep water a crest gets here, and how open the place is to the swell. */
export interface Bed { x0: number; z0: number; nx: number; nz: number; cell: number; way: [number, number]; speed: number; data: Int16Array }
/** Seconds between crests: the swell's, and a second one's that comes in a little across it. */ export const PERIOD = [7.6, 4.7] as const;
/** The wind's waves: how long, how tall against each other, which way off the swell's. */ export const CHOP = [[17, 0.40, 0.5], [10.5, 0.28, -0.7], [6.3, 0.20, 0.95], [3.7, 0.12, -0.35]] as const;
const G = 9.81, TAU = Math.PI * 2, clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x)), step = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const hash = (x: number, y: number): number => { let h = (Math.imul(x, 747796405) + Math.imul(y, 2891336453)) >>> 0; h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0; return ((h ^ (h >>> 16)) >>> 8) / 16777216; };
const noise = (x: number, y: number): number => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export interface Wave { /** The surface, over the still sea's nought. */ height: number; /** The ground under it. */ bed: number; /** How much it is breaking, 0 to 1. */ breaking: number; /** Which way the waves go, one long. */ x: number; z: number; /** Of the swell alone, over still water. */ swell: number }
export class Sea {
  /** Seconds, the same the picture is drawn for. */ time = 0; /** How big the waves are: 1 is a fair day. */ size = 1;
  readonly bed: Bed;
  constructor(file: ArrayBuffer) { const n = new DataView(file).getUint32(0, true), head = JSON.parse(new TextDecoder("latin1").decode(new Uint8Array(file, 4, n))) as Omit<Bed, "data">; this.bed = { ...head, data: new Int16Array(file, 4 + n) }; }
  static async load(url: string): Promise<Sea | null> { try { const r = await fetch(url); return r.ok && !(r.headers.get("content-type") ?? "").includes("html") ? new Sea(await r.arrayBuffer()) : null; } catch { return null; } }
  private readonly got = [0, 0, 0];
  /** The three numbers at a place, with no creases between squares. */
  private look(x: number, z: number): number[] {
    const b = this.bed, u = clamp((x - b.x0) / b.cell, 1, b.nx - 2.001), v = clamp((z - b.z0) / b.cell, 1, b.nz - 2.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, w = (t: number): number[] => [((1 - t) ** 3) / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], p = w(f), q = w(g), out = this.got; out[0] = out[1] = out[2] = 0;
    for (let m = 0; m < 4; m++) for (let n = 0; n < 4; n++) { const o = (clamp(j + m - 1, 0, b.nz - 1) * b.nx + clamp(i + n - 1, 0, b.nx - 1)) * 3, k = p[n]! * q[m]!; out[0]! += b.data[o]! * k; out[1]! += b.data[o + 1]! * k; out[2]! += b.data[o + 2]! * k; } out[0]! /= 100; out[1]! /= 100; out[2]! /= 1000; return out;
  }
  /** How high the ground is at a place, where this coast's map has it. */
  ground(x: number, z: number): number | null { const b = this.bed, u = (x - b.x0) / b.cell, v = (z - b.z0) / b.cell; return u < 0 || v < 0 || u > b.nx - 1 || v > b.nz - 1 ? null : this.look(x, z)[0]!; }
  /** Whether a place is near enough the sea to ask. */
  near(x: number, z: number): boolean { return this.look(x, z)[0]! < 2.5; }
  private late(x: number, z: number): number { const b = this.bed; return this.look(x, z)[1]! + (x * b.way[0] + z * b.way[1]) / b.speed; }
  at(x: number, z: number, t = this.time): Wave {
    const b = this.bed, [bed, late, open] = this.look(x, z) as [number, number, number], along = x * -b.way[1] + z * b.way[0], tau = t - late - (x * b.way[0] + z * b.way[1]) / b.speed, deep = Math.max(0, -bed), wind = Math.sqrt(this.size);
    // Each wave has a height of its own, that changes along its crest, and comes a little early or late: sets, and lulls between them.
    const own = 0.30 + 1.45 * noise(tau / 11.3 + 40, along / 70 + 9) * (0.45 + 1.1 * noise(tau / 47 + 7, along / 400 + 3)), sway = (noise(tau / 23 + 11, along / 90 + 5) - 0.5) * 3.2, tall = 0.46 * this.size * own * open;
    const shoal = Math.min(1.75, Math.pow(9 / Math.max(deep, 0.6), 0.25)), wants = tall * shoal, holds = 0.36 * deep + 0.17 * Math.min(1, own) * open * Math.min(1.4, wind), breaking = step(0.75, 1.25, wants / Math.max(holds, 0.02)) * step(0.05, 0.3, open), a = wants < holds * 0.75 ? wants : holds * (1 - 0.25 * Math.exp(-(wants / holds - 0.75) * 4));
    const steep = step(0.06, 0.32, a / Math.max(deep, 0.25)), phi = (tau / PERIOD[0]) * TAU + sway, swell = crest(phi, steep) * a * 1.55 - a * mix(0.75, 0.36, steep);
    const phi2 = (tau / PERIOD[1]) * TAU + along * 0.055 + (noise(tau / 17 + 3, along / 50 + 21) - 0.5) * 4, second = Math.cos(phi2) * 0.13 * this.size * open * step(0.2, 2.5, deep) * (0.4 + 1.2 * noise(tau / 9 + 60, along / 45));
    let chop = 0; const calm = step(0.3, 3.5, deep) * mix(0.25, 1, open) * wind; for (let i = 0; i < CHOP.length; i++) { const c = CHOP[i]!, k = TAU / c[0], q = c[2], dx = b.way[0] * Math.cos(q) - b.way[1] * Math.sin(q), dz = b.way[0] * Math.sin(q) + b.way[1] * Math.cos(q), p = (x * dx + z * dz) * k - Math.sqrt(G * k) * t + noise(x / (c[0] * 2.3) + i * 7, z / (c[0] * 2.3) + i * 13) * 5; chop += Math.cos(p) * c[1] * 0.22 * calm * (0.35 + 1.3 * noise(x / (c[0] * 3.7) - t * 0.06 + i * 19, z / (c[0] * 3.7) + i * 5)); }
    const e = 3, gx = this.late(x + e, z) - this.late(x - e, z), gz = this.late(x, z + e) - this.late(x, z - e), l = Math.hypot(gx, gz) || 1;
    return { height: swell + second + chop, bed, breaking, x: gx / l, z: gz / l, swell: swell + a * mix(0.75, 0.36, steep) };
  }
  /** Which way the surface faces. */
  normal(x: number, z: number, t = this.time, e = 0.4): [number, number, number] { const h = (p: number, q: number): number => this.at(p, q, t).height, a = (h(x - e, z) - h(x + e, z)) / (2 * e), c = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.hypot(a, 1, c); return [a / l, 1 / l, c / l]; }
  /** How fast the water moves, metres a second, at a height (nought is the still sea): on with a crest and back under a trough, up its front and down its back, hard where it breaks, and draining down the sand. */
  flow(x: number, y: number, z: number, t = this.time): [number, number, number] {
    const w = this.at(x, z, t), d = Math.max(0.35, w.height - w.bed), up = this.at(x, z, t + 0.1).height - this.at(x, z, t - 0.1).height, fade = Math.exp(-Math.max(0, w.height - y) * 0.16), mean = 0.3 * w.swell, on = clamp((w.swell - mean) * Math.sqrt(G / d), -1.6, 3.2) * fade, push = w.breaking * step(0.1, 1.2, (up / 0.2)) * 1.5 * fade, run = (on + push); return [w.x * run, clamp(up / 0.2, -2, 2) * clamp((y - w.bed) / d, 0, 1), w.z * run];
  }
}
/** One wave as it goes by, 0 to 1. Out at sea a plain swell; in the shallows a narrow crest with a long flat trough, steep in front and easy behind. */
export const crest = (phi: number, steep: number): number => { const p = phi - 0.72 * steep * (1 - Math.cos(phi)); return Math.exp((0.12 + 2.5 * steep) * (Math.cos(p) - 1)); };
