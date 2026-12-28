// The WebGPU device and the small tools every pass is made with. A pass names what it
// binds in one line; its WGSL declarations and its layout both come from that line, so
// they cannot disagree.
import { checkRays } from "./check.js";
import { FRAME_WGSL, plainTraceWgsl } from "./light.wgsl.js";

export interface Gpu { device: GPUDevice; format: GPUTextureFormat; name: string; timed: boolean; /** What the start-up check of the rays found, in words. */ rays: string; raysRight: boolean }
/** What has gone wrong on the card so far, each thing once, for the report under Speed. */
export const wrong: string[] = [];
export const went = (m: string): void => { const s = m.replace(/\s+/g, " ").slice(0, 260); if (wrong.length < 8 && !wrong.includes(s)) wrong.push(s); };
/** The device, or why there is none. */
export async function openGpu(): Promise<Gpu | string> {
  if (!navigator.gpu) return "This browser doesn't offer WebGPU.";
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" }); if (!adapter) return "This browser has WebGPU, but no graphics card it will use.";
    const timed = adapter.features.has("timestamp-query"), device = await adapter.requestDevice({ requiredFeatures: timed ? ["timestamp-query"] : [], requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize } });
    device.addEventListener("uncapturederror", (e) => { const m = (e as GPUUncapturedErrorEvent).error.message; went(m); console.error(`[webgpu] ${m.slice(0, 900)}`); });
    const i = adapter.info, name = [i.vendor, i.architecture, i.description].filter(Boolean).join(" ") || "unnamed", rays = await checkRays(device, /[#&](careful|plain)\b/g.test(location.hash) ? { shared: location.hash.includes("careful"), plain: location.hash.includes("plain") } : null); return { device, format: navigator.gpu.getPreferredCanvasFormat(), name, timed, ...rays };
  } catch (e) { return `WebGPU would not start: ${(e as Error).message}`; }
}

type Resource = GPUTextureView | GPUSampler | GPUBuffer;
const ids = new WeakMap<object, number>(); let nextId = 1;
const idOf = (r: object): number => { let i = ids.get(r); if (!i) ids.set(r, (i = nextId++)); return i; };
/** What a name in a bind list means: `F` the frame, `<array<..>` read, `=type` read and written, `tex:` a colour texture, `depth:`, `array:`, `out:` a half-float target, `samp:`. */
function binding(spec: string, i: number, visibility: number): { name: string; wgsl: string; layout: GPUBindGroupLayoutEntry } {
  const at = `@group(0) @binding(${i})`, e = { binding: i, visibility };
  if (spec === "F") return { name: "F", wgsl: `${at} var<uniform> F: Frame;`, layout: { ...e, buffer: { type: "uniform" } } };
  const m = /^(\w+)([<=:])(.*)$/.exec(spec)!, [, a, sign, b] = m as unknown as [string, string, string, string];
  if (sign === "<") return { name: a, wgsl: `${at} var<storage, read> ${a}: ${b};`, layout: { ...e, buffer: { type: "read-only-storage" } } };
  if (sign === "=") return { name: a, wgsl: `${at} var<storage, read_write> ${a}: ${b};`, layout: { ...e, buffer: { type: "storage" } } };
  if (a === "vol") return { name: b, wgsl: `${at} var ${b}: texture_3d<f32>;`, layout: { ...e, texture: { viewDimension: "3d" } } };
  if (a === "cube") return { name: b, wgsl: `${at} var ${b}: texture_storage_3d<rgba8unorm, write>;`, layout: { ...e, storageTexture: { access: "write-only", format: "rgba8unorm", viewDimension: "3d" } } };
  if (a === "NOW") return { name: a, wgsl: `${at} var<uniform> NOW: ${b};`, layout: { ...e, buffer: { type: "uniform" } } };
  if (a === "tex") return { name: b, wgsl: `${at} var ${b}: texture_2d<f32>;`, layout: { ...e, texture: {} } };
  if (a === "array") return { name: b, wgsl: `${at} var ${b}: texture_2d_array<f32>;`, layout: { ...e, texture: { viewDimension: "2d-array" } } };
  if (a === "depth") return { name: b, wgsl: `${at} var ${b}: texture_depth_2d;`, layout: { ...e, texture: { sampleType: "depth" } } };
  if (a === "out") return { name: b, wgsl: `${at} var ${b}: texture_storage_2d<rgba16float, write>;`, layout: { ...e, storageTexture: { access: "write-only", format: "rgba16float" } } };
  return { name: b, wgsl: `${at} var ${b}: sampler;`, layout: { ...e, sampler: {} } };
}
export class Binds {
  readonly wgsl: string; readonly layout: GPUPipelineLayout; private readonly names: string[]; private readonly group: GPUBindGroupLayout; private readonly made = new Map<string, GPUBindGroup>();
  constructor(readonly device: GPUDevice, list: string[], visibility: number, types = "") {
    const b = list.map((s, i) => binding(s, i, visibility)); this.names = b.map((x) => x.name); this.group = device.createBindGroupLayout({ entries: b.map((x) => x.layout) }); this.layout = device.createPipelineLayout({ bindGroupLayouts: [this.group] });
    this.wgsl = `${list.includes("F") ? FRAME_WGSL : ""}\n${types}\n${b.map((x) => x.wgsl).join("\n")}\n`;
  }
  with(set: Record<string, Resource>): GPUBindGroup {
    const r = this.names.map((n) => { const v = set[n]; if (!v) throw new Error(`nothing bound to ${n}`); return v; }), key = r.map(idOf).join(); let g = this.made.get(key); if (g) return g;
    if (this.made.size > 40) this.made.clear();
    g = this.device.createBindGroup({ layout: this.group, entries: r.map((v, i) => ({ binding: i, resource: v instanceof GPUBuffer ? { buffer: v } : v })) }); this.made.set(key, g); return g;
  }
}
/**
 * A ray keeps a list of the places it has still to look in. Kept in each thread's own memory it is quickest, but
 * Qualcomm's Adreno 800s have been seen to compile that wrongly (small arrays indexed in a loop read back as zeros), and then no
 * ray hits anything. The same list in the group's shared memory is another road to the same answer; gpu/check.ts says which to take.
 */
export interface Way { shared: boolean; plain: boolean }
export const stacks: Way = { shared: false, plain: false };
/** A shader with its walk through the town swapped for the one this card gets right. */
export const suited = (code: string, how: Way = stacks): string => { const c = how.plain ? code.replace(/\/\/<trace (\d+)>[\s\S]*?\/\/<\/trace>/, (_, n: string) => plainTraceWgsl(Number(n))) : code; return how.shared ? sharedStack(c) : c; };
export function sharedStack(code: string): string {
  if (!code.includes("var<private> stack")) return code; const size = /@workgroup_size\(([^)]*)\)/.exec(code)![1]!.split(",").reduce((n, x) => n * Number(x), 1), deep = Math.min(64, Math.floor(16384 / 4 / size));
  return code.replace(/var<private> stack: array<u32, 64>;/, `var<workgroup> stack: array<u32, ${size * deep}>; var<private> lane: u32;`).replaceAll("sp < 63", `sp < ${deep}`).replaceAll("stack[sp]", "stack[lane + u32(sp)]")
    .replace(/fn main\(([^)]*(?:\([^)]*\)[^)]*)*)\) \{/, (_, p: string) => { const own = /@builtin\(local_invocation_index\) (\w+): u32/.exec(p)?.[1]; return `fn main(${p}${own ? "" : ", @builtin(local_invocation_index) lane0: u32"}) { lane = ${own ?? "lane0"} * ${deep}u;`; });
}
async function compiled(device: GPUDevice, name: string, code: string): Promise<GPUShaderModule> {
  const module = device.createShaderModule({ label: name, code }), said = (await module.getCompilationInfo()).messages.filter((m) => m.type === "error");
  if (said.length) { const lines = code.split("\n"); throw new Error(`${name}: ${said.slice(0, 3).map((m) => `${m.message} at "${(lines[m.lineNum - 1] ?? "").slice(Math.max(0, m.linePos - 60), m.linePos + 60)}"`).join("; ")}`); } return module;
}
export class Kernel {
  readonly binds: Binds; private pipeline!: GPUComputePipeline; readonly ready: Promise<void>;
  constructor(device: GPUDevice, readonly name: string, list: string[], code: string, types = "") {
    this.binds = new Binds(device, list, GPUShaderStage.COMPUTE, types); const source = this.binds.wgsl + suited(code);
    this.ready = compiled(device, name, source).then((module) => device.createComputePipelineAsync({ label: name, layout: this.binds.layout, compute: { module } })).then((p) => { this.pipeline = p; }).catch((e: Error) => { const m = `shader "${name}": ${e.message}`; went(m); throw new Error(m); });
  }
  run(pass: GPUComputePassEncoder, set: Record<string, Resource>, x: number | GPUBuffer, y = 1, z = 1): void { pass.setPipeline(this.pipeline); pass.setBindGroup(0, this.binds.with(set)); if (typeof x === "number") pass.dispatchWorkgroups(x, y, z); else pass.dispatchWorkgroupsIndirect(x, y === 1 ? 0 : y); }
}
const HALF = (): number => GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
/** A texture that is remade when its size changes. */
export class Sheet {
  texture!: GPUTexture; view!: GPUTextureView; mips: GPUTextureView[] = []; w = 0; h = 0;
  constructor(private readonly device: GPUDevice, private readonly format: GPUTextureFormat = "rgba16float", private readonly usage = HALF(), private readonly levels = 1, private readonly samples = 1) {}
  size(w: number, h: number): boolean {
    if (this.w === w && this.h === h) return false; this.texture?.destroy(); this.w = w; this.h = h;
    this.texture = this.device.createTexture({ size: [w, h], format: this.format, usage: this.usage, mipLevelCount: this.levels, sampleCount: this.samples }); this.view = this.texture.createView();
    this.mips = this.levels > 1 ? Array.from({ length: this.levels }, (_, i) => this.texture.createView({ baseMipLevel: i, mipLevelCount: 1 })) : [this.view]; return true;
  }
}
/** Milliseconds on the card for each named part of the frame, read back a few frames late. */
export class Clock {
  readonly ms = new Map<string, number>(); private readonly set: GPUQuerySet | null; private readonly resolved: GPUBuffer | null; private readonly free: GPUBuffer[] = []; private names: string[] = []; private made = 0; smooth = true;
  constructor(private readonly gpu: Gpu) { this.set = gpu.timed ? gpu.device.createQuerySet({ type: "timestamp", count: 48 }) : null; this.resolved = gpu.timed ? gpu.device.createBuffer({ size: 48 * 8, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }) : null; }
  get available(): boolean { return this.set !== null; }
  start(): void { this.names = []; }
  part(name: string): { timestampWrites?: GPUComputePassTimestampWrites } { if (!this.set || this.names.length > 23) return {}; const i = this.names.push(name) - 1; return { timestampWrites: { querySet: this.set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } }; }
  /** Before the frame is submitted: copy the times out. Call what it returns after. */
  end(encoder: GPUCommandEncoder): () => void {
    if (!this.set || !this.names.length) return () => {}; let b = this.free.pop(); if (!b) { if (this.made >= 6) return () => {}; this.made++; b = this.gpu.device.createBuffer({ size: 48 * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); }
    const n = this.names.length * 2, names = this.names, to = b; encoder.resolveQuerySet(this.set, 0, n, this.resolved!, 0); encoder.copyBufferToBuffer(this.resolved!, 0, to, 0, n * 8);
    return () => { void to.mapAsync(GPUMapMode.READ).then(() => { const t = new BigInt64Array(to.getMappedRange(0, n * 8)), sum = new Map<string, number>(); let was = t[0]!; names.forEach((k, i) => { /* Parts overlap on some cards (Apple's): count each from when the one before it ended. */ const from = t[i * 2]! > was ? t[i * 2]! : was, to = t[i * 2 + 1]!, d = Number(to - from) / 1e6; if (to > was) was = to; sum.set(k, (sum.get(k) ?? 0) + (d > 0 && d < 5000 ? d : 0)); }); to.unmap(); this.free.push(to); for (const k of this.ms.keys()) if (!sum.has(k)) this.ms.delete(k); for (const [k, v] of sum) { const was = this.ms.get(k); this.ms.set(k, was === undefined || !this.smooth ? v : was + (v - was) * 0.1); } }, () => {}); };
  }
}
