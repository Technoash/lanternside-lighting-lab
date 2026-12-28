// Exposure, tone mapping, a light sharpen and the sRGB encode, once, onto the canvas.
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "./fullscreen.js";
import { ADAPTATION_GLSL } from "./exposure.js";
import { SKY_LIGHT_GLSL } from "../lighting/sky.glsl.js";
import { SKY_VIEW_GLSL } from "../lighting/compose.js";
const FRAGMENT = /* glsl */ `
varying vec2 vUv; uniform sampler2D picture, aoTexture, gDepth; uniform vec2 texel; uniform float toneMappingExposure, sharpen; uniform bool maps, plain; uniform mat4 invViewProj; uniform vec3 eye;
${ADAPTATION_GLSL}
${SKY_LIGHT_GLSL}
${SKY_VIEW_GLSL}
vec3 film(vec3 v) { const mat3 A = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777), B = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602); v = A * v; v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(B * v, 0.0, 1.0); }
vec3 screen(vec2 uv, float e) {
  vec3 c = texture2D(picture, uv).rgb;
  if (maps) { float d = texture2D(gDepth, uv).r; vec4 w = invViewProj * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vec3 v = w.xyz / w.w - eye; float r = length(v); v /= r; c = d >= 1.0 ? skyView(v) : haze(c * texture2D(aoTexture, uv).r, v, r); }
  return plain ? c : film(c * e / 0.6);
}
void main() {
  float e = toneMappingExposure * adaptation(); vec3 c = screen(vUv, e);
  if (sharpen > 0.0) { // 
    vec3 n = screen(vUv + vec2(0.0, texel.y), e), s = screen(vUv - vec2(0.0, texel.y), e), l = screen(vUv - vec2(texel.x, 0.0), e), r = screen(vUv + vec2(texel.x, 0.0), e);
    // RCAS, from AMD FidelityFX (ffx_fsr1.h, MIT; notice in upscale/fsr3.ts): as strong as it can be without any channel leaving its neighbours' range.
    vec3 lo = min(min(n, s), min(l, r)), hi = max(max(n, s), max(l, r)); const vec3 L = vec3(0.5, 1.0, 0.5);
    float least = min(min(dot(n, L), dot(s, L)), min(dot(l, L), dot(r, L))), k = clamp(dot(c, L) / max(least, 1e-5), 0.0, 1.0);
    vec3 a3 = max(-lo / max(4.0 * hi, 1e-5) * k, (1.0 - hi) / min(4.0 * lo - 4.0, -1e-5)); float a = max(-0.1875, min(max(a3.r, max(a3.g, a3.b)), 0.0)) * exp2(2.0 * sharpen - 2.0);
    c = clamp((c + (n + s + l + r) * a) / (1.0 + 4.0 * a), 0.0, 1.0);
  }
  gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(0.41666)) - 0.055, step(0.0031308, c)), 1.0);
}`;
export class OutputPass {
  private readonly quad = new FullscreenQuad(); readonly material: THREE.ShaderMaterial;
  constructor(shared: Record<string, THREE.IUniform>) { this.material = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { ...shared, picture: { value: null }, aoTexture: { value: null }, gDepth: { value: null }, adaptLum: { value: null }, texel: { value: new THREE.Vector2() }, toneMappingExposure: { value: 0.78 }, sharpen: { value: 0.6 }, maps: { value: false }, plain: { value: false } } }); }
  render(renderer: THREE.WebGLRenderer, set: { picture: THREE.Texture; adapted: THREE.Texture; exposure: number; sharpen: number; ao?: THREE.Texture; depth?: THREE.Texture; plain: boolean }): void {
    const u = this.material.uniforms; u.picture!.value = set.picture; u.adaptLum!.value = set.adapted; u.toneMappingExposure!.value = set.exposure; u.sharpen!.value = set.sharpen; u.maps!.value = Boolean(set.ao); u.aoTexture!.value = set.ao ?? null; u.gDepth!.value = set.depth ?? null; u.plain!.value = set.plain;
    renderer.getDrawingBufferSize(u.texel!.value); u.texel!.value.set(1 / u.texel!.value.x, 1 / u.texel!.value.y); this.quad.draw(renderer, this.material, null);
  }
}
