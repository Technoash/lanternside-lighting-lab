// The boxes of air that smoke grenades fill (smoke.wgsl.ts): two at most, each living until its smoke has gone. Costs nothing while there is none.
import * as THREE from "three";
import { Kernel, type Gpu } from "./device.js";
import * as S from "./smoke.wgsl.js";
type Set_ = Record<string, GPUTextureView | GPUSampler | GPUBuffer>;
interface Cloud { on: boolean; fresh: boolean; flip: number; frame: number; readonly corner: THREE.Vector3; readonly from: THREE.Vector3; age: number; long: number; readonly jet: THREE.Vector3; box: GPUBuffer; dens: [GPUBuffer, GPUBuffer]; walls: GPUBuffer; lit: GPUTextureView; data: Float32Array<ArrayBuffer> }
/** Something that went through the air: where, how wide, and how fast; `burst` pushes outward by so many metres a second, below nought it is a round's way from `at` along `v`. */
export interface Push { at: THREE.Vector3; wide: number; v: THREE.Vector3; burst: number }
const HALF = (S.WIDE * S.CELL) / 2, TALL = S.HIGH * S.CELL;
export class Smoke {
  readonly ready: Promise<unknown>; private readonly d: GPUDevice; private readonly k: Record<"walls" | "flow" | "lit", Kernel>; private readonly clouds: Cloud[] = []; private readonly none: GPUTextureView; readonly pushes: Push[] = []; private dt = 0; /** The air's own way, metres a second. */ readonly wind = new THREE.Vector3();
  constructor(gpu: Gpu, private readonly F: GPUBuffer, ray: string[]) {
    const d = (this.d = gpu.device), make = (n: string, l: string[], c: string): Kernel => new Kernel(d, n, l, c, S.BOX_WGSL); this.none = d.createTexture({ size: [1, 1, 1], dimension: "3d", format: "rgba8unorm", usage: GPUTextureUsage.TEXTURE_BINDING }).createView();
    this.k = { walls: make("smoke walls", [...ray.filter((r) => !/seaMap|shoreMap/.test(r)), "NOW:Box", "walls=array<u32>"], S.WALLS), flow: make("smoke flow", ["NOW:Box", "walls<array<u32>", "was<array<f32>", "now=array<f32>"], S.FLOW), lit: make("smoke light", ["F", "NOW:Box", "walls<array<u32>", "now<array<f32>", "cube:oSmoke"], S.LIT) }; this.ready = Promise.all(Object.values(this.k).map((k) => k.ready));
  }
  /** One has gone off here, and pours for `long` seconds. With both boxes taken the older gives way. */
  begin(at: THREE.Vector3, long = 11): void {
    let c = this.clouds.find((q) => !q.on); if (!c && this.clouds.length < S.CLOUDS) { const d = this.d, store = (bytes: number): GPUBuffer => d.createBuffer({ size: bytes, usage: GPUBufferUsage.STORAGE }), floats = 20 + S.PUSHES * 8; c = { on: false, fresh: true, flip: 0, frame: 0, corner: new THREE.Vector3(), from: new THREE.Vector3(), jet: new THREE.Vector3(), age: 0, long, box: d.createBuffer({ size: floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), dens: [store(S.CELLS * 4), store(S.CELLS * 4)], walls: store(S.CELLS * 4), lit: d.createTexture({ size: [S.WIDE, S.HIGH, S.WIDE], dimension: "3d", format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView(), data: new Float32Array(floats) }; this.clouds.push(c); }
    c ??= this.clouds.reduce((a, b) => (a.age > b.age ? a : b)); c.on = c.fresh = true; c.age = 0; c.long = long; c.from.copy(at); c.from.y += 0.12; c.corner.set(at.x - HALF, at.y - S.CELL * 0.6, at.z - HALF); c.jet.set(0, 1.1, 0);
  }
  get on(): boolean { return this.clouds.some((c) => c.on); }
  /** On by this much time; asked once a frame before the frame is drawn. */
  step(dt: number): void { this.dt = Math.min(dt, 1 / 20); for (const c of this.clouds) if (c.on) { c.age += dt; if (c.age > c.long + 24) c.on = false; } if (!this.on) this.pushes.length = 0; }
  /** Rows for the sprites, and how far off each is. */
  rows(eye: THREE.Vector3): { row: number[]; d: number }[] { return this.clouds.flatMap((c, i) => (c.on && !c.fresh ? [{ row: [c.corner.x + HALF, c.corner.y + TALL * 0.4, c.corner.z + HALF, 1, c.corner.x, c.corner.y, c.corner.z, 0, 1, 1, 1, 1, 11, 0, i, c.age], d: Math.max(0, eye.distanceTo(c.from) - 3) ** 2 }] : [])); }
  get views(): Set_ { const v = (i: number): GPUTextureView => (this.clouds[i]?.on ? this.clouds[i]!.lit : this.none); return { smokeA: v(0), smokeB: v(1) }; }
  run(p: GPUComputePassEncoder, ray: Set_): void {
    const [x, y, z] = [S.WIDE / 4, S.HIGH / 4, S.WIDE / 4], push = this.pushes.splice(0, S.PUSHES); this.pushes.length = 0; for (const c of this.clouds) {
      if (!c.on || (this.dt <= 0 && !c.fresh)) continue; const o = c.data, pours = c.age < c.long ? 62 * Math.min(1, c.age / 0.5 + 0.3) * Math.min(1, (c.long - c.age) / 1.5) : 0; o.fill(0); o.set([...c.corner.toArray(), this.dt, ...c.from.toArray(), pours, this.wind.x, this.wind.y, this.wind.z, c.age < c.long ? 0.012 : 0.05 + 0.012 * (c.age - c.long), c.frame, push.length, c.age, c.fresh ? 1 : 0, c.jet.x, c.jet.y, c.jet.z, 0]); push.forEach((q, i) => o.set([q.at.x, q.at.y, q.at.z, q.wide, q.v.x, q.v.y, q.v.z, q.burst], 20 + i * 8)); this.d.queue.writeBuffer(c.box, 0, o);
      const set = { ...ray, F: this.F, NOW: c.box, walls: c.walls }, was = c.dens[c.flip]!, now = c.dens[1 - c.flip]!; this.k.walls.run(p, set, x, y, z); this.k.flow.run(p, { ...set, was, now }, x, y, z); this.k.lit.run(p, { ...set, now, oSmoke: c.lit }, x, y, z); c.flip = 1 - c.flip; c.fresh = false; c.frame++;
    } this.dt = 0;
  }
}
