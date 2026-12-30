// The passes of extras.wgsl.ts and what they keep: the person's hair, the haze, the
// glow. Built once; each costs nothing in a frame that has it switched off.
import * as THREE from "three";
import type { PersonData } from "../../town/person.js";
import { Binds, Kernel, Sheet, type Gpu } from "./device.js";
import * as X from "./extras.wgsl.js";
type Set_ = Record<string, GPUTextureView | GPUSampler | GPUBuffer>;
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
const RAY = ["F", "nodes<array<vec4u>", "tris<array<vec2u>", "instances<array<vec4f>", "lightTable<array<vec4f>", "lightGrid<array<vec2u>", "probes<array<vec2u>", "tex:schedule", "tex:skyMap", "tex:cloudShade", "samp:skySamp"];
export const LEVELS = 6; const CORNERS = new Float64Array(24), BOX = new Float64Array(4);
const boxed = (X: number, Y: number, W: number): void => { const u = (X / W) * 0.5 + 0.5, v = (Y / W) * 0.5 + 0.5; BOX[0] = Math.min(BOX[0]!, u); BOX[1] = Math.min(BOX[1]!, v); BOX[2] = Math.max(BOX[2]!, u); BOX[3] = Math.max(BOX[3]!, v); };

export class Extras {
  readonly ready: Promise<unknown>; private readonly d: GPUDevice; private readonly k: Record<string, Kernel>; private readonly linear: GPUSampler;
  readonly skin: Sheet; readonly lit: Sheet; private haze: Sheet[]; readonly down: Sheet; readonly up: Sheet; readonly blur: Sheet; private readonly blank: GPUTextureView;
  /** Hair, resolved, for the part of the picture `crop` says; premultiplied. */
  readonly hairColour: Sheet; private readonly hairMany: Sheet; private readonly hairDepth: Sheet; private readonly hairSize: Sheet; private solid!: GPURenderPipeline; private draw!: GPURenderPipeline; private readonly drawBinds: Binds; private readonly bodyBinds: Binds;
  private hair: { loose: [number, number]; brows: number; count: number; fixed: number; guides: number; points: number; rest: GPUBuffer; now: GPUBuffer; was: GPUBuffer; lit: GPUBuffer; hairs: GPUBuffer; strands: GPUBuffer; away: GPUBuffer } | null = null; private readonly hairReady: (() => void)[] = [];
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.d = gpu.device), many = (format: GPUTextureFormat): Sheet => new Sheet(d, format, GPUTextureUsage.RENDER_ATTACHMENT, 1, 4); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    this.skin = new Sheet(d); this.lit = new Sheet(d); this.haze = [new Sheet(d), new Sheet(d)]; this.down = new Sheet(d, "rgba16float", undefined, LEVELS); this.up = new Sheet(d, "rgba16float", undefined, LEVELS); this.blur = new Sheet(d); this.hairColour = new Sheet(d); this.hairMany = many("rgba16float"); this.hairDepth = many("depth32float"); this.hairSize = new Sheet(d, "rgba16float");
    const b = new Sheet(d); b.size(1, 1); this.blank = b.view;
    const make = (n: string, l: string[], c: string): Kernel => new Kernel(d, n, l, c), G = ["tex:gColour", "tex:gMotion", "depth:gDepth"];
    this.k = {
      move: make("hair", ["F", "rest<array<vec4f>", "away<array<vec4f>", "now=array<vec4f>", "was=array<vec4f>"], X.HAIR_MOVE), light: make("hair light", [...RAY, "now<array<vec4f>", "lit=array<vec4f>"], X.HAIR_LIGHT), shape: new Kernel(d, "hair shape", ["F", "now<array<vec4f>", "lit<array<vec4f>", "hairs<array<Hair>", "strands=array<vec4u>"], X.HAIR_SHAPE, X.HAIR_TYPES),
      skin: make("skin", ["F", "tex:gColour", "tex:tDirect", "tex:tBounce", "out:oDirect"], X.SKIN), haze: make("haze", [...RAY, "depth:gDepth", "tex:gMotion", "tex:hazeWas", "samp:linear", "out:oHaze"], X.HAZE), air: make("air", ["F", ...G, "tex:lit", "tex:haze", "tex:tDirect", "tex:tBounce", "out:oLit"], X.AIR),
      halve: make("glow down", ["tex:above", "samp:linear", "out:oHalf"], "@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) { let size = textureDimensions(oHalf); if (any(id.xy >= size)) { return; } let uv = (vec2f(id.xy) + 0.5) / vec2f(size); let t = 0.5 / vec2f(size); var c = vec3f(0.0); for (var i = 0; i < 4; i++) { c += min(textureSampleLevel(above, linear, uv + (vec2f(f32(i & 1), f32(i >> 1u)) - 0.5) * t, 0.0).rgb, vec3f(24.0)); } textureStore(oHalf, id.xy, vec4f(c * 0.25, 1.0)); }"),
      lens: make("lens", ["F", "tex:half_", "tex:gMotion", "depth:gDepth", "eye4<vec4f", "samp:linear", "out:oBlur"], X.LENS), rise: make("glow up", ["tex:here", "tex:below", "samp:linear", "out:oHalf"], X.GLOW_UP),
    };
    this.drawBinds = new Binds(d, ["F", "strands<array<vec4u>", "hairs<array<Hair>", "depth:gDepth", "tex:gColour", "tex:size"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, X.HAIR_TYPES); this.bodyBinds = new Binds(d, ["F"], GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT);
    this.ready = Promise.all(Object.values(this.k).map((k) => k.ready));
  }
  /** Give her her hair: positions in the world, ready for the card. */
  async setHair(p: PersonData): Promise<void> {
    const d = this.d, up = (a: ArrayBufferView, usage: number): GPUBuffer => { const b = d.createBuffer({ size: (a.byteLength + 15) & ~15, usage: usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC }); d.queue.writeBuffer(b, 0, a as Uint8Array<ArrayBuffer>); return b; }, S = GPUBufferUsage.STORAGE, n = p.points.length / 4, old = this.hair; this.restyled = true;
    if (old) void d.queue.onSubmittedWorkDone().then(() => { for (const b of [old.rest, old.now, old.was, old.lit, old.hairs, old.strands, old.away]) b.destroy(); });
    this.colour = p.colour; this.hair = { loose: p.loose, brows: p.brows, count: p.count, fixed: p.fixed, guides: p.guides, points: n, rest: up(p.rest, S), away: up(p.out, S), now: up(new Float32Array(n * 8), S), was: up(p.points, S), lit: up(new Float32Array(n * 12), S), hairs: up(p.hairs, S), strands: d.createBuffer({ label: "strands", size: p.count * (X.STEPS + 1) * 16, usage: S }) };
    const loose = p.count - p.fixed; if (this.drawnFor === loose) return; this.drawnFor = loose;
    const drawn = d.createShaderModule({ label: "hair", code: this.drawBinds.wgsl + X.HAIR_DRAW.replaceAll("${count}", String(p.count - p.fixed)) }), solid = d.createShaderModule({ label: "hair body", code: this.bodyBinds.wgsl + X.HAIR_BODY }), depthStencil = { format: "depth32float", depthWriteEnabled: true, depthCompare: "greater" } as const, multisample = { count: 4 };
    [this.draw, this.solid] = await Promise.all([d.createRenderPipelineAsync({ label: "hair", layout: this.drawBinds.layout, vertex: { module: drawn }, fragment: { module: drawn, targets: [{ format: "rgba16float" }] }, primitive: { topology: "triangle-strip" }, depthStencil, multisample }), d.createRenderPipelineAsync({ label: "hair body", layout: this.bodyBinds.layout, vertex: { module: solid, buffers: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x3" }] }] }, fragment: { module: solid, targets: [{ format: "rgba16float", writeMask: 0 }] }, primitive: { topology: "triangle-list" }, depthStencil, multisample })]);
    this.hairReady.forEach((f) => f());
  }
  /** Fewer, wider hairs as she gets smaller: all of them past about 700 pixels of head and shoulders, one in twelve when she is a figure down the street. */
  share = 1; /** The second person's hair. */ colour: number[] = [0, 0, 0];
  get guides(): number { return this.hair?.guides ?? 0; }
  /** New hair, with nothing to carry over. */ restyled = true; private drawnFor = -1; /** What each head of hair can reach of the world this frame. */ readonly reach: THREE.Box3[] = []; /** Whose is in sight. */ private readonly seen = [false, false]; /** Everybody's bodies, for hair to go behind. */ body: { now: GPUBuffer; index: GPUBuffer; count: number } | null = null; /** Which of the bodies' corners those are, if not all: whoever's eyes these are would hide everything from inside. */ only: [number, number] | null = null;
  /** How many frames each has been in sight, to 15, and out of it. */ private readonly age = [0, 0]; private readonly lost = [9, 9];
  /** Whose hair is out of sight, a bit each: nothing is worked out for it but how it moves. Above those, four bits each, how long it has been back: its old light may be of another street. */ get unseen(): number { return (this.seen[0] ? 0 : 1) + (this.seen[1] ? 0 : 2) + this.age[0]! * 4 + this.age[1]! * 64; }
  get hasHair(): boolean { return this.hair !== null && Boolean(this.draw); }
  /** Which part of the picture her hair is in, 0 to 1; null when it is out of sight. Rounded, so the drawing is not remade as she sways. */
  crop(vp: THREE.Matrix4, w: number, h: number): [number, number, number, number] | null {
    if (!this.hair) return null; const e = vp.elements; let x0 = 9, y0 = 9, x1 = -9, y1 = -9, tall = 0;
    // Each head by itself: a box round two people a street apart is the whole picture, and would ask for every hair there is.
    this.seen.fill(false); for (let k = 0; k < this.reach.length; k++) { const r = this.reach[k]!; if (r.isEmpty()) continue; /* The one whose eyes these are. */
      // Of a box that reaches behind the eye, the part in front: a head beside the camera is not all over the picture.
      BOX[0] = BOX[1] = 9; BOX[2] = BOX[3] = -9; for (let c = 0; c < 8; c++) { const x = c & 1 ? r.max.x : r.min.x, y = c & 2 ? r.max.y : r.min.y, z = c & 4 ? r.max.z : r.min.z, o = c * 3; CORNERS[o] = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!; CORNERS[o + 1] = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!; CORNERS[o + 2] = e[3]! * x + e[7]! * y + e[11]! * z + e[15]!; }
      for (let c = 0; c < 8; c++) { const o = c * 3, X = CORNERS[o]!, Y = CORNERS[o + 1]!, Z = CORNERS[o + 2]!; if (Z >= 0.05) boxed(X, Y, Z); for (let s = 1; s < 8; s *= 2) { const q = (c ^ s) * 3, z = CORNERS[q + 2]!; if (!(c & s) && Z < 0.05 !== z < 0.05) { const f = (0.05 - Z) / (z - Z); boxed(X + (CORNERS[q]! - X) * f, Y + (CORNERS[q + 1]! - Y) * f, 0.05); } } }
      const a0 = Math.max(0, BOX[0]!), b0 = Math.max(0, BOX[1]!), a1 = Math.min(1, BOX[2]!), b1 = Math.min(1, BOX[3]!), high = (b1 - b0) * h; if (a1 <= a0 || high < 14) continue; this.seen[k] = true; tall = Math.max(tall, high); x0 = Math.min(x0, a0); y0 = Math.min(y0, b0); x1 = Math.max(x1, a1); y1 = Math.max(y1, b1);
    }
    for (let k = 0; k < 2; k++) { if (this.seen[k]) { /* A head that only dips out at the edge has lost nothing. */ this.age[k] = this.lost[k]! > 5 ? 1 : Math.min(15, this.age[k]! + 1); this.lost[k] = 0; } else this.lost[k]!++; }
    if (!tall) return null;
    // Whole pixels of the shown picture, in steps: a hair keeps its place on the pixel grid from frame to frame.
    const step = 32, a = Math.floor((x0 * w) / step) * step, b = Math.floor((y0 * h) / step) * step, cw = Math.min(w - a, Math.ceil((x1 * w - a) / step) * step), ch = Math.min(h - b, Math.ceil((y1 * h - b) / step) * step); this.share = Math.min(1, Math.max(1 / 12, tall / 700)); const k = Math.min(1, Math.sqrt(2.2e6 / (cw * ch))), W = Math.max(8, Math.round(cw * k)), H = Math.max(8, Math.round(ch * k));
    for (const t of [this.hairColour, this.hairMany, this.hairDepth, this.hairSize]) t.size(W, H); return [a / w, b / h, cw / w, ch / h];
  }
  size(w: number, h: number, W: number, H: number, on: { haze: boolean; glow: boolean }): void { this.skin.size(w, h); this.lit.size(w, h); if (on.haze) for (const t of this.haze) t.size(Math.ceil(w / 2), Math.ceil(h / 2)); if (on.glow) for (const t of [this.down, this.up, this.blur]) t.size(Math.max(64, Math.ceil(W / 2)), Math.max(64, Math.ceil(H / 2))); }
  hairStep(part: Part, ray: Set_): void { const h = this.hair!; part("hair", (p) => { this.k.move!.run(p, { F: this.F, rest: h.rest, away: h.away, now: h.now, was: h.was }, Math.ceil(h.points / X.POINTS / 32)); this.k.light!.run(p, { ...ray, now: h.now, lit: h.lit }, Math.ceil(h.points / 64)); this.k.shape!.run(p, { F: this.F, now: h.now, lit: h.lit, hairs: h.hairs, strands: h.strands }, Math.ceil(h.count / 32)); }); }
  private filmPipe: GPURenderPipeline | null = null;
  private filmed(): GPURenderPipeline { if (this.filmPipe) return this.filmPipe; const module = this.d.createShaderModule({ label: "film over hair", code: this.bodyBinds.wgsl + X.HAIR_FILM }), fade = { srcFactor: "zero", dstFactor: "one-minus-src-alpha" } as const; return (this.filmPipe = this.d.createRenderPipeline({ label: "film over hair", layout: this.bodyBinds.layout, vertex: { module, buffers: [0, 1].map((shaderLocation) => ({ arrayStride: 16, attributes: [{ shaderLocation, offset: 0, format: "float32x4" as const }] })) }, fragment: { module, targets: [{ format: "rgba16float", blend: { color: fade, alpha: fade } }] }, primitive: { topology: "triangle-list" }, depthStencil: { format: "depth32float", depthWriteEnabled: false, depthCompare: "greater" }, multisample: { count: 4 } })); }
  hairDraw(e: GPUCommandEncoder, clock: object, depth: GPUTextureView, colour: GPUTextureView, films: { at: GPUBuffer; normal: GPUBuffer; index: GPUBuffer; count: number }[]): void {
    const h = this.hair!, p = e.beginRenderPass({ label: "hair", colorAttachments: [{ view: this.hairMany.view, resolveTarget: this.hairColour.view, loadOp: "clear", storeOp: "discard" }], depthStencilAttachment: { view: this.hairDepth.view, depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "discard" }, ...clock });
    if (this.body) { p.setPipeline(this.solid); p.setBindGroup(0, this.bodyBinds.with({ F: this.F })); p.setVertexBuffer(0, this.body.now); p.setIndexBuffer(this.body.index, "uint32"); p.drawIndexed(this.only?.[1] ?? this.body.count, 1, this.only?.[0] ?? 0); } p.setPipeline(this.draw); p.setBindGroup(0, this.drawBinds.with({ F: this.F, strands: h.strands, hairs: h.hairs, gDepth: depth, gColour: colour, size: this.hairSize.view })); const verts = ((this.share < X.COARSE ? X.STEPS / 2 : X.STEPS) + 1) * 2, many = h.count - h.fixed; [0, h.loose[0]].forEach((from, k) => { if (this.seen[k]) p.draw(verts, Math.ceil(h.loose[k]! * this.share), 0, from); }); if (this.share > 0.4) { /* Nor their own brows, from behind them. */ const own = !this.only ? -1 : this.only[0] ? 0 : 1; if (this.seen[0] && own !== 0) p.draw(verts, h.brows, 0, many); if (this.seen[1] && own !== 1) p.draw(verts, h.fixed - h.brows, 0, many + h.brows); }
    if (films.length) { p.setPipeline(this.filmed()); p.setBindGroup(0, this.bodyBinds.with({ F: this.F })); for (const f of films) { p.setVertexBuffer(0, f.at); p.setVertexBuffer(1, f.normal); p.setIndexBuffer(f.index, "uint16"); p.drawIndexed(f.count); } } p.end();
  }
  /** Light spread under the skin: stands in for the direct light where the colour goes on. */
  spread(p: GPUComputePassEncoder, X_: number, Y: number, set: Set_): void { this.k.skin!.run(p, { F: this.F, ...set, oDirect: this.skin.view }, X_, Y); }
  hazeStep(part: Part, ray: Set_, depth: GPUTextureView, motion: GPUTextureView): void { const [now, was] = this.haze as [Sheet, Sheet]; part("haze", (p) => this.k.haze!.run(p, { ...ray, gDepth: depth, gMotion: motion, hazeWas: was.view, linear: this.linear, oHaze: now.view }, Math.ceil(now.w / 8), Math.ceil(now.h / 8))); }
  air(p: GPUComputePassEncoder, X_: number, Y: number, haze: boolean, set: Set_): void { this.k.air!.run(p, { F: this.F, ...set, haze: haze ? this.haze[0]!.view : this.blank, oLit: this.lit.view }, X_, Y); if (haze) this.haze.reverse(); }
  glow(p: GPUComputePassEncoder, picture: GPUTextureView): void {
    const n = (t: Sheet, i: number): [number, number] => [Math.ceil(Math.max(1, t.w >> i) / 8), Math.ceil(Math.max(1, t.h >> i) / 8)], { linear } = this; for (let i = 0; i < LEVELS; i++) this.k.halve!.run(p, { above: i ? this.down.mips[i - 1]! : picture, linear, oHalf: this.down.mips[i]! }, ...n(this.down, i));
    for (let i = LEVELS - 2; i >= 0; i--) this.k.rise!.run(p, { here: this.down.mips[i]!, below: i === LEVELS - 2 ? this.down.mips[i + 1]! : this.up.mips[i + 1]!, linear, oHalf: this.up.mips[i]! }, ...n(this.up, i));
  }
  /** Shutter and focus, from the half-size picture the glow has just made. */
  lens(p: GPUComputePassEncoder, set: Set_): void { this.k.lens!.run(p, { F: this.F, ...set, half_: this.down.view, linear: this.linear, oBlur: this.blur.view }, Math.ceil(this.blur.w / 8), Math.ceil(this.blur.h / 8)); }
  get glowView(): GPUTextureView { return this.up.texture ? this.up.mips[0]! : this.blank; }
  /** The picture so blurred that only its broad light and dark are left. */
  get wideView(): GPUTextureView { return this.up.texture ? this.up.mips[LEVELS - 3]! : this.blank; }
  get none(): GPUTextureView { return this.blank; }
}
