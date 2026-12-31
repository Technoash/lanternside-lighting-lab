// What a film would have and a game usually leaves out: strand hair, light under skin,
// air that shows the light in it, and the glow round what is bright. All of it is lit
// by the same rays, lamps and probes as the town (light.wgsl.ts); nothing here has a
// light or a shadow of its own.
import { SPOTS_WGSL } from "./craft.wgsl.js";
import { EYE_AT, FOLK_ROWS } from "./folk.wgsl.js";
import { PLAY_WGSL } from "../../town/folk/play.js";
import { GUST, WATER } from "./people.wgsl.js";
import { RAYS_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
import { WATER_ROUGH } from "./surfaces.wgsl.js";
/** Points along a guide hair, and steps along a drawn one. */
export const POINTS = 20, STEPS = 26; /** Below this share of the hairs, half the bends. */ export const COARSE = 0.5;

/**
 * Guide hairs, a step a frame: each point falls, is carried by the wind, is drawn back toward how the hair was combed
 * (hard at the root, hardly at all at the tip), keeps its distance from the one before it, and may not go into the body.
 * \`now\` holds every point, then for each the way out of the body and how far off it stands: one buffer, because a pass may count on only eight.
 */
export const HAIR_MOVE = /* wgsl */ `
${GUST}
${WATER}
${PLAY_WGSL}
@compute @workgroup_size(32) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&now) / ${2 * POINTS}u; let far = n * ${POINTS}u; if (id.x >= n) { return; } let g = id.x * ${POINTS}u; let who = u32(rest[g].w); let H = F.head[who]; let again = F.flags.y > 0.5 || F.clock.z > 0.5; let stiff = id.x >= u32(F.hair.w); let dt = F.clock.x; let own = f32((id.x * 2654435761u) >> 16u) / 65536.0; let along = borne(who);
  // Brows and lashes go where the face goes.
  var shift = vec3f(0.0); if (stiff) { let m = far + (id.x - u32(F.hair.w)) * 16u; for (var j = 0u; j < 16u; j++) { shift += rest[m + j].xyz * F.face[who * 6u + j / 4u][j & 3u] * uneven(j, rest[g].x, who); } }
  // A lash turns with its lid about the ball: down as the lid comes down.
  var lift = vec3f(0.0); var lean = 0.0; if (stiff && rest[g + 1u].w > 40.0) { let a = ${EYE_AT("who * 2u", "who")}; let b = ${EYE_AT("who * 2u + 1u", "who")}; let c = select(a, b, distance(rest[g].xyz, b) < distance(rest[g].xyz, a)); let u = normalize(rest[g].xyz - c); let w = normalize(rest[g].xyz + shift - c); lift = cross(u, w); lean = 1.0 / (1.0 + dot(u, w)); }
  var prior = (H * vec4f(rest[g].xyz + shift, 1.0)).xyz; now[g] = vec4f(prior, f32(who)); was[g] = now[g]; var before = rest[g].xyz;
  for (var i = 0u; i < ${POINTS}u; i++) { let o = away[g + i]; now[far + g + i] = vec4f((H * vec4f(o.xyz, 0.0)).xyz, o.w); }
  for (var i = 1u; i < ${POINTS}u; i++) {
    let k = g + i; var own0 = rest[k].xyz; if (lean > 0.0) { let d = own0 - rest[g].xyz; let t = cross(lift, d); own0 = rest[g].xyz + d + t + cross(lift, t) * lean; } let r = (H * vec4f(own0 + shift, 1.0)).xyz; if (again || stiff || rest[k].w > 20.0 /* tied or pinned: a bun goes where the head goes */) { now[k] = vec4f(r, 1.0); was[k] = now[k]; prior = r; before = own0; continue; } let s = f32(i) / ${POINTS - 1}.0; let x = now[k].xyz; var v = (x - was[k].xyz) / F.clock.y - along / dt; let fast = length(v); if (fast > 8.0) { v *= 8.0 / fast; }
    let o = now[far + k]; let lee = 0.35 + 0.65 * saturate(0.5 + 0.7 * dot(o.xyz, normalize(-F.wind.xyz + vec3f(1e-4)))); let firm = rest[k].w;
    // Drag toward the wind's own speed; the outer hairs, and those facing it, feel it most. The head's own speed is wind too.
    let air = F.wind.xyz * gust(x, F.air.w + own * 0.8) * lee; /* Under water it drifts with that instead, and floats up a little. */ let wet = water(x, who); let pull = mix((air - v) * (2.2 + 1.2 * own), (wet.xyz - v) * 7.0 + vec3f(0.0, 0.8, 0.0), wet.w); let hold = mix(1.0, 0.4, wet.w) * min(mix(420.0, 26.0 * firm, pow(s, 0.45)), 0.55 / (dt * dt)); let a = pull + (r - x - along) * hold - v * 1.4 * sqrt(max(firm, 1.0));
    var p = x + along + (v + a * dt) * dt; let long = length(own0 - before); before = own0; p = prior + normalize(p - prior) * long;
    // The hairs beneath hold it up: it sinks part of the way it stands off, never flat to the skin.
    let sink = -(o.w - clamp(o.w * 0.6, 0.003, 0.020)) - dot(p - r, o.xyz); if (sink > 0.0) { p += o.xyz * sink; p = prior + normalize(p - prior) * long; }
    was[k] = vec4f(x, 1.0); now[k] = vec4f(p, 1.0); prior = p;
  }
}`;
/** The light at each guide point: one ray at the sun, one at a lamp, and the probes, eased over a dozen frames. Hair shades hair because ribbons of it are in the ray structure. */
export const HAIR_LIGHT = SURFACE_WGSL + RAYS_WGSL(256) + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = id.x; let far = arrayLength(&now) / 2u; if (k >= far || ((u32(F.clock.w) >> u32(now[k - k % ${POINTS}u].w)) & 1u) == 1u) { return; } let back = (u32(F.clock.w) >> (2u + 4u * u32(now[k - k % ${POINTS}u].w))) & 15u; seed(vec2u(k, 77u), u32(F.eye.w)); let o = now[far + k]; let a = rnd(); let b = rnd(); let c = rnd(); let P = now[k].xyz + (vec3f(a, b, c) - 0.5) * 0.012 + o.xyz * 0.004;
  var key = vec3f(0.0); if (F.keyDir.y > -0.02) { let u = vec2f(rnd(), rnd()); let open = cloudOver(P); if (open * (F.keyColour.r + F.keyColour.b) > 1e-4) { key = open * transmitted(P, coneDir(F.keyDir.xyz, u, 0.02), 3000.0); } }
  var lamp = vec3f(0.0); var way = vec3f(0.0); let l = pickLamp(P, vec3f(0.0), rnd()); if (l.ok) { let d = l.at - P; let r = length(d); way = d / r; lamp = l.e * transmitted(P, way, max(0.05, r - 0.3)); }
  // Deeper in, less of the sky: how far out this point stands says how deep it is.
  let sky = probeLight(P + o.xyz * 0.12, o.xyz, 0.667) * mix(0.5, 1.0, saturate(o.w / 0.03)); let e = select(max(0.08, 1.0 / max(1.0, f32(back))), 1.0, F.flags.x > 0.5 || F.clock.z > 0.5); /* Back in sight, it takes the light there is and evens it out from then on. */ let y = dot(lamp, vec3f(0.33));
  lit[k * 3u] = mix(lit[k * 3u], vec4f(sky, dot(key, vec3f(0.33))), e); lit[k * 3u + 1u] = mix(lit[k * 3u + 1u], vec4f(lamp, y), e); lit[k * 3u + 2u] = mix(lit[k * 3u + 2u], vec4f(way * y, 0.0), e);
}`;
const HASH = "\nfn hash2(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }";
const PLACE = /* wgsl */ `
fn cropped(p: vec3f) -> vec4f { let c = F.stillVP * vec4f(p, 1.0); let uv = (c.xy * 0.5 + 0.5 * c.w - F.crop.xy * c.w) / F.crop.zw; let q = uv * 2.0 - c.w; return vec4f(q.x, -q.y, F.lens.x, c.w); }`;
/** A see-through hood over hair: the hair is drawn over the finished picture, so what the film stops of it is taken off here, and the film in the picture shows through. */
export const HAIR_FILM = PLACE + HASH + SPOTS_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) n: vec3f, @location(2) own: vec2f };
@vertex fn vs(@location(0) p: vec4f, @location(1) n: vec4f) -> Out { return Out(cropped(p.xyz), p.xyz, n.xyz, vec2f(p.w, n.w)); }
@fragment fn fs(v: Out) -> @location(0) vec4f { let c = max(abs(dot(normalize(v.n), normalize(v.at - F.eye.xyz))), 0.10); let size = length(fwidth(v.at)); return vec4f(0.0, 0.0, 0.0, mix(1.0 - exp(-0.24 / c), 1.0 - exp(-1.5 / c), spots(v.own, size))); }`;
/** The body again, as depth alone and at full size, so hair is hidden by a sharp edge. */
export const HAIR_BODY = PLACE + /* wgsl */ `
@vertex fn vs(@location(0) p: vec3f) -> @builtin(position) vec4f { return cropped(p); }
@fragment fn fs() -> @location(0) vec4f { return vec4f(0.0); }`;
/**
 * Every drawn hair follows three guides, with a little of its own mind. Its curve and its light are worked out here once
 * a point, and only read when it is drawn: the ribbon's two sides, its slope and every sample of a pixel share the answer.
 */
export const HAIR_TYPES = "struct Hair { root: vec4f, ids: vec2u, w: f32, pad: f32 };";
export const HAIR_SHAPE = SURFACE_WGSL + /* wgsl */ `
fn rand(i: u32) -> f32 { var x = i * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return f32((x >> 22u) ^ x) / 4294967296.0; }
fn guide(g: u32, t: f32) -> vec3f { let i = min(u32(t), ${POINTS - 2}u); let f = t - f32(i); let k = g * ${POINTS}u + i; let b = now[k].xyz; let c = now[k + 1u].xyz; let a = select(2.0 * b - c, now[k - 1u].xyz, i > 0u); let d = select(2.0 * c - b, now[min(k + 2u, g * ${POINTS}u + ${POINTS - 1}u)].xyz, i < ${POINTS - 2}u); return 0.5 * (2.0 * b + (c - a) * f + (2.0 * a - 5.0 * b + 4.0 * c - d) * f * f + (3.0 * b - a - 3.0 * c + d) * f * f * f); }
fn point(h: Hair, n: u32, s: f32, fixedHair: bool) -> vec3f {
  let t = s * ${POINTS - 1}.0; let a = h.ids.x & 0xffffu; let b = h.ids.x >> 16u; let c = h.ids.y & 0xffffu; /* above it: how much of its length this one has */ if (fixedHair) { return guide(a, t); }
  let w = vec3f(h.root.w, h.w, 1.0 - h.root.w - h.w); let p = guide(a, t) * w.x + guide(b, t) * w.y + guide(c, t) * w.z; let r = guide(a, 0.0) * w.x + guide(b, 0.0) * w.y + guide(c, 0.0) * w.z;
  // Drawn together in locks toward the tip, waving a little, with the odd one that goes its own way.
  let lock = floor(rand(n * 7u) * 3.0); let stray = select(1.0, 5.0, rand(n * 3u + 1u) > 0.965); let turn = rand(n * 5u + 2u) * 6.283; let wave = 0.0022 * s * stray + 0.0035 * s * s; let phase = s * (9.0 + 4.0 * rand(a * 11u)) + rand(a * 13u) * 6.283 + turn * 0.25;
  return p + ((F.head[u32(h.pad)] * vec4f(h.root.xyz, 1.0)).xyz - r) * mix(1.0, (0.42 + 0.1 * lock) * (1.0 - 0.5 * damp) /* wet hair hangs together */, s) + vec3f(sin(phase), 0.35 * sin(phase * 1.7 + turn), cos(phase)) * wave * (1.0 - 0.5 * damp) + vec3f(cos(turn), 0.0, sin(turn)) * 0.004 * s * (stray - 1.0) * 0.6;
}
fn bell(b: f32, x: f32) -> f32 { return exp(-0.5 * x * x / (b * b)) / (2.5066 * b); }
fn fresnel(c: f32) -> f32 { return 0.0466 + 0.9534 * pow(1.0 - saturate(c), 5.0); }
// A hair is a tinted glass rod: light glances off its scales, passes through it, or goes in, turns round and comes out coloured.
// Karis's fit of Marschner's three paths.
/** How wet the head is. */ var<private> damp: f32 = 0.0; /** How near to black this hair is: such hair gives back hardly any light but a clear, narrow shine. */ var<private> deep: f32 = 0.0;
fn strand(L: vec3f, V: vec3f, T: vec3f, C: vec3f) -> vec3f {
  let sl = clamp(dot(T, L), -1.0, 1.0); let sv = clamp(dot(T, V), -1.0, 1.0); let vl = dot(V, L); let cd = cos(0.5 * abs(asin(sv) - asin(sl))); let lp = L - sl * T; let vp = V - sv * T; let cp = dot(lp, vp) / sqrt(dot(lp, lp) * dot(vp, vp) + 1e-4); let ch = sqrt(saturate(0.5 + 0.5 * cp)); let m = sl + sv; let rough = 0.30 - 0.05 * damp - 0.11 * deep; let b = rough * rough;
  var S = vec3f(bell(b, m + 0.07) * 0.25 * ch * fresnel(sqrt(saturate(0.5 + 0.5 * vl))));
  let a = 1.0 / (1.19 / cd + 0.36 * cd); let h = ch * (1.0 + a * (0.6 - 0.8 * cp)); let f = 1.0 - fresnel(cd * sqrt(saturate(1.0 - h * h))); S += bell(b * 0.7, m - 0.035) * exp(-3.65 * cp - 3.98) * f * f * pow(C, vec3f(0.5 * sqrt(max(0.0, 1.0 - h * h * a * a)) / cd));
  let g = fresnel(cd * 0.5); S += bell(b * 2.2, m - 0.14) * exp(17.0 * cp - 16.78) * (1.0 - g) * (1.0 - g) * g * pow(C, vec3f(0.8 / cd)); return S;
}
// Light that has been through many hairs has no direction left but keeps their colour.
fn scattered(L: vec3f, V: vec3f, T: vec3f, C: vec3f) -> vec3f { let n = normalize(V - T * dot(V, T)); let wrap = saturate((dot(n, L) + 1.0) * 0.25); let kay = sqrt(saturate(1.0 - dot(T, L) * dot(T, L))); return pow(C, vec3f(0.62 + 0.24 * deep)) * (wrap * 0.33 + kay * 0.12) * 0.62; }
// Light in 32 bits: three numbers of nine bits under one power of two.
fn packed(c0: vec3f) -> u32 { let c = clamp(c0, vec3f(0.0), vec3f(6.0e4)); let top = max(c.r, max(c.g, c.b)); let e = clamp(i32(floor(log2(max(top, 1e-9)))) + 1, -15, 16); let q = vec3u(min(round(c * exp2(f32(9 - e))), vec3f(511.0))); return q.r | (q.g << 9u) | (q.b << 18u) | (u32(e + 15) << 27u); }
@compute @workgroup_size(32) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = id.x; let last = arrayLength(&hairs); if (n >= last) { return; } let h = hairs[n]; if (((u32(F.clock.w) >> min(u32(h.pad), 1u)) & 1u) == 1u) { return; } let brow = (h.ids.x & 0xffffu) >= u32(F.hair.w); if (!brow && fract(h.pad) > F.wind.w * 0.9 + 0.01 /* pad: whose it is, and how far down their list */) { return; }
  damp = max(F.rain[2u + min(u32(h.pad), 1u)], fract(F.bathers[min(u32(h.pad), 1u)].w)); let end = select(0.80 + 0.20 * rand(n + 9u), 1.0, brow) * f32(h.ids.y >> 16u) / 65535.0; let own = rand(n + 101u); let made = F.folk[u32(h.pad) * ${FOLK_ROWS}u + 2u]; /* Grey comes a hair at a time. */ let dye = pow(select(F.face[u32(h.pad) * 6u + 5u].rgb, vec3f(0.25, 0.242, 0.228) * (0.40 + 0.85 * rand(n + 311u)), rand(n + 307u) < made.w * 0.80 /* the last dark ones never quite go */), vec3f(1.0 + 0.15 * damp)) * (1.0 - 0.38 * damp); deep = 1.0 - smoothstep(0.012, 0.075, dot(dye, vec3f(0.3, 0.6, 0.1))); var P: array<vec3f, ${STEPS + 1}>; for (var i = 0u; i <= ${STEPS}u; i++) { P[i] = point(h, n, f32(i) / ${STEPS}.0 * end, brow); }
  // Cropped hair points every way: its glints would be sparks, not a sheen.
  let shine = select(1.0, 0.30, h.pad >= 1.0) * mix(0.35, 1.0, smoothstep(0.25, 0.9, F.wind.w)) * (1.0 + 0.3 * damp); let key = F.keyColour.rgb * 3.1416;
  for (var i = 0u; i <= ${STEPS}u; i++) {
    let s0 = f32(i) / ${STEPS}.0; let at = min(u32(s0 * end * ${POINTS - 1}.0), ${POINTS - 1}u); let k = ((h.ids.x & 0xffffu) * ${POINTS}u + at) * 3u; let k2 = ((h.ids.x >> 16u) * ${POINTS}u + at) * 3u; let sky = (lit[k] + lit[k2]) * 0.5; let way = lit[k + 2u].xyz + lit[k2 + 2u].xyz;
    let T = normalize(P[min(i + 1u, ${STEPS}u)] - P[max(i, 1u) - 1u] + vec3f(1e-7)); let V = normalize(F.eye.xyz - P[i]); let calm = 1.0 - smoothstep(0.25, 0.9, F.wind.w); /* A few wide ribbons stand for many hairs far off: each is their average, not one of them. */ var C = dye * mix(0.72 + 0.56 * own, 1.0, calm * 0.85) * mix(mix(0.72, 1.25, s0 * s0), 0.95, calm); if (brow) { /* The hair's own colour, darker and less orange; a lash darker still. */ let even = vec3f(dot(dye, vec3f(0.3, 0.6, 0.1))); let k = select(1.0, made.x, F.folk[u32(h.pad) * ${FOLK_ROWS}u].w > 0.5); C = select(min(mix(dye, even, 0.45) * 0.44, vec3f(0.085)) * k, min(mix(dye, even, 0.85) * 0.035, vec3f(0.0042)), h.root.w > 1.5); }
    /* Toward the tips hairs part and point every way, so the shine breaks up; and what near-black hair throws back is a sheen, never white. */ let frayed = 1.0 - (0.45 + 0.35 * deep) * smoothstep(0.45, 0.95, s0 * end) * (1.0 - select(0.0, 1.0, brow));
    var glint = strand(F.keyDir.xyz, V, T, C) * shine * frayed; glint /= 1.0 + 9.0 * deep * dot(glint, vec3f(0.33)); var c = sky.rgb * pow(C, vec3f(0.6 + 0.22 * deep)) * 1.45 + key * sky.w * (glint + scattered(F.keyDir.xyz, V, T, C)); let w = length(way); if (w > 1e-6) { let L = way / w; c += (lit[k + 1u].rgb + lit[k2 + 1u].rgb) * 0.5 * 3.1416 * (strand(L, V, T, C) * shine + scattered(L, V, T, C)); }
    strands[n * ${STEPS + 1}u + i] = vec4u(bitcast<vec3u>(P[i]), packed(c * select(1.0, select(0.26, 0.10, h.root.w > 1.5), brow)));
  }
}`;
export const HAIR_DRAW = SURFACE_WGSL + PLACE + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) light: vec3f, @location(1) cover: f32, @location(2) @interpolate(flat) own: vec3f };
fn rand(i: u32) -> f32 { var x = i * 747796405u + 2891336453u; x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return f32((x >> 22u) ^ x) / 4294967296.0; }
fn spot(n: u32, i: u32) -> vec3f { return bitcast<vec3f>(strands[n * ${STEPS + 1}u + i].xyz); }
@vertex fn vs(@builtin(instance_index) n: u32, @builtin(vertex_index) v0: u32) -> Out {
  var v: Out; let i = v0 / 2u * select(1u, 2u, F.wind.w < ${COARSE}); /* small on the screen, every other bend is less than a pixel */ let me = strands[n * ${STEPS + 1}u + i]; let p = bitcast<vec3f>(me.xyz); let T = normalize(spot(n, min(i + 1u, ${STEPS}u)) - spot(n, max(i, 1u) - 1u) + vec3f(1e-7)); let s0 = f32(i) / ${STEPS}.0;
  let view = F.eye.xyz - p; let dist = length(view); let side = normalize(cross(T, view)); let wide = select(0.00021 * mix(0.45, 1.0, min(1.0, f32(hairs[n].ids.y >> 16u) / 32768.0)) / F.wind.w * (1.0 - 0.75 * s0 * s0) * select(1.0, mix(1.9, 1.0, smoothstep(0.25, 0.9, F.wind.w)), hairs[n].pad >= 1.0) /* short hair far off closes over the scalp, or bright strands stand as dots in the dark between them */, hairs[n].w * (1.0 - pow(s0, 1.7)) * select(1.0, mix(0.66, 1.0, smoothstep(0.35, 1.1, dist)), hairs[n].root.w < 1.5) /* near to, a brow is fine hairs with skin between them */ + 0.000004, n >= ${"${count}"}u); /* a brow or a lash: as thick as it is, down to nothing */ let px = dist * 2.0 / (F.stillVP[1].y * F.size.w) * 1.15;
  var drawn = max(wide, px * 0.9); v.cover = wide / drawn;
  // Too thin here to cover even one of a pixel's four samples (see fs): no width, so nothing is painted only to be thrown away.
  if (n < ${"${count}"}u && v.cover * 4.0 + rand(n + 203u) < 0.97) { drawn = 0.0; } v.clip = cropped(p + side * drawn * (f32(v0 & 1u) - 0.5)); v.light = vec3f(vec3u(me.w, me.w >> 9u, me.w >> 18u) & vec3u(511u)) * exp2(f32(i32(me.w >> 27u) - 24)); v.own = vec3f(rand(n + 101u), rand(n + 203u), select(0.0, 1.0, n >= ${"${count}"}u)); return v;
}
struct Seen { @location(0) colour: vec4f, @builtin(sample_mask) mask: u32 };
@fragment fn fs(v: Out) -> Seen {
  // Something well in front of her hides the hair: the drawn frame knows.
  let uv = F.crop.xy + vec2f(v.clip.x, v.clip.y) / vec2f(textureDimensions(size)) * F.crop.zw; let q = clamp(vec2i(uv * F.size.xy), vec2i(0), vec2i(F.size.xy) - 1); let there = textureLoad(gDepth, q, 0); let behind = select(-1.0, viewDepthOf(v.clip.z) - viewDepthOf(there), there > 0.0); if (behind > 0.4 || onLens(uv)) { discard; }
  // The sea hides it sooner, or the strands of a sunk head would lie on the water with no head in them; not all at one line, for what is just under still shows.
  if (behind > 0.01 + 0.05 * v.own.y && abs(textureLoad(gColour, q, 0).a - encodeSurface(${WATER_ROUGH}, 0.0)) < 0.002) { discard; }
  // Thinner than a pixel: cover some of its samples, and always the same ones, so it does not twinkle.
  // A brow is few hairs: each covers just what it should, faintly if that is little, or the brow would break into dots.
  if (v.own.z > 0.5) { let want = clamp(v.cover * 4.0, 0.05, 4.0); let k = ceil(want); let at = u32(v.own.x * 4.0); var m = 0u; for (var i = 0u; i < u32(k); i++) { m |= 1u << ((at + i) & 3u); } return Seen(vec4f(v.light, 1.0) * (want / k), m); }
  let n = u32(clamp(floor(v.cover * 4.0 + v.own.y), 0.0, 4.0)); let first = u32(v.own.x * 4.0); var mask = 0u; for (var i = 0u; i < n; i++) { mask |= 1u << ((first + i) & 3u); } return Seen(vec4f(v.light, 1.0), mask);
}`;

/** Light spreads under skin, red furthest: each skin pixel takes the light of the skin round it. The colour goes on after, so freckles stay sharp. */
export const SKIN = SURFACE_WGSL + /* wgsl */ `
fn isSkin(p: vec2i) -> bool { return abs(decodeSurface(textureLoad(gColour, p, 0).a).rough - 0.531) < 0.003; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(F.size.xy))) { return; } let at = vec2i(id.xy); let d = textureLoad(tDirect, at, 0); if (!isSkin(at)) { textureStore(oDirect, at, d); return; }
  let b = textureLoad(tBounce, at, 0); let z = b.a; let px = 0.0060 * F.stillVP[1].y * 0.5 * F.size.y / z * 1.1; var sum = vec3f(0.0); var total = vec3f(0.0); let turn = fract(52.9829 * fract(dot(vec2f(at), vec2f(0.0671, 0.00584)))) * 6.283;
  let reach = vec3f(0.115, 0.060, 0.035); /* Any further, and the edge of every shadow on a face is a red line. */
  for (var i = 0; i < 20; i++) {
    let r = sqrt((f32(i) + 0.5) / 20.0); let a = f32(i) * 2.39996 + turn; let q = clamp(at + vec2i(round(vec2f(cos(a), sin(a)) * r * px)), vec2i(0), vec2i(F.size.xy) - 1); if (!isSkin(q)) { continue; } let e = textureLoad(tBounce, q, 0);
    let w = exp(-r * r / reach) * exp(-abs(e.a - z) / 0.012); sum += (textureLoad(tDirect, q, 0).rgb + e.rgb) * w; total += w;
  }
  let own = d.rgb + b.rgb; let k = vec3f(0.10); textureStore(oDirect, at, vec4f(max((sum + own * k) / (total + k) - b.rgb, -b.rgb), d.a));
}`;
/** A haze ray is certain once its light would be this fraction of white on the screen. */
const ONE_IN = 160;
export const HAZE = SURFACE_WGSL + RAYS_WGSL(256) + /* wgsl */ `
/** A searchlight is far off, narrow and very bright: three places along the way would hardly ever fall in it. It is worked out for itself, below. */
fn searching(at: vec3f) -> bool { for (var i = 0; i < i32(F.more.y); i++) { if (F.dynDir[i].w > 0.98 && all(F.dynPos[i].xyz == at)) { return true; } } return false; }
/** The shaft of one, where this line of sight goes through it: one place in it, likelier the nearer the lamp, so that how the light spreads cancels out. Its glass is a hand's breadth across, so the light comes as if from a place some way behind it; in the air it has no edge,
 * only less and less; and an eye right beside so strong a lamp makes little of clean air: there it is a faint glow, unless rain is falling through it. */
fn searched(i: i32, d: vec3f, whole: f32, u: f32, thick: f32) -> vec3f {
  let a = F.dynDir[i]; if (a.w <= 0.98) { return vec3f(0.0); } let rim = 1.0 - (1.0 - a.w) * 1.4; let c2 = rim * rim; let glass = 0.14 * rim / sqrt(1.0 - c2); let p = F.dynPos[i].xyz - a.xyz * glass; let v = F.eye.xyz - p; let along = dot(d, a.xyz); let from_ = dot(v, a.xyz);
  let A = along * along - c2; let B = along * from_ - c2 * dot(d, v); let C = from_ * from_ - c2 * dot(v, v); let q = B * B - A * C; if (q <= 0.0 || abs(A) < 1e-7) { return vec3f(0.0); } let root = sqrt(q); let r0 = (-B - root) / A; let r1 = (-B + root) / A; let lo = min(r0, r1); let hi = max(r0, r1);
  var t0 = 0.0; var t1 = min(whole, 900.0); if (A < 0.0) { if (from_ + along * (lo + hi) * 0.5 <= 0.0) { return vec3f(0.0); } t0 = max(t0, lo); t1 = min(t1, hi); } else if (along > 0.0) { t0 = max(t0, hi); } else { t1 = min(t1, lo); } if (t1 <= t0) { return vec3f(0.0); }
  let mid = -dot(v, d); let off = max(0.3, length(v + d * mid)); let w0 = atan((t0 - mid) / off); let w1 = atan((t1 - mid) / off); let t = mid + off * tan(mix(w0, w1, u)); let P = F.eye.xyz + d * t; let e = P - p; let r = length(e); let l = e / max(r, 1e-3); let g = 1.49 + 1.4 * dot(l, d);
  let soft = saturate((dot(l, a.xyz) - rim) / (1.0 - rim)); let glow = F.dynColour[i].rgb * soft * soft * 1.35 * mix(mix(0.13, 1.0, smoothstep(8.0, 30.0, distance(F.eye.xyz, F.dynPos[i].xyz))), 1.8, 0.6 * saturate(F.rain.x)) * ((w1 - w0) / off) * (0.51 * 0.25 / pow(g, 1.5)) * thick * 0.5 /* cleaner air than a street's */ * exp(-thick * t - 0.01 * max(0.0, P.y - F.eye.y)); if (dot(glow, vec3f(0.33)) < 1e-5 || r < glass + 0.2) { return vec3f(0.0); } return glow * transmitted(P, -l, max(0.0, r - glass - 0.6));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let half = textureDimensions(oHaze); if (any(id.xy >= half)) { return; } let at = min(vec2i(id.xy) * 2 + vec2i(i32(F.eye.w) & 1, (i32(F.eye.w) >> 1u) & 1), vec2i(F.size.xy) - 1); let uv = (vec2f(at) + 0.5) / F.size.xy; let depth = textureLoad(gDepth, at, 0); var d = rayAt(uv) * viewDepthOf(depth); let whole = length(d); d /= whole; let far = min(whole, 70.0);
  seed(vec2u(at) + vec2u(131u, 71u), u32(F.eye.w)); let thick = F.air.y; let g = dot(d, F.keyDir.xyz); let ahead = 0.75 * (0.35 + 0.65 * 0.51 / pow(1.49 - 1.4 * g, 1.5)); var S = vec3f(0.0); var most = 0.0; let turn = u32(F.eye.w); let u = fract(spread(vec2f(id.xy) + 0.5, 0.0) + f32(turn * 2654435769u) / 4294967296.0); let u2 = fract(spread(vec2f(id.yx) + 17.5, 0.0) + f32(turn * 3242174889u) / 4294967296.0); let open = F.ground.w;
  // Three places along the way, a different three each frame, closer together near the eye. At each: does the sun reach it, does a lamp?
  for (var i = 0; i < 3; i++) {
    let a = (f32(i) + u) / 3.0; let t = far * a * a; let dt = far * 2.0 * a / 3.0; let P = F.eye.xyz + d * t; let low = exp(-max(0.0, P.y - F.eye.y) * 0.05); var L = probeAir(P) * 0.8; var could = dot(L, vec3f(0.33));
    // A ray is only fired as often as its light could show, and counts for the more when it is: the same on average, for a fraction of the rays. However seldom, one that is fired never shows as more than that fraction of white.
    let here = thick * low * exp(-thick * t) * dt; let seen = here * open * ${ONE_IN};
    if (F.keyDir.y > -0.02) { let clear = F.keyColour.rgb * ahead; could += dot(clear, vec3f(0.33)); /* As from an open sky: this is only how much old light may be kept, and held any closer the haze round lamps goes dim. */ let k = clear * cloudOver(P); let w = dot(k, vec3f(0.33)); let p = clamp(w * seen, 0.1, 1.0); if (w > 1e-4 && rnd() < p) { L += k / p * transmitted(P, coneDir(F.keyDir.xyz, vec2f(rnd(), rnd()), F.horizon.w), 3000.0); } }
    let l = pickLamp(P, vec3f(0.0), fract(u2 + f32(i) * 0.61803)); if (l.ok && !searching(l.at)) { let e = l.at - P; let r = length(e); let k = min(l.e, vec3f(14.0)) * 0.32; could += dot(k, vec3f(0.33)); let p = clamp(dot(k, vec3f(0.33)) * seen, 0.1, 1.0); if (r > 0.3 && rnd() < p) { L += k / p * transmitted(P, e / r, r - 0.3); } }
    S += L * here; most += could * here;
  }
  for (var i = 0; i < i32(F.more.y); i++) { let s = searched(i, d, whole, u2, thick); S += s; most += dot(s, vec3f(0.33)); }
  var now = vec4f(min(S, vec3f(8.0)), exp(-thick * far)); /* Most of what is seen of the air on foot is close by. Going fast it is not, and taken for close it was kept from the wrong place, the edges of older pictures showing one in another. */ let gone = F.prevVP * vec4f(F.eye.xyz, 1.0); let about = max(18.0, 90.0 * length(gone.xyw)); let near = F.prevVP * vec4f(F.eye.xyz + d * min(whole, about), 1.0); let was = select(heldAt(uv, near.xy / near.w * 0.5 + 0.5), uv - textureLoad(gMotion, at, 0).zw, depth > 0.0 && whole < about /* something that moves takes the air in front of it along */); if (F.flags.x < 0.5 && near.w > 0.0 && all(was > vec2f(0.0)) && all(was < vec2f(1.0))) {
    // What was here may have been the far end of the street and is now somebody's back. How much light got through says how much air it was: keep its light, but only this much air's worth.
    let old = textureSampleLevel(hazeWas, linear, was, 0.0); let air = (1.0 - now.a) / max(1.0 - old.a, 1e-4); let same = smoothstep(0.6, 0.9, min(air, 1.0 / max(air, 1e-4))); // Headlights sweep on faster than the air forgets them: it may keep no more than every light that reaches this place now could give it with nothing in the way.
    let kept = old.rgb * min(air, 4.0); now = vec4f(mix(kept * min(1.0, (most * 1.6 + 1e-4) / max(dot(kept, vec3f(0.33)), 1e-6)), now.rgb, mix(0.2, 0.05, same)), now.a);
  } textureStore(oHaze, id.xy, now);
}`;
/** How wet a place on one of the two people is, from the shoulders down after rain and from the feet up after a swim: world.wgsl.ts darkens it by the same measure. */
const DAMP = /* wgsl */ `fn dampAt(P: vec3f) -> f32 { if (F.rain.z + F.rain.w + F.bathers[0].w + F.bathers[1].w <= 0.0) { return 0.0; } let a = (F.head[0] * vec4f(0.0, 1.6, 0.0, 1.0)).xyz - P; let b = (F.head[1] * vec4f(0.0, 1.6, 0.0, 1.0)).xyz - P; let his = dot(b, b) < dot(a, a); return max(smoothstep(0.15, 0.6, select(F.rain.z, F.rain.w, his) * 2.4 - max(0.0, select(a.y, b.y, his) - 0.18)), sodden(select(F.bathers[0].w, F.bathers[1].w, his), 1.6 - select(a.y, b.y, his)) * step(min(dot(a, a), dot(b, b)), 4.0)); }`;
/** The air laid over the picture, from half size: neighbours at a like distance only, or a lamp's halo would leak round a wall. Then the shine on skin and eyes. */
export const AIR = SURFACE_WGSL + DAMP + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(F.size.xy))) { return; } let at = vec2i(id.xy); var c = textureLoad(lit, at, 0).rgb; let stored = textureLoad(gDepth, at, 0); let z = viewDepthOf(stored); let coat = decodeSurface(textureLoad(gColour, at, 0).a);
  if (stored > 0.0 && abs(coat.rough - 0.531) < 0.003) {
    let P = worldAt((vec2f(at) + 0.5) / F.size.xy, stored); let wet = dampAt(P); let V = normalize(F.eye.xyz - P); let N = octDecode(textureLoad(gMotion, at, 0).xy); let L = F.keyDir.xyz; let nl = dot(N, L); let H = normalize(L + V); let nh = saturate(dot(N, H)); let k = pow(1.0 - saturate(dot(V, H)), 5.0); let D4 = textureLoad(tDirect, at, 0).rgb; let nv = saturate(dot(N, V)) + 0.02;
    if (nl > 0.0) { let open = saturate(dot(D4, vec3f(0.33)) / max(1e-4, dot(F.keyColour.rgb, vec3f(0.33)) * nl)); for (var i = 0; i < 2; i++) { let a = select(0.24, 0.11, i == 1); let q = nh * nh * (a * a - 1.0) + 1.0; c += F.keyColour.rgb * open * nl * min(a * a / (q * q), 60.0) * (0.028 + 0.972 * k) * 0.25 / max(0.15, nl + nv - nl * nv) * select(0.45, 0.12 + 0.30 * wet, i == 1); } }
    c += textureLoad(tBounce, at, 0).rgb * (0.028 + 0.5 * pow(1.0 - nv, 5.0)) * (0.9 + 0.8 * wet) + D4 * (0.02 + 0.1 * pow(1.0 - nv, 5.0)) * wet;
  } else if (stored > 0.0 && F.rain.z + F.rain.w + F.bathers[0].w + F.bathers[1].w > 0.0 && (abs(coat.rough - 0.98) < 0.003 || abs(coat.rough - 0.98856) < 0.003)) {
    // Soaked cloth has a film on its threads: a broad, faint shine, most of it where it turns away.
    let P = worldAt((vec2f(at) + 0.5) / F.size.xy, stored); let wet = dampAt(P); if (wet > 0.0) { let V = normalize(F.eye.xyz - P); let N = octDecode(textureLoad(gMotion, at, 0).xy); let nl = dot(N, F.keyDir.xyz); let nh = saturate(dot(N, normalize(F.keyDir.xyz + V))); let nv = saturate(abs(dot(N, V))); let D4 = textureLoad(tDirect, at, 0).rgb; let edge = 0.004 + 0.10 * pow(1.0 - nv, 4.0);
      let open = select(0.0, saturate(dot(D4, vec3f(0.33)) / max(1e-4, dot(F.keyColour.rgb, vec3f(0.33)) * nl)), nl > 0.0); let q = nh * nh * (0.12 - 1.0) + 1.0; c += wet * (F.keyColour.rgb * open * max(nl, 0.0) * 0.12 / (q * q) * 0.007 + (textureLoad(tBounce, at, 0).rgb + D4 * 0.4) * edge); }
  }
  if (F.air.y > 0.0) {
    let size = vec2i(textureDimensions(haze)); let p = (vec2f(at) + 0.5) * 0.5 - 0.5; let b = vec2i(floor(p)); let f = fract(p); let odd = vec2i(i32(F.eye.w) & 1, (i32(F.eye.w) >> 1u) & 1); var sum = vec4f(0.0); var total = 0.0;
    for (var y = -1; y <= 2; y++) { for (var x = -1; x <= 2; x++) { let q = clamp(b + vec2i(x, y), vec2i(0), size - 1); let zq = viewDepthOf(textureLoad(gDepth, min(q * 2 + odd, vec2i(F.size.xy) - 1), 0)); let e = vec2f(f32(x), f32(y)) - f; let w = exp(-dot(e, e) * 0.32) * (exp(-abs(min(zq, 70.0) - min(z, 70.0)) / (0.06 * z + 0.3)) + 1e-3); sum += textureLoad(haze, q, 0) * w; total += w; } } sum /= total;
    // Exactly the air in front of this pixel and no more, whatever its neighbours stand in front of.
    let through = exp(-F.air.y * min(length(rayAt((vec2f(at) + 0.5) / F.size.xy)) * z, 70.0)); c = c * through + sum.rgb * min((1.0 - through) / max(1.0 - sum.a, 1e-4), 4.0);
  }
  textureStore(oLit, at, vec4f(c, 1.0));
}`;
/** Glow: the picture made smaller and smaller, then added back up, each size a wider halo. */
export const GLOW_UP = /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = textureDimensions(oHalf); if (any(id.xy >= size)) { return; } let uv = (vec2f(id.xy) + 0.5) / vec2f(size); let t = 1.0 / vec2f(textureDimensions(below)); var c = vec3f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { c += textureSampleLevel(below, linear, uv + vec2f(f32(x), f32(y)) * t, 0.0).rgb * f32((2 - abs(x)) * (2 - abs(y))); } } textureStore(oHalf, id.xy, vec4f(mix(textureLoad(here, vec2i(id.xy), 0).rgb, c / 16.0, 0.62), 1.0));
}`;

/**
 * What a real lens and shutter do to the finished picture, at half its size: things that move smear along their path while
 * the shutter is open, and up close what is not in focus goes soft. Alpha says how much of the sharp picture it replaces.
 */
export const LENS = SURFACE_WGSL + /* wgsl */ `
fn moving(uv: vec2f) -> vec3f { // how far this place went since the last frame, across the picture, and how far away it is
  let p = clamp(vec2i(uv * F.size.xy), vec2i(0), vec2i(F.size.xy) - 1); let d = textureLoad(gDepth, p, 0); if (d > 0.0) { return vec3f(textureLoad(gMotion, p, 0).zw, viewDepthOf(d)); }
  let w = normalize(rayAt(uv)); let a = F.stillVP * vec4f(w, 0.0); let b = F.prevVP * vec4f(w, 0.0); return vec3f((a.xy / a.w - b.xy / max(b.w, 1e-4)) * 0.5 * zoomAt(uv), 4000.0);
}
// With somebody behind the camera (Frame.shot) the lens is a real one, at any distance; without, only what is held up close goes soft.
fn coc(z: f32) -> f32 { if (F.shot.y > 0.0) { return min(abs(1.0 / z - F.shot.x) * F.shot.y, 0.018); } let f = max(eye4.y, 0.02); let z0 = 1.0 / f; return min(abs(1.0 / z - f) * 0.0055 * mix(1.0, 0.25, F.craft.w) * (1.0 - F.shot.x) /* a small camera keeps more of it sharp */ * smoothstep(4.5, 1.1, z0), 0.012); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let size = vec2f(textureDimensions(oBlur)); if (any(vec2f(id.xy) >= size)) { return; } let uv = (vec2f(id.xy) + 0.5) / size; let me = moving(uv); var v = me.xy; var near = me.z; var far = 0.0;
  // Something fast close by smears over this place too.
  for (var i = 0; i < 8; i++) { let a = f32(i) * 0.7854; let q = moving(uv + vec2f(cos(a), sin(a)) * vec2f(0.010, 0.010 * size.x / size.y)); if (q.z < near * 0.96 && dot(q.xy, q.xy) > dot(v, v) * 1.5) { v = q.xy; near = q.z; } }
  // And so does something soft in front of it: a soft thing has no hard edge, not even against what is sharp.
  var front = 0.0; if (F.shot.y > 0.0) { for (var i = 0; i < 16; i++) { let a = f32(i) * 2.39996; let r = 0.017 * sqrt((f32(i) + 0.5) / 16.0); let z = moving(uv + vec2f(cos(a) * size.y / size.x, sin(a)) * r).z; if (z < me.z * 0.9) { let k = coc(z); if (k > r) { front = max(front, k); } } } }
  v *= 0.25 /* the shutter is open for a quarter of the frame */ * clamp(0.0333 / max(F.clock.x, 0.004), 0.5, 1.6); if (F.flags.x > 0.5) { v = vec2f(0.0); } let l = length(v); v *= min(1.0, 0.011 / max(l, 1e-6)); let run = length(v * F.size.zw); let c = coc(me.z); far = c * F.size.w; let noise = fract(52.9829 * fract(dot(vec2f(id.xy), vec2f(0.0671, 0.00584))));
  var sum = vec3f(0.0); var total = 0.0; let how = saturate(max((run - 1.2) / 2.5, (far - 0.8) / 2.0)); if (how <= 0.0 && front <= 0.0) { /* Its colour all the same: read between two places, black here would leave a dark line round whatever is blurred. */ textureStore(oBlur, id.xy, vec4f(min(textureSampleLevel(half_, linear, uv, 0.0).rgb, vec3f(60.0)), 0.0)); return; }
  if (run > far) { for (var i = 0; i < 11; i++) { let t = (f32(i) + noise) / 11.0 - 0.5; let q = clamp(uv + v * t, vec2f(0.001), vec2f(0.999)); sum += min(textureSampleLevel(half_, linear, q, 0.0).rgb, vec3f(60.0)); total += 1.0; } }
  else { for (var i = 0; i < 26; i++) { let r = sqrt((f32(i) + 0.5) / 26.0); let a = f32(i) * 2.39996 + noise * 6.283; let q = clamp(uv + vec2f(cos(a) * size.y / size.x, sin(a)) * r * c, vec2f(0.001), vec2f(0.999)); let z = moving(q).z; let w = select(saturate(coc(z) / max(r * c, 1e-5)), 1.0, z > me.z * 0.97); let s = min(textureSampleLevel(half_, linear, q, clamp(log2(far * 0.17), 0.0, 2.5)).rgb, vec3f(60.0)); sum += s * w; total += w; } }
  var c1 = sum / max(total, 1e-4); var a1 = how;
  if (front > 0.0 && front > c) {
    var over = vec3f(0.0); var many = 0.0; for (var i = 0; i < 26; i++) { let r = front * sqrt((f32(i) + 0.5) / 26.0); let a = f32(i) * 2.39996 + noise * 6.283; let q = clamp(uv + vec2f(cos(a) * size.y / size.x, sin(a)) * r, vec2f(0.001), vec2f(0.999)); let z = moving(q).z; if (z < me.z * 0.9 && coc(z) > r) { over += min(textureSampleLevel(half_, linear, q, clamp(log2(front * F.size.w * 0.17), 0.0, 2.5)).rgb, vec3f(60.0)); many += 1.0; } }
    let cover = many / 26.0; a1 = max(how, cover); if (many > 0.0) { c1 = mix(c1, over / many, cover / max(a1, 1e-4)); }
  }
  textureStore(oBlur, id.xy, vec4f(c1, a1));
}`;
