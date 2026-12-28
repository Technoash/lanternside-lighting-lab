// A few rays a pixel are grain. First join them to what the same bit of surface got
// in earlier frames (found through the motion buffer, dropped where the surface was
// hidden or the light has plainly changed), then smooth across neighbours that lie
// on the same surface, less and less as a pixel's memory grows.
import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "../render/fullscreen.js";
import { SURFACE_CODE_GLSL } from "../render/surface.js";
import { BOUNCE_RATE_GLSL } from "./trace.js";
import { History, VIEW_DEPTH_GLSL, type FrameTarget } from "../render/target.js";
const OUT = "layout(location=0) out vec4 oDirect; layout(location=1) out vec4 oBounce; layout(location=2) out vec4 oMirror;";
const JOIN = /* glsl */ `
${OUT}
varying vec2 vUv;
uniform sampler2D tDirect, tBounce, tMirror, pDirect, pBounce, pMirror, gMotion, gDepth;
uniform vec2 size, nearFar; uniform bool restart; uniform vec4 prevDepthRow; uniform mat4 invViewProj, prevViewProj; uniform float keep;
${VIEW_DEPTH_GLSL}
${BOUNCE_RATE_GLSL}
${SURFACE_CODE_GLSL}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); float raw = texelFetch(gDepth, at, 0).r; vec4 m = texelFetch(gMotion, at, 0);
  vec3 d = texelFetch(tDirect, at, 0).rgb, r = texelFetch(tMirror, at, 0).rgb;
  // At a lower rate only some pixels had a bounce ray this frame: the rest keep what they remember.
  bool rated = lowStep.z > 1; ivec2 lo = bounceLow(at); bool got = bounceAt(lo) == at; vec4 b = got ? texelFetch(tBounce, lo, 0) : vec4(0.0);
  float z = viewDepthOf(raw, nearFar);
  if (raw >= 1.0) { oDirect = vec4(0.0, 0.0, 0.0, 1.0); oBounce = vec4(0.0, 0.0, 0.0, 1e4); oMirror = vec4(0.0); return; }
  // How far away this point was from last frame's camera: what its memory should say.
  vec4 w = invViewProj * vec4(vUv * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0); float was = dot(prevDepthRow, vec4(w.xyz / w.w, 1.0));
  // Something that moves by itself was not at this point last frame: its screen motion says so, and its depth then can only be guessed at.
  vec4 c4 = prevViewProj * vec4(w.xyz / w.w, 1.0); bool moves = length((vUv - (c4.xy / c4.w * 0.5 + 0.5) - m.zw) * size) > 0.75;
  vec2 uv = vUv - m.zw, p = uv * size - 0.5, f = fract(p); ivec2 q = ivec2(floor(p));
  vec4 hd = vec4(0.0), hb = vec4(0.0), hr = vec4(0.0); float total = 0.0;
  if (!restart && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) for (int i = 0; i < 4; i++) {
    ivec2 o = ivec2(i & 1, i >> 1), c = clamp(q + o, ivec2(0), ivec2(size) - 1); vec4 pb = texelFetch(pBounce, c, 0);
    float wt = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) * step(abs(pb.a - was), (moves ? 1.2 : 0.0) + 0.04 * was + 0.08 + 3.0 * length(m.zw) * 0.1 * was);
    if (wt < 0.001) continue; hd += texelFetch(pDirect, c, 0) * wt; hb += pb * wt; hr += texelFetch(pMirror, c, 0) * wt; total += wt;
  }
  float n = 1.0, nb = got ? 1.0 : 0.0; // frames remembered; bounce rays remembered
  if (total > 0.02) {
    hd /= total; hb /= total; hr /= total; n = min(hd.a + 1.0, 64.0); nb = min(hr.a + nb, 64.0);
    // Direct light may really have changed (a shadow went by): keep memory within what the neighbourhood shows.
    vec3 a = vec3(0.0), a2 = vec3(0.0), k = vec3(0.0), k2 = vec3(0.0); 
    for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { ivec2 c = clamp(at + ivec2(x, y), ivec2(0), ivec2(size) - 1); vec3 s = texelFetch(tDirect, c, 0).rgb; a += s; a2 += s * s; if (abs(x) < 2 && abs(y) < 2) { vec3 t = texelFetch(tMirror, c, 0).rgb; k += t; k2 += t * t; } }
    a /= 25.0; vec3 sd = sqrt(max(a2 / 25.0 - a * a, 0.0)); vec3 kept = clamp(hd.rgb, a - sd * 1.1 - 0.004, a + sd * 1.1 + 0.004);
    k /= 9.0; vec3 kd = sqrt(max(k2 / 9.0 - k * k, 0.0)); hr.rgb = clamp(hr.rgb, k - kd * 1.5 - 0.01, k + kd * 1.5 + 0.01);
    d = mix(kept, d, 1.0 / min(n, 14.0)); b.rgb = !rated ? mix(hb.rgb, b.rgb, 1.0 / min(n, keep)) : got ? mix(hb.rgb, b.rgb, 1.0 / clamp(nb, 1.0, keep / float(lowStep.z))) : hb.rgb; r = mix(hr.rgb, r, 1.0 / min(n, 10.0));
  }
  if (nb < 0.5) {
    // No bounce ray here and none remembered (just uncovered): borrow from the nearest pixels that had one, on a like surface.
    ivec2 top = textureSize(tBounce, 0) - 1; vec3 N = octDecode(m.xy), sum = vec3(0.0); float ws = 0.0;
    for (int i = 0; i < 5; i++) { ivec2 c = clamp(lo + ivec2(i == 1 ? 1 : i == 2 ? -1 : 0, i == 3 ? 1 : i == 4 ? -1 : 0), ivec2(0), top), q2 = min(bounceAt(c), ivec2(size) - 1); float zs = viewDepthOf(texelFetch(gDepth, q2, 0).r, nearFar), wt = exp(-abs(zs - z) / (0.03 * z + 0.02)) * pow(max(0.0, dot(N, octDecode(texelFetch(gMotion, q2, 0).xy))), 8.0) + 1e-4; sum += texelFetch(tBounce, c, 0).rgb * wt; ws += wt; }
    b.rgb = sum / ws;
  }
  oDirect = vec4(d, n); oBounce = vec4(b.rgb, z); oMirror = vec4(r, rated ? nb : 1.0);
}`;
const SMOOTH = /* glsl */ `
${OUT}
varying vec2 vUv;
uniform sampler2D tDirect, tBounce, tMirror, gMotion, gColour; uniform vec2 size; uniform int stride; uniform bool tight, rated;
${SURFACE_CODE_GLSL}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy); vec4 d = texelFetch(tDirect, at, 0), b = texelFetch(tBounce, at, 0), r = texelFetch(tMirror, at, 0);
  oDirect = d; oBounce = b; oMirror = r; if (b.a > 5e3) return;
  vec3 N = octDecode(texelFetch(gMotion, at, 0).xy); float n = d.a, nB = rated ? max(r.a, 1.0) : n, lb = dot(b.rgb, vec3(0.33)), ld = dot(d.rgb, vec3(0.33)), sd = 0.06 + 1.2 / n;
  float rough, glow; decodeSurface(texelFetch(gColour, at, 0).a, rough, glow);
  // Depth changes along the surface too: judge a neighbour against the slope, not against this pixel.
  float zx = texelFetch(tBounce, min(at + ivec2(1, 0), ivec2(size) - 1), 0).a - b.a, zxb = b.a - texelFetch(tBounce, max(at - ivec2(1, 0), ivec2(0)), 0).a, zy = texelFetch(tBounce, min(at + ivec2(0, 1), ivec2(size) - 1), 0).a - b.a, zyb = b.a - texelFetch(tBounce, max(at - ivec2(0, 1), ivec2(0)), 0).a;
  vec2 slope = vec2(abs(zx) < abs(zxb) ? zx : zxb, abs(zy) < abs(zyb) ? zy : zyb);
  vec3 sumD = d.rgb, sumB = b.rgb, sumR = r.rgb; float wd = 1.0, wb = 1.0, wr = 1.0; bool sharp = rough < 0.4;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) continue; ivec2 o = ivec2(x, y) * stride, c = at + o; if (any(lessThan(c, ivec2(0))) || any(greaterThanEqual(c, ivec2(size)))) continue;
    vec4 sb = texelFetch(tBounce, c, 0); vec3 sn = octDecode(texelFetch(gMotion, c, 0).xy);
    float w = (x == 0 || y == 0 ? 0.6 : 0.36) * pow(max(0.0, dot(N, sn)), 24.0) * exp(-abs(sb.a - b.a - dot(slope, vec2(o))) / (0.01 * b.a + 0.02 * float(stride)));
    if (w < 0.003) continue; vec3 s = texelFetch(tDirect, c, 0).rgb;
    float e = w * exp(-abs(dot(s, vec3(0.33)) - ld) / (sd * (max(ld, dot(s, vec3(0.33)) * min(1.0, 4.0 / n)) + 0.02))) * (stride > 2 ? clamp(6.0 / n, 0.15, 1.0) : 1.0);
    sumD += s * e; wd += e; 
    // Judged against the brighter of the two, or one unlucky black pixel would refuse all its neighbours and stay black.
    // Bounce light has edges too (contact shade): once a pixel has a memory, reach less far and not across them.
    float k = tight ? w * (stride > 1 ? clamp(10.0 / nB, 0.06, 1.0) : 1.0) * exp(-abs(dot(sb.rgb, vec3(0.33)) - lb) / ((0.12 + 3.0 / nB) * max(lb, dot(sb.rgb, vec3(0.33))) + 0.004)) : w;
    sumB += sb.rgb * k; wb += k;
    if (sharp && stride < 3) { float g = w * clamp(rough * 6.0 + 1.5 / n, 0.0, 1.0); sumR += texelFetch(tMirror, c, 0).rgb * g; wr += g; }
  }
  oDirect.rgb = sumD / wd; oBounce.rgb = sumB / wb; oMirror.rgb = sumR / wr;
}`;
export class Denoiser {
  steps = 4; restart = true;
  set tight(on: boolean) { this.smooth.uniforms.tight!.value = on; }
  private readonly history = new History(3, THREE.NearestFilter); private readonly work = new History(3, THREE.NearestFilter); private readonly quad = new FullscreenQuad();
  private readonly join: THREE.ShaderMaterial; private readonly smooth: THREE.ShaderMaterial;
  constructor(shared: { invViewProj: THREE.IUniform; nearFar: THREE.IUniform; prevDepthRow: THREE.IUniform; prevViewProj: THREE.IUniform }) {
    const mat = (fragmentShader: string, names: string[], more: Record<string, THREE.IUniform>): THREE.ShaderMaterial => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FULLSCREEN_VERTEX, fragmentShader, depthTest: false, depthWrite: false, uniforms: { ...Object.fromEntries(names.map((n) => [n, { value: null }])), size: { value: new THREE.Vector2() }, ...more } });
    this.join = mat(JOIN, ["tDirect", "tBounce", "tMirror", "pDirect", "pBounce", "pMirror", "gMotion", "gDepth"], { ...shared, lowStep: { value: new THREE.Vector3(0, 0, 1) }, restart: { value: true }, keep: { value: 40 } });
    this.smooth = mat(SMOOTH, ["tDirect", "tBounce", "tMirror", "gMotion", "gColour"], { stride: { value: 1 }, tight: { value: true }, rated: { value: false } });
  }
  /** Direct light and its memory's length; bounce and distance; reflections. */
  get result(): THREE.Texture[] { return this.steps ? this.work.read.textures : this.history.read.textures; }
  /** Frames each pixel has been remembered for, in alpha: 1 means just uncovered. */
  get memory(): THREE.Texture { return this.history.read.textures[0]!; }
  render(renderer: THREE.WebGLRenderer, rays: { textures: THREE.Texture[]; lowStep: THREE.Vector3 }, frame: FrameTarget): void {
    const { x, y } = frame.resolution; if (this.history.setSize(x, y)) this.restart = true; this.work.setSize(x, y);
    const j = this.join.uniforms; j.size!.value.set(x, y); this.smooth.uniforms.size!.value.set(x, y);
    [j.tDirect!.value, j.tBounce!.value, j.tMirror!.value] = rays.textures; [j.pDirect!.value, j.pBounce!.value, j.pMirror!.value] = this.history.read.textures;
    j.gMotion!.value = frame.motion; j.gDepth!.value = frame.depth; (j.lowStep!.value as THREE.Vector3).copy(rays.lowStep); this.smooth.uniforms.rated!.value = rays.lowStep.z > 1; j.restart!.value = this.restart; this.restart = false;
    this.quad.draw(renderer, this.join, this.history.write); this.history.swap();
    const s = this.smooth.uniforms; s.gMotion!.value = frame.motion; s.gColour!.value = frame.colour; let from = this.history.read.textures;
    for (let i = 0; i < this.steps; i++) { [s.tDirect!.value, s.tBounce!.value, s.tMirror!.value] = from; s.stride!.value = 1 << i; this.quad.draw(renderer, this.smooth, this.work.write); this.work.swap(); from = this.work.read.textures; }
  }
}
