// AMD FidelityFX Super Resolution 3 upscaler, ported to WebGL2 fragment passes.
//
// Ported from the FidelityFX SDK 2.4.0 (ffx_fsr3upscaler_*.h, ffx_fsr1.h):
//   Copyright (C) 2026 Advanced Micro Devices, Inc.
//   Permission is hereby granted, free of charge, to any person obtaining a copy
//   of this software and associated documentation files (the "Software"), to deal
//   in the Software without restriction, including without limitation the rights
//   to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
//   copies of the Software, and to permit persons to whom the Software is
//   furnished to do so, subject to the following conditions:
//   The above copyright notice and this permission notice shall be included in
//   all copies or substantial portions of the Software.
//   THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
//   IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
//   FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
//   AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
//   LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
//   OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
//   THE SOFTWARE.
//
// Where it differs, because WebGL2 has no compute shaders or scattered writes:
//   - Previous depth is last frame's real depth, compared with where this point was
//     from last frame's camera, instead of this frame's depth scattered backwards.
//   - New locks are gathered by the screen pixel they belong to, not scattered to it.
//   - The luma-change pyramid is one half-size pass and the driver's mipmaps.
//   - The sky has no surface to carry a motion, so its motion is worked out here
//     from how the camera turned; and a surface counts as uncovered only where two
//     surfaces moved against each other. 
//   - Exposure is the renderer's own. The sharpener (RCAS) is in render/output.ts.
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "../render/fullscreen.js";
import { History, VIEW_DEPTH_GLSL, type FrameTarget } from "../render/target.js";

const COMMON = /* glsl */ `
precision highp int;
varying vec2 vUv;
uniform vec2 renderSize, upscaleSize, jitter, prevJitter; uniform float exposure; uniform bool restart;
const float EPS = 6.1e-5;
#define sat(x) clamp(x, 0.0, 1.0)
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float velocity4K(vec2 mv) { return length(mv * vec2(3840.0, 2160.0)); }
float minOverMax(float a, float b, float zero) { float m = max(a, b); return m != 0.0 ? min(a, b) / m : zero; }
bool inside(vec2 uv) { return all(greaterThanEqual(uv, vec2(0.0))) && all(lessThanEqual(uv, vec2(1.0))); }
ivec2 clampTo(ivec2 p, vec2 size) { return clamp(p, ivec2(0), ivec2(size) - 1); }
`;
// 1. The nearest depth in each 3x3, the motion of whatever is there, and brightness.
const PREPARE = COMMON + /* glsl */ `
layout(location=0) out vec4 oSurface; layout(location=1) out vec4 oLuma;
uniform sampler2D lit, gMotion, gDepth; uniform vec2 nearFar; uniform mat4 invViewProj, prevViewProj; uniform vec3 eye;
vec2 skyMotion(ivec2 p) {
  vec2 ndc = (vec2(p) + 0.5) / renderSize * 2.0 - 1.0; vec4 w = invViewProj * vec4(ndc, 1.0, 1.0), c = prevViewProj * vec4(w.xyz / w.w - eye, 0.0);
  return c.w > 0.0 ? (c.xy / c.w - (ndc - 2.0 * jitter / renderSize)) * 0.5 : vec2(0.0);
}
${VIEW_DEPTH_GLSL}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); float near = texelFetch(gDepth, at, 0).r, far = near; ivec2 where_ = at;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 p = at + ivec2(x, y); if (p != clampTo(p, renderSize)) continue; float d = texelFetch(gDepth, p, 0).r;
    if (d < near) { near = d; where_ = p; } far = max(far, d);
  }
  oSurface = near >= 1.0 ? vec4(skyMotion(where_), 65000.0, 65000.0) : vec4(-texelFetch(gMotion, where_, 0).zw, min(viewDepthOf(near, nearFar), 65000.0), far >= 1.0 ? 65000.0 : min(viewDepthOf(far, nearFar), 65000.0));
  oLuma = vec4(luma(max(texelFetch(lit, at, 0).rgb, 0.0)), 0.0, 0.0, 1.0);
}`;
// 2. Has the light on a surface changed? Five brightnesses now against five then, sorted: the smallest honest difference.
const CHANGE = COMMON + /* glsl */ `
uniform sampler2D surface, lumaNow, lumaWas;
void five(sampler2D t, vec2 uv, out float s[5]) {
  ivec2 b = ivec2(floor(uv * renderSize)); ivec2 o[5] = ivec2[5](ivec2(0), ivec2(-1, 0), ivec2(1, 0), ivec2(0, -1), ivec2(0, 1));
  for (int i = 0; i < 5; i++) s[i] = max(texelFetch(t, clampTo(b + o[i], renderSize), 0).r * exposure, EPS);
  #define CS(i, j) { float t0 = min(s[i], s[j]); s[j] = max(s[i], s[j]); s[i] = t0; }
  CS(0, 3) CS(1, 4) CS(0, 2) CS(1, 3) CS(0, 1) CS(2, 4) CS(1, 2) CS(3, 4) CS(2, 3)
}
float difference(ivec2 p) {
  vec2 uv = (vec2(p) + 0.5) / renderSize, was = uv + prevJitter / renderSize + texelFetch(surface, p, 0).xy; if (!inside(was)) return 0.0;
  float a[5], b[5]; five(lumaNow, uv + jitter / renderSize, a); five(lumaWas, was, b);
  float least = 65503.0; int i = 0, j = 0;
  for (int k = 0; k < 5; k++) {
    float d = a[i] - b[j]; if (abs(d) <= EPS) return 0.0;
    d = sign(d) * (1.0 - minOverMax(a[i], b[j], 0.0)); if (abs(d) < abs(least)) least = d;
    if (a[i] < b[j]) i++; else j++;
  }
  return least < 65503.0 ? least : 0.0;
}
void main() {
  ivec2 b = ivec2(gl_FragCoord.xy) * 2; vec2 sum = vec2(0.0);
  if (!restart) for (int i = 0; i < 4; i++) { float d = difference(clampTo(b + ivec2(i & 1, i >> 1), renderSize)); sum += vec2(d, sign(d)); }
  gl_FragColor = vec4(sum * 0.25, 0.0, 1.0);
}`;
// 3. How far to trust the past at each drawn pixel, and which thin bright or dark lines to protect.
const REACT = COMMON + /* glsl */ `
layout(location=0) out vec4 oMasks; layout(location=1) out vec4 oKeep;
uniform sampler2D surface, surfaceWas, change, lumaNow, keepWas, gDepth; uniform mat4 invViewProj; uniform vec4 prevDepthRow; uniform vec2 nearFar;
${VIEW_DEPTH_GLSL}
float uncovered(vec2 uv, vec2 mv, float depthThen) {
  vec2 p = (uv + mv * step(mix(0.25, 0.75, sat(depthThen / 100.0)), velocity4K(mv))) * renderSize - 0.5, f = fract(p); ivec2 b = ivec2(floor(p)); float d = 0.0, total = 0.0;
  for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1); float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y); if (w <= EPS * 10.0) continue;
    float before = texelFetch(surfaceWas, clampTo(b + o, renderSize), 0).z, gap = depthThen - before; if (gap <= 0.0) return 0.0;
    // 1.37e-5 is AMD's separation constant; the floor allows for half-float depth and a jittered sample on a slope.
    float needed = (1.37e-5 * length(renderSize * 0.5) + 0.004) * max(depthThen, before); d += sat(needed / gap) * w; total += w;
  }
  return total > 0.0 ? sat(1.0 - d / total) : 0.0;
}
float thinLine(ivec2 at) {
  ivec2 o[9] = ivec2[9](ivec2(0), ivec2(-1, -1), ivec2(0, -1), ivec2(1, -1), ivec2(-1, 0), ivec2(1, 0), ivec2(-1, 1), ivec2(0, 1), ivec2(1, 1)); float s[9], lo = 1e30, hi = 0.0;
  for (int i = 0; i < 9; i++) { s[i] = texelFetch(lumaNow, clampTo(at + o[i], renderSize), 0).r * exposure; lo = min(lo, s[i]); hi = max(hi, s[i]); }
  if (hi - lo < 1e-5) return 0.0; float otherLo = 1e30, otherHi = 0.0; uint same = 1u;
  for (int i = 1; i < 9; i++) { if (abs(s[i] - s[0]) / (hi - lo) < 0.9) same |= 1u << uint(i); else { otherLo = min(otherLo, s[i]); otherHi = max(otherHi, s[i]); } }
  if (!(s[0] > otherHi || s[0] < otherLo)) return 0.0;
  uint corners[4] = uint[4](23u, 45u, 209u, 417u); for (int i = 0; i < 4; i++) if ((same & corners[i]) == corners[i]) return 0.0;
  return 1.0 - lo / hi;
}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 s = texelFetch(surface, at, 0); vec2 mv = s.xy, was = vUv + mv;
  // This surface's distance from last frame's camera.
  vec4 w = invViewProj * vec4(vUv * 2.0 - 1.0, texelFetch(gDepth, at, 0).r * 2.0 - 1.0, 1.0); vec3 P = w.xyz / w.w; float stored = texelFetch(gDepth, at, 0).r;
  // From here to the nearest thing in this 3x3, which is what last frame's depth recorded too: like must be compared with like, or every edge looks newly uncovered.
  float own = dot(prevDepthRow, vec4(P, 1.0)) + s.z - viewDepthOf(stored, nearFar);
  float gone = restart || s.z > 2000.0 ? 0.0 : uncovered(vUv, mv, own);
  // A post thinner than a drawn pixel is hit by one frame's nudge and missed by the next, and depth alone reads that as uncovering.
  gone *= sat(length((mv - texelFetch(surfaceWas, clampTo(ivec2(was * renderSize), renderSize), 0).xy) * renderSize) * 4.0);
  float shade = 0.0; for (int m = 0; m < 3; m++) { vec2 c = textureLod(change, vUv, float(m)).rg; shade = max(shade, abs(c.x * c.y)); } shade = sat(shade);
  // Neighbours that say they were moving differently where this came from.
  vec4 there = texelFetch(surface, clampTo(ivec2(was * renderSize), renderSize), 0); float v = velocity4K(mv);
  float diverge = v > 0.01 ? (1.0 - sat(velocity4K(there.xy) / v)) * minOverMax(there.z, s.z, 0.0) * sat(v / 10.0) : 0.0;
  float kept = !restart && inside(was) ? sat(texture2D(keepWas, was).r) : 0.0; kept = mix(kept, 0.0, shade); kept = mix(kept, min(-1.0 / 3.0, kept), gone); kept *= step(1.5, floor(kept * 100.0 + 0.5));
  oMasks = vec4(diverge, gone, shade, sat(kept)); oKeep = vec4(sat(kept + 1.0 / 3.0), thinLine(at), 0.0, 1.0);
}`;
// 4. Pixels that flicker as the nudge moves across them (a railing, a distant wire): brightness now matches some earlier frame better than the last.
const FLICKER = COMMON + /* glsl */ `
layout(location=0) out vec4 oHistory; layout(location=1) out vec4 oFlicker;
uniform sampler2D surface, masks, lumaNow, flickerWas;
void main() {
  vec2 mv = texelFetch(surface, ivec2(gl_FragCoord.xy), 0).xy, now = vUv + jitter / renderSize, was = vUv + prevJitter / renderSize + mv; oHistory = vec4(0.0); oFlicker = vec4(0.0); if (restart || !inside(was)) return;
  vec4 m = clamp(texture2D(masks, now), 0.0, 1.0); if (m.a <= 0.9) return;
  float c = texture2D(lumaNow, now).r * exposure; vec4 h = texture2D(flickerWas, was) * exposure; float d0 = c - h.x, s0 = minOverMax(c, h.x, 1.0), best = s0, f = 0.0;
  if (s0 < 1.0) { for (int i = 1; i < 4; i++) if (sign(d0) == sign(c - h[i])) best = max(best, minOverMax(c, h[i], 0.0)); f = best > s0 ? 1.0 : 0.0; }
  oHistory = vec4(c, h.xyz) / exposure; if (h.z == 0.0) f = 0.0;
  oFlicker = vec4(f * (1.0 - sat(velocity4K(mv) / 20.0)) * (1.0 - m.g) * (1.0 - m.r) * (1.0 - m.b));
}`;
// 5. Full size: this frame's samples, last frame's picture moved into place and kept within reason, joined.
const ACCUMULATE = COMMON + /* glsl */ `
uniform sampler2D lit, history, surface, masks, keep, flicker; uniform float phases;
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * c.r - 0.5 * c.b, dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
vec3 squash(vec3 c) { return c / (max(max(0.0, c.r), max(c.g, c.b)) + 1.0); }
vec3 unsquash(vec3 c) { return c / max(EPS, 1.0 - max(c.r, max(c.g, c.b))); }
float lanczos(float x2) { x2 = min(x2, 4.0); float a = 0.4 * x2 - 1.0, b = 0.25 * x2 - 1.0; return (1.5625 * a * a - 0.5625) * (b * b); }
vec4 lanczosWeights(float t) { vec4 w = vec4(lanczos((1.0 + t) * (1.0 + t)), lanczos(t * t), lanczos((1.0 - t) * (1.0 - t)), lanczos((2.0 - t) * (2.0 - t))); return w / dot(w, vec4(1.0)); }
vec4 past(vec2 uv) {
  vec2 p = uv * upscaleSize - 0.5, f = fract(p); ivec2 b = ivec2(floor(clamp(p, vec2(0.0), upscaleSize - 1.0))); vec4 wx = lanczosWeights(f.x), wy = lanczosWeights(f.y), sum = vec4(0.0), lo = vec4(1e30), hi = vec4(-1e30);
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec4 s = texelFetch(history, clampTo(b + ivec2(x, y) - 1, upscaleSize), 0); sum += s * wx[x] * wy[y]; if ((x == 1 || x == 2) && (y == 1 || y == 2)) { lo = min(lo, s); hi = max(hi, s); } }
  return clamp(sum, lo, hi);
}
void main() {
  vec2 lr = vUv + jitter / renderSize; ivec2 src = ivec2(floor(vUv * renderSize)); vec4 s = texelFetch(surface, clampTo(src, renderSize), 0); vec2 mv = s.xy, was = vUv + mv; float v = velocity4K(mv);
  bool fresh = restart || !inside(was); vec4 m = clamp(texture2D(masks, lr), 0.0, 1.0); float reactive = m.r, gone = m.g, shade = m.b, kept = m.a * step(1.5, floor(m.a * 100.0 + 0.5));
  float farAway = texture2D(surface, lr).w, unstable = texture2D(flicker, vUv).r;
  vec4 old = vec4(0.0); if (!fresh) old = past(was); vec3 H = toY(old.rgb * exposure); float lock = fresh ? 0.0 : old.a;
  // Locks: a thin line, once seen, is held for a few frames against being smoothed away.
  float fade = max(shade, max(reactive, gone)); lock = max(0.0, lock - fade * 2.0); float held = sat(sat(lock - 1.0));
  ivec2 q = clampTo(ivec2(floor(lr * renderSize)), renderSize); vec2 lands = floor((vec2(q) + 0.5 - jitter) / renderSize * upscaleSize);
  float line = lands == floor(gl_FragCoord.xy) ? texelFetch(keep, q, 0).g : 0.0; if (line <= 0.01) line = 0.0;
  lock = max(0.0, min(lock + line * (1.0 - reactive), 2.0)); lock = max(0.0, lock - (0.1 / phases) * (1.0 - fade)); if (!inside(vUv - mv)) lock = 0.0;
  float weight = min(kept, mix(kept, 0.15, sat(v / 0.5)));
  // This frame: a two-lobe Lanczos slice of the nine drawn pixels nearest, and the range of colours they allow.
  bool first = kept == 0.0; float ratio = renderSize.x / upscaleSize.x, biasMax = min(1.99, 1.0 / ratio), biasMin = max(1.0, (1.0 + biasMax) * 0.3), bias = mix(biasMin, biasMax, min(1.0 - 0.5 * gone, min(1.0 - shade, sat(weight * 5.0))));
  vec2 at = vUv * renderSize, d0 = vec2(src) + 0.5 - jitter - at; vec3 up = vec3(0.0), mean = vec3(0.0), sq = vec3(0.0), lo = vec3(1e30), hi = vec3(-1e30); float uw = 0.0, bw = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 p = src + ivec2(x, y); vec2 d = d0 + vec2(x, y); float on = p == clampTo(p, renderSize) ? 1.0 : 0.0; vec3 c = toY(max(texelFetch(lit, clampTo(p, renderSize), 0).rgb, 0.0) * exposure);
    float w = on * lanczos(dot(d, d) * bias * bias), b = on * exp(-2.3 * dot(d, d)); up += c * w; uw += w; mean += c * b; sq += c * c * b; bw += b; lo = min(lo, c); hi = max(hi, c);
  }
  mean /= max(bw, 1e-30); vec3 dev = sqrt(abs(sq / max(bw, 1e-30) - mean * mean));
  if (uw > EPS) { up = clamp(up / uw, lo, hi); uw *= 0.74 / 16.0; } else uw = 0.0;
  if (first) { up = toY(unsquash(min(squash(max(fromY(mean), 0.0)), 0.999))); uw = 1.0; weight = 0.0; }
  // The past may differ from what is here now by three deviations if all is calm, one if anything is not.
  float tight = max(sat(v / 20.0), max(sat(0.75 - farAway / 20.0), max(1.0 - kept, max(sqrt(reactive), shade)))); vec3 box = max(dev * vec3(1.7, 1.0, 1.0) * mix(3.0, 1.0, tight), 1.193e-7), off = (H - mean) / box;
  if (length(off) > 1.0) H = mix(normalize(off) * box + mean, H, sat(max(unstable, held) * kept * (1.0 - gone)));
  weight = max(EPS, weight * step(EPS, weight) + uw); vec3 c = mix(toY(squash(fromY(H))), toY(squash(fromY(up))), sat(uw / weight));
  gl_FragColor = vec4(max(unsquash(fromY(c)) / exposure, 0.0), lock);
}`;
type U = Record<string, THREE.IUniform>;
const layers = (count: number, more: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget => new THREE.WebGLRenderTarget(1, 1, { count, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...more });
export interface UpscaleInput { lit: THREE.Texture; frame: FrameTarget; jitter: THREE.Vector2; exposure: number; width: number; height: number }

export class Fsr3Upscaler {
  restart = true;
  private readonly prepared = new History(2); private readonly change = layers(1, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private readonly flicker = new History(2); private readonly picture = new History(1);
  private readonly react = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); private readonly reactWas = this.react.clone(); private reacts = [this.react, this.reactWas];
  private readonly quad = new FullscreenQuad(); private readonly size = new THREE.Vector2();
  private readonly common: U = { renderSize: { value: new THREE.Vector2() }, upscaleSize: { value: new THREE.Vector2() }, jitter: { value: new THREE.Vector2() }, prevJitter: { value: new THREE.Vector2() }, exposure: { value: 1 }, restart: { value: true } };
  private readonly m: Record<"prepare" | "change" | "react" | "flicker" | "accumulate", THREE.ShaderMaterial>;
  constructor(camera: { invViewProj: THREE.IUniform; nearFar: THREE.IUniform; prevDepthRow: THREE.IUniform; prevViewProj: THREE.IUniform; eye: THREE.IUniform }) {
    const make = (fragmentShader: string, names: string[], more: U = {}): THREE.ShaderMaterial => new THREE.ShaderMaterial({ ...(fragmentShader.includes("layout(location") && { glslVersion: THREE.GLSL3 }), vertexShader: FULLSCREEN_VERTEX, fragmentShader, depthTest: false, depthWrite: false, uniforms: { ...this.common, ...Object.fromEntries(names.map((n) => [n, { value: null }])), ...more } });
    this.m = { prepare: make(PREPARE, ["lit", "gMotion", "gDepth"], { nearFar: camera.nearFar, invViewProj: camera.invViewProj, prevViewProj: camera.prevViewProj, eye: camera.eye }), change: make(CHANGE, ["surface", "lumaNow", "lumaWas"]), react: make(REACT, ["surface", "surfaceWas", "change", "lumaNow", "keepWas", "gDepth"], { invViewProj: camera.invViewProj, prevDepthRow: camera.prevDepthRow, nearFar: camera.nearFar }), flicker: make(FLICKER, ["surface", "masks", "lumaNow", "flickerWas"]), accumulate: make(ACCUMULATE, ["lit", "history", "surface", "masks", "keep", "flicker"], { phases: { value: 8 } }) };
  }
  get texture(): THREE.Texture { return this.picture.read.texture; }
  render(renderer: THREE.WebGLRenderer, input: UpscaleInput): void {
    const { frame, width, height } = input, { x, y } = frame.resolution, c = this.common, { prepare, change, react, flicker, accumulate } = this.m;
    if (this.size.x !== x || this.size.y !== y) { this.size.set(x, y); this.prepared.setSize(x, y); this.flicker.setSize(x, y); this.change.setSize(Math.ceil(x / 2), Math.ceil(y / 2)); for (const t of this.reacts) t.setSize(x, y); this.restart = true; }
    if (this.picture.setSize(width, height)) this.restart = true;
    (c.renderSize!.value as THREE.Vector2).set(x, y); (c.upscaleSize!.value as THREE.Vector2).set(width, height); (c.prevJitter!.value as THREE.Vector2).copy(c.jitter!.value); (c.jitter!.value as THREE.Vector2).copy(input.jitter); c.exposure!.value = input.exposure; c.restart!.value = this.restart;
    const set = (m: THREE.ShaderMaterial, v: Record<string, unknown>): void => { for (const k in v) m.uniforms[k]!.value = v[k]; };
    set(prepare, { lit: input.lit, gMotion: frame.motion, gDepth: frame.depth }); this.quad.draw(renderer, prepare, this.prepared.write);
    const [surface, lumaNow] = this.prepared.write.textures, [surfaceWas, lumaWas] = this.prepared.read.textures;
    set(change, { surface, lumaNow, lumaWas }); this.quad.draw(renderer, change, this.change);
    set(react, { surface, surfaceWas, change: this.change.texture, lumaNow, keepWas: this.reacts[1]!.textures[1], gDepth: frame.depth }); this.quad.draw(renderer, react, this.reacts[0]!);
    const [masks, keep] = this.reacts[0]!.textures;
    set(flicker, { surface, masks, lumaNow, flickerWas: this.flicker.read.textures[0] }); this.quad.draw(renderer, flicker, this.flicker.write);
    set(accumulate, { lit: input.lit, history: this.picture.read.texture, surface, masks, keep, flicker: this.flicker.write.textures[1], phases: Math.floor(8 * (width / x) ** 2) }); this.quad.draw(renderer, accumulate, this.picture.write);
    this.prepared.swap(); this.flicker.swap(); this.picture.swap(); this.reacts.reverse(); this.restart = false;
  }
}
