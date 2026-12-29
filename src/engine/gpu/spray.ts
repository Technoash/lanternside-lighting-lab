// The card's side of water in the air (spray.wgsl.ts). Whoever makes it writes it out anew for each frame (town/boats/spray.ts).
import { Binds, type Gpu } from "./device.js";
import { SPRAY_DRAW, SPRAYED } from "./spray.wgsl.js";
export class SprayPass {
  readonly ready: Promise<unknown>; private readonly binds: Binds; private pipe: GPURenderPipeline | null = null; private readonly buffer: GPUBuffer; /** Twelve numbers for each. */ readonly list = new Float32Array(SPRAYED * 12); /** How many there are in this frame. */ count = 0; private rest: Record<string, GPUTextureView | GPUSampler | GPUBuffer> = {};
  constructor(private readonly gpu: Gpu) {
    const d = gpu.device, blend = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" } as const; this.buffer = d.createBuffer({ size: this.list.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.binds = new Binds(d, ["F", "spray<array<vec4f>", "eye4<vec4f", "depth:gDepth", "tex:skyMap", "samp:skySamp", "probes<array<vec2u>", "tex:wide", "samp:linear"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT); const module = d.createShaderModule({ label: "spray", code: this.binds.wgsl + SPRAY_DRAW });
    this.ready = d.createRenderPipelineAsync({ label: "spray", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: gpu.format, blend: { color: blend, alpha: { srcFactor: "zero", dstFactor: "one" } } }] }, primitive: { topology: "triangle-strip" } }).then((p) => { this.pipe = p; });
  }
  /** Before the frame: what it is lit by. */ sent(sky: Record<string, GPUTextureView | GPUSampler>, probes: GPUBuffer): void { this.rest = { skyMap: sky.skyMap!, skySamp: sky.skySamp!, probes }; if (this.count) this.gpu.device.queue.writeBuffer(this.buffer, 0, this.list, 0, this.count * 12); }
  draw(p: GPURenderPassEncoder, F: GPUBuffer, eye4: GPUBuffer, gDepth: GPUTextureView, wide: GPUTextureView, linear: GPUSampler): void { if (!this.count || !this.pipe || !this.rest.probes) return; p.setPipeline(this.pipe); p.setBindGroup(0, this.binds.with({ F, spray: this.buffer, eye4, gDepth, wide, linear, ...this.rest })); p.draw(4, this.count); }
}
