// The card's side of the people: their vertices, bones and cloth, and the passes that
// move them (people.wgsl.ts). Remade when somebody changes clothes.
import { Kernel, type Gpu } from "./device.js";
import * as W from "./people.wgsl.js";
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
/** Everybody's bodies end to end, as the card wants them (town/person.ts makes this). */
export interface Bodies { rest: Float32Array; bind: Uint32Array; aux: Uint32Array; net: Float32Array; cloth: Uint32Array; index: Uint32Array; /** Where every point was before somebody was made of the body it is on (town/folk): what is drawn on skin is drawn by that. */ own?: Float32Array }
const HOLDS = 16, HANGS = 22, /** The last of them, of their own kind. */ ENDS = 12, /** Even, as the others: what comes out has to be in the same place. */ SOFTS = 6;
export class People {
  readonly ready: Promise<unknown>; private readonly d: GPUDevice; private readonly k: Record<string, Kernel>; private b: Record<"rest" | "bind" | "aux" | "net" | "goal" | "now" | "was" | "pins" | "spare" | "cloth" | "index" | "posed" | "before", GPUBuffer> & { own?: GPUBuffer } | null = null; private readonly bones: GPUBuffer; private verts = 0; private points = 0; private cloths = 0; indices = 0; private fresh = true;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.d = gpu.device), make = (n: string, l: string[], c: string): Kernel => new Kernel(d, n, l, c); this.bones = d.createBuffer({ size: W.BONE_ROWS * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    this.k = {
      goal: make("cloth goal", ["net0<array<vec4f>", "bones<array<mat4x4f>", "goal=array<vec4f>"], W.NET_GOAL), step: make("cloth step", ["F", "net0<array<vec4f>", "bones<array<mat4x4f>", "goal<array<vec4f>", "now=array<vec4f>", "was=array<vec4f>", "pins<array<vec4f>"], W.NET_STEP), hold: make("cloth hold", ["net0<array<vec4f>", "bones<array<mat4x4f>", "goal<array<vec4f>", "src<array<vec4f>", "dst=array<vec4f>", "pins<array<vec4f>"], W.NET_HOLD), hang: make("cloth hang", ["net0<array<vec4f>", "bones<array<mat4x4f>", "goal<array<vec4f>", "src<array<vec4f>", "dst=array<vec4f>", "pins<array<vec4f>"], W.netHang(false)), end: make("cloth end", ["net0<array<vec4f>", "bones<array<mat4x4f>", "goal<array<vec4f>", "src<array<vec4f>", "dst=array<vec4f>", "pins<array<vec4f>"], W.netHang(true)), soft: make("cloth soft", ["net0<array<vec4f>", "bones<array<mat4x4f>", "goal<array<vec4f>", "src<array<vec4f>", "dst=array<vec4f>", "pins<array<vec4f>"], W.NET_SOFT), rest: make("cloth rest", ["F", "net0<array<vec4f>", "bones<array<mat4x4f>", "now=array<vec4f>", "was<array<vec4f>", "pins<array<vec4f>"], W.NET_REST),
      pose: make("pose", ["F", "rest<array<vec4f>", "bind<array<vec4u>", "aux<array<vec4u>", "bones<array<mat4x4f>", "goal<array<vec4f>", "now<array<vec4f>", "posed=array<vec4f>"], W.POSE), drape: make("drape", ["bind<array<vec4u>", "aux<array<vec4u>", "cloth<array<u32>", "posed=array<vec4f>"], W.DRAPE),
    }; this.ready = Promise.all(Object.values(this.k).map((k) => k.ready));
  }
  set(p: Bodies): void {
    const d = this.d, S = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, V = GPUBufferUsage.VERTEX, up = (a: ArrayBufferView, usage: number): GPUBuffer => { const b = d.createBuffer({ size: Math.max(16, (a.byteLength + 15) & ~15), usage }); d.queue.writeBuffer(b, 0, a as Uint8Array<ArrayBuffer>); return b; }, room = (n: number, usage: number): GPUBuffer => d.createBuffer({ size: n, usage });
    const old = this.b; if (old) void d.queue.onSubmittedWorkDone().then(() => { for (const b of Object.values(old)) b.destroy(); }); this.hung = null; this.verts = p.rest.length / 4; this.points = p.net.length / 4 / W.NET_ROWS; this.cloths = p.cloth.length; this.indices = p.index.length; const n = this.points * 16;
    this.b = { ...(p.own && { own: up(p.own, V | GPUBufferUsage.COPY_DST) }), rest: up(p.rest, S | V), bind: up(p.bind, S), aux: up(p.aux, S), net: up(p.net, S), cloth: up(p.cloth, S), index: up(p.index, GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST), goal: room(n * 2, S), now: room(n, S | GPUBufferUsage.COPY_SRC), was: room(n, S), pins: room(n * 2, S), spare: room(n, S), posed: room(p.rest.byteLength, S | V | GPUBufferUsage.COPY_SRC), before: room(p.rest.byteLength, S | V | GPUBufferUsage.COPY_SRC) }; this.fresh = true;
  }
  /** Where the cloth's points were a frame or two ago, brought back from the card: enough for the rays' copy of a skirt to swing as the real one does. */
  hung: Float32Array | null = null; private readonly slips: { b: GPUBuffer; busy: boolean }[] = [];
  private bringBack(e: GPUCommandEncoder): (() => void) | null {
    const b = this.b, size = this.points * 16; if (!b || !size) return null; let s = this.slips.find((x) => !x.busy && x.b.size === size); if (!s) { if (this.slips.filter((x) => x.b.size === size).length > 2) return null; for (const x of this.slips.filter((y) => !y.busy && y.b.size !== size)) { x.b.destroy(); this.slips.splice(this.slips.indexOf(x), 1); } s = { b: this.d.createBuffer({ size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false }; this.slips.push(s); }
    const slip = s, of = this.b; slip.busy = true; e.copyBufferToBuffer(b.now, 0, slip.b, 0, size); return () => void slip.b.mapAsync(GPUMapMode.READ).then(() => { if (this.b === of) this.hung = new Float32Array(slip.b.getMappedRange().slice(0)); slip.b.unmap(); slip.busy = false; }).catch(() => (slip.busy = false));
  }
  /** Called once the frame is on its way. */ sent: (() => void) | null = null;
  /** New here, or moved by hand: nothing to carry over from last frame. */
  get isNew(): boolean { return this.fresh; }
  get buffers(): { now: GPUBuffer; before: GPUBuffer; rest: GPUBuffer; index: GPUBuffer } | null { return this.b && { now: this.b.posed, before: this.b.before, rest: this.b.own ?? this.b.rest, index: this.b.index }; }
  /** A frame's movement. `bones` are the matrices that carry a body at rest into the world, then three for each leg; `held`, what a hand or a clip has hold of (town/gather.ts). */
  step(part: Part, e: GPUCommandEncoder, bones: Float32Array, jump: boolean, held: { at: number; pins: Float32Array } | null = null): void {
    const b = this.b; if (!b) return; if (held && held.at * 32 + held.pins.byteLength <= b.pins.size) this.d.queue.writeBuffer(b.pins, held.at * 32, held.pins as Float32Array<ArrayBuffer>); this.d.queue.writeBuffer(this.bones, 0, bones as Float32Array<ArrayBuffer>); const { F } = this, k = this.k, groups = Math.ceil(this.points / 64); [b.posed, b.before] = [b.before, b.posed];
    part("people", (p) => {
      k.goal!.run(p, { net0: b.net, bones: this.bones, goal: b.goal }, groups); k.step!.run(p, { F, net0: b.net, bones: this.bones, goal: b.goal, now: b.now, was: b.was, pins: b.pins }, groups);
      for (let i = 0; i < HOLDS; i++) k.hold!.run(p, { net0: b.net, bones: this.bones, goal: b.goal, src: i % 2 ? b.spare : b.now, dst: i % 2 ? b.now : b.spare, pins: b.pins }, groups);
      if (this.wantsCloth) for (let i = 0; i < HANGS; i++) (i < HANGS - ENDS ? k.hang! : k.end!).run(p, { net0: b.net, bones: this.bones, goal: b.goal, src: i % 2 ? b.spare : b.now, dst: i % 2 ? b.now : b.spare, pins: b.pins }, groups);
      if (held) for (let i = 0; i < SOFTS; i++) k.soft!.run(p, { net0: b.net, bones: this.bones, goal: b.goal, src: i % 2 ? b.spare : b.now, dst: i % 2 ? b.now : b.spare, pins: b.pins }, groups);
      if (this.wantsCloth) k.rest!.run(p, { F, net0: b.net, bones: this.bones, now: b.now, was: b.was, pins: b.pins }, groups);
      const all = Math.ceil(this.verts / 64); k.pose!.run(p, { F, rest: b.rest, bind: b.bind, aux: b.aux, bones: this.bones, goal: b.goal, now: b.now, posed: b.posed }, all); k.drape!.run(p, { bind: b.bind, aux: b.aux, cloth: b.cloth, posed: b.posed }, Math.ceil(this.cloths / 64));
    });
    if (jump || this.fresh) e.copyBufferToBuffer(b.posed, 0, b.before, 0, this.verts * 16); this.fresh = false; this.sent = this.wantsCloth ? this.bringBack(e) : null;
  }
  /** Is anybody in a skirt? */ wantsCloth = false;
}
