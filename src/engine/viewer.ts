// The renderer, the camera and the frame. Mirrors the game's engine/viewer.ts: it
// fills the pipeline's slots and owns no world content.
import { Tracks } from "../town/tracks.js";
import * as THREE from "three";
import { AoPass } from "./render/ao.js";
import { BONE_ROWS } from "./gpu/people.wgsl.js";
import { PLAY_ROWS } from "../town/folk/play.js";
import { AutoExposure } from "./render/exposure.js";
import { FramePipeline, type PassContext } from "./render/pipeline.js";
import { OutputPass } from "./render/output.js";
import { SceneRoots } from "./render/roots.js";
import { FrameTarget } from "./render/target.js";
import type { SurfaceUniforms } from "./render/surface.js";
import { ComposePass } from "./lighting/compose.js";
import { Denoiser } from "./lighting/denoise.js";
import { LightField } from "./lighting/lights.js";
import { ProbeCache } from "./lighting/probes.js";
import { newSkyUniforms, setSky } from "./lighting/sky.glsl.js";
import { TracePass } from "./lighting/trace.js";
import { RayScene } from "./rays/rayScene.js";
import { went } from "./gpu/device.js";
import { RawTexture } from "./rays/raw.js";
import type { Gpu } from "./gpu/device.js";
import { GpuFrame } from "./gpu/gpuFrame.js"; import { type Card, noCard } from "./gpu/none.js";
import { ShadowFit } from "./shadows.js";
import { newDayState, skyAt } from "./time/day.js";
import { Haze } from "./time/haze.js";
import { Fsr3Upscaler } from "./upscale/fsr3.js";
import { jitterAt, TemporalUpscaler } from "./upscale/temporal.js";
import type { Mode } from "../town/town.js";
import type { LampSpec } from "../town/types.js";

export interface Settings { /** WebGPU: the camera's finish, and how its eye adapts (light.wgsl.ts, Frame.camera and Frame.meter). */ camera: boolean; finish: number[]; meter: number[]; mode: Mode; scale: number; pixelRatio: number; view: number; sharpen: number; denoise: number; mirrors: boolean; /** How hard it rains, 0 to 1. */ rain: number; /** The sea lies at nought. */ shore: boolean; bounce: number; samples: number; /** While the sun moves: how far a probe goes toward what it sees now, and how many frames of direct light are kept. */ follow: number[]; sharpTextures: boolean; tightLight: boolean; holdStill: boolean; upscaler: "fsr3" | "simple"; /** What draws the ray-traced frame. */ backend: "webgl" | "webgpu"; /** WebGPU: each kind of ray as a job of its own. */ split: boolean; /** A bounce ray on every pixel, every second or every fourth. */ bounceRate: 1 | 2 | 4; /** WebGPU: rays only where the light is not yet settled. */ smart: boolean; /** WebGPU: neighbours read once a group. */ shared: boolean; /** WebGPU only. Ground wet 0 to 1; haze, 1 as the hour and the weather have it (time/haze.ts), 0 none; glow; wind in metres a second; the person. */ wet: number; haze: number; glow: number; grass: boolean; wind: number; person: boolean; hair: [number, number, number]; /** Most pixels drawn before upscaling, 0 for no limit. The game's V2 draws at most 1.2 million. */ cap: number }
export class Viewer {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(60, 1, 0.12, 2400);
  readonly roots = new SceneRoots(this.scene); readonly pipeline: FramePipeline;
  readonly rays: RayScene; readonly lights: LightField; readonly probes: ProbeCache; readonly day = newDayState(); /** How hazy the air is. */ readonly haze = new Haze();
  readonly settings: Settings = { mode: "rays", scale: 0.67, pixelRatio: Math.min(2, window.devicePixelRatio || 1), view: 0, sharpen: 0.6, denoise: 4, mirrors: true, bounce: 7, samples: 1, follow: [0.45, 10], sharpTextures: true, tightLight: true, holdStill: false, upscaler: "fsr3", backend: "webgl", split: true, bounceRate: 1, smart: true, shared: true, wet: 0, rain: 0, shore: false, haze: 0, glow: 0, grass: true, camera: true, finish: [0.5, 1.12, 1.08, 0.2], meter: [0.215, 0.72, 0.3, 3.2], wind: 1.6, person: false, hair: [0.16, 0.062, 0.026], cap: 0 };
  readonly surface: SurfaceUniforms;
  private readonly surfaceFrame = new FrameTarget(0, true); private readonly litFrame = new FrameTarget(4, false);
  private readonly trace: TracePass; private readonly denoise: Denoiser; private readonly compose: ComposePass; readonly upscaler = new TemporalUpscaler(); readonly fsr3: Fsr3Upscaler; private readonly ao = new AoPass(); private readonly exposure = new AutoExposure(); private readonly output: OutputPass;
  private readonly sky = newSkyUniforms(); private readonly jitter = new THREE.Vector2(); frame = 0;
  private readonly cam = { invViewProj: { value: new THREE.Matrix4() }, eye: { value: new THREE.Vector3() }, nearFar: { value: new THREE.Vector2() }, prevDepthRow: { value: new THREE.Vector4() } };
  private readonly stillProjection = new THREE.Matrix4(); private hadPrevious = false;
  // The game's own shadow maps, for "maps" mode.
  readonly sun = new THREE.DirectionalLight(0xffffff, 1); private readonly fill = new THREE.HemisphereLight(0xffffff, 0x3a3226, 1); private readonly shadowFit = new ShadowFit(); private shadowsBuilt = false;
  private readonly spots: THREE.SpotLight[] = []; readonly glassMaterial: THREE.ShaderMaterial; private readonly glassScene = new THREE.Scene();
  private readonly windNow = new THREE.Vector3(); /** Added to the wind: what somebody at speed feels. */ readonly draught = new THREE.Vector3(); /** The game's own seconds: waves, animals and cloth read it. It goes on with the steps, drawn or not (tick, app/main.ts). */ clockNow = 0;
  readonly gpu: GpuFrame | null; /** What people and animals write to: the card, or something that takes it all and does nothing. */ readonly card: Card; private wasOnGpu = false; private scaleNow = 1;
  constructor(readonly container: HTMLElement, lamps: LampSpec[], leafMap: THREE.Texture, gpu: Gpu | null) {
    RawTexture.device = gpu?.device ?? null;
    const r = (this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" }));
    r.shadowMap.enabled = true; r.shadowMap.autoUpdate = false; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; this.scene.matrixWorldAutoUpdate = false; container.prepend(r.domElement);
    this.pipeline = new FramePipeline(r); this.rays = new RayScene(r, { min: [-2048, -60, -2048], max: [2048, 2400, 2048] }); this.rays.tell = (m) => { console.warn(m); went(m); }; this.lights = new LightField(r, lamps);
    this.surface = { schedule: this.lights.uniforms.schedule!, viewProj: { value: new THREE.Matrix4() }, prevViewProj: { value: new THREE.Matrix4() }, leafMap: { value: leafMap }, mipBias: { value: 0 } };
    const shared = { ...this.rays.uniforms, ...this.lights.uniforms, ...this.sky, sunRadius: { value: 0.00465 } };
    this.probes = new ProbeCache(shared); this.trace = new TracePass({ ...shared, ...this.probes.uniforms, invViewProj: this.cam.invViewProj, eye: this.cam.eye });
    this.fsr3 = new Fsr3Upscaler({ ...this.cam, prevViewProj: this.surface.prevViewProj }); this.denoise = new Denoiser({ ...this.cam, prevViewProj: this.surface.prevViewProj }); this.compose = new ComposePass({ ...this.sky, invViewProj: this.cam.invViewProj, eye: this.cam.eye }); this.output = new OutputPass({ ...this.sky, invViewProj: this.cam.invViewProj, eye: this.cam.eye }); this.exposure.enabled = true;
    this.ao.configure({ enabled: true, samples: 12 } as never);
    this.glassMaterial = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...this.sky, gDepth: { value: null }, eye: this.cam.eye, size: { value: new THREE.Vector2() } },
      vertexShader: "varying vec3 vAt; varying vec3 vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; vN = normal; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "uniform sampler2D gDepth; uniform vec3 eye; uniform vec2 size; varying vec3 vAt; varying vec3 vN; uniform vec3 horizon, zenith; void main() { if (gl_FragCoord.z > texture2D(gDepth, gl_FragCoord.xy / size).r) discard; vec3 v = normalize(vAt - eye); float f = 0.05 + 0.7 * pow(1.0 - abs(dot(v, normalize(vN))), 5.0); vec3 r = reflect(v, normalize(vN) * -sign(dot(v, vN))); gl_FragColor = vec4(mix(horizon, zenith, max(r.y, 0.0)) * 0.7, f); }" });
    this.glassScene.matrixWorldAutoUpdate = false;
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    for (let i = 0; i < 8; i++) { const s = new THREE.SpotLight(0xffffff, 0, 28, 1.08, 0.75, 2); s.matrixAutoUpdate = true; this.spots.push(s); }
    this.gpu = gpu ? new GpuFrame(gpu, this.rays, this.lights, this.probes) : null; if (this.gpu) r.domElement.after(this.gpu.canvas); this.card = this.gpu ?? noCard();
    this.passes(); new ResizeObserver(() => this.resize()).observe(container); this.resize();
  }
  addGlass(g: THREE.Object3D): void { this.glassScene.add(g); }
  private passes(): void {
    const raysOn = (): boolean => this.settings.mode === "rays", p = this.pipeline, r = this.renderer;
    p.use("world", { render: ({ scene, camera }) => {
      if (raysOn()) { r.setRenderTarget(this.surfaceFrame.target); r.setClearColor(0, 0); r.clear(); r.render(scene, camera); }
      else { if (this.shadowFit.update(camera)) r.shadowMap.needsUpdate = true; r.setRenderTarget(this.litFrame.target); r.setClearColor(0, 1); r.clear(); r.render(scene, camera); r.autoClear = false; this.glass(this.litFrame.target, this.litFrame, true); r.autoClear = true; }
    } });
    p.use("probes", { enabled: raysOn, render: () => this.probes.render(r, this.camera.position, this.frame) });
    p.use("rays", { enabled: raysOn, render: () => { const u = this.trace.material.uniforms; u.mirrors!.value = this.settings.mirrors; u.samples!.value = this.settings.samples; u.bounceReach!.value = this.settings.bounce; u.showCost!.value = this.settings.view === 6; this.trace.render(r, this.surfaceFrame, this.frame, this.settings.view === 6 ? 1 : this.settings.bounceRate); } });
    p.use("denoise", { enabled: raysOn, render: () => { this.denoise.tight = this.settings.tightLight; this.denoise.steps = this.settings.view === 6 ? 0 : this.settings.denoise; if (this.settings.view === 6) this.denoise.restart = true; this.denoise.render(r, this.trace, this.surfaceFrame); } });
    p.use("compose", { enabled: raysOn, render: () => { this.compose.material.uniforms.view!.value = this.settings.view; this.compose.render(r, this.surfaceFrame, this.denoise); if (!this.settings.view) { r.autoClear = false; this.glass(this.compose.target, this.surfaceFrame, false); r.autoClear = true; } } });
    p.use("ao", { enabled: () => !raysOn(), render: () => this.ao.render(r, this.camera, this.litFrame as never) });
    p.use("upscale", { enabled: raysOn, render: () => { const [w, h] = this.outSize(); if (this.settings.upscaler === "fsr3") return this.fsr3.render(r, { lit: this.compose.target.texture, frame: this.surfaceFrame, jitter: this.jitter, exposure: 0.78 * this.day.exposure, width: w, height: h }); this.upscaler.holdStill = this.settings.holdStill; this.upscaler.render(r, this.compose.target.texture, this.surfaceFrame, this.denoise.memory, this.jitter, w, h); } });
    p.use("exposure", { render: () => this.exposure.render(r, raysOn() ? this.picture : this.litFrame.colour) });
    p.use("output", { render: () => this.output.render(r, { picture: raysOn() ? this.picture : this.litFrame.colour, adapted: this.exposure.texture, exposure: 0.78 * this.day.exposure, sharpen: raysOn() && !this.settings.view ? this.settings.sharpen : 0, plain: raysOn() && this.settings.view > 3, ...(!raysOn() && { ao: this.ao.texture, depth: this.litFrame.depth }) }) });
  }
  private glass(into: THREE.WebGLRenderTarget, frame: FrameTarget, own: boolean): void { const u = this.glassMaterial.uniforms; u.gDepth!.value = own ? null : frame.depth; this.glassMaterial.depthTest = own; u.size!.value.copy(frame.resolution); if (own) return void this.glassOwnDepth(into); this.renderer.setRenderTarget(into); this.renderer.render(this.glassScene, this.camera); }
  private readonly farDepth = (() => { const t = new THREE.DataTexture(new Float32Array([1, 1, 1, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; })();
  private glassOwnDepth(into: THREE.WebGLRenderTarget): void { this.glassMaterial.uniforms.gDepth!.value = this.farDepth; this.renderer.setRenderTarget(into); this.renderer.render(this.glassScene, this.camera); }

  /** The full-size picture, whichever upscaler made it. */
  private get picture(): THREE.Texture { return this.settings.upscaler === "fsr3" ? this.fsr3.texture : this.upscaler.texture; }
  /** Whether the next frame is WebGPU's. The ray-cost view and the shadow maps are WebGL's only. */
  get onGpu(): boolean { return this.gpu !== null && !this.gpu.lost && this.settings.backend === "webgpu" && this.settings.mode === "rays" && this.settings.view !== 6; }
  /** Card milliseconds for each part of the frame, whichever draws it. */
  get passTimes(): Map<string, number> { return this.wasOnGpu ? this.gpu!.clock.ms : this.pipeline.gpu.ms; }
  private outSize(): [number, number] { return [this.renderer.domElement.width, this.renderer.domElement.height]; }
  get renderSize(): THREE.Vector2 { return this.settings.mode === "rays" ? this.surfaceFrame.resolution : this.litFrame.resolution; }
  resize(): void {
    const w = this.container.clientWidth, h = Math.max(1, this.container.clientHeight); const { scale, cap } = this.settings;
    // Drawn at no more than `cap` pixels, and shown at no more than twice that each way: past it the upscaler is only guessing, and a huge screen pays for every guess.
    this.renderer.setPixelRatio(cap ? Math.min(this.settings.pixelRatio, Math.sqrt((4 * cap) / (w * h))) : this.settings.pixelRatio); this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const [W, H] = this.outSize(); this.scaleNow = cap ? Math.min(scale, Math.sqrt(cap / (W * H))) : scale; if (this.settings.mode === "rays") this.surfaceFrame.setSize(Math.max(8, Math.round(W * this.scaleNow)), Math.max(8, Math.round(H * this.scaleNow))); else this.litFrame.setSize(W, H); this.reset();
  }
  /** Forget the past: a jump cut, a new size, another mode. */
  /** What the two people are doing: faces, bones and heads (town/person.ts, town/face.ts), the time since the last frame, and whether one was put somewhere else by hand. */ readonly faces = new Float32Array(64); /** Small pushes in the middle of a face (town/folk/play.ts). */ readonly play = new Float32Array(2 * PLAY_ROWS * 4); readonly bones = new Float32Array(BONE_ROWS * 16); readonly heads = new Float32Array(32); /** What hands and clips have hold of a skirt by (town/gather.ts). */ grips: { at: number; pins: Float32Array } | null = null; /** What has trodden where. */ readonly tracks = new Tracks(); dt = 1 / 60; jump = true;
  reset(): void { this.denoise.restart = this.upscaler.restart = this.fsr3.restart = true; this.gpu?.reset(); this.exposure.reset(); this.hadPrevious = false; }
  /** Lamps far out in the country. */ homes: { x: number; y: number; z: number }[] = []; private lit = -1;
  private lastHour = -1; private still = 0;
  setTime(hour: number): void {
    // Two seconds after the clock stops, the probes have caught up.
    this.still = hour === this.lastHour ? this.still + 1 : 0; /* The clock was put somewhere else, not run on. */ { const by = Math.abs(hour - this.lastHour); if (Math.min(by, 24 - by) > 0.15) this.probes.startAfresh(); } this.lastHour = hour; this.probes.active = this.still < 120; this.probes.blend = this.probes.active ? this.settings.follow[0]! : 0.18;
    skyAt(hour, undefined, this.day); setSky(this.sky, this.day); this.lights.setTime(hour, this.day.sunElevation); if (this.gpu && this.lit !== this.lights.version) { this.lit = this.lights.version; const f = this.lights.far(this.homes, this.day.sunElevation, hour); this.gpu.points.set(f.data, f.count); }
    if (this.settings.mode === "maps") { const k = this.sky.keyColour!.value as THREE.Color; this.sun.color.copy(k); this.sun.intensity = Math.PI; this.shadowFit.setDirection(this.sky.keyDir!.value); this.fill.color.copy(this.day.fillColour); this.fill.groundColor.copy(this.day.fillColour).multiplyScalar(0.4); this.fill.intensity = this.day.fill * 1.5; }
  }
  setMode(mode: Mode, bounds: THREE.Box3): void {
    this.settings.mode = mode; const extra = [this.sun, this.sun.target, this.fill, ...this.spots, ...this.spots.map((s) => s.target)];
    if (mode === "maps") { this.roots.keep(...extra); if (!this.shadowsBuilt) { this.sun.position.set(50, 60, 50); this.sun.updateMatrixWorld(); this.shadowFit.build(this.scene, bounds, { focusRadius: 32, mapSize: 2048, cascades: 3 }); this.shadowsBuilt = true; } }
    else this.roots.drop(...extra, ...this.scene.children.filter((c) => c.userData.shadowCascade || /cascade/.test(c.name)));
    if (mode === "rays") this.shadowsBuilt = false; this.resize();
  }
  /** "maps" mode lights the nearest lamps with spots, as the game does. */
  private aimSpots(): void { const e = this.camera.position, near = this.lights.lights.filter((l) => l.kind === "street").map((l) => ({ l, d: l.p.distanceToSquared(e) })).sort((a, b) => a.d - b.d); this.spots.forEach((s, i) => { const l = near[i]?.l; if (!l) return; s.position.copy(l.p); s.target.position.copy(l.p).setY(l.p.y - 5); s.color.setRGB(1, 0.76, 0.48); s.intensity = this.day.lightsOn ? 9 * Math.PI : 0; s.updateMatrixWorld(); s.target.updateMatrixWorld(); }); }

  render(): void {
    const c = this.camera, r = this.renderer; this.frame++; c.far = this.onGpu ? 90000 : 2400; /* Only for telling what is in view: WebGPU's depth has no far end. */ r.info.reset(); c.updateMatrixWorld(); c.updateProjectionMatrix(); this.stillProjection.copy(c.projectionMatrix);
    const still = this.surface.viewProj.value; if (this.hadPrevious) this.surface.prevViewProj.value.copy(still);
    // Drawn small, a texture picks a blurrier copy of itself: ask for the one full size would use, a little sharper, since frames are averaged.
    this.surface.mipBias.value = this.settings.mode === "rays" && this.settings.sharpTextures ? Math.log2(this.scaleNow) - 0.5 : 0;
    this.wasView.copy(this.view); still.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); this.view.copy(c.matrixWorldInverse); if (!this.hadPrevious) { this.surface.prevViewProj.value.copy(still); this.wasView.copy(this.view); } this.hadPrevious = true;
    const w = this.wasView.elements; this.cam.prevDepthRow.value.set(-w[2]!, -w[6]!, -w[10]!, -w[14]!);
    if (this.settings.mode === "rays") { const { x, y } = this.surfaceFrame.resolution; jitterAt(this.frame, this.scaleNow, this.jitter); c.projectionMatrix.elements[8]! -= (2 * this.jitter.x) / x; c.projectionMatrix.elements[9]! -= (2 * this.jitter.y) / y; } else this.aimSpots();
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.cam.invViewProj.value.multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse); this.cam.eye.value.copy(c.position); this.cam.nearFar.value.set(c.near, c.far);
    this.rays.update(); const on = this.onGpu; if (on !== this.wasOnGpu) { this.wasOnGpu = on; if (this.gpu) this.gpu.canvas.hidden = !on; if (on) this.gpu!.wake(); else { this.probes.forget(); this.reset(); this.surface.prevViewProj.value.copy(still); } }
    if (on) { const s = this.settings, [W, H] = this.outSize(), { x, y } = this.surfaceFrame.resolution; this.gpu!.render({ scene: this.scene, glass: this.glassScene, camera: c, stillVP: still, prevVP: this.surface.prevViewProj.value, prevDepthRow: this.cam.prevDepthRow.value, jitter: this.jitter, frame: this.frame, sky: this.sky, sun: this.day.sunDirection, sunRadius: 0.00465, exposure: 0.78 * this.day.exposure, sharpen: s.sharpen, view: s.view, mirrors: s.mirrors, bounce: s.bounce, samples: s.samples, tight: s.tightLight, steps: s.denoise, mipBias: this.surface.mipBias.value, split: s.split, bounceRate: s.bounceRate, smart: s.smart, keep: this.probes.active ? s.follow[1]! : 28, shared: s.shared, wet: s.wet, rain: s.rain, shore: s.shore, haze: this.haze.near(s.haze, this.day.exposure, this.day.night), hazeFar: s.haze * this.haze.now, glow: s.glow, grass: s.grass, tracks: this.tracks, faces: this.faces, play: this.play, bones: this.bones, grips: this.grips, heads: this.heads, dt: this.dt, jump: this.jump, camera_: s.camera ? s.finish : [0, 1, 1, 0], meter: s.camera ? [s.meter[0]!, s.meter[1]!, s.meter[2]!, /* Night should stay night. */ s.meter[3]! * (1 - 0.3 * Math.min(1, Math.max(0, this.day.exposure - 1)))] : [0.2, 0.6, 0.4, 2 * 0.78 * this.day.exposure], wind: this.windNow.set(0.8, 0.06, 0.6).multiplyScalar(s.wind).add(this.draught), person: s.person, hairColour: s.hair, time: this.clockNow, width: x, height: y, shownWidth: W, shownHeight: H }); this.jump = false; c.projectionMatrix.copy(this.stillProjection); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); return; }
    const ctx: PassContext = { renderer: r, scene: this.scene, camera: c, roots: this.roots, frame: this.frame }; this.pipeline.render(ctx);
    c.projectionMatrix.copy(this.stillProjection); c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
  private readonly view = new THREE.Matrix4(); private readonly wasView = new THREE.Matrix4();
  /** Wait for the graphics card to finish: the only honest way to time a frame. */
  finish(): void | Promise<undefined> { if (this.wasOnGpu) return this.gpu!.finish(); const gl = this.renderer.getContext(); this.renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); }
}
