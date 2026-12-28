// Per pixel, per frame: one ray at the sun or moon, one at a lamp, one into the room
// for bounce light and contact shade, and one more off anything glossy.
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "../render/fullscreen.js";
import { SURFACE_CODE_GLSL } from "../render/surface.js";
import type { FrameTarget } from "../render/target.js";
import { SHADE_GLSL } from "./shade.glsl.js";
import { PROBE_READ_GLSL } from "./probes.js";
/** Which pixel a bounce ray is traced for when not every pixel has one, : rate 2 is a checkerboard, rate 4 one of each 2x2, a different one each frame. `lowStep`: this frame's pixel in the block, then the rate. */
export const BOUNCE_RATE_GLSL = /* glsl */ `
uniform ivec3 lowStep;
ivec2 bounceAt(ivec2 lo) { return lowStep.z == 1 ? lo : lowStep.z == 2 ? ivec2(lo.x * 2 + ((lo.y + lowStep.x) & 1), lo.y) : lo * 2 + lowStep.xy; }
ivec2 bounceLow(ivec2 at) { return lowStep.z == 1 ? at : lowStep.z == 2 ? ivec2(at.x >> 1, at.y) : at >> 1; }
`;
/** One source, three shaders: every ray, all but the bounce, or the bounce alone into a smaller target. */
const fragment = (part: "all" | "direct" | "bounce"): string => /* glsl */ `
precision highp int;
${part === "bounce" ? "layout(location=0) out vec4 oBounce;" : "layout(location=0) out vec4 oDirect; layout(location=1) out vec4 oBounce; layout(location=2) out vec4 oMirror;"}
uniform vec2 fullSize;
${BOUNCE_RATE_GLSL}
varying vec2 vUv;
uniform sampler2D gColour, gMotion, gDepth;
uniform mat4 invViewProj; uniform vec3 eye; uniform float frameNo; uniform float bounceReach; uniform int samples; uniform bool mirrors; uniform bool showCost;
${SURFACE_CODE_GLSL}
${SHADE_GLSL}
${PROBE_READ_GLSL}
vec3 lightHit(vec3 P, vec3 n) {
  // One shadow ray for what a ray has landed on: the sun or a lamp, by turns.
  vec3 near = probeLight(P + n * 0.25, n, 0.667);
  return near + (rnd() < 0.5 ? keyLight(P, n, vec2(rnd(), rnd()), 260.0) : lampLight(P, n, vec3(rnd(), rnd(), rnd()))) * 2.0;
}
void main() {
  ivec2 at = ${part === "bounce" ? "min(bounceAt(ivec2(gl_FragCoord.xy)), ivec2(fullSize) - 1)" : "ivec2(gl_FragCoord.xy)"}; vec2 px = vec2(at) + 0.5; float depth = texelFetch(gDepth, at, 0).r;
  oBounce = vec4(0.0);${part === "bounce" ? "" : " oDirect = oMirror = vec4(0.0);"} if (depth >= 1.0) return;
  vec4 w = invViewProj * vec4(px / fullSize * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0); vec3 P = w.xyz / w.w;
  vec3 view = P - eye; float dist = length(view); view /= dist;
  vec3 N = octDecode(texelFetch(gMotion, at, 0).xy); if (dot(N, view) > 0.0) N = -N;
  float rough, glow; decodeSurface(texelFetch(gColour, at, 0).a, rough, glow);
  seed(uvec2(at), uint(frameNo));
  vec3 O = P + N * (0.02 + dist * 0.0011) - view * (0.004 + dist * 0.0006);
  vec2 u = vec2(spread(px, frameNo), spread(px.yx + 31.7, frameNo + 17.0));
  float open = 0.0; vec3 D = vec3(0.0), B = vec3(0.0);
  for (int i = 0; i < samples; i++) { // each extra ray falls in a different part of the light: halves of the range, turned by the golden ratio
  vec2 v = fract(u + vec2(float(i) / float(samples), float(i) * 0.61803399));
  ${part === "bounce" ? "rnd();" : "D += keyLight(O, N, v, 3000.0) + lampLight(O, N, vec3(rnd(), fract(v + 0.37)));"}
  ${part === "direct" ? "}" : `  vec3 d = cosineDir(N, fract(v.yx + vec2(0.61, 0.17))); Hit h;
  if (trace(O, d, bounceReach, false, h)) { B += min(h.albedo * lightHit(O + d * h.t + h.normal * 0.02, h.normal) + emissionOf(h), vec3(6.0)); }
  else B += probeRing(O + d * bounceReach) >= 0 ? probeLight(O + d * bounceReach, d, 1.0) : skyRadiance(d);
  open += clamp(h.t / bounceReach, 0.0, 1.0); }
  oBounce = vec4(B, open) / float(samples);`}
  ${part === "bounce" ? "" : `oDirect.rgb = D / float(samples);
  if (mirrors && rough < 0.4 && glow == 0.0) {
    vec3 r = coneDir(reflect(view, N), u, rough * rough * 1.5); if (dot(r, N) < 0.01) r = normalize(r + N * 0.05); Hit m;
    if (trace(O, r, 260.0, false, m)) { vec3 Q = O + r * m.t + m.normal * 0.02; oMirror.rgb = mix(min(m.albedo * lightHit(Q, m.normal) + emissionOf(m), vec3(6.0)), horizon, 1.0 - exp(-m.t * 0.0012)); }
    else oMirror.rgb = min(skyRadiance(r), vec3(6.0));
  }
  if (showCost) oDirect.rgb = vec3(float(rayCost));`}
}`;
const STEPS4 = [[0, 0], [1, 1], [1, 0], [0, 1]] as const;
export class TracePass {
  readonly target = layers(3); private readonly low = layers(1);
  /** Every ray in one shader. The other two share its uniforms. */
  readonly material: THREE.ShaderMaterial; private readonly direct: THREE.ShaderMaterial; private readonly bounce: THREE.ShaderMaterial;
  readonly lowStep = new THREE.Vector3(0, 0, 1); private readonly quad = new FullscreenQuad();
  constructor(shared: Record<string, THREE.IUniform>) {
    const uniforms = { ...shared, gColour: { value: null }, gMotion: { value: null }, gDepth: { value: null }, fullSize: { value: new THREE.Vector2(1, 1) }, lowStep: { value: this.lowStep }, frameNo: { value: 0 }, bounceReach: { value: 7 }, samples: { value: 1 }, mirrors: { value: true }, showCost: { value: false } };
    const make = (part: "all" | "direct" | "bounce"): THREE.ShaderMaterial => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERTEX, fragmentShader: fragment(part), depthTest: false, depthWrite: false, uniforms }); this.material = make("all"); this.direct = make("direct"); this.bounce = make("bounce");
  }
  /** Direct light, bounce light and reflections; the bounce at its own size when only some pixels have a ray. */
  get textures(): THREE.Texture[] { const [d, b, m] = this.target.textures; return [d!, this.lowStep.z === 1 ? b! : this.low.texture, m!]; }
  render(renderer: THREE.WebGLRenderer, frame: FrameTarget, n: number, rate: 1 | 2 | 4 = 1): void {
    const { x, y } = frame.resolution; if (this.target.width !== x || this.target.height !== y) this.target.setSize(x, y);
    const u = this.material.uniforms; u.gColour!.value = frame.colour; u.gMotion!.value = frame.motion; u.gDepth!.value = frame.depth; u.frameNo!.value = n % 4096; (u.fullSize!.value as THREE.Vector2).set(x, y);
    if (rate === 1) { this.lowStep.set(0, 0, 1); this.quad.draw(renderer, this.material, this.target); return; }
    const s = rate === 2 ? [n & 1, 0] : STEPS4[n & 3]!; this.lowStep.set(s[0]!, s[1]!, rate); const w = Math.ceil(x / 2), h = rate === 4 ? Math.ceil(y / 2) : y; if (this.low.width !== w || this.low.height !== h) this.low.setSize(w, h);
    this.quad.draw(renderer, this.direct, this.target); this.quad.draw(renderer, this.bounce, this.low);
  }
}
const layers = (count: number): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(1, 1, { count, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
