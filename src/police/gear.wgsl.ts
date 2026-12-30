// What an officer's kit and clothes are made of, worked out where they are looked at. Kit comes from gear.ts painted as weapons
// are (which stuff, how rubbed, how open), in its own millimetres on the body at rest, so nothing swims as the body moves.
// Clothes are cut in tailor.ts: threads, seams, stitches and folds go by where a point lies on them at rest.
import { CLOTHS as CLOTH_TABLE } from "../clothes/cloths.js";
import { ink } from "./force.js";
import { MOTOR_MOVED } from "./police.wgsl.js";
/** Material.more.z: kit; and clothes from the first to the last, by cloth (shirt, shell, nylon, hide, wool, and the drill of trousers), trunk or arm, her or him. */
export const GEAR = 45, UNIFORM_FIRST = 46, UNIFORM_LAST = 69, UNIFORM_TAPE = 57;
export const CLOTHS = ["shirt", "shell", "nylon", "hide", "wool", "drill"] as const;
/** What each is in the table of cloths (clothes/cloths.ts). Hide has no threads, and is never asked for any. */
const WOVEN = (["duty", "softshell", "ballistic", "duty", "serge", "drill"] as const).map((n) => CLOTH_TABLE[n]), n6 = (v: number): string => v.toFixed(6);
export const clothCode = (cloth: string, arm: boolean, sex: string): number => UNIFORM_FIRST + Math.max(0, CLOTHS.indexOf(cloth as (typeof CLOTHS)[number])) * 4 + (arm ? 2 : 0) + (sex === "m" ? 1 : 0);
export const GEAR_WGSL = /* wgsl */ `
/** Two ways along a face, by which way it looks. */
fn lying(n: vec3f, p: vec3f) -> vec2f { let a = abs(n); return select(select(p.xy, p.zy, a.x > a.z), p.xz, a.y > a.x && a.y > a.z); }
fn leaning(n: vec3f, d: vec2f) -> vec3f { let a = abs(n); return select(select(vec3f(d, 0.0), vec3f(0.0, d.y, d.x), a.x > a.z), vec3f(d.x, 0.0, d.y), a.y > a.x && a.y > a.z); }
/** Threads over and under each other, \`size\` apart: how high, and which way it leans. */
fn woven(q: vec2f, size: vec2f, px: f32) -> vec3f { let u = q / size; let odd = (floor(u.x) + floor(u.y)) % 2.0; let f = fract(u) - 0.5; let over = abs(odd) > 0.5; let r = select(f.x, f.y, over); let seen = saturate(1.5 - px / min(size.x, size.y) * 3.4); let h = 1.0 - 4.0 * r * r; let lean = select(vec2f(-8.0 * r, 0.0), vec2f(0.0, -8.0 * r), over); return vec3f(mix(0.62, h, seen), lean * seen); }
fn gear(kind: i32, own: vec3f, n0: vec3f, worn: f32, open_: f32, px: f32) -> Steel {
  if (kind < 16) { var w = steel(kind, own, n0, worn, open_, px); if (n0.y > 0.3 && !w.metal) { w.c = mix(w.c, vec3f(0.12, 0.112, 0.10), 0.10 * smooth3(own * 0.4)); } return w; }
  var s = Steel(vec3f(0.02), 0.6, false, n0, 0.0); let q = own; let blot = smooth3(q * 0.06) * 0.6 + smooth3(q * 0.23 + 4.0) * 0.4; let fine = soft3(q * 1.7, px * 1.7); let grit = soft3(q * 5.0 + 9.0, px * 5.0); let uv = lying(n0, q); let rub = smoothstep(0.55, 1.0, worn * (0.60 + 0.55 * blot + 0.35 * (fine - 0.5)));
  switch (kind) {
    case 16: { let w = woven(uv, vec2f(1.5, 1.05), px); s.c = vec3f(0.0155, 0.0155, 0.0175) * (0.55 + 0.70 * w.x) * (0.85 + 0.3 * blot); s.n = n0 + leaning(n0, w.yz) * 0.055; s.rough = 0.80; /* Ends of threads stand up along an edge that rubs. */ s.c = mix(s.c, vec3f(0.050, 0.050, 0.054), rub * (0.35 + 0.65 * grit)); }
    case 17: { let g = smooth3(q * 1.5) * 0.6 + smooth3(q * 3.4 + 5.0) * 0.4; let pore = mix(0.75, smoothstep(0.22, 0.60, g), saturate(1.5 - px * 1.8)); s.c = vec3f(0.0135, 0.0125, 0.012) * (0.78 + 0.30 * pore) * (0.86 + 0.28 * blot); s.rough = 0.36 + 0.06 * (1.0 - pore) + 0.07 * blot; s.n = n0 - bumps(q, 1.5, px) * 0.09; s.c = mix(s.c, vec3f(0.036, 0.028, 0.023), rub * 0.6); s.rough = mix(s.rough, 0.44, rub); }
    case 18, 19: { let far = saturate(1.35 - px * 1.6); let rib = sin((uv.x + uv.y) * 5.2); let nap = soft3(q * 2.6, px * 2.6); s.c = select(${ink("night", 0.85)}, ${ink("petrol", 0.8)}, kind == 18) * (0.86 + 0.22 * nap + 0.10 * rib * far) * (0.90 + 0.2 * blot); s.rough = 0.92; s.n = n0 - bumps(q, 2.6, px) * 0.10 + leaning(n0, vec2f(cos((uv.x + uv.y) * 5.2))) * 0.045 * far; s.c = mix(s.c, s.c * 1.7 + 0.004, rub * 0.7); }
    case 20: { s.c = ${ink("coral", 0.82)} * (0.88 + 0.16 * blot); s.rough = 0.26 + 0.06 * grit; }
    case 21: { s.c = ${ink("white", 0.95)} * (0.93 + 0.06 * blot); s.rough = 0.17 + 0.07 * blot; }
    case 22: { s.c = ${ink("petrol", 0.88)} * (0.85 + 0.3 * smooth3(q * 0.35)); s.rough = 0.105; }
    case 23: { let w = woven(uv, vec2f(0.8, 0.8), px); s.c = vec3f(0.56, 0.57, 0.56) * (0.86 + 0.16 * w.x); s.rough = 0.46; }
    case 24: { s.metal = true; let hair_ = smooth2(vec2f(uv.x * 0.6 + uv.y * 7.0, uv.x * 0.25)); s.c = vec3f(0.44, 0.43, 0.41) * (0.88 + 0.12 * blot); s.rough = 0.17 + 0.10 * hair_ * saturate(1.4 - px * 7.0) + 0.09 * blot; s.c *= mix(1.0, 0.45, smoothstep(0.62, 0.9, smooth3(q * 0.42 + 2.0)) * (1.0 - worn) * 0.35); s.n = n0 - bumps(q, 0.7, px) * 0.02; }
    case 25: { let line_ = 0.90 + 0.10 * sin(uv.y * 14.0) * saturate(1.4 - px * 3.0); s.c = vec3f(0.12, 0.62, 0.64) * line_; s.rough = 0.12; s.glow = 0.16 * line_; }
    case 26: { s.c = vec3f(1.0, 0.09, 0.045); s.rough = 0.22; s.glow = 0.10 + 1.5 * smoothstep(0.35, 0.0, abs(fract(F.air.w * 0.5) - 0.5) - 0.12); }
    case 27: { s.c = vec3f(0.08, 1.0, 0.30); s.rough = 0.22; s.glow = 0.7; }
    case 32: { s.c = vec3f(1.0, 0.95, 0.86); s.rough = 0.2; s.glow = 7.0; }
    case 28: { s.c = vec3f(0.60, 0.385, 0.016) * (0.90 + 0.16 * blot); s.rough = 0.42 + 0.07 * grit; s.n = n0 - bumps(q, 2.6, px) * 0.16; s.c = mix(s.c, vec3f(0.68, 0.54, 0.20), rub * 0.5); s.c *= 1.0 - 0.14 * smoothstep(0.40, 0.95, blot) * (1.0 - worn); }
    case 29: { s.c = vec3f(0.066, 0.068, 0.074) * (0.75 + 0.5 * soft3(q * 4.0, px * 4.0)); s.rough = 0.62; }
    case 30: { s.c = vec3f(0.011) * (0.5 + 1.1 * soft3(q * 3.4, px * 3.4)); s.rough = 0.95; s.n = n0 - bumps(q, 3.4, px) * 0.35; }
    default: { s.c = vec3f(0.027, 0.033, 0.040) * (0.92 + 0.14 * blot); s.rough = 0.36 + 0.06 * grit; s.n = n0 - bumps(q, 3.2, px) * 0.09; let bare = max(rub, smoothstep(0.93, 0.985, smooth2(vec2f(q.y * 1.9 + q.x * 0.6, q.z * 0.12 + 3.0))) * smoothstep(0.5, 0.75, blot) * 0.12); s.c = mix(s.c, vec3f(0.085, 0.090, 0.095), bare * 0.7); }
  }
  // Dust lies on what faces up and in what a brush misses.
  if (kind < 20 || kind > 27) { let lies = smoothstep(0.2, 0.9, n0.y) * 0.11 + (1.0 - open_) * 0.10; s.c = mix(s.c, vec3f(0.14, 0.13, 0.115), lies * smooth3(q * 0.33 + 3.0)); }
  s.c *= mix(0.3, 1.0, open_); s.n = normalize(s.n); return s;
}
/** Light that beads of glass send back where it came from: from a lamp near the line to the eye it blazes, whatever way the cloth is turned. */
fn returned(P: vec3f, N: vec3f) -> vec3f {
  let to = normalize(F.eye.xyz - P); var e = vec3f(0.0); for (var i = 0; i < i32(F.more.y); i++) { let p = F.dynPos[i]; let a = F.dynDir[i]; let d = p.xyz - P; let r2 = dot(d, d); let c = -dot(d, a.xyz); let near = dot(d, to); /* Beyond the beam, beside it, or not behind the eye: nothing comes back. */ if (r2 >= p.w * p.w || near <= 0.0 || near * near <= 0.81 * r2 || (a.w > 0.0 && (c <= 0.0 || c * c <= a.w * a.w * r2))) { continue; } let l = d / sqrt(r2); let far = r2 / (p.w * p.w); let w = clamp(1.0 - far * far, 0.0, 1.0); e += F.dynColour[i].rgb * smoothstep(a.w, a.w + 0.12, -dot(l, a.xyz)) * smoothstep(0.05, 0.45, dot(N, l)) * smoothstep(0.90, 0.995, dot(l, to)) * w * w / (r2 + 1.0); } return e * 4.5;
}
/** Whether a dot of the picture shows that light or how the cloth is lit otherwise: more of them the further the one outdoes the other, so that it has no edge. */
fn blazes(most: f32, clip: vec2f) -> bool { let plain = 0.10 + 0.7 * dot(F.zenith.rgb, vec3f(0.33)) + 0.25 * dot(F.keyColour.rgb, vec3f(0.33)); return smoothstep(plain, plain * 5.0, most) > fract(52.9829189 * fract(dot(clip + 5.588238 * (F.eye.w % 64.0), vec2f(0.06711056, 0.00583715)))); }
`;
export const CUT_WGSL = /* wgsl */ `
// Shoulder, elbow and wrist (hers left, right, then his), and the height of the armpit, the waist and the neck.
const ARM = array<vec3f, 12>(vec3f(0.149, 1.267, 0.021), vec3f(0.179, 1.037, 0.009), vec3f(0.185, 0.836, 0.069), vec3f(0.149, 1.267, 0.021), vec3f(0.190, 1.040, 0.040), vec3f(0.196, 0.853, 0.136), vec3f(0.183, 1.400, 0.019), vec3f(0.232, 1.152, 0.0), vec3f(0.258, 0.911, 0.112), vec3f(0.183, 1.400, 0.019), vec3f(0.243, 1.154, 0.034), vec3f(0.267, 0.937, 0.188));
const CUT = array<vec3f, 2>(vec3f(1.172, 0.907, 1.357), vec3f(1.285, 1.031, 1.511));
/** Of each: one thread's width along and across (m), how much paler the threads across, how uneven; then twill or not, loose fibre, creasing, thickness (m). */
const WOVEN_A = array<vec4f, 6>(${WOVEN.map((t) => `vec4f(${n6(1 / (t.along * 100))}, ${n6(1 / (t.across * 100))}, ${n6(t.white)}, ${n6(t.uneven)})`).join(", ")});
const WOVEN_B = array<vec4f, 6>(${WOVEN.map((t) => `vec4f(${t.way === "twill" ? "1.0" : "0.0"}, ${n6(t.hair)}, ${n6(t.crease)}, ${n6(t.thick / 1000)})`).join(", ")});
/** Threads over and under each other close to, a twill's slant and thick places in the yarn from a step or two, loose fibre: how light, and how far it stands out (m). \`at\` is the plain place on the cloth: a weave that turns back on itself is given
 * by \`uv\`, but its yarn does not turn with it, or every thick place would have its mirror beside it. */
fn threads(i: i32, uv: vec2f, at: vec2f, px: f32) -> vec2f {
  let A = WOVEN_A[i]; let B = WOVEN_B[i]; let twill = B.x > 0.5; let a = uv.x / A.x; let b = uv.y / A.y; let ia = floor(a); let ib = floor(b); let q = ia + ib; let warp = select(step(0.5, fract(q * 0.5)), step(0.34, fract(q / 3.0)), twill); let fine = shows(max(A.x, A.y) * 1.6, px);
  let ra = sin(fract(a) * 3.1416); let rb = sin(fract(b) * 3.1416); let up = mix(rb * sqrt(max(ra, 0.0)), ra * sqrt(max(rb, 0.0)), warp); let ends = mix(hash2(vec2f(ib, 7.0)), hash2(vec2f(ia, 3.0)), warp) - 0.5; var k = mix(1.0, (0.74 + 0.40 * up) * (1.0 + 0.5 * A.w * ends) * (1.0 + A.z * mix(1.4, -0.7, warp)), fine);
  if (twill) { k *= 1.0 + 0.11 * sin((a + b) * 2.0944) * shows(A.x * 2.1, px) * (1.0 - fine); } let fleck = smooth2(vec2f(at.x / (A.x * 1.7), at.y * 85.0)) + smooth2(vec2f(at.x * 70.0, at.y / (A.y * 1.7) + 9.0)) - 1.0; let bars = smooth2(vec2f(at.x * 330.0, at.y * 11.0)) + smooth2(vec2f(at.x * 9.0, at.y * 300.0 + 4.0)) - 1.0;
  k *= 1.0 + A.w * (0.40 * fleck * shows(A.x * 3.6, px) + 0.26 * bars * shows(0.0062, px)); k *= 1.0 + 0.30 * B.y * (smooth2(at * 2100.0) - 0.5) * shows(0.0008, px) + 0.22 * B.y * (smooth2(at * 420.0) - 0.5) * shows(0.0026, px); return vec2f(k, 0.30 * B.w * up * fine);
}
/** A seam: a groove, puckered, with a row of stitches \`by\` to one side or both. */
fn seam(d: f32, along: f32, by: f32, both: bool, px: f32) -> vec3f { let pucker = smooth2(vec2f(along * 150.0, 3.0)); let e = select(d, abs(d), both); return vec3f(line(d, 0.0010, px), stitch(e - by, along, px), pucker * bell(d, 0.006)); }
/** A fold in cloth: round on top, and it runs out without an edge. */
fn fold(n: f32) -> f32 { let k = 0.5 - 0.5 * cos(6.2832 * saturate(n)); return k * k; }
/** Colour, and how far the cloth stands out, in metres. */
fn uniformed(code: i32, P: vec3f, N: vec3f, rim: f32, px: f32, base: vec3f) -> vec4f {
  let k = code - ${UNIFORM_FIRST}; let cloth = k / 4; let arm = (k / 2) % 2 == 1; let sex = k % 2; var c = base; var h = 0.0; let cut = CUT[sex]; let x = abs(P.x); let top = max(base.r, max(base.g, base.b)); let bright = min(base.r, min(base.g, base.b)) > top * 0.90 && top > 0.5;
  let a = abs(N); let uv = select(select(P.xy, P.zy, a.x > a.z), P.xz, a.y > a.x && a.y > a.z); let grain = smooth2(uv * 7.0) * 0.6 + smooth2(uv * 27.0 + 9.0) * 0.4; let soft = select(1.8 * WOVEN_B[cloth].z, 0.60, cloth == 3); var s = vec3f(0.0); let warp = smooth3(P * 8.0);
  if (cloth == 5) { // Trousers: a crease pressed down the front and the back of each leg, folds behind the knee, from the fork and over the shoe.
    let L = u32(sex) * 4u; let hip = LEGS[L]; let knee = LEGS[L + 1u]; let foot = LEGS[L + 2u]; let tall = LEGS[L + 3u]; let p = vec3f(x, P.yz); let front = P.z > 0.02; let axis = select(mix(hip.xz, knee.xz, saturate((hip.y - p.y) / (hip.y - knee.y))), mix(knee.xz, foot.xz, saturate((knee.y - p.y) / (knee.y - foot.y))), p.y < knee.y); let q = p.xz - axis; let ang = atan2(q.y, q.x); let r = length(q); let down = hip.y - p.y; let upper = p.y > hip.y - 0.02;
    let bent = smooth2(vec2f(p.y * 64.0 + sin(ang) * 1.3 + warp * 2.2, ang * 0.8 + 3.0)); let broke = smooth2(vec2f(p.y * 44.0 + sin(ang + 1.0) * 1.1 + warp * 3.0, ang * 0.9 + 4.0)); let fork = smooth2(vec2f((x * 0.9 + p.y) * 25.0 + warp * 2.0, (x - p.y) * 5.0)); let pipe = smooth2(vec2f(ang * 1.9 + warp * 0.7, p.y * 2.2));
    h += soft * (fold(bent) * 0.0044 * bell(p.y - knee.y, 0.070) * (0.55 - 0.45 * sin(ang)) + fold(broke) * 0.0052 * bell(p.y - foot.y - 0.050, 0.055) + fold(fork) * 0.0042 * bell(down, 0.075) + fold(pipe) * 0.0026 * smoothstep(0.02, 0.16, down));
    let press_ = min(abs(ang - 1.5708), abs(ang + 1.5708)) * r; let kept = smoothstep(0.03, 0.14, down) * (1.0 - 0.55 * bell(p.y - knee.y, 0.06)); h += 0.0016 * kept * max(0.0, 1.0 - press_ / 0.013); c *= 1.0 + 0.16 * kept * line(press_, 0.0009, px);
    if (q.x > 0.0) { s = seam(abs(ang) * r, p.y, 9.0, true, px); } else if (p.y < tall.z) { s = seam((3.14159 - abs(ang)) * r, p.y, 9.0, true, px); } if (p.y > tall.z - 0.01) { s = max(s, seam(x, p.y, 0.003, false, px)); }
    let v = select(tall.y, tall.x, front) - 0.036 - p.y; if (front && v > 0.0 && v < 0.165 && q.x > -0.02) { let mouth = max(ang, 0.0) * r - 0.040 * (1.0 - v / 0.165); s = max(s, seam(mouth, v, 0.006, false, px)); h += 0.0006 * smoothstep(0.0, 0.002, mouth); } if (!front && x > 0.030 && x < 0.125) { s = max(s, vec3f(line(v - 0.062, 0.0011, px), max(stitch(v - 0.057, x, px), stitch(v - 0.075, x, px)), 0.0)); }
    if (upper && rim < 0.036) { h += 0.0010; let loop_ = min(select(9.0, abs(x - 0.078), front), select(9.0, min(x, abs(x - 0.105)), !front)) - 0.0055; h += 0.0014 * smoothstep(0.0010, -0.0010, loop_); s = max(s, vec3f(line(loop_, 0.0008, px), stitch(rim - 0.0335, x, px), 0.0)); } s = max(s, vec3f(select(0.0, 0.8 * line(rim - 0.036, 0.0009, px), upper), 0.0, 0.0)); if (!upper) { h += 0.0004 * smoothstep(0.031, 0.028, rim); }
  } else if (arm) {
    let o = sex * 6 + select(0, 3, P.x < 0.0); let p = vec3f(x, P.yz); let A = ARM[o]; let E = ARM[o + 1]; let W = ARM[o + 2]; let u = normalize(E - A); let w = normalize(W - E); let up = dot(p - A, u); let l1 = distance(A, E); let past = dot(p - E, w); /* Round the elbow the one axis goes over into the other: changed at once, folds and seams broke there in a ragged black ring. */ let low = smoothstep(-0.055, 0.055, (up - l1 + past) * 0.5); let along = mix(up, l1 + past, low); let mid = mix(A + u * up, E + w * past, low); let q = p - mid; let round = atan2(q.z, q.x); let r = length(q); let l2 = distance(E, W);
    // Rings of slack inside the elbow and above the cuff; long drags from the point of the shoulder.
    let ring_ = smooth2(vec2f(along * 58.0 + sin(round * 1.0 + along * 21.0) * 1.1 + warp * 3.0, round * 0.9)); let tight = smooth2(vec2f(along * 96.0 + sin(round * 2.0) * 0.8 + warp * 4.0, round * 1.3 + 5.0)); let drag = smooth2(vec2f(round * 3.4 + along * 9.0, along * 5.0 + 2.0));
    h += soft * (fold(ring_) * (0.0062 * bell(along - l1, 0.075) * (0.55 + 0.45 * cos(round - 1.2)) + 0.0052 * bell(along - l1 - l2 + 0.045, 0.040) + 0.0011) + fold(tight) * 0.0021 * (bell(along - l1, 0.05) + bell(along - l1 - l2 + 0.03, 0.03)) + fold(drag) * 0.0032 * bell(along - 0.06, 0.09));
    // Under the arm the sleeve is closed; a second seam runs down the back of a jacket's.
    let under_ = (3.14159 - abs(round)) * r; s = seam(under_, along, 0.003, true, px); if (cloth == 1 || cloth == 3) { let t = seam((round + 1.25) * r, along, 0.0035, false, px); s = max(s, t); let cap_ = seam(along - 0.030 - 0.018 * cos(round), round * r, 0.0035, false, px); s = max(s, cap_); }
  } else {
    let y = P.y - cut.y; let round = atan2(P.z - 0.02, x); let back = P.z < 0.02; let arc = round * 0.15;
    // Slack over the belt, slanting pulls from the armpit, a long one between the shoulder blades.
    let slack = smooth2(vec2f(P.x * 9.0 + P.z * 7.0 + warp * 1.0, P.y * 52.0 + sin(P.x * 11.0 + P.z * 9.0) * 1.3 + warp * 2.4)); let pull = smooth2(vec2f((x * 0.9 + P.y) * 27.0 + warp * 2.0, (x - P.y) * 6.0)); let hang_ = smooth2(vec2f(atan2(P.z, P.x) * 5.5 + warp * 0.8, P.y * 3.0));
    h += soft * (fold(slack) * (0.0068 * bell(y - 0.050, 0.050) + 0.0010) + fold(pull) * 0.0056 * bell(P.y - cut.x + 0.025, 0.075) * smoothstep(0.055, 0.13, x) + fold(hang_) * 0.0044 * bell(y - 0.13, 0.10));
    let side = P.z - 0.012; if (x > 0.08) { s = seam(side, P.y, 0.003, false, px); }
    if (cloth == 0) { if (back) { s = max(s, seam(P.y - cut.x - 0.070 + 0.10 * x, x, 0.003, false, px)); let pleat = seam(x - 0.016 - 0.02 * (cut.x + 0.07 - P.y), P.y, 9.0, false, px); if (P.y < cut.x + 0.068) { s = max(s, vec3f(pleat.x * 0.8, 0.0, pleat.z)); h -= 0.0012 * smoothstep(0.004, 0.0, x - 0.016) * bell(P.y - cut.x, 0.16); } } }
    if (cloth == 1 || (cloth == 3 && P.y > cut.y)) { let panel = x - (0.098 + 0.030 * bell(P.y - cut.x + 0.02, 0.09) - 0.010 * smoothstep(0.0, 0.10, P.y - cut.x)); s = max(s, seam(panel, P.y, 0.0035, true, px)); let yoke = P.y - cut.x - 0.078 + select(0.25, 0.10, back) * x * x * 8.0; s = max(s, seam(yoke, x, 0.0035, false, px)); c *= mix(1.0, 0.80, smoothstep(0.0005, -0.0005, panel - 0.002) * 0.0 + smoothstep(-0.0005, 0.0005, panel) * smoothstep(0.0, -0.004, yoke)); }
    if (cloth == 4) { /* A tailored coat: a dart below the breast, a seam down the back, and the mouths of its pockets. */ if (back) { s = max(s, seam(x, P.y, 9.0, true, px)); } else { let dart = x - 0.072 - 0.05 * (cut.x - P.y); if (P.y < cut.x - 0.02) { s = max(s, vec3f(seam(dart, P.y, 9.0, true, px).x * 0.7, 0.0, 0.2 * bell(dart, 0.006))); } let hip = P.y - cut.y + 0.045 + 0.15 * (x - 0.10); if (x > 0.062 && x < 0.135) { s = max(s, seam(hip, x, 0.004, true, px)); } } }
    if (P.y > cut.x + 0.075) { let q = P.z - select(0.006, 0.004, sex == 1); s = max(s, seam(q, x, 0.003, false, px) * step(0.05, x)); } h += 0.0;
  }
  if (cloth != 3) { /* A dress coat's wool turns its slant every eight threads or so: a herringbone. */ var q = uv; if (cloth == 4) { q.x = (0.5 - abs(fract(uv.x / 0.0170) - 0.5)) * 0.0170; } let t = threads(cloth, q, uv, px); c *= t.x; h += t.y; if (cloth == 2 && bright) { /* Tape of glass beads, scored in diamonds. */ let d = abs(fract(vec2f(uv.x + uv.y, uv.x - uv.y) / 0.0056) - 0.5); c = base * (0.90 + 0.14 * smooth2(uv * 900.0) * shows(0.0011, px)) * (1.0 - 0.16 * line(min(d.x, d.y), 0.05, px / 0.0056) * shows(0.0056, px)); } }
  else { /* Hide: pebbles with creases between them, finer where it bends, and rubbed pale on the high places. */ let q = P * 1000.0; let g = smooth3(q * 0.95) * 0.6 + smooth3(q * 2.3 + 5.0) * 0.4; let seen = shows(0.0022, px); let pore = mix(0.72, smoothstep(0.25, 0.62, g), seen); let blot = smooth3(P * 24.0); c *= (0.70 + 0.36 * pore) * (0.84 + 0.32 * blot); h += 0.00011 * pore * seen; }
  c *= 0.90 + 0.18 * grain;
  // Edges turned under and sewn twice; they stand a little proud and go pale where they rub.
  if (rim < 0.060 && cloth != 5) { let run = uv.x + uv.y; let sew = max(stitch(rim - 0.0030, run, px), select(stitch(rim - 0.0092, run, px), 0.0, bright)); s.y = max(s.y, sew); h += 0.0007 * smoothstep(0.0125, 0.0105, rim); c *= 1.0 - 0.30 * line(rim - 0.0118, 0.0007, px) * select(1.0, 0.0, bright); c = mix(c, c * 1.18 + 0.003, bell(rim, 0.0016) * (0.4 + 0.6 * grain)); }
  let thread = mix(base * 1.35 + 0.006, base * 0.62, step(0.18, top)); c = mix(c * (1.0 - 0.55 * s.x), thread, saturate(s.y) * 0.80); h += 0.00035 * s.y - 0.0009 * s.x + 0.0007 * s.z; return vec4f(max(c, vec3f(0.002)), h);
}`;
/** On a body: kit is stiff, so its lean is carried from the body at rest to where it is now by how both lie in the picture. */
export const GEAR_POSED = /* wgsl */ `if (more == ${GEAR}) {
    let Nr = normalize(cross(Rx, Ry) + vec3f(1e-14)); let Nw = normalize(cross(Wx, Wy) + vec3f(1e-14)); let s = gear(i32(v.tint.x * 32.0 + 0.5), v.at * 1000.0, Nr, v.tint.y, v.tint.z, size * 600.0); let lean = s.n - Nr * dot(s.n, Nr); let aa = dot(Rx, Rx); let ab = dot(Rx, Ry); let bb = dot(Ry, Ry); let det = aa * bb - ab * ab; let u = dot(lean, Rx); let w = dot(lean, Ry); if (det > aa * bb * 1e-4) { n = normalize(n + (Wx * (u * bb - w * ab) + Wy * (w * aa - u * ab)) / det); } _ = Nw;
    c = s.c; rough = s.rough; metal = s.metal; g_ = s.glow; if (i32(v.tint.x * 32.0 + 0.5) == 23) { let b = returned(v.world, n); let most = max(b.r, max(b.g, b.b)); if (blazes(most, v.clip.xy)) { g_ = most; c = mix(c, b / most, 0.6); } }
  } else if (more >= ${UNIFORM_FIRST} && more <= ${UNIFORM_LAST}) { let top = max(c.r, max(c.g, c.b)); if (more >= ${UNIFORM_FIRST + 8} && more <= ${UNIFORM_TAPE} && top > 0.5 && min(c.r, min(c.g, c.b)) > top * 0.90) { let b = returned(v.world, n); let most = max(b.r, max(b.g, b.b)); if (blazes(most, v.clip.xy)) { g_ = most; } } }`;
/** The same kit as a stiff thing of its own, and the motorbike: on the nearest of the officers in a crowd, and in a hand. */
export const GEAR_MOVED = /* wgsl */ `if (more == ${GEAR}) { let M = matrices[v.mine]; let kind_ = i32(v.tint.x * 32.0 + 0.5); let s = gear(kind_, v.own * 1000.0, normalize(v.ownN), v.tint.y, v.tint.z, fine_); c = s.c; rough = s.rough; metal = s.metal; g_ = s.glow; n = normalize(M[0].xyz * s.n.x + M[1].xyz * s.n.y + M[2].xyz * s.n.z); if (kind_ == 23) { let b = returned(v.at, n); let most = max(b.r, max(b.g, b.b)); if (blazes(most, v.clip.xy)) { g_ = most; } } } else if (more == ${UNIFORM_TAPE}) { /* Tape on somebody in the street. */ let top = max(c.r, max(c.g, c.b)); if (top > 0.5 && min(c.r, min(c.g, c.b)) > top * 0.90) { let b = returned(v.at, n); let most = max(b.r, max(b.g, b.b)); if (blazes(most, v.clip.xy)) { g_ = most; } } }` + MOTOR_MOVED;
