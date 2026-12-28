// Temporal upscaling: every frame is drawn small, nudged by a fraction of a pixel,
// and folded into a full-size picture that follows the motion buffer. Over eight or
// so frames each screen pixel has been sampled in several places, which is both the
// missing detail and the edge smoothing (so no multisampling).
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "../render/fullscreen.js";
import { History, type FrameTarget } from "../render/target.js";
const halton = (i: number, b: number): number => { let f = 1, r = 0; for (let n = i; n > 0; n = Math.floor(n / b)) { f /= b; r += f * (n % b); } return r; };
/** This frame's nudge in render pixels, -0.5..0.5. The pattern is longer the smaller the frame. */
export function jitterAt(frame: number, scale: number, out: THREE.Vector2): THREE.Vector2 { const n = Math.max(8, Math.ceil(8 / (scale * scale))), i = (frame % n) + 1; return out.set(halton(i, 2) - 0.5, halton(i, 3) - 0.5); }
const FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D lit, history, gMotion, gDepth, memory; uniform vec2 inSize, outSize, jitter; uniform bool restart, holdStill; uniform vec4 tune;
vec3 squash(vec3 c) { return c / (1.0 + max(c.r, max(c.g, c.b))); }
vec3 unsquash(vec3 c) { return c / max(1e-3, 1.0 - max(c.r, max(c.g, c.b))); }
vec3 toY(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), dot(c, vec3(0.5, 0.0, -0.5)), dot(c, vec3(-0.25, 0.5, -0.25))); }
vec3 fromY(vec3 c) { return vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
// Catmull-Rom in five taps: a bilinear read softens the picture a little every frame.
vec4 sharpHistory(vec2 uv) {
  vec2 p = uv * outSize, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, t = 1.0 / outSize;
  vec2 a = (c - 1.0) * t, b = (c + w2 / w12) * t, d = (c + 2.0) * t;
  vec4 s = texture2D(history, vec2(b.x, a.y)) * (w12.x * w0.y) + texture2D(history, vec2(a.x, b.y)) * (w0.x * w12.y) + texture2D(history, b) * (w12.x * w12.y) + texture2D(history, vec2(d.x, b.y)) * (w3.x * w12.y) + texture2D(history, vec2(b.x, d.y)) * (w12.x * w3.y);
  return s / (w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y);
}
void main() {
  // Where this screen pixel falls among the drawn ones. The nudge moved the picture by +jitter pixels.
  vec2 p = vUv * inSize + jitter, base = floor(p); ivec2 q = ivec2(base), hi = ivec2(inSize) - 1; float ratio = outSize.x / inSize.x;
  vec3 sum = vec3(0.0), mean = vec3(0.0), sq = vec3(0.0), lo = vec3(1e9), top = vec3(-1e9); float total = 0.0, best = 2.0, close = 0.0; ivec2 nearest = clamp(q, ivec2(0), hi);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = clamp(q + ivec2(x, y), ivec2(0), hi); vec3 s = toY(squash(max(texelFetch(lit, c, 0).rgb, 0.0))); vec2 d = (base + vec2(x, y) + 0.5 - p) * ratio;
    float w = exp(-dot(d, d) * tune.x); sum += s * w; total += w; close = max(close, w); mean += s; sq += s * s; lo = min(lo, s); top = max(top, s);
    float z = texelFetch(gDepth, c, 0).r; if (z < best) { best = z; nearest = c; }
  }
  mean /= 9.0; vec3 sd = sqrt(max(sq / 9.0 - mean * mean, 0.0)); vec3 now = total > 1e-4 ? sum / total : mean;
  // Move with whatever is nearest here, so an edge drags its own outline and not the wall behind.
  vec2 was = vUv - texelFetch(gMotion, nearest, 0).zw; bool sky = best >= 1.0;
  float seen = texelFetch(memory, clamp(q, ivec2(0), hi), 0).a;
  bool lost = restart || any(lessThan(was, vec2(0.0))) || any(greaterThan(was, vec2(1.0)));
  if (lost) { gl_FragColor = vec4(unsquash(max(fromY(now), 0.0)), 1.0); return; }
  vec4 h = sharpHistory(was); float n = clamp(h.a, 1.0, 32.0); vec3 old = toY(squash(max(h.rgb, 0.0)));
  float speed = length((vUv - was) * outSize);
  // Keep the memory inside what is on screen now: tighter where things move or were just uncovered.
  float room = mix(1.6, tune.y, clamp(speed * 0.15, 0.0, 1.0)); if (!sky && seen < 2.5) room = 0.5;
  vec3 a = max(lo, mean - sd * room), b = min(top, mean + sd * room);
  // Nothing moving: allow all the neighbours show, or fine detail is worn away as fast as it gathers.
  if (holdStill && speed < 0.3 && seen > 6.0) { vec3 r = (top - lo) * 0.15; a = lo - r; b = top + r; } vec3 mid = 0.5 * (a + b), half_ = 0.5 * (b - a) + 1e-4, off = (old - mid) / half_; float far = max(abs(off.x), max(abs(off.y), abs(off.z)));
  if (far > 1.0) { old = mid + (old - mid) / far; n = mix(n, 4.0, clamp((far - 1.0) * tune.z, 0.0, 1.0)); }
  if (!sky && seen < 2.5) n = min(n, 3.0);
  float gain = max(close * 1.0 / (n * 0.75 + 1.0), 0.02 * close + 0.004);
  vec3 c = mix(old, now, clamp(gain + (seen < 1.5 && !sky ? 0.25 : 0.0), 0.0, 1.0));
  gl_FragColor = vec4(unsquash(clamp(fromY(c), 0.0, 0.999)), min(n + close, 24.0));
}`;
export class TemporalUpscaler {
  restart = true; private readonly history = new History(1); private readonly quad = new FullscreenQuad();
  private readonly material = new THREE.ShaderMaterial({ vertexShader: FULLSCREEN_VERTEX, fragmentShader: FRAGMENT, depthTest: false, depthWrite: false, uniforms: { lit: { value: null }, history: { value: null }, gMotion: { value: null }, gDepth: { value: null }, memory: { value: null }, inSize: { value: new THREE.Vector2() }, outSize: { value: new THREE.Vector2() }, jitter: { value: new THREE.Vector2() }, restart: { value: true }, holdStill: { value: true }, tune: { value: new THREE.Vector4(2.2, 0.9, 0.35, 0) } } });
  get tune(): THREE.Vector4 { return this.material.uniforms.tune!.value as THREE.Vector4; }
  set holdStill(on: boolean) { this.material.uniforms.holdStill!.value = on; }
  get texture(): THREE.Texture { return this.history.read.texture; }
  render(renderer: THREE.WebGLRenderer, lit: THREE.Texture, frame: FrameTarget, memory: THREE.Texture, jitter: THREE.Vector2, w: number, h: number): void {
    if (this.history.setSize(w, h)) this.restart = true; const u = this.material.uniforms;
    u.lit!.value = lit; u.history!.value = this.history.read.texture; u.gMotion!.value = frame.motion; u.gDepth!.value = frame.depth; u.memory!.value = memory; u.inSize!.value.copy(frame.resolution); u.outSize!.value.set(w, h); u.jitter!.value.copy(jitter); u.restart!.value = this.restart; this.restart = false;
    this.quad.draw(renderer, this.material, this.history.write); this.history.swap();
  }
}
