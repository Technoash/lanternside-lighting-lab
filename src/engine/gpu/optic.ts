// A scope that magnifies what is truly there. Inside its lens the picture belongs to a second, narrower view of the same world from the
// same eye: drawn with a matrix of its own, laid into the frame's sheets, and from there on light, reflections, haze and the clearer
// picture are worked out for it as for any other part, by one change in how a place in the picture becomes a direction (light.wgsl.ts, rayAt).
import * as THREE from "three";
import { Binds, Sheet, type Clock, type Gpu } from "./device.js";
import { FRAME_FLOATS, SURFACE_WGSL } from "./light.wgsl.js";
/** What whoever holds the weapon says of it (arms/arms.ts), in the world, metres. */
export interface Scope { /** The lens at the eye: its middle and half its width. */ at: THREE.Vector3; wide: number; /** The way the scope looks. */ way: THREE.Vector3; power: number }
const LAY = SURFACE_WGSL + /* wgsl */ `
struct Laid { @location(0) colour: vec4f, @location(1) motion: vec4f, @builtin(frag_depth) depth: f32 };
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(vec2f(f32(i & 1u), f32(i >> 1u)) * 4.0 - 1.0, 0.0, 1.0); }
@fragment fn fs(@builtin(position) p: vec4f) -> Laid { if (!inLens(p.xy / F.size.xy)) { discard; } let at = vec2i(p.xy); return Laid(textureLoad(oneColour, at, 0), textureLoad(oneMotion, at, 0), textureLoad(oneDepth, at, 0)); }`;
export class Optic {
  scope: Scope | null = null; /** The narrow view's own Frame. */ readonly frame: GPUBuffer; readonly camera = new THREE.PerspectiveCamera(); readonly ready: Promise<unknown>; private readonly d: GPUDevice; private readonly binds: Binds; private pipe!: GPURenderPipeline; private readonly colour: Sheet; private readonly motion: Sheet; private readonly depth: Sheet; private readonly data = new Float32Array(FRAME_FLOATS); private readonly was = [0.5, 0.5, 1]; private had = false; private box: [number, number, number, number] | null = null;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.d = gpu.device), both = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING; this.frame = d.createBuffer({ size: FRAME_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.colour = new Sheet(d, "rgba8unorm", both); this.motion = new Sheet(d, "rgba16float", both); this.depth = new Sheet(d, "depth32float", both);
    this.binds = new Binds(d, ["F", "tex:oneColour", "tex:oneMotion", "depth:oneDepth"], GPUShaderStage.FRAGMENT); const module = d.createShaderModule({ label: "scope", code: this.binds.wgsl + LAY });
    this.ready = d.createRenderPipelineAsync({ label: "scope", layout: this.binds.layout, vertex: { module }, fragment: { module, targets: [{ format: "rgba8unorm" }, { format: "rgba16float" }] }, primitive: { topology: "triangle-list" }, depthStencil: { format: "depth32float", depthWriteEnabled: true, depthCompare: "always" } }).then((p) => { this.pipe = p; });
  }
  get on(): boolean { return this.box !== null; }
  /** Frame.optic for this frame, twelve numbers: the lens's middle in the picture, how wide it is in heights of it, and nought; where the scope looks, now and a frame ago; how much it magnifies, now and then, and whether this is the narrow view. */
  aim(f: Float32Array, at: number, c: THREE.PerspectiveCamera, still: THREE.Matrix4, w: number, h: number): void {
    const s = this.scope; f.fill(0, at, at + 12); f[at + 8] = f[at + 9] = 1; this.box = null; if (!s || !this.pipe) { this.had = false; return; }
    const p = V.set(s.at.x, s.at.y, s.at.z, 1).applyMatrix4(still); if (p.w < 0.01) { this.had = false; return; } const x = (p.x / p.w) * 0.5 + 0.5, y = (p.y / p.w) * 0.5 + 0.5, r = (s.wide / p.w) * c.projectionMatrix.elements[5]! * 0.5, q = V.set(s.way.x, s.way.y, s.way.z, 0).applyMatrix4(still); if (q.w <= 0) { this.had = false; return; } const ax = (q.x / q.w) * 0.5 + 0.5, ay = (q.y / q.w) * 0.5 + 0.5, was = this.had ? this.was : [ax, ay, 1];
    f.set([x, y, r, 0, ax, ay, was[0]!, was[1]!, s.power, was[2]!, 0, 0], at); this.was[0] = ax; this.was[1] = ay; this.was[2] = s.power; this.had = true;
    const rx = (r * h) / w, x0 = Math.max(0, Math.floor((x - rx) * w) - 2), y0 = Math.max(0, Math.floor((y - r) * h) - 2), x1 = Math.min(w, Math.ceil((x + rx) * w) + 2), y1 = Math.min(h, Math.ceil((y + r) * h) + 2); if (x1 > x0 && y1 > y0) this.box = [x0, y0, x1 - x0, y1 - y0]; else f[at + 2] = 0;
  }
  /** The same frame with its three pictures of the world drawn larger about where the scope looks. `at` is where Frame.optic begins. */
  fill(f: Float32Array<ArrayBuffer>, at: number, c: THREE.PerspectiveCamera, jitter: THREE.Vector2, w: number, h: number): void {
    const g = this.data; g.set(f); g[at + 11] = 1; const zoom = (from: number, x: number, y: number, M: number): void => { for (let k = 0; k < 4; k++) { const o = from + k * 4, W = f[o + 3]!; g[o] = f[o]! * M + W * x * (1 - M); g[o + 1] = f[o + 1]! * M + W * y * (1 - M); } }, X = f[at + 4]! * 2 - 1, Y = f[at + 5]! * 2 - 1, M = f[at + 8]!, jx = X + (2 * jitter.x) / w, jy = Y + (2 * jitter.y) / h;
    zoom(0, jx, jy, M); zoom(16, X, Y, M); zoom(32, f[at + 6]! * 2 - 1, f[at + 7]! * 2 - 1, f[at + 9]!); this.d.queue.writeBuffer(this.frame, 0, g);
    // For telling what is in it: a camera that sees only that much.
    const n = this.camera, e = n.projectionMatrix.copy(c.projectionMatrix).elements; for (let k = 0; k < 4; k++) { const o = k * 4, W = e[o + 3]!; e[o] = e[o]! * M + W * jx * (1 - M); e[o + 1] = e[o + 1]! * M + W * jy * (1 - M); } n.position.copy(c.position); n.matrixWorldInverse.copy(c.matrixWorldInverse); n.matrixWorld.copy(c.matrixWorld);
  }
  /** Draw the narrow view, and lay it inside the lens. */
  draw(e: GPUCommandEncoder, clock: Clock, w: number, h: number, to: { colour: GPUTextureView; motion: GPUTextureView; depth: GPUTextureView }, world: (p: GPURenderPassEncoder) => void): void {
    this.colour.size(w, h); this.motion.size(w, h); this.depth.size(w, h); const [x, y, W, H] = this.box!, p = e.beginRenderPass({ label: "scope", colorAttachments: [{ view: this.colour.view, loadOp: "clear", storeOp: "store" }, { view: this.motion.view, loadOp: "clear", storeOp: "store" }], depthStencilAttachment: { view: this.depth.view, depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "store" }, ...clock.part("scope") }); p.setScissorRect(x, y, W, H); world(p); p.end();
    const l = e.beginRenderPass({ label: "scope", colorAttachments: [{ view: to.colour, loadOp: "load", storeOp: "store" }, { view: to.motion, loadOp: "load", storeOp: "store" }], depthStencilAttachment: { view: to.depth, depthLoadOp: "load", depthStoreOp: "store" }, ...clock.part("scope") }); l.setScissorRect(x, y, W, H); l.setPipeline(this.pipe); l.setBindGroup(0, this.binds.with({ F: this.F, oneColour: this.colour.view, oneMotion: this.motion.view, oneDepth: this.depth.view })); l.draw(3); l.end();
  }
}
const V = new THREE.Vector4();
