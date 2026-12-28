// Rain: drops that fall through the real street, lit by its lamps, and the splashes they make on whatever is under them.
import { RAYS_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
/** A map of what stands highest, so that no rain falls under an awning or a roof: this many squares a side, this many a metre. */
export const COVER = 256, FINE = 4;
const ROOF = "2.3";
export const DROPS = 26000, SPLASHES = 5000;
const AT = /* wgsl */ `fn square(c: vec2i) -> u32 { let m = ((c % ${COVER}) + ${COVER}) % ${COVER}; return u32(m.y * ${COVER} + m.x); }`;
/**
 * A quarter of the map each frame, or all four at once (id.z): straight down from well above, to the first thing met. The sea lies at nought.
 * After it, a second map of what stays put: somebody walking by is no roof, so a rise of less than ROOF is not believed until its square is a new one (the
 * third part says which place each square stands for). A leaf lets drips through: heights are kept to 1/256 m, and half a step more says leaf.
 */
export const COVER_MAP = SURFACE_WGSL + RAYS_WGSL(256) + AT + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let turn = i32(F.eye.w) + i32(id.z); let c = vec2i(floor(F.eye.xz * ${FINE}.0)) - ${COVER / 2} + vec2i(id.xy) * 2 + vec2i(turn & 1, (turn >> 1u) & 1); let y = F.eye.y + 60.0; let P = vec3f((f32(c.x) + 0.5) / ${FINE}.0, y, (f32(c.y) + 0.5) / ${FINE}.0);
  let h = trace(P, normalize(vec3f(0.0011, -1.0, 0.0007)), 200.0); let k = square(c); let now = select(-50.0, max(y - h.t, 0.0), h.found); top[k] = now;
  let own = f32((c.x & 4095) * 4096 + (c.y & 4095)); let was = top[k + ${COVER * COVER}u]; if (top[k + ${2 * COVER * COVER}u] != own || now < was || now > was + ${ROOF}) { top[k + ${2 * COVER * COVER}u] = own; top[k + ${COVER * COVER}u] = floor(now * 256.0) / 256.0 + select(0.0, 1.0 / 512.0, h.kind == 1u); }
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
/**
 * What rain reaches, and the water it leaves on something smooth: drops that sit, drops that run. Needs `top` and hash2. Drops are placed by where they
 * lie on the thing, and each fades out before it is as small as a pixel, so none twinkle or crawl. All give (which way the water leans, how much of it).
 */
export const WET_WGSL = AT + /* wgsl */ `
fn reached(P: vec3f, clear: f32) -> f32 {
  let q = P.xz * ${FINE}.0 - 0.5; let c = vec2i(floor(q)); let f = fract(q); var s = 0.0;
  for (var i = 0; i < 4; i++) { let o = vec2i(i & 1, i >> 1u); let h = top[square(c + o) + ${COVER * COVER}u]; let w = mix(1.0 - f, f, vec2f(o)); s += w.x * w.y * select(1.0, select(0.0, 0.6, fract(h * 256.0) > 0.25), h > P.y + clear); }
  return mix(s, 1.0, smoothstep(25.0, 30.0, distance(P.xz, F.eye.xz)));
}
/** The same for the ground, where a roof's edge drips and wind carries some of it in. */
fn under(P: vec3f) -> f32 { let o = vec3f(smooth2(P.xz * 1.1), 0.0, smooth2(P.zx * 1.1 + 9.0)) * 0.6 - vec3f(0.3, 0.0, 0.3) + vec3f(smooth2(P.xz * 9.0) - 0.5, 0.0, smooth2(P.zx * 9.0 + 4.0) - 0.5) * 0.07; let a = vec3f(0.18, 0.0, 0.11); return 0.5 * (reached(P + o + a, 2.0) + reached(P + o - a, 2.0)); }
fn sitting(q: vec2f, cell: f32, px: f32, amount: f32) -> vec3f {
  let g = q / cell; let i = floor(g); let h = hash2(i + 7.7); let r = hash2(i); let size = (0.10 + 0.20 * h * h) * smoothstep(r * 0.85, r * 0.85 + 0.15, amount); let seen = 1.0 - smoothstep(0.45, 1.0, px / max(size * cell, 1e-5)); if (seen <= 0.0) { return vec3f(0.0); }
  let d = (fract(g) - 0.32 - 0.36 * vec2f(hash2(i + 19.19), hash2(i + 47.3))) / size; let l = length(d); return vec3f(d, seen * (1.0 - smoothstep(1.0 - min(0.7, px / (size * cell)), 1.0, l)));
}
fn beads(q: vec2f, px: f32, amount: f32) -> vec3f { if (amount <= 0.0 || px > 0.012) { return vec3f(0.0); } let a = sitting(q, 0.042, px, amount * 0.75); let b = sitting(vec2f(q.x * 0.8 - q.y * 0.6, q.x * 0.6 + q.y * 0.8), 0.018, px, amount * 0.85); return select(b, a, a.z >= b.z); }
/** \`gone\`: how far the water has run by now, down q.y, in metres. */
fn runs(q: vec2f, px: f32, amount: f32, gone: f32) -> vec3f {
  let seen = 1.0 - smoothstep(0.0028, 0.0070, px); if (amount <= 0.0 || seen <= 0.0) { return vec3f(0.0); }
  let col = floor(q.x / 0.06); let h = hash2(vec2f(col, 3.7)); let x = q.x - (col + 0.5) * 0.06 - 0.013 * sin(q.y * 11.0 + h * 50.0) - 0.007 * sin(q.y * 31.0 + h * 90.0);
  let went = gone * (0.6 + 0.8 * h); let s = (q.y + went + 0.05 * sin(went * 9.0 + h * 40.0)) / 0.9 + h * 17.0; let up = fract(s) * 0.9 - 0.02; let r = hash2(vec2f(col, floor(s))); let k = seen * smoothstep(r, r + 0.12, amount * 0.6); if (k <= 0.0) { return vec3f(0.0); }
  let a = 0.0036 + 0.0028 * h; let d = vec2f(x, up * 0.7) / a; let l = length(d); if (l < 1.0) { return vec3f(d, k * (1.0 - smoothstep(0.75, 1.0, l))); }
  let t = up / (0.25 + 0.7 * r); let e = x / (a * (0.62 - 0.2 * t) * (0.85 + 0.15 * sin(q.y * 190.0 + h * 9.0))); if (t < 0.0 || t > 1.0 || abs(e) > 1.0) { return vec3f(0.0); } return vec3f(e * 0.8, 0.0, k * (1.0 - t) * (1.0 - e * e * e * e) * 0.8);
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
  let age = d.w - 2.0; let to = normalize(F.eye.xyz - d.xyz); let side = normalize(cross(vec3f(0.0, 1.0, 0.0), to)); let size = max(0.045, px * 2.5); let c = onScreen(d.xyz + side * v.at.x * size + vec3f(0.0, at.y * size * 1.2, 0.0)); v.clip = vec4f(c.x, c.y, (c.z + c.w) * 0.5, c.w); v.at.y = at.y; v.kind += 4.0 * f32(i % 97u); return v;
}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let p = vec2i(i32(v.clip.x / F.size.z * F.size.x), i32((1.0 - v.clip.y / F.size.w) * F.size.y)); let z = textureLoad(gDepth, clamp(p, vec2i(0), vec2i(F.size.xy) - 1), 0); if (z < 1.0 && viewDepthOf(z) < v.far * 0.93 - 0.06) { discard; }
  var a = v.light.a; if (v.kind < 1.5) { a *= (1.0 - v.at.x * v.at.x) * smoothstep(-1.0, -0.2, v.at.y) * smoothstep(1.0, 0.6, v.at.y); }
  else { // No two alike: how many beads are thrown up, how far and how big.
    let who = floor((v.kind - 2.0) / 4.0); let age = v.kind - 2.0 - 4.0 * who; var hit = 0.0; for (var i = 0; i < 5; i++) { let r = fract(vec3f(who, who + 31.0, who + 67.0) * vec3f(0.6180, 0.7549, 0.5698) + f32(i) * vec3f(0.3820, 0.2451, 0.7237)); let q = vec2f((r.x * 2.0 - 1.0) * age, (0.20 + 0.75 * r.y) * 4.0 * age * (1.0 - age)); let big = 0.05 + 0.08 * r.z * r.z; let e = (v.at - q) * vec2f(1.0, 0.7); hit = max(hit, (1.0 - smoothstep(big * 0.4, big, length(e))) * step(0.25, r.z)); } a *= hit * 0.65; }
  if (a < 0.004) { discard; } let open = clamp(F.ground.w * pow(F.meter.x / max(exp(eye4.x) * F.ground.w, 1e-4), F.meter.y), F.ground.w * F.meter.z, max(F.meter.w, F.ground.w)); let c = vec3f(1.0) - exp(-v.light.rgb * open * 1.5); return vec4f(pow(c, vec3f(0.4545)), a);
}`;
