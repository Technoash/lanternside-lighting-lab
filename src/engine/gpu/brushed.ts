// The pass of brushed.wgsl.ts: lamps drawn out into lines in brushed metal, each asked for with a ray. It runs only while
// somebody has given it lamps this frame or says there is brushed metal to be seen (`on`); otherwise nothing is copied.
import { Kernel, Sheet, type Gpu } from "./device.js";
import { BRUSHED, MOST } from "./brushed.wgsl.js";
type Set_ = Record<string, GPUTextureView | GPUSampler | GPUBuffer>;
export class Brushed {
  readonly ready: Promise<unknown>; private readonly d: GPUDevice; private readonly kernel: Kernel; private readonly buffer: GPUBuffer; private readonly lit: Sheet; private readonly rows = new Float32Array(4 + MOST * 8);
  /** How many lamps were given for this frame. */ count = 0; /** Brushed metal that the town's own lamps light is in sight: run with no lamps given. */ on = false;
  constructor(gpu: Gpu, private readonly F: GPUBuffer, ray: string[]) {
    const d = (this.d = gpu.device); this.buffer = d.createBuffer({ size: this.rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.lit = new Sheet(d);
    this.kernel = new Kernel(d, "brushed", [...ray, "tex:gColour", "tex:gMotion", "depth:gDepth", "tex:lit", "out:oLit", "lamps<array<vec4f>"], BRUSHED); this.ready = this.kernel.ready;
  }
  /** Forget last frame's lamps. */
  clear(): void { this.count = 0; }
  /** A lamp for this frame: where its middle is, how far its light goes, its colour times its power, how wide it is. False when there are too many. */
  lamp(x: number, y: number, z: number, reach: number, r: number, g: number, b: number, wide: number): boolean { if (this.count >= MOST) return false; this.rows.set([x, y, z, reach, r, g, b, wide], 4 + this.count++ * 8); return true; }
  get wanted(): boolean { return this.count > 0 || this.on; }
  /** The picture with the lines added, before it is made larger. */
  light(p: GPUComputePassEncoder, w: number, h: number, set: Set_): Sheet { this.rows[0] = this.count; this.d.queue.writeBuffer(this.buffer, 0, this.rows, 0, 4 + this.count * 8); this.lit.size(w, h); this.kernel.run(p, { ...set, F: this.F, oLit: this.lit.view, lamps: this.buffer }, Math.ceil(w / 8), Math.ceil(h / 8)); return this.lit; }
}
