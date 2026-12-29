// The sea in the picture. Its height is the same sum as town/sea.ts, worked out each frame for three squares of water round
// the camera, each coarser and wider than the last; foam is carried from frame to frame in them, and so is how long ago a
// wave last wetted the sand. Everything else that wants to know the water (its surface, the rays, the sand) looks it up there.
import { CHOP, PERIOD, type Bed } from "../../town/sea.js";
import { SURFACE_WGSL } from "./light.wgsl.js";
import { WATER_ROUGH, WEAR_WGSL } from "./surfaces.wgsl.js";
import { FROTH, RIPPLE_LOOK } from "./ripples.wgsl.js";
import { HULLS_LOOK, trails, WAKE_LOOK } from "./wake.wgsl.js";
/** Most places that can be stirred in one frame. */ export const STIRS = 48;
/** Points along a square's side, and how far apart they are in each, in metres. */ export const SIDE = 512, APART = [0.2, 1, 5] as const;
/** The surface as drawn: rings about the camera, closer together near it, cut like a cake. */ export const RINGS = 640, SLICES = 56, IN_SLICE = 8;
/** What a pixel of the sea keeps in its colour: foam in the first, and a mark in the second that says sea and not pond. */
/** Looking the water up: needs `seaMap` (height, its slope both ways, foam), `shoreMap` (the bed's height, how wet, height a frame ago, how much it breaks) and a sampler. */
export const seaLook = (samp: string): string => /* wgsl */ `
fn seaPlace(q: vec2f, k: i32) -> vec2f { return ((q - F.seaAt[k].xy) / F.seaAt[k].z + vec2f(0.5 + f32(k) * ${SIDE}.0, 0.5)) / vec2f(${SIDE * 3}.0, ${SIDE}.0); }
/** How far out in a square, 1 at its edge. */
fn seaOut(q: vec2f, k: i32) -> f32 { let half = ${SIDE / 2 - 2}.0 * F.seaAt[k].z; let d = abs(q - F.seaAt[k].xy - half); return max(d.x, d.y) / half; }
struct Water { now: vec4f, shore: vec4f };
fn waterAt(q: vec2f, coarse: f32) -> Water {
  var w = Water(vec4f(0.0), vec4f(0.0)); if (F.sea.y < 0.5) { w.shore.x = -9.0; return w; } var left = 1.0;
  for (var k = 0; k < 3; k++) { let share = min(1.0 - smoothstep(0.86, 0.99, seaOut(q, k)), saturate(f32(k) + 1.0 - coarse + select(0.0, 1.0, k == 2))) * left; if (share <= 0.0) { continue; } let p = seaPlace(q, k); w.now += textureSampleLevel(seaMap, ${samp}, p, 0.0) * share; w.shore += textureSampleLevel(shoreMap, ${samp}, p, 0.0) * share; left -= share; if (left < 0.004) { break; } }
  w.shore.x -= 9.0 * left; return w;
}
/** Light gathered into a net by the ripples over it. */
fn netOf(q: vec2f, t: f32) -> f32 {
  var p = q * 3.3; var sum = 0.0; for (var i = 0; i < 3; i++) { let s = f32(i); p = mat2x2f(0.80, 0.60, -0.60, 0.80) * p * 1.12 + vec2f(1.7, 9.2) * s; let w = p + vec2f(sin(p.y * 0.9 + t * 1.1 + s), sin(p.x * 1.1 - t * 0.9 + s * 2.0)) * 0.9; sum += pow(1.0 - abs(sin(w.x + sin(w.y * 0.7 + t * 0.4)) * sin(w.y + sin(w.x * 0.6 - t * 0.5))), 7.0); } return sum * 0.75;
}
/** What water takes from light, a metre. */ const DRINKS = vec3f(0.42, 0.13, 0.10);`;
const num = (x: number): string => { const s = String(+x.toFixed(6)); return /[.e]/.test(s) ? s : `${s}.0`; };
/** The sum itself, for one coast. Kept word for word with Sea.at. Needs \`bedMap\`. */
const sum = (b: Bed): string => /* wgsl */ `
const WAY = vec2f(${num(b.way[0])}, ${num(b.way[1])}); const FAST = ${num(b.speed)}; const TAU = 6.2831853;
fn hashed(x: i32, y: i32) -> f32 { var h = bitcast<u32>(x) * 747796405u + bitcast<u32>(y) * 2891336453u; h = (h ^ (h >> 15u)) * 2246822519u; h = (h ^ (h >> 13u)) * 3266489917u; return f32((h ^ (h >> 16u)) >> 8u) / 16777216.0; }
fn noised(x: f32, y: f32) -> f32 { let i = i32(floor(x)); let j = i32(floor(y)); let f = x - floor(x); let g = y - floor(y); let u = f * f * (3.0 - 2.0 * f); let v = g * g * (3.0 - 2.0 * g); return mix(mix(hashed(i, j), hashed(i + 1, j), u), mix(hashed(i, j + 1), hashed(i + 1, j + 1), u), v); }
struct Ground { bed: f32, late: f32, open: f32, lean: vec2f };
fn cell(i: i32, j: i32) -> vec3f { let v = bedMap[u32(clamp(j, 0, ${b.nz - 1}) * ${b.nx} + clamp(i, 0, ${b.nx - 1}))]; return vec3f(f32(bitcast<i32>(v.x << 16u) >> 16u) / 100.0, f32(bitcast<i32>(v.x) >> 16u) / 100.0, f32(v.y) / 1000.0); }
fn groundAt(q: vec2f) -> Ground {
  let p = clamp((q - vec2f(${num(b.x0)}, ${num(b.z0)})) / ${num(b.cell)}, vec2f(1.0), vec2f(${num(b.nx - 2.001)}, ${num(b.nz - 2.001)})); let i = vec2i(floor(p)); let f = p - floor(p); let o = 1.0 - f; let f2 = f * f; let f3 = f2 * f;
  var w = array<vec2f, 4>(o * o * o / 6.0, (3.0 * f3 - 6.0 * f2 + 4.0) / 6.0, (-3.0 * f3 + 3.0 * f2 + 3.0 * f + 1.0) / 6.0, f3 / 6.0); var s = array<vec2f, 4>(-o * o * 0.5, (9.0 * f2 - 12.0 * f) / 6.0, (-9.0 * f2 + 6.0 * f + 3.0) / 6.0, f2 * 0.5);
  var a = vec3f(0.0); var lean = vec2f(0.0); for (var m = 0; m < 4; m++) { for (var n = 0; n < 4; n++) { let c = cell(i.x + n - 1, i.y + m - 1); a += c * w[n].x * w[m].y; lean += c.y * vec2f(s[n].x * w[m].y, w[n].x * s[m].y); } }
  return Ground(a.x, a.y, a.z, lean / ${num(b.cell)});
}
fn crest(phi: f32, steep: f32) -> f32 { let p = phi - 0.72 * steep * (1.0 - cos(phi)); return exp((0.12 + 2.5 * steep) * (cos(p) - 1.0)); }
const CHOP = array<vec3f, ${CHOP.length}>(${CHOP.map((c) => `vec3f(${c.map(num).join(", ")})`).join(", ")});
/** Height and how much it breaks. */
fn seaSum(q: vec2f, g: Ground, t: f32, size: f32) -> vec2f {
  let along = dot(q, vec2f(-WAY.y, WAY.x)); let tau = t - g.late - dot(q, WAY) / FAST; let deep = max(0.0, -g.bed); let wind = sqrt(size); let open = g.open;
  let own = 0.30 + 1.45 * noised(tau / 11.3 + 40.0, along / 70.0 + 9.0) * (0.45 + 1.1 * noised(tau / 47.0 + 7.0, along / 400.0 + 3.0)); let sway = (noised(tau / 23.0 + 11.0, along / 90.0 + 5.0) - 0.5) * 3.2; let tall = 0.46 * size * own * open;
  let shoal = min(1.75, pow(9.0 / max(deep, 0.6), 0.25)); let wants = tall * shoal; let holds = 0.36 * deep + 0.17 * min(1.0, own) * open * min(1.4, wind); let breaking = smoothstep(0.75, 1.25, wants / max(holds, 0.02)) * smoothstep(0.05, 0.3, open); let a = select(holds * (1.0 - 0.25 * exp(-(wants / max(holds, 1e-6) - 0.75) * 4.0)), wants, wants < holds * 0.75);
  let steep = smoothstep(0.06, 0.32, a / max(deep, 0.25)); let swell = crest(tau / ${num(PERIOD[0])} * TAU + sway, steep) * a * 1.55 - a * mix(0.75, 0.36, steep);
  let phi2 = tau / ${num(PERIOD[1])} * TAU + along * 0.055 + (noised(tau / 17.0 + 3.0, along / 50.0 + 21.0) - 0.5) * 4.0; let second = cos(phi2) * 0.13 * size * open * smoothstep(0.2, 2.5, deep) * (0.4 + 1.2 * noised(tau / 9.0 + 60.0, along / 45.0));
  var chop = 0.0; let calm = smoothstep(0.3, 3.5, deep) * mix(0.25, 1.0, open) * wind; for (var i = 0; i < ${CHOP.length}; i++) { let c = CHOP[i]; let k = TAU / c.x; let d = vec2f(WAY.x * cos(c.z) - WAY.y * sin(c.z), WAY.x * sin(c.z) + WAY.y * cos(c.z)); let n = f32(i); let p = dot(q, d) * k - sqrt(9.81 * k) * t + noised(q.x / (c.x * 2.3) + n * 7.0, q.y / (c.x * 2.3) + n * 13.0) * 5.0; chop += cos(p) * c.y * 0.22 * calm * (0.35 + 1.3 * noised(q.x / (c.x * 3.7) - t * 0.06 + n * 19.0, q.y / (c.x * 3.7) + n * 5.0)); }
  return vec2f(swell + second + chop, breaking);
}`;
/** First the height of every point: with it, how much it breaks, which way the waves go there, and the bed. */
export const seaHeights = (b: Bed): string => SURFACE_WGSL + sum(b) + WAKE_LOOK + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = i32(id.x) / ${SIDE}; let c = vec2i(i32(id.x) % ${SIDE}, i32(id.y)); let q = F.seaAt[k].xy + vec2f(c) * F.seaAt[k].z; let g = groundAt(q); if (g.bed > 3.0) { textureStore(oSum, id.xy, vec4f(-9.0, 0.0, 0.0, g.bed)); return; }
  var s = seaSum(q, g, F.air.w, F.sea.x); if (k < 2) { s.x += wakeAt(q) * smoothstep(0.05, 0.9, -g.bed); } let way = g.lean + WAY / FAST; textureStore(oSum, id.xy, vec4f(s, atan2(way.y, way.x), g.bed));
}`;
/** Then what needs its neighbours or the last frame: how it leans, foam, and wet sand. */
export const SEA_CARRY = SURFACE_WGSL + /* wgsl */ `
fn wasAt(q: vec2f, k0: i32) -> i32 { for (var k = k0; k < 3; k++) { let half = ${SIDE / 2 - 2}.0 * F.seaWas[k].z; let d = abs(q - F.seaWas[k].xy - half); if (max(d.x, d.y) < half) { return k; } } return -1; }
fn wasPlace(q: vec2f, k: i32) -> vec2f { return ((q - F.seaWas[k].xy) / F.seaWas[k].z + vec2f(0.5 + f32(k) * ${SIDE}.0, 0.5)) / vec2f(${SIDE * 3}.0, ${SIDE}.0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let k = i32(id.x) / ${SIDE}; let c = vec2i(i32(id.x) % ${SIDE}, i32(id.y)); let o = k * ${SIDE}; let at = vec2i(id.xy); let apart = F.seaAt[k].z; let q = F.seaAt[k].xy + vec2f(c) * apart; let s = textureLoad(heights, at, 0); let dt = clamp(F.clock.x, 0.0, 0.1);
  let l = textureLoad(heights, vec2i(max(c.x - 1, 0) + o, c.y), 0).x; let r = textureLoad(heights, vec2i(min(c.x + 1, ${SIDE - 1}) + o, c.y), 0).x; let d = textureLoad(heights, vec2i(at.x, max(c.y - 1, 0)), 0).x; let u = textureLoad(heights, vec2i(at.x, min(c.y + 1, ${SIDE - 1})), 0).x;
  var lean = vec2f(r - l, u - d) / (2.0 * apart); let covered = smoothstep(0.0, 0.03, s.x - s.w); var foam = 0.0; var wet = covered; /* how lately a hull has churned it: kept as wetness past 1 */ var slick = 0.0; var before = s.x; let k1 = select(-1, wasAt(q, k), F.sea.w < 0.5);
  if (k1 >= 0) {
    before = textureSampleLevel(seaWas, linear, wasPlace(q, k1), 0.0).x; let rise = (s.x - before) / max(dt, 0.004); let way = vec2f(cos(s.z), sin(s.z)); let go = way * clamp(s.x * 1.3, -0.7, 1.7) * covered; let q1 = q - go * dt; let k2 = max(wasAt(q1, k), 0); let old = textureSampleLevel(seaWas, linear, wasPlace(q1, k2), 0.0).w; let oldWet = textureSampleLevel(shoreWas, linear, wasPlace(q, k1), 0.0).y;
    // White is made on the front of a wave that is falling over, and by wind where the sea is steep. It thins out behind.
    let made = s.y * smoothstep(0.12, 0.75, rise) * smoothstep(-0.12, 0.10, s.x) + smoothstep(0.30, 0.55, length(lean)) * 0.5 + /* and all along the edge of what runs up the sand */ s.y * smoothstep(0.005, 0.05, rise) * (1.0 - smoothstep(0.02, 0.09, s.x - s.w)) * 0.8; let thin = 1.0 - smoothstep(0.0, 0.5, s.x - s.w); slick = max(0.0, oldWet - 1.0) * exp(-dt / 14.0) * covered; foam = max(old * exp(-dt / (mix(4.6, 2.4, thin) * (1.0 + 2.4 * slick))), saturate(made)) * mix(exp(-dt / 0.5), 1.0, covered); wet = max(covered, min(oldWet, 1.0) * exp(-dt / 45.0));
  }
  // Whatever has stirred the water since the last frame: hands, feet, a hull. It is drawn as foam, and dies away as foam does.
  if (k < 2 && covered > 0.0) { let n = u32(stirs[0].x); for (var i = 1u; i <= n; i++) { let e = stirs[i]; let d = distance(q, e.xy) / e.z; if (d < 1.0) { foam = max(foam, e.w * (1.0 - d * d)); } }${trails(STIRS + 1)} } wet += slick;
  if (s.w > 3.0) { lean = vec2f(0.0); foam = 0.0; wet = 0.0; }
  textureStore(oSea, at, vec4f(s.x, lean, foam)); textureStore(oShore, at, vec4f(s.w, wet, before, s.y));
}`;
/** The surface itself, drawn into the same buffer as the town. */
export const SEA_DRAW = SURFACE_WGSL + /* wgsl */ `
fn hash2(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn smooth2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), u.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + 1.0), u.x), u.y); }
fn spot2(p: vec2f) -> vec2f { return vec2f(hash2(p), hash2(p + 19.19)); }
${WEAR_WGSL.slice(WEAR_WGSL.indexOf("/** Rings where drops land"))}
${seaLook("linear")}${HULLS_LOOK}${RIPPLE_LOOK}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) now: vec4f, @location(2) was: vec4f };
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) slice: u32) -> Out {
  let ring = v / ${IN_SLICE + 1}u; let col = v % ${IN_SLICE + 1}u + slice * ${IN_SLICE}u; let a = f32(col) * ${(Math.PI * 2 / (SLICES * IN_SLICE)).toFixed(8)}; let near = max(1.2, abs(F.eye.y)) * 0.5; let r = near * (exp(f32(ring) * log(1.0 + F.seaAt[0].w / near) / ${RINGS}.0) - 1.0);
  let q = F.eye.xz + vec2f(cos(a), sin(a)) * r; let w = waterAt(q, 0.0); let P = vec3f(q.x, w.now.x + smoothstep(0.55, 0.95, w.now.w) * w.shore.w * max(0.0, heaped(q, F.air.w)) * saturate((w.now.x - w.shore.x) * 2.5) * (1.0 - smoothstep(20.0, 60.0, r)) + rippleAt(q).z, q.y); let B = vec3f(q.x, w.shore.z + P.y - w.now.x, q.y);
  let c = F.drawVP * vec4f(P, 1.0); return Out(vec4f(c.x, -c.y, F.lens.x, c.w), P, F.stillVP * vec4f(P, 1.0), F.prevVP * vec4f(B, 1.0));
}
struct Surface { @location(0) colour: vec4f, @location(1) motion: vec4f };
/** How far from the wall between two bubbles, 0 on it: foam that is thinning opens from the middle of each cell. */
fn cells(p: vec2f) -> f32 { let i = floor(p); let f = p - i; var a = 9.0; var b = 9.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let o = vec2f(f32(x), f32(y)); let d = o + 0.15 + 0.7 * spot2(i + o) - f; let l = dot(d, d); if (l < a) { b = a; a = l; } else if (l < b) { b = l; } } } return sqrt(b) - sqrt(a); }
/** Foam: a thick mat, then a net of ever thinner strings. Each size of hole goes before it is as small as a pixel, or foam seen from the air would sparkle. */
fn lace(q: vec2f, thick: f32, px: f32, t: f32) -> f32 {
  if (thick < 0.02) { return 0.0; } let bent = q + (vec2f(smooth2(q * 1.1 + t * 0.06), smooth2(q.yx * 1.1 + 40.0 - t * 0.05)) - 0.5) * 0.55 + (vec2f(smooth2(q * 4.3), smooth2(q.yx * 4.3 + 11.0)) - 0.5) * 0.14;
  let big = saturate(1.2 - px * 3.6); let mid = saturate(1.2 - px * 9.0); let fine = saturate(1.2 - px * 17.0); let patch_ = mix(0.5, smooth2(q * 0.55 + 7.0) * 0.6 + smooth2(q * 1.9) * 0.4, saturate(1.2 - px * 0.5));
  var n = 0.55; if (big > 0.0) { n = mix(n, 1.0 - smoothstep(0.0, 0.55, cells(bent * 1.25)), 0.55 * big); } if (mid > 0.0) { n = mix(n, 1.0 - smoothstep(0.0, 0.6, cells(bent * 4.1 + 3.0)), 0.42 * mid); } if (fine > 0.0) { n = mix(n, smooth2(bent * 21.0), 0.26 * fine); }
  let need = 1.0 - thick * (0.45 + 1.0 * patch_); let edge = mix(0.40, 0.09, mid); return smoothstep(need - edge, need + edge, n + 0.12) * smoothstep(0.02, 0.2, thick) * mix(1.0, 0.85, saturate(px));
}
/** The heap a falling wave makes, in metres: only drawn, for no swimmer would know it from the water. */
fn heaped(q: vec2f, t: f32) -> f32 { return (smooth2(q * 1.7 - t * 0.5) - 0.35) * 0.16 + (smooth2(q * 4.9 + t * 0.4) - 0.5) * 0.07; }
${FROTH}
@fragment fn fs(v: Out) -> Surface {
  let q = v.at.xz; let ax = dpdx(q); let ay = dpdy(q); let px = max(length(ax), length(ay)); let small = min(length(ax), length(ay)); let size = sqrt(px * small); let gap = distance(v.at, F.eye.xyz); let w = waterAt(q, log2(max(size, 1e-4) / 0.12) / 2.32);
  if (w.shore.x > w.now.x + mix(3.0, 0.0, smoothstep(50.0, 110.0, gap)) || insideHull(v.at)) { discard; }
  // The waves themselves, and on them the ripples that are too small to be shape.
  var lean = w.now.yz * saturate(24.0 / max(px, 0.01)); /* a film on the sand lies as the sand does, and no wave leans past what it can hold */ lean *= mix(0.12, 1.0, smoothstep(0.0, 0.22, w.now.x - w.shore.x)); lean *= min(1.0, 0.85 / max(length(lean), 1e-4)); let t = F.air.w; let blow = 0.35 + 0.35 * min(length(F.wind.xz), 4.0); var len = 2.3; var steep = 0.045 * blow; let calm = 0.35 + 0.65 * smoothstep(0.1, 1.5, w.now.x - w.shore.x);
  for (var i = 0; i < 8; i++) { let n = f32(i); let a = 0.62 + (fract(n * 0.61803 + 0.35) - 0.5) * 2.6; let d = vec2f(cos(a), sin(a)); let k = 6.2832 / len; let push = smooth2(q / (len * 1.9) + n * 7.3) * 6.0; let group = 0.35 + 1.3 * smooth2(q / (len * 3.3) - t * 0.07 + n * 3.1); let p = dot(d, q) * k - sqrt(9.81 * k + 0.00007 * k * k * k) * t + push; lean += d * steep * group * calm * cos(p) * (0.6 + 0.4 * sin(p)) * saturate(len / (size * 5.0) - 0.4); len *= 0.62; steep *= 1.0; }
  let stirred = rippleAt(q); lean += stirred.xy * saturate(1.3 - px * 4.0); if (F.sea.z > 0.0) { lean *= exp(-gap * 0.055); } // From below, little of it is seen past a room's length, and there it would only sparkle.
  let o = rings(q, t, size) * 0.30; let foam = saturate(max(lace(q, w.now.w, px, t), froth(q, stirred.w, px, t))); if (foam > 0.01) { let near = saturate(1.4 - px * 6.0); let e = 0.05; let h0 = heaped(q, t); let bump = vec2f(heaped(q + vec2f(e, 0.0), t) - h0, heaped(q + vec2f(0.0, e), t) - h0) / e * smoothstep(0.55, 0.95, w.now.w); let froth = vec2f(smooth2(q * 17.0) - 0.5, smooth2(q * 17.0 + 31.0) - 0.5) + (vec2f(smooth2(q * 55.0), smooth2(q * 55.0 + 31.0)) - 0.5) * saturate(1.4 - px * 60.0); lean = lean * (1.0 - 0.3 * foam) + (bump + froth * 0.6) * foam * near; } let n = normalize(vec3f(-lean.x - o.x, 1.0, -lean.y - o.y));
  /* Thick foam is heaped, not a sheet of paper. */ let heap = mix(0.40 * smooth2(q * 2.3 - t * 0.12) + 0.32 * smooth2(q * 9.0 + 9.0) + 0.28 * mix(0.5, smooth2(q * 38.0), saturate(1.4 - px * 40.0)), 0.5, saturate(px * 2.0)); return Surface(vec4f(sqrt(foam), select(1.0, 0.78, w.now.x - w.shore.x < 0.07 && w.now.x > w.shore.z + 1e-4), sqrt(0.50 + 0.50 * smoothstep(0.15, 0.8, heap)), encodeSurface(${WATER_ROUGH}, 0.0)), vec4f(octEncode(n), (v.now.xy / v.now.w - v.was.xy / v.was.w) * 0.5));
}`;
