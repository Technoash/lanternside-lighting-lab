// The passes of fx.wgsl.ts. With no shot in the air neither runs and nothing is copied.
import { Binds, Kernel, Sheet, type Clock, type Gpu } from "./device.js";
import * as X from "./fx.wgsl.js";
import { Smoke } from "./smoke.js";
type Set_ = Record<string, GPUTextureView | GPUSampler | GPUBuffer>;
export class Fx {
  readonly ready: Promise<unknown>; /** What smoke grenades fill the air with. */ readonly smoke: Smoke; private readonly d: GPUDevice; private readonly flash: Kernel; private readonly binds: Binds; private pipe!: GPURenderPipeline; private readonly buffer: GPUBuffer; private readonly shown: Sheet; private readonly lit: Sheet; private readonly linear: GPUSampler;
  /** Rows of four numbers, four rows each, furthest first (arms/sparks.ts). */ readonly sprites = new Float32Array(X.SPRITES * 16); count = 0; /** Two lights: where and how far they reach; how bright and how soft close to. Frame.flash. */ readonly lights = new Float32Array(16);
  constructor(gpu: Gpu, private readonly F: GPUBuffer, ray: string[]) {
    const d = (this.d = gpu.device); this.smoke = new Smoke(gpu, F, ray); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear" }); this.buffer = d.createBuffer({ size: this.sprites.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.shown = new Sheet(d, "rgba16float", GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST); this.lit = new Sheet(d);
    this.flash = new Kernel(d, "flash", [...ray, "tex:gColour", "tex:gMotion", "depth:gDepth", "tex:lit", "out:oLit"], X.FLASH); this.binds = new Binds(d, ["F", "sprites<array<vec4f>", "probes<array<vec2u>", "depth:gDepth", "tex:picture", "tex:skyMap", "tex:cloudShade", "samp:skySamp", "samp:linear", "vol:smokeA", "vol:smokeB", "vol:noise"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT);
    const module = d.createShaderModule({ label: "sparks", code: this.binds.wgsl + X.FX }), over = { srcFactor: "one", dstFactor: "one-minus-src-alpha" } as const;
    this.ready = Promise.all([this.flash.ready, this.smoke.ready, d.createRenderPipelineAsync({ label: "sparks", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: "rgba16float", blend: { color: over, alpha: over } }] }, primitive: { topology: "triangle-strip" } }).then((p) => { this.pipe = p; })]);
  }
  /** A shot's own light, on the picture before it is made larger. */
  light(p: GPUComputePassEncoder, w: number, h: number, set: Set_): Sheet { this.lit.size(w, h); this.flash.run(p, { ...set, F: this.F, oLit: this.lit.view }, Math.ceil(w / 8), Math.ceil(h / 8)); return this.lit; }
  get lights_(): boolean { return this.lights[4]! > 0 || this.lights[12]! > 0; }
  /** Over a copy of the finished picture (and again inside a scope's lens, `through` its own view), so that the next frame starts from one with none of this in it. */
  draw(e: GPUCommandEncoder, clock: Clock, picture: Sheet, through: GPUBuffer | undefined, set: Set_): Sheet {
    if (!this.count || !this.pipe) return picture; this.shown.size(picture.w, picture.h); this.d.queue.writeBuffer(this.buffer, 0, this.sprites, 0, this.count * 16); e.copyTextureToTexture({ texture: picture.texture }, { texture: this.shown.texture }, [picture.w, picture.h]);
    const p = e.beginRenderPass({ label: "sparks", colorAttachments: [{ view: this.shown.view, loadOp: "load", storeOp: "store" }], ...clock.part("sparks") }); p.setPipeline(this.pipe); for (const F of through ? [this.F, through] : [this.F]) { p.setBindGroup(0, this.binds.with({ ...set, ...this.smoke.views, F, sprites: this.buffer, picture: picture.view, linear: this.linear })); p.draw(4, this.count); } p.end(); return this.shown;
  }
}
