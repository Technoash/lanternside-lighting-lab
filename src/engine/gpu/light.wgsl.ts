// The rays, in WGSL: the same traversal, lights, sky and probes as rays/trace.glsl.ts,
// lighting/shade.glsl.ts, lights.ts, sky.glsl.ts and probes.ts. The structure is read
// from storage buffers holding the very bytes the WebGL textures hold, in the layout the
// game uses (engine/rays/format.ts), with its glass, water and land kinds.
import { CELL_WGSL, cellOf, GRID, MAX_DYNAMIC } from "../lighting/lights.js";
import { LAMPS_WGSL } from "../lighting/lamps.js";
import { DOME_WGSL, HIDDEN_WGSL, NIGHT_WGSL, SHADE_WGSL as CLOUDS_WGSL, VEIL_WGSL } from "./sky.wgsl.js";
import { DIM, SPACING } from "../lighting/probes.js";
import { MAX_MOVERS } from "../rays/rayScene.js";
import { FOLK_ROWS } from "./folk.wgsl.js";
import { LIT_RAY } from "./goods.wgsl.js";
import { PLAY_ROWS } from "../../town/folk/play.js";
/** On its way to the sun a ray from a skirt goes by the stiff copy of that skirt and its legs only this near where it starts, in metres. Going by all of it, the sun came through her from the far side and lay in patches on her back. */ const OWN_NEAR = "const OWN_NEAR = 0.15;";

/** Everything a frame's passes share. Only vec4s, so its layout is plain; gpuFrame.ts fills it in this order. */
export const FRAME_WGSL = /* wgsl */ `
struct Frame {
  drawVP: mat4x4f, stillVP: mat4x4f, prevVP: mat4x4f, ways: mat4x4f, // the last turns a place in the picture into a direction (rayAt)
  prevDepthRow: vec4f,
  eye: vec4f,        // xyz, frame number
  size: vec4f,       // drawn width and height, shown width and height
  jitter: vec4f,     // now, last frame
  lens: vec4f,       // near, far, the upscaler's exposure, mip bias
  zenith: vec4f,     // rgb, stars
  horizon: vec4f,    // rgb, the sun's radius
  ground: vec4f,     // rgb, the output's exposure
  keyColour: vec4f,  // rgb, sharpening
  keyDir: vec4f,     // xyz, how far the eye adapts this frame
  topScale: vec4f,   // xyz, how far a bounce ray looks
  topOffset: vec4f,  // xyz, rays a pixel
  flags: vec4f,      // forget the light, forget the picture, mirrors, which buffer to show
  more: vec4f,       // jitter phases, moving lights, tight smoothing, the probes' seed
  low: vec4f,        // bounce rays at a lower rate: this frame's pixel in the block, and the rate (1, 2 or 4)
  air: vec4f,        // wet ground 0 to 1, haze a metre, glow, seconds
  wind: vec4f,       // metres a second, the share of the person's hairs that is drawn
  hair: vec4f,       // the hair's colour
  crop: vec4f,       // the part of the picture the hair is drawn for: corner and size, 0 to 1
  camera: vec4f,     // the picture's finish: evening out of light and dark, contrast, colour, darker corners
  meter: vec4f,      // the eye: the brightness it wants, how far it goes to get it, and the least and most it may multiply by
  // Two people's faces, six rows each: how much of each of sixteen shapes (town/face.ts, SHAPES); where the eyes point and how wide the pupil is; the hair's colour.
  face: array<vec4f, 12>,
  eyes: array<vec4f, 4>, // each eyeball's middle on the body at rest, and its radius
  cloudy: vec4f,     // how old each map of the clouds is, how far between them, how cloudy
  drift: vec4f,      // how far the wind has carried them, and the wind
  clock: vec4f,      // seconds this frame stands for, and the last one; whether somebody was moved by hand; whose hair is out of sight, 1 the first's and 2 the second's
  rain: vec4f,       // how hard it falls, whether the sea lies at nought, how wet each of the two people is
  head: array<mat4x4f, 2>, // carries what is fixed to a head from the body at rest into the world
  probeOrigin: array<vec4f, 3>, // the last of the first: how much of a room by day the eye is in, 0 to 1; of the second: how much under a roof, day or night
  aloft: array<vec4f, 3>, // where the eye was when each map of the clouds was begun; how much of the clouds is drawn as a volume and not from the maps, and how far the eye is inside one; the middles of the two squares of their shade
  shot: vec4f,       // what is in focus: one over how far off it is (0, whatever is in the middle), how wide the lens is open; how much of the held picture shows; how dark
  sea: vec4f,        // how big the waves are, whether there is a sea, how far under it the camera is, and whether to forget what it carried
  seaAt: array<vec4f, 3>, seaWas: array<vec4f, 3>, // the three squares of water round the camera: corner, spacing, how far the sea is drawn; and a frame ago
  ride: mat4x4f, // for whatever the camera goes along with: from where a point of it is to where that point was a frame ago
  craft: vec4f, // how brightly its screens and its cabin's lamps shine; how blue and green a grey sky is, 0 as anywhere; 1: seen from a pilot's own eyes, which read a dial and the sky beyond it by turns: the lens blurs little
  flash: array<vec4f, 4>, // two lights that last a frame or two (gpu/fx.wgsl.ts): where, and how far they reach; how bright, and how soft close to
  optic: array<vec4f, 3>, // a scope's lens (gpu/optic.ts): its middle in the picture, half its width in heights of it; where it looks, now and a frame ago; how much it magnifies, now and then, 0, and whether this is the view through it
  bathers: array<vec4f, 2>, // whoever stands or swims in the water: their middle in the picture, in pixels, and how far round it is theirs, squared; then what it has left on them (sodden)
  dynPos: array<vec4f, ${MAX_DYNAMIC}>, dynDir: array<vec4f, ${MAX_DYNAMIC}>, dynColour: array<vec4f, ${MAX_DYNAMIC}>,
  play: array<vec4f, ${2 * PLAY_ROWS}>, // small pushes in the middle of each of the two faces (town/folk/play.ts)
  folk: array<vec4f, ${2 * FOLK_ROWS}>, // what the skin, eyes and brows of each of the two are changed to, if they are somebody else (town/folk/skin.ts, rows)
};
/** How wet the sea has left somebody at a height on their body at rest: up to as many centimetres as left has whole ones. */
fn sodden(left: f32, y: f32) -> f32 { return select(0.0, smoothstep(-0.02, 0.25, floor(left) * 0.01 - y), left >= 1.0); }
${CELL_WGSL()}`;
export const FRAME_FLOATS = 64 + 77 * 4 + 3 * 4 + 7 * 4 + 5 * 4 + 4 * 4 + 3 * 4 + 2 * 4 + MAX_DYNAMIC * 12 + 2 * PLAY_ROWS * 4 + 2 * FOLK_ROWS * 4;

export const IN_LENS_WGSL = /* wgsl */ `// Inside a scope's lens the picture is larger about where the scope looks. \`onLens\` takes a place in the steady picture, the others one in the drawn picture, which is shaken by part of a pixel.
fn onLens(uv: vec2f) -> bool { let d = (uv - F.optic[0].xy) * vec2f(F.size.z / F.size.w, 1.0); return F.optic[0].z > 0.0 && dot(d, d) < F.optic[0].z * F.optic[0].z; }
fn inLens(uv: vec2f) -> bool { return onLens(uv - F.jitter.xy / F.size.xy); }
`;
export const SURFACE_WGSL = /* wgsl */ `
struct Coat { rough: f32, glow: f32 };
fn encodeSurface(rough: f32, glow: f32) -> f32 { if (glow > 0.004) { return 0.52 + 0.48 * clamp(log2(1.0 + glow * 8.0) / 7.0, 0.0, 1.0); } return clamp(rough, 0.0, 1.0) * 0.48; }
fn decodeSurface(a: f32) -> Coat { if (a > 0.5) { return Coat(1.0, (exp2((a - 0.52) / 0.48 * 7.0) - 1.0) / 8.0); } return Coat(a / 0.48, 0.0); }
fn octFold(v: vec2f) -> vec2f { return (1.0 - abs(v.yx)) * select(vec2f(-1.0), vec2f(1.0), v >= vec2f(0.0)); }
fn octEncode(v: vec3f) -> vec2f { let n = v / (abs(v.x) + abs(v.y) + abs(v.z)); if (n.z >= 0.0) { return n.xy; } return octFold(n.xy); }
/** A metal has its normal written this much to one side: there it reflects in its own colour and has no other. */
const METAL = 3.0;
fn metalAt(e: vec2f) -> bool { return abs(e.x) > 1.5 || e.y < -2.25; }
/** Wet ground faces up, so its second number is near one; written one higher, it is known for what it is: a rough thing under a film of water, whose slopes throw a lamp far toward the eye. */
const WET = 1.0;
fn wetAt(e: vec2f) -> bool { return e.y > 1.5; }
/**
 * Brushed metal: a lamp in it is a line across the grain (gpu/brushed.wgsl.ts), and where the line falls hangs on the normal's lean along the grain,
 * so that number is left as fine as it was. Grain upright (1): the first number is written METAL down, not up. Grain level (2): the first is left alone and the second written this much down.
 */
const GRAIN = 3.5;
fn grainAt(e: vec2f) -> f32 { return select(select(0.0, 2.0, e.y < -2.25), 1.0, e.x < -1.5); }
fn octDecode(e0: vec2f) -> vec3f { let e = vec2f(select(select(e0.x, e0.x - METAL, e0.x > 1.5), e0.x + METAL, e0.x < -1.5), select(select(e0.y, e0.y - WET, e0.y > 1.5), e0.y + GRAIN, e0.y < -2.25)); var n = vec3f(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) { n = vec3f(octFold(n.xy), n.z); } return normalize(n); }
// Depth is kept as the near distance over how far off a thing is: 1 at the lens, nought for the sky, and as fine at ten kilometres as at ten metres. There is no far plane.
fn viewDepthOf(stored: f32) -> f32 { return F.lens.x / max(stored, 1e-9); }
${IN_LENS_WGSL}fn zoomAt(uv: vec2f) -> f32 { return select(1.0, F.optic[2].x, inLens(uv)); }
/** Where this would be with no scope. */
fn plainAt(uv: vec2f) -> vec2f { let c = F.optic[1].xy + F.jitter.xy / F.size.xy; return select(uv, c + (uv - c) / F.optic[2].x, inLens(uv)); }
/** Where something was a frame ago, \`was\` with no scope, for a place that is seen at \`uv\` now. */
fn heldAt(uv: vec2f, was: vec2f) -> vec2f { return select(was, F.optic[1].zw + (was - F.optic[1].zw) * F.optic[2].y, inLens(uv)); }
/** The way through a place in the picture, as long as it takes to go a metre deep. */
fn rayAt(uv: vec2f) -> vec3f { return (F.ways * vec4f(plainAt(uv) * 2.0 - 1.0, 1.0, 0.0)).xyz; }
fn worldAt(uv: vec2f, stored: f32) -> vec3f { return F.eye.xyz + rayAt(uv) * viewDepthOf(stored); }
`;
/** What a lit pane or lamp gives off. Needs \`schedule\`. */
export const EMISSION_WGSL = LAMPS_WGSL + /* wgsl */ `
fn glowRadiance(random: f32, kind: f32) -> vec3f {
  /* A police lamp, as a ray meets it (police/cars.ts). */ if (kind > 0.0098 && kind < 0.0137) { return select(vec3f(9.0, 0.5, 0.27), vec3f(0.6, 2.4, 12.0), random > 0.5); }
  var row = 5; if (kind < 0.2) { row = 0; } else if (kind < 0.4) { row = 1; } else if (kind < 0.6) { row = 2; } else if (kind < 0.8) { row = 3; } else if (kind <= 0.925) { row = 4; }
  if (lampHome(kind)) { row = 7; } else if (lampDay(kind)) { row = 5; }
  let on = textureLoad(schedule, vec2i(i32(random * 255.0 + 0.5), row), 0).r;
  if (row == 4) { if (random < 0.2) { return vec3f(1.5, 0.12, 0.06); } if (random < 0.4) { return vec3f(0.75, 0.375, 0.03); } if (random < 0.6) { return vec3f(0.03, 0.45, 0.18); } return vec3f(0.3, 0.075, 0.03); }
  var c = vec3f(1.0, 0.84, 0.6); var power = 2.5;
  if (row == 0) { c = select(vec3f(1.0, 0.8, 0.56), vec3f(1.0, 0.55, 0.22), fract(random * 13.7) < 0.35); power = 9.0; } else if (row == 3) { power = 5.0; }
  let lamp = lampCode(kind); if (lamp >= 0) { return LAMP_GLOWS[lamp] * on; }
  return c * on * power;
}
fn paneRadiance(random: f32, occupancy: f32) -> vec3f {
  let share = textureLoad(schedule, vec2i(i32(occupancy * 255.0 + 0.5), 6), 0).r; if (random >= share) { return vec3f(0.0); }
  return mix(vec3f(1.0, 0.62, 0.32), vec3f(0.85, 0.9, 1.0), step(0.8, fract(random * 57.3))) * (0.22 + 0.3 * fract(random * 91.7));
}`;
/** The dome as light: needs \`skyMap\` and \`skySamp\` (sky.wgsl.ts). */
export const SKY_WGSL = DOME_WGSL + /* wgsl */ `
fn skyRadiance(d: vec3f) -> vec3f { let c = textureSampleLevel(skyMap, skySamp, domeOf(d), 0.0).rgb; if (d.y < 0.0) { return mix(c, F.ground.rgb, min(1.0, -d.y * 6.0)); } return c; }
fn skyOpen() -> f32 { return textureLoad(skyMap, vec2i(64), 0).a; }`;
/** Air between here and there, by height: haze lies low and is thin a mile up, what makes the sky blue reaches four times as high. Together they are as thick on the ground as they look from a street. Needs SKY_WGSL, NIGHT_WGSL and `airMap`. */
export const AIR_LEFT_WGSL = /* wgsl */ `
fn column(y: f32, up: f32, dist: f32, H: f32) -> f32 { let x = up * dist / H; return exp(-max(y, 0.0) / H) * dist * select((1.0 - exp(-max(x, -40.0))) / x, 1.0 - 0.5 * x, abs(x) < 1e-3); }
/** What is left of a colour after \`dist\` metres, from a height, along a way that climbs \`up\` a metre. */
fn airLeft(y: f32, up: f32, dist: f32) -> vec3f { return exp(-vec3f(0.000129, 0.000151, 0.000182) * mix(1.0, 0.72, smoothstep(150.0, 900.0, y)) /* a day to go flying on */ * column(y, up, dist, 1250.0) - vec3f(0.000006, 0.000014, 0.000033) * column(y, up, dist, 8000.0)); }
`;
export const AIR_WGSL = AIR_LEFT_WGSL + /* wgsl */ `
/** What the air gives of its own in its place: the sky low down on that side, or on all sides when looking straight down. */
fn airGlow(d: vec3f) -> vec3f {
  let l = length(d.xz); let side = d.xz / max(l, 1e-4); var c = skyRadiance(normalize(vec3f(side.x, max(d.y / max(l, 0.2), 0.035), side.y))); if (l < 0.7 && d.y < 0.0) { var all_ = vec3f(0.0); for (var i = 0; i < 4; i++) { let a = f32(i) * 1.5708 + 0.4; all_ += skyRadiance(normalize(vec3f(cos(a), 0.035, sin(a)))) * 0.25; } c = mix(all_, c, smoothstep(0.1, 0.7, l)); }
  c *= vec3f(0.86, 0.93, 1.0); let up = smoothstep(100.0, 350.0, F.eye.y); if (up <= 0.0) { return c; }
  // From high up what is seen through is all the air there is, not what stands in it: the small map has clouds along its edge, and each would hang a dark curtain down to the ground.
  let low = mix(0.035, 0.006, up); var a = textureSampleLevel(airMap, skySamp, domeOf(normalize(vec3f(side.x, low, side.y))), 0.0).rgb; if (l < 0.97) { var all_ = vec3f(0.0); for (var i = 0; i < 4; i++) { let t = f32(i) * 1.5708 + 0.4; all_ += textureSampleLevel(airMap, skySamp, domeOf(normalize(vec3f(cos(t), low, sin(t)))), 0.0).rgb * 0.25; } a = mix(all_, a, smoothstep(0.1, 0.7, l)) * mix(0.62, 1.0, smoothstep(0.35, 0.97, l)); /* Light comes back up from it more weakly than along the edge, where it is lit from behind and below too. */ }
  /* A low sun's red is in the sky's far edge and in front of it. Air near by, down between here and the ground, has less of it, and once the sun is gone lies in the earth's own shade. */ let red = saturate((a.r - a.b) / (a.r + 1e-4) * 1.4 - 0.25) * smoothstep(0.0, 0.22, -d.y); a = mix(a, vec3f(dot(a, vec3f(0.25, 0.55, 0.20))) * vec3f(0.74, 0.72, 0.78), red * 0.8); a *= mix(vec3f(1.0), vec3f(0.16, 0.24, 0.42), smoothstep(0.0, 0.4, F.zenith.w) * smoothstep(0.0, 0.16, -d.y));
  return mix(c, a * mix(1.0, 0.6 + 0.4 * skyOpen(), 1.0 - smoothstep(1000.0, 2600.0, F.eye.y)) + night(vec3f(0.0)), up);
}`;
export const SKY_VIEW_WGSL = NIGHT_WGSL + AIR_WGSL + HIDDEN_WGSL + VEIL_WGSL + /* wgsl */ `
/** Over the grain the march leaves. */
fn soft(t: texture_2d<f32>, uv: vec2f) -> vec4f { let e = 1.0 / vec2f(textureDimensions(t)); return 0.25 * (textureSampleLevel(t, skySamp, uv + e * vec2f(1.3, 0.5), 0.0) + textureSampleLevel(t, skySamp, uv + e * vec2f(-0.5, 1.3), 0.0) + textureSampleLevel(t, skySamp, uv + e * vec2f(-1.3, -0.5), 0.0) + textureSampleLevel(t, skySamp, uv + e * vec2f(0.5, -1.3), 0.0)); }
/** A map of the clouds as the wind, and going somewhere, have left it since it was drawn. */
fn blown(d: vec3f, age: f32, from_: vec3f) -> vec2f { let up = max(1700.0 - F.eye.y, 100.0); let q = d.xz * up / max(d.y, 0.05) + F.eye.xz - from_.xz - F.drift.zw * age; return domeOf(normalize(vec3f(q.x, max(1700.0 - from_.y, 100.0) * max(d.y, 0.0) / max(d.y, 0.05), q.y))); }
fn starHash(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
/** Stars: one here and there in a net laid over the six sides of a cube, round, each its own brightness and a little of its own colour, never narrower than a pixel. */
fn star(d: vec3f) -> vec3f {
  let a = abs(d); var p = d.xyz; var side = 0.0; if (a.y >= a.x && a.y >= a.z) { p = d.yxz; side = 2.0; } else if (a.z > a.x) { p = d.zxy; side = 4.0; } if (p.x < 0.0) { side += 1.0; }
  let q = p.yz / abs(p.x) * 90.0; let cell = floor(q); let h = starHash(vec3f(cell, side)); if (h < 0.972) { return vec3f(0.0); } let more = vec3f(starHash(vec3f(cell, side + 7.0)), starHash(vec3f(cell, side + 13.0)), starHash(vec3f(cell, side + 19.0)));
  let at = (cell + 0.3 + 0.4 * more.xy) / 90.0; let off = length(normalize(vec3f(sign(p.x), at)) - p); let pixel = 1.0 / (F.size.y * 0.5 * length(vec3f(F.drawVP[0][1], F.drawVP[1][1], F.drawVP[2][1]))); let wide = max(0.0008, pixel * 0.8);
  return mix(vec3f(1.0, 0.84, 0.66), vec3f(0.74, 0.86, 1.0), more.z) * (0.03 + 1.0 * pow((h - 0.972) / 0.028, 9.0)) * exp(-off * off / (wide * wide)) * pow(0.0011 / wide, 2.0);
}
fn skyView(d: vec3f, uv: vec2f) -> vec3f {
  /* Past the last of the land and the sea: more of the same, as far as the air lets it be seen. */ if (d.y < -0.002) { let low = skyRadiance(vec3f(d.x, 0.0, d.z)); if (F.eye.y < 60.0) { return low; } let c = haze(F.ground.rgb * vec3f(0.30, 0.42, 0.50), d, F.eye.y / -d.y); let v = veil(uv, 1e6); return mix(low, mix(c, c * v.a + v.rgb, F.aloft[0].w), smoothstep(60.0, 300.0, F.eye.y)); }
  var c = textureSampleLevel(airMap, skySamp, domeOf(d), 0.0).rgb + night(d); let s = dot(d, F.keyDir.xyz); var cloud = vec4f(0.0, 0.0, 0.0, 1.0);
  if (F.cloudy.w > 0.0) { cloud = mix(soft(cloudsA, blown(d, F.cloudy.x, F.aloft[0].xyz)), soft(cloudsB, blown(d, F.cloudy.y, F.aloft[1].xyz)), F.cloudy.z); if (F.aloft[0].w > 0.0) { cloud = mix(cloud, veil(uv, 1e6), F.aloft[0].w); } }
  if (F.keyColour.r > 0.2) { c += min(F.keyColour.rgb * 40.0, vec3f(60.0)) * smoothstep(0.999955, 0.99999, s); }
  else if (s > 0.9998) { // The moon, with its seas; larger than life, as it is on film.
    let X = normalize(cross(F.keyDir.xyz, vec3f(0.0, 1.0, 0.0))); let Y = cross(X, F.keyDir.xyz); let m = vec2f(dot(d, X), dot(d, Y)) / 0.0085; let r = dot(m, m); if (r < 1.0) { let lit = saturate(dot(normalize(vec3f(m, sqrt(1.0 - r))), normalize(vec3f(0.55, 0.2, 0.8)))); let sea = 0.62 + 0.38 * smoothstep(-0.25, 0.35, sin(m.x * 5.1 + sin(m.y * 4.3) * 1.3) * sin(m.y * 4.7 + 1.1 + sin(m.x * 3.7)) + 0.25 * sin(m.x * 13.0 + m.y * 9.0)); c = mix(c, vec3f(0.95, 0.92, 0.84) * lit * sea * 0.8, smoothstep(1.0, 0.94, r)); } }
  if (F.zenith.w > 0.0 && d.y > 0.0) { c += star(d) * F.zenith.w * smoothstep(0.0, 0.2, d.y); }
  return c * cloud.a + cloud.rgb;
}
/** Air between here and there: blue goes first, and what is far takes on the sky behind it. */
fn haze(c: vec3f, d: vec3f, dist: f32) -> vec3f { let left = airLeft(F.eye.y, d.y, max(0.0, dist - 25.0)); return c * left + airGlow(d) * (1.0 - left); }
/** Whatever cloud is in front of a thing. */
fn clouded(c: vec3f, d: vec3f, dist: f32, uv: vec2f) -> vec3f {
  if (F.cloudy.w <= 0.0) { return c; } var o = c; if (F.aloft[0].w > 0.0) { let v = veil(uv, dist); o = mix(c, c * v.a + v.rgb, F.aloft[0].w); }
  let P = F.eye.xyz + d * dist; if (F.aloft[0].w < 1.0 && P.y > 1150.0) { let left = hidden(P, d, dist); let cloud = mix(soft(cloudsA, blown(d, F.cloudy.x, F.aloft[0].xyz)), soft(cloudsB, blown(d, F.cloudy.y, F.aloft[1].xyz)), F.cloudy.z); o = mix(c * left + cloud.rgb / max(1.0 - cloud.a, 0.05) * (1.0 - left), o, F.aloft[0].w); } return o;
}`;

export const RANDOM_WGSL = /* wgsl */ `
var<private> rng: u32;
fn seed(p: vec2u, f: u32) { rng = p.x * 1973u + p.y * 9277u + f * 26699u + 1u; }
fn rnd() -> f32 { rng = rng * 747796405u + 2891336453u; let w = ((rng >> ((rng >> 28u) + 4u)) ^ rng) * 277803737u; return f32((w >> 22u) ^ w) / 4294967296.0; }
fn spread(p: vec2f, f: f32) -> f32 { return fract(52.9829189 * fract(dot(p + 5.588238 * (f % 64.0), vec2f(0.06711056, 0.00583715)))); }
fn basisOf(n: vec3f) -> mat3x3f { let s = select(-1.0, 1.0, n.z >= 0.0); let a = -1.0 / (s + n.z); let b = n.x * n.y * a; return mat3x3f(vec3f(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3f(b, s + n.y * n.y * a, -n.y), n); }
fn cosineDir(n: vec3f, u: vec2f) -> vec3f { let r = sqrt(u.x); let p = 6.2831853 * u.y; return basisOf(n) * vec3f(r * cos(p), r * sin(p), sqrt(max(0.0, 1.0 - u.x))); }
fn coneDir(d: vec3f, u: vec2f, radius: f32) -> vec3f { let r = sqrt(u.x) * radius; let p = 6.2831853 * u.y; return normalize(d + basisOf(d) * vec3f(r * cos(p), r * sin(p), 0.0)); }`;

/**
 * Whether a ray goes through a card of a crown's leaves. A card is a spray, full in its middle and ragged at its edge, as full as the drawn one
 * (town/details.ts); its cells are bent, or the shade on the ground is of little squares. data: 1 a card as drawn, 2 one that stands for five
 * (town/leaves.ts), bigger and so with fewer holes. (0 is a strand of hair.)
 */
const HOLES = "fn leafHole(uv: vec2f, at: u32, data: u32) -> bool { let s = f32(at % 1024u); let w = uv + 0.05 * sin(uv.yx * vec2f(21.0, 17.0) + s); let q = w - 0.5; let r = dot(q, q); if (r > 0.22) { return true; } let few = data == 2u; return fract(sin(dot(floor(w * select(8.0, 13.0, few)), vec2f(12.9898, 78.233)) + s) * 43758.5453) < select(0.36, 0.10, few) + 2.1 * r; }";
/** Two copies of one loop: a shadow ray stops at the first thing it meets and so carries nothing about what it met. */
const loop = (any: boolean, steps: number): string => /* wgsl */ `
fn ${any ? "transmitted" : "trace"}(origin: vec3f, dir: vec3f, tmax: f32) -> ${any ? "vec3f" : "Hit"} {
  var sp = 0; var base = -1;
  let topO = origin * F.topScale.xyz + F.topOffset.xyz; let topI = safeInverse(dir * F.topScale.xyz);
  var o = topO; var inv = topI; var d = dir; var cur = 0u; var best = tmax;
  ${any ? "var through = vec3f(1.0); var past = 0.0;" : "var found = false; var bestTri = vec3u(0u); var bestInst = 0u; var inst = 0u; var normal = vec3f(0.0);"}
  for (var i = 0; i < ${steps}; i++) {
    var pop = true;
    if ((cur & LEAF) != 0u) {
      let first = cur & 0x03ffffffu; let count = (cur >> 26u) & 31u;
      if (base < 0 && count > 0u) {
        // Into an instance: move the ray, not the geometry.
        let at = first * 4u; ${any ? "past = select(0.0, OWN_NEAR, leave > 0.0 && instances[at + 3u].z == leave);" : "if (leave > 0.0 && instances[at + 3u].z == leave) { if (sp == 0) { break; } sp--; cur = stack[sp]; continue; }"} let r0 = instances[at]; let r1 = instances[at + 1u]; let r2 = instances[at + 2u]; let w = vec4f(origin, 1.0);
        o = vec3f(dot(r0, w), dot(r1, w), dot(r2, w)); d = vec3f(dot(r0.xyz, dir), dot(r1.xyz, dir), dot(r2.xyz, dir)); inv = safeInverse(d);
        ${any ? "" : "inst = at;"} base = sp; cur = u32(instances[at + 3u].x); continue;
      }
      for (var k = 0u; k < count; k++) {
        let at = first + k * 3u; let A = tris[at]; let B = tris[at + 1u]; let C = tris[at + 2u];
        let a = corner(A); let e1 = corner(B) - a; let e2 = corner(C) - a; let p = cross(d, e2); let det = dot(e1, p); if (det == 0.0) { continue; }
        let f = 1.0 / det; let s = o - a; let u = dot(s, p) * f; if (u < 0.0 || u > 1.0) { continue; }
        let q = cross(s, e1); let v = dot(d, q) * f; if (v < 0.0 || u + v > 1.0) { continue; }
        let t = dot(e2, q) * f; if (t <= ${any ? "past" : "0.0"} || t >= best) { continue; }
        // Leaf cards: holes in a fixed pattern on each card, so light comes through in flecks.
        let kind = (B.y >> 16u) & 7u;
        if (kind == 1u) { if ((C.y >> 16u) == 0u) { if (fract(sin(dot(floor(vec2f(u, v) * 7.0), vec2f(12.9898, 78.233)) + f32(at & 1023u)) * 43758.5453) < 0.42) { continue; } } else if (leafHole(vec2f(u, v), at, C.y >> 16u)) { continue; } }
        // The game's other kinds: land is met from above only; light crosses glass (dimmed) and water.
        if (kind >= 5u) { if (kind == 7u) { if (det < 0.0) { continue; } } else { ${any ? "if (kind == 5u) { through *= unpack565(A.y >> 16u); }" : ""} continue; } }
        ${any ? "return vec3f(0.0);" : "best = t; found = true; bestTri = vec3u(A.y >> 16u, B.y >> 16u, C.y >> 16u); bestInst = inst; normal = cross(e1, e2);"}
      }
    } else {
      let L = nodes[cur * 2u]; let R = nodes[cur * 2u + 1u]; let tl = boxEntry(L, o, inv, best); let tr = boxEntry(R, o, inv, best);
      if (tl < 1e30 && tr < 1e30) { let nearLeft = tl <= tr; if (sp < 63) { stack[sp] = select(L.w, R.w, nearLeft); sp++; } cur = select(R.w, L.w, nearLeft); pop = false; }
      else if (tl < 1e30) { cur = L.w; pop = false; } else if (tr < 1e30) { cur = R.w; pop = false; }
    }
    if (pop) { if (sp == base) { base = -1; o = topO; inv = topI; d = dir; } if (sp == 0) { break; } sp--; cur = stack[sp]; }
  }
  ${any ? "return through;" : `
  if (!found) { return Hit(tmax, vec3f(0.0), vec3f(0.0), 0u, 0u, false); }
  let M = mat3x3f(instances[bestInst].xyz, instances[bestInst + 1u].xyz, instances[bestInst + 2u].xyz); // rows as columns: the transpose, which is what carries a normal back
  let n = normalize(M * normal); let kind = bestTri.y & 7u;
  open_ = select(1.0, 0.12, dot(n, dir) > 0.0 && instances[bestInst + 3u].z > 0.0); loose_ = bestInst < MOVING; back_ = dot(n, dir) > 0.0; return Hit(best, select(n, -n, dot(n, dir) > 0.0), unpack565(select(bestTri.x, u32(instances[bestInst + 3u].y), kind == 4u)), kind, bestTri.z, true);`}
}`;
/** Needs \`nodes\`, \`tris\`, \`instances\`. Between marks, so that a card which gets this wrong can be given the plain one instead (gpu/device.ts). */
export const traceWgsl = (steps = 384): string => /* wgsl */ `//<trace ${steps}>
const LEAF = 0x80000000u;
${HOLES}
const MOVING = ${MAX_MOVERS * 4}u; struct Hit { t: f32, normal: vec3f, albedo: vec3f, kind: u32, data: u32, found: bool };
fn safeInverse(d: vec3f) -> vec3f { return select(vec3f(1.0), vec3f(-1.0), d < vec3f(0.0)) / max(abs(d), vec3f(1e-7)); }
fn unpack565(c: u32) -> vec3f { let v = vec3f(f32((c >> 11u) & 31u) / 31.0, f32((c >> 5u) & 63u) / 63.0, f32(c & 31u) / 31.0); return v * v; }
fn corner(v: vec2u) -> vec3f { return vec3f(f32(v.x & 0xffffu), f32(v.x >> 16u), f32(v.y & 0xffffu)); }
fn boxEntry(n: vec4u, o: vec3f, inv: vec3f, tmax: f32) -> f32 {
  let lo = (vec3f(n.xyz & vec3u(0xffffu)) - o) * inv; let hi = (vec3f(n.xyz >> vec3u(16u)) - o) * inv; let a = min(lo, hi); let b = max(lo, hi);
  let t0 = max(max(a.x, a.y), max(a.z, 0.0)); let t1 = min(min(b.x, b.y), min(b.z, tmax)); return select(1e30, t0, t0 <= t1);
}
/** Whose skirt this pixel is, or 0. The rays' stiff copy of a skirt, and the legs in it, say nothing true about light on the real one, which swings away from them. */
var<private> leave: f32 = 0.0; ${OWN_NEAR}
/** How open to the air what the last ray hit is: the lining of a skirt has the skirt round it, which no probe is near enough to know. */ var<private> open_: f32 = 1.0; /** Whether it was met from inside. */ var<private> back_: bool = false; /** Whether it is something that moves, and no part of the ground. */ var<private> loose_: bool = false;
// One stack for every ray, outside the functions: a local one would be cleared for each ray fired.
var<private> stack: array<u32, 64>;
${loop(false, steps)}
${loop(true, steps)}
//</trace>`;
/**
 * The same walk, spelled out for drivers that lose their way in the one above: one branch taken a step, no jumping out of
 * the middle of a loop, no numbers standing for "missed", and whole numbers taken apart one at a time.
 */
export const plainTraceWgsl = (steps: number): string => /* wgsl */ `
const LEAF = 0x80000000u;
${HOLES}
const MOVING = ${MAX_MOVERS * 4}u; struct Hit { t: f32, normal: vec3f, albedo: vec3f, kind: u32, data: u32, found: bool };
fn unpack565(c: u32) -> vec3f { let v = vec3f(f32((c / 2048u) % 32u) / 31.0, f32((c / 32u) % 64u) / 63.0, f32(c % 32u) / 31.0); return v * v; }
fn corner(v: vec2u) -> vec3f { return vec3f(f32(v.x % 65536u), f32(v.x / 65536u), f32(v.y % 65536u)); }
fn over(d: f32) -> f32 { if (abs(d) < 1e-7) { if (d < 0.0) { return -1e7; } return 1e7; } return 1.0 / d; }
fn safeInverse(d: vec3f) -> vec3f { return vec3f(over(d.x), over(d.y), over(d.z)); }
/** Where a ray goes into a box and where it comes out: missed if out comes before in. */
fn span(n: vec4u, o: vec3f, inv: vec3f, tmax: f32) -> vec2f {
  let ax = (f32(n.x % 65536u) - o.x) * inv.x; let bx = (f32(n.x / 65536u) - o.x) * inv.x; let ay = (f32(n.y % 65536u) - o.y) * inv.y; let by = (f32(n.y / 65536u) - o.y) * inv.y; let az = (f32(n.z % 65536u) - o.z) * inv.z; let bz = (f32(n.z / 65536u) - o.z) * inv.z;
  var into = max(min(ax, bx), 0.0); into = max(into, min(ay, by)); into = max(into, min(az, bz)); var out = min(max(ax, bx), tmax); out = min(out, max(ay, by)); out = min(out, max(az, bz)); return vec2f(into, out);
}
/** Where along the ray a triangle is, and where on it; the first is negative if it is missed. */
fn meets(at: u32, o: vec3f, d: vec3f) -> vec4f {
  let a = corner(tris[at]); let e1 = corner(tris[at + 1u]) - a; let e2 = corner(tris[at + 2u]) - a; let p = cross(d, e2); let det = dot(e1, p); var r = vec4f(-1.0, 0.0, 0.0, det);
  if (abs(det) > 0.0) { let f = 1.0 / det; let s = o - a; let u = dot(s, p) * f; let q = cross(s, e1); let v = dot(d, q) * f; if (u >= 0.0 && v >= 0.0 && u + v <= 1.0) { r = vec4f(dot(e2, q) * f, u, v, det); } } return r;
}
var<private> leave: f32 = 0.0; ${OWN_NEAR}
/** How open to the air what the last ray hit is: the lining of a skirt has the skirt round it, which no probe is near enough to know. */ var<private> open_: f32 = 1.0; /** Whether it was met from inside. */ var<private> back_: bool = false; /** Whether it is something that moves, and no part of the ground. */ var<private> loose_: bool = false;
var<private> stack: array<u32, 64>;
var<private> wStep: u32; var<private> wInto: u32; var<private> wLeaf: u32; var<private> wTest: u32;
struct Walk { t: f32, found: bool, tri: u32, inst: u32, through: vec3f };
fn walk(origin: vec3f, dir: vec3f, tmax: f32, any: bool) -> Walk {
  let topO = origin * F.topScale.xyz + F.topOffset.xyz; let topI = safeInverse(dir * F.topScale.xyz); var o = topO; var inv = topI; var d = dir; var cur = 0u; var sp = 0; var base = -1; var inst = 0u; var past = 0.0; var going = true; var w = Walk(tmax, false, 0u, 0u, vec3f(1.0)); wStep = 0u; wInto = 0u; wLeaf = 0u; wTest = 0u;
  for (var i = 0; i < ${steps} && going; i++) {
    wStep += 1u; var pop = false; let leaf = cur >= LEAF; let count = (cur / 67108864u) % 32u; let first = cur % 67108864u;
    if (leaf && base < 0 && count > 0u) {
      inst = first * 4u; let r0 = instances[inst]; let r1 = instances[inst + 1u]; let r2 = instances[inst + 2u]; let r3 = instances[inst + 3u]; wInto += 1u; let mine = leave > 0.0 && r3.z == leave; past = 0.0; if (mine) { past = OWN_NEAR; } if (mine && !any) { pop = true; } else {
      o = vec3f(dot(r0.xyz, origin) + r0.w, dot(r1.xyz, origin) + r1.w, dot(r2.xyz, origin) + r2.w); d = vec3f(dot(r0.xyz, dir), dot(r1.xyz, dir), dot(r2.xyz, dir)); inv = safeInverse(d); base = sp; cur = u32(r3.x); }
    } else if (leaf) {
      wLeaf += 1u; for (var k = 0u; k < count; k++) { if (going) {
        let at = first + k * 3u; let m = meets(at, o, d); wTest += 1u;
        if (m.x > past && m.x < w.t) {
          let kind = (tris[at + 1u].y / 65536u) % 8u; var solid = true;
          if (kind == 1u) { let data = tris[at + 2u].y / 65536u; if (data == 0u) { solid = fract(sin(dot(floor(m.yz * 7.0), vec2f(12.9898, 78.233)) + f32(at % 1024u)) * 43758.5453) >= 0.42; } else { solid = !leafHole(m.yz, at, data); } }
          if (kind == 7u) { solid = m.w >= 0.0; }
          if (kind == 5u) { solid = false; if (any) { w.through *= unpack565(tris[at].y / 65536u); } }
          if (kind == 6u) { solid = false; }
          if (solid) { w.found = true; w.tri = at; w.inst = inst; if (any) { going = false; } else { w.t = m.x; } }
        }
      } }
      pop = true;
    } else {
      let L = nodes[cur * 2u]; let R = nodes[cur * 2u + 1u]; let a = span(L, o, inv, w.t); let b = span(R, o, inv, w.t); let inL = a.x <= a.y; let inR = b.x <= b.y;
      if (inL && inR) { if (a.x <= b.x) { if (sp < 63) { stack[sp] = R.w; sp += 1; } cur = L.w; } else { if (sp < 63) { stack[sp] = L.w; sp += 1; } cur = R.w; } }
      else if (inL) { cur = L.w; } else if (inR) { cur = R.w; } else { pop = true; }
    }
    if (pop && going) { if (sp == base) { base = -1; o = topO; inv = topI; d = dir; } if (sp == 0) { going = false; } else { sp -= 1; cur = stack[sp]; } }
  }
  return w;
}
fn transmitted(origin: vec3f, dir: vec3f, tmax: f32) -> vec3f { let w = walk(origin, dir, tmax, true); if (w.found) { return vec3f(0.0); } return w.through; }
fn trace(origin: vec3f, dir: vec3f, tmax: f32) -> Hit {
  let w = walk(origin, dir, tmax, false); if (!w.found) { return Hit(tmax, vec3f(0.0), vec3f(0.0), 0u, 0u, false); }
  let A = tris[w.tri]; let B = tris[w.tri + 1u]; let C = tris[w.tri + 2u]; let a = corner(A); let c = cross(corner(B) - a, corner(C) - a); let r0 = instances[w.inst].xyz; let r1 = instances[w.inst + 1u].xyz; let r2 = instances[w.inst + 2u].xyz; var n = normalize(r0 * c.x + r1 * c.y + r2 * c.z); loose_ = w.inst < MOVING; open_ = 1.0; back_ = dot(n, dir) > 0.0; if (back_) { n = -n; if (instances[w.inst + 3u].z > 0.0) { open_ = 0.12; } }
  let kind = (B.y / 65536u) % 8u; var colour = A.y / 65536u; if (kind == 4u) { colour = u32(instances[w.inst + 3u].y); } return Hit(w.t, n, unpack565(colour), kind, C.y / 65536u, true);
}
`;

const X = DIM[0], Y = DIM[1], Z = DIM[2];
/** Needs \`probes\` (half floats, five texels a probe) and the sky. */
export const PROBES_WGSL = /* wgsl */ `
const PDIM = vec3i(${X}, ${Y}, ${Z});
fn probeSlot(g: vec3i, ring: i32) -> u32 { let m = ((g % PDIM) + PDIM) % PDIM; return u32(((ring * PDIM.z + m.z) * PDIM.y + m.y) * PDIM.x + m.x) * 5u; }
fn probeSpacing(r: i32) -> f32 { if (r == 0) { return ${SPACING[0]}.0; } if (r == 1) { return ${SPACING[1]}.0; } return ${SPACING[2]}.0; }
fn halves(v: vec2u) -> vec4f { return vec4f(unpack2x16float(v.x), unpack2x16float(v.y)); }
fn probeRing(P: vec3f) -> i32 {
  for (var r = 0; r < ${SPACING.length}; r++) { let g = P / probeSpacing(r) - F.probeOrigin[r].xyz; if (all(g > vec3f(0.6)) && all(g < vec3f(PDIM) - 1.6)) { return r; } }
  return -1;
}
fn probeLight(P: vec3f, n: vec3f, lobe: f32) -> vec3f {
  let first = probeRing(P); if (first < 0) { return skyRadiance(normalize(n + vec3f(0.0, 0.6, 0.0))) * 0.6; }
  // A grid with nothing to say here (its points not yet traced) leaves it to the next wider one.
  for (var ring = first; ring < ${SPACING.length}; ring++) {
  let s = probeSpacing(ring); let g = P / s; let b = vec3i(floor(g)); let f = g - vec3f(b); var sum = vec3f(0.0); var total = 0.0;
  for (var i = 0; i < 8; i++) {
    let o = vec3i(i & 1, (i >> 1u) & 1, i >> 2u); let c = b + o; let at = probeSlot(c, ring); let c0 = halves(probes[at]); if (c0.a < 0.02) { continue; }
    let w3 = mix(1.0 - f, f, vec3f(o)); var w = w3.x * w3.y * w3.z * c0.a;
    // What the probe can see: past the distance it usually sees that way, P is behind a wall from it.
    let to = P - vec3f(c) * s; let d = length(to); let r = halves(probes[at + 4u]); let sees = max(0.15 * s, r.x + dot(r.yzw, to / max(d, 1e-3)));
    w *= max(0.002, 1.0 - smoothstep(0.8, 1.6, d / sees)); w *= 0.2 + max(0.0, -dot(to, n) / max(d, 1e-3) + 0.4);
    let L = c0.rgb + lobe * vec3f(dot(halves(probes[at + 1u]).xyz, n), dot(halves(probes[at + 2u]).xyz, n), dot(halves(probes[at + 3u]).xyz, n));
    sum += max(L, vec3f(0.0)) * w; total += w;
  }
  if (total > 1e-5) { return sum / total; } }
  return vec3f(0.0);
}
/** The same for air, which faces no way: probeLight(P, up, 0), without reading what only a surface asks for. */
fn probeAir(P: vec3f) -> vec3f {
  let first = probeRing(P); if (first < 0) { return skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.6; }
  // A grid with nothing to say here (its points not yet traced) leaves it to the next wider one.
  for (var ring = first; ring < ${SPACING.length}; ring++) {
  let s = probeSpacing(ring); let g = P / s; let b = vec3i(floor(g)); let f = g - vec3f(b); var sum = vec3f(0.0); var total = 0.0;
  for (var i = 0; i < 8; i++) {
    let o = vec3i(i & 1, (i >> 1u) & 1, i >> 2u); let c = b + o; let at = probeSlot(c, ring); let c0 = halves(probes[at]); if (c0.a < 0.02) { continue; }
    let w3 = mix(1.0 - f, f, vec3f(o)); let to = P - vec3f(c) * s; let d = length(to); let r = halves(probes[at + 4u]); let sees = max(0.15 * s, r.x + dot(r.yzw, to / max(d, 1e-3)));
    let w = w3.x * w3.y * w3.z * c0.a * max(0.002, 1.0 - smoothstep(0.8, 1.6, d / sees)) * (0.2 + max(0.0, 0.4 - to.y / max(d, 1e-3))); sum += max(c0.rgb, vec3f(0.0)) * w; total += w;
  }
  if (total > 1e-5) { return sum / total; } }
  return vec3f(0.0);
}`;
/** Needs \`lightTable\` and \`lightGrid\`. */
export const LIGHTS_WGSL = /* wgsl */ `
struct Lamp { e: vec3f, at: vec3f };
// Air and hair face no one way: asked for with no normal, they are lit from anywhere.
fn facing(N: vec3f, l: vec3f) -> f32 { return select(max(0.0, dot(N, l)), 1.0, dot(N, N) == 0.0); }
struct Pick { ok: bool, e: vec3f, at: vec3f };
fn lampAt(i: u32, P: vec3f, N: vec3f) -> Lamp {
  let b = i * 3u; let c = lightTable[b + 1u]; if (c.r <= 0.0) { return Lamp(vec3f(0.0), vec3f(0.0)); }
  let p = lightTable[b]; let n = lightTable[b + 2u]; let d = p.xyz - P; let r2 = dot(d, d); let l = d / sqrt(r2); let q = r2 / (p.w * p.w);
  let w = clamp(1.0 - q * q, 0.0, 1.0); let down = max(0.0, -dot(l, n.xyz)); let shape = select(0.35 + 0.65 * down, 0.06 + 0.94 * down, n.w > 0.5);
  return Lamp(c.rgb * shape * facing(N, l) * w * w / (r2 + 0.25), p.xyz);
}
/** How soft a beam's edge is: a searchlight is narrower than the edge of any other lamp, and has its own. */
fn beamEdge(cone: f32) -> f32 { return select(0.12, (1.0 - cone) * 0.6, cone > 0.98); }
fn beamAt(i: i32, P: vec3f, N: vec3f) -> Lamp {
  let p = F.dynPos[i]; let a = F.dynDir[i]; let d = p.xyz - P; let r2 = dot(d, d); let c = -dot(d, a.xyz);
  // Most of a street is beyond a beam or beside it: known without a root or anything after it.
  if (r2 >= p.w * p.w || (a.w > 0.0 && (c <= 0.0 || c * c <= a.w * a.w * r2))) { return Lamp(vec3f(0.0), vec3f(0.0)); }
  let l = d / sqrt(r2); let q = r2 / (p.w * p.w); let w = clamp(1.0 - q * q, 0.0, 1.0);
  return Lamp(F.dynColour[i].rgb * smoothstep(a.w, a.w + beamEdge(a.w), -dot(l, a.xyz)) * facing(N, l) * w * w / (r2 + 1.0), p.xyz);
}
// Choose one of the lights that reach P, in proportion to what each would give. The answer already carries 1/probability.
fn pickLamp(P: vec3f, N: vec3f, u: f32) -> Pick {
  let c = ${cellOf("P")};
  var xi = u; var total = 0.0; var pick = vec3f(0.0); var L = vec3f(0.0);
  if (all(c >= vec3i(0)) && all(c < vec3i(${GRID.join(", ")}))) {
    let b = u32((c.z * ${GRID[1]} + c.y) * ${GRID[0]} + c.x) * 3u;
    for (var k = 0u; k < 12u; k++) {
      let pair = lightGrid[b + (k >> 2u)]; let id = (select(pair.y, pair.x, (k & 2u) == 0u) >> ((k & 1u) * 16u)) & 0xffffu; if (id == 65535u) { break; }
      let l = lampAt(id, P, N); let w = dot(l.e, vec3f(0.33)); if (w <= 0.0) { continue; }
      total += w; let r = w / total; if (xi < r) { pick = l.e / w; L = l.at; xi /= r; } else { xi = (xi - r) / (1.0 - r); }
    }
  }
  for (var i = 0; i < i32(F.more.y); i++) {
    let l = beamAt(i, P, N); let w = dot(l.e, vec3f(0.33)); if (w <= 0.0) { continue; }
    total += w; let r = w / total; if (xi < r) { pick = l.e / w; L = l.at; xi /= r; } else { xi = (xi - r) / (1.0 - r); }
  }
  return Pick(total > 2e-4, pick * total, L);
}`;
export const SHADE_WGSL = /* wgsl */ `
fn emissionOf(h: Hit) -> vec3f { let a = f32(h.data >> 8u) / 255.0; let b = f32(h.data & 255u) / 255.0; if (h.kind == 2u) { return glowRadiance(a, b); } if (h.kind == 3u) { return paneRadiance(a, b); } ${LIT_RAY} if (h.kind == 0u && h.data > 7u) { return select(vec3f(0.13, 0.19, 0.23) /* a screen is mostly black: this is its average */ * F.craft.x, vec3f(1.0, 0.86, 0.66) * F.craft.y, h.data == 9u); } return vec3f(0.0); }
/** Inside something: what the light there is no probe is near enough to know (7: a lining or a seat, 8: a screen, 9: a cabin's lamp; craft/build.ts). */
fn indoors(h: Hit) -> bool { return h.kind == 0u && h.data > 6u; }
fn keyLight(P: vec3f, N: vec3f, u: vec2f, reach: f32) -> vec3f {
  if (dot(N, F.keyDir.xyz) <= 0.0 || F.keyDir.y < -0.02 || F.keyColour.r + F.keyColour.b < 1e-4) { return vec3f(0.0); }
  let d = coneDir(F.keyDir.xyz, u, F.horizon.w); let k = F.keyColour.rgb * max(0.0, dot(N, d)) * select(cloudOver(P), skyOpen(), reach == 300.0 /* a probe remembers for minutes: give it the day's share, not this moment's */);
  /* Under a closed sky there is nothing left to ask a ray about. */ if (k.r + k.b < 1e-4) { return vec3f(0.0); } return k * transmitted(P, d, reach);
}
fn lampLight(P: vec3f, N: vec3f, u: vec3f) -> vec3f {
  let l = pickLamp(P, N, u.x); if (!l.ok) { return vec3f(0.0); }
  let to = l.at - P + (vec3f(u.y, u.z, fract(u.y * 7.0 + u.z)) - 0.5) * vec3f(0.3, 0.05, 0.3); let r = length(to);
  if (r < 0.35) { return l.e; } return l.e * transmitted(P, to / r, r - 0.3);
}`;
/** All of it, for any pass that fires rays. */
export const RAYS_WGSL = (steps?: number): string => [RANDOM_WGSL, traceWgsl(steps), EMISSION_WGSL, LIGHTS_WGSL, SKY_WGSL, CLOUDS_WGSL, SHADE_WGSL, PROBES_WGSL].join("\n");
