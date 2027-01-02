// The ray-traced frame on WebGPU: the same passes in the same order as viewer.ts's
// pipeline, with everything after the geometry in compute shaders. It draws on a canvas
// of its own over the WebGL one and shares the town, the ray structure, the lamps and
// the probes' schedule with it.
import * as THREE from "three";
import type { LightField } from "../lighting/lights.js";
import { ProbeCache } from "../lighting/probes.js";
import type { RayScene } from "../rays/rayScene.js";
import type { RawTexture } from "../rays/raw.js";
import { Extras } from "./extras.js";
import { Beasts } from "./animals.js";
import { Fx } from "./fx.js";
import { Brushed } from "./brushed.js";
import { Optic } from "./optic.js";
import { Grass } from "./grass.js";
import { checkTown } from "./check.js";
import { Binds, Clock, Kernel, Sheet, type Gpu } from "./device.js";
import * as FSR from "./fsr3.wgsl.js";
import { People } from "./people.js";
import { Rain } from "./rain.js";
import { SprayPass } from "./spray.js";
import { Sky } from "./sky.js";
import { BASE, SHADE_WGSL as CLOUD_OVER } from "./sky.wgsl.js";
import { TracksPass } from "./tracks.js";
import type { Tracks } from "../../town/tracks.js";
import { FOLK_ROWS } from "./folk.wgsl.js";
import { FRAME_FLOATS } from "./light.wgsl.js";
import * as P from "./passes.wgsl.js";
import { SeaPass } from "./seaPass.js";
import { Points } from "./points.js";
import { WorldPass } from "./worldPass.js";

export interface GpuInput {
  scene: THREE.Scene; glass: THREE.Scene; camera: THREE.PerspectiveCamera; stillVP: THREE.Matrix4; prevVP: THREE.Matrix4; prevDepthRow: THREE.Vector4; jitter: THREE.Vector2; frame: number;
  sky: Record<string, THREE.IUniform>; /** Where the sun is, up or not. */ sun: THREE.Vector3; sunRadius: number; exposure: number; sharpen: number; view: number; mirrors: boolean; bounce: number; samples: number; tight: boolean; steps: number; mipBias: number; split: boolean; bounceRate: 1 | 2 | 4; /** Rays only where the light is not yet settled. */ smart: boolean; /** How many frames a settled pixel's direct light is made of. Fewer while the sun moves, or shadows trail behind it. */ keep: number; /** Neighbours read once a group instead of once a pixel. */ shared: boolean;
  /** Wet ground 0 to 1; what a metre of the lit air close by hides; how hazy the air is far off, 1 as thick as it ever gets by itself; glow 0 to 1; the wind; the person and her hair's colour. */
  /** The finish and the eye (Frame.camera, Frame.meter). */ camera_: number[]; meter: number[]; /** Frame.face, but for the hair's colour. */ faces: Float32Array; /** Frame.play. */ play: Float32Array; /** Seconds since the last frame, in steps the simulations can take. */ dt: number; jump: boolean; heads: Float32Array; bones: Float32Array; grips: { at: number; pins: Float32Array } | null;
  wet: number; /** How hard it rains, 0 to 1. */ rain: number; /** The sea lies at a height of nought here. */ shore: boolean; haze: number; hazeFar: number; glow: number; /** Blades, and what has trodden on them. */ grass: boolean; tracks: Tracks; wind: THREE.Vector3; person: boolean; hairColour: [number, number, number]; time: number;
  width: number; height: number; shownWidth: number; shownHeight: number;
}
const RAY = ["F", "nodes<array<vec4u>", "tris<array<vec2u>", "instances<array<vec4f>", "lightTable<array<vec4f>", "lightGrid<array<vec2u>", "probes<array<vec2u>", "tex:schedule", "tex:skyMap", "tex:cloudShade", "samp:skySamp", "tex:seaMap", "tex:shoreMap"], BUFFERS = ["tex:gColour", "tex:gMotion", "depth:gDepth"], LIGHT = ["tex:tDirect", "tex:tBounce", "tex:tMirror"], OUTS = ["out:oDirect", "out:oBounce", "out:oMirror"];
const LISTED = ["todo<array<u32, 12>", "list<array<u32>"], /** What was drawn before the sea was laid over it, where somebody is in it. */ SUNK = ["tex:sunkColour", "tex:sunkMotion", "depth:sunkDepth"];
const TODO = "struct Todo { x: u32, y: u32, z: u32, count: atomic<u32> };", DONE = "struct Todo { x: u32, y: u32, z: u32, count: u32 };", ROW = "struct Row { at: vec4f, more: vec4f };";
/** Which pixel of each 2x2 has the bounce ray, frame by frame: opposite corners in turn. */
const STEPS4 = [[0, 0], [1, 1], [1, 0], [0, 1]] as const;

/** Frame.ways: from a place in the picture to a direction, worked out without the camera's position, which far from the world's middle would swallow it. */
const waysOf = (c: THREE.PerspectiveCamera, out: Float32Array, at: number): void => { const m = c.matrixWorld.elements, p = c.projectionMatrix.elements; for (let k = 0; k < 3; k++) { out[at + k] = m[k]! / p[0]!; out[at + 4 + k] = m[4 + k]! / p[5]!; out[at + 8 + k] = (m[k]! * p[8]!) / p[0]! + (m[4 + k]! * p[9]!) / p[5]! - m[8 + k]!; } };

const MIDST = new THREE.Vector3();
export class GpuFrame {
  readonly canvas = document.createElement("canvas"); readonly clock: Clock; restart = true; lost = ""; private readonly context: GPUCanvasContext; private readonly device: GPUDevice;
  private readonly frame: GPUBuffer; private readonly plain: GPUBuffer; /** The view through a scope. */ readonly optic: Optic; private readonly data = new Float32Array(FRAME_FLOATS); private readonly k: Record<string, Kernel>; private readonly smooth: Kernel[][]; /** Those that ask who is beside a pixel, for when somebody is in the water: made once the town is up, and until then the others do. */ private readonly beside: { make: () => { k: Record<string, Kernel>; smooth: Kernel[][] }; is: { k: Record<string, Kernel>; smooth: Kernel[][] } | null }; private output!: GPURenderPipeline; private readonly outputKernel: { ready: Promise<void>; bind: Binds };
  readonly points: Points; readonly sea: SeaPass; readonly world: WorldPass; readonly extras: Extras; /** Shots: their light, flame and smoke. */ readonly fx: Fx; readonly brushed: Brushed; private shownNow: Sheet | null = null; private crop: [number, number, number, number] | null = null; private readonly linear: GPUSampler; private readonly eye: GPUBuffer; private readonly todo: GPUBuffer; private list!: GPUBuffer; private readonly probes: GPUBuffer; private readonly rows: GPUBuffer; private readonly rayLight: GPUBuffer; private readonly rowData = new Float32Array((ProbeCache.count + 16) * 8);
  private readonly s: Record<"colour" | "motion" | "depth" | "lit" | "change" | "flick" | "asked" | "askedDepth" | "sunkColour" | "sunkMotion" | "sunkDepth", Sheet>; private readonly rays: Sheet[]; private readonly low: Sheet; /** What a sharp mirror shows, apart from the light on it: written where a mirror's ray is fired, and kept where none is. */ private readonly seen: Sheet; private past: Sheet[]; private now: Sheet[]; private work: Sheet[]; private spare: Sheet[];
  private surface: Sheet[]; private luma: Sheet[]; private masks: Sheet; private keep: Sheet[]; private flicker: Sheet[]; private picture: Sheet[]; private readonly wasJitter = new THREE.Vector2(); private snap = true; private lens = false;
  readonly sky: Sky; readonly rain: Rain; readonly spray: SprayPass; readonly people: People; readonly grass: Grass; readonly beasts: Beasts; private readonly tracks: TracksPass; /** How wet each of the two people is, 0 to 1. */ readonly damp: [number, number] = [0, 0];
  constructor(readonly gpu: Gpu, private readonly scene: RayScene, private readonly lights: LightField, private readonly cache: ProbeCache) {
    const d = (this.device = gpu.device); this.context = this.canvas.getContext("webgpu")!; this.context.configure({ device: d, format: gpu.format, alphaMode: "opaque" }); this.canvas.style.pointerEvents = "none"; this.canvas.hidden = true; this.clock = new Clock(gpu); void d.lost.then((i) => { if (i.reason !== "destroyed") this.lost = i.message || "the graphics card dropped WebGPU"; });
    const store = (size: number, more = 0): GPUBuffer => d.createBuffer({ size, usage: GPUBufferUsage.COPY_SRC | GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | more });
    this.frame = d.createBuffer({ size: FRAME_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.eye = store(16); this.todo = store(48, GPUBufferUsage.INDIRECT); this.probes = store(ProbeCache.count * 40); this.rows = store(this.rowData.byteLength); this.rayLight = store((ProbeCache.count + 16) * ProbeCache.rays * 16); this.linear = d.createSampler({ magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" });
    /* The clouds know nothing of scopes: they are looked up where they would be without one. */ this.plain = d.createBuffer({ size: FRAME_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); this.optic = new Optic(gpu, this.frame); this.sky = new Sky(gpu, this.plain); this.points = new Points(gpu, this.frame); this.rain = new Rain(gpu, RAY); this.spray = new SprayPass(gpu); this.extras = new Extras(gpu, this.frame); this.fx = new Fx(gpu, this.frame, RAY); this.brushed = new Brushed(gpu, this.frame, RAY); this.people = new People(gpu, this.frame); this.world = new WorldPass(gpu, this.frame, lights.uniforms.schedule!.value as THREE.DataTexture, this.rain.top); this.tracks = new TracksPass(gpu); this.world.trodden = this.tracks.view; this.grass = new Grass(gpu, this.frame, this.world, this.tracks.view); this.beasts = new Beasts(gpu, this.frame); this.sea = new SeaPass(gpu, this.frame);
    const sheet = (): Sheet => new Sheet(d), three = (): Sheet[] => [sheet(), sheet(), sheet()], two = (): Sheet[] => [sheet(), sheet()], draw = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const laid = GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING, sunk = { sunkColour: new Sheet(d, "rgba8unorm", laid), sunkMotion: new Sheet(d, "rgba16float", laid), sunkDepth: new Sheet(d, "depth32float", laid) }; for (const t of Object.values(sunk)) t.size(4, 4);
    this.s = { colour: new Sheet(d, "rgba8unorm", draw), motion: new Sheet(d, "rgba16float", draw), depth: new Sheet(d, "depth32float", draw), lit: sheet(), change: new Sheet(d, "rgba16float", undefined, 3), flick: sheet(), asked: new Sheet(d, "rgba16float", draw), askedDepth: new Sheet(d, "depth32float", draw), ...sunk };
    this.rays = three(); this.low = sheet(); this.seen = sheet(); this.past = [...three(), sheet()]; this.now = [...three(), sheet()]; this.work = three(); this.spare = three(); this.surface = two(); this.luma = two(); this.masks = sheet(); this.keep = two(); this.flicker = two(); this.picture = two();
    const make = (name: string, binds: string[], code: string, types?: string): Kernel => new Kernel(d, name, binds, code, types), OUT = ["F", ...LIGHT, "tex:tSeen", "tex:gMotion", "tex:gColour", ...OUTS];
    // Steps of 1, 2, 4 and 8 never mix an even pixel with an odd one after the first, and light just come into view settles on two averages: a grid of dots. An odd last step mixes them; 5 for the third would leave ridges round one bright pixel.
    const asking = (own: (code: string) => string): { k: Record<string, Kernel>; smooth: Kernel[][] } => ({ k: {
      one: make("rays", [...RAY, ...BUFFERS, ...SUNK, ...OUTS, "out:oSeen"], own(P.RAYS_ONE)), direct: make("direct", [...RAY, ...BUFFERS, ...SUNK, "out:oDirect", "out:oMirror", "todo=Todo", "list=array<u32>"], own(P.RAYS_DIRECT), TODO), bounce: make("bounce", [...RAY, ...BUFFERS, ...SUNK, "out:oBounce"], own(P.RAYS_BOUNCE)), mirror: make("mirror", [...RAY, ...BUFFERS, ...SUNK, "out:oMirror", "out:oSeen", "todoCount<Todo", "list<array<u32>"], own(P.RAYS_MIRROR), DONE),
      listDirect: make("listed direct", [...RAY, ...BUFFERS, ...SUNK, "out:oDirect", ...LISTED], own(P.LIST_DIRECT)), listBounce: make("listed bounce", [...RAY, ...BUFFERS, ...SUNK, "out:oBounce", ...LISTED], own(P.LIST_BOUNCE)), listMirror: make("listed mirror", [...RAY, ...BUFFERS, ...SUNK, "out:oMirror", "out:oSeen", ...LISTED], own(P.LIST_MIRROR)),
      ...Object.fromEntries([false, true].map((on) => { const s = on ? " shared" : ""; return [`join${s}`, make(`join${s}`, ["F", ...LIGHT, "tex:pDirect", "tex:pBounce", "tex:pMirror", "tex:pStir", "tex:gMotion", "tex:gColour", "depth:gDepth", ...OUTS, "out:oStir"], own(P.joinWgsl(on)))]; })) as Record<string, Kernel>,
    }, smooth: [false, true].map((on) => [1, 2, 4, 9].map((n) => make(`smooth ${n}`, OUT, own(P.smoothWgsl(n, on))))) }), none = asking(P.nobody);
    this.beside = { make: () => asking((code) => code), is: null }; this.smooth = none.smooth;
    this.k = { ...none.k,
      args: make("mirror args", ["todo=Todo"], P.MIRROR_ARGS, TODO),
      probeTrace: make("probe rays", [...RAY, "rows<array<Row>", "rayLight=array<vec4f>"], P.PROBE_TRACE, ROW), probeGather: make("probe gather", ["F", "rows<array<Row>", "rayLight<array<vec4f>", "probes=array<vec2u>"], P.PROBE_GATHER, ROW),
      aim: make("aim", ["F", ...BUFFERS, "tex:pDirect", "tex:pBounce", "tex:pMirror", "tex:pStir", ...OUTS, "todo=array<atomic<u32>, 12>", "list=array<u32>"], P.AIM), aimArgs: make("aim args", ["todo=array<atomic<u32>, 12>"], P.AIM_ARGS),
      ...Object.fromEntries([false, true].flatMap((on) => { const s = on ? " shared" : ""; return [
        [`prepare${s}`, make(`prepare${s}`, ["F", "tex:lit", "tex:gMotion", "depth:gDepth", "tex:cloudNear", "tex:cloudFar", "out:oSurface", "out:oLuma"], FSR.prepareWgsl(on))],
        [`react${s}`, make(`react${s}`, ["F", "tex:surface", "tex:surfaceWas", "tex:change", "tex:lumaNow", "tex:keepWas", "tex:gColour", "depth:gDepth", "samp:linear", "out:oMasks", "out:oKeep"], FSR.reactWgsl(on))],
        [`accumulate${s}`, make(`accumulate${s}`, ["F", "tex:lit", "tex:history", "tex:surface", "tex:masks", "tex:keep", "tex:flicker", "samp:linear", "out:oPicture"], FSR.accumulateWgsl(on))],
      ]; })) as Record<string, Kernel>,
      compose: make("compose", ["F", ...BUFFERS, ...LIGHT, "tex:tSeen", "tex:skyMap", "tex:airMap", "tex:cloudsA", "tex:cloudsB", "tex:cloudNear", "tex:cloudFar", "vol:noise", "samp:skySamp", "tex:seaMap", "tex:shoreMap", "out:oLit"], P.COMPOSE), exposure: make("exposure", ["F", "tex:picture", "samp:linear", "depth:gDepth", "tex:gColour", "tex:gMotion", "eye4=vec4f", "tex:cloudShade", "samp:skySamp"], CLOUD_OVER + P.EXPOSURE),
      change: make("change", ["F", "tex:surface", "tex:lumaNow", "tex:lumaWas", "out:oChange"], FSR.CHANGE), halve: make("halve", ["tex:above", "samp:linear", "out:oHalf"], FSR.HALVE),
      flicker: make("flicker", ["F", "tex:surface", "tex:masks", "tex:lumaNow", "tex:flickerWas", "samp:linear", "out:oHistory", "out:oFlicker"], FSR.FLICKER),
    };
    const o = new Binds(d, ["F", "tex:picture", "eye4<vec4f", "tex:glow", "tex:wide", "tex:hair", "tex:blurred", "tex:kept", "samp:linear"], GPUShaderStage.FRAGMENT), module = d.createShaderModule({ label: "output", code: o.wgsl + P.OUTPUT });
    this.outputKernel = { bind: o, ready: d.createRenderPipelineAsync({ label: "output", layout: o.layout, vertex: { module }, fragment: { module, targets: [{ format: gpu.format }] }, primitive: { topology: "triangle-list" } }).then((p) => { this.output = p; }) };
  }
  async ready(): Promise<void> { const all = await Promise.allSettled([...Object.values(this.k).map((k) => k.ready), ...this.smooth.flat().map((k) => k.ready), this.outputKernel.ready, this.extras.ready, this.fx.ready, this.brushed.ready, this.optic.ready, this.people.ready, this.sky.ready, this.rain.ready, this.spray.ready, this.beasts.ready, this.sea.ready]), bad = all.find((r) => r.status === "rejected"); if (bad) throw (bad as PromiseRejectedResult).reason; const more = this.beside.make(); void Promise.all([...Object.values(more.k), ...more.smooth.flat()].map((k) => k.ready)).then(() => { this.beside.is = more; }, () => {}); }
  /** Rays at the town as it stands, on this card (gpu/check.ts). */
  checkTown(eye: THREE.Vector3, cast: (o: THREE.Vector3, d: THREE.Vector3, far: number) => number | null): ReturnType<typeof checkTown> { return checkTown(this.device, this.scene, eye, cast); }
  /** The town's light has to be gathered again: this copy of the probes has not been kept while the other frame ran. */
  wake(): void { this.restart = this.snap = true; this.cache.forget(); this.cache.startAfresh(); }
  reset(): void { this.restart = this.snap = true; }
  /** Frame.shot, set by whoever is behind the camera (app/director.ts). */ shot: number[] = [0, 0, 0, 0]; private kept: Sheet | null = null;
  /** Keep the picture now shown, to lay over the next ones while they settle: a cut or a slow join. */
  hold(): void {
    const w = this.canvas.width, h = this.canvas.height; if (w < 8 || !this.output || !this.picture[1]!.w) return; this.kept ??= new Sheet(this.device, this.gpu.format, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING); this.spareKept ??= new Sheet(this.device, this.gpu.format, GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING); this.spareKept.size(w, h);
    const e = this.device.createCommandEncoder(), p = e.beginRenderPass({ label: "hold", colorAttachments: [{ view: this.spareKept.view, loadOp: "clear", storeOp: "store" }] }); p.setPipeline(this.output); p.setBindGroup(0, this.outputKernel.bind.with(this.outputs(this.shownNow ?? this.picture[1]!))); p.draw(3); this.rain.draw(p, this.frame, this.eye, this.s.depth.view); this.spray.draw(p, this.frame, this.eye, this.s.depth.view, this.extras.wideView, this.linear); p.end(); this.device.queue.submit([e.finish()]); [this.kept, this.spareKept] = [this.spareKept, this.kept];
  }
  private spareKept: Sheet | null = null;
  /** The two, where they are somebody else (town/folk/skin.ts): Frame.folk, and the colour of their hair or null. */ readonly folk = new Float32Array(2 * FOLK_ROWS * 4); readonly dyed: (number[] | null)[] = [null, null];
  finish(): Promise<undefined> { return this.device.queue.onSubmittedWorkDone(); }

  /** The shown picture's bytes, top row first, red green blue alpha: for scripts, where a canvas cannot always be photographed. */
  private cameraAt = 0; private lastDt = 1 / 60;
  /** Change the finish of the last picture without drawing it again: for tuning. */
  regrade(camera: number[], meter: number[]): void { this.device.queue.writeBuffer(this.frame, this.cameraAt, new Float32Array([...camera, ...meter])); }
  async snapshot(): Promise<{ width: number; height: number; data: Uint8Array }> {
    const d = this.device, w = this.canvas.width, h = this.canvas.height, row = Math.ceil((w * 4) / 256) * 256, t = d.createTexture({ size: [w, h], format: this.gpu.format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC }), b = d.createBuffer({ size: row * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = d.createCommandEncoder(), p = e.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: "clear", storeOp: "store" }] });
    p.setPipeline(this.output); p.setBindGroup(0, this.outputKernel.bind.with(this.outputs(this.shownNow ?? this.picture[1]!))); p.draw(3); this.rain.draw(p, this.frame, this.eye, this.s.depth.view); this.spray.draw(p, this.frame, this.eye, this.s.depth.view, this.extras.wideView, this.linear); p.end(); e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: row }, [w, h]); d.queue.submit([e.finish()]); await b.mapAsync(GPUMapMode.READ);
    const a = new Uint8Array(b.getMappedRange()), data = new Uint8Array(w * h * 4), swap = this.gpu.format === "bgra8unorm"; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 4; k++) data[(y * w + x) * 4 + k] = a[y * row + x * 4 + (swap && k < 3 ? 2 - k : k)]!; b.destroy(); t.destroy(); return { width: w, height: h, data };
  }
  private outputs(picture: Sheet): Record<string, GPUTextureView | GPUBuffer | GPUSampler> { return { F: this.frame, picture: picture.view, eye4: this.eye, glow: this.extras.glowView, wide: this.extras.wideView, hair: this.crop ? this.extras.hairColour.view : this.extras.none, blurred: this.lens ? this.extras.blur.view : this.extras.none, kept: this.kept?.view ?? this.extras.none, linear: this.linear }; }
  /** The two people, and whether they are in the water. */ readonly bathers = [0, 1].map(() => ({ at: new THREE.Vector3(), wet: false, /** What the water left on them: how high up in whole centimetres, and after the point how wet their hair is (person.ts, sodden). */ left: 0 })); /** How far round each is theirs in this frame's picture. */ private spots = [0, 0];
  /** How much of a room by day the eye is in, 0 to 1: a white one is left light (passes.wgsl.ts, EXPOSURE). */ indoors = 0; /** The same by day or night: under a roof all the light is rays, and the bounce is held longer and spread wider (passes.wgsl.ts). */ roofed = 0;
  /** Whatever the camera goes along with: back to where it was a frame ago. */ readonly ride = new THREE.Matrix4(); /** How brightly its screens and its cabin's lamps shine; how blue and green a grey sky is. */ readonly craft: [number, number, number, number] = [0, 0, 0, 0];
  private fill(i: GpuInput): void {
    const f = this.data, c = i.camera, u = i.sky, rgb = (k: string): number[] => (u[k]!.value as THREE.Color).toArray(), s = this.scene.uniforms, v3 = (v: THREE.Vector3): number[] => [v.x, v.y, v.z];
    f.set(c.projectionMatrix.clone().multiply(c.matrixWorldInverse).elements, 0); f.set(i.stillVP.elements, 16); f.set(i.prevVP.elements, 32); waysOf(c, f, 48); let o = 64; const put = (...v: number[]): void => { f.set(v, o); o += 4; }, on = (b: boolean): number => (b ? 1 : 0);
    const step = i.bounceRate === 2 ? [i.frame & 1, 0] : i.bounceRate === 4 ? STEPS4[i.frame & 3]! : [0, 0], l = this.lights.uniforms;
    put(...i.prevDepthRow.toArray()); put(...v3(c.position), i.frame % 4096); put(i.width, i.height, i.shownWidth, i.shownHeight); put(i.jitter.x, i.jitter.y, this.wasJitter.x, this.wasJitter.y); put(c.near, c.far, i.exposure, i.mipBias);
    put(...rgb("zenith"), u.starLight!.value as number); put(...rgb("horizon"), i.sunRadius); put(...rgb("ground"), i.exposure); put(...rgb("keyColour"), i.view ? 0 : i.sharpen); put(...v3(u.keyDir!.value as THREE.Vector3), this.snap ? 1 : 1 - Math.exp(-1.6 * i.dt)); put(...v3(s.topScale!.value as THREE.Vector3), i.bounce); put(...v3(s.topOffset!.value as THREE.Vector3), i.samples);
    put(on(this.restart), on(this.restart), on(i.mirrors), i.view); put(Math.floor(8 * (i.shownWidth / i.width) ** 2), l.dynCount!.value as number, on(i.tight), this.cache.seed); put(i.smart ? 0 : step[0]!, i.smart ? 0 : step[1]!, i.smart ? 1 : i.bounceRate, i.smart ? i.keep : 0); put(i.wet, i.haze, i.view ? 0 : i.glow, i.time); put(i.wind.x, i.wind.y, i.wind.z, this.extras.share); put(...i.hairColour, this.extras.guides); put(...(this.crop ?? [0, 0, 0, 0])); this.cameraAt = o * 4; put(...(i.view ? [0, 1, 1, 0] : i.camera_)); put(...i.meter); f.set(i.faces, o); for (let p = 0; p < 2; p++) f.set(this.dyed[p] ?? (p ? this.extras.colour : i.hairColour), o + p * 24 + 20); o += 64; put(...this.sky.frame.slice(0, 4)); put(...this.sky.frame.slice(4, 8)); put(i.dt, this.lastDt, on(i.jump || this.people.isNew || this.extras.restyled), this.extras.unseen); put(i.rain, on(i.shore), ...this.damp); this.lastDt = i.dt; f.set(i.heads, o); o += 32; for (const [k, p] of this.cache.origin.entries()) put(...v3(p), k === 0 ? this.indoors : k === 1 ? this.roofed : i.hazeFar);
    { const a = this.sky.frame; put(...a.slice(8, 12)); put(...a.slice(12, 16)); put(...a.slice(16)); } put(...this.shot); f.set(this.sea.frame, o); o += 28; f.set(this.ride.elements, o); o += 16; put(...this.craft); f.set(this.fx.lights, o); o += 16; const lens = o; this.optic.aim(f, o, c, i.stillVP, i.width, i.height); if (i.view) f[o + 2] = 0; o += 12; this.bathers.forEach((b, k) => { /* Only beside somebody does the water have to be told from them (passes.wgsl.ts, join): a circle about them, and all of the picture from close to. */ const away = b.wet ? -MIDST.copy(b.at).applyMatrix4(c.matrixWorldInverse).z : -9, tall = (c.projectionMatrix.elements[5]! * i.height) / 2; if (away < -2 || away > 25) put(0, 0, 0, b.left); else if (away < 2.6) put(0, 0, 1e9, b.left); else { MIDST.applyMatrix4(c.projectionMatrix); put((MIDST.x * 0.5 + 0.5) * i.width, (0.5 - MIDST.y * 0.5) * i.height, ((1.5 * tall) / away + 20) ** 2, b.left); } this.spots[k] = f[o - 2]!; });
    for (const k of ["dynPos", "dynDir", "dynColour"]) for (const v of l[k]!.value as THREE.Vector4[]) put(...v.toArray()); f.set(i.play, o); o += i.play.length; f.set(this.folk, o); this.wasJitter.copy(i.jitter); this.snap = false; const q = this.device.queue; q.writeBuffer(this.frame, 0, f); if (this.optic.on) this.optic.fill(f, lens, c, i.jitter, i.width, i.height); const r = f[lens + 2]!; f[lens + 2] = 0; q.writeBuffer(this.plain, 0, f); f[lens + 2] = r;
  }
  private resize(i: GpuInput): void {
    const { width: w, height: h, shownWidth: W, shownHeight: H } = i, small = [this.s.colour, this.s.motion, this.s.depth, this.s.lit, this.s.flick, ...this.rays, this.seen, ...this.past, ...this.now, ...this.work, ...this.spare, ...this.surface, ...this.luma, this.masks, ...this.keep, ...this.flicker]; let changed = false; for (const t of small) changed = t.size(w, h) || changed;
    if (changed) { for (const t of [this.s.change, this.s.asked, this.s.askedDepth]) t.size(Math.ceil(w / 2), Math.ceil(h / 2)); this.list?.destroy(); this.list = this.device.createBuffer({ size: w * h * 12, usage: GPUBufferUsage.STORAGE }); }
    if (i.bounceRate > 1) this.low.size(Math.ceil(w / 2), i.bounceRate === 4 ? Math.ceil(h / 2) : h);
    for (const t of this.picture) changed = t.size(W, H) || changed; if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; } if (changed) this.restart = true;
  }
  render(given: GpuInput): void {
    this.sea.aim(given.camera.position, given.time, given.jump || this.restart); const up = given.camera.position.y, below = 1 - Math.min(1, Math.max(0, (up - BASE + 50) / 250)), i = this.sea.under > 0 ? { ...given, haze: 0, rain: 0 } : up > BASE - 50 ? { ...given, rain: given.rain * below } : given; // Under water there is no air to be hazy and no rain; nor does it rain above the clouds it falls from.
    const d = this.device, q = d.queue, e = d.createCommandEncoder(), s = this.s, F = this.frame, raw = (t: RawTexture): GPUBuffer => t.buffer!; this.resize(i); const glows = (i.glow > 0 || i.camera_[0] > 0) && !i.view, x = this.extras; x.size(i.width, i.height, i.shownWidth, i.shownHeight, { haze: i.haze > 0, glow: glows }); this.crop = i.person && !i.view && x.hasHair ? x.crop(i.stillVP, i.shownWidth, i.shownHeight) : null; const traced = this.cache.schedule(i.camera.position, i.frame, true); if (this.cache.empty) e.clearBuffer(this.probes); this.sky.step(i.dt, i.sun, Math.hypot(i.wind.x, i.wind.z), this.restart, i.camera.position); this.fill(i); this.clock.start();
    const X = Math.ceil(i.width / 8), Y = Math.ceil(i.height / 8), v = (t: Sheet): GPUTextureView => t.view, light = (t: Sheet[]): Record<string, GPUTextureView> => ({ tDirect: v(t[0]!), tBounce: v(t[1]!), tMirror: v(t[2]!) }), outs = (t: Sheet[]): Record<string, GPUTextureView> => ({ oDirect: v(t[0]!), oBounce: v(t[1]!), oMirror: v(t[2]!) }), buffers = { gColour: v(s.colour), gMotion: v(s.motion), gDepth: v(s.depth) };
    const asks = this.spots.some((r) => r > 0) ? this.beside.is : null, k = asks ? { ...this.k, ...asks.k } : this.k, smooth = asks?.smooth ?? this.smooth, wet = Boolean(asks) && this.sea.under <= 0 && !i.view; if (wet) for (const t of [s.sunkColour, s.sunkMotion, s.sunkDepth]) t.size(i.width, i.height); Object.assign(buffers, { sunkColour: v(s.sunkColour), sunkMotion: v(s.sunkMotion), sunkDepth: v(s.sunkDepth) });
    const ray = { F, nodes: raw(this.scene.nodes), tris: raw(this.scene.tris), instances: raw(this.scene.instances), lightTable: raw(this.lights.table), lightGrid: raw(this.lights.grid), probes: this.probes, schedule: this.world.scheduleTable, ...this.sky.forRays, ...this.sea.views };
    const part = (name: string, f: (p: GPUComputePassEncoder) => void): void => { const p = e.beginComputePass({ label: name, ...this.clock.part(name) }); f(p); p.end(); }; this.sky.render(part, i.sun, i.width, i.height); this.sea.step(part); Object.assign(ray, this.sea.views); this.world.sea = this.sea.views; this.rain.moved(part, ray, i.camera.position.x, i.camera.position.z, i.wet > 0 || i.rain > 0);

    if (i.person) { this.people.step(part, e, i.bones, i.jump, i.grips); this.world.people = this.people.buffers; const b = this.people.buffers; x.body = b && { now: b.now, index: b.index, count: this.people.indices }; }
    this.tracks.draw(e, i.tracks, i.camera.position, i.dt); this.world.grassy = i.grass; if (i.grass) this.grass.gather(e, i.scene, i.camera, this.scene.revision); this.world.gather(i.scene, i.camera); this.world.gatherGlass(i.glass);
    const g = e.beginRenderPass({ label: "world", colorAttachments: [{ view: v(s.colour), loadOp: "clear", storeOp: "store" }, { view: v(s.motion), loadOp: "clear", storeOp: "store" }], depthStencilAttachment: { view: v(s.depth), depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "store" }, ...this.clock.part("world") }); this.world.render(g); if (i.grass) this.grass.render(g); this.beasts.render(g); if (!wet) this.sea.draw(g, i.camera); g.end();
    /* Somebody is in the water: keep what has been drawn of them, and only then lay the sea over it, so that they are seen through it as they are and not as the rays' stiff copies. */ if (wet) {
      for (const [a, b] of [[s.colour, s.sunkColour], [s.motion, s.sunkMotion], [s.depth, s.sunkDepth]] as const) e.copyTextureToTexture({ texture: a.texture }, { texture: b.texture }, [i.width, i.height]);
      const o = e.beginRenderPass({ label: "sea", colorAttachments: [{ view: v(s.colour), loadOp: "load", storeOp: "store" }, { view: v(s.motion), loadOp: "load", storeOp: "store" }], depthStencilAttachment: { view: v(s.depth), depthLoadOp: "load", depthStoreOp: "store" }, ...this.clock.part("world") }); this.sea.draw(o, i.camera); o.end();
    }
     const thr = this.optic.on && !i.view ? this.optic : null; if (thr) thr.draw(e, this.clock, i.width, i.height, { colour: v(s.colour), motion: v(s.motion), depth: v(s.depth) }, (p) => { this.world.render(p, thr); if (i.grass) this.grass.render(p, thr.frame); this.beasts.render(p, thr.frame); this.sea.draw(p, thr.camera, thr.frame); });
    if (traced) {
      const { rowData, rowBlend } = this.cache, r = this.rowData, n = (traced + 15) & ~15; for (let j = 0; j < n; j++) { const a = j * 8, b = j * 4; if (j < traced) { r[a] = rowData[b]!; r[a + 1] = rowData[b + 1]!; r[a + 2] = rowData[b + 2]!; r[a + 3] = rowData[b + 3]!; r[a + 4] = rowBlend[j]!; } else r[a + 3] = -1; } q.writeBuffer(this.rows, 0, r, 0, n * 8);
      part("probes", (p) => { k.probeTrace!.run(p, { ...ray, rows: this.rows, rayLight: this.rayLight }, 1, Math.ceil(traced / 4)); k.probeGather!.run(p, { F, rows: this.rows, rayLight: this.rayLight, probes: this.probes }, Math.ceil(traced / 16)); });
    }
    const low = i.bounceRate > 1 && !i.smart ? this.low : this.rays[1]!, s2 = i.shared ? " shared" : "";
    if (i.smart) {
      q.writeBuffer(this.todo, 0, new Uint32Array(12)); const todo = this.todo, list = this.list, b = { ...ray, ...buffers, todo, list };
      part("aim", (p) => { k.aim!.run(p, { F, ...buffers, pDirect: v(this.past[0]!), pBounce: v(this.past[1]!), pMirror: v(this.past[2]!), pStir: v(this.past[3]!), ...outs(this.rays), todo, list }, X, Y); k.aimArgs!.run(p, { todo }, 1); });
      part("sun and lamps", (p) => k.listDirect!.run(p, { ...b, oDirect: v(this.rays[0]!) }, todo, 0)); part("bounce", (p) => k.listBounce!.run(p, { ...b, oBounce: v(low) }, todo, 16)); if (i.mirrors) part("reflections", (p) => k.listMirror!.run(p, { ...b, oMirror: v(this.rays[2]!), oSeen: v(this.seen) }, todo, 32));
    } else if (!i.split && i.bounceRate === 1) part("rays", (p) => k.one!.run(p, { ...ray, ...buffers, ...outs(this.rays), oSeen: v(this.seen) }, X, Y));
    else {
      q.writeBuffer(this.todo, 0, new Uint32Array([0, 1, 1, 0])); const todo = this.todo, list = this.list;
      part("sun and lamps", (p) => { k.direct!.run(p, { ...ray, ...buffers, oDirect: v(this.rays[0]!), oMirror: v(this.rays[2]!), todo, list }, X, Y); k.args!.run(p, { todo }, 1); });
      part("bounce", (p) => k.bounce!.run(p, { ...ray, ...buffers, oBounce: v(low) }, Math.ceil(low.w / 8), Math.ceil(low.h / 8)));
      if (i.mirrors) part("reflections", (p) => k.mirror!.run(p, { ...ray, ...buffers, oMirror: v(this.rays[2]!), oSeen: v(this.seen), todoCount: todo, list }, todo));
    }
    if (this.crop) { x.hairStep(part, ray); x.restyled = false; } else x.restyled = true; if (i.haze > 0 && !i.view) x.hazeStep(part, ray, v(s.depth), v(s.motion)); this.rain.step(part, ray, i.view ? 0 : i.rain, i.wet); this.spray.sent(this.sky.forRays, this.probes);
    let lit = this.now;
    part("denoise", (p) => {
      k[`join${s2}`]!.run(p, { F, tDirect: v(this.rays[0]!), tBounce: v(low), tMirror: v(this.rays[2]!), pDirect: v(this.past[0]!), pBounce: v(this.past[1]!), pMirror: v(this.past[2]!), pStir: v(this.past[3]!), gMotion: v(s.motion), gColour: v(s.colour), gDepth: v(s.depth), ...outs(this.now), oStir: v(this.now[3]!) }, X, Y);
      for (let j = 0; j < i.steps; j++) { const to = j % 2 ? this.spare : this.work; smooth[i.shared ? 1 : 0]![j]!.run(p, { F, ...light(lit), tSeen: v(this.seen), gMotion: v(s.motion), gColour: v(s.colour), ...outs(to) }, X, Y); lit = to; }
    });
    // Her skin, then colour; then glass; then the air in front of it all.
    const l3 = light(lit), airy = (i.haze > 0 || i.person) && !i.view; part("compose", (p) => { if (i.person) { x.spread(p, X, Y, { gColour: v(s.colour), tDirect: v(lit[0]!), tBounce: v(lit[1]!) }); l3.tDirect = v(x.skin); } k.compose!.run(p, { F, ...buffers, ...l3, tSeen: v(this.seen), ...this.sky.forView, ...this.sea.views, oLit: v(s.lit) }, X, Y); });
    if (this.world.hasGlass && !i.view) { if (this.world.movingGlass) { const p = e.beginRenderPass({ label: "glass, asking", colorAttachments: [{ view: v(s.asked), loadOp: "clear", clearValue: [0, 0, 0, 0], storeOp: "store" }], depthStencilAttachment: { view: v(s.askedDepth), depthLoadOp: "clear", depthClearValue: 0, depthStoreOp: "discard" }, ...this.clock.part("compose") }); p.setViewport(0, 0, i.width / 2, i.height / 2, 0, 1); this.world.renderGlass(p, v(s.depth), null, ray); p.end(); }
      const p = e.beginRenderPass({ label: "glass", colorAttachments: [{ view: v(s.lit), loadOp: "load", storeOp: "store" }], ...this.clock.part("compose") }); this.world.renderGlass(p, v(s.depth), v(s.asked), ray); if (thr) this.world.renderGlass(p, v(s.depth), this.world.noneAsked, { ...ray, F: thr.frame }, thr.frame); p.end(); }
    if (this.points.any && !i.view && i.camera.position.y > 40) { const p = e.beginRenderPass({ label: "points", colorAttachments: [{ view: v(s.lit), loadOp: "load", storeOp: "store" }] }); this.points.draw(p, v(s.depth), { ...this.sky.forRays, ...this.sky.volume }); p.end(); }
    if (airy) part("compose", (p) => x.air(p, X, Y, i.haze > 0, { ...buffers, lit: v(s.lit), tDirect: v(lit[0]!), tBounce: v(lit[1]!) })); let L = airy ? x.lit : s.lit; if (this.fx.smoke.on && !i.view) part("smoke", (p) => this.fx.smoke.run(p, ray)); if (this.fx.lights_ && !i.view) { const was = L; part("flash", (p) => { L = this.fx.light(p, i.width, i.height, { ...ray, ...buffers, lit: v(was) }); }); } if ((this.brushed.wanted || this.world.steel) && !i.view) { const was = L; part("steel", (p) => { L = this.brushed.light(p, i.width, i.height, { ...ray, ...buffers, lit: v(was) }); }); }
    if (this.crop) x.hairDraw(e, this.clock.part("hair"), v(s.depth), v(s.colour), this.world.films());
    part("upscale", (p) => {
      const [surface, surfaceWas] = this.surface as [Sheet, Sheet], [lumaNow, lumaWas] = this.luma as [Sheet, Sheet], [keep, keepWas] = this.keep as [Sheet, Sheet], m = s.change.mips, linear = this.linear, hx = Math.ceil(s.change.w / 8), hy = Math.ceil(s.change.h / 8);
      k[`prepare${s2}`]!.run(p, { F, lit: v(L), gMotion: v(s.motion), gDepth: v(s.depth), ...this.sky.volume, oSurface: v(surface), oLuma: v(lumaNow) }, X, Y); k.change!.run(p, { F, surface: v(surface), lumaNow: v(lumaNow), lumaWas: v(lumaWas), oChange: m[0]! }, hx, hy); k.halve!.run(p, { above: m[0]!, linear, oHalf: m[1]! }, Math.ceil(hx / 2), Math.ceil(hy / 2)); k.halve!.run(p, { above: m[1]!, linear, oHalf: m[2]! }, Math.ceil(hx / 4), Math.ceil(hy / 4));
      k[`react${s2}`]!.run(p, { F, surface: v(surface), surfaceWas: v(surfaceWas), change: v(s.change), lumaNow: v(lumaNow), keepWas: v(keepWas), gColour: v(s.colour), gDepth: v(s.depth), linear, oMasks: v(this.masks), oKeep: v(keep) }, X, Y); k.flicker!.run(p, { F, surface: v(surface), masks: v(this.masks), lumaNow: v(lumaNow), flickerWas: v(this.flicker[1]!), linear, oHistory: v(this.flicker[0]!), oFlicker: v(s.flick) }, X, Y);
      k[`accumulate${s2}`]!.run(p, { F, lit: v(L), history: v(this.picture[1]!), surface: v(surface), masks: v(this.masks), keep: v(keep), flicker: v(s.flick), linear, oPicture: v(this.picture[0]!) }, Math.ceil(i.shownWidth / 8), Math.ceil(i.shownHeight / 8));
    });
    const seen = i.view ? this.picture[0]! : this.fx.draw(e, this.clock, this.picture[0]!, thr?.frame, { probes: this.probes, gDepth: v(s.depth), noise: this.sky.noise, ...this.sky.forRays }); this.shownNow = seen === this.picture[0] ? null : seen;
    if (glows) part("glow", (p) => x.glow(p, v(seen)));
    part("output", (p) => k.exposure!.run(p, { F, picture: v(seen), linear: this.linear, gDepth: v(s.depth), gColour: v(s.colour), gMotion: v(s.motion), eye4: this.eye, cloudShade: this.sky.forRays.cloudShade!, skySamp: this.sky.samp }, 1)); const lens = glows && i.camera_[0]! > 0; if (lens) part("glow", (p) => x.lens(p, { gMotion: v(s.motion), gDepth: v(s.depth), eye4: this.eye })); this.lens = lens;
    const o = e.beginRenderPass({ label: "output", colorAttachments: [{ view: this.context.getCurrentTexture().createView(), loadOp: "clear", storeOp: "store" }], ...this.clock.part("output") }); o.setPipeline(this.output); o.setBindGroup(0, this.outputKernel.bind.with(this.outputs(seen))); o.draw(3); this.rain.draw(o, F, this.eye, v(s.depth)); this.spray.draw(o, F, this.eye, v(s.depth), this.extras.wideView, this.linear); o.end();
    const read = this.clock.end(e); q.submit([e.finish()]); read(); this.sky.sent(); this.people.sent?.(); this.people.sent = null;
    [this.past, this.now] = [this.now, this.past]; for (const pair of [this.surface, this.luma, this.keep, this.flicker, this.picture]) pair.reverse(); this.restart = false;
  }
}
