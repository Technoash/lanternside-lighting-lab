// What a hull does to the sea. A square of water goes along with the craft in it: hulls press on it and what they push aside
// runs outward as waves of its own. That is added to the height of the sea (sea.wgsl.ts), so its light, its reflections and
// its foam need nothing new. And no sea is drawn inside a hull.
/** Points along the square's side, and metres between them. */ export const WAKE_SIDE = 256, WAKE_APART = 0.3;
/** Most hulls that press on it, and most that the sea is kept out of. */ export const PRESSING = 6, KEPT_OUT = 8;
/** A hull's outline: stations along it, and levels up it (Hull.outline). */ export const STATIONS = 24, LEVELS = 8;
/** How far round itself each point asks, in points. */ const ROUND = 6; export const ROUND_ABOUT = ROUND;
/**
 * On deep water a wave's pull back to level goes with one over its length, not one over its square: that is what makes the long ones
 * outrun the short ones, and a wake the shape it is, feathers and all. The sum over the neighbours that does so was fitted by least squares: true to 3% for waves from a metre to four; longer ones run a little slow.
 */
const PULLS = [[2.08005, -0.28079, -0.00898, -0.01179, -0.00019, -0.00072, -0.0026], [-0.28079, -0.11048, -0.01514, -0.00082, -0.00607, 0.00406, -0.00622], [-0.00898, -0.01514, 0.00319, -0.00405, -0.0059, 0.00572, -0.0145], [-0.01179, -0.00082, -0.00405, -0.00809, 0.00104, 0.00217, 0], [-0.00019, -0.00607, -0.0059, 0.00104, 0.00672, -0.01343, 0], [-0.00072, 0.00406, 0.00572, 0.00217, -0.01343, 0, 0], [-0.0026, -0.00622, -0.0145, 0, 0, 0, 0]];
PULLS[0]![0]! -= PULLS.reduce((all, l, y) => all + l.reduce((a, v, x) => a + v * (x ? 2 : 1) * (y ? 2 : 1), 0), 0);
/** The same for a shader. */ export const PULLED = `const PULL = array<f32, ${(ROUND + 1) ** 2}>(${PULLS.flat().map((x) => x.toFixed(6)).join(", ")});`;
/** `wakeOf`: [corner x, z, metres apart, 1 if there is any], [points moved x, z, seconds, hulls], then for each hull [middle x, z, ahead x, z], [half long, half wide, how hard it presses, as metres of water, 0]. Each point keeps its height, how fast that changes, and how hard it is pressed. */
export const WAKE_STEP = /* wgsl */ `
const N = ${WAKE_SIDE}; const R = ${ROUND}; ${PULLED}
fn tall(i: i32) -> f32 { let w = wakeWas[i]; return w.x + w.z; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let src = p + vec2i(wakeOf[1].xy); let a = wakeOf[0].z; let dt = wakeOf[1].z; var h = 0.0; var v = 0.0; let i = src.y * N + src.x;
  if (all(src >= vec2i(R)) && all(src < vec2i(N - R))) {
    let o = wakeWas[i]; var s = tall(i) * PULL[0]; for (var k = 1; k <= R; k++) { s += (tall(i + k) + tall(i - k) + tall(i + k * N) + tall(i - k * N)) * PULL[k]; }
    for (var y = 1; y <= R; y++) { for (var x = 1; x <= R; x++) { let w = PULL[y * (R + 1) + x]; if (w == 0.0) { continue; } s += (tall(i + y * N + x) + tall(i + y * N - x) + tall(i - y * N + x) + tall(i - y * N - x)) * w; } }
    let still = 0.25 * (wakeWas[i + 1].y + wakeWas[i - 1].y + wakeWas[i + N].y + wakeWas[i - N].y) - o.y;
    v = (o.y - 9.81 / a * s * dt + still * min(0.5, dt * 1.2)) * exp(-dt * 0.13); h = o.x + v * dt;
  }
  let q = wakeOf[0].xy + vec2f(p) * a; let n = u32(wakeOf[1].w); var press = 0.0;
  for (var j = 0u; j < n; j++) { let A = wakeOf[2u + j * 2u]; let B = wakeOf[3u + j * 2u]; let d = q - A.xy; if (dot(d, d) > B.x * B.x * 5.0) { continue; } let u = dot(d, A.zw) / B.x; let s = (d.x * A.w - d.y * A.z) / B.y; let l = u * 1.12; press += B.z * exp(-s * s * 1.5 - l * l * l * l); }
  let rim = f32(min(min(p.x, p.y), min(N - 1 - p.x, N - 1 - p.y))); let keep = mix(0.85, 1.0, smoothstep(2.0, 18.0, rim)); wakeNow[p.y * N + p.x] = vec4f(clamp(h * keep, -0.7, 0.7), clamp(v * keep, -5.0, 5.0), press, 0.0);
}`;
/** How much higher the sea stands for it at a place. Needs `wakeOf` and `wakeNow`. Smoothed over three points each way, or its facets would show in the mirror. */
export const WAKE_LOOK = /* wgsl */ `
fn wakeCell(p: vec2i) -> f32 { return wakeNow[p.y * ${WAKE_SIDE} + p.x].x; }
fn wakeAt(q: vec2f) -> f32 {
  if (wakeOf[0].w < 0.5) { return 0.0; } let p = (q - wakeOf[0].xy) / wakeOf[0].z; if (any(p < vec2f(2.0)) || any(p > vec2f(${WAKE_SIDE - 3}.0))) { return 0.0; }
  let i = floor(p + 0.5); let f = p - i; let a = 0.5 * (0.5 - f) * (0.5 - f); let b = 0.75 - f * f; let c = 0.5 * (0.5 + f) * (0.5 + f); let j = vec2i(i); var h = 0.0;
  let wx = vec3f(a.x, b.x, c.x); let wy = vec3f(a.y, b.y, c.y); for (var y = 0; y < 3; y++) { for (var x = 0; x < 3; x++) { h += wakeCell(j + vec2i(x - 1, y - 1)) * wx[x] * wy[y]; } } return h;
}`;
/** Whether a place is inside a hull. Needs `hulls` ([how many], then for each the three rows that take a place into its own frame, [from, to, low, high], [middle x, z, reach, which outline]) and `outlines`. */
export const HULLS_LOOK = /* wgsl */ `
fn insideHull(P: vec3f) -> bool {
  let n = u32(hulls[0].x); for (var i = 0u; i < n; i++) {
    let b = 1u + i * 5u; let E = hulls[b + 4u]; if (distance(P.xz, E.xy) > E.z) { continue; } let p = vec4f(P, 1.0); let q = vec3f(dot(hulls[b], p), dot(hulls[b + 1u], p), dot(hulls[b + 2u], p)); let B = hulls[b + 3u];
    let u = (q.z - B.x) / (B.y - B.x) * ${STATIONS - 1}.0; let v = sqrt(clamp((q.y - B.z) / (B.w - B.z), 0.0, 1.0)) * ${LEVELS - 1}.0; if (u < 0.0 || u > ${STATIONS - 1}.0 || q.y < B.z || q.y > B.w + 0.5) { continue; }
    let j = min(u32(u), ${STATIONS - 2}u); let k = min(u32(v), ${LEVELS - 2}u); let f = u - f32(j); let g = v - f32(k); let o = u32(E.w) + k * ${STATIONS}u + j; let half = mix(mix(outlines[o], outlines[o + 1u], f), mix(outlines[o + ${STATIONS}u], outlines[o + ${STATIONS + 1}u], f), g);
    if (abs(q.x) < half - 0.012) { return true; }
  } return false;
}`;
/** Stretches of white water left behind something that moves, after the places in `stirs` (sea.wgsl.ts): [from x, z, to x, z], [half as wide there, and there, how white there, and there]. Water that has been churned also keeps its foam for longer: how long ago is in `slick`. */
export const trails = (first: number): string => /* wgsl */ `
    let m = u32(stirs[0].y); for (var i = 0u; i < m; i++) { let A = stirs[${first}u + i * 2u]; let B = stirs[${first + 1}u + i * 2u]; let ab = A.zw - A.xy; let u = clamp(dot(q - A.xy, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0); let d = distance(q, A.xy + ab * u) / max(mix(B.x, B.y, u), apart * 0.7); if (d < 1.0) { let e = mix(B.z, B.w, u) * (1.0 - d * d * d); foam = max(foam, e); slick = max(slick, smoothstep(0.1, 0.6, e)); } }`;
