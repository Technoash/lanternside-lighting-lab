// Keeps the maps of sky.wgsl.ts: the air again when the hour or the height changes, the clouds a strip a frame for ever, their shadow
// and the small map for rays every few frames. For an eye up among the clouds, draws them as what they are: a volume in the world.
import * as THREE from "three";
import { Clouds } from "./clouds.js";
import { Kernel, Sheet, type Gpu } from "./device.js";
import { AIR_WGSL, SKY_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
import * as W from "./sky.wgsl.js";
type Part = (name: string, f: (p: GPUComputePassEncoder) => void) => void;
const AIR = 256, CLOUDS = 1536, SHADE = 512, SMALL = 128, NOISE = 64;
/** How many frames one map of the clouds is spread over; fewer when the last one is wrong and not only old. */
const STRIPS = 64, HURRY = 8;
/** Which way they go, east and south. */
const WAY = [0.906, 0.423] as const;
const WIDTHS = [W.SPAN, W.WIDE] as const;
/** Between these heights of the eye the map of the clouds gives way to the clouds themselves. */
const LOW = 260, HIGH = 420;
interface Dome { view: GPUTextureView; at: number; eye: THREE.Vector3 }
export class Sky {
  readonly ready: Promise<unknown>; readonly samp: GPUSampler; private readonly k: Record<"air" | "noise" | "clouds" | "shade" | "small" | "rays" | "join", Kernel>; private readonly d: GPUDevice; private readonly now: GPUBuffer;
  private readonly air: GPUTextureView; /** Lumps of every size, over and over: the clouds', and smoke's. */ readonly noise: GPUTextureView; private readonly noiseCube: GPUTexture; private readonly shadeMap: GPUTextureView; private readonly small: GPUTextureView; private maps: [Dome, Dome, Dome]; private readonly linear: GPUSampler;
  /** This frame's few rays, and the picture of the clouds they are worked into: light, and distance. */ private readonly fresh_: Sheet[]; private near: Sheet[]; private farOff: Sheet[]; private readonly none: Sheet; /** How much of the clouds is drawn as a volume. */ private aloft = 0; private wasAloft = 0;
  private readonly squares = [0, 0, 0, 0]; private readonly eye = new THREE.Vector3(); private airAt = -1; private readonly field = new Clouds();
  /** What is asked for: 0 clear to 1 grey all over, and past that a rain cloud with no gaps. */ cover = 0.46; /** How far it wanders from that as minutes pass. */ wander = 0.08; /** What there is now: weather comes over, it is not switched on. */ private now_ = -1; private readonly gone = [0, 0]; private readonly from = [0, 0]; private speed = 0; private wasCover = -1; private wasSun = new THREE.Vector3(9, 9, 9); private clock = 0; private strip = 0; private strips = 1; private made = false; private begun = 0; /** How far from the last map to this one, and whether that is to go quickly. */ private fade = 1; private quick = false; private into: Dome | null = null; /** How far the eye is inside a cloud, a moment late. */ private white = 0; private tick = 0; private turn = 0; private stale = true;
  constructor(gpu: Gpu, private readonly F: GPUBuffer) {
    const d = (this.d = gpu.device), sheet = (n: number, format: GPUTextureFormat = "rgba16float", h = n): GPUTextureView => d.createTexture({ size: [n, h], format, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
    this.samp = d.createSampler({ magFilter: "linear", minFilter: "linear", addressModeU: "repeat", addressModeV: "repeat", addressModeW: "repeat" }); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear" }); this.now = d.createBuffer({ size: 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    this.air = sheet(AIR); this.shadeMap = sheet(SHADE, "rgba16float", SHADE * 2); this.small = sheet(SMALL); const dome = (): Dome => ({ view: sheet(CLOUDS), at: 0, eye: new THREE.Vector3() }); this.maps = [dome(), dome(), dome()]; this.noiseCube = d.createTexture({ size: [NOISE, NOISE, NOISE], dimension: "3d", format: "rgba8unorm", usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC }); this.noise = this.noiseCube.createView();
    const pair = (): Sheet[] => [new Sheet(d), new Sheet(d)]; this.fresh_ = pair(); this.near = pair(); this.farOff = pair(); this.none = new Sheet(d); this.none.size(1, 1); this.squareNow = [0, 1].map(() => d.createBuffer({ size: 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
    const make = (n: string, l: string[], c: string, types = ""): Kernel => new Kernel(d, n, l, c, types), light = SURFACE_WGSL + SKY_WGSL + W.NIGHT_WGSL + AIR_WGSL;
    this.k = { air: make("air map", ["NOW:Now", "out:oAir"], W.AIR_MAP), noise: make("cloud noise", ["cube:oNoise"], W.CLOUD_NOISE), clouds: make("clouds", ["F", "NOW:Now", "tex:airMap", "vol:noise", "samp:skySamp", "out:oClouds"], W.NIGHT_WGSL + W.CLOUD_MAP), shade: make("cloud shade", ["F", "NOW:Now", "vol:noise", "samp:skySamp", "out:oShade"], W.CLOUD_SHADE), small: make("sky map", ["F", "tex:airMap", "tex:cloudsB", "tex:cloudShade", "samp:skySamp", "out:oSky"], W.NIGHT_WGSL + W.SKY_MAP),
      rays: make("cloud rays", ["F", "tex:airMap", "tex:skyMap", "tex:cloudWas", "vol:noise", "samp:skySamp", "out:oNew", "out:oFar"], light + W.CLOUD_RAYS), join: make("cloud join", ["F", "tex:cloudNew", "tex:cloudFarNew", "tex:cloudWas", "tex:cloudFarWas", "samp:linear", "out:oCloud", "out:oCloudFar"], SURFACE_WGSL + W.CLOUD_JOIN) };
    this.ready = Promise.all(Object.values(this.k).map((k) => k.ready));
  }
  private readonly squareNow: GPUBuffer[];
  /** What a ray needs, and what the picture needs besides. */
  get forRays(): Record<string, GPUTextureView | GPUSampler> { return { skyMap: this.small, cloudShade: this.shadeMap, skySamp: this.samp }; }
  get forView(): Record<string, GPUTextureView | GPUSampler> { return { skyMap: this.small, airMap: this.air, cloudsA: this.maps[0]!.view, cloudsB: this.maps[1]!.view, skySamp: this.samp, noise: this.noise, ...this.volume }; }
  get volume(): Record<string, GPUTextureView> { const on = this.aloft > 0 && this.near[0]!.w > 0; return { cloudNear: (on ? this.near[0]! : this.none).view, cloudFar: (on ? this.farOff[0]! : this.none).view }; }
  /** Frame.cloudy and Frame.drift: how old each map is, how far from one to the next, how cloudy; how far the wind has carried them. Then Frame.aloft. */
  get frame(): number[] { const [a, b] = this.maps; return [this.clock - a.at, this.clock - b.at, this.fade, Math.max(0, this.now_), this.gone[0]!, this.gone[1]!, WAY[0] * this.speed, WAY[1] * this.speed, a.eye.x, a.eye.y, a.eye.z, this.aloft, b.eye.x, b.eye.y, b.eye.z, this.white, ...this.squares]; }
  /** How thick the cloud is at a place in the world: 0 for clear air, 1 for the middle of a big one. For whatever flies through it. */
  density(p: { x: number; y: number; z: number }): number { return this.field.density(p.x - this.gone[0]!, p.y, p.z - this.gone[1]!, Math.max(0, this.now_)); }
  /** Before the frame's numbers are written. */
  step(dt: number, sun: THREE.Vector3, wind: number, jump: boolean, eye: THREE.Vector3): void {
    this.clock += dt; const first = jump || this.now_ < 0, t = this.clock, calm = 1 - Math.min(1, Math.max(0, (this.cover - 0.7) * 4)); this.eye.copy(eye); this.white += (Math.min(1, eye.y > W.BASE && eye.y < W.TOP ? this.density(eye) * 3 : 0) - this.white) * (first ? 1 : 1 - Math.exp(-dt / 0.6));
    // Up there it always blows: harder when it does down here, but never from one moment to the next.
    this.speed += (8 + 4.5 * wind - this.speed) * (first ? 1 : 1 - Math.exp(-dt / 4)); for (const k of [0, 1]) this.gone[k] = this.gone[k]! + WAY[k]! * this.speed * dt;
    const aim = this.cover <= 0 ? 0 : Math.max(0.02, this.cover + this.wander * calm * Math.max(-1, Math.min(1, (Math.sin(t / 65) + 0.6 * Math.sin(t / 27.5 + 1)) / 1.35))); this.now_ = first ? aim : this.now_ + Math.max(-0.1 * dt, Math.min(0.1 * dt, aim - this.now_)); const moved = sun.angleTo(this.wasSun) > 0.012 || Math.abs(this.now_ - this.wasCover) > 0.02 || (this.now_ <= 0) !== (this.wasCover <= 0); if (sun.angleTo(this.wasSun) > 0.0008) this.stale = true; if (sun.angleTo(this.wasSun) > 0.15) { this.strips = 1; this.strip = 0; } else if (moved && this.strips > HURRY) { this.strips = HURRY; this.strip = 0; }
    this.wasAloft = this.aloft; const u = Math.min(1, Math.max(0, (eye.y - LOW) / (HIGH - LOW))); this.aloft = this.now_ > 0 ? u * u * (3 - 2 * u) : 0; if (Math.abs(eye.y - this.airAt) > Math.max(20, this.airAt * 0.04) && Math.max(eye.y, this.airAt) > 100) this.stale = true;
    // Each square of shade moves a whole step of its own at a time.
    this.tick++; for (const [k, wide] of WIDTHS.entries()) if (this.due(k)) { const a = wide / SHADE; for (const j of [0, 1]) this.squares[k * 2 + j] = Math.round(((j ? eye.z : eye.x) - this.gone[j]!) / a) * a; }
    // Put down somewhere else, or flown there: the maps were drawn for another place.
    const far = this.maps[1]!.eye.distanceTo(eye); if (far > 3000) { this.strips = 1; this.strip = 0; } else if (far > 500 && this.aloft < 1 && this.strips > HURRY) { this.strips = HURRY; this.strip = 0; }
    if (this.strip === 0) { this.begun = this.clock; this.from[0] = this.gone[0]!; this.from[1] = this.gone[1]!; this.wasCover = this.now_; this.turn++; this.maps[2]!.eye.copy(eye); }
    // A map takes its place in the frame that draws its last strip, before that frame's numbers are written: a frame with the new map and the old one's numbers is a flash of clouds somewhere else.
    this.into = this.maps[2]!; this.fade += Math.max((1 - this.fade) / (this.strips - this.strip), this.quick ? Math.min(1 - this.fade, dt / 0.25) : 0); // however long the frames are, it is all the way there when the next one is ready
    if (this.strip + 1 >= this.strips) { const [a, b, c] = this.maps; c.at = this.begun; this.maps = [b, c, a]; this.fade = this.strips === 1 ? 1 : 0; this.quick = this.strips <= HURRY; }
  }
  render(part: Part, sun: THREE.Vector3, w: number, h: number): void {
    const F = this.F, q = this.d.queue, s = this.samp, noise = this.noise, E = this.eye; const say = (b: GPUBuffer, row: number, eye: number[]): GPUBuffer => { q.writeBuffer(b, 0, new Float32Array([sun.x, sun.y, sun.z, 12.2, this.wasCover, this.from[0]!, this.from[1]!, 0, row, CLOUDS, this.turn * 0.618034 % 1, 0, ...eye, 0])); return b; };
    part("sky", (p) => {
      if (!this.made) { this.k.noise.run(p, { oNoise: noise }, NOISE / 4, NOISE / 4, NOISE / 4); this.made = true; }
      const into = this.into!, NOW = say(this.now, (this.strip * CLOUDS) / this.strips, into.eye.toArray());
      if (this.stale) { this.k.air.run(p, { NOW, oAir: this.air }, AIR / 8, AIR / 8); this.wasSun.copy(sun); this.airAt = E.y; this.stale = false; }
      this.k.clouds.run(p, { F, NOW, airMap: this.air, noise, skySamp: s, oClouds: into.view }, CLOUDS / 8, CLOUDS / 8 / this.strips);
      for (const [k, wide] of WIDTHS.entries()) if (this.due(k)) { this.k.shade.run(p, { F, NOW: say(this.squareNow[k]!, 0, [this.squares[k * 2]!, this.squares[k * 2 + 1]!, wide]), noise, skySamp: s, oShade: this.shadeMap }, SHADE / 8, SHADE / 8); }
      if (++this.strip >= this.strips) { this.strip = 0; this.strips = STRIPS; }
      if (this.tick % 4 === 2 || this.tick < 12) this.k.small.run(p, { F, airMap: this.air, cloudsB: this.maps[1]!.view, cloudShade: this.shadeMap, skySamp: s, oSky: this.small }, SMALL / 8, SMALL / 8);
    });
    if (this.aloft <= 0) return; const W2 = Math.ceil(w / 2), H2 = Math.ceil(h / 2), W4 = Math.ceil(W2 / 2), H4 = Math.ceil(H2 / 2); for (const t of [...this.near, ...this.farOff]) t.size(W2, H2); for (const t of this.fresh_) t.size(W4, H4);
    part("clouds", (p) => {
      this.k.rays.run(p, { F, airMap: this.air, skyMap: this.small, cloudWas: this.near[0]!.view, noise, skySamp: s, oNew: this.fresh_[0]!.view, oFar: this.fresh_[1]!.view }, Math.ceil(W4 / 8), Math.ceil(H4 / 8));
      this.k.join.run(p, { F, cloudNew: this.fresh_[0]!.view, cloudFarNew: this.fresh_[1]!.view, cloudWas: this.near[0]!.view, cloudFarWas: this.farOff[0]!.view, linear: this.linear, oCloud: this.near[1]!.view, oCloudFar: this.farOff[1]!.view }, Math.ceil(W2 / 8), Math.ceil(H2 / 8));
    }); this.near.reverse(); this.farOff.reverse();
  }
  /** The fine square of shade every fourth frame, the wide one between. */ private due(k: number): boolean { return this.tick < 3 || this.tick % 4 === 1 + k * 2; }
  /** After a frame is sent: once, the pattern is brought back for `density`. */
  sent(): void { if (this.made) this.field.fetch(this.d, this.noiseCube, NOISE); }
}
