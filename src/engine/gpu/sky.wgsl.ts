// The sky. Sunlight scattered in air (Rayleigh, haze droplets and ozone, one bounce traced and the rest estimated, after
// Hillaire 2020), and clouds with volume, marched through noise. Neither is worked out for the picture's own pixels: both
// are drawn on maps of the whole dome, a strip a frame, and the wind carries each map along until the next is ready.
/** A direction on a dome's map and back: stereographic, so the horizon, where detail matters, gets the most of it. */
export const DOME_WGSL = /* wgsl */ `
fn domeOf(d: vec3f) -> vec2f { let u = normalize(vec3f(d.x, max(d.y, 0.0), d.z) + vec3f(0.0, 1e-5, 0.0)); return u.xz / (1.0 + u.y) * 0.49 + 0.5; }
fn domeAt(uv: vec2f) -> vec3f { var p = (uv - 0.5) / 0.49; let l = length(p); if (l > 1.0) { p /= l; } let r = min(dot(p, p), 1.0); return vec3f(2.0 * p.x, 1.0 - r, 2.0 * p.y) / (1.0 + r); }
`;
/** How wide the pattern of clouds is before it repeats, metres, and where the clouds sit. */
export const SPAN = 12288, BASE = 1150, TOP = 2550;
/** Their shade is kept in two squares about the camera, one fine and one wide, a map of each: how wide the second is. */
export const WIDE = SPAN * 8;
/** What the sun has left after the clouds, for a place on the ground. Needs \`cloudShade\`, \`skySamp\`. */
export const SHADE_WGSL = /* wgsl */ `
fn cloudOver(P: vec3f) -> f32 { let d = F.keyDir.xyz; /* A low sun shines in under broken cloud, but not under one that closes the sky. */ let under = 1.0 - saturate((F.cloudy.w - 1.0) * 3.0); if (F.cloudy.w <= 0.0 || d.y < 0.02 || P.y > ${TOP}.0) { return 1.0; } let q = P.xz + d.xz / max(d.y, 0.12) * (${BASE}.0 - P.y) - F.drift.xy;
  let a = clamp((q - F.aloft[2].xy) / ${SPAN}.0, vec2f(-0.499), vec2f(0.499)); let b = clamp((q - F.aloft[2].zw) / ${WIDE}.0, vec2f(-0.499), vec2f(0.499)); let out = smoothstep(0.40, 0.48, max(abs(a.x), abs(a.y))); var open = 1.0;
  if (out < 1.0) { open = textureSampleLevel(cloudShade, skySamp, (a + 0.5) * vec2f(1.0, 0.5), 0.0).r; } if (out > 0.0) { open = mix(open, textureSampleLevel(cloudShade, skySamp, (b + 0.5) * vec2f(1.0, 0.5) + vec2f(0.0, 0.5), 0.0).r, out); }
  /* Part of the way up through them, only what is still overhead. */ if (P.y > ${BASE}.0) { open = pow(max(open, 1e-3), 1.0 - (P.y - ${BASE}.0) / ${TOP - BASE}.0); } return mix(under, open, smoothstep(0.02, 0.14, d.y)); }
`;
const SETUP = /* wgsl */ `
struct Now { sun: vec4f, build: vec4f, strip: vec4f, eye: vec4f }; // the sun's direction and strength; how cloudy, and the wind's shift when this map was begun; first row, size, and frame; where the eye was, or the corner and width of a square of shade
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
  let size = textureDimensions(oAir); if (any(id.xy >= size)) { return; } var d = domeAt((vec2f(id.xy) + 0.5) / vec2f(size)); d = normalize(vec3f(d.x, max(d.y, 0.004), d.z)); let O = vec3f(0.0, EARTH + max(60.0, NOW.eye.y), 0.0); let far = out(O, d, EARTH + 80000.0);
  let c = dot(d, NOW.sun.xyz); let pr = 0.0596831 * (1.0 + c * c); let pm = phaseM(c, 0.78); var a = vec3f(0.0); var L = vec3f(0.0); let high = smoothstep(-0.12, 0.35, NOW.sun.y);
  for (var i = 0; i < 28; i++) {
    let t0 = f32(i) / 28.0; let t1 = f32(i + 1) / 28.0; let t = far * mix(t0 * t0, t1 * t1, 0.5); let dt = far * (t1 * t1 - t0 * t0); let P = O + d * t; let n = densities(max(0.0, length(P) - EARTH)); let step = n * dt; let T = exp(-thickness(a + step * 0.5)); a += step; let S = sunAt(P);
    L += T * (S * (RAY * step.x * pr + vec3f(MIE * step.y * pm)) + (S * 0.6 + 0.4 * high * vec3f(0.9, 0.95, 1.0)) * (RAY * step.x + vec3f(MIE * step.y)) * 0.052 * high
      /* When the sun is down here it still shines, all its blue in it, on the air 20 km up. That air lights the rest, and so a dusk is violet over its orange. An even glow sends 1/4 pi each way, from half a sky of it, and about a third is scattered so again. */ + sunAt(P * (1.0 + 20000.0 / EARTH)) * 0.015 * (1.0 - high) * (RAY * step.x + vec3f(MIE * step.y)));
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
/** `cover` is what says how cloudy it is: a map keeps to what it was when the map was begun. Clouds.density (clouds.ts) is the same on the processor. */
const density = (cover: string): string => /* wgsl */ `
/** The pattern repeats, which nobody on the ground can tell and anybody in the air could: well away from the middle of it, it is pulled about and parts are given more cloud than others. */
var<private> plenty: f32 = 0.0;
fn bent(q: vec2f) -> vec2f {
  let out = smoothstep(5000.0, 16000.0, length(q)); plenty = 0.0; if (out <= 0.0) { return q; } let p = q / 91000.0; plenty = (textureSampleLevel(noise, skySamp, vec3f(p.x * 1.6, 0.52, p.y * 1.6), 0.0).a - 0.5) * 0.9 * out;
  return q + (vec2f(textureSampleLevel(noise, skySamp, vec3f(p.x, 0.23, p.y), 0.0).a, textureSampleLevel(noise, skySamp, vec3f(p.y, 0.79, p.x), 0.0).a) - 0.5) * 4200.0 * out;
}
fn squeeze(x: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return c + (clamp(x, min(a, b), max(a, b)) - a) / (b - a) * (d - c); }
/** How thick the cloud is at a place on the pattern (metres, wind already taken off) and a height. */
fn thick(q: vec2f, h: f32, fine: bool) -> f32 {
  let k = (h - ${BASE}.0) / ${TOP - BASE}.0; if (k <= 0.0 || k >= 1.0) { return 0.0; } let cover = ${cover}; let p = vec3f(q.x, h, q.y);
  let where_ = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN}.0, 0.13, q.y / ${SPAN}.0), 0.0).a; let shut = saturate(cover * 3.0 - 2.0); /* The big masses are broken up by smaller gaps, which is what makes the sun come and go. */ let gaps = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN / 4}.0, 0.71, q.y / ${SPAN / 4}.0), 0.0).a - 0.5; let lot = saturate(where_ + gaps * 0.80 * (1.0 - shut) + (cover - 0.5) * 1.6 + plenty * (1.0 - shut)); if (lot <= 0.30 && cover <= 1.0) { return 0.0; } let tall = mix(0.35, 1.0, smoothstep(0.45, 0.85, lot));
  let shape = smoothstep(0.0, 0.10, k) * (1.0 - smoothstep(tall * 0.55, tall, k)); if (shape <= 0.0) { return 0.0; }
  let n = textureSampleLevel(noise, skySamp, p / vec3f(3072.0, 2600.0, 3072.0), 0.0); var d = saturate(squeeze(n.r * shape, 1.0 - lot * 0.92, 1.0, 0.0, 1.0)) * smoothstep(0.30, 0.55, lot);
  // Some are a veil the sun shines through, some shut it off.
  if (d > 0.0) { let body = textureSampleLevel(noise, skySamp, vec3f(q.x / ${SPAN / 2}.0, 0.37, q.y / ${SPAN / 2}.0), 0.0).a; d *= exp2(mix(mix(-4.4, 0.8, saturate((body - 0.30 + (cover - 0.5) * 0.25) / 0.34)), 0.3, shut)); }
  if (d <= 0.0 || !fine) { return max(d, max(0.0, cover - 1.0) * shape); }
  let e = textureSampleLevel(noise, skySamp, p / 768.0 + vec3f(0.0, n.b * 0.05, 0.0), 0.0); let nib = mix(1.0 - e.g, e.b, saturate(k * 4.0)); d = saturate(squeeze(d, nib * 0.34, 1.0, 0.0, 1.0)); return max(d, max(0.0, cover - 1.0) * shape) /* past 1 it closes over: a rain cloud has no gaps */;
}`;
/**
 * Light toward the eye from a place in a cloud, `n` thick, at `h`; `c` is how nearly the eye looks at the sun. Needs what `Lit` holds: the sun, the sky overhead, the sky away from the sun.
 */
const LIGHT = (cover: string): string => /* wgsl */ `
struct Lit { sun: vec3f, above: vec3f, round: vec3f, glare: f32, c: f32, grey: f32, town: vec3f, moon: f32 };
/** \`y\`: how steeply it is looked up at. By night a low sky is lit by the town under it, dull and warm, and most toward the horizon, where there is most town. */
fn litBy(c: f32, y: f32, above: vec3f, round: vec3f) -> Lit { let low = 1.0 - saturate(y); return Lit(F.keyColour.rgb, above, round, (phaseM(c, 0.72) * 0.7 + phaseM(c, -0.22) * 0.3) * 12.566, c, saturate(${cover} * 1.6 - 0.9), vec3f(0.017, 0.0112, 0.0074) * (0.30 + 0.70 * low * low * low) * smoothstep(0.0, 0.5, F.zenith.w), 1.0 - smoothstep(0.035, 0.09, max(F.keyColour.r, F.keyColour.b))); }
fn glowAt(q: vec2f, h: f32, n: f32, lit: Lit, looks: i32) -> vec3f {
  // Toward the sun: how much cloud is in the way.
  let L = F.keyDir.xyz; let up = max(L.y, 0.06); var deep = 0.0; var s = select(45.0, 70.0, looks < 5); for (var j = 0; j < looks; j++) { deep += thick(q + L.xz * s, h + up * s, j < looks - 3) * s * select(0.75, 1.0, looks < 5); s *= select(1.9, 2.6, looks < 5); }
  let k = saturate((h - ${BASE}.0) / ${TOP - BASE}.0); let o = 0.055 * deep; let ext = 0.055 * n;
  // Light bounces about inside: each further bounce dimmer, deeper, and less sure of its direction.
  var into = exp(-o) * lit.glare + exp(-o * 0.28) * 0.50 * mix(1.0, lit.glare, 0.35) + exp(-o * 0.07) * 0.24;
  // By day the sky fills in what the sun leaves dark. The moon has no such help, and its light at the thin edges alone would draw a bright line round every cloud: only what has wandered about inside is kept.
  into = mix(into, exp(-o * 0.28) * 0.16 + exp(-o * 0.07) * 0.24, lit.moon * 0.92); let edge = 1.0 - 0.55 * exp(-ext * 260.0) * (1.0 - saturate(lit.c));
  let S = lit.sun * into * edge * mix(0.30, 0.46, smoothstep(500.0, 1700.0, F.eye.y) /* seen from above, their lit tops are the brightest thing there is */) + mix(lit.round * 0.55 + lit.sun * max(L.y, 0.0) * 0.05, lit.above * 1.25, sqrt(k)) * mix(0.72, 0.5, lit.grey) * (0.35 + 0.65 * exp(-n * 2.0));
  return mix(S, vec3f(dot(S, vec3f(0.25, 0.55, 0.20))) * mix(vec3f(0.96, 0.99, 1.05), vec3f(0.875, 1.012, 1.09), F.craft.z) /* under a dry overcast it is a little green */, saturate(${cover} * 3.0 - 3.0) * 0.8 /* light that has been through a rain cloud has lost its blue */) + lit.town * (1.0 - 0.65 * k);
}
/** Ice, high up: thin streaks along the wind. How much of it is at a place on its own sheet. */
fn ice(q0: vec2f) -> f32 { let q = q0 / 60000.0; let r = vec2f(q.x * 0.83 + q.y * 0.55, -q.x * 0.55 + q.y * 0.83); let a = textureSampleLevel(noise, skySamp, vec3f(r.x * 0.9, 0.61, r.y * 3.4), 0.0).a; let b = textureSampleLevel(noise, skySamp, vec3f(r.x * 5.0 + a * 0.3, 0.37, r.y * 15.0), 0.0).r; return smoothstep(0.44, 0.85, a) * (0.25 + 0.75 * b) * 0.42; }
/** How far along a way \`y\` steep the ground's own curve lets it climb \`h\` metres; below nought if it never does. \`bend\` is 0 for a flat earth. */
fn climb(y: f32, h: f32, bend: f32) -> f32 { let k = bend * (1.0 - y * y) / (2.0 * EARTH); let q = y * y + 4.0 * k * h; if (q < 0.0) { return -1.0; } let r = sqrt(q); return 2.0 * h / select(min(y - r, -1e-6), max(y + r, 1e-6), h > 0.0); }
`;
const ICE = 8200;
/** The clouds, all round, a strip at a time, from where the eye was when the map was begun: light toward it, and what they let through. */
export const CLOUD_MAP = DOME_WGSL + SETUP + density("NOW.build.x") + LIGHT("NOW.build.x") + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let at = id.xy + vec2u(0u, u32(NOW.strip.x)); let size = textureDimensions(oClouds); if (any(at >= size)) { return; } let uv = (vec2f(at) + 0.5) / vec2f(size); if (length(uv - 0.5) > 0.4915) { textureStore(oClouds, at, vec4f(0.0, 0.0, 0.0, 1.0)); return; }
  var d = domeAt(uv); d = normalize(vec3f(d.x, max(d.y, 0.0015), d.z)); let c = dot(d, F.keyDir.xyz); let air = textureSampleLevel(airMap, skySamp, uv, 0.0).rgb + night(d); let above = textureSampleLevel(airMap, skySamp, vec2f(0.5), 0.0).rgb + night(vec3f(0.0, 1.0, 0.0)); let L = F.keyDir.xyz; let round = textureSampleLevel(airMap, skySamp, domeOf(normalize(vec3f(-L.x, 0.25, -L.z))), 0.0).rgb + night(d); let lit = litBy(c, d.y, above, round); let E = NOW.eye.xyz;
  var t0 = 0.0; if (E.y < ${BASE}.0) { t0 = climb(d.y, ${BASE}.0 - E.y, 1.0); } let t1 = min(climb(d.y, ${TOP}.0 - E.y, 1.0), t0 + 9000.0); var C = vec3f(0.0); var T = 1.0; var far = 0.0; var weight = 0.0;
  if (NOW.build.x > 0.0 && t0 < 60000.0 && E.y < ${TOP}.0) {
    // Long steps through clear air, asking only whether there is cloud; at the first sign of it back to where the last step left off, and on in short ones, shorter the thicker it is. A cloud hides itself within
    // twenty metres, so an edge found to the nearest long step comes out as a comb.
    const STEPS = 56; let long = (t1 - t0) / f32(STEPS); let off = fract(52.9829189 * fract(dot(vec2f(at), vec2f(0.06711056, 0.00583715))) + NOW.strip.w); var t = t0 + off * long; var was = t0; var near = 0.0; let short = clamp(long / 3.0, 16.0, 54.0); var S = vec3f(0.0); var lookedAt = 0u;
    for (var i = 0; i < 200 && t < t1; i++) {
      let h = E.y + t * d.y + t * t * (1.0 - d.y * d.y) / (2.0 * EARTH); let q = bent(E.xz + d.xz * t - NOW.build.yz);
      if (near <= 0.0) { if (thick(q, h, false) <= 0.0) { was = t; t += long; continue; } near = t; t = was + short * off; continue; }
      let n = thick(q, h, true); let dt = clamp(18.0 / max(n, 0.02), 10.0, short); if (n <= 0.001) { was = t; t += dt; if (t > near && thick(q, h, false) <= 0.0) { near = 0.0; t = was + long; } continue; }
      if ((lookedAt & 1u) == 0u) { S = glowAt(q, h, n, lit, 5); /* dear, and much the same a few metres on */ } lookedAt += 1u; let gone = exp(-0.055 * n * dt); C += T * S * (1.0 - gone); far += t * T * (1.0 - gone); weight += T * (1.0 - gone); T *= gone; t += dt; if (T < 0.02) { T = 0.0; break; }
    }
  }
  // Air in front of them: the far ones fade into the sky they stand in.
  if (weight > 0.0) { let clear = exp(-max(0.0, far / weight - 1500.0) / 19000.0); let shut = saturate(NOW.build.x * 3.0 - 3.0); C = C * clear + mix(air, vec3f(dot(air, vec3f(0.25, 0.55, 0.20))) * vec3f(0.60, 0.62, 0.66), shut * 0.85) * (1.0 - T) * (1.0 - clear); }
  if (NOW.build.x > 0.0 && T > 0.0 && E.y < ${ICE}.0) { let thin = ice(E.xz + d.xz * climb(d.y, ${ICE}.0 - E.y, 1.0) - NOW.build.yz * 2.2) * smoothstep(0.03, 0.25, d.y); C += T * thin * (lit.sun * (0.13 + 0.5 * phaseM(c, 0.7)) + above * 0.45); T *= 1.0 - thin; }
  textureStore(oClouds, at, vec4f(min(C, vec3f(40.0)), T));
}`;
/**
 * The same clouds from up among them, for the picture's own pixels at half its size, one in four of those a frame. They need nothing of the scene: what stands in them is veiled afterwards
 * by how far into them it is (veil, below). oNew: light and what is let through; oFar: how far off they begin and how far off most of them is. Needs the sky's light and the air's (light.wgsl.ts).
 */
export const CLOUD_RAYS = SETUP + density("F.cloudy.w") + LIGHT("F.cloudy.w") + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(oNew))) { return; } let f = u32(F.eye.w); let odd = array<vec2u, 4>(vec2u(0u, 0u), vec2u(1u, 1u), vec2u(1u, 0u), vec2u(0u, 1u))[f & 3u]; let uv = (vec2f(id.xy * 2u + odd) + 0.5) / vec2f(textureDimensions(cloudWas)); let d = normalize(rayAt(uv + F.jitter.xy / F.size.xy)); let E = F.eye.xyz; let L = F.keyDir.xyz; let c = dot(d, L);
  let above = textureSampleLevel(airMap, skySamp, vec2f(0.5), 0.0).rgb + night(vec3f(0.0, 1.0, 0.0)); let round = textureSampleLevel(airMap, skySamp, domeOf(normalize(vec3f(-L.x, 0.25, -L.z))), 0.0).rgb + night(vec3f(d.x, max(d.y, 0.0), d.z)); let lit = litBy(c, d.y, above, round);
  let bend = 1.0 - smoothstep(500.0, 2500.0, E.y); var t0 = 0.0; var t1 = -1.0;
  if (E.y < ${BASE}.0) { if (d.y > 0.0) { t0 = climb(d.y, ${BASE}.0 - E.y, bend); t1 = climb(d.y, ${TOP}.0 - E.y, bend); } } else if (E.y < ${TOP}.0) { if (d.y > 0.0) { t1 = climb(d.y, ${TOP}.0 - E.y, bend); } else { t1 = climb(d.y, ${BASE}.0 - E.y - 0.01, bend); if (t1 < 0.0) { t1 = 60000.0; } } } else if (d.y < 0.0) { t0 = climb(d.y, ${TOP}.0 - E.y, bend); t1 = climb(d.y, ${BASE}.0 - E.y, bend); }
  t1 = min(t1, 70000.0); var C = vec3f(0.0); var T = 1.0; var far = 0.0; var weight = 0.0; var first = 0.0;
  // Ice between here and the rest, seen from over it.
  let hi = E.y - ${ICE}.0; let sheet = smoothstep(0.02, 0.16, abs(d.y)) * smoothstep(0.0, 250.0, abs(hi)); var thin = 0.0; var ti = 0.0; if (hi * d.y < 0.0 && sheet > 0.0) { ti = climb(d.y, -hi, bend); if (ti > 0.0) { thin = ice(E.xz + d.xz * ti - F.drift.xy * 2.2) * sheet; } } let frost = lit.sun * (0.13 + 0.5 * phaseM(c, 0.7)) + above * 0.45;
  if (hi > 0.0 && thin > 0.0) { C = frost * thin; T = 1.0 - thin; first = ti; far = ti * thin; weight = thin; }
  var within = false;
  if (t1 > t0 && t0 >= 0.0) {
    let inside = E.y > ${BASE}.0 && E.y < ${TOP}.0 && thick(bent(E.xz - F.drift.xy), E.y, false) > 0.0; within = inside; let least = select(26.0, 8.0, inside); let u = fract(52.9829189 * fract(dot(vec2f(id.xy), vec2f(0.06711056, 0.00583715))) + f32(f % 1024u) * 0.618034); var t = t0; var wide = 1.0;
    for (var i = 0; i < 110 && t < t1; i++) {
      let dt = min(clamp(max(t * 0.026, 0.0), least, max(least, (t1 - t0) / 44.0)) * wide, t1 - t + 1.0); let a = t + dt * u; t += dt; let h = E.y + a * d.y + bend * a * a * (1.0 - d.y * d.y) / (2.0 * EARTH); let q = bent(E.xz + d.xz * a - F.drift.xy); let n = thick(q, h, a < 14000.0); /* Through open sky by strides. */ wide = select(1.0, 1.7, n <= 0.0); if (n <= 0.001) { continue; }
      let S = glowAt(q, h, n, lit, select(3, 5, a < 6000.0)); let gone = exp(-0.055 * n * dt); let w = T * (1.0 - gone); if (weight == 0.0) { first = a - dt * u; } C += w * S; far += a * w; weight += w; T *= gone; if (T < 0.012) { T = 0.0; break; }
    }
  }
  var mid = 0.0; if (weight > 0.0) { mid = far / weight; let left = mix(airLeft(E.y, d.y, mid), vec3f(exp(-max(0.0, mid - 1500.0) / 19000.0)), bend); let shut = saturate(F.cloudy.w * 3.0 - 3.0); var air = airGlow(d); if (d.y > 0.0) { air = mix(air, textureSampleLevel(airMap, skySamp, domeOf(d), 0.0).rgb + night(d), max(bend, smoothstep(0.0, 0.1, d.y))); } C = C * left + mix(air, vec3f(dot(air, vec3f(0.25, 0.55, 0.20))) * vec3f(0.60, 0.62, 0.66), shut * 0.85 * bend) * (1.0 - T) * (1.0 - left); }
  // In the middle of one the light has been thrown about so often that it comes from everywhere and has lost its colour. Little by little on the way in, as the cloud round the eye thickens.
  if (within) { let m = exp(-mid / 150.0) * (1.0 - T) * 0.85; C = mix(C, vec3f(dot(C, vec3f(0.25, 0.55, 0.20))) * vec3f(1.62, 1.65, 1.70), m); }
  if (hi <= 0.0 && thin > 0.0) { C += T * frost * thin; T *= 1.0 - thin; if (weight == 0.0) { first = ti; mid = ti; } }
  textureStore(oNew, id.xy, vec4f(min(C, vec3f(40.0)), T)); textureStore(oFar, id.xy, vec4f(first, mid, 0.0, 0.0));
}`;
/** The rays of this frame among those of the last ones, each carried to where the camera and the wind have since put it, and held to what its neighbours say now: nothing trails behind an aircraft. */
export const CLOUD_JOIN = /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(oCloud); if (any(id.xy >= size)) { return; } let f = u32(F.eye.w); let odd = array<vec2i, 4>(vec2i(0, 0), vec2i(1, 1), vec2i(1, 0), vec2i(0, 1))[f & 3u]; let at = vec2i(id.xy); let top = vec2i(textureDimensions(cloudNew)) - 1; let b = at / 2;
  var sum = vec4f(0.0); var far = vec2f(0.0); var ws = 0.0; var wf = 0.0; var m1 = vec4f(0.0); var m2 = vec4f(0.0); var lo = vec4f(1e9); var hi = vec4f(-1e9); var sure = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = clamp(b + vec2i(x, y), vec2i(0), top); let s = textureLoad(cloudNew, c, 0); let g = textureLoad(cloudFarNew, c, 0).xy; let e = vec2f(c * 2 + odd - at); let w = exp(-dot(e, e) * 0.55); sum += s * w; ws += w; sure = max(sure, w); let k = w * (1.001 - s.a); far += g * k; wf += k * step(1.0, g.y); m1 += s; m2 += s * s; lo = min(lo, s); hi = max(hi, s); } }
  let now = sum / ws; m1 /= 9.0; let sd = sqrt(max(m2 / 9.0 - m1 * m1, vec4f(0.0))); if (wf > 1e-5) { far /= wf; } else { far = vec2f(6e4); } let uv = (vec2f(at) + 0.5) / vec2f(size); let d = normalize(rayAt(uv + F.jitter.xy / F.size.xy)); let P = F.eye.xyz + d * far.y - vec3f(F.drift.z, 0.0, F.drift.w) * F.clock.x; let p = F.prevVP * vec4f(P, 1.0); let was = p.xy / p.w * 0.5 + 0.5; var o = now; var g = far;
  if (F.flags.x < 0.5 && p.w > 0.0 && all(was > vec2f(0.0)) && all(was < vec2f(1.0))) {
    let e = 0.5 / vec2f(size); let old = textureSampleLevel(cloudWas, linear, clamp(was, e, 1.0 - e), 0.0); let held = clamp(old, max(lo, m1 - sd * 1.6) - 0.004, min(hi, m1 + sd * 1.6) + 0.004); o = mix(held, now, mix(0.05, 0.16, sure)); let gone = textureSampleLevel(cloudFarWas, linear, clamp(was, e, 1.0 - e), 0.0).xy; g = mix(clamp(gone, far * 0.7, far * 1.4), far, 0.2);
  }
  textureStore(oCloud, id.xy, o); textureStore(oCloudFar, id.xy, vec4f(g, 0.0, 0.0));
}`;
/** The clouds over a place in the picture `z` metres off: what is some way into one is behind that much of it. Needs `cloudNear` and `cloudFar`. */
export const VEIL_WGSL = /* wgsl */ `
fn veil(uv: vec2f, z: f32) -> vec4f {
  let e = 0.5 / vec2f(textureDimensions(cloudNear)); let q = clamp(uv - F.jitter.xy / F.size.xy, e, 1.0 - e); var c = textureSampleLevel(cloudNear, skySamp, q, 0.0); if (c.a > 0.9995) { return c; } let f = textureSampleLevel(cloudFar, skySamp, q, 0.0).xy;
  let T = max(c.a, exp(-max(0.0, z - f.x) / max(f.y - f.x, 6.0))); return vec4f(c.rgb * (1.0 - T) / max(1.0 - c.a, 1e-3), T);
}`;
/** From the street, where the clouds are a map of the sky: how much of one is in front of something that has flown up into it. */
export const HIDDEN_WGSL = density("F.cloudy.w") + /* wgsl */ `
fn hidden(P: vec3f, v: vec3f, dist: f32) -> f32 { if (P.y < ${BASE}.0 || F.eye.y > ${BASE}.0 || F.cloudy.w <= 0.0) { return 1.0; } let t0 = (${BASE}.0 - F.eye.y) / max(v.y, 1e-3); let dt = min(dist - t0, 3000.0) / 12.0; var deep = 0.0; for (var i = 0; i < 12; i++) { let Q = P - v * (f32(i) + 0.5) * dt; deep += thick(bent(Q.xz - F.drift.xy), Q.y, true); } return exp(-0.055 * deep * dt); }`;
export const NIGHT_WGSL = /* wgsl */ `fn night(d: vec3f) -> vec3f { return mix(F.horizon.rgb, F.zenith.rgb, sqrt(max(d.y, 0.0))) * smoothstep(0.0, 0.5, F.zenith.w) * 0.8; }\n`;
/** Their shadow on the ground, over a square of the pattern about the camera. */
export const CLOUD_SHADE = SETUP + density("NOW.build.x") + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = f32(textureDimensions(oShade).x); let wide = NOW.eye.z > ${SPAN}.5; let q0 = NOW.eye.xy + ((vec2f(id.xy) + 0.5) / size - 0.5) * NOW.eye.z; let q = bent(q0); let L = F.keyDir.xyz; let slope = L.xz / max(L.y, 0.12); var deep = 0.0; let dh = ${TOP - BASE}.0 / 14.0; for (var i = 0; i < 14; i++) { let h = (f32(i) + 0.5) * dh; deep += thick(q + slope * h, ${BASE}.0 + h, !wide) * dh / max(L.y, 0.2); }
  textureStore(oShade, id.xy + vec2u(0u, select(0u, u32(size), wide)), vec4f(mix(0.04 * saturate(1.0 - (NOW.build.x - 1.0) * 2.6), 1.0, exp(-deep * 0.022)), 0.0, 0.0, 1.0));
}`;
/** Air and clouds together, small and soft: what a ray sees when it leaves the town. Alpha: how much sun gets through on the whole. */
export const SKY_MAP = DOME_WGSL + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(oSky)); let uv = (vec2f(id.xy) + 0.5) / size; let air = textureSampleLevel(airMap, skySamp, uv, 0.0).rgb + night(domeAt(uv)); var c = vec4f(0.0); for (var i = 0; i < 16; i++) { c += textureSampleLevel(cloudsB, skySamp, uv + (vec2f(f32(i & 3), f32(i >> 2u)) - 1.5) * 0.25 / size, 0.0); } c /= 16.0; var open = 0.0; for (var i = 0; i < 64; i++) { open += textureSampleLevel(cloudShade, skySamp, (vec2f(f32(i & 7), f32(i >> 3u)) + 0.5) / vec2f(8.0, 16.0), 0.0).r; }
  textureStore(oSky, id.xy, vec4f(min(air * c.a + c.rgb, vec3f(12.0)), select(open / 64.0, 1.0, F.cloudy.w <= 0.0)));
}`;
