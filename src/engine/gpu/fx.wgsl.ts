// What is over in a moment: a shot's light on everything near it, and then, laid over the finished picture at its full size, flame,
// smoke, sparks, dust, tracers and the shake of hot air. None of it goes through the parts of the frame that remember, so a flash is
// there for its own frame and gone in the next.
import { RAYS_WGSL, SKY_WGSL, PROBES_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
import { SHADE_WGSL } from "./sky.wgsl.js";
import { SEEN_WGSL } from "./smoke.wgsl.js";
/** One sprite: four rows. at: xyz, half size. go: half its length and which way, or nought; its turn. ink: colour, how solid. how: kind, age 0 to 1, a number of its own, how much sun reaches it. */
export const SPRITES = 1536;
/** Two lights at most, each one ray a pixel to its middle: no chance in it, so nothing to clear up after. Their light off the walls is guessed at: a share that falls off slower and comes from all round. */
export const FLASH = SURFACE_WGSL + RAYS_WGSL(256) + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(F.size.xy))) { return; } let at = vec2i(id.xy); var c = textureLoad(lit, at, 0).rgb; let depth = textureLoad(gDepth, at, 0); if (depth <= 0.0) { textureStore(oLit, at, vec4f(c, 1.0)); return; }
  let P = worldAt((vec2f(at) + 0.5) / F.size.xy, depth); let g = textureLoad(gColour, at, 0); let m = textureLoad(gMotion, at, 0); let base = g.rgb * g.rgb; let coat = decodeSurface(g.a); let N = octDecode(m.xy); let metal = metalAt(m.xy); let V = normalize(F.eye.xyz - P); let away = distance(P, F.eye.xyz);
  for (var i = 0; i < 2; i++) {
    let p = F.flash[i * 2]; let k = F.flash[i * 2 + 1]; if (k.r <= 0.0) { continue; } let d = p.xyz - P; let r2 = dot(d, d); let r = sqrt(r2); if (r > p.w) { continue; } let l = d / r; let q = r2 / (p.w * p.w); let w = (1.0 - q * q) * (1.0 - q * q);
    c += base * k.rgb * w * 0.05 / (1.0 + r) * (0.6 + 0.4 * dot(N, l)) * select(1.0, 0.3, metal);
    let nl = dot(N, l); if (nl <= 0.0) { continue; } let e = k.rgb * w / (r2 + k.w); if (dot(e, vec3f(0.33)) < 0.0015) { continue; }
    let off = min(0.012, 0.0015 + away * 0.0012); if (r > 0.12) { let s = transmitted(P + N * off, l, r - 0.06); if (dot(s, vec3f(1.0)) <= 0.0) { continue; } }
    let H = normalize(l + V); let nh = saturate(dot(N, H)); let nv = abs(dot(N, V)) + 0.03; let a = max(0.02, coat.rough * coat.rough); let t = nh * nh * (a * a - 1.0) + 1.0; let f0 = select(vec3f(0.04), base, metal); let f = f0 + (1.0 - f0) * pow(1.0 - saturate(dot(V, H)), 5.0);
    c += e * nl * (select(base, vec3f(0.0), metal) + f * min(a * a / (t * t), 40.0) * 0.25 / max(0.12, nl + nv - nl * nv));
  }
  textureStore(oLit, at, vec4f(c, 1.0));
}`;
export const FX = SURFACE_WGSL + SKY_WGSL + SHADE_WGSL + PROBES_WGSL + SEEN_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) i: u32, @location(2) z: f32, @location(3) @interpolate(flat) amb: vec3f, @location(4) @interpolate(flat) sun: vec3f, @location(5) @interpolate(flat) toSun: vec3f, @location(6) @interpolate(flat) near: vec3f, @location(7) @interpolate(flat) toNear: vec3f };
fn h1(n: f32) -> f32 { return fract(sin(n * 127.1) * 43758.5453); }
fn h2(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn s2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2f(1.0, 0.0)), u.x), mix(h2(i + vec2f(0.0, 1.0)), h2(i + 1.0), u.x), u.y); }
fn cloud(p: vec2f) -> f32 { return s2(p) * 0.52 + s2(p * 2.1 + 7.3) * 0.28 + s2(p * 4.3 + 3.1) * 0.20; }
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let at = sprites[i * 4u]; let go = sprites[i * 4u + 1u]; let how = sprites[i * 4u + 3u]; let q = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0; var o: Out; o.uv = q; o.i = i; let kind = i32(how.x);
  let through = F.optic[2].w > 0.5; let scoped = F.optic[0].z > 0.0; /* With a scope everything is drawn twice, outside its lens and inside, and what lies over the whole picture once, last. */
  if (kind == 6 || kind == 9 || kind == 10) { var c = vec4f(q, 0.0, 1.0); if (kind == 9) { c = vec4f((F.optic[0].xy + q * F.optic[0].z * vec2f(F.size.w / F.size.z, 1.0) * 1.02) * 2.0 - 1.0, 0.0, 1.0); } if (kind == 10) { c = vec4f((go.xy + q * go.z * 9.0 * vec2f(F.size.w / F.size.z, 1.0)) * 2.0 - 1.0, 0.0, 1.0); } if (kind != 6) { c.y = -c.y; } if (scoped && !through) { c = vec4f(2.0, 2.0, 0.0, 1.0); } o.clip = c; o.z = 0.0; return o; }
  if (kind == 11) { /* A box of smoke: every way of looking may go through it, a scope's too. */ o.amb = probeLight(at.xyz, vec3f(0.0, 1.0, 0.0), 0.0); o.sun = F.keyColour.rgb * cloudOver(at.xyz); o.clip = vec4f(q, 0.0, 1.0); if (through) { o.clip = vec4f(2.0, 2.0, 0.0, 1.0); } return o; }
  let to = at.xyz - F.eye.xyz; let far = max(length(to), 1e-3); let d = to / far; let long = length(go.xyz); var side = vec3f(0.0); var up = vec3f(0.0); var wide = at.w;
  if (long > 0.0) { let along = go.xyz / long; let x = cross(along, d); let s = length(x); /* No thinner than about a pixel, and fainter for it. */ wide = max(wide, far * 0.0009 / select(1.0, F.optic[2].x, through)); side = x / max(s, 1e-3) * wide; up = go.xyz * 1.0; if (s < 0.25) { up += cross(d, side / max(wide, 1e-5)) * wide * (1.0 - s * 4.0); } }
  else { let r = normalize(cross(d, vec3f(0.0, 1.0, 0.0))); let u = cross(r, d); let c = cos(go.w); let n = sin(go.w); side = (r * c + u * n) * wide; up = (u * c - r * n) * wide; }
  let P = at.xyz + side * q.x + up * q.y; let w = F.stillVP * vec4f(P, 1.0); o.clip = vec4f(w.x, -w.y, w.w * 0.5, w.w); o.z = w.w;
  if (kind == 0 || kind == 4) { o.amb = probeLight(at.xyz, vec3f(0.0, 1.0, 0.0), 0.0); o.sun = F.keyColour.rgb * how.w * cloudOver(at.xyz); let r = normalize(cross(d, vec3f(0.0, 1.0, 0.0))); let u = cross(r, d); let c = cos(go.w); let n = sin(go.w); let X = r * c + u * n; let Y = u * c - r * n; o.toSun = vec3f(dot(F.keyDir.xyz, X), dot(F.keyDir.xyz, Y), -dot(F.keyDir.xyz, d)); o.near = vec3f(0.0);
    for (var k = 0; k < 2; k++) { let p = F.flash[k * 2]; let e = F.flash[k * 2 + 1]; let l = p.xyz - at.xyz; let r2 = dot(l, l); if (e.r > 0.0) { o.near += e.rgb / (r2 + 0.3); let z = normalize(l); o.toNear = vec3f(dot(z, X), dot(z, Y), -dot(z, d)); } }
    for (var k = 0; k < i32(F.more.y); k++) { let p = F.dynPos[k]; let a = F.dynDir[k]; let l = p.xyz - at.xyz; let r2 = dot(l, l); let z = l / sqrt(r2); o.amb += F.dynColour[k].rgb * smoothstep(a.w, a.w + select(0.12, (1.0 - a.w) * 0.6, a.w > 0.98), -dot(z, a.xyz)) * 0.3 / (r2 + 1.0); } }
  return o;
}
/** What is in the scope besides the world: its marks, and the dark where the light it gives does not reach the eye. eye: how far off its line the eye is, and how much too far behind, metres. */
fn scope(here: vec2f, eye: vec4f, ink: vec4f) -> vec4f {
  let r = length((here - F.optic[0].xy) * vec2f(F.size.z / F.size.w, 1.0)) / F.optic[0].z; if (r > 1.0) { discard; } let a = (here - F.optic[1].xy) * 2.0 * vec2f(length(F.ways[0].xyz), length(F.ways[1].xyz));
  // Light leaves the lens as a pencil about seven millimetres wide for each direction, all crossing at one place. Where the eye's own opening misses one, that way is dark.
  let lost = smoothstep(0.0016, 0.0050, length(eye.xy + a * eye.z)); let rim = smoothstep(0.90, 1.0, r); let dark = 1.0 - (1.0 - lost) * (1.0 - rim * rim * 0.92);
  // In milliradians out there. Lines are never thinner than a pixel.
  let p = a * 1000.0 / F.optic[2].x; let px = 2.0 * length(F.ways[1].xyz) * 1000.0 / (F.optic[2].x * F.size.w); let q = abs(p); let ln = vec2f(1.0) - smoothstep(vec2f(0.03), vec2f(0.03 + px * 1.1), q); let ends = smoothstep(vec2f(0.35), vec2f(0.35 + px), q); let fat = vec2f(1.0) - smoothstep(vec2f(0.32), vec2f(0.32 + px), q);
  var m = max(ln.y * ends.x, ln.x * ends.y); m = max(m, max(fat.y * step(10.0, q.x), fat.x * step(select(10.0, 14.0, p.y < 0.0), q.y)));
  let n = round(p); let off = abs(p - n); let major = vec2f(select(0.18, 0.42, abs(n.x) % 5.0 == 0.0), select(0.18, 0.42, abs(n.y) % 5.0 == 0.0)); let tick = vec2f(1.0) - smoothstep(vec2f(0.022), vec2f(0.022 + px), off);
  m = max(m, max(tick.x * step(q.y, major.x) * step(0.5, q.x) * step(q.x, 10.0), tick.y * step(q.x, major.y) * step(0.5, q.y) * step(q.y, 13.0)));
  // Below the middle, dots to hold off by for the wind, further out the further down.
  if (p.y < -1.5 && p.y > -12.5 && i32(abs(n.y)) % 2 == 0 && abs(n.x) <= 1.0 + abs(n.y) * 0.5 && abs(n.x) > 0.5) { m = max(m, 1.0 - smoothstep(0.05, 0.05 + px, length(p - n))); }
  let dot_ = 1.0 - smoothstep(0.07, 0.07 + px * 1.2, length(p)); let cover = 1.0 - (1.0 - dark) * (1.0 - max(m * 0.94, dot_)); return vec4f(ink.rgb * dot_ * (1.0 - dark), max(cover, 0.035));
}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let at = sprites[v.i * 4u]; let go = sprites[v.i * 4u + 1u]; let ink = sprites[v.i * 4u + 2u]; let how = sprites[v.i * 4u + 3u]; let kind = i32(how.x); let age = how.y; let s = how.z; let r = length(v.uv);
  if (kind == 6) { let q = v.uv; return vec4f(ink.rgb * (1.0 - 0.35 * dot(q, q) * how.w), ink.a); }
  let here = v.clip.xy / F.size.zw; if (kind == 9) { return scope(here, go, ink); }
  if (kind == 10) { // A dot thrown to infinity by the glass it is seen in: it stays on what it points at, and is gone where there is no glass in front of it.
    let w = (here - at.xy) * vec2f(F.size.z / F.size.w / at.z, 1.0) / at.w; let d = length((here - go.xy) * vec2f(F.size.z / F.size.w, 1.0)) / go.z; let edge = smoothstep(1.0, 0.94, dot(w * w, w * w)); let core = smoothstep(1.25, 0.75, d); return vec4f(ink.rgb * (core + 0.22 * exp(-d * 0.8)) * edge, core * edge * ink.a); }
  if (kind == 11) { return volume(here, go.xyz, i32(s), how.w, v.amb, v.sun); }
  if (onLens(here) != (F.optic[2].w > 0.5)) { discard; } let stored = textureLoad(gDepth, vec2i(here * F.size.xy), 0); let gap = select(viewDepthOf(stored), 1e5, stored <= 0.0) - v.z; if (gap < 0.0) { discard; }
  switch (kind) {
    case 0: { // Smoke and dust. Its edge is eaten away as it thins; it is lit as if it were round, with its own lumps.
      if (r > 1.0) { discard; } let q = v.uv * 1.15 + vec2f(s * 37.0, s * 91.0); let slow = age * 0.7; let n = cloud(q * 1.6 + slow); let n2 = cloud(q * 1.6 + slow + v.toSun.xy * 0.22); let edge = 1.0 - r * r; let thick = saturate((edge * 1.35 - 0.25 + (n - 0.5) * 1.7 - age * 0.35) * 1.5) * edge;
      let N = normalize(vec3f(v.uv * 0.9, sqrt(max(0.05, 1.0 - r * r)))); let wrap = saturate(dot(N, v.toSun) * 0.5 + 0.5); let self_ = saturate(1.0 - (n2 - n) * 3.2) * 0.6 + 0.4; let through = 0.4 * pow(saturate(-v.toSun.z), 4.0) * (1.0 - thick); let L = v.amb * (0.75 + 0.25 * N.y) + v.sun * (wrap * wrap * self_ + through) * 0.55 + v.near * (0.35 + 0.65 * saturate(dot(N, v.toNear) * 0.5 + 0.5)) * 0.5;
      let a = ink.a * thick * smoothstep(0.0, at.w * 0.5 + 0.02, gap) * smoothstep(0.05, 0.35, v.z); return vec4f(ink.rgb * L * a, a); }
    case 1: { // A tongue of flame: narrow and white where it leaves, wider and ragged further out, never the same.
      let u = v.uv.y * 0.5 + 0.5; let n = cloud(vec2f(v.uv.x * 1.6 + s * 71.0, u * 3.2 - age * 2.5 + s * 13.0)); let wide = (0.16 + 0.9 * smoothstep(0.0, 0.55, u)) * (1.0 - 0.75 * smoothstep(0.45, 1.0, u)); let x = abs(v.uv.x + (n - 0.5) * 0.75 * u) / max(wide, 0.02); let body = saturate(1.0 - x * x) * saturate((1.0 - u) * 2.6 - (1.0 - n) * 1.25 * u) ;
      let hot = body * body * mix(1.6, 0.35, u); let c = mix(vec3f(1.0, 0.27, 0.045), vec3f(1.0, 0.80, 0.48), saturate(hot * 1.3)); return vec4f(ink.rgb * c * (body * 0.5 + hot * 1.6) * smoothstep(0.0, 0.03, gap), body * 0.25 * ink.a); }
    case 2: { // A ball of light with no edge.
      let n = cloud(v.uv * 1.7 + s * 53.0 + age); let g = exp(-r * r * 4.5) * saturate(1.0 - r) * (0.45 + 1.1 * n); return vec4f(ink.rgb * g * smoothstep(0.0, at.w * 0.3 + 0.01, gap), 0.0); }
    case 3: { // A line of light: a tracer, a spark. Hottest at its head.
      let x = exp(-v.uv.x * v.uv.x * 4.0) * (1.0 - abs(v.uv.x)); let u = v.uv.y * 0.5 + 0.5; let far = max(length(at.xyz - F.eye.xyz), 1e-3); let thin = min(1.0, at.w / (far * 0.0009)); return vec4f(ink.rgb * x * u * u * smoothstep(1.0, 0.93, u) * thin, 0.0); }
    case 4: { // A chip of something: a small flat piece with corners, turning over.
      let a = atan2(v.uv.y, v.uv.x); let k = floor(a * 0.9549 + s * 6.0); let f = fract(a * 0.9549 + s * 6.0); let edge = mix(0.45 + 0.5 * h1(k + s * 17.0), 0.45 + 0.5 * h1(k + 1.0 + s * 17.0), f); if (r > edge) { discard; } let L = v.amb + v.sun * (0.25 + 0.5 * h1(floor(s * 40.0 + age * 24.0))) + v.near * 0.4; return vec4f(ink.rgb * L, 1.0) * ink.a; }
    case 5: { // Hot air: what is behind it, shaken.
      if (r > 1.0) { discard; } let q = vec2f(v.uv.x * 3.0 + s * 9.0, v.uv.y * 3.0 - age * 7.0); let push = (vec2f(cloud(q), cloud(q + 19.0)) - 0.5) * ink.a * (1.0 - r * r) * 0.02; return vec4f(textureSampleLevel(picture, linear, here + push, 0.0).rgb, 1.0); }
    case 7: { // The flash as it is seen from behind the muzzle: a few ragged lobes, as many and as long as this shot threw.
      let a = atan2(v.uv.y, v.uv.x); let lobes = 3.0 + floor(s * 3.99); let turn = s * 41.0; let w = pow(abs(cos((a + turn) * lobes * 0.5)), 5.0) * (0.45 + 0.75 * h1(floor((a + turn + 3.14159) * lobes * 0.31831 * 0.5 + 0.5) + s * 19.0)); let n = cloud(v.uv * 3.4 + s * 83.0); let reach = 0.26 + 0.72 * w; let body = saturate(1.0 - r / (reach * (0.7 + 0.6 * n))); let hot = body * body; let c = mix(vec3f(1.0, 0.30, 0.055), vec3f(1.0, 0.84, 0.56), saturate(hot * 1.7));
      return vec4f(ink.rgb * c * (body * 0.4 + hot * 2.2) * smoothstep(0.0, 0.03, gap), body * 0.2 * ink.a); }
    default: { // Water or grit thrown up: a soft streak that still takes the light.
      let x = saturate(1.0 - v.uv.x * v.uv.x) * saturate(1.0 - v.uv.y * v.uv.y); return vec4f(ink.rgb * (F.keyColour.rgb * how.w * 0.4 + skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.6), 1.0) * x * ink.a; }
  }
}`;
