import { AIR_LEFT_WGSL } from "./light.wgsl.js";
import { VEIL_WGSL } from "./sky.wgsl.js";
export const FRAME_POINTS = AIR_LEFT_WGSL + VEIL_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) off: vec2f, @location(1) @interpolate(flat) light: vec3f, @location(2) @interpolate(flat) z: f32 };
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let a = points[i * 2u]; let b = points[i * 2u + 1u]; var o: Out; o.clip = vec4f(0.0, 0.0, 2.0, 1.0); let to = a.xyz - F.eye.xyz; let d = length(to); let here = smoothstep(b.w, b.w * 2.5, d); if (here <= 0.0 || dot(b.rgb, b.rgb) <= 0.0) { return o; }
  let c = F.drawVP * vec4f(a.xyz, 1.0); if (c.w < 1.0 || any(abs(c.xy) > vec2f(c.w * 1.02))) { return o; }
  // As wide as a pixel and a bit, or as the glare round the lamp where that is wider; what it gives is spread over that.
  let up = length(vec3f(F.drawVP[0][1], F.drawVP[1][1], F.drawVP[2][1])); let metre = up * F.size.y * 0.5 / d; let r = clamp(0.22 * metre, 1.25, 1.6); let shape = mix(1.0, 0.25 + 0.75 * saturate(to.y / d * -1.0 + 0.35), a.w);
  o.light = b.rgb * shape * here * airLeft(F.eye.y, to.y / d, d) * (metre * metre) / (r * r); o.z = F.lens.x / c.w; let q = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0; o.off = q * 2.4; let p = vec2f(c.x, -c.y) / c.w + q * 2.4 * r * 2.0 / F.size.xy; o.clip = vec4f(p, 0.5, 1.0); let w = veil(vec2f(c.x, -c.y) / c.w * vec2f(0.5) + 0.5, d); o.light *= mix(1.0, w.a, F.aloft[0].w * step(0.001, F.cloudy.w)); return o;
}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  // Its own post or wall may stand a little in front.
  if (textureLoad(gDepth, vec2i(v.clip.xy), 0) > v.z * 1.02) { discard; } return vec4f(min(v.light * exp(-dot(v.off, v.off)), vec3f(12.0)), 0.0);
}`;
