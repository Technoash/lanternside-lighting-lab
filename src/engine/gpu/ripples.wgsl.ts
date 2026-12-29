// What a swimmer does to the water: the same waves as a hull's wake (wake.wgsl.ts), on a square with points a hand apart, so
// that a kick, a hand going in and a head pushing through each make their own. The square drifts with the water it is in. Each point also keeps the white
// it was left with: air beaten in, which goes up and bursts.
import { PULLED, ROUND_ABOUT } from "./wake.wgsl.js";
/** Points along the square's side, and metres between them. */ export const RIPPLE_SIDE = 256, RIPPLE_APART = 0.075;
/** Most things that press on it in one frame. */ export const PRESSERS = 28;
/** `ripOf`: [corner x, z, metres apart, 1 if there is any], [points moved x, z, seconds, how many press], [how far the water has carried it x, z, 0, 0], then for each [middle x, z, ahead x, z], [half long, half wide, how hard it presses, as metres of water (less than nought: it lifts), how white it leaves it]. */
export const RIPPLE_STEP = /* wgsl */ `
const N = ${RIPPLE_SIDE}; const R = ${ROUND_ABOUT}; ${PULLED}
fn tall(i: i32) -> f32 { let w = ripWas[i]; return w.x + w.z; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let src = p + vec2i(ripOf[1].xy); let a = ripOf[0].z; let dt = ripOf[1].z; var h = 0.0; var v = 0.0; var white = 0.0; let i = src.y * N + src.x;
  if (all(src >= vec2i(R)) && all(src < vec2i(N - R))) {
    let o = ripWas[i]; var s = tall(i) * PULL[0]; for (var k = 1; k <= R; k++) { s += (tall(i + k) + tall(i - k) + tall(i + k * N) + tall(i - k * N)) * PULL[k]; }
    for (var y = 1; y <= R; y++) { for (var x = 1; x <= R; x++) { let w = PULL[y * (R + 1) + x]; if (w == 0.0) { continue; } s += (tall(i + y * N + x) + tall(i + y * N - x) + tall(i - y * N + x) + tall(i - y * N - x)) * w; } }
    let n = 0.25 * (ripWas[i + 1] + ripWas[i - 1] + ripWas[i + N] + ripWas[i - N]); v = (o.y - 9.81 / a * s * dt + (n.y - o.y) * min(0.5, dt * 2.0)) * exp(-dt * 0.45); h = (o.x + v * dt) * exp(-dt * 0.1);
    white = max(0.0, mix(o.w, n.w, min(0.4, dt * 1.6)) * exp(-dt * 0.75) - dt * 0.05);
  }
  let q = ripOf[0].xy + vec2f(p) * a; let n = u32(ripOf[1].w); var press = 0.0;
  for (var j = 0u; j < n; j++) { let A = ripOf[3u + j * 2u]; let B = ripOf[4u + j * 2u]; let d = q - A.xy; let far = max(B.x, B.y); if (dot(d, d) > far * far * 5.0) { continue; } let u = dot(d, A.zw) / B.x; let s = (d.x * A.w - d.y * A.z) / B.y; let e = exp(-(s * s + u * u) * 1.4); press += B.z * e; white = max(white, B.w * smoothstep(0.15, 0.75, e)); }
  let rim = f32(min(min(p.x, p.y), min(N - 1 - p.x, N - 1 - p.y))); let keep = mix(0.82, 1.0, smoothstep(2.0, 24.0, rim)); ripNow[p.y * N + p.x] = vec4f(clamp(h * keep, -0.3, 0.3), clamp(v * keep, -3.0, 3.0), press, min(white * keep, 1.0));
}`;
/** How it looks at a place: which way it leans, how much higher it stands, and how white it is. Needs `ripOf` and `ripNow`. Smoothed over three points each way. */
export const RIPPLE_LOOK = /* wgsl */ `
fn rippleAt(q: vec2f) -> vec4f {
  if (ripOf[0].w < 0.5) { return vec4f(0.0); } let p = (q - ripOf[0].xy) / ripOf[0].z; if (any(p < vec2f(2.0)) || any(p > vec2f(${RIPPLE_SIDE - 3}.0))) { return vec4f(0.0); }
  let i = floor(p + 0.5); let f = p - i; let lo = 0.5 - f; let hi = 0.5 + f; let wx = vec3f(0.5 * lo.x * lo.x, 0.75 - f.x * f.x, 0.5 * hi.x * hi.x); let wy = vec3f(0.5 * lo.y * lo.y, 0.75 - f.y * f.y, 0.5 * hi.y * hi.y); let sx = vec3f(-lo.x, -2.0 * f.x, hi.x); let sy = vec3f(-lo.y, -2.0 * f.y, hi.y); let j = vec2i(i); var o = vec4f(0.0);
  for (var y = 0; y < 3; y++) { for (var x = 0; x < 3; x++) { let c = ripNow[(j.y + y - 1) * ${RIPPLE_SIDE} + j.x + x - 1]; o += vec4f(c.x * sx[x] * wy[y], c.x * wx[x] * sy[y], c.x * wx[x] * wy[y], c.w * wx[x] * wy[y]); } } return vec4f(o.xy / ripOf[0].z, o.zw);
}`;
/** Its white: beaten small, unlike what the waves leave. Bubbles in clots and strings where it thins, and under them a paleness of air still coming up. Needs what the sea is drawn with (lace, cells, smooth2). */
export const FROTH = /* wgsl */ `
fn froth(q0: vec2f, thick: f32, px: f32, t: f32) -> f32 {
  if (thick < 0.015) { return 0.0; } let q = q0 - ripOf[2].xy; let bent = q + (vec2f(smooth2(q * 3.1 + t * 0.12), smooth2(q.yx * 3.1 + 20.0 - t * 0.1)) - 0.5) * 0.30 + (vec2f(smooth2(q * 11.0), smooth2(q.yx * 11.0 + 5.0)) - 0.5) * 0.07; let mid = saturate(1.3 - px * 9.0); let fine = saturate(1.3 - px * 26.0);
  var n = 0.24 * smooth2(bent * 4.6) + 0.44 * smooth2(bent * 11.0 + 3.0) + 0.32 * mix(0.5, smooth2(bent * 27.0), mid); n = saturate((n - 0.5) * 1.7 + 0.5); if (fine > 0.0) { n += 0.16 * fine * (smooth2(bent * 61.0) - 0.5); }
  let need = 1.02 - thick * 0.92; return max(smoothstep(need - 0.20, need + 0.30, n) * smoothstep(0.0, 0.3, thick), 0.34 * smoothstep(0.04, 0.8, thick) * (0.6 + 0.8 * n));
}`;
