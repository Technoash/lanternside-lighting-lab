// Water in the air: what a bow throws aside, what a jet or a propeller kicks up, and the mist it leaves. Drawn as rain is, over the
// finished picture and at its full size, because it moves otherwise than anything behind it and the upscaler could not follow.
import { PROBES_WGSL, SKY_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
import { FINISH } from "./passes.wgsl.js";
/** Most of it at once. */ export const SPRAYED = 900;
/** Each is [place, how big], [the way it goes and how far while the shutter is open, which one], [how thick, how old 0 to 1, 0 drops, 1 mist or 2 a bubble under water, 0]. */
export const SPRAY_DRAW = SURFACE_WGSL + SKY_WGSL + PROBES_WGSL + FINISH + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec2f, @location(1) @interpolate(flat) light: vec3f, @location(2) @interpolate(flat) what: vec4f, @location(3) deep: f32, @location(4) @interpolate(flat) thin: f32 };
fn hash2(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn smooth2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), u.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + 1.0), u.x), u.y); }
@vertex fn vs(@builtin(instance_index) i: u32, @builtin(vertex_index) k: u32) -> Out {
  let A = spray[i * 3u]; let B = spray[i * 3u + 1u]; let C = spray[i * 3u + 2u]; var v: Out; let to = normalize(F.eye.xyz - A.xyz); let run = B.xyz - to * dot(B.xyz, to); let pace = length(run);
  var up = normalize(cross(to, normalize(cross(vec3f(0.0, 1.0, 0.0), to)))); if (C.z < 0.5 && pace > 0.004) { up = run / pace; } let side = normalize(cross(up, to)); let long = 1.0 + select(0.0, min(pace / A.w * 1.6, 1.8), C.z < 0.5); let at = vec2f(f32(k & 1u), f32(k >> 1u)) * 2.0 - 1.0;
  let c = F.stillVP * vec4f(A.xyz + side * at.x * A.w + up * at.y * A.w * long, 1.0); v.clip = vec4f(c.x, c.y, F.lens.x, c.w); v.deep = c.w; v.at = at; v.thin = long; v.what = vec4f(C.xyz, B.w);
  // White water, lit by all there is round it and by the sun, and brightest looked at against the sun.
  let sun = F.keyColour.rgb * saturate(F.keyDir.y * 6.0); let facing = saturate(dot(-to, F.keyDir.xyz)); v.light = probeLight(A.xyz + vec3f(0.0, 0.4, 0.0), vec3f(0.0, 1.0, 0.0), 0.667) * 0.75 + sun * (0.30 + 0.75 * pow(facing, 6.0)); return v;
}
fn drops(g: vec2f, wide: f32, most: f32, px: f32) -> f32 { let i = floor(g); let h = vec2f(hash2(i), hash2(i + 71.7)); if (hash2(i + 31.3) > most) { return 0.0; } let w = wide * (0.45 + 0.55 * h.x); let W = max(w, px); return smoothstep(W, W * 0.35, length(fract(g) - 0.3 - 0.4 * h)) * min(1.0, w * w / (W * W)); }
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let px = min(length(vec2f(dpdx(v.at.x), dpdy(v.at.x))), 0.5);
  let p = vec2i(i32(v.clip.x / F.size.z * F.size.x), i32((1.0 - v.clip.y / F.size.w) * F.size.y)); let z = textureLoad(gDepth, clamp(p, vec2i(0), vec2i(F.size.xy) - 1), 0); let gap = select(viewDepthOf(z) - v.deep, 9.0, z <= 0.0); if (gap < -0.02) { discard; }
  let r2 = dot(v.at, v.at); if (r2 > 1.0) { discard; } let seed = v.what.w * vec2f(17.3, 9.1); let age = v.what.y; var a = v.what.x * saturate(0.15 + gap / 0.22); let rim = 1.0 - r2;
  if (v.what.z > 1.5) { // Air under water: a bright skin, hardly anything inside, a glint on its upper side; and the water takes it away with distance.
    a = v.what.x * (0.26 + 1.0 * smoothstep(0.45, 0.95, r2) * smoothstep(1.0, 0.95, r2) + 0.9 * smoothstep(0.30, 0.05, distance(v.at, vec2f(-0.25, 0.42)))) * exp(-v.deep * 0.09); }
  else if (v.what.z > 0.5) { a *= rim * rim * (0.35 + 0.9 * smooth2((v.at + seed) * 2.1)); }
  else { // A thin veil drawn out into strings along the way it flies, and the drops it breaks into. A drop smaller than a pixel is spread over one.
    let q = v.at * vec2f(1.0, 0.45) + seed; let n = smooth2(q * vec2f(5.0, 3.0)) * 0.6 + smooth2(q * vec2f(13.0, 6.0) + 5.0) * 0.4; let veil = rim * smoothstep(0.34 + 0.22 * age, 0.86, n + 0.16 * rim) * (0.85 - 0.6 * age);
    a *= saturate(veil + (drops(v.at * vec2f(4.0, 4.0 * v.thin) + seed, 0.16, rim * 0.62, px * 4.0) + drops(v.at * vec2f(9.0, 9.0 * v.thin) + seed * 1.7, 0.17, rim * 0.55, px * 9.0)) * (0.55 + 0.45 * age)); }
  if (a < 0.004) { discard; } let uv = vec2f(v.clip.x, F.size.w - v.clip.y) / F.size.zw; return vec4f(inked(film(finish(v.light * eyeOpen() * (0.75 + 0.4 * a + select(0.0, 0.8, v.what.z > 1.5)), uv) / 0.6)), min(a, 0.9));
}`;
