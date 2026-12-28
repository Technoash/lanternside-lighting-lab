// Rain: drops that fall through the real street, lit by its lamps, and the splashes they make on whatever is under them.
import { RAYS_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
/** A map of what stands highest, so that no rain falls under an awning or a roof: this many squares a side, this many a metre. */
export const COVER = 256, FINE = 4;
export const DROPS = 26000, SPLASHES = 5000;
const AT = /* wgsl */ `fn square(c: vec2i) -> u32 { let m = ((c % ${COVER}) + ${COVER}) % ${COVER}; return u32(m.y * ${COVER} + m.x); }`;
/** A quarter of the map each frame: straight down from well above, to the first thing met. The sea lies at nought. */
export const COVER_MAP = SURFACE_WGSL + RAYS_WGSL(256) + AT + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec2i(floor(F.eye.xz * ${FINE}.0)) - ${COVER / 2} + vec2i(id.xy) * 2 + vec2i(i32(F.eye.w) & 1, (i32(F.eye.w) >> 1u) & 1); let y = F.eye.y + 60.0; let P = vec3f((f32(c.x) + 0.5) / ${FINE}.0, y, (f32(c.y) + 0.5) / ${FINE}.0);
  let h = trace(P, normalize(vec3f(0.0011, -1.0, 0.0007)), 200.0); top[square(c)] = select(-50.0, max(y - h.t, 0.0), h.found);
}`;
export const RAIN_MOVE = SURFACE_WGSL + RAYS_WGSL(256) + AT + /* wgsl */ `
fn some(i: u32, k: u32) -> f32 { var x = (i * 16u + k) * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return f32((x >> 22u) ^ x) / 4294967296.0; }
fn highest(P: vec3f) -> f32 { return top[square(vec2i(floor(P.xz * ${FINE}.0)))]; }
fn lightAt(P: vec3f, u: f32) -> vec3f {
  // A drop is a little lens: it shows the whole sky upside down, and a lamp from any side.
  var L = probeLight(P, vec3f(0.0, 1.0, 0.0), 0.3) * 0.85; let l = pickLamp(P, vec3f(0.0), u); if (l.ok) { let to = l.at - P; let r = length(to); let away = saturate(-dot(to / r, normalize(F.eye.xyz - P))); L += min(l.e, vec3f(20.0)) * (0.22 + 1.1 * pow(away, 6.0)); } return L;
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x; if (i >= ${DROPS + SPLASHES}u) { return; } drops[i * 2u] = vec4f(0.0); drops[i * 2u + 1u] = vec4f(0.0); let t = F.air.w; let hard = F.rain.x;
  if (i < ${DROPS}u) {
    if (some(i, 0u) > hard) { return; } let box = vec3f(26.0, 15.0, 26.0); let fall = vec3f(F.wind.x * 0.55, -(6.6 + 2.6 * some(i, 1u)), F.wind.z * 0.55);
    let p = vec3f(some(i, 2u), some(i, 3u), some(i, 4u)) * box + fract(fall * t / box) * box; let q = F.eye.xyz + (fract((p - F.eye.xyz) / box + 0.5) - 0.5) * box; let d = distance(q, F.eye.xyz); if (d > 13.0 || highest(q) > q.y) { return; }
    drops[i * 2u] = vec4f(q, 1.0); drops[i * 2u + 1u] = vec4f(lightAt(q, some(i, 5u)), smoothstep(0.35, 1.2, d) * (1.0 - smoothstep(9.0, 13.0, d))); return;
  }
  if (some(i, 0u) > hard) { return; } let span = 0.22 + 0.16 * some(i, 1u); let n = t / span + some(i, 2u) * 9.0; let go = i + u32(floor(n)) * 7919u; let age = fract(n); let a = some(go, 6u) * 6.2832; let r = 0.4 + 13.0 * sqrt(some(go, 7u));
  var q = F.eye.xyz + vec3f(cos(a) * r, 0.0, sin(a) * r); q.y = highest(q); if (q.y < F.eye.y - 14.0 || q.y > F.eye.y + 5.0) { return; }
  drops[i * 2u] = vec4f(q, 2.0 + age * 0.999); drops[i * 2u + 1u] = vec4f(lightAt(q + vec3f(0.0, 0.05, 0.0), some(go, 8u)), (1.0 - age) * (1.0 - smoothstep(8.0, 13.0, r)));
}`;
/** Drawn over the finished picture, at its full size: a drop is finer and faster than anything the upscaler could follow. */
export const RAIN_DRAW = SURFACE_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec2f, @location(1) @interpolate(flat) light: vec4f, @location(2) @interpolate(flat) kind: f32, @location(3) far: f32 };
fn onScreen(p: vec3f) -> vec4f { return F.stillVP * vec4f(p, 1.0); }
@vertex fn vs(@builtin(instance_index) i: u32, @builtin(vertex_index) k: u32) -> Out {
  var v: Out; let d = drops[i * 2u]; v.kind = d.w; v.light = drops[i * 2u + 1u]; v.clip = vec4f(0.0, 0.0, -1.0, 1.0); if (d.w < 0.5 || v.light.a <= 0.0) { return v; }
  let at = vec2f(f32(k & 1u), f32(k >> 1u)); let away = distance(d.xyz, F.eye.xyz); let px = 2.0 * away / (abs(F.stillVP[1].y) * F.size.w); v.far = away; v.at = at * 2.0 - 1.0;
  if (d.w < 1.5) { // As long as it falls while the shutter is open.
    let run = vec3f(F.wind.x * 0.55, -7.8, F.wind.z * 0.55) / 45.0; let side = normalize(cross(run, F.eye.xyz - d.xyz)); let wide = max(0.0022, px * 0.75); v.light.a *= saturate(0.0022 / wide) * 0.42 + 0.06; let c = onScreen(d.xyz - run * at.y + side * wide * v.at.x); v.clip = vec4f(c.x, c.y, (c.z + c.w) * 0.5, c.w); return v;
  }
  let age = d.w - 2.0; let to = normalize(F.eye.xyz - d.xyz); let side = normalize(cross(vec3f(0.0, 1.0, 0.0), to)); let size = max(0.045, px * 2.5); let c = onScreen(d.xyz + side * v.at.x * size + vec3f(0.0, at.y * size * 1.2, 0.0)); v.clip = vec4f(c.x, c.y, (c.z + c.w) * 0.5, c.w); v.at.y = at.y; return v;
}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let p = vec2i(i32(v.clip.x / F.size.z * F.size.x), i32((1.0 - v.clip.y / F.size.w) * F.size.y)); let z = textureLoad(gDepth, clamp(p, vec2i(0), vec2i(F.size.xy) - 1), 0); if (z < 1.0 && viewDepthOf(z) < v.far * 0.93 - 0.06) { discard; }
  var a = v.light.a; if (v.kind < 1.5) { a *= (1.0 - v.at.x * v.at.x) * smoothstep(-1.0, -0.2, v.at.y) * smoothstep(1.0, 0.6, v.at.y); }
  else { let age = v.kind - 2.0; var hit = 0.0; for (var i = 0; i < 5; i++) { let w = (f32(i) - 2.0) * 0.42; let q = vec2f(w * age, (0.35 + 0.16 * f32((i * 3) % 5)) * 4.0 * age * (1.0 - age)); let e = v.at - q; hit = max(hit, 1.0 - smoothstep(0.05, 0.13, length(e))); } a *= hit * 0.65; }
  if (a < 0.004) { discard; } let open = clamp(F.ground.w * pow(F.meter.x / max(exp(eye4.x) * F.ground.w, 1e-4), F.meter.y), F.ground.w * F.meter.z, max(F.meter.w, F.ground.w)); let c = vec3f(1.0) - exp(-v.light.rgb * open * 1.5); return vec4f(pow(c, vec3f(0.4545)), a);
}`;
