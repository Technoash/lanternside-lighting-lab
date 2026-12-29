// AMD FidelityFX Super Resolution 3 upscaler as WebGPU compute passes: the same five
// steps as upscale/fsr3.ts, whose copyright and permission notice covers this file too:
//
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
import { SURFACE_WGSL } from "./light.wgsl.js";
const COMMON = /* wgsl */ `
const EPS = 6.1e-5;
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn velocity4K(mv: vec2f) -> f32 { return length(mv * vec2f(3840.0, 2160.0)); }
fn minOverMax(a: f32, b: f32, zero: f32) -> f32 { let m = max(a, b); if (m != 0.0) { return min(a, b) / m; } return zero; }
fn inside(uv: vec2f) -> bool { return all(uv >= vec2f(0.0)) && all(uv <= vec2f(1.0)); }
fn clampTo(p: vec2i, size: vec2f) -> vec2i { return clamp(p, vec2i(0), vec2i(size) - 1); }
fn small(p: vec2i) -> vec2i { return clampTo(p, F.size.xy); }
`;
const head = (size: string): string => `@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {\n  let whole = ${size}; if (any(id.xy >= vec2u(whole))) { return; } let at = vec2i(id.xy); let vUv = (vec2f(id.xy) + 0.5) / whole; let restart = F.flags.y > 0.5;`;
/** Drawn pixels round an 8 by 8 group, read once into memory the group shares. \`first\`: the block's corner, \`w\`: its side. */
const block = (w: number, first: string, name: string, type: string, read: string, size: string): string => /* wgsl */ `
var<workgroup> ${name}: array<${type}, ${w * w}>; var<private> corner: vec2i;
fn cell(p: vec2i) -> u32 { let c = p - corner; return u32(c.y * ${w} + c.x); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  let whole = ${size}; corner = ${first}; for (var i = li; i < ${w * w}u; i += 64u) { let p = small(corner + vec2i(i32(i % ${w}u), i32(i / ${w}u))); ${name}[i] = ${read}; } workgroupBarrier(); work(id);
}
`;
const body = (size: string): string => head(size).replace(/^.*?\{/, "fn work(id: vec3u) {");
export const prepareWgsl = (shared: boolean): string => SURFACE_WGSL + COMMON + /* wgsl */ `
fn skyMotion(p: vec2i) -> vec2f {
  let ndc = (vec2f(p) + 0.5) / F.size.xy * 2.0 - 1.0; let c = F.prevVP * vec4f(rayAt(ndc * 0.5 + 0.5), 0.0);
  if (c.w > 0.0) { let uv = ndc * 0.5 + 0.5; return heldAt(uv, c.xy / c.w * 0.5 + 0.5) - (uv - F.jitter.xy / F.size.xy); } return vec2f(0.0);
}
${shared ? block(10, "vec2i(g.xy) * 8 - 1", "nearZ", "f32", "textureLoad(gDepth, p, 0)", "F.size.xy") + body("F.size.xy") : head("F.size.xy")}
  var near = textureLoad(gDepth, at, 0); var far = near; var spot = at;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let p = at + vec2i(x, y); if (any(p != small(p))) { continue; } let d = ${shared ? "nearZ[cell(p)]" : "textureLoad(gDepth, p, 0)"}; if (d > near) { near = d; spot = p; } far = min(far, d); } }
  var s = vec4f(skyMotion(spot), 65000.0, 65000.0); if (near > 0.0) { s = vec4f(-textureLoad(gMotion, spot, 0).zw, min(viewDepthOf(near), 65000.0), select(min(viewDepthOf(far), 65000.0), 65000.0, far <= 0.0)); }
  // A cloud in front of it all goes by at its own pace.
  if (F.aloft[0].w > 0.0 && F.cloudy.w > 0.0) { let q = (vec2f(at) + 0.5) / F.size.xy; let e = vec2i(clamp(plainAt(q) * vec2f(textureDimensions(cloudNear)), vec2f(0.0), vec2f(textureDimensions(cloudNear)) - 1.0)); let veil = textureLoad(cloudNear, e, 0).a; let z = textureLoad(cloudFar, e, 0).y; if (veil < 0.5 && z < s.z) { let d = normalize(rayAt(q)); let c = F.prevVP * vec4f(F.eye.xyz + d * z - vec3f(F.drift.z, 0.0, F.drift.w) * F.clock.x, 1.0); if (c.w > 0.0) { s = vec4f(heldAt(q, c.xy / c.w * 0.5 + 0.5) - (q - F.jitter.xy / F.size.xy), z, z); } } }
  textureStore(oSurface, at, s); textureStore(oLuma, at, vec4f(luma(max(textureLoad(lit, at, 0).rgb, vec3f(0.0))), 0.0, 0.0, 1.0));
}`;
export const CHANGE = COMMON + /* wgsl */ `
fn order(s: ptr<function, array<f32, 5>>, i: i32, j: i32) { let a = (*s)[i]; let b = (*s)[j]; (*s)[i] = min(a, b); (*s)[j] = max(a, b); }
fn sorted(s: ptr<function, array<f32, 5>>) { order(s, 0, 3); order(s, 1, 4); order(s, 0, 2); order(s, 1, 3); order(s, 0, 1); order(s, 2, 4); order(s, 1, 2); order(s, 3, 4); order(s, 2, 3); }
fn place(b: vec2i, i: i32) -> vec2i { return small(b + array<vec2i, 5>(vec2i(0), vec2i(-1, 0), vec2i(1, 0), vec2i(0, -1), vec2i(0, 1))[i]); }
fn difference(p: vec2i) -> f32 {
  let uv = (vec2f(p) + 0.5) / F.size.xy; let was = uv + F.jitter.zw / F.size.xy + textureLoad(surface, p, 0).xy; if (!inside(was)) { return 0.0; }
  var a: array<f32, 5>; var b: array<f32, 5>; let ba = vec2i(floor((uv + F.jitter.xy / F.size.xy) * F.size.xy)); let bb = vec2i(floor(was * F.size.xy));
  for (var i = 0; i < 5; i++) { a[i] = max(textureLoad(lumaNow, place(ba, i), 0).r * F.lens.z, EPS); b[i] = max(textureLoad(lumaWas, place(bb, i), 0).r * F.lens.z, EPS); }
  sorted(&a); sorted(&b); var least = 65503.0; var i = 0; var j = 0;
  for (var k = 0; k < 5; k++) { var d = a[i] - b[j]; if (abs(d) <= EPS) { return 0.0; } d = sign(d) * (1.0 - minOverMax(a[i], b[j], 0.0)); if (abs(d) < abs(least)) { least = d; } if (a[i] < b[j]) { i++; } else { j++; } }
  return select(0.0, least, least < 65503.0);
}
${head("ceil(F.size.xy * 0.5)")}
  var sum = vec2f(0.0); if (!restart) { for (var i = 0; i < 4; i++) { let d = difference(small(at * 2 + vec2i(i & 1, i >> 1u))); sum += vec2f(d, sign(d)); } } textureStore(oChange, at, vec4f(sum * 0.25, 0.0, 1.0));
}`;
/** One step down a mip chain. */
export const HALVE = /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) { let size = textureDimensions(oHalf); if (any(id.xy >= size)) { return; } textureStore(oHalf, id.xy, textureSampleLevel(above, linear, (vec2f(id.xy) + 0.5) / vec2f(size), 0.0)); }`;
export const reactWgsl = (shared: boolean): string => SURFACE_WGSL + COMMON + /* wgsl */ `
fn uncovered(uv: vec2f, mv: vec2f, depthThen: f32) -> f32 {
  let p = (uv + mv * step(mix(0.25, 0.75, saturate(depthThen / 100.0)), velocity4K(mv))) * F.size.xy - 0.5; let f = fract(p); let b = vec2i(floor(p)); var d = 0.0; var total = 0.0;
  for (var i = 0; i < 4; i++) {
    let o = vec2i(i & 1, i >> 1u); let w = select(1.0 - f.x, f.x, o.x == 1) * select(1.0 - f.y, f.y, o.y == 1); if (w <= EPS * 10.0) { continue; }
    let before = textureLoad(surfaceWas, small(b + o), 0).z; let gap = depthThen - before; if (gap <= 0.0) { return 0.0; }
    d += saturate((1.37e-5 * length(F.size.xy * 0.5) + 0.004) * max(depthThen, before) / gap) * w; total += w;
  }
  if (total > 0.0) { return saturate(1.0 - d / total); } return 0.0;
}
${shared ? block(10, "vec2i(g.xy) * 8 - 1", "nearL", "f32", "textureLoad(lumaNow, p, 0).r * F.lens.z", "F.size.xy") : ""}
fn thinLine(at: vec2i) -> f32 {
  let o = array<vec2i, 9>(vec2i(0), vec2i(-1, -1), vec2i(0, -1), vec2i(1, -1), vec2i(-1, 0), vec2i(1, 0), vec2i(-1, 1), vec2i(0, 1), vec2i(1, 1)); var s: array<f32, 9>; var lo = 1e30; var hi = 0.0;
  for (var i = 0; i < 9; i++) { s[i] = ${shared ? "nearL[cell(at + o[i])]" : "textureLoad(lumaNow, small(at + o[i]), 0).r * F.lens.z"}; lo = min(lo, s[i]); hi = max(hi, s[i]); }
  if (hi - lo < 1e-5) { return 0.0; } var otherLo = 1e30; var otherHi = 0.0; var same = 1u;
  for (var i = 1; i < 9; i++) { if (abs(s[i] - s[0]) / (hi - lo) < 0.9) { same |= 1u << u32(i); } else { otherLo = min(otherLo, s[i]); otherHi = max(otherHi, s[i]); } }
  if (!(s[0] > otherHi || s[0] < otherLo)) { return 0.0; } let corners = array<u32, 4>(23u, 45u, 209u, 417u); for (var i = 0; i < 4; i++) { if ((same & corners[i]) == corners[i]) { return 0.0; } }
  return 1.0 - lo / hi;
}
${shared ? body("F.size.xy") : head("F.size.xy")}
  let s = textureLoad(surface, at, 0); let mv = s.xy; let was = vUv + mv; let stored = textureLoad(gDepth, at, 0); let P = worldAt(vUv, stored);
  // From here to the nearest thing in this 3x3, which is what last frame's depth recorded too: like must be compared with like, or every edge looks newly uncovered.
  // That sum is for what stands still. Whoever runs along with the camera was no further off a frame ago, and by it the whole of them looked newly uncovered, frame after frame:
  // no past, so no fine folds, no weave and a staircase for an outline. What moves by itself was about as far as it is, give or take what a limb does in a frame.
  let Q = F.eye.xyz + (P - F.eye.xyz) * (s.z / viewDepthOf(stored)); let a4 = F.prevVP * vec4f(Q, 1.0); let b4 = F.stillVP * vec4f(Q, 1.0); let alone = saturate(length((mv - (a4.xy / a4.w - b4.xy / b4.w) * 0.5 * zoomAt(vUv)) * F.size.xy) * 4.0 - 0.25);
  let stood = dot(F.prevDepthRow, vec4f(P, 1.0)) + s.z - viewDepthOf(stored); let own = mix(stood, min(stood, s.z) - 0.25, alone); var gone = 0.0; if (!restart && s.z <= 60000.0) { gone = uncovered(vUv, mv, own); }
  let back = small(vec2i(was * F.size.xy)); gone *= saturate(length((mv - textureLoad(surfaceWas, back, 0).xy) * F.size.xy) * 4.0);
  var shade = 0.0; for (var m = 0; m < 3; m++) { let c = textureSampleLevel(change, linear, vUv, f32(m)).rg; shade = max(shade, abs(c.x * c.y)); } shade = saturate(shade);
  let there = textureLoad(surface, back, 0); let v = velocity4K(mv); var diverge = 0.0; if (v > 0.01) { diverge = (1.0 - saturate(velocity4K(there.xy) / v)) * minOverMax(there.z, s.z, 0.0) * saturate(v / 10.0); }
  var kept = 0.0; if (!restart && inside(was)) { kept = saturate(textureSampleLevel(keepWas, linear, was, 0.0).r); } kept = mix(kept, 0.0, shade); kept = mix(kept, min(-1.0 / 3.0, kept), gone); kept *= step(1.5, floor(kept * 100.0 + 0.5));
  // Ripples cross the water without any motion to follow: trust its past less. The sea's own rise and fall is known, and its foam and edges need their past to be smooth.
  if (abs(decodeSurface(textureLoad(gColour, at, 0).a).rough - 0.0572) < 0.003) { if (textureLoad(gColour, at, 0).g > 0.5) { diverge = max(diverge, 0.08); } else { diverge = max(diverge, 0.55); kept = min(kept, 0.0); } }
  textureStore(oMasks, at, vec4f(diverge, gone, shade, saturate(kept))); textureStore(oKeep, at, vec4f(saturate(kept + 1.0 / 3.0), thinLine(at), 0.0, 1.0));
}`;
export const FLICKER = COMMON + /* wgsl */ `
fn flick(at: vec2i, vUv: vec2f, restart: bool) -> array<vec4f, 2> {
  let none = array<vec4f, 2>(vec4f(0.0), vec4f(0.0)); let mv = textureLoad(surface, at, 0).xy; let now = vUv + F.jitter.xy / F.size.xy; let was = vUv + F.jitter.zw / F.size.xy + mv; if (restart || !inside(was)) { return none; }
  let m = clamp(textureSampleLevel(masks, linear, now, 0.0), vec4f(0.0), vec4f(1.0)); if (m.a <= 0.9) { return none; }
  let c = textureSampleLevel(lumaNow, linear, now, 0.0).r * F.lens.z; let h = textureSampleLevel(flickerWas, linear, was, 0.0) * F.lens.z; let d0 = c - h.x; let s0 = minOverMax(c, h.x, 1.0); var best = s0; var f = 0.0;
  if (s0 < 1.0) { for (var i = 1; i < 4; i++) { if (sign(d0) == sign(c - h[i])) { best = max(best, minOverMax(c, h[i], 0.0)); } } f = select(0.0, 1.0, best > s0); } if (h.z == 0.0) { f = 0.0; }
  return array<vec4f, 2>(vec4f(c, h.xyz) / F.lens.z, vec4f(f * (1.0 - saturate(velocity4K(mv) / 20.0)) * (1.0 - m.g) * (1.0 - m.r) * (1.0 - m.b)));
}
${head("F.size.xy")} let r = flick(at, vUv, restart); textureStore(oHistory, at, r[0]); textureStore(oFlicker, at, r[1]); }`;
export const accumulateWgsl = (shared: boolean): string => COMMON + /* wgsl */ `
fn toY(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), 0.5 * c.r - 0.5 * c.b, dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn fromY(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
fn squash(c: vec3f) -> vec3f { return c / (max(max(0.0, c.r), max(c.g, c.b)) + 1.0); }
fn unsquash(c: vec3f) -> vec3f { return c / max(EPS, 1.0 - max(c.r, max(c.g, c.b))); }
fn lanczos(x: f32) -> f32 { let x2 = min(x, 4.0); let a = 0.4 * x2 - 1.0; let b = 0.25 * x2 - 1.0; return (1.5625 * a * a - 0.5625) * (b * b); }
fn lanczosWeights(t: f32) -> vec4f { let w = vec4f(lanczos((1.0 + t) * (1.0 + t)), lanczos(t * t), lanczos((1.0 - t) * (1.0 - t)), lanczos((2.0 - t) * (2.0 - t))); return w / dot(w, vec4f(1.0)); }
fn past(uv: vec2f) -> vec4f {
  let p = uv * F.size.zw - 0.5; let f = fract(p); let b = vec2i(floor(clamp(p, vec2f(0.0), F.size.zw - 1.0))); let wx = lanczosWeights(f.x); let wy = lanczosWeights(f.y); var sum = vec4f(0.0); var lo = vec4f(1e30); var hi = vec4f(-1e30);
  for (var y = 0; y < 4; y++) { for (var x = 0; x < 4; x++) { let s = textureLoad(history, clampTo(b + vec2i(x, y) - 1, F.size.zw), 0); sum += s * wx[x] * wy[y]; if ((x == 1 || x == 2) && (y == 1 || y == 2)) { lo = min(lo, s); hi = max(hi, s); } } }
  return clamp(sum, lo, hi);
}
${shared ? block(12, "vec2i(floor((vec2f(g.xy) * 8.0 + 0.5) / F.size.zw * F.size.xy)) - 1", "nearC", "vec3f", "toY(max(textureLoad(lit, p, 0).rgb, vec3f(0.0)) * F.lens.z)", "F.size.zw") + body("F.size.zw") : head("F.size.zw")}
  let small2 = F.size.xy; let jit = F.jitter.xy; let exposure = F.lens.z; let lr = vUv + jit / small2; let src = vec2i(floor(vUv * small2)); let mv = textureLoad(surface, small(src), 0).xy; let was = vUv + mv; let v = velocity4K(mv);
  let fresh = restart || !inside(was); let m = clamp(textureSampleLevel(masks, linear, lr, 0.0), vec4f(0.0), vec4f(1.0)); let reactive = m.r; let gone = m.g; let shade = m.b; let kept = m.a * step(1.5, floor(m.a * 100.0 + 0.5));
  let farAway = textureSampleLevel(surface, linear, lr, 0.0).w; let unstable = textureSampleLevel(flicker, linear, vUv, 0.0).r;
  var old = vec4f(0.0); if (!fresh) { old = past(was); } var H = toY(old.rgb * exposure); var lock = old.a;
  // Locks: a thin line, once seen, is held for a few frames against being smoothed away.
  let fade = max(shade, max(reactive, gone)); lock = max(0.0, lock - fade * 2.0); let held = saturate(saturate(lock - 1.0));
  let q = small(vec2i(floor(lr * small2))); let lands = floor((vec2f(q) + 0.5 - jit) / small2 * F.size.zw); var line = 0.0; if (all(lands == vec2f(at))) { line = textureLoad(keep, q, 0).g; } if (line <= 0.01) { line = 0.0; }
  lock = max(0.0, min(lock + line * (1.0 - reactive), 2.0)); lock = max(0.0, lock - (0.1 / F.more.x) * (1.0 - fade)); if (!inside(vUv - mv)) { lock = 0.0; }
  var weight = min(kept, mix(kept, 0.15, saturate(v / 0.5)));
  // This frame: a two-lobe Lanczos slice of the nine drawn pixels nearest, and the range of colours they allow.
  let ratio = small2.x / F.size.z; let biasMax = min(1.99, 1.0 / ratio); let biasMin = max(1.0, (1.0 + biasMax) * 0.3); let bias = mix(biasMin, biasMax, min(1.0 - 0.5 * gone, min(1.0 - shade, saturate(weight * 5.0))));
  let d0 = vec2f(src) + 0.5 - jit - vUv * small2; var up = vec3f(0.0); var mean = vec3f(0.0); var sq = vec3f(0.0); var lo = vec3f(1e30); var hi = vec3f(-1e30); var uw = 0.0; var bw = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let p = src + vec2i(x, y); let d = d0 + vec2f(f32(x), f32(y)); let on = select(0.0, 1.0, all(p == small(p))); let c = ${shared ? "nearC[cell(p)]" : "toY(max(textureLoad(lit, small(p), 0).rgb, vec3f(0.0)) * exposure)"};
    let w = on * lanczos(dot(d, d) * bias * bias); let b = on * exp(-2.3 * dot(d, d)); up += c * w; uw += w; mean += c * b; sq += c * c * b; bw += b; lo = min(lo, c); hi = max(hi, c);
  } }
  mean /= max(bw, 1e-30); let dev = sqrt(abs(sq / max(bw, 1e-30) - mean * mean));
  if (uw > EPS) { up = clamp(up / uw, lo, hi); uw *= 0.74 / 16.0; } else { uw = 0.0; }
  if (kept == 0.0) { up = toY(unsquash(min(squash(max(fromY(mean), vec3f(0.0))), vec3f(0.999)))); uw = 1.0; weight = 0.0; }
  // The past may differ from what is here now by three deviations if all is calm, one if anything is not.
  let tight = max(saturate(v / 20.0), max(saturate(0.75 - farAway / 20.0), max(1.0 - kept, max(sqrt(reactive), shade)))); let box = max(dev * vec3f(1.7, 1.0, 1.0) * mix(3.0, 1.0, tight), vec3f(1.193e-7)); let off = (H - mean) / box;
  if (length(off) > 1.0) { H = mix(normalize(off) * box + mean, H, saturate(max(unstable, held) * kept * (1.0 - gone))); }
  weight = max(EPS, weight * step(EPS, weight) + uw); let c = mix(toY(squash(fromY(H))), toY(squash(fromY(up))), saturate(uw / weight)); textureStore(oPicture, at, vec4f(max(unsquash(fromY(c)) / exposure, vec3f(0.0)), lock));
}`;
