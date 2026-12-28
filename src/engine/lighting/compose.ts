// Surface × light. The one place colour and lighting meet.
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX, postTarget } from "../render/fullscreen.js";
import { SURFACE_CODE_GLSL } from "../render/surface.js";
import type { FrameTarget } from "../render/target.js";
import type { Denoiser } from "./denoise.js";
import { SKY_LIGHT_GLSL } from "./sky.glsl.js";
export const SKY_VIEW_GLSL = /* glsl */ `
float starHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
vec3 skyView(vec3 d) {
  vec3 c = skyRadiance(d); float s = dot(d, keyDir);
  c += min(keyColour * 40.0, vec3(30.0)) * smoothstep(0.99996, 0.99999, s) * (0.05 + step(0.05, keyColour.r));
  if (starLight > 0.0 && d.y > 0.0) { vec3 g = floor(d * 260.0); c += vec3(0.5) * starLight * step(0.9985, starHash(g)) * smoothstep(0.0, 0.2, d.y); }
  return c;
}
vec3 haze(vec3 c, vec3 d, float dist) { return mix(horizon * 0.92 + keyColour * 0.03 * pow(max(dot(d, keyDir), 0.0), 8.0), c, exp(-max(0.0, dist - 40.0) * 0.00042)); }
`;
const FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D gColour, gMotion, gDepth, tDirect, tBounce, tMirror; uniform mat4 invViewProj; uniform vec3 eye; uniform int view;
${SURFACE_CODE_GLSL}
${SKY_LIGHT_GLSL}
${SKY_VIEW_GLSL}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); float depth = texelFetch(gDepth, at, 0).r;
  vec4 w = invViewProj * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0); vec3 v = w.xyz / w.w - eye; float dist = length(v); v /= dist;
  if (depth >= 1.0) { gl_FragColor = vec4(skyView(v), 1.0); return; }
  vec4 g = texelFetch(gColour, at, 0), m = texelFetch(gMotion, at, 0); vec3 base = g.rgb * g.rgb, N = octDecode(m.xy); float rough, glow; decodeSurface(g.a, rough, glow);
  vec3 D = texelFetch(tDirect, at, 0).rgb, B = texelFetch(tBounce, at, 0).rgb, R = texelFetch(tMirror, at, 0).rgb;
  vec3 c = glow > 0.0 ? base * glow : base * (D + B);
  if (rough < 0.4 && glow == 0.0) { float f = 0.04 + 0.96 * pow(1.0 - max(0.0, -dot(v, dot(v, N) > 0.0 ? -N : N)), 5.0); c = mix(c, R, f); }
  c = haze(c, v, dist);
  if (view == 1) c = D + B; if (view == 2) c = B; if (view == 3) c = D; if (view == 4) c = vec3(0.5) + vec3(m.zw * 40.0, 0.0); if (view == 5) c = N * 0.5 + 0.5;
  if (view == 6) { float t = D.r / 260.0; c = clamp(vec3(t * 3.0 - 1.0, 1.2 - abs(t * 3.0 - 1.4), 1.4 - t * 3.0), 0.0, 1.0); }
  if (view == 7) { float n = texelFetch(tDirect, at, 0).a; c = n < 3.0 ? vec3(1.0, 0.1, 0.1) : vec3(n / 64.0); }
  gl_FragColor = vec4(c, 1.0);
}`;
export class ComposePass {
  readonly target = postTarget("lit"); readonly material: THREE.ShaderMaterial; private readonly quad = new FullscreenQuad();
  constructor(shared: Record<string, THREE.IUniform>) { this.material = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, uniforms: { ...shared, gColour: { value: null }, gMotion: { value: null }, gDepth: { value: null }, tDirect: { value: null }, tBounce: { value: null }, tMirror: { value: null }, view: { value: 0 } } }); }
  render(renderer: THREE.WebGLRenderer, frame: FrameTarget, light: Denoiser): void {
    const { x, y } = frame.resolution; if (this.target.width !== x || this.target.height !== y) this.target.setSize(x, y);
    const u = this.material.uniforms; u.gColour!.value = frame.colour; u.gMotion!.value = frame.motion; u.gDepth!.value = frame.depth; [u.tDirect!.value, u.tBounce!.value, u.tMirror!.value] = light.result;
    this.quad.draw(renderer, this.material, this.target);
  }
}
