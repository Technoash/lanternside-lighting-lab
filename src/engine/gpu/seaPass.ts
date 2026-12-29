// The sea's side of the work: which water each of the three squares covers, the heights, and which slices of the surface are in view (sea.wgsl.ts).
import * as THREE from "three";
import type { Sea } from "../../town/sea.js";
import { Binds, Kernel, Sheet, type Gpu } from "./device.js";
import { APART, IN_SLICE, RINGS, SEA_CARRY, SEA_DRAW, seaHeights, SIDE, SLICES } from "./sea.wgsl.js";
/** Most places that can be stirred in one frame. */ const STIRS = 48;
export class SeaPass {
  sea: Sea | null = null; /** How far the sea is drawn: at least so far, and further from higher up (aim). */ reach = 6000; private least = 6000; /** How far the camera is under the surface, or 0. */ under = 0; ready: Promise<unknown> = Promise.resolve();
  /** Frame.sea, seaAt and seaWas. */ readonly frame = new Float32Array(28);
  private heights: Kernel | null = null; private carry: Kernel | null = null; private bed: GPUBuffer | null = null; private readonly sum: Sheet; private readonly now: Sheet[]; private readonly shore: Sheet[]; private readonly binds: Binds; private pipe: GPURenderPipeline | null = null; private index: GPUBuffer | null = null; private fresh = true; private readonly linear: GPUSampler; private readonly device: GPUDevice;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.device = gpu.device), sheet = (): Sheet => new Sheet(d); this.sum = sheet(); this.now = [sheet(), sheet()]; this.shore = [sheet(), sheet()]; for (const s of [...this.now, ...this.shore]) s.size(4, 4); this.stirs = d.createBuffer({ size: (STIRS + 1) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.binds = new Binds(d, ["F", "tex:seaMap", "tex:shoreMap", "samp:linear"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT);
  }
  use(sea: Sea, reach: number): void {
    const d = this.device, b = sea.bed, n = b.nx * b.nz, bytes = new Uint32Array(n * 2); this.sea = sea; this.reach = this.least = reach; for (let i = 0; i < n; i++) { bytes[i * 2] = ((b.data[i * 3]! & 0xffff) | (b.data[i * 3 + 1]! << 16)) >>> 0; bytes[i * 2 + 1] = Math.max(0, b.data[i * 3 + 2]!); }
    this.bed = d.createBuffer({ size: bytes.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.bed, 0, bytes); for (const s of [this.sum, ...this.now, ...this.shore]) s.size(SIDE * 3, SIDE);
    this.heights = new Kernel(d, "sea heights", ["F", "bedMap<array<vec2u>", "out:oSum"], seaHeights(b)); this.carry = new Kernel(d, "sea carry", ["F", "tex:heights", "tex:seaWas", "tex:shoreWas", "samp:linear", "stirs<array<vec4f>", "out:oSea", "out:oShore"], SEA_CARRY);
    const w = IN_SLICE + 1, ix = new Uint32Array(RINGS * IN_SLICE * 6); let o = 0; for (let r = 0; r < RINGS; r++) for (let c = 0; c < IN_SLICE; c++) { const a = r * w + c; ix.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], o); o += 6; } this.index = d.createBuffer({ size: ix.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.index, 0, ix);
    const module = d.createShaderModule({ label: "sea", code: this.binds.wgsl + SEA_DRAW }); this.ready = Promise.all([this.heights.ready, this.carry.ready, d.createRenderPipelineAsync({ label: "sea", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: "rgba8unorm" }, { format: "rgba16float" }] }, primitive: { topology: "triangle-list", cullMode: "none" }, depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater-equal" } }).then((p) => { this.pipe = p; })]);
  }
  get views(): Record<string, GPUTextureView> { return { seaMap: this.now[0]!.view, shoreMap: this.shore[0]!.view }; }
  /** Before the frame's numbers are sent: move the squares with the camera, a whole step at a time so that nothing in them swims. */
  aim(eye: THREE.Vector3, time: number, jump: boolean): void {
    const f = this.frame, on = Boolean(this.sea && this.pipe); f.copyWithin(16, 4, 16); f[0] = this.sea?.size ?? 0; f[1] = on ? 1 : 0; f[3] = this.fresh || jump ? 1 : 0; if (!on) { this.under = f[2] = 0; return; } this.fresh = false; this.reach = Math.max(this.least, Math.min(80000, (eye.y - 20) * 60));
    APART.forEach((a, k) => { const s = a * 8; f[4 + k * 4] = Math.round(eye.x / s) * s - (SIDE / 2) * a; f[5 + k * 4] = Math.round(eye.z / s) * s - (SIDE / 2) * a; f[6 + k * 4] = a; f[7 + k * 4] = this.reach; });
    const w = Math.abs(eye.y) < 12 && this.sea!.near(eye.x, eye.z) ? this.sea!.at(eye.x, eye.z, time) : null; this.under = f[2] = w && w.height > w.bed ? Math.max(0, w.height - eye.y) : 0;
  }
  private readonly stirList = new Float32Array((STIRS + 1) * 4); private stirred = 0; private readonly stirs: GPUBuffer;
  /** Something breaks the surface here in this frame: metres across, and how white it leaves the water, 0 to 1. Call it before the frame is drawn, as often as it lasts. */
  stir(x: number, z: number, wide: number, foam: number): void { if (this.stirred >= STIRS || !(foam > 0)) return; this.stirList.set([x, z, Math.max(0.26, wide / 2), Math.min(1, foam)], ++this.stirred * 4); }
  step(part: (name: string, f: (p: GPUComputePassEncoder) => void) => void): void {
    if (!this.pipe) { this.stirred = 0; return; } this.stirList[0] = this.stirred; this.device.queue.writeBuffer(this.stirs, 0, this.stirList, 0, (this.stirred + 1) * 4); this.stirred = 0; const n = SIDE / 8; this.now.reverse(); this.shore.reverse();
    part("sea", (p) => { this.heights!.run(p, { F: this.F, bedMap: this.bed!, oSum: this.sum.view }, n * 3, n); this.carry!.run(p, { F: this.F, heights: this.sum.view, seaWas: this.now[1]!.view, shoreWas: this.shore[1]!.view, linear: this.linear, stirs: this.stirs, oSea: this.now[0]!.view, oShore: this.shore[0]!.view }, n * 3, n); });
  }
  private readonly frustum = new THREE.Frustum(); private readonly m = new THREE.Matrix4(); private readonly box = new THREE.Box3(); private readonly p = new THREE.Vector3();
  draw(pass: GPURenderPassEncoder, camera: THREE.PerspectiveCamera, F = this.F): void {
    if (!this.pipe) return; this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); pass.setPipeline(this.pipe); pass.setBindGroup(0, this.binds.with({ F, ...this.views, linear: this.linear })); pass.setIndexBuffer(this.index!, "uint32"); const e = camera.position;
    for (let i = 0; i < SLICES; i++) { this.box.makeEmpty().expandByPoint(this.p.set(e.x, -4, e.z)); for (const a of [i, i + 1]) { const t = (a / SLICES) * Math.PI * 2; this.box.expandByPoint(this.p.set(e.x + Math.cos(t) * this.reach, 4, e.z + Math.sin(t) * this.reach)); } if (this.frustum.intersectsBox(this.box)) pass.drawIndexed(RINGS * IN_SLICE * 6, 1, 0, 0, i); }
  }
}
