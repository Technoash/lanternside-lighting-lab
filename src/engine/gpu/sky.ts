// Keeps the maps of sky.wgsl.ts: the air again when the hour changes, the clouds a strip a frame for ever, their shadow
// and the small map for rays every few frames.
import * as THREE from "three";
import { Kernel, type Gpu } from "./device.js";
import * as W from "./sky.wgsl.js";
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
const AIR = 256, CLOUDS = 1536, SHADE = 512, SMALL = 128, NOISE = 64;
/** How many frames one map of the clouds is spread over; fewer when the last one is wrong and not only old. */
const STRIPS = 64, HURRY = 8;
/** Which way they go, east and south. */
const WAY = [0.906, 0.423] as const;
interface Dome { view: GPUTextureView; at: number }
export class Sky {
  readonly ready: Promise<unknown>; readonly samp: GPUSampler; private readonly k: Record<"air" | "noise" | "clouds" | "shade" | "small", Kernel>; private readonly d: GPUDevice; private readonly now: GPUBuffer;
  private readonly air: GPUTextureView; private readonly noise: GPUTextureView; private readonly shadeMap: GPUTextureView; private readonly small: GPUTextureView; private maps: [Dome, Dome, Dome];
  /** What is asked for: 0 clear to 1 grey all over, and past that a rain cloud with no gaps. */ cover = 0.46; /** How far it wanders from that as minutes pass. */ wander = 0.08; /** What there is now: weather comes over, it is not switched on. */ private now_ = -1; private readonly gone = [0, 0]; private readonly from = [0, 0]; private speed = 0; private wasCover = -1; private wasSun = new THREE.Vector3(9, 9, 9); private clock = 0; private strip = 0; private strips = 1; private made = false; private begun = 0; private since = 0; private fresh = 0; private tick = 0; private turn = 0; private stale = true;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.d = gpu.device), sheet = (n: number, format: GPUTextureFormat = "rgba16float"): GPUTextureView => d.createTexture({ size: [n, n], format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
    this.samp = d.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" }); this.now = d.createBuffer({ size: 256 * (STRIPS + 1), usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.air = sheet(AIR); this.shadeMap = sheet(SHADE); this.small = sheet(SMALL); const dome = (): Dome => ({ view: sheet(CLOUDS), at: 0 }); this.maps = [dome(), dome(), dome()]; this.noise = d.createTexture({ size: [NOISE, NOISE, NOISE], dimension: "3d", format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
    const make = (n: string, l: string[], c: string, types = ""): Kernel => new Kernel(d, n, l, c, types);
    this.k = { air: make("air map", ["NOW:Now", "out:oAir"], W.AIR_MAP), noise: make("cloud noise", ["cube:oNoise"], W.CLOUD_NOISE), clouds: make("clouds", ["F", "NOW:Now", "tex:airMap", "vol:noise", "samp:skySamp", "out:oClouds"], W.NIGHT_WGSL + W.CLOUD_MAP), shade: make("cloud shade", ["F", "NOW:Now", "vol:noise", "samp:skySamp", "out:oShade"], W.CLOUD_SHADE), small: make("sky map", ["F", "tex:airMap", "tex:cloudsB", "tex:cloudShade", "samp:skySamp", "out:oSky"], W.NIGHT_WGSL + W.SKY_MAP) };
    this.ready = Promise.all(Object.values(this.k).map((k) => k.ready));
  }
  /** What a ray needs, and what the picture needs besides. */
  get forRays(): Record<string, GPUTextureView | GPUSampler> { return { skyMap: this.small, cloudShade: this.shadeMap, skySamp: this.samp }; }
  get forView(): Record<string, GPUTextureView | GPUSampler> { return { skyMap: this.small, airMap: this.air, cloudsA: this.maps[0]!.view, cloudsB: this.maps[1]!.view, skySamp: this.samp }; }
  /** Frame.cloudy and Frame.drift: how old each map is, how far from one to the next, how cloudy; how far the wind has carried them. */
  get frame(): number[] { const [a, b] = this.maps, span = this.since; return [this.clock - a.at, this.clock - b.at, this.since < 1e-3 ? 1 : Math.min(1, this.fresh / span), Math.max(0, this.now_), this.gone[0]!, this.gone[1]!, WAY[0] * this.speed, WAY[1] * this.speed]; }
  /** Before the frame's numbers are written. */
  step(dt: number, sun: THREE.Vector3, wind: number, jump: boolean): void {
    this.clock += dt; this.fresh += dt; const first = jump || this.now_ < 0, t = this.clock, calm = 1 - Math.min(1, Math.max(0, (this.cover - 0.7) * 4));
    // Up there it always blows: harder when it does down here, but never from one moment to the next.
    this.speed += (8 + 4.5 * wind - this.speed) * (first ? 1 : 1 - Math.exp(-dt / 4)); for (const k of [0, 1]) this.gone[k] = this.gone[k]! + WAY[k]! * this.speed * dt;
    const aim = this.cover <= 0 ? 0 : Math.max(0.02, this.cover + this.wander * calm * Math.max(-1, Math.min(1, (Math.sin(t / 65) + 0.6 * Math.sin(t / 27.5 + 1)) / 1.35))); this.now_ = first ? aim : this.now_ + Math.max(-0.1 * dt, Math.min(0.1 * dt, aim - this.now_)); const moved = sun.angleTo(this.wasSun) > 0.012 || Math.abs(this.now_ - this.wasCover) > 0.02 || (this.now_ <= 0) !== (this.wasCover <= 0); if (sun.angleTo(this.wasSun) > 0.0008) this.stale = true; if (sun.angleTo(this.wasSun) > 0.15) { this.strips = 1; this.strip = 0; } else if (moved && this.strips > HURRY) { this.strips = HURRY; this.strip = 0; }
  }
  render(part: Part, sun: THREE.Vector3): void {
    const F = this.F, q = this.d.queue, s = this.samp, noise = this.noise; this.tick++; const write = (row: number): GPUBuffer => { q.writeBuffer(this.now, 0, new Float32Array([sun.x, sun.y, sun.z, 12.2, this.wasCover, this.from[0]!, this.from[1]!, 0, row, CLOUDS, this.turn * 0.618034 % 1, 0])); return this.now; };
    part("sky", (p) => {
      if (!this.made) { this.k.noise.run(p, { oNoise: noise }, NOISE / 4, NOISE / 4, NOISE / 4); this.made = true; }
      if (this.strip === 0) { this.begun = this.clock; this.from[0] = this.gone[0]!; this.from[1] = this.gone[1]!; this.wasCover = this.now_; this.turn++; } const NOW = write((this.strip * CLOUDS) / this.strips);
      if (this.stale) { this.k.air.run(p, { NOW, oAir: this.air }, AIR / 8, AIR / 8); this.wasSun.copy(sun); this.stale = false; }
      this.k.clouds.run(p, { F, NOW, airMap: this.air, noise, skySamp: s, oClouds: this.maps[2]!.view }, CLOUDS / 8, CLOUDS / 8 / this.strips);
      if (this.tick % 4 === 1) this.k.shade.run(p, { F, NOW, noise, skySamp: s, oShade: this.shadeMap }, SHADE / 8, SHADE / 8);
      if (++this.strip === this.strips) { const [a, b, c] = this.maps; c.at = this.begun; this.since = this.strips === 1 ? 1e-6 : this.strips === HURRY ? 0.25 : this.clock - this.begun; this.maps = [b, c, a]; this.fresh = 0; this.strip = 0; this.strips = STRIPS; }
      if (this.tick % 4 === 2 || this.tick < 12) this.k.small.run(p, { F, airMap: this.air, cloudsB: this.maps[1]!.view, cloudShade: this.shadeMap, skySamp: s, oSky: this.small }, SMALL / 8, SMALL / 8);
    });
  }
}
