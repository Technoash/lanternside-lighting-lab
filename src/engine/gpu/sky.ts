// Keeps the maps of sky.wgsl.ts: the air again when the hour changes, the clouds a strip a frame for ever, their shadow
// and the small map for rays every few frames.
import * as THREE from "three";
import { Kernel, type Gpu } from "./device.js";
import * as W from "./sky.wgsl.js";
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
const AIR = 256, CLOUDS = 1536, SHADE = 512, SMALL = 128, NOISE = 64;
/** How many frames one map of the clouds is spread over; fewer when the last one is wrong and not only old. */
const STRIPS = 64, HURRY = 8;
/** Metres a second, east and south. */
const WIND = [7.5, 3.5] as const;
interface Dome { view: GPUTextureView; at: number }
export class Sky {
  readonly ready: Promise<unknown>; readonly samp: GPUSampler; private readonly k: Record<"air" | "noise" | "clouds" | "shade" | "small", Kernel>; private readonly d: GPUDevice; private readonly now: GPUBuffer;
  private readonly air: GPUTextureView; private readonly noise: GPUTextureView; private readonly shadeMap: GPUTextureView; private readonly small: GPUTextureView; private maps: [Dome, Dome, Dome];
  /** 0 clear to 1 grey all over. */ cover = 0.46; private wasCover = -1; private wasSun = new THREE.Vector3(9, 9, 9); private clock = 0; private strip = 0; private strips = 1; private made = false; private begun = 0; private since = 0; private fresh = 0; private tick = 0; private turn = 0; private stale = true;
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
  get frame(): number[] { const [a, b] = this.maps, span = this.since; return [this.clock - a.at, this.clock - b.at, this.since < 1e-3 ? 1 : Math.min(1, this.fresh / span), this.cover, WIND[0] * this.clock, WIND[1] * this.clock, WIND[0], WIND[1]]; }
  /** Before the frame's numbers are written. */
  step(dt: number, sun: THREE.Vector3): void {
    this.clock += dt; this.fresh += dt; const moved = sun.angleTo(this.wasSun) > 0.012 || this.cover !== this.wasCover; if (sun.angleTo(this.wasSun) > 0.0008) this.stale = true; if (sun.angleTo(this.wasSun) > 0.15) { this.strips = 1; this.strip = 0; } else if (moved && this.strips > HURRY) { this.strips = HURRY; this.strip = 0; }
  }
  render(part: Part, sun: THREE.Vector3): void {
    const F = this.F, q = this.d.queue, s = this.samp, noise = this.noise; this.tick++; const write = (row: number): GPUBuffer => { q.writeBuffer(this.now, 0, new Float32Array([sun.x, sun.y, sun.z, 12.2, this.cover, WIND[0] * this.begun, WIND[1] * this.begun, 0, row, CLOUDS, this.turn * 0.618034 % 1, 0])); return this.now; };
    part("sky", (p) => {
      if (!this.made) { this.k.noise.run(p, { oNoise: noise }, NOISE / 4, NOISE / 4, NOISE / 4); this.made = true; }
      if (this.strip === 0) { this.begun = this.clock; this.wasCover = this.cover; this.turn++; } const NOW = write((this.strip * CLOUDS) / this.strips);
      if (this.stale) { this.k.air.run(p, { NOW, oAir: this.air }, AIR / 8, AIR / 8); this.wasSun.copy(sun); this.stale = false; }
      this.k.clouds.run(p, { F, NOW, airMap: this.air, noise, skySamp: s, oClouds: this.maps[2]!.view }, CLOUDS / 8, CLOUDS / 8 / this.strips);
      if (this.tick % 4 === 1) this.k.shade.run(p, { F, NOW, noise, skySamp: s, oShade: this.shadeMap }, SHADE / 8, SHADE / 8);
      if (++this.strip === this.strips) { const [a, b, c] = this.maps; c.at = this.begun; this.since = this.strips === 1 ? 1e-6 : this.strips === HURRY ? 0.25 : this.clock - this.begun; this.maps = [b, c, a]; this.fresh = 0; this.strip = 0; this.strips = STRIPS; }
      if (this.tick % 4 === 2 || this.tick < 12) this.k.small.run(p, { F, airMap: this.air, cloudsB: this.maps[1]!.view, cloudShade: this.shadeMap, skySamp: s, oSky: this.small }, SMALL / 8, SMALL / 8);
    });
  }
}
