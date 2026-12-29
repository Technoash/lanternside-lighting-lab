// The sea's side of the work: which water each of the three squares covers, the heights, and which slices of the surface are in view (sea.wgsl.ts).
import * as THREE from "three";
import type { Sea } from "../../town/sea.js";
import { Binds, Kernel, Sheet, type Gpu } from "./device.js";
import { APART, IN_SLICE, RINGS, SEA_CARRY, SEA_DRAW, seaHeights, SIDE, SLICES, STIRS } from "./sea.wgsl.js";
import { Ripples } from "./ripples.js";
import { TRAILS, Wake } from "./wake.js";
export class SeaPass {
  sea: Sea | null = null; /** How far the sea is drawn: at least so far, and further from higher up (aim). */ reach = 6000; private least = 6000; /** How far the camera is under the surface, or 0. */ under = 0; ready: Promise<unknown> = Promise.resolve();
  /** Frame.sea, seaAt and seaWas. */ readonly frame = new Float32Array(28);
  private heights: Kernel | null = null; private carry: Kernel | null = null; private bed: GPUBuffer | null = null; private readonly sum: Sheet; private readonly now: Sheet[]; private readonly shore: Sheet[]; private readonly binds: Binds; private pipe: GPURenderPipeline | null = null; private index: GPUBuffer | null = null; private fresh = true; private readonly linear: GPUSampler; private readonly device: GPUDevice;
  /** What hulls do to it (wake.ts). */ readonly wake: Wake; /** And swimmers (ripples.ts). */ readonly ripples: Ripples;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    this.wake = new Wake(gpu.device); this.ripples = new Ripples(gpu.device);
    const d = (this.device = gpu.device), sheet = (): Sheet => new Sheet(d); this.sum = sheet(); this.now = [sheet(), sheet()]; this.shore = [sheet(), sheet()]; for (const s of [...this.now, ...this.shore]) s.size(4, 4); this.stirs = d.createBuffer({ size: (STIRS + 1 + TRAILS * 2) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear" });
    this.binds = new Binds(d, ["F", "tex:seaMap", "tex:shoreMap", "samp:linear", "hulls<array<vec4f>", "outlines<array<f32>", "ripOf<array<vec4f>", "ripNow<array<vec4f>"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT);
  }
  use(sea: Sea, reach: number): void {
    const d = this.device, b = sea.bed, n = b.nx * b.nz, bytes = new Uint32Array(n * 2); this.sea = sea; this.reach = this.least = reach; for (let i = 0; i < n; i++) { bytes[i * 2] = ((b.data[i * 3]! & 0xffff) | (b.data[i * 3 + 1]! << 16)) >>> 0; bytes[i * 2 + 1] = Math.max(0, b.data[i * 3 + 2]!); }
    this.bed = d.createBuffer({ size: bytes.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.bed, 0, bytes); for (const s of [this.sum, ...this.now, ...this.shore]) s.size(SIDE * 3, SIDE);
    this.heights = new Kernel(d, "sea heights", ["F", "bedMap<array<vec2u>", "wakeOf<array<vec4f>", "wakeNow<array<vec4f>", "out:oSum"], seaHeights(b)); this.carry = new Kernel(d, "sea carry", ["F", "tex:heights", "tex:seaWas", "tex:shoreWas", "samp:linear", "stirs<array<vec4f>", "out:oSea", "out:oShore"], SEA_CARRY);
    const w = IN_SLICE + 1, ix = new Uint32Array(RINGS * IN_SLICE * 6); let o = 0; for (let r = 0; r < RINGS; r++) for (let c = 0; c < IN_SLICE; c++) { const a = r * w + c; ix.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], o); o += 6; } this.index = d.createBuffer({ size: ix.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(this.index, 0, ix);
    const module = d.createShaderModule({ label: "sea", code: this.binds.wgsl + SEA_DRAW }); this.ready = Promise.all([this.wake.ready, this.ripples.ready, this.heights.ready, this.carry.ready, d.createRenderPipelineAsync({ label: "sea", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: "rgba8unorm" }, { format: "rgba16float" }] }, primitive: { topology: "triangle-list", cullMode: "none" }, depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater-equal" } }).then((p) => { this.pipe = p; })]);
  }
  get views(): Record<string, GPUTextureView> { return { seaMap: this.now[0]!.view, shoreMap: this.shore[0]!.view }; }
  /** Before the frame's numbers are sent: move the squares with the camera, a whole step at a time so that nothing in them swims. */
  private readonly eye = { x: 0, z: 0 }; private last = 0; private dt = 0;
  aim(eye: THREE.Vector3, time: number, jump: boolean): void {
    this.eye.x = eye.x; this.eye.z = eye.z; this.dt = Math.max(0, Math.min(0.1, time - this.last)); this.last = time; const f = this.frame, on = Boolean(this.sea && this.pipe); f.copyWithin(16, 4, 16); f[0] = this.sea?.size ?? 0; f[1] = on ? 1 : 0; f[3] = this.fresh || jump ? 1 : 0; if (!on) { this.under = f[2] = 0; return; } this.fresh = false; this.reach = Math.max(this.least, Math.min(80000, (eye.y - 20) * 60));
    APART.forEach((a, k) => { const s = a * 8; f[4 + k * 4] = Math.round(eye.x / s) * s - (SIDE / 2) * a; f[5 + k * 4] = Math.round(eye.z / s) * s - (SIDE / 2) * a; f[6 + k * 4] = a; f[7 + k * 4] = this.reach; });
    const w = Math.abs(eye.y) < 12 && this.sea!.near(eye.x, eye.z) ? this.sea!.at(eye.x, eye.z, time) : null; this.under = f[2] = w && w.height > w.bed ? Math.max(0, w.height - eye.y) : 0;
  }
  private readonly stirList = new Float32Array((STIRS + 1 + TRAILS * 2) * 4); private trailed = 0; private stirred = 0; private readonly stirs: GPUBuffer;
  /** Something breaks the surface here in this frame: metres across, and how white it leaves the water, 0 to 1. Call it before the frame is drawn, as often as it lasts. */
  stir(x: number, z: number, wide: number, foam: number): void { if (this.stirred >= STIRS || !(foam > 0)) return; this.stirList.set([x, z, Math.max(0.26, wide / 2), Math.min(1, foam)], ++this.stirred * 4); }
  /** White water left from one place to another in this frame: half as wide at each end, and how white. */
  trail(x: number, z: number, X: number, Z: number, wide: number, Wide: number, foam: number, Foam: number): void { if (this.trailed >= TRAILS || !(foam > 0 || Foam > 0)) return; this.stirList.set([x, z, X, Z, wide, Wide, Math.min(1, foam), Math.min(1, Foam)], (STIRS + 1 + this.trailed++ * 2) * 4); }
  step(part: (name: string, f: (p: GPUComputePassEncoder) => void) => void): void {
    if (!this.pipe) { this.stirred = this.trailed = 0; return; } this.stirList[0] = this.stirred; this.stirList[1] = this.trailed; this.device.queue.writeBuffer(this.stirs, 0, this.stirList); this.stirred = this.trailed = 0; this.wake.step((f) => part("sea", f), this.eye, this.dt); this.ripples.step((f) => part("sea", f), this.dt); const n = SIDE / 8; this.now.reverse(); this.shore.reverse();
    part("sea", (p) => { this.heights!.run(p, { F: this.F, bedMap: this.bed!, wakeOf: this.wake.of, wakeNow: this.wake.now, oSum: this.sum.view }, n * 3, n); this.carry!.run(p, { F: this.F, heights: this.sum.view, seaWas: this.now[1]!.view, shoreWas: this.shore[1]!.view, linear: this.linear, stirs: this.stirs, oSea: this.now[0]!.view, oShore: this.shore[0]!.view }, n * 3, n); });
  }
  private readonly frustum = new THREE.Frustum(); private readonly m = new THREE.Matrix4(); private readonly box = new THREE.Box3(); private readonly p = new THREE.Vector3();
  draw(pass: GPURenderPassEncoder, camera: THREE.PerspectiveCamera, F = this.F): void {
    if (!this.pipe) return; this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); pass.setPipeline(this.pipe); pass.setBindGroup(0, this.binds.with({ F, ...this.views, linear: this.linear, hulls: this.wake.kept, outlines: this.wake.outlines, ripOf: this.ripples.of, ripNow: this.ripples.now })); pass.setIndexBuffer(this.index!, "uint32"); const e = camera.position;
    for (let i = 0; i < SLICES; i++) { this.box.makeEmpty().expandByPoint(this.p.set(e.x, -4, e.z)); for (const a of [i, i + 1]) { const t = (a / SLICES) * Math.PI * 2; this.box.expandByPoint(this.p.set(e.x + Math.cos(t) * this.reach, 4, e.z + Math.sin(t) * this.reach)); } if (this.frustum.intersectsBox(this.box)) pass.drawIndexed(RINGS * IN_SLICE * 6, 1, 0, 0, i); }
  }
}
