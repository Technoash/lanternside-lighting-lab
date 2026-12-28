// The sky. Sunlight scattered in air (Rayleigh, haze droplets and ozone, one bounce traced and the rest estimated, after
// Hillaire 2020), and clouds with volume, marched through noise. Neither is worked out for the picture's own pixels: both
// are drawn on maps of the whole dome, a strip a frame, and the wind carries each map along until the next is ready.
/** A direction on a dome's map and back: stereographic, so the horizon, where detail matters, gets the most of it. */
export const DOME_WGSL = /* wgsl */ `
fn domeOf(d: vec3f) -> vec2f { let u = normalize(vec3f(d.x, max(d.y, 0.0), d.z) + vec3f(0.0, 1e-5, 0.0)); return u.xz / (1.0 + u.y) * 0.49 + 0.5; }
fn domeAt(uv: vec2f) -> vec3f { var p = (uv - 0.5) / 0.49; let l = length(p); if (l > 1.0) { p /= l; } let r = min(dot(p, p), 1.0); return vec3f(2.0 * p.x, 1.0 - r, 2.0 * p.y) / (1.0 + r); }
`;
/** How wide the pattern of clouds is before it repeats, metres, and where the clouds sit. */
const SPAN = 12288, BASE = 1150, TOP = 2550;
/** What the sun has left after the clouds, for a place on the ground. Needs \`cloudShade\`, \`skySamp\`. */
export const SHADE_WGSL = /* wgsl */ `
fn cloudOver(P: vec3f) -> f32 { let d = F.keyDir.xyz; /* A low sun shines in under broken cloud, but not under one that closes the sky. */ let under = 1.0 - saturate((F.cloudy.w - 1.0) * 3.0); if (F.cloudy.w <= 0.0 || d.y < 0.02) { return under; } let q = P.xz + d.xz / max(d.y, 0.12) * (${BASE}.0 - P.y); return mix(under, textureSampleLevel(cloudShade, skySamp, q / ${SPAN}.0 - F.drift.xy / ${SPAN}.0, 0.0).r, smoothstep(0.02, 0.14, d.y)); }
`;
const SETUP = /* wgsl */ `
struct Now { sun: vec4f, build: vec4f, strip: vec4f }; // the sun's direction and strength; how cloudy, and the wind's shift when this map was begun; first row, size, and frame
const EARTH = 6371000.0;
fn phaseM(c: f32, g: f32) -> f32 { let a = 1.0 + g * g - 2.0 * g * c; return (1.0 - g * g) / (12.566 * a * sqrt(a)); }
`;
/** The clear air, all round. */
export const AIR_MAP = DOME_WGSL + SETUP + /* wgsl */ `
const RAY = vec3f(5.802e-6, 13.558e-6, 33.1e-6); const MIE = 5.2e-6; const OZONE = vec3f(0.65e-6, 1.881e-6, 0.085e-6);
fn densities(h: f32) -> vec3f { return vec3f(exp(-h / 8000.0), exp(-h / 1200.0), max(0.0, 1.0 - abs(h - 25000.0) / 15000.0)); }
fn thickness(a: vec3f) -> vec3f { return RAY * a.x + vec3f(MIE * 1.11) * a.y + OZONE * a.z; }
fn out(P: vec3f, d: vec3f, R: f32) -> f32 { let b = dot(P, d); return -b + sqrt(max(0.0, b * b - dot(P, P) + R * R)); }
/** How much sunlight is left at a height, or none if the earth is in the way. */
fn sunAt(P: vec3f) -> vec3f { let d = NOW.sun.xyz; let b = dot(P, d); let low = sqrt(max(0.0, dot(P, P) - b * b)); var gone = 1.0; if (b < 0.0) { gone = smoothstep(EARTH - 14000.0, EARTH + 9000.0, low); } let far = out(P, d, EARTH + 80000.0); var a = vec3f(0.0); for (var i = 0; i < 10; i++) { let t0 = f32(i) / 10.0; let t1 = f32(i + 1) / 10.0; let t = far * (t0 * t0 + t1 * t1) * 0.5; a += densities(max(0.0, length(P + d * t) - EARTH)) * far * (t1 * t1 - t0 * t0); } return exp(-thickness(a)) * gone; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(oAir); if (any(id.xy >= size)) { return; } var d = domeAt((vec2f(id.xy) + 0.5) / vec2f(size)); d = normalize(vec3f(d.x, max(d.y, 0.004), d.z)); let O = vec3f(0.0, EARTH + 60.0, 0.0); let far = out(O, d, EARTH + 80000.0);
  let c = dot(d, NOW.sun.xyz); let pr = 0.0596831 * (1.0 + c * c); let pm = phaseM(c, 0.78); var a = vec3f(0.0); var L = vec3f(0.0); let high = smoothstep(-0.12, 0.35, NOW.sun.y);
  for (var i = 0; i < 28; i++) {
    let t0 = f32(i) / 28.0; let t1 = f32(i + 1) / 28.0; let t = far * mix(t0 * t0, t1 * t1, 0.5); let dt = far * (t1 * t1 - t0 * t0); let P = O + d * t; let n = densities(max(0.0, length(P) - EARTH)); let step = n * dt; let T = exp(-thickness(a + step * 0.5)); a += step; let S = sunAt(P);
    L += T * (S * (RAY * step.x * pr + vec3f(MIE * step.y * pm)) + (S * 0.6 + 0.4 * high * vec3f(0.9, 0.95, 1.0)) * (RAY * step.x + vec3f(MIE * step.y)) * 0.052 * high);
  }
  textureStore(oAir, id.xy, vec4f(L * NOW.sun.w, 1.0));
}`;
/** Noise in a cube that joins up with itself: billows, two sizes of cells, and slow drifts for where the clouds are. */
export const CLOUD_NOISE = /* wgsl */ `
fn hash(p: vec3i) -> vec3f { var h = vec3u(p + 4096) * vec3u(1597334673u, 3812015801u, 2798796415u); let n = (h.x ^ h.y ^ h.z) * vec3u(1597334673u, 3812015801u, 2798796415u); return vec3f(n) / 4294967295.0; }
fn wrap(p: vec3i, n: i32) -> vec3i { return ((p % n) + n) % n; }
fn cells(p: vec3f, n: i32) -> f32 { let q = p * f32(n); let i = vec3i(floor(q)); let f = fract(q); var best = 1.0; for (var k = 0; k < 27; k++) { let o = vec3i(k % 3, (k / 3) % 3, k / 9) - 1; let r = vec3f(o) + hash(wrap(i + o, n) + n * 57) - f; best = min(best, dot(r, r)); } return 1.0 - sqrt(best); }
fn lean(i: vec3i, f: vec3f, n: i32, s: i32) -> f32 { return dot(hash(wrap(i, n) + s) * 2.0 - 1.0, f); }
fn perlin(p: vec3f, n: i32, s: i32) -> f32 { let q = p * f32(n); let i = vec3i(floor(q)); let f = fract(q); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); var v = array<f32, 8>(); for (var k = 0; k < 8; k++) { let o = vec3i(k & 1, (k >> 1u) & 1, k >> 2u); v[k] = lean(i + o, f - vec3f(o), n, s); } return mix(mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y), mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y), u.z); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / vec3f(textureDimensions(oNoise)); var soft = 0.0; var amp = 0.55; for (var k = 0; k < 4; k++) { soft += perlin(p, 4 << u32(k), 11 * k) * amp; amp *= 0.5; } soft = clamp(soft * 0.9 + 0.5, 0.0, 1.0);
  let w1 = cells(p, 4) * 0.62 + cells(p, 8) * 0.25 + cells(p, 16) * 0.13; let w2 = cells(p, 8) * 0.6 + cells(p, 16) * 0.4; var where_ = 0.0; amp = 0.6; for (var k = 0; k < 3; k++) { where_ += perlin(p, 3 << u32(k), 300 + 17 * k) * amp; amp *= 0.5; }
  textureStore(oNoise, id, vec4f(clamp((soft - (w1 - 1.0) * 0.0 + w1 * 0.9 - 0.45) / 1.0, 0.0, 1.0), w1, w2, clamp(where_ * 1.1 + 0.5, 0.0, 1.0)));
}`;
const DENSITY = /* wgsl */ `
fn squeeze(x: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (clamp(x, min(a, b), max(a, b)) - a) / (b - a) * (d - c); }
/** How thick the cloud is at a place on the pattern (metres, wind already taken off) and a height. */
fn thick(q: vec2f, h: f32, fine: bool) -> f32 {
  let k = (h - ${BASE}.0) / ${TOP - BASE}.0; if (k <= 0.0 || k >= 1.0) { return 0.0; } let cover = NOW.build.x; let p = vec3f(q.x, h, q.y);
  let where_ = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN}.0, 0.13, q.y / ${SPAN}.0), 0.0).a; let shut = saturate(cover * 3.0 - 2.0); /* The big masses are broken up by smaller gaps, which is what makes the sun come and go. */ let gaps = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN / 4}.0, 0.71, q.y / ${SPAN / 4}.0), 0.0).a - 0.5; let lot = saturate(where_ + gaps * 0.80 * (1.0 - shut) + (cover - 0.5) * 1.6); if (lot <= 0.30 && cover <= 1.0) { return 0.0; } let tall = mix(0.35, 1.0, smoothstep(0.45, 0.85, lot));
  let shape = smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(tall * 0.55, tall, k)); if (shape <= 0.0) { return 0.0; }
  let n = textureSampleLevel(noise, skySamp, p / vec3f(3072.0, 2600.0, 3072.0), 0.0); var d = saturate(squeeze(n.r * shape, 1.0 - lot * 0.92, 1.0, 0.0, 1.0)) * smoothstep(0.30, 0.55, lot);
  // Some are a veil the sun shines through, some shut it off.
  if (d > 0.0) { let body = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN / 2}.0, 0.37, q.y / ${SPAN / 2}.0), 0.0).a; d *= exp2(mix(mix(-4.4, 0.8, saturate((body - 0.30 + (cover - 0.5) * 0.25) / 0.34)), 0.3, shut)); }
  if (d <= 0.0 || !fine) { return max(d, max(0.0, cover - 1.0) * shape); }
  let e = textureSampleLevel(noise, skySamp, p / 768.0 + vec3f(0.0, n.b * 0.05, 0.0), 0.0); let nib = mix(1.0 - e.g, e.b, saturate(k * 4.0)); d = saturate(squeeze(d, nib * 0.34, 1.0, 0.0, 1.0)); return max(d, max(0.0, cover - 1.0) * shape) /* past 1 it closes over: a rain cloud has no gaps */;
}`;
/** The clouds, all round, a strip at a time: light toward the eye, and what they let through. */
export const CLOUD_MAP = DOME_WGSL + SETUP + DENSITY + /* wgsl */ `
fn shell(y: f32, h: f32) -> f32 { let b = EARTH * y; return -b + sqrt(b * b + 2.0 * EARTH * h + h * h); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let at = id.xy + vec2u(0u, u32(NOW.strip.x)); let size = textureDimensions(oClouds); if (any(at >= size)) { return; } let uv = (vec2f(at) + 0.5) / vec2f(size); if (length(uv - 0.5) > 0.4915) { textureStore(oClouds, at, vec4f(0.0, 0.0, 0.0, 1.0)); return; }
  var d = domeAt(uv); d = normalize(vec3f(d.x, max(d.y, 0.0015), d.z)); let L = F.keyDir.xyz; let sun = F.keyColour.rgb; let c = dot(d, L); let air = textureSampleLevel(airMap, skySamp, uv, 0.0).rgb + night(d); let above = textureSampleLevel(airMap, skySamp, vec2f(0.5), 0.0).rgb + night(vec3f(0.0, 1.0, 0.0)); let round = textureSampleLevel(airMap, skySamp, domeOf(normalize(vec3f(-L.x, 0.25, -L.z))), 0.0).rgb + night(d);
  let t0 = shell(d.y, ${BASE}.0); let t1 = min(shell(d.y, ${TOP}.0), t0 + 9000.0); var C = vec3f(0.0); var T = 1.0; var far = 0.0; var weight = 0.0;
  if (NOW.build.x > 0.0 && t0 < 60000.0) {
    const STEPS = 56; let dt = (t1 - t0) / f32(STEPS); let off = fract(52.9829189 * fract(dot(vec2f(at), vec2f(0.06711056, 0.00583715))) + NOW.strip.w); let glare = phaseM(c, 0.72) * 0.7 + phaseM(c, -0.22) * 0.3; let up = max(L.y, 0.06); let grey = saturate(NOW.build.x * 1.6 - 0.9);
    for (var i = 0; i < STEPS; i++) {
      let t = t0 + (f32(i) + off) * dt; let h = t * d.y + t * t * (1.0 - d.y * d.y) / (2.0 * EARTH); let q = d.xz * t - NOW.build.yz; let n = thick(q, h, true); if (n <= 0.001) { continue; }
      // Toward the sun: how much cloud is in the way.
      var deep = 0.0; var s = 45.0; for (var j = 0; j < 5; j++) { deep += thick(q + L.xz * s, h + up * s, j < 2) * s * 0.75; s *= 1.9; }
      let k = saturate((h - ${BASE}.0) / ${TOP - BASE}.0); let o = 0.055 * deep; let ext = 0.055 * n;
      // Light bounces about inside: each further bounce dimmer, deeper, and less sure of its direction.
      let into = exp(-o) * glare * 12.566 + exp(-o * 0.28) * 0.50 * mix(1.0, glare * 12.566, 0.35) + exp(-o * 0.07) * 0.24; let edge = 1.0 - 0.55 * exp(-ext * 260.0) * (1.0 - saturate(c));
      let S = sun * into * edge * 0.30 + mix(round * 0.55 + sun * max(L.y, 0.0) * 0.05, above * 1.25, sqrt(k)) * mix(0.72, 0.5, grey) * (0.35 + 0.65 * exp(-n * 2.0)); let gone = exp(-ext * dt); C += T * mix(S, vec3f(dot(S, vec3f(0.25, 0.55, 0.20))) * vec3f(0.96, 0.99, 1.05), saturate(NOW.build.x * 3.0 - 3.0) * 0.8 /* light that has been through a rain cloud has lost its blue */) * (1.0 - gone); far += t * T * (1.0 - gone); weight += T * (1.0 - gone); T *= gone; if (T < 0.012) { T = 0.0; break; }
    }
  }
  // Air in front of them: the far ones fade into the sky they stand in.
  if (weight > 0.0) { let clear = exp(-max(0.0, far / weight - 1500.0) / 19000.0); let shut = saturate(NOW.build.x * 3.0 - 3.0); C = C * clear + mix(air, vec3f(dot(air, vec3f(0.25, 0.55, 0.20))) * vec3f(0.60, 0.62, 0.66), shut * 0.85) * (1.0 - T) * (1.0 - clear); }
  // Ice, high up: thin streaks along the wind.
  if (NOW.build.x > 0.0 && T > 0.0) { let t = shell(d.y, 8200.0); let q = (d.xz * t - NOW.build.yz * 2.2) / 60000.0; let r = vec2f(q.x * 0.83 + q.y * 0.55, -q.x * 0.55 + q.y * 0.83); let a = textureSampleLevel(noise, skySamp, vec3f(r.x * 0.9, 0.61, r.y * 3.4), 0.0).a; let b = textureSampleLevel(noise, skySamp, vec3f(r.x * 5.0 + a * 0.3, 0.37, r.y * 15.0), 0.0).r; let thin = smoothstep(0.44, 0.85, a) * (0.25 + 0.75 * b) * 0.42 * smoothstep(0.03, 0.25, d.y); C += T * thin * (sun * (0.13 + 0.5 * phaseM(c, 0.7)) + above * 0.45); T *= 1.0 - thin; }
  textureStore(oClouds, at, vec4f(min(C, vec3f(40.0)), T));
}`;
export const NIGHT_WGSL = /* wgsl */ `fn night(d: vec3f) -> vec3f { return mix(F.horizon.rgb, F.zenith.rgb, sqrt(max(d.y, 0.0))) * smoothstep(0.0, 0.5, F.zenith.w) * 0.8; }\n`;
/** Their shadow on the ground, over one repeat of the pattern. */
export const CLOUD_SHADE = SETUP + DENSITY + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(oShade)); let q = (vec2f(id.xy) + 0.5) / size * ${SPAN}.0; let L = F.keyDir.xyz; let slope = L.xz / max(L.y, 0.12); var deep = 0.0; let dh = ${TOP - BASE}.0 / 14.0; for (var i = 0; i < 14; i++) { let h = (f32(i) + 0.5) * dh; deep += thick(q + slope * h, ${BASE}.0 + h, true) * dh / max(L.y, 0.2); }
  textureStore(oShade, id.xy, vec4f(mix(0.04 * saturate(1.0 - (NOW.build.x - 1.0) * 2.6), 1.0, exp(-deep * 0.022)), 0.0, 0.0, 1.0));
}`;
/** Air and clouds together, small and soft: what a ray sees when it leaves the town. Alpha: how much sun gets through on the whole. */
export const SKY_MAP = DOME_WGSL + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(oSky)); let uv = (vec2f(id.xy) + 0.5) / size; let air = textureSampleLevel(airMap, skySamp, uv, 0.0).rgb + night(domeAt(uv)); var c = vec4f(0.0); for (var i = 0; i < 16; i++) { c += textureSampleLevel(cloudsB, skySamp, uv + (vec2f(f32(i & 3), f32(i >> 2u)) - 1.5) * 0.25 / size, 0.0); } c /= 16.0; var open = 0.0; for (var i = 0; i < 64; i++) { open += textureSampleLevel(cloudShade, skySamp, (vec2f(f32(i & 7), f32(i >> 3u)) + 0.5) / 8.0, 0.0).r; }
  textureStore(oSky, id.xy, vec4f(min(air * c.a + c.rgb, vec3f(12.0)), select(open / 64.0, 1.0, F.cloudy.w <= 0.0)));
}`;
