// Animals, on the card: their skin, their fur a tuft at a time, and a bird's feathers one by one. All of it is read from
// buffers by number, so that one pipeline draws every kind. What a bit of skin is comes from town/animals/shape.ts (PART).
import { SURFACE_WGSL } from "./light.wgsl.js";
import { GUST_WGSL } from "./grass.wgsl.js";
import { LETTERS_WGSL } from "../../police/letters.js"; import { PANEL } from "../../police/harness.js"; import { ink } from "../../police/force.js";
/** Four-vectors for each animal in `beasts`, and bones each has room for. */ export const BEAST = 10, BONES = 36, SLOTS = 256;
const COMMON = /* wgsl */ `
struct Beast {
  seat: vec4u,  // its first bone's row, its coat's first corner, its first feather, 1: a bird
  body: vec4f,  // wet, gloss, sheen (on a dog: how banded its hairs are), the longest fur
  iris: vec4f,  // colour, how wide the pupil is
  eye: vec4f,   // where it looks, across and up; how far shut; how narrow the pupil is
  wing: vec4f,  // how shut each wing is, how spread the tail, how far the feathers bend
  look: vec4f,  // which way the left eye faces in the head at rest; how far the fur stands up
  more: vec4f,  // a number of its own, how wide a tuft must be for how few there are, how tall it is on the screen, how much of the coat is tufts
  going: vec4f,  // how fast it goes; how tall it is
  slack: vec4f,  // how far loose skin and long hair are from where the bones have them, and how far they have slipped round it
  slackWas: vec4f,
};
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) n: vec3f, @location(2) colour: vec3f, @location(3) now: vec4f, @location(4) was: vec4f, @location(5) rest: vec3f, @location(6) uv: vec4f, @location(7) along: vec3f, @location(8) @interpolate(flat) id: vec4u };
struct Surface { @location(0) colour: vec4f, @location(1) motion: vec4f };
fn done(c: vec3f, rough: f32, n: vec3f, v: Out) -> Surface { return Surface(vec4f(sqrt(clamp(c, vec3f(0.0), vec3f(1.0))), encodeSurface(rough, 0.0)), vec4f(octEncode(n), (v.now.xy / v.now.w - v.was.xy / v.was.w) * 0.5)); }
fn rnd(p: vec2f) -> f32 { var v = bitcast<vec2u>(p + 0.123); v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); v.x += v.y * 1664525u; return f32((v.x ^ (v.x >> 16u)) & 0xffffffu) / 16777216.0; }
struct Rows { a: vec4f, b: vec4f, c: vec4f };
fn onto(m: Rows, p: vec4f) -> vec3f { return vec3f(dot(m.a, p), dot(m.b, p), dot(m.c, p)); }
fn boneNow(i: u32) -> Rows { return Rows(bonesNow[i], bonesNow[i + 1u], bonesNow[i + 2u]); }
fn boneWas(i: u32) -> Rows { return Rows(bonesWas[i], bonesWas[i + 1u], bonesWas[i + 2u]); }
fn heldNow(first: u32, b: vec4u, w: vec4f) -> Rows { var m = Rows(vec4f(0.0), vec4f(0.0), vec4f(0.0)); for (var k = 0; k < 4; k++) { if (w[k] <= 0.0) { continue; } let q = boneNow(first + b[k] * 3u); m.a += q.a * w[k]; m.b += q.b * w[k]; m.c += q.c * w[k]; } return m; }
fn heldWas(first: u32, b: vec4u, w: vec4f) -> Rows { var m = Rows(vec4f(0.0), vec4f(0.0), vec4f(0.0)); for (var k = 0; k < 4; k++) { if (w[k] <= 0.0) { continue; } let q = boneWas(first + b[k] * 3u); m.a += q.a * w[k]; m.b += q.b * w[k]; m.c += q.c * w[k]; } return m; }
struct Corner { p: vec3f, n: vec3f, flow: vec3f, fur: f32, b: vec4u, w: vec4f };
fn corner(v: u32) -> Corner { let o = v * 7u; let n = unpack4x8snorm(skin[o + 3u]); let f = unpack4x8snorm(skin[o + 4u]); return Corner(bitcast<vec3f>(vec3u(skin[o], skin[o + 1u], skin[o + 2u])), n.xyz, f.xyz, f.w, unpack4xU8(skin[o + 5u]), unpack4x8unorm(skin[o + 6u])); }
/** Skin hangs loose on the trunk, most of all under it: it comes after the bones and swings past them. */
fn loosely(q: Corner) -> f32 { var t = 0.0; for (var k = 0; k < 4; k++) { if (q.b[k] < 6u) { t += q.w[k]; } } return t * (0.20 + 0.65 * clamp(0.35 - q.n.y, 0.0, 1.0)); }
fn slipped(p: vec3f, by: f32, t: f32, tall: f32) -> vec3f { let a = by * t; let y = p.y - 0.70 * tall; return vec3f(p.x * cos(a) - y * sin(a), 0.70 * tall + p.x * sin(a) + y * cos(a), p.z); }
fn cornerNow(B: Beast, q: Corner) -> vec3f { let t = loosely(q) * f32(B.seat.w == 0u); return onto(heldNow(B.seat.x, q.b, q.w), vec4f(slipped(q.p, B.slack.w, t, B.going.w), 1.0)) + B.slack.xyz * t; }
fn cornerWas(B: Beast, q: Corner) -> vec3f { let t = loosely(q) * f32(B.seat.w == 0u); return onto(heldWas(B.seat.x, q.b, q.w), vec4f(slipped(q.p, B.slackWas.w, t, B.going.w), 1.0)) + B.slackWas.xyz * t; }
fn placed(P: vec3f, O: vec3f) -> Out { var v: Out; let c = F.drawVP * vec4f(P, 1.0); v.clip = vec4f(c.x, -c.y, F.lens.x, c.w); v.at = P; v.now = F.stillVP * vec4f(P, 1.0); v.was = F.prevVP * vec4f(O, 1.0); return v; }
`;
const head = (noise: string): string => SURFACE_WGSL + noise + GUST_WGSL + COMMON;
/** The skin itself, eyes and nose and claws and all, and what a working dog wears on it. */
export const bodyWgsl = (noise: string): string => head(noise) + LETTERS_WGSL + /* wgsl */ `
const LONG = ${PANEL.long.toFixed(5)}; const HIGH = ${PANEL.high.toFixed(5)}; const WHITE = ${ink("white")};
/** Leans a normal by a height that changes by g along the thing at rest, whatever way it is turned now. ax to ry: how the place now, and at rest, changes from one dot to the next. */
fn leant(n: vec3f, g: vec3f, ax: vec3f, ay: vec3f, rx: vec3f, ry: vec3f) -> vec3f { let u = cross(ay, n); let w = cross(n, ax); let d = dot(ax, u); let m = abs(d) * n - sign(d) * (dot(g, rx) * u + dot(g, ry) * w); let l = length(m); return select(n, m / max(l, 1e-20), l > 1e-20); }
/** Webbing, millimetres along and across: cords 1.1 mm wide side by side, each crossed by ribs that stand half a step off its neighbour's. How light it is, and how it leans along and across. */
fn woven(a: f32, c: f32, px: f32) -> vec3f {
  let cord = c / 1.1; let odd = (floor(cord) - 2.0 * floor(floor(cord) * 0.5)) * 3.14159; let x = (fract(cord) - 0.5) * 2.0; let t = a * 3.4 + odd; let clear = 1.0 - smoothstep(0.35, 1.1, px);
  return vec3f(mix(0.83, (0.58 + 0.50 * (0.5 + 0.5 * sin(t))) * (1.0 - x * x * 0.55) + 0.15, clear), cos(t) * 0.42 * clear, -x * 0.40 * clear);
}
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  let B = beasts[ii]; let q = corner(vi); let m = heldNow(B.seat.x, q.b, q.w); var v = placed(cornerNow(B, q), cornerWas(B, q));
  let coat = unpack4x8unorm(coats[B.seat.y + vi]); v.n = onto(m, vec4f(q.n, 0.0)); v.colour = coat.rgb * coat.rgb; v.rest = q.p; v.uv = vec4f(q.n, q.fur); v.along = q.flow; v.id = vec4u(ii, u32(coat.a * 255.0 + 0.5), 0u, 0u); return v;
}
@fragment fn fs(v: Out) -> Surface {
  let ax = dpdx(v.at); let ay = dpdy(v.at); let rx = dpdx(v.rest); let ry = dpdy(v.rest); /* Millimetres of it to a dot. */ let px = max(length(rx), length(ry)) * 1000.0;
  let B = beasts[v.id.x]; let part = v.id.y; var n = normalize(v.n); let see = normalize(F.eye.xyz - v.at); var c = v.colour; let wet = B.body.x; let r = v.rest; let rn = normalize(v.uv.xyz);
  if (part == 1u) {
    // An eye: a ball with a coloured ring in it and a hole in that, and lids that come over it.
    let L = normalize(vec3f(B.look.x * sign(r.x), B.look.yz)); let across = normalize(cross(vec3f(0.0, 1.0, 0.0), L)); let up = cross(L, across); let a = dot(rn, across) - B.eye.x * 0.6; let b = dot(rn, up) - B.eye.y * 0.6; let on = step(0.0, dot(rn, L)); /* At rest a lid lies a little way over a dog's or a cat's eye; a bird's is all open. */ let lids = B.eye.z;
    let lid = max(dot(rn, up) + 1.05 - 2.1 * (1.0 - lids), -dot(rn, up) - 1.12 + 0.9 * lids); if (lid > 0.0 || on < 0.5) { return done(vec3f(0.018, 0.014, 0.012), 0.45, n, v); }
    let d = length(vec2f(a, b)); let ring = 0.74; let hole = length(vec2f(a / max(B.eye.w, 0.1), b)) / ring; let spokes = 0.72 + 0.55 * smooth2(vec2f(atan2(b, a) * 7.0, d * 5.0)); var e = B.iris.rgb * spokes * mix(1.25, 0.75, smoothstep(0.3, 1.0, d / ring)); e = mix(vec3f(0.004), e, smoothstep(B.iris.w - 0.05, B.iris.w + 0.05, hole)); e = mix(e, vec3f(0.010, 0.008, 0.007), smoothstep(ring - 0.10, ring, d)); let white = smoothstep(ring + 0.02, ring + 0.10, d) * (1.0 - f32(B.seat.w)); e = mix(e, vec3f(0.30, 0.24, 0.20), white);
    return done(e, 0.045, n, v);
  }
  let fine = r * 1000.0; let side = cross(rn, v.along);
  if (part == 2u) { let g = smooth2(fine.xy * 1.1) * smooth2(fine.yz * 1.1 + 9.0); n = normalize(n + (vec3f(smooth2(fine.xy * 0.9), smooth2(fine.yz * 0.9), smooth2(fine.zx * 0.9)) - 0.5) * 0.35); return done(c * (0.7 + 0.9 * g), 0.24, n, v); }
  if (part == 3u) { return done(c * (0.85 + 0.3 * smooth2(fine.xz * 0.5)), 0.45, n, v); }
  if (part == 4u) { return done(c, 0.34, n, v); }
  if (part == 5u) { return done(c * (0.85 + 0.3 * smooth2(fine.xz)), 0.22, n, v); }
  if (part == 6u) { return done(c * (0.88 + 0.24 * smooth2(vec2f(fine.z * 0.25, fine.y * 2.0))), 0.36, n, v); }
  if (part == 7u) { let row = fract(fine.y * 0.55 + 0.25 * sin(fine.x * 2.0)); return done(c * (0.72 + 0.4 * smoothstep(0.0, 0.35, row)), 0.52, n, v); }
  if (part == 9u) { let l = normalize(v.along + vec3f(0.0, 1e-5, 0.0)); let over = normalize(cross(rn, l) + 1e-5); let q = woven(dot(r, l) * 1000.0, dot(r, over) * 1000.0, px); return done(c * q.x * mix(1.0, 0.75, wet), mix(0.80, 0.55, wet), leant(n, l * q.y + over * q.z, ax, ay, rx, ry), v); }
  if (part == 10u) {
    // Bright is metal: nickel, brushed the way it was turned. Dark is moulded, with a fine grain.
    let metal = smoothstep(0.12, 0.25, c.g); let clear = 1.0 - smoothstep(0.15, 0.6, px); let brush = smooth2(vec2f(fine.x * 6.0 + fine.y * 5.0, fine.z * 0.6)) - 0.5; let grain = smooth2(fine.xy * 2.6 + fine.z) - 0.5; let rub = smooth2(fine.xz * 0.11 + 3.0); n = normalize(n + normalize(cross(n, see) + 1e-4) * mix(grain * 0.16, brush * 0.10, metal) * clear);
    return done(c * mix(1.0 + 0.25 * grain * clear, 0.82 + 0.30 * rub, metal), mix(0.44, 0.19 + 0.10 * rub, metal), n, v);
  }
  if (part == 11u) {
    // The lettered panel. Which side it is on, how high up it and how far along a place is comes in the way that fur would lie. Metres from its foot, below its middle.
    let q = vec2f(-select(-1.0, 1.0, v.along.x >= 0.0) * v.along.z / 0.99 * LONG * 0.5, (v.along.y + 1.0) * 0.5 * HIGH); let dot_ = px * 0.001;
    let word = inkOf(0, vec2f(q.x, q.y - ${PANEL.wordUp}) / ${PANEL.word}) * ${PANEL.word}; let name = inkOf(1, vec2f(q.x, q.y - ${PANEL.nameUp}) / ${PANEL.name}) * ${PANEL.name}; let print = inked(min(word, name), dot_);
    // Close cloth under the print, and a row of stitches all round, 3 mm in.
    let mm = q * 1000.0; let clear = 1.0 - smoothstep(0.2, 0.6, px); let cloth = 0.96 + 0.16 * sin(mm.x * 9.0) * sin(mm.y * 9.0) * clear; let rim = boxy(q - vec2f(0.0, HIGH * 0.5), vec2f(LONG, HIGH) * 0.5, 0.006); let run = smoothstep(0.30, 0.55, abs(fract((mm.x + mm.y) / 2.8) - 0.5) * 2.0); let sewn = inked(abs(rim + 0.003) - 0.0004, dot_) * mix(0.6, run, clear);
    return done(mix(mix(c * cloth, WHITE, sewn * 0.35), WHITE * 0.92, print), mix(mix(0.78, 0.36, print), 0.40, wet * 0.6), n, v);
  }
  if (part == 12u) {
    // Tape that throws light back: glass beads in small lozenges, welded round.
    let w = vec2f(fine.z + fine.y, fine.z - fine.y) / 3.2; let e = min(0.5 - abs(fract(w.x) - 0.5), 0.5 - abs(fract(w.y) - 0.5)); let weld = (1.0 - smoothstep(0.04, 0.10, e)) * (1.0 - smoothstep(0.5, 1.6, px)); return done(c * (0.72 + 0.45 * max(dot(n, see), 0.0)) * (1.0 - 0.38 * weld), 0.30 + 0.2 * weld, n, v);
  }
  if (part == 13u) { /* Sewing thread, twisted. */ let twist = 0.5 + 0.5 * sin(dot(r, v.along) * 6200.0 + dot(r, side) * 5200.0); return done(c * mix(0.88, 0.62 + 0.52 * twist, 1.0 - smoothstep(0.15, 0.5, px)), 0.55, n, v); }
  // Fur seen between its tufts, or fur too short or too far off for any: streaks that run the way it lies.
  let s = vec2f(dot(r, side), dot(r, v.along)); let streak = smooth2(s * vec2f(1900.0, 130.0)) * 0.6 + smooth2(s * vec2f(700.0, 60.0) + 31.0) * 0.4; let near = clamp(B.more.z / 260.0, 0.0, 1.0);
  let under = mix(1.0, select(mix(0.94, 0.62, smoothstep(90.0, 300.0, B.more.z)), 0.92, B.seat.w == 1u), B.more.w * smoothstep(0.05, 0.4, v.uv.w)); c *= under * (1.0 + (streak - 0.5) * 0.55 * near); n = normalize(n + normalize(cross(n, see) + 1e-4) * (streak - 0.5) * 0.35 * near);
  if (B.body.z > 0.0 && B.seat.w == 1u) { c = sheen(c, B.body.z, dot(n, see), r); } c = mix(c, c * c * 0.9 + c * 0.35, wet * 0.7);
  return done(c, mix(mix(0.90, 0.60, B.body.y), 0.38, wet), n, v);
}` + SHEEN;
/** Colours that are only there from some sides: a starling's, a drake's head, a magpie's tail. */
const SHEEN = /* wgsl */ `
fn sheen(c: vec3f, much: f32, facing: f32, r: vec3f) -> vec3f { let dark = 1.0 - smoothstep(0.03, 0.16, max(c.r, max(c.g, c.b))); let a = facing * 5.2 + r.z * 9.0 + r.y * 7.0; let bright = max(vec3f(sin(a + 4.2), sin(a + 2.0), sin(a)), vec3f(0.0)); /* A little of it is the blue of a crow; much of it goes through the colours of a starling. */ let hue = mix(vec3f(0.34, 0.36, 0.62), mix(vec3f(0.33), bright, 0.55), smoothstep(0.35, 0.9, much)); return c + dark * much * 0.024 * hue * (0.30 + 0.70 * facing); }`;
/** A tuft: a ribbon of a few hairs that lies the way the fur does, hangs if it is long, and is stirred by the wind. On a bird it is one small feather. */
export const tuftWgsl = (noise: string, rows: number): string => head(noise) + SHEEN + /* wgsl */ `
struct Tuft { v: vec3u, u: f32, w: f32, long: f32, wide: f32, own: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  let slot = ii >> 16u; let B = beasts[slot]; let id = ii & 65535u; let o = id * 8u; let T = Tuft(vec3u(tufts[o], tufts[o + 1u], tufts[o + 2u]), bitcast<f32>(tufts[o + 3u]), bitcast<f32>(tufts[o + 4u]), bitcast<f32>(tufts[o + 5u]), bitcast<f32>(tufts[o + 6u]), bitcast<f32>(tufts[o + 7u]));
  let a = corner(T.v.x); let b = corner(T.v.y); let c = corner(T.v.z); let k = vec3f(1.0 - T.u - T.w, T.u, T.w); let bird = B.seat.w == 1u; let wet = B.body.x;
  // Each corner is carried by its own bones, so that a tuft stays on the skin where the skin bends.
  let ma = heldNow(B.seat.x, a.b, a.w); let root = cornerNow(B, a) * k.x + cornerNow(B, b) * k.y + cornerNow(B, c) * k.z; let was = cornerWas(B, a) * k.x + cornerWas(B, b) * k.y + cornerWas(B, c) * k.z;
  let rn = normalize(a.n * k.x + b.n * k.y + c.n * k.z); let rf = normalize(a.flow * k.x + b.flow * k.y + c.flow * k.z + 1e-5); let n = normalize(onto(ma, vec4f(rn, 0.0))); let flow = onto(ma, vec4f(normalize(rf + cross(rn, rf) * (rnd(vec2f(T.own, 3.0)) - 0.5) * select(0.75, 0.16, bird)), 0.0));
  let stand = select(0.26 + 0.34 * T.own, 0.10 + 0.05 * T.own, bird) + B.look.w * select((0.25 + 0.75 * smoothstep(0.1, 0.7, rn.y)) * mix(1.0, 0.45, smoothstep(0.02, 0.05, T.long)) /* long fur swells: hair that stood out straight would show each tuft by itself */, 0.7, bird); let lie = stand * (1.0 - 0.75 * wet); let dir = normalize(flow * cos(lie) + n * sin(lie)); let t = f32(vi >> 1u) / ${rows}.0; let side = f32(vi & 1u) * 2.0 - 1.0; let long = T.long * (1.0 - 0.12 * wet);
  // Long fur hangs and blows; short fur only shivers.
  let loose = clamp((T.long - 0.012) / 0.05, 0.0, 1.0); let blow = F.wind.xyz - B.going.xyz; let gust = gustAt(root.xz, F.air.w); let shiver = sin(F.air.w * (5.0 + 5.0 * T.own) + T.own * 40.0 + dot(root, vec3f(9.0))); let push = blow * (0.045 * loose + 0.004) * (0.35 + 0.9 * gust + 0.25 * shiver) + vec3f(0.0, -0.62 * loose - 0.25 * wet * loose, 0.0) + B.slack.xyz * loose * 14.0 * (1.0 - f32(bird));
  var bend = push - n * min(0.0, dot(push, n) + sin(lie) * 0.6); let r2 = min(1.0, 0.9 / max(length(bend), 1e-4)); bend *= r2; var spine = dir * t + bend * t * t; spine *= long; let along = normalize(dir + bend * 2.0 * t); let P0 = root - n * long * 0.06 + spine; let see = normalize(F.eye.xyz - P0);
  var w = normalize(cross(along, see) + 1e-5); if (bird) { w = normalize(mix(w * sign(dot(w, cross(along, n)) + 1e-5), cross(along, n), 0.85)); } let half = T.wide * 0.5 * B.more.y * (1.0 - 0.35 * wet) * select(1.0 - 0.45 * t, 1.0, bird); let P = P0 + w * side * half; let O = was - n * long * 0.06 + spine + w * side * half;
  var v = placed(P, O); /* From further off a tuft is about a pixel wide: what sets it apart from its neighbours goes, or the coat would crawl. */ let clear = smoothstep(110.0, 380.0, B.more.z); v.n = normalize(n + w * side * select(mix(0.10, 0.55, clear), mix(0.08, 0.22, clear), bird) + along * 0.12); let ca = unpack4x8unorm(coats[B.seat.y + T.v.x]).rgb; let cb = unpack4x8unorm(coats[B.seat.y + T.v.y]).rgb; let cc = unpack4x8unorm(coats[B.seat.y + T.v.z]).rgb; let co = ca * k.x + cb * k.y + cc * k.z; v.colour = co * co; v.rest = a.p * k.x + b.p * k.y + c.p * k.z; v.uv = vec4f(side, t, T.own, long); v.along = along; v.id = vec4u(slot, id, 0u, 0u); return v;
}
@fragment fn fs(v: Out) -> Surface {
  let B = beasts[v.id.x]; let bird = B.seat.w == 1u; let t = v.uv.y; let u = v.uv.x; let own = v.uv.z; let wet = B.body.x; var c = v.colour; var n = normalize(v.n); let see = normalize(F.eye.xyz - v.at); let close = smoothstep(180.0, 420.0, B.more.z);
  if (bird) {
    if (u * u + pow(max(t - 0.35, 0.0) / 0.65, 3.0) > 1.0) { discard; } let barb = 0.5 + 0.5 * sin((t * 26.0 - abs(u) * 9.0) + own * 9.0); c *= mix(1.0, 0.86 + 0.2 * barb, close) * (0.93 + 0.14 * own) * mix(0.86, 1.03, smoothstep(0.0, 0.45, t)) * (1.0 - 0.10 * smoothstep(0.80, 1.0, t)); if (B.body.z > 0.0) { c = sheen(c, B.body.z, dot(n, see), v.rest); }
  } else {
    // Five hairs to a tuft, more to a wide one, each with an end of its own.
    let many = floor(5.0 * clamp(B.more.y, 1.0, 1.8)); let x = (u * 0.5 + 0.5) * many; let hair = floor(x); let e = rnd(vec2f(own * 77.0, hair)); let thick = mix(1.05, 0.55, close) * (1.0 - pow(t, 1.6) * 0.85); if (t > 0.70 + 0.30 * e || abs(fract(x) - 0.5) * 2.0 > thick + 0.25 * (1.0 - close)) { discard; }
    // A banded hair: pale wool at its foot, a light ring, then a dark end. The mask and the legs, where it is short, have none of it.
    let band = B.body.z * smoothstep(0.010, 0.026, v.uv.w) * smoothstep(110.0, 320.0, B.more.z); let wool = mix(c, vec3f(0.25, 0.185, 0.125), 0.45); let ring = mix(c * 1.30, vec3f(0.33, 0.215, 0.115), 0.35); let up = t + 0.16 * (e - 0.5) + 0.10 * (own - 0.5); c = mix(c, mix(mix(wool, ring, smoothstep(0.22, 0.38, up)), c * 0.42, smoothstep(0.55, 0.72, up)), band);
    let apart = smoothstep(90.0, 300.0, B.more.z); c *= mix(0.97, mix(mix(0.66, 0.46, close), 1.10, smoothstep(0.0, 0.8, t)) * (0.90 + 0.20 * e) * (0.95 + 0.10 * own), apart);
  }
  c = mix(c, c * c * 0.9 + c * 0.35, wet * 0.7); return done(c, mix(mix(0.90, 0.58, B.body.y), 0.36, wet), n, v);
}`;
/** A bird's flight feathers, its tail and the rows that lie over them. */
export const quillWgsl = (noise: string, rows: number): string => head(noise) + SHEEN + /* wgsl */ `
/** A wing shuts a part at a time: arm, forearm, hand (flight.ts). */
fn foldedPart(f: f32, part: u32) -> f32 { let t = clamp(select(select((f - 0.12) / 0.7, (f - 0.15) / 0.65, part == 1u), f / 0.6, part == 2u), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn colourOf(x: u32) -> vec4f { let c = unpack4x8unorm(x); return vec4f(c.rgb * c.rgb, c.a); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  let slot = ii >> 16u; let B = beasts[slot]; let id = ii & 65535u; let q = B.seat.z + id; let a = quills[q * 4u]; let b = quills[q * 4u + 1u]; let c = quills[q * 4u + 2u]; let bone = bitcast<u32>(a.w); let which = bitcast<u32>(c.z); let shut = select(foldedPart(select(B.wing.y, B.wing.x, which == 0u), (bone - 8u) % 3u), 1.0 - B.wing.z, which == 2u);
  let turn = mix(b.x, b.y, clamp(shut, 0.0, 1.0)); let dir = vec3f(sin(turn), 0.0, cos(turn)); let over = vec3f(cos(turn), 0.0, -sin(turn)); let up = vec3f(0.0, 1.0, 0.0); let t = f32(vi >> 1u) / ${rows}.0; let side = f32(vi & 1u) * 2.0 - 1.0; let long = b.z; let wide = b.w; let flight = c.x <= 1.0;
  // They lie one over the next like tiles, bend where the air pushes on them, and shake a little at their ends in a wind.
  let shake = select(0.0, 0.012, flight) * (1.0 - shut) * sin(F.air.w * 23.0 + c.w * 40.0) * clamp(length(F.wind.xz - B.going.xz) / 8.0, 0.0, 1.0); let lift = (c.x * 0.010 + 0.004 * c.w) * min(long, 0.12) + long * t * t * (select(0.25, 1.0, flight) * B.wing.w * (1.0 - shut) + shake) - long * 0.05 * t * t * (1.0 - shut) - abs(side) * 0.0; let tile = side * wide * 0.10 * select(1.0, -1.0, which == 1u);
  let p = a.xyz + dir * long * t + over * side * wide * 0.5 + up * (lift + tile * (1.0 - 0.6 * shut)); let m = boneNow(B.seat.x + bone * 3u); var v = placed(onto(m, vec4f(p, 1.0)), onto(boneWas(B.seat.x + bone * 3u), vec4f(p, 1.0))); v.n = onto(m, vec4f(normalize(up + over * side * 0.35 - dir * 2.0 * t * B.wing.w * (1.0 - shut)), 0.0)); v.colour = vec3f(c.x, c.y, c.w); v.uv = vec4f(side, t, long, wide); v.rest = p; v.along = onto(m, vec4f(dir, 0.0)); v.id = vec4u(slot, q, which, 0u); return v;
}
@fragment fn fs(v: Out) -> Surface {
  let B = beasts[v.id.x]; let d = bitcast<vec4u>(quills[v.id.y * 4u + 3u]); let base = colourOf(d.x); let tip = colourOf(d.y); let edge = colourOf(d.z); let below = colourOf(d.w); let t = v.uv.y; let u = v.uv.x; let long = v.uv.z; let blunt = v.colour.y; let flight = v.colour.x <= 1.0; let wet = B.body.x;
  // Its outline: narrow at the root, widest past the middle, and rounded or pointed at the end.
  let ends = mix(1.6, 5.0, blunt); let w = smoothstep(-0.05, 0.22, t) * (1.0 - pow(t, ends)) + 0.02; let w2 = sqrt(clamp(w, 0.0, 1.0)); if (abs(u) > w2) { discard; }
  let see = normalize(F.eye.xyz - v.at); var n = normalize(v.n); let turned = dot(n, see) < 0.0; if (turned) { n = -n; }
  let close = smoothstep(120.0, 360.0, B.more.z); let x = abs(u) / w2; var c = mix(base.rgb, tip.rgb, smoothstep(tip.a - 0.06, tip.a + 0.06, t)); if (edge.a > 0.0) { let bar = smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(t * 6.2832 * (2.0 + 6.0 * edge.a) + x * 0.9)); c = mix(c, edge.rgb, bar * 0.8); } else { c = mix(c, edge.rgb, smoothstep(0.78, 0.96, max(x, smoothstep(0.86, 1.0, t))) * 0.75); } if (turned && flight) { c = mix(c, below.rgb, 0.85); }
  let barbs = 0.5 + 0.5 * sin(t * long * 5200.0 - x * 16.0); c *= mix(1.0, 0.88 + 0.18 * barbs, close * 0.8); let shaft = 1.0 - smoothstep(0.025, 0.075, abs(u)); c = mix(c, mix(c * 0.5, vec3f(0.55, 0.50, 0.42), step(0.25, max(c.r, c.g))), shaft * close * 0.8 * step(t, 0.95)); c *= mix(0.74, 1.0, smoothstep(0.0, 0.35, t));
  if (B.body.z > 0.0) { c = sheen(c, B.body.z, abs(dot(n, see)), v.rest); } c = mix(c, c * c * 0.9 + c * 0.35, wet * 0.6); return done(c, mix(mix(0.86, 0.55, B.body.y), 0.36, wet), n, v);
}`;
