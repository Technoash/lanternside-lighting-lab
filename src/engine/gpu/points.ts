// Lamps seen from far off, by night. A lamp smaller than a pixel is there in one frame and gone in the next, so past a few
// hundred metres each is drawn as a soft point about a pixel wide that gives as much light as the lamp would.
import { Binds, type Gpu } from "./device.js";
import { FRAME_POINTS } from "./points.wgsl.js";
/** Numbers a point has: where, how wide the lamp throws (0 all round, 1 mostly down); its light, r g b, and how near it is still left to the lamp itself. */
export const POINT = 8;
/** Room for lamps that move. */
export const MOVING = 256;
export class Points {
  private readonly binds: Binds; private pipe: GPURenderPipeline | null = null; private buffer: GPUBuffer | null = null; private count = 0; private room = 0; private readonly device: GPUDevice;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.device = gpu.device); this.binds = new Binds(d, ["F", "points<array<vec4f>", "depth:gDepth", "tex:cloudNear", "tex:cloudFar", "samp:skySamp"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT); const module = d.createShaderModule({ label: "points", code: this.binds.wgsl + FRAME_POINTS }), add = { srcFactor: "one", dstFactor: "one" } as const;
    void d.createRenderPipelineAsync({ label: "points", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: "rgba16float", blend: { color: add, alpha: { srcFactor: "zero", dstFactor: "one" } } }] }, primitive: { topology: "triangle-strip" } }).then((p) => { this.pipe = p; });
  }
  private still = 0;
  /** Every lamp that is lit and stays where it is, again whenever that changes. */
  set(data: Float32Array<ArrayBuffer>, count: number): void { this.count = this.still = count; if (!this.buffer || count + MOVING > this.room) { this.buffer?.destroy(); this.room = Math.ceil(count * 1.25) + MOVING; this.buffer = this.device.createBuffer({ size: this.room * POINT * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); } if (count) this.device.queue.writeBuffer(this.buffer, 0, data, 0, count * POINT); }
  /** After them the lamps of what drives about, every frame. */
  move(data: Float32Array<ArrayBuffer>, count: number): void { if (!this.buffer) return; const n = Math.min(count, MOVING); this.count = this.still + n; if (n) this.device.queue.writeBuffer(this.buffer, this.still * POINT * 4, data, 0, n * POINT); }
  get any(): boolean { return this.count > 0 && this.pipe !== null; }
  draw(pass: GPURenderPassEncoder, depth: GPUTextureView, sky: Record<string, GPUTextureView | GPUSampler>): void { pass.setPipeline(this.pipe!); pass.setBindGroup(0, this.binds.with({ F: this.F, points: this.buffer!, gDepth: depth, cloudNear: sky.cloudNear!, cloudFar: sky.cloudFar!, skySamp: sky.skySamp! })); pass.draw(4, this.count); }
}
