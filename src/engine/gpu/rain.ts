// The rain's side of the work: a map of what keeps it off, where every drop is this frame, and drawing them (rain.wgsl.ts).
import { Binds, Kernel, type Gpu } from "./device.js";
import * as R from "./rain.wgsl.js";
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
type Set_ = Record<string, GPUTextureView | GPUSampler | GPUBuffer>;
export class Rain {
  readonly ready: Promise<unknown>; private readonly map: Kernel; private readonly move: Kernel; private readonly binds: Binds; private pipe!: GPURenderPipeline; /** What keeps the rain off (rain.wgsl.ts, COVER_MAP): surfaces read it too. */ readonly top: GPUBuffer; private readonly drops: GPUBuffer; private frames = 0; /** Where the map was last drawn round: x, z. */ private readonly round = [Infinity, 0];
  constructor(gpu: Gpu, ray: string[]) {
    const d = gpu.device, buf = (size: number): GPUBuffer => d.createBuffer({ size, usage: GPUBufferUsage.STORAGE }); this.top = buf(R.COVER * R.COVER * 12); this.drops = buf((R.DROPS + R.SPLASHES) * 32);
    this.map = new Kernel(d, "rain cover", [...ray, "top=array<f32>"], R.COVER_MAP); this.move = new Kernel(d, "rain", [...ray, "top<array<f32>", "drops=array<vec4f>"], R.RAIN_MOVE);
    this.binds = new Binds(d, ["F", "drops<array<vec4f>", "eye4<vec4f", "depth:gDepth"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT); const module = d.createShaderModule({ label: "rain", code: this.binds.wgsl + R.RAIN_DRAW }), blend = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" } as const;
    this.ready = Promise.all([this.map.ready, this.move.ready, d.createRenderPipelineAsync({ label: "rain", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: gpu.format, blend: { color: blend, alpha: { srcFactor: "zero", dstFactor: "one" } } }] }, primitive: { topology: "triangle-strip" } }).then((p) => { this.pipe = p; })]);
  }
  get falling(): boolean { return this.frames > 3; }
  /**
   * Before the street is drawn: a jump to another street, or rain after a long dry walk, leaves the map telling of roofs that are elsewhere, and the ground
   * under them would be drawn dry until its turn came. All of it is asked again at once. A map is believed to 25 m of its 32.
   */
  moved(part: Part, ray: Set_, x: number, z: number, wet: boolean): void { if (!wet) return; const r = this.round; if (!(Math.hypot(x - r[0]!, z - r[1]!) < 7)) part("rain cover", (p) => this.map.run(p, { ...ray, top: this.top }, R.COVER / 16, R.COVER / 16, 4)); r[0] = x; r[1] = z; }
  /** The map is kept while anything is still wet, rain or no rain. */
  step(part: Part, ray: Set_, hard: number, wet: number): void {
    if (hard <= 0) { this.frames = 0; if (wet > 0) part("rain", (p) => this.map.run(p, { ...ray, top: this.top }, R.COVER / 16, R.COVER / 16)); return; } this.frames++;
    part("rain", (p) => { this.map.run(p, { ...ray, top: this.top }, R.COVER / 16, R.COVER / 16); this.move.run(p, { ...ray, top: this.top, drops: this.drops }, Math.ceil((R.DROPS + R.SPLASHES) / 64)); });
  }
  draw(p: GPURenderPassEncoder, F: GPUBuffer, eye4: GPUBuffer, gDepth: GPUTextureView): void { if (!this.falling) return; p.setPipeline(this.pipe); p.setBindGroup(0, this.binds.with({ F, drops: this.drops, eye4, gDepth })); p.draw(4, R.DROPS + R.SPLASHES); }
}
