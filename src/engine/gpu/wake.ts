// The card's side of what hulls do to the sea (wake.wgsl.ts): which hulls there are, the square of water that goes along with them, and the foam they leave.
import type * as THREE from "three";
import { Kernel } from "./device.js";
import { KEPT_OUT, LEVELS, PRESSING, STATIONS, WAKE_APART, WAKE_SIDE, WAKE_STEP } from "./wake.wgsl.js";
/** One hull in the water, as this frame has it. */
export interface Hulled { /** Where it is, turned and all. */ matrix: THREE.Matrix4; /** Its shape: the same array for every craft of a kind. */ outline: Float32Array; z0: number; z1: number; low: number; high: number; half: number; /** Metres a second ahead, over the water. */ speed: number; /** Metres its own waves stand, at the most, and at what speed that is. */ waves: number; hump: number; /** The water cannot come in. */ decked: boolean }
/** Most stretches of foam in a frame. */ export const TRAILS = 40;
const FAR = 160, SIDE = WAKE_SIDE * WAKE_APART, smooth = (x: number, a: number, b: number): number => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** How hard a hull presses on the water, as metres of it: hardly at all lying still, hardest as it climbs its own bow wave, and less when it skims. */
export const presses = (h: Pick<Hulled, "speed" | "waves" | "hump">): number => { const x = Math.abs(h.speed) / h.hump; return h.waves * smooth(x, 0.1, 0.9) * (x > 1 ? 0.72 + 0.28 / x : 1); };
export class Wake {
  readonly of: GPUBuffer; readonly kept: GPUBuffer; readonly outlines: GPUBuffer; private readonly water: GPUBuffer[]; private readonly move: Kernel; readonly ready: Promise<unknown>;
  /** Every hull in the water. */ hulls: Hulled[] = []; private readonly told = new Float32Array((2 + PRESSING * 2) * 4); private readonly keeps = new Float32Array((1 + KEPT_OUT * 5) * 4); private readonly shapes = new Map<Float32Array, number>(); private readonly at = [NaN, NaN]; private quiet = 99; /** Any at all just now. */ on = false; private hulled = 0;
  constructor(private readonly device: GPUDevice) {
    const buf = (size: number): GPUBuffer => device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.of = buf(this.told.byteLength); this.kept = buf(this.keeps.byteLength); this.outlines = buf(STATIONS * LEVELS * 4 * 12); this.water = [0, 1].map(() => device.createBuffer({ size: WAKE_SIDE * WAKE_SIDE * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }));
    this.move = new Kernel(device, "wake", ["wakeOf<array<vec4f>", "wakeWas<array<vec4f>", "wakeNow=array<vec4f>"], WAKE_STEP); this.ready = this.move.ready;
  }
  /** The square as it is now. */ get now(): GPUBuffer { return this.water[0]!; }
  private shape(o: Float32Array): number { let i = this.shapes.get(o); if (i === undefined) { i = this.shapes.size * STATIONS * LEVELS; this.shapes.set(o, i); this.device.queue.writeBuffer(this.outlines, i * 4, o as Float32Array<ArrayBuffer>); } return i; }
  /** Before the sea's heights. `eye` is where the camera is. */
  step(run: (f: (p: GPUComputePassEncoder) => void) => void, eye: { x: number; z: number }, dt: number): void {
    const d = this.device.queue, far = (h: Hulled): number => Math.hypot(h.matrix.elements[12]! - eye.x, h.matrix.elements[14]! - eye.z), near = this.hulls.filter((h) => far(h) < FAR).sort((a, b) => far(a) - far(b));
    // Hulls the sea is kept out of.
    const K = this.keeps; let n = 0; for (const h of near) { if (h.decked || n >= KEPT_OUT) continue; const m = h.matrix.elements, o = 4 + n++ * 20; for (let r = 0; r < 3; r++) { const a = m[r * 4]!, b = m[r * 4 + 1]!, c = m[r * 4 + 2]!; K.set([a, b, c, -(a * m[12]! + b * m[13]! + c * m[14]!)], o + r * 4); } K.set([h.z0, h.z1, h.low, h.high, m[12]!, m[14]!, Math.max(Math.abs(h.z0), h.z1) + 0.3, this.shape(h.outline)], o + 12); }
    K[0] = n; if (n || this.hulled) d.writeBuffer(this.kept, 0, K, 0, 4 + n * 20); this.hulled = n;
    // The square: round whichever is making the most of a wave, and a little behind it.
    const going = near.filter((h) => Math.abs(h.speed) > 0.35).sort((a, b) => far(a) - Math.abs(a.speed) * 3 - (far(b) - Math.abs(b.speed) * 3)), T = this.told, lead = going[0]; if (dt > 0) this.quiet = lead ? 0 : this.quiet + dt; const on = this.quiet < 14; if (!on) { if (this.on) { T[3] = 0; d.writeBuffer(this.of, 0, T, 0, 4); } this.on = false; this.at[0] = NaN; return; }
    const fresh = !this.on || Number.isNaN(this.at[0]!), S = WAKE_APART; let x = fresh ? eye.x : this.at[0]! + SIDE / 2, z = fresh ? eye.z : this.at[1]! + SIDE / 2; if (lead) { const m = lead.matrix.elements, back = Math.min(SIDE * 0.28, Math.abs(lead.speed) * 1.8) * Math.sign(lead.speed), l = Math.hypot(m[8]!, m[10]!) || 1, X = m[12]! - (m[8]! / l) * back, Z = m[14]! - (m[10]! / l) * back, k = fresh ? 1 : 1 - Math.exp(-dt * 2.5); x += (X - x) * k; z += (Z - z) * k; const most = SIDE / 2 - 9, a = m[12]! - x, b = m[14]! - z; if (Math.abs(a) > most) x = m[12]! - Math.sign(a) * most; if (Math.abs(b) > most) z = m[14]! - Math.sign(b) * most; }
    const x0 = Math.round((x - SIDE / 2) / S) * S, z0 = Math.round((z - SIDE / 2) / S) * S, sx = fresh ? 9999 : Math.round((x0 - this.at[0]!) / S), sz = fresh ? 9999 : Math.round((z0 - this.at[1]!) / S); this.at[0] = x0; this.at[1] = z0; this.on = true;
    const h = Math.min(dt, 0.07), pressing = going.slice(0, PRESSING); T.set([x0, z0, S, 1, sx, sz, h, pressing.length]); pressing.forEach((p, i) => { const m = p.matrix.elements, l = Math.hypot(m[8]!, m[10]!) || 1, mid = (p.z0 + p.z1) / 2; T.set([m[12]! + m[8]! * mid, m[14]! + m[10]! * mid, m[8]! / l, m[10]! / l, (p.z1 - p.z0) / 2, Math.max(p.half, S * 1.6), presses(p), 0], 8 + i * 8); });
    if (dt <= 0 && !fresh && !sx && !sz) return; d.writeBuffer(this.of, 0, T); this.water.reverse(); run((p) => this.move.run(p, { wakeOf: this.of, wakeWas: this.water[1]!, wakeNow: this.water[0]! }, WAKE_SIDE / 8, WAKE_SIDE / 8));
  }
}
