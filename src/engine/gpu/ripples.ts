// The card's side of what swimmers do to the water (ripples.wgsl.ts): who and what presses on it in this frame, and the square that goes along with them. Nothing is done when nobody is in it.
import { Kernel } from "./device.js";
import { PRESSERS, RIPPLE_APART, RIPPLE_SIDE, RIPPLE_STEP } from "./ripples.wgsl.js";
const SIDE = RIPPLE_SIDE * RIPPLE_APART, HEAD = 12;
export class Ripples {
  readonly of: GPUBuffer; private readonly water: GPUBuffer[]; private readonly move: Kernel; readonly ready: Promise<unknown>; private readonly told = new Float32Array(HEAD + PRESSERS * 8); private many = 0; private quiet = 99; /** Any just now. */ on = false;
  private readonly corner = { x: NaN, z: NaN }; private readonly carried = { x: 0, z: 0 }; private readonly lead = { x: 0, z: 0, u: 0, w: 0, seen: false };
  constructor(private readonly device: GPUDevice) {
    this.of = device.createBuffer({ size: this.told.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.water = [0, 1].map(() => device.createBuffer({ size: RIPPLE_SIDE * RIPPLE_SIDE * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })); this.move = new Kernel(device, "ripples", ["ripOf<array<vec4f>", "ripWas<array<vec4f>", "ripNow=array<vec4f>"], RIPPLE_STEP); this.ready = this.move.ready;
  }
  get now(): GPUBuffer { return this.water[0]!; }
  /** Whom the square goes along with, before anything presses: the middle it should have, and how fast the water there carries everything. */
  follow(x: number, z: number, u: number, w: number): void { Object.assign(this.lead, { x, z, u, w, seen: true }); }
  /** Something pushes the water down here in this frame (or up, for less than nought), and leaves it so white. */
  press(x: number, z: number, ax: number, az: number, long: number, wide: number, hard: number, white: number): void { if (this.many >= PRESSERS || (Math.abs(hard) < 0.0005 && white < 0.02)) return; const least = RIPPLE_APART * 1.25; this.told.set([x, z, ax, az, Math.max(long, least), Math.max(wide, least), hard, Math.min(1, white)], HEAD + this.many++ * 8); }
  step(run: (f: (p: GPUComputePassEncoder) => void) => void, dt: number): void {
    const T = this.told, L = this.lead, C = this.corner, S = RIPPLE_APART, q = this.device.queue, n = this.many; this.many = 0; if (dt > 0) this.quiet = L.seen ? 0 : this.quiet + dt; const seen = L.seen; L.seen = false;
    if (this.quiet > 6) { if (this.on) { T.fill(0, 0, HEAD); q.writeBuffer(this.of, 0, T, 0, HEAD); } this.on = false; C.x = NaN; return; }
    const fresh = !this.on || C.x !== C.x || Math.hypot(L.x - C.x - SIDE / 2, L.z - C.z - SIDE / 2) > SIDE; if (fresh) { C.x = L.x - SIDE / 2; C.z = L.z - SIDE / 2; this.carried.x = this.carried.z = 0; } else if (seen) { C.x += L.u * dt; C.z += L.w * dt; this.carried.x += L.u * dt; this.carried.z += L.w * dt; }
    // Kept to whole points, but for the water's own drift, which takes everything in it along.
    const k = 1 - Math.exp(-dt * 2), sx = fresh || !seen ? 0 : Math.round(((L.x - SIDE / 2 - C.x) * k) / S), sz = fresh || !seen ? 0 : Math.round(((L.z - SIDE / 2 - C.z) * k) / S); C.x += sx * S; C.z += sz * S; this.on = true;
    T.set([C.x, C.z, S, 1, fresh ? 9999 : sx, fresh ? 9999 : sz, Math.min(dt, 0.05), n, this.carried.x, this.carried.z, 0, 0]); q.writeBuffer(this.of, 0, T, 0, HEAD + n * 8); if (dt <= 0 && !fresh) return;
    this.water.reverse(); run((p) => this.move.run(p, { ripOf: this.of, ripWas: this.water[1]!, ripNow: this.water[0]! }, RIPPLE_SIDE / 8, RIPPLE_SIDE / 8));
  }
}
