// Smoke that fills a place: how much of it there is in each cell of a box of air, worked on by the card every frame. It spreads
// from where it is thick, is carried by the wind and by whatever goes through it, and stops at walls, because each cell knows from
// rays which of its six sides are open. Then sunlight and sky are let down through it, and fx.wgsl.ts walks the eye through it.
import { RAYS_WGSL } from "./light.wgsl.js";
export const [WIDE, HIGH] = [64, 32], CELL = 0.22, CLOUDS = 2, PUSHES = 8, CELLS = WIDE * HIGH * WIDE;
/** How much a metre of it takes from what is behind, for each measure of it in a cell. */ export const THICK = 2.1;
export const BOX_WGSL = /* wgsl */ `
struct Box { corner: vec4f /* xyz, seconds this frame */, spring: vec4f /* where it comes out, and how much a second */, wind: vec4f /* and how fast it goes thin */, turn: vec4f /* frame, how many push, its clock, whether to begin afresh */, jet: vec4f, push: array<vec4f, ${PUSHES * 2}> };`;
const GRID = /* wgsl */ `
const D = vec3i(${WIDE}, ${HIGH}, ${WIDE}); const H = ${CELL};
fn cellAt(c: vec3i) -> u32 { return u32((c.z * D.y + c.y) * D.x + c.x); }
fn within(c: vec3i) -> bool { return all(c >= vec3i(0)) && all(c < D); }
fn middle(c: vec3i) -> vec3f { return NOW.corner.xyz + (vec3f(c) + 0.5) * H; }
const SIDES = array<vec3i, 6>(vec3i(1, 0, 0), vec3i(-1, 0, 0), vec3i(0, 1, 0), vec3i(0, -1, 0), vec3i(0, 0, 1), vec3i(0, 0, -1));
`;
/** Which sides of a cell are open, and whether the sun gets to it past the town: all of them when it begins, one in sixteen a frame after, for doors and cars and people move. */
export const WALLS = GRID + RAYS_WGSL(128) + /* wgsl */ `
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id); let i = cellAt(c); if (NOW.turn.w < 0.5 && (i * 7u + id.y * 3u + id.z * 5u + u32(NOW.turn.x)) % 16u != 0u) { return; } let P = middle(c); var bits = 0u; let sides = SIDES;
  for (var k = 0u; k < 6u; k++) { if (min3(transmitted(P, vec3f(sides[k]), H)) > 0.97) { bits |= 1u << k; } }
  var sun = 1.0; if (F.keyDir.y > -0.02) { sun = min3(transmitted(P, F.keyDir.xyz, 3000.0)); } walls[i] = bits | (u32(saturate(sun) * 255.0) << 8u);
}
fn min3(v: vec3f) -> f32 { return min(v.x, min(v.y, v.z)); }`;
export const FLOW = GRID + /* wgsl */ `
fn at(c: vec3i) -> f32 { if (!within(c)) { return 0.0; } return was[cellAt(c)]; }
/** Round and round in every direction and never piling up anywhere. */
fn eddy(p: vec3f) -> vec3f { return vec3f(sin(p.z) + cos(p.y), sin(p.x) + cos(p.z), sin(p.y) + cos(p.x)); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id); let i = cellAt(c); if (NOW.turn.w > 0.5) { now[i] = 0.0; return; } let dt = NOW.corner.w; let P = middle(c); let open = walls[i]; let t = NOW.turn.z; let me = was[i];
  var u = eddy(P * 0.85 + vec3f(t * 0.21, -t * 0.13, t * 0.17)) * 0.16 + eddy(P.zxy * 2.1 + vec3f(-t * 0.4, t * 0.31, t * 0.23)) * 0.11 + NOW.wind.xyz; let out_ = P - NOW.spring.xyz; if (NOW.spring.w > 0.0) { let r2 = dot(out_, out_); u += NOW.jet.xyz * exp(-r2 / 0.5) + out_ / sqrt(r2 + 0.02) * vec3f(1.5, 0.8, 1.5) * exp(-r2 / 7.0) * saturate(NOW.spring.w / 40.0); /* What comes out makes room for itself. */ }
  for (var k = 0; k < i32(NOW.turn.y); k++) {
    let a = NOW.push[k * 2]; let v = NOW.push[k * 2 + 1]; var d = P - a.xyz; if (v.w < 0.0) { let w = normalize(v.xyz); d -= w * clamp(dot(d, w), 0.0, length(v.xyz)); let r = length(d); u += d / max(r, 0.02) * exp(-r * r / (a.w * a.w)) * -v.w; continue; } // A round's way: aside from the line of it.
    // What goes through takes some along, and pushes the rest out of its way; behind it the two sides roll in.
    let q = dot(d, d) / (a.w * a.w); let w = exp(-q); u += v.xyz * w * 0.8 + d / a.w * (v.w + 0.35 * length(v.xyz)) * w * select(0.6, 1.0, v.w > 0.0); }
  let most = 0.92 * H / max(dt, 1e-4); let l = length(u); if (l > most) { u *= most / l; } let shut = vec3<bool>((open & select(1u, 2u, u.x > 0.0)) == 0u, (open & select(4u, 8u, u.y > 0.0)) == 0u, (open & select(16u, 32u, u.z > 0.0)) == 0u); u = select(u, vec3f(0.0), shut);
  let b = vec3f(c) - u * dt / H; let j = vec3i(floor(b)); let f = b - floor(b); var d = mix(mix(mix(at(j), at(j + vec3i(1, 0, 0)), f.x), mix(at(j + vec3i(0, 1, 0)), at(j + vec3i(1, 1, 0)), f.x), f.y), mix(mix(at(j + vec3i(0, 0, 1)), at(j + vec3i(1, 0, 1)), f.x), mix(at(j + vec3i(0, 1, 1)), at(j + vec3i(1, 1, 1)), f.x), f.y), f.z);
  let sides = SIDES; let step_ = min(dt * 60.0, 1.2); var flow = 0.0; for (var k = 0u; k < 6u; k++) { if ((open & (1u << k)) == 0u) { continue; } let n = at(c + sides[k]); flow += (n - me) * mix(0.004, 0.135, smoothstep(0.35, 1.5, max(n, me))) * select(1.0, 0.62, k == 2u || k == 3u); }
  d += flow * step_; d += NOW.spring.w * dt * exp(-dot(out_, out_) / 0.12); d *= exp(-NOW.wind.w * dt); now[i] = clamp(d, 0.0, 12.0);
}`;
/** Down through it from the sun, and from straight above, a few steps each. What is scattered on goes deeper than what is not, so it is never quite black inside. */
export const LIT = GRID + /* wgsl */ `
fn at(p: vec3f) -> f32 { let c = vec3i(floor(p)); if (!within(c)) { return 0.0; } return now[cellAt(c)]; }
fn through(p: vec3f, d: vec3f, first: f32) -> f32 { var s = 0.0; var go = first; var gone = 0.0; for (var k = 0; k < 9; k++) { s += at(p + d * (gone + go * 0.5)) * go; gone += go; go *= 1.25; } let e = s * H * ${THICK}; return max(exp(-e), 0.42 * exp(-e * 0.22)); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let c = vec3i(id); let i = cellAt(c); let p = vec3f(c) + 0.5; let d = now[i]; let sun = through(p, F.keyDir.xyz, 1.0) * f32((walls[i] >> 8u) & 255u) / 255.0; textureStore(oSmoke, id, vec4f(sqrt(d / 12.0), sun, through(p, vec3f(0.0, 1.0, 0.0), 1.0), 1.0));
}`;
/** For the shader that draws it: what the eye gets along a way through one of the boxes. */
export const SEEN_WGSL = /* wgsl */ `
fn smoked(which: i32, q: vec3f) -> vec4f { if (which == 0) { return textureSampleLevel(smokeA, linear, q, 0.0); } return textureSampleLevel(smokeB, linear, q, 0.0); }
fn volume(here: vec2f, corner: vec3f, which: i32, clock: f32, amb: vec3f, sun: vec3f) -> vec4f {
  let way = rayAt(here); let long = length(way); let d = way / long; let inv = 1.0 / select(d, vec3f(1e-6), abs(d) < vec3f(1e-6)); let size = vec3f(${(WIDE * CELL).toFixed(3)}, ${(HIGH * CELL).toFixed(3)}, ${(WIDE * CELL).toFixed(3)}); let a = (corner - F.eye.xyz) * inv; let b = (corner + size - F.eye.xyz) * inv; let lo = min(a, b); let hi = max(a, b);
  let stored = textureLoad(gDepth, vec2i(here * F.size.xy), 0); let t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0); let t1 = min(min(hi.x, min(hi.y, hi.z)), select(viewDepthOf(stored) * long, 1e5, stored <= 0.0)); if (t1 <= t0) { discard; }
  let steps = clamp((t1 - t0) / 0.16, 4.0, 56.0); let go = (t1 - t0) / steps; let px = floor(here * F.size.zw); var t = t0 + go * fract(52.9829189 * fract(dot(px, vec2f(0.06711056, 0.00583715)))); var light = vec3f(0.0); var left = 1.0; let g = saturate(dot(d, F.keyDir.xyz)); let ahead = 0.52 + 0.80 * pow(g, 7.0);
  for (var i = 0; i < i32(steps); i++) {
    let P = F.eye.xyz + d * t; t += go; let s = smoked(which, (P - corner) / size); let much = s.r * s.r * 12.0; if (much < 0.004) { continue; }
    // Finer than its cells: lumps that turn slowly, and rags where it is thin.
    let q = P - F.wind.xyz * clock * 0.05; let n = textureSampleLevel(noise, skySamp, q * 0.17 + vec3f(0.0, -clock * 0.010, 0.0), 0.0); let m = textureSampleLevel(noise, skySamp, q.zxy * 0.47 + vec3f(clock * 0.017, 0.0, 0.0), 0.0); let lump = n.g * 0.65 + m.g * 0.35; let k = much * smoothstep(0.0, 0.5, much * 0.75 + (lump - 0.62) * 2.6) * (0.35 + 1.2 * lump); if (k < 0.004) { continue; }
    var L = amb * (0.22 + 0.78 * s.b) + sun * ahead * s.g * (0.45 + 1.0 * lump); for (var j = 0; j < 2; j++) { let e = F.flash[j * 2 + 1]; if (e.r > 0.0) { let o = F.flash[j * 2].xyz - P; let r2 = dot(o, o); L += e.rgb * 0.25 / (r2 + 0.4) * exp(-sqrt(r2) * 0.5); } }
    let gone = 1.0 - exp(-k * ${THICK} * go); light += left * gone * L; left *= 1.0 - gone; if (left < 0.006) { left = 0.0; break; }
  }
  return vec4f(light * vec3f(0.80, 0.81, 0.83), 1.0 - left);
}`;
