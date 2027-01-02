// Draws three's scene into the surface buffer with WebGPU. three is only the list of
// what there is and where: its meshes, matrices and vertex data are read as they stand,
// and nothing about the scene is kept twice on the CPU.
import * as THREE from "three";
import { isBrushed } from "./stillsteel.wgsl.js";
import { detailLayers, sprays } from "../../town/details.js";
import { surfaceOf } from "../render/surface.js";
import { Binds, type Gpu, stacks, suited } from "./device.js";
import { sheet } from "./glyphs.js";
import { loadGoods, noGoods } from "./goods.js";
import { GOODS_LIT, GOODS_PRINT } from "./goods.wgsl.js";
import { HOLE, LEAFY, SHELLS } from "./surfaces.wgsl.js";
import { markWgsl } from "../../arms/marks.wgsl.js";
import { MARK } from "../../arms/steel.wgsl.js";
import { isWear, WEAR, WEAR_BLEND, wearRough, wearWgsl } from "./wear.wgsl.js";
import { GLASS, MATERIAL_FLOATS, worldWgsl } from "./world.wgsl.js";
/** Matrices rewritten every frame, for whatever is not instanced; the instanced sets follow and stay. */
/** What the tables start with room for: they grow. */ const LOOSE = 8192, MATERIALS = 4096;
interface Slot { buffer: GPUBuffer; offset: number }
/** The same corners with what lies in one buffer bound once: `slots` for each, in the order of `layouts`. */ interface Joined { slots: Slot[]; layouts: GPUVertexBufferLayout[] }
interface Shape { /** The geometry's own notes. */ user?: Record<string, unknown>; buffers: Slot[]; layouts: GPUVertexBufferLayout[]; /** For the world's own pass, without the leaves' place on their card and with it. */ plain: Joined; whole: Joined; /** Clothes of people in the street, with where each corner is on the cutter's paper. */ sewn: Joined | null; key: string; /** A number for that key. */ id: number; index: GPUBuffer | null; wide: boolean; count: number; /** Which writing of a moving one the card has. */ live?: number }
interface Draw { mesh: THREE.Mesh; shape: Shape; slots: Slot[]; pipeline: GPURenderPipeline; first: number; copies: number; late: boolean; order: number }
const over = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" } as const, OVER = { color: over, alpha: over };
type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

export class WorldPass {
  readonly drawn = { triangles: 0, calls: 0 };
  private readonly device: GPUDevice; private readonly world: Binds; private readonly glassBinds: Binds; private readonly pipelines = new Map<number, { p: GPURenderPipeline; order: number }>(); private readonly keys = new Map<string, number>(); private readonly shapes = new WeakMap<THREE.BufferGeometry, Shape>(); private readonly sewn = new WeakMap<THREE.BufferAttribute, { buffer: GPUBuffer; users: number }>();
  private matrices: GPUBuffer; private capacity = 65536; private next = LOOSE; private room = LOOSE; private loose = new Float32Array(LOOSE * 16); private used = 0; private readonly sets = new Map<THREE.InstancedMesh, { first: number; version: number }>();
  private materials: GPUBuffer; private table = new Float32Array(MATERIALS * MATERIAL_FLOATS); /** Places let go of by materials that are gone, and the highest yet used. */ private readonly free: number[] = []; private high = 0; private readonly slots = new Map<THREE.Material, number>();
  private readonly details: GPUTextureView; private readonly leaf: GPUTextureView; /** What is written on the signs (town/signs.ts). */ private lettersView: GPUTextureView; private readonly rich: GPUSampler; private readonly repeated: GPUSampler; private readonly layerOf: Map<THREE.Texture, number>;
  private readonly frustum = new THREE.Frustum(); private readonly narrow = new THREE.Frustum(); private readonly vp = new THREE.Matrix4(); private readonly schedule: GPUTexture; private readonly scheduleView: GPUTextureView; private scheduleVersion = -1;
  constructor(gpu: Gpu, private readonly frame: GPUBuffer, private readonly scheduleTexture: THREE.DataTexture, /** What keeps rain off (rain.ts). */ private readonly top: GPUBuffer) {
    const d = (this.device = gpu.device), both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
    this.world = new Binds(d, ["F", "matrices<array<mat4x4f>", "materials<array<Material>", "tex:schedule", "array:details", "samp:rich", "tex:leafMap", "samp:repeated", "tex:letters", "top<array<f32>", "tex:seaMap", "tex:shoreMap", "tex:lands", "samp:clamped", "tex:glyphs", "array:trodden", "array:goods"], both); this.glassBinds = new Binds(d, ["F", "matrices<array<mat4x4f>", "depth:gDepth", "tex:asked", "top<array<f32>", "nodes<array<vec4u>", "tris<array<vec2u>", "instances<array<vec4f>", "lightTable<array<vec4f>", "lightGrid<array<vec2u>", "probes<array<vec2u>", "tex:schedule", "tex:skyMap", "tex:cloudShade", "samp:skySamp", "tex:seaMap", "tex:shoreMap"], both);
    this.matrices = this.table_(this.capacity * 64); this.materials = this.table_(this.table.byteLength);
    const s = scheduleTexture.image; this.schedule = d.createTexture({ size: [s.width, s.height], format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); this.scheduleView = this.schedule.createView();
    const list = detailLayers(); this.layerOf = new Map(list.map((t, i) => [t, i])); this.details = this.upload(list.map((t) => t.image as HTMLCanvasElement), "rgba8unorm-srgb", list.map((t) => t.userData.bytes as Uint8ClampedArray)).createView({ dimension: "2d-array" }); this.leaf = this.cutOut(sprays()).createView(); this.noneAsked = d.createTexture({ size: [1, 1], format: "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING }).createView(); this.lettersView = this.leaf;
    const linear = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear", addressModeU: "repeat", addressModeV: "repeat" } as const; this.rich = d.createSampler({ ...linear, maxAnisotropy: 16 }); this.repeated = d.createSampler(linear); this.clamped = d.createSampler({ magFilter: "linear", minFilter: "linear" }); this.lands = this.leaf; this.glyphs = this.lettering().createView(); this.goods = noGoods(d).createView({ dimension: "2d-array" });
  }
  /** Pictures on printed goods (goods.ts), fetched when the first thing that has one is drawn. */ private goods: GPUTextureView; private stocked = false;
  private stock(): void { this.stocked = true; void loadGoods(this.device).then((t) => { this.goods = t.createView({ dimension: "2d-array" }); }, (e: Error) => console.error("goods:", e.message)); }
  /** What is written on whatever moves (glyphs.ts). */ private readonly glyphs: GPUTextureView;
  private lettering(): GPUTexture {
    const s = sheet(), levels = 6, t = this.device.createTexture({ size: [s.wide, s.high], format: "rg16float", mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); let w = s.wide, h = s.high, now = s.data;
    for (let level = 0; level < levels; level++) { const half = new Uint16Array(now.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(now[i]!); this.device.queue.writeTexture({ texture: t, mipLevel: level }, half, { bytesPerRow: w * 4 }, [w, h]); const W = w >> 1, H = h >> 1, next = new Float32Array(W * H * 2); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 2; k++) { const a = (y * 2 * w + x * 2) * 2 + k; next[(y * W + x) * 2 + k] = (now[a]! + now[a + 2]! + now[a + w * 2]! + now[a + w * 2 + 2]!) / 4; } now = next; w = W; h = H; } return t;
  }
  /** Where the waves are (seaPass.ts). */ sea: Record<string, GPUTextureView> = {};
  /** The country's map (town/country.ts), once there is one. */ private lands: GPUTextureView; private readonly clamped: GPUSampler;
  /** Prints from above (tracks.ts). */ trodden!: GPUTextureView;
  setLands(m: { side: number; data: Float32Array }): void { const h = new Uint16Array(m.data.length); for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(m.data[i]!); const t = this.device.createTexture({ size: [m.side, m.side], format: "rgba16float", usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); this.device.queue.writeTexture({ texture: t }, h, { bytesPerRow: m.side * 8 }, [m.side, m.side]); this.lands = t.createView(); }
  setLetters(c: HTMLCanvasElement): void { this.lettersView = this.upload([c], "rgba8unorm").createView(); }
  private table_(size: number): GPUBuffer { return this.device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); }
  get scheduleTable(): GPUTextureView { return this.scheduleView; }
  /** Pictures as the layers of one texture, bottom row first as three uploads them, each with its smaller copies averaged as light. */
  private upload(list: HTMLCanvasElement[], format: "rgba8unorm" | "rgba8unorm-srgb", exact?: Uint8ClampedArray[]): GPUTexture {
    const size = list[0]!.width, levels = Math.log2(size) + 1, t = this.device.createTexture({ size: [size, size, list.length], format, mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }), srgb = format.endsWith("srgb");
    const to = Float32Array.from({ length: 256 }, (_, i) => (srgb ? (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4) : i / 255)), from = (v: number): number => Math.round(255 * (srgb ? (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) : v));
    list.forEach((c, layer) => {
      const px = exact?.[layer] ?? c.getContext("2d")!.getImageData(0, 0, size, size).data; let w = size, now = new Float32Array(size * size * 4);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let k = 0; k < 4; k++) { const v = px[((size - 1 - y) * size + x) * 4 + k]!; now[(y * size + x) * 4 + k] = k < 3 ? to[v]! : v / 255; }
      for (let level = 0; level < levels; level++) {
        const out = new Uint8Array(w * w * 4); for (let i = 0; i < out.length; i++) out[i] = i % 4 < 3 ? from(now[i]!) : Math.round(now[i]! * 255); this.device.queue.writeTexture({ texture: t, mipLevel: level, origin: [0, 0, layer] }, out, { bytesPerRow: w * 4 }, [w, w]);
        const h = w >> 1; if (!h) break; const half = new Float32Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) { const a = (y * 2 * w + x * 2) * 4 + k; half[(y * h + x) * 4 + k] = (now[a]! + now[a + 4]! + now[a + w * 4]! + now[a + w * 4 + 4]!) / 4; } now = half; w = h;
      }
    }); return t;
  }
  /** Something with holes in it. Averaged as it is, a leaf far off is half there and all of its card is drawn, or none: each smaller copy is made as full as the first, and colour is kept apart from holes. */
  private cutOut(c: HTMLCanvasElement): GPUTexture {
    const S = c.width, px = c.getContext("2d")!.getImageData(0, 0, S, S).data, levels = Math.log2(S) - 1, t = this.device.createTexture({ size: [S, S], format: "rgba8unorm", mipLevelCount: levels, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }), list: { w: number; a: Float32Array }[] = [];
    let w = S, now = new Float32Array(S * S * 4), full = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4, a = px[i + 3]! / 255; for (let k = 0; k < 3; k++) now[o + k] = (px[i + k]! / 255) * a; now[o + 3] = a; if (a >= HOLE) full++; } const share = full / (S * S);
    for (let l = 0; l < levels; l++) { list.push({ w, a: now }); const h = w >> 1, half = new Float32Array(h * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < h; x++) for (let k = 0; k < 4; k++) { const i = (y * 2 * w + x * 2) * 4 + k; half[(y * h + x) * 4 + k] = (now[i]! + now[i + 4]! + now[i + w * 4]! + now[i + w * 4 + 4]!) / 4; } now = half; w = h; }
    // From the smallest up: where there is no leaf, the colour of the nearest.
    let under: { w: number; a: Float32Array } | null = null; for (let l = levels - 1; l >= 0; l--) {
      const { w, a } = list[l]!, order = Float32Array.from({ length: w * w }, (_, i) => a[i * 4 + 3]!).sort(), edge = Math.max(0.02, order[Math.min(w * w - 1, Math.floor(w * w * (1 - share)))]!), k = l ? HOLE / edge : 1, out = new Uint8Array(w * w * 4), kept = new Float32Array(w * w * 4);
      for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, A = a[i + 3]!, u: number = under ? ((y >> 1) * under.w + (x >> 1)) * 4 : 0; for (let j = 0; j < 3; j++) { kept[i + j] = A > 0.01 ? a[i + j]! / A : under ? under.a[u + j]! : 0.6; out[i + j] = Math.round(Math.min(1, kept[i + j]!) * 255); } out[i + 3] = Math.round(Math.min(1, A * k) * 255); }
      this.device.queue.writeTexture({ texture: t, mipLevel: l }, out, { bytesPerRow: w * 4 }, [w, w]); under = { w, a: kept };
    } return t;
  }
  private buffer(data: ArrayBufferView, usage: number): GPUBuffer { const b = this.device.createBuffer({ size: (data.byteLength + 3) & ~3, usage: usage | GPUBufferUsage.COPY_DST, mappedAtCreation: true }); new Uint8Array(b.getMappedRange()).set(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)); b.unmap(); return b; }
  /** Whether blades stand on the lawns, which then draw what is under them (grass.wgsl.ts). */ grassy = false;
  shape(g: THREE.BufferGeometry): Shape {
    const s = this.shapes.get(g); if (!s) return this.shaped(g); if (g.userData.live !== undefined && s.live !== g.userData.live) this.rewritten(g, s); return s;
  }
  /** Moved on the processor: position and normal are the first two, and written anew. */
  private rewritten(g: THREE.BufferGeometry, s: Shape): void { s.live = g.userData.live as number; ["position", "normal"].forEach((n, i) => this.device.queue.writeBuffer(s.buffers[i]!.buffer, 0, (g.getAttribute(n) as THREE.BufferAttribute).array as Float32Array<ArrayBuffer>)); }
  /** What does not move is laid out corner by corner, everything about one side by side: there are hundreds of draws a frame, and then each has one buffer to bind in place of three. */
  private shaped(g: THREE.BufferGeometry): Shape {
    let s: Shape; const names = ["position", "normal", "tint", "leafUv"].filter((n) => g.hasAttribute(n)), made = new Map<ArrayBufferLike, GPUBuffer>();
    s = { buffers: [], layouts: [], plain: { slots: [], layouts: [] }, whole: { slots: [], layouts: [] }, sewn: null, key: "", id: 0, index: null, wide: false, count: 0 };
    const all = names.map((n) => { const a = g.getAttribute(n) as Attribute, inter = a instanceof THREE.InterleavedBufferAttribute, array = (inter ? a.data.array : a.array) as Uint16Array, bytes = array.BYTES_PER_ELEMENT, stride = (inter ? a.data.stride : a.itemSize) * bytes, offset = (inter ? a.offset : 0) * bytes;
      const format: GPUVertexFormat = array instanceof Uint16Array ? "unorm16x4" : (array as unknown) instanceof Int8Array ? "snorm8x4" : (array as unknown) instanceof Uint8Array ? "unorm8x4" : a.itemSize === 2 ? "float32x2" : a.itemSize === 4 ? "float32x4" : "float32x3"; return { n, array, stride, offset, format, words: { unorm16x4: 2, snorm8x4: 1, unorm8x4: 1, float32x2: 2, float32x4: 4, float32x3: 3 }[format]! }; });
    const count = g.getAttribute("position").count, wide = all.reduce((k, a) => k + a.words, 0), still = g.userData.live === undefined && all[0]!.format !== "float32x4" /* a clear coat's, which others read as they lie */ && all.every((a) => !((a.array.byteOffset + a.offset) % 4) && !(a.stride % 4) && a.offset + (count - 1) * a.stride + a.words * 4 <= a.array.byteLength);
    if (still) { const to = new Uint32Array(count * wide); let at = 0; for (const a of all) { const from = new Uint32Array(a.array.buffer, a.array.byteOffset + a.offset, (count - 1) * (a.stride / 4) + a.words), step = a.stride / 4; for (let k = 0; k < a.words; k++) for (let v = 0, i = k, o = at + k; v < count; v++, i += step, o += wide) to[o] = from[i]!; a.offset = at * 4; a.stride = wide * 4; at += a.words; } const b = this.buffer(to, GPUBufferUsage.VERTEX); for (const a of all) { a.array = to as never; made.set(to.buffer, b); } }
    for (const { n, array, stride, offset, format } of all) {
      let b = made.get(array.buffer); if (!b) made.set(array.buffer, (b = this.buffer(array, GPUBufferUsage.VERTEX))); s.buffers.push({ buffer: b, offset: 0 }); s.layouts.push({ arrayStride: stride, attributes: [{ shaderLocation: ["position", "normal", "tint", "leafUv"].indexOf(n), offset, format }] }); s.key += `${n[0]}${format}${stride}`;
      for (const j of n === "leafUv" ? [s.whole] : [s.plain, s.whole]) { const l = s.layouts.at(-1)!, k = j.slots.findIndex((x, i) => x.buffer === b && j.layouts[i]!.arrayStride === stride); if (k < 0) { j.slots.push(s.buffers.at(-1)!); j.layouts.push({ ...l, attributes: [...l.attributes] }); } else (j.layouts[k]!.attributes as GPUVertexAttribute[]).push(...l.attributes); if (j === s.whole) s.key += `@${k < 0 ? j.slots.length - 1 : k}+${offset}`; }
    }
    /* Clothes of people in the street (town/crowd.ts): where each corner is at rest and on the cutter's paper. One table for every moment of a body, so it stays by itself, to be bound beside the rest, and is kept until the last of them goes. */
    const cut = g.getAttribute("sewn") as THREE.BufferAttribute | undefined; if (cut) { const had = this.sewn.get(cut) ?? { buffer: this.buffer(cut.array as Uint8Array, GPUBufferUsage.VERTEX), users: 0 }; had.users++; this.sewn.set(cut, had); s.key += "sewn"; s.sewn = { slots: [...s.plain.slots, { buffer: had.buffer, offset: 0 }], layouts: [...s.plain.layouts, { arrayStride: 28, attributes: [{ shaderLocation: 5, offset: 0, format: "float32x2" }, { shaderLocation: 6, offset: 8, format: "unorm8x4" }, { shaderLocation: 7, offset: 12, format: "unorm8x4" }, { shaderLocation: 3, offset: 16, format: "float32x3" }] }] }; }
    s.id = this.named(s.key);
    s.user = g.userData; if (g.index) { s.index = this.buffer(g.index.array, GPUBufferUsage.INDEX); s.wide = g.index.array instanceof Uint32Array; s.count = g.index.count; } else s.count = count;
    const kept = s; g.addEventListener("dispose", () => { for (const b of kept.buffers) b.buffer.destroy(); if (cut) { const had = this.sewn.get(cut)!; if (--had.users === 0) { had.buffer.destroy(); this.sewn.delete(cut); } } kept.index?.destroy(); this.shapes.delete(g); }); this.shapes.set(g, s); return s;
  }
  private named(key: string): number { let i = this.keys.get(key); if (i === undefined) this.keys.set(key, (i = this.keys.size)); return i; }
  /** The people's vertices, already in the world: this frame's, last frame's, and at rest. */
  people: { now: GPUBuffer; before: GPUBuffer; rest: GPUBuffer } | null = null;
  private posed(mesh: THREE.Mesh): Shape { const at = (mesh.userData.posed as number) * 16, p = this.people!, s = this.shapes.get(mesh.geometry) ?? this.stood(mesh.geometry, at), b = s.buffers; b[0]!.buffer = p.now; b[2]!.buffer = p.before; b[3]!.buffer = p.rest; b[0]!.offset = b[2]!.offset = b[3]!.offset = at; return s; }
  private stood(g: THREE.BufferGeometry, at: number): Shape {
    let s: Shape; const p = this.people!; { const t = g.getAttribute("tint") as THREE.BufferAttribute, V = "float32x3" as const; const cut = g.getAttribute("cut") as THREE.BufferAttribute | undefined; const none: Joined = { slots: [], layouts: [] }; s = { key: cut ? "posed-cut" : "posed", id: this.named(cut ? "posed-cut" : "posed"), plain: none, whole: none, sewn: null, index: this.buffer(g.index!.array, GPUBufferUsage.INDEX), wide: true, count: g.index!.count, buffers: [{ buffer: p.now, offset: at }, { buffer: this.buffer(t.array as Uint8Array, GPUBufferUsage.VERTEX), offset: 0 }, { buffer: p.before, offset: at }, { buffer: p.rest, offset: at }], layouts: [{ arrayStride: 16, attributes: [{ shaderLocation: 0, offset: 0, format: V }, { shaderLocation: 1, offset: 12, format: "snorm8x4" }] }, { arrayStride: 4, attributes: [{ shaderLocation: 2, offset: 0, format: "unorm8x4" }] }, { arrayStride: 16, attributes: [{ shaderLocation: 3, offset: 0, format: V }] }, { arrayStride: 16, attributes: [{ shaderLocation: 4, offset: 0, format: V }] }] };
      if (cut) { s.buffers.push({ buffer: this.buffer(cut.array as Uint8Array, GPUBufferUsage.VERTEX), offset: 0 }); s.layouts.push({ arrayStride: 16, attributes: [{ shaderLocation: 5, offset: 0, format: "float32x2" }, { shaderLocation: 6, offset: 8, format: "unorm8x4" }, { shaderLocation: 7, offset: 12, format: "unorm8x4" }] }); }
      const kept = s; g.addEventListener("dispose", () => { kept.buffers[1]!.buffer.destroy(); kept.buffers[4]?.buffer.destroy(); kept.index?.destroy(); this.shapes.delete(g); }); this.shapes.set(g, s); }
    return s;
  }
  /** What wear pulls the roughness under it towards, for each pipeline that draws it. */ private readonly rubbed = new Map<GPURenderPipeline, number>();
  private pipeline(shape: Shape, m: THREE.MeshStandardMaterial, moves: boolean, shell = 0): { p: GPURenderPipeline; order: number } {
    // Asked for every draw of every frame: a number, not a text put together each time.
    const f = surfaceOf(m), mark = f.more === MARK, worn = isWear(f.more), sewn = shape.sewn !== null && moves && f.car !== undefined, key = shape.id * 8192 + (worn ? 30 + (f.more & 1) /* no shell of a hedge */ : shell) * 256 + m.side * 64 + (sewn ? 32 : 0) + (f.leaf ? 16 : 0) + (f.detail !== null ? 8 : 0) + (moves ? 4 : 0) + (m.polygonOffset ? 2 : 0) + (mark ? 1 : 0), had = this.pipelines.get(key); if (had) return had;
    const o = { leaf: f.leaf, detail: f.detail !== null, moves, posed: shape.key.startsWith("posed"), cut: shape.key === "posed-cut" || sewn, both: m.side === THREE.DoubleSide, over: m.polygonOffset, shell };
    const module = this.device.createShaderModule({ label: "world", code: `${this.world.wgsl}${worn ? wearWgsl() : mark ? markWgsl() : worldWgsl(o)}` });
    const p = this.device.createRenderPipeline({ label: "world", layout: this.world.layout, vertex: { module, buffers: o.posed ? shape.layouts : (sewn ? shape.sewn! : o.leaf ? shape.whole : shape.plain).layouts }, fragment: { module, targets: worn ? [{ format: "rgba8unorm", blend: WEAR_BLEND }, { format: "rgba16float", writeMask: 0 }] : mark ? /* Laid over what is there: its colour and which way it faces, and nothing else. */ [{ format: "rgba8unorm", blend: OVER, writeMask: 7 }, { format: "rgba16float", blend: OVER, writeMask: 3 }] : [{ format: "rgba8unorm" }, { format: "rgba16float" }] },
      // The picture is drawn bottom row first, so what winds one way in the world winds the other way here.
      primitive: { topology: "triangle-list", frontFace: "cw", cullMode: m.side === THREE.DoubleSide ? "none" : "back" }, depthStencil: { format: "depth32float", depthWriteEnabled: !mark && !worn, depthCompare: "greater-equal", ...(m.polygonOffset && { depthBias: -m.polygonOffsetUnits, depthBiasSlopeScale: -m.polygonOffsetFactor }) } });
    if (worn) this.rubbed.set(p, wearRough(m.roughness)); const made = { p, order: this.pipelines.size }; this.pipelines.set(key, made); return made;
  }
  private slot(m: THREE.Material): number { let i = this.slots.get(m); if (i === undefined) { i = this.free.pop() ?? this.high++; if ((i + 1) * MATERIAL_FLOATS > this.table.length) { const more = new Float32Array(this.table.length * 2); more.set(this.table); this.table = more; this.materials.destroy(); this.materials = this.table_(more.byteLength); } this.slots.set(m, i); const gone = (): void => { m.removeEventListener("dispose", gone); const at = this.slots.get(m); if (at !== undefined) { this.slots.delete(m); this.free.push(at); } }; m.addEventListener("dispose", gone); } return i; }
  /** Twice the room for what is placed one at a time. Those placed many at a time lie after it, so they move up and are sent again. */
  private grow(): void { this.room *= 2; const more = new Float32Array(this.room * 16); more.set(this.loose); this.loose = more; this.sets.clear(); this.next = this.room; if (this.room * 2 > this.capacity) { while (this.room * 2 > this.capacity) this.capacity *= 2; this.matrices.destroy(); this.matrices = this.table_(this.capacity * 64); } }
  /** A matrix's place in the table, with its material's number tucked into it. */
  private put(m: THREE.Matrix4, material: number, a = 0, b = 0): number { const i = this.used++; if (i >= this.room) this.grow(); this.loose.set(m.elements, i * 16); this.loose[i * 16 + 3] = material; this.loose[i * 16 + 7] = a; this.loose[i * 16 + 11] = b; return i; }
  private instanced(mesh: THREE.InstancedMesh, material: number): number {
    const room = mesh.instanceMatrix.count; let s = this.sets.get(mesh); if (!s) { this.sets.set(mesh, (s = { first: this.next, version: -1 })); this.next += room; }
    if (this.next > this.capacity) { while (this.next > this.capacity) this.capacity *= 2; this.matrices.destroy(); this.matrices = this.table_(this.capacity * 64); for (const x of this.sets.values()) x.version = -1; }
    if (s.version !== mesh.instanceMatrix.version) { s.version = mesh.instanceMatrix.version; const a = (mesh.instanceMatrix.array as Float32Array).slice(0, mesh.count * 16); for (let i = 3; i < a.length; i += 16) a[i] = material; this.device.queue.writeBuffer(this.matrices, s.first * 64, a); }
    return s.first;
  }
  private readonly draws: Draw[] = []; /** Every record there has been, used again each frame: a thousand new ones a frame are cleared up in the middle of one. */ private readonly records: Draw[] = []; private readonly seen = new Set<THREE.MeshStandardMaterial>(); private readonly centre = new THREE.Vector3();
  private add(mesh: THREE.Mesh, shape: Shape, slots: Slot[], pipeline: GPURenderPipeline, first: number, copies: number, late: boolean, order: number): void { const n = this.draws.length, d = this.records[n]; if (!d) { this.draws.push((this.records[n] = { mesh, shape, slots, pipeline, first, copies, late, order })); return; } d.mesh = mesh; d.shape = shape; d.slots = slots; d.pipeline = pipeline; d.first = first; d.copies = copies; d.late = late; d.order = order; this.draws.push(d); }
  /** Brushed steel that stands still is in view (stillsteel.wgsl.ts). */ steel = false;
  /** Read the scene: what is in view, and everything the card needs to draw it. */
  gather(scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.used > this.room / 2) this.grow(); /* before it is needed, and not halfway through */
    this.frustum.setFromProjectionMatrix(this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); this.draws.length = 0; this.used = 0; this.steel = false; const seen = this.seen; seen.clear();
    for (let pass = 0; pass < 8; pass++) { // Again if a table of matrices had to grow, which empties it.
      const room = this.room;
      const capacity = this.capacity;
      scene.traverseVisible((o) => {
        const mesh = o as THREE.Mesh; if (!mesh.isMesh) return; const copies = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1; if (!copies || (mesh.frustumCulled && !this.frustum.intersectsObject(mesh))) return;
        const m = mesh.material as THREE.MeshStandardMaterial, prev = surfaceOf(m).prev, posed = mesh.userData.posed !== undefined; if (posed && !this.people) return; const shape = posed ? this.posed(mesh) : this.shape(mesh.geometry), i = this.slot(m); seen.add(m); let first: number;
        if ((mesh as THREE.InstancedMesh).isInstancedMesh) first = this.instanced(mesh as THREE.InstancedMesh, i); else { /* A passer's head, turned on a body that is one shape: how far, how far a moment ago, and where the neck is (NOD). */ const nod = prev ? (mesh.userData.nod as number[] | undefined) : undefined; first = this.put(mesh.matrixWorld, i, posed ? (mesh.userData.who as number) : nod ? nod[0]! : 0, nod ? nod[2]! : 0); if (prev) this.put(prev.value, i, nod ? nod[1]! : 0, nod ? nod[2]! : 0); }
        const f = surfaceOf(m); if (!prev && isBrushed(f.more)) this.steel = true; if (!this.stocked && (f.more === GOODS_PRINT || f.more === GOODS_LIT)) this.stock(); const slots = posed ? shape.buffers : (shape.sewn && prev !== null && f.car !== undefined ? shape.sewn : f.leaf ? shape.whole : shape.plain).slots, { p: pipeline, order } = this.pipeline(shape, m, prev !== null); this.centre.copy(mesh.geometry.boundingSphere?.center ?? this.centre.set(0, 0, 0)).applyMatrix4(mesh.matrixWorld);
        this.add(mesh, shape, slots, pipeline, first, copies, mesh.renderOrder > 0 || isWear(f.more) /* after all it may lie on */, (isWear(f.more) ? 1e12 + (f.more === WEAR ? 1e6 : 0) /* last, and what is rubbed smooth before what is dirty or gone */ : order * 1e6) + Math.min(9e5, this.centre.distanceTo(camera.position)));
        // A hedge close by: its leaves stand out from its shape, layer on layer.
        if (f.more === LEAFY && !f.leaf && (copies > 1 || (mesh as THREE.InstancedMesh).isInstancedMesh || this.centre.distanceTo(camera.position) - (mesh.geometry.boundingSphere?.radius ?? 0) * mesh.matrixWorld.getMaxScaleOnAxis() < 34)) for (let k = 1; k <= SHELLS; k++) { const p = this.pipeline(shape, m, false, k); this.add(mesh, shape, slots, p.p, first, copies, false, p.order * 1e6); }
      });
      if (capacity === this.capacity && room === this.room) break; this.draws.length = 0; this.used = 0;
    }
    this.draws.sort((a, b) => a.late === b.late ? (a.order < b.order ? -1 : a.order > b.order ? 1 : 0) : a.late ? 1 : -1);
    for (const m of seen) { const i = this.slot(m) * MATERIAL_FLOATS, f = surfaceOf(m), e = m.emissive, k = m.emissiveIntensity; const T = this.table; T[i] = m.color.r; T[i + 1] = m.color.g; T[i + 2] = m.color.b; T[i + 3] = m.roughness; T[i + 4] = e.r * k; T[i + 5] = e.g * k; T[i + 6] = e.b * k; T[i + 7] = f.kind; T[i + 8] = f.detail ? this.layerOf.get(f.detail)! : ((m.userData.slip as number | undefined) ?? 0); T[i + 9] = f.scale; T[i + 10] = f.more; T[i + 11] = this.grassy ? 1 : 0; for (let j = 0; j < 4; j++) T[i + 12 + j] = f.car ? f.car[j]! : 0; }
    const q = this.device.queue; q.writeBuffer(this.materials, 0, this.table, 0, this.high * MATERIAL_FLOATS);
    if (this.scheduleVersion !== this.scheduleTexture.version) { this.scheduleVersion = this.scheduleTexture.version; const s = this.scheduleTexture.image; q.writeTexture({ texture: this.schedule }, s.data as unknown as Uint8Array<ArrayBuffer>, { bytesPerRow: s.width * 4 }, [s.width, s.height]); }
  }
  /** The see-through panes in view: their draws, gathered after the rest so one upload serves both. */
  gatherGlass(scene: THREE.Scene): void { this.panes.length = 0; this.movingGlass = false; for (const root of scene.children) for (const o of root.children) { const mesh = o as THREE.Mesh; const own = mesh.userData.pane as [number, number, number] | undefined; /* what kind it is, where it is not a town's window (craft.wgsl.ts) */ if (root.visible && mesh.visible && (!mesh.frustumCulled || this.frustum.intersectsObject(mesh))) { if (own?.[0] === 1) this.movingGlass = true; this.panes.push({ shape: this.shape(mesh.geometry), first: this.put(mesh.matrixWorld, own?.[0] ?? 0, own?.[1], own?.[2]), moves: own?.[0] === 1, film: own?.[0] === 4 }); } } this.device.queue.writeBuffer(this.matrices, 0, this.loose, 0, this.used * 16); }
  private readonly panes: { shape: Shape; first: number; moves: boolean; film: boolean }[] = []; /** Whether any of it is on something that moves. */ movingGlass = false;
  /** Clothes of clear plastic among them. */ films(): { at: GPUBuffer; normal: GPUBuffer; index: GPUBuffer; count: number }[] { return this.panes.filter((p) => p.film).map(({ shape: s }) => ({ at: s.buffers[0]!.buffer, normal: s.buffers[1]!.buffer, index: s.index!, count: s.count })); }
  get hasGlass(): boolean { return this.panes.length > 0; }
  /** What is bound already in this pass, so as not to say it again. */ private readonly bound: (Slot | null)[] = []; private indexed: GPUBuffer | null = null;
  private one(pass: GPURenderPassEncoder, s: Shape, first: number, copies: number, slots: Slot[], many = slots.length): void {
    for (let i = 0; i < many; i++) { const b = slots[i]!; if (this.bound[i] !== b) { pass.setVertexBuffer(i, b.buffer, b.offset); this.bound[i] = b; } } if (s.index) { if (this.indexed !== s.index) pass.setIndexBuffer((this.indexed = s.index), s.wide ? "uint32" : "uint16"); const runs = s.user?.runs as [number, number][] | undefined; if (runs) { /* A cut mesh: only its large things and the blocks in sight (town/loading.ts). */ for (const [a, n] of runs) { pass.drawIndexed(n, copies, a, 0, first); this.drawn.calls++; this.drawn.triangles += (n / 3) * copies; } return; } pass.drawIndexed(s.count, copies, 0, 0, first); } else pass.draw(s.count, copies, 0, first);
    this.drawn.calls++; this.drawn.triangles += (s.count / 3) * copies;
  }
  /** `through`: the view in a scope (optic.ts), which leaves out what is held in front of the eye. */
  render(pass: GPURenderPassEncoder, through?: { frame: GPUBuffer; camera: THREE.PerspectiveCamera }): void {
    this.bound.length = 0; this.indexed = null; if (!through) this.drawn.calls = this.drawn.triangles = 0; else this.narrow.setFromProjectionMatrix(this.vp.multiplyMatrices(through.camera.projectionMatrix, through.camera.matrixWorldInverse)); pass.setBindGroup(0, this.world.with({ F: through?.frame ?? this.frame, matrices: this.matrices, materials: this.materials, schedule: this.scheduleView, details: this.details, rich: this.rich, leafMap: this.leaf, repeated: this.repeated, letters: this.lettersView, top: this.top, lands: this.lands, clamped: this.clamped, glyphs: this.glyphs, trodden: this.trodden, goods: this.goods, ...this.sea })); let was: GPURenderPipeline | null = null;
    for (const d of this.draws) { if (through && (d.mesh.userData.own || (d.mesh.frustumCulled && !this.narrow.intersectsObject(d.mesh)))) continue; if (d.pipeline !== was) { pass.setPipeline((was = d.pipeline)); const r = this.rubbed.get(was); if (r !== undefined) pass.setBlendConstant([0, 0, 0, r]); } this.one(pass, d.shape, d.first, d.copies, d.slots); }
  }
  /** For a view nothing was asked for: every pane asks itself. */ readonly noneAsked: GPUTextureView;
  private glassModule: GPUShaderModule | null = null; private readonly glassPipelines = new Map<string, GPURenderPipeline>();
  private glassPipeline(shape: Shape, asks: boolean): GPURenderPipeline {
    const key = shape.key + (asks ? " asks" : ""); let p = this.glassPipelines.get(key); if (p) return p; const module = (this.glassModule ??= this.device.createShaderModule({ label: "glass", code: suited(this.glassBinds.wgsl + GLASS, { ...stacks, shared: false }) })), blend = { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" } as const;
    p = this.device.createRenderPipeline({ label: `glass${asks ? ", asking" : ""}`, layout: this.glassBinds.layout, vertex: { module, buffers: shape.layouts.slice(0, 2) }, fragment: { module, entryPoint: asks ? "ask" : "fs", targets: [asks ? { format: "rgba16float" } : { format: "rgba16float", blend: { color: blend, alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" } } }] }, primitive: { topology: "triangle-list", cullMode: "none" }, ...(asks ? { depthStencil: { format: "depth32float" as const, depthCompare: "greater" as const, depthWriteEnabled: true } } : {}) }); this.glassPipelines.set(key, p); return p;
  }
  /** `asked`: what the panes that move show, from `ask` in GLASS, or without it that very picture is what is drawn, half as wide and high. */
  renderGlass(pass: GPURenderPassEncoder, depth: GPUTextureView, asked: GPUTextureView | null, ray: Record<string, GPUBindingResource | GPUBuffer>, frame = this.frame): void {
    this.bound.length = 0; this.indexed = null; pass.setBindGroup(0, this.glassBinds.with({ F: frame, matrices: this.matrices, gDepth: depth, asked: asked ?? this.noneAsked, top: this.top, ...ray } as never)); let was: GPURenderPipeline | null = null; for (const p of this.panes) { if (!asked && !p.moves) continue; const q = this.glassPipeline(p.shape, !asked); if (q !== was) pass.setPipeline((was = q)); this.one(pass, p.shape, p.first, 1, p.shape.buffers, 2); }
  }
}
