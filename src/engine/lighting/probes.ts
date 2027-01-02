// The light cache: a grid of points round the camera, each remembering the light
// arriving from every direction, in three rings (2 m apart near, 18 m far). A fixed
// number are re-traced each frame: new ones first, then whichever has waited
// longest. That budget is the whole cost, whatever the town's size, and it is how
// the cache follows the sun and forgets a building that has gone.
//
// The rings wrap: moving forward re-uses the storage that fell off behind.
import * as THREE from "three";
import { SHADE_GLSL } from "./shade.glsl.js";
export const DIM = [24, 10, 24] as const, SPACING = [2, 6, 18] as const;
const RINGS = SPACING.length, PER = DIM[0] * DIM[1] * DIM[2], AW = DIM[0] * DIM[1], AH = DIM[2] * RINGS;
export const PROBE_READ_GLSL = /* glsl */ `
uniform sampler2D probe0, probe1, probe2, probe3, probe4;
uniform ivec3 probeOrigin[${RINGS}];
const ivec3 PDIM = ivec3(${DIM.join(",")});
ivec2 probeTexel(ivec3 g, int ring) { ivec3 m = ((g % PDIM) + PDIM) % PDIM; return ivec2(m.y * PDIM.x + m.x, ring * PDIM.z + m.z); }
float probeSpacing(int r) { return r == 0 ? ${SPACING[0]}.0 : r == 1 ? ${SPACING[1]}.0 : ${SPACING[2]}.0; }
int probeRing(vec3 P) {
  for (int r = 0; r < ${RINGS}; r++) { vec3 g = P / probeSpacing(r) - vec3(probeOrigin[r]); if (all(greaterThan(g, vec3(0.6))) && all(lessThan(g, vec3(PDIM) - 1.6))) return r; }
  return -1;
}
// Light at P: over the hemisphere round 'n' (lobe 0.667: irradiance over pi), or toward 'n' (lobe 1).
vec3 probeLight(vec3 P, vec3 n, float lobe) {
  int ring = probeRing(P); if (ring < 0) return skyRadiance(normalize(n + vec3(0.0, 0.6, 0.0))) * 0.6;
  float s = probeSpacing(ring); vec3 g = P / s; ivec3 b = ivec3(floor(g)); vec3 f = g - vec3(b);
  vec3 sum = vec3(0.0); float total = 0.0;
  for (int i = 0; i < 8; i++) {
    ivec3 o = ivec3(i & 1, (i >> 1) & 1, i >> 2); ivec3 c = b + o; ivec2 at = probeTexel(c, ring);
    vec4 c0 = texelFetch(probe0, at, 0); if (c0.a < 0.02) continue;
    vec3 w3 = mix(1.0 - f, f, vec3(o)); float w = w3.x * w3.y * w3.z * c0.a;
    // What the probe can see: past the distance it usually sees that way, P is behind a wall from it.
    vec3 to = P - vec3(c) * s; float d = length(to); vec4 r = texelFetch(probe4, at, 0);
    float sees = max(0.15 * s, r.x + dot(r.yzw, to / max(d, 1e-3)));
    w *= max(0.002, smoothstep(1.6, 0.8, d / sees));
    w *= 0.2 + max(0.0, -dot(to, n) / max(d, 1e-3) + 0.4);
    vec3 L = c0.rgb + lobe * vec3(dot(texelFetch(probe1, at, 0).xyz, n), dot(texelFetch(probe2, at, 0).xyz, n), dot(texelFetch(probe3, at, 0).xyz, n));
    sum += max(L, 0.0) * w; total += w;
  }
  return total > 1e-5 ? sum / total : vec3(0.0);
}
`;
const TOUCHED = 1e6, NEW = 1e9;
/** Most probes one frame can take, and the rays each fires. */
const ROWS = 2048, RAYS = 24;
/** Points of light traced a second (384 a frame at 60), and the seconds a point waits between traces at that rate, by which `blend` is said. */ const A_SECOND = 23040, BETWEEN = 0.75;
export const PROBE_RAYS = RAYS;
// Same ray, same place in the pattern, wherever it is asked for: the tracing pass and the gathering pass both call this.
const PATTERN = /* glsl */ `
vec3 probeRay(int i, uint row, float frame) {
  uint h = (row + 1u) * 2654435761u ^ uint(frame) * 1597334677u; h ^= h >> 15u; h *= 2246822519u; h ^= h >> 13u;
  float turn = float(h & 65535u) / 65536.0, lift = float(h >> 16u) / 65536.0;
  float y = 1.0 - 2.0 * (float(i) + lift) / ${RAYS}.0, a = 6.2831853 * (float(i) * 0.61803399 + turn), k = sqrt(max(0.0, 1.0 - y * y));
  return vec3(k * cos(a), y, k * sin(a));
}`;
const SPACE = `float spacingOf(float ring) { return ring < 0.5 ? ${SPACING[0]}.0 : ring < 1.5 ? ${SPACING[1]}.0 : ${SPACING[2]}.0; }`;
// One ray a pixel, a probe a row. Thousands of short jobs keep a graphics card busy; a few hundred long ones do not.
const TRACE = /* glsl */ `
#define MAX_STEPS 256
precision highp int;
layout(location=0) out vec4 oRay;
${SHADE_GLSL}
${PROBE_READ_GLSL}
${PATTERN}
${SPACE}
uniform sampler2D rows; uniform float seedFrame;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 p = texelFetch(rows, ivec2(at.y & 63, at.y >> 6), 0); float s = spacingOf(p.w), reach = s * 24.0 + 40.0;
  vec3 from = p.xyz * s, d = probeRay(at.x, uint(at.y), seedFrame); seed(uvec2(at) + 7u, uint(seedFrame)); Hit h;
  if (!trace(from, d, reach, false, h)) { oRay = vec4(min(skyRadiance(d), vec3(8.0)), reach); return; }
  vec3 P = from + d * h.t + h.normal * 0.03;
  vec3 e = keyLight(P, h.normal, vec2(rnd(), rnd()), 300.0) + lampLight(P, h.normal, vec3(rnd(), rnd(), rnd())) + probeLight(P + h.normal * 0.2, h.normal, 0.667);
  oRay = vec4(min(h.albedo * e + emissionOf(h), vec3(8.0)), h.t);
}`;
const VERTEX = /* glsl */ `
attribute vec4 probe; attribute float row; // grid coordinate, ring; which row its rays are in
flat varying float vSpacing; flat varying int vRow;
${SPACE}
void main() {
  const ivec3 D = ivec3(${DIM.join(",")}); ivec3 g = ivec3(probe.xyz), m = ((g % D) + D) % D; int ring = int(probe.w);
  vSpacing = spacingOf(probe.w); vRow = int(row);
  gl_Position = vec4((vec2(m.y * D.x + m.x, ring * D.z + m.z) + 0.5) / vec2(${AW}.0, ${AH}.0) * 2.0 - 1.0, 0.0, 1.0); gl_PointSize = 1.0;
}`;
const FRAGMENT = /* glsl */ `
precision highp int;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; layout(location=4) out vec4 o4;
flat varying float vSpacing; flat varying int vRow;
uniform sampler2D rayLight; uniform float seedFrame;
${PATTERN}
void main() {
  vec3 c0 = vec3(0.0), r1 = vec3(0.0), g1 = vec3(0.0), b1 = vec3(0.0), d1 = vec3(0.0); float d0 = 0.0, inside = 0.0;
  for (int i = 0; i < ${RAYS}; i++) {
    vec3 d = probeRay(i, uint(vRow), seedFrame); vec4 L = texelFetch(rayLight, ivec2(i, vRow), 0); if (L.a < 0.12) inside += 1.0;
    c0 += L.rgb; r1 += L.r * d; g1 += L.g * d; b1 += L.b * d; float dd = min(L.a, vSpacing * 2.0); d0 += dd; d1 += dd * d;
  }
  float n = 1.0 / ${RAYS}.0;
  o0 = vec4(c0 * n, inside * n > 0.3 ? 0.03 : 1.0); o1 = vec4(r1 * n * 3.0, 0.0); o2 = vec4(g1 * n * 3.0, 0.0); o3 = vec4(b1 * n * 3.0, 0.0); o4 = vec4(d0 * n, d1 * n * 3.0);
}`;
const COPY = /* glsl */ `
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2; layout(location=3) out vec4 o3; layout(location=4) out vec4 o4;
uniform sampler2D s0, s1, s2, s3, s4;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); o0 = texelFetch(s0, p, 0); o1 = texelFetch(s1, p, 0); o2 = texelFetch(s2, p, 0); o3 = texelFetch(s3, p, 0); o4 = texelFetch(s4, p, 0); }`;
const target = (): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(AW, AH, { count: 5, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });

export class ProbeCache {
  /** Points a second, as a share of what is usual. */ budget = 384; /** How far a probe goes toward what it sees now. */ blend = 0.18;
  /** The sun is moving, or something has just changed. Otherwise the cache is already right, and a third of the rays keep it so. */
  active = true; frozen = false;
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly store = target(); private readonly copy = target();
  private readonly rayTarget = new THREE.WebGLRenderTarget(RAYS, ROWS, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  readonly rowBlend = new Float32Array(PER * RINGS); readonly rowData = new Float32Array(PER * RINGS * 4); private readonly rows = new THREE.DataTexture(this.rowData.subarray(0, ROWS * 4), 64, ROWS / 64, THREE.RGBAFormat, THREE.FloatType);
  readonly origin = SPACING.map(() => new THREE.Vector3(1e9));
  /** `origin` as three sends an ivec3 array: plain numbers in a row. Given vectors it sends zeros and says nothing. */
  private readonly originInts = new Int32Array(RINGS * 3);
  /** Per slot: the grid point stored there, frames since it was traced (NEW: never; TOUCHED: something near it changed), and how much its place matters. */
  private readonly held = new Int32Array(PER * RINGS * 3); private readonly age = new Float32Array(PER * RINGS).fill(NEW); private readonly weight = new Float32Array(PER * RINGS); private readonly key = new Float32Array(PER * RINGS); /** When each was last traced, and how many of its next answers are taken more eagerly. */ private readonly when = new Float64Array(PER * RINGS); private readonly settle = new Uint8Array(PER * RINGS); private last = 0;
  /** Slots that now stand for another place and have not been traced there: whoever keeps the light empties them. */ readonly cleared: number[] = [];
  private readonly points: THREE.Points[]; private readonly probes: THREE.BufferAttribute[]; private readonly rowOf: THREE.BufferAttribute[]; private readonly scene = new THREE.Scene(); private readonly camera = new THREE.Camera();
  private readonly copyScene = new THREE.Scene(); private readonly traceScene = new THREE.Scene(); private readonly seedFrame = { value: 0 };
  waiting = 0;
  /**
   * After a jump, to another place or another hour, everything held is light from somewhere else, and eased toward the truth
   * a few hundred at a time it would hang about for seconds. So for a few frames every probe is asked at once, starting from
   * the dark: how far each goes toward its answer, frame by frame. Each frame is one more bounce, and a closed room needs them all;
   * and the sky's own small map is only right after four (gpu/sky.ts). WebGPU only; `empty` is true on the first.
   */
  private rush: number[] = []; empty = false;
  startAfresh(): void { this.rush = [1, 1, 1, 1, 1, 1, 0.5, 0.34]; }
  constructor(shared: Record<string, THREE.IUniform>) {
    this.uniforms = { probe0: { value: this.copy.textures[0] }, probe1: { value: this.copy.textures[1] }, probe2: { value: this.copy.textures[2] }, probe3: { value: this.copy.textures[3] }, probe4: { value: this.copy.textures[4] }, probeOrigin: { value: this.originInts } };
    const flat = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }", quad = (scene: THREE.Scene, m: THREE.ShaderMaterial): void => { const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; scene.add(q); };
    quad(this.traceScene, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: flat, fragmentShader: TRACE, depthTest: false, depthWrite: false, uniforms: { ...shared, ...this.uniforms, rows: { value: this.rows }, seedFrame: this.seedFrame } }));
    // Two draws: a probe seen for the first time is taken as traced; the rest are eased toward the new answer.
    const materials = [1, 0.18].map((alpha) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { rayLight: { value: this.rayTarget.texture }, seedFrame: this.seedFrame }, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor, blendAlpha: alpha }));
    this.probes = materials.map(() => new THREE.BufferAttribute(new Float32Array(ROWS * 4), 4).setUsage(THREE.DynamicDrawUsage)); this.rowOf = materials.map(() => new THREE.BufferAttribute(new Float32Array(ROWS), 1).setUsage(THREE.DynamicDrawUsage));
    this.points = materials.map((m, i) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(ROWS * 3), 3)); g.setAttribute("probe", this.probes[i]!); g.setAttribute("row", this.rowOf[i]!); const p = new THREE.Points(g, m); p.frustumCulled = false; this.scene.add(p); return p; });
    quad(this.copyScene, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: flat, fragmentShader: COPY, depthTest: false, depthWrite: false, uniforms: Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`s${i}`, { value: this.store.textures[i] }])) }));
  }
  /** Something fixed changed near `box`: those probes go to the front of the queue. */
  touch(min: number[], max: number[]): void {
    const h = this.held;
    for (let r = 0, s = 0; r < RINGS; r++) { const sp = SPACING[r]!, m = sp * 3; for (let i = 0; i < PER; i++, s++) { const x = h[s * 3]! * sp, y = h[s * 3 + 1]! * sp, z = h[s * 3 + 2]! * sp; if (x > min[0]! - m && x < max[0]! + m && y > min[1]! - m && y < max[1]! + m && z > min[2]! - m && z < max[2]! + m && this.age[s]! < TOUCHED) this.age[s] = TOUCHED; } }
  }
  /** The ring has moved: slots whose grid point fell off behind now stand for one in front. */
  private place(r: number): void {
    const o = this.origin[r]!, h = this.held, [X, Y, Z] = DIM;
    for (let z = 0; z < Z; z++) for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) {
      const gx = o.x + x, gy = o.y + y, gz = o.z + z, s = r * PER + ((((gz % Z) + Z) % Z) * Y + (((gy % Y) + Y) % Y)) * X + (((gx % X) + X) % X), i = s * 3;
      if (h[i] !== gx || h[i + 1] !== gy || h[i + 2] !== gz) { h[i] = gx; h[i + 1] = gy; h[i + 2] = gz; this.age[s] = NEW; this.cleared.push(s); }
      const dx = x / X - 0.5, dz = z / Z - 0.5; this.weight[s] = (1.4 - Math.sqrt(dx * dx + dz * dz)) * (r === 0 ? 1.6 : 1);
    }
  }
  private readonly counts = new Int32Array(64);
  private fresh = 0; private old = 0;
  get seed(): number { return this.seedFrame.value; }
  /** Every probe is out of date: the store they were kept in is not the one about to be read. */
  forget(): void { this.age.fill(NEW); }
  /** Choose this frame's probes: how many, their places in `rowData`, and how far each moves toward its new answer in `rowBlend`. */
  schedule(eye: THREE.Vector3, frame: number, atOnce = false, seconds = performance.now() / 1000): number {
    if (this.frozen) return 0; this.empty = false; this.cleared.length = 0; const dt = Math.min(0.1, Math.max(1 / 240, this.last ? seconds - this.last : 1 / 60)); this.last = seconds;
    for (let r = 0; r < RINGS; r++) {
      const sp = SPACING[r]!, o = this.origin[r]!, x = Math.round(eye.x / sp - DIM[0] / 2), y = Math.max(r === 0 ? -1e6 : Math.floor(-6 / sp), Math.round(eye.y / sp - DIM[1] * 0.4)), z = Math.round(eye.z / sp - DIM[2] / 2);
      if (r === 0 && atOnce && Math.max(Math.abs(o.x - x), Math.abs(o.y - y), Math.abs(o.z - z)) > 6) this.startAfresh(); if (o.x !== x || o.y !== y || o.z !== z) { o.set(x, y, z); this.originInts.set([x, y, z], r * 3); this.place(r); }
    }
    const go = atOnce ? this.rush.shift() : 0; if (go) {
      this.empty = this.rush.length === 7; const { held, rowData, rowBlend } = this, n = this.age.length; for (let s = 0; s < n; s++) { rowData[s * 4] = held[s * 3]!; rowData[s * 4 + 1] = held[s * 3 + 1]!; rowData[s * 4 + 2] = held[s * 3 + 2]!; rowData[s * 4 + 3] = (s / PER) | 0; rowBlend[s] = go; }
      this.age.fill(0); this.when.fill(seconds); this.settle.fill(0); this.cleared.length = 0; this.waiting = 0; this.seedFrame.value = frame % 65536; return n;
    }
    // The most overdue first, found by counting into bins (a full sort of 17,280 every frame cost more than some whole passes).
    const { age, weight, key, counts, held } = this, n = age.length; let waiting = 0; counts.fill(0);
    for (let s = 0; s < n; s++) { const a = age[s]! + dt * 60 /* in sixtieths of a second */; age[s] = a; const due = a >= TOUCHED; if (due) waiting++; const k = due ? 1e7 : a * weight[s]!; key[s] = k; if (k > 12) counts[k >= TOUCHED ? 63 : Math.min(62, (k * 0.25) | 0)]!++; }
    this.waiting = waiting; const per = A_SECOND * (this.budget / 384) * dt, budget = Math.min(ROWS, Math.ceil(waiting > 4000 ? per * 3 : this.active || waiting > 0 ? per : per / 3));
    let bin = 63, sum = counts[63]!; while (bin > 0 && sum < budget) sum += counts[--bin]!;
    const floor = bin === 63 ? TOUCHED : Math.max(12, bin * 4); let total = 0, fresh = 0, old = 0;
    for (let i = 0, s = (frame * 7919) % n; i < n && total < budget; i++, s = s + 1 === n ? 0 : s + 1) {
      if (key[s]! <= floor && !(bin === 63 && key[s]! >= floor)) continue; const w = age[s]! >= NEW ? 0 : 1, at = w ? old++ : fresh++, r = (s / PER) | 0, x = held[s * 3]!, y = held[s * 3 + 1]!, z = held[s * 3 + 2]!;
      this.probes[w]!.setXYZW(at, x, y, z, r); this.rowOf[w]!.setX(at, total); const t = total * 4; this.rowData[t] = x; this.rowData[t + 1] = y; this.rowData[t + 2] = z; this.rowData[t + 3] = r; /* One seen for the first time is taken as it is; one just touched takes a half, a third, a quarter, and settles at once; the rest by how long they have waited. */ if (!w) this.settle[s] = 3; else if (age[s]! >= TOUCHED) this.settle[s] = 3;
      const again = this.settle[s]!; let take = 1; if (w) { take = 1 - Math.pow(1 - this.blend, Math.min(8, (seconds - this.when[s]!) / BETWEEN)); if (again) { take = Math.max(take, 1 / (5 - again)); this.settle[s] = again - 1; } } this.rowBlend[total] = take; this.when[s] = seconds; if (!w) { const c = this.cleared.indexOf(s); if (c >= 0) this.cleared.splice(c, 1); } age[s] = 0; total++;
    }
    this.fresh = fresh; this.old = old; this.seedFrame.value = frame % 65536; return total;
  }
  render(renderer: THREE.WebGLRenderer, eye: THREE.Vector3, frame: number): void {
    const total = this.schedule(eye, frame), { fresh, old } = this; if (!total) return;
    this.rows.needsUpdate = true;
    this.points.forEach((p, i) => { const c = i ? old : fresh; p.geometry.setDrawRange(0, c); p.visible = c > 0; if (c) { this.probes[i]!.needsUpdate = true; this.rowOf[i]!.needsUpdate = true; } });
    const auto = renderer.autoClear; renderer.autoClear = false; const t = this.rayTarget; t.scissorTest = true; t.scissor.set(0, 0, RAYS, total);
    renderer.setRenderTarget(t); renderer.render(this.traceScene, this.camera);
    renderer.setRenderTarget(this.store); renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(this.copy); renderer.render(this.copyScene, this.camera);
    renderer.autoClear = auto;
  }
  static get count(): number { return PER * RINGS; }
  static get rays(): number { return RAYS; }
}
