// Draws the prints near the eye from above, over again whenever something has trodden, sprung back or washed away. A few hundred
// small squares cost next to nothing, and nothing then has to be faded or moved along with the eye.
import { PRINT, type Tracks } from "../../town/tracks.js";
import type { Gpu } from "./device.js";
import { PRINT_WGSL, SHEET, SPANS, STEP } from "./tracks.wgsl.js";
const MOST = 2048, EVERY = 0.4;
export class TracksPass {
  readonly view: GPUTextureView; private readonly layers: GPUTextureView[]; private readonly pipe: GPURenderPipeline; private readonly sheets: GPUBuffer[]; private readonly list: GPUBuffer; private readonly binds: GPUBindGroup[]; private readonly rows = new Float32Array(MOST * PRINT); private readonly d: GPUDevice; private seen = -1; private at = [1e9, 1e9]; private wait = 0; private drawn = -1;
  constructor(gpu: Gpu) {
    const d = (this.d = gpu.device), t = d.createTexture({ label: "tracks", size: [SHEET, SHEET, SPANS.length], format: "rgba8unorm", usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }); this.view = t.createView({ dimension: "2d-array" }); this.layers = SPANS.map((_, i) => t.createView({ dimension: "2d", baseArrayLayer: i, arrayLayerCount: 1 }));
    this.list = d.createBuffer({ size: this.rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.sheets = SPANS.map(() => d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })); const module = d.createShaderModule({ label: "tracks", code: PRINT_WGSL }), most = { srcFactor: "one", dstFactor: "one", operation: "max" } as const, both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    const layout = d.createBindGroupLayout({ entries: [{ binding: 0, visibility: both, buffer: { type: "uniform" } }, { binding: 1, visibility: both, buffer: { type: "read-only-storage" } }] }); this.binds = this.sheets.map((b) => d.createBindGroup({ layout, entries: [{ binding: 0, resource: { buffer: b } }, { binding: 1, resource: { buffer: this.list } }] }));
    this.pipe = d.createRenderPipeline({ label: "tracks", layout: d.createPipelineLayout({ bindGroupLayouts: [layout] }), vertex: { module }, fragment: { module, targets: [{ format: "rgba8unorm", blend: { color: most, alpha: most } }] }, primitive: { topology: "triangle-strip" } });
  }
  draw(e: GPUCommandEncoder, tracks: Tracks, eye: { x: number; z: number }, dt: number): void {
    const x = Math.floor(eye.x / STEP + 0.5) * STEP, z = Math.floor(eye.z / STEP + 0.5) * STEP, moved = x !== this.at[0] || z !== this.at[1]; this.wait -= dt; if (!moved && tracks.version === this.seen && !tracks.lively && this.wait > 0) return;
    this.wait = EVERY; this.seen = tracks.version; this.at = [x, z]; const n = tracks.fill(this.rows, x, z, SPANS[1] / 2); if (!n && !this.drawn) return; this.drawn = n; if (n) this.d.queue.writeBuffer(this.list, 0, this.rows, 0, n * PRINT);
    SPANS.forEach((span, i) => { this.d.queue.writeBuffer(this.sheets[i]!, 0, new Float32Array([x, z, span, 0])); const p = e.beginRenderPass({ label: "tracks", colorAttachments: [{ view: this.layers[i]!, loadOp: "clear", storeOp: "store" }] }); if (n) { p.setPipeline(this.pipe); p.setBindGroup(0, this.binds[i]!); p.draw(4, n); } p.end(); });
  }
}
