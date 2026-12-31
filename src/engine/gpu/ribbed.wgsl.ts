// Ribbed metal: an escalator's treads and risers and the plates at its ends, and later door mats and lift sills. Grooves
// 9 mm apart run along the thing's own z, deeper than they are wide, worked out from where a point is on the thing.
// Every rib is averaged over the pixel it falls in, so ribs too fine to draw become what they look like from there: darker,
// streaked along their length, and darker or lighter as they are looked along or across.
/** Material.more.z of it. */
export const RIBBED = 120;
/** Metres from rib to rib, how much of that is rib, and how deep a groove is. A groove's middle lies on the thing's middle. */
export const RIB_PITCH = 0.009, RIB_SHARE = 0.54, RIB_DEEP = 0.0105;
/** Needs hash2. */
export const RIBBED_WGSL = /* wgsl */ `
struct Ribbed { c: vec3f, rough: f32, n: vec3f }
/** Bands side by side, each its own grey: \`x\` in bands. */
fn ribBands(x: f32, k: f32) -> f32 { let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f); return mix(hash2(vec2f(i, k)), hash2(vec2f(i + 1.0, k)), u) - 0.5; }
/** How much rib lies between a groove's middle and \`u\`, in ribs. */
fn ribSum(u: f32) -> f32 { return floor(u) * ${RIB_SHARE} + clamp(fract(u) - ${(1 - RIB_SHARE) / 2}, 0.0, ${RIB_SHARE}); }
/** \`x\`: metres across the ribs; \`px\`: metres of that a drawn pixel covers, and \`sharper\` how much finer the finished picture is; \`n0\`, \`v0\`: the way it faces and the way to the eye, on the thing; \`c0\`: its mean colour. */
fn ribbed(x: f32, px: f32, sharper: f32, n0: vec3f, v0: vec3f, c0: vec3f, r0: f32) -> Ribbed {
  if (abs(n0.x) > 0.7) { return Ribbed(c0, r0, n0); } // The end of the ribs, seen from beside them, is smooth.
  let u = x / ${RIB_PITCH}; let raw = px / ${RIB_PITCH}; let w = max(raw * sharper, 0.02); let G = ${(1 - RIB_SHARE) * RIB_PITCH}; let D = ${RIB_DEEP}; let K = 0.0026;
  // Nearly as fine as the pixels, ribs and pixels would make swirls between them. There every second groove takes over, then every fourth, each fainter, so that lines of a size that can be drawn are always seen and none jumps.
  let level = max(0.0, log2(raw / 0.42)); let clear = saturate(1.0 - level); var lines = 0.0; for (var i = 1; i <= 4; i++) { let l = f32(i); lines -= saturate(1.0 - abs(level - l)) * cos(u * 6.28318 / exp2(l)) * (0.34 - 0.06 * l) * (0.75 + 0.8 * ribBands(u / exp2(l) + 0.5, 4.3 + l)); } let rib = mix(${RIB_SHARE}, saturate((ribSum(u + 0.5 * w) - ribSum(u - 0.5 * w)) / w), clear);
  // Down in a groove the eye meets its wall or its floor; the deeper, the less light has come that far.
  let lean = max(abs(v0.x) / max(dot(v0, n0), 0.04), 0.02); let a = (fract(u + 0.5) - 0.5) * ${RIB_PITCH} + 0.5 * G; let far = clamp(select(G - a, a, v0.x > 0.0), 0.0, G);
  let here = exp(-min(D, far / lean) / K); let on = min(G, D * lean); let mean = (lean * K * (1.0 - exp(-on / (lean * K))) + (G - on) * exp(-D / K)) / G;
  let lit = 0.10 + 0.62 * mix(here, mean, max(1.0 - clear, smoothstep(0.15, 0.55, w)));
  // No two ribs are worn alike, nor any two hand's breadths of them.
  let worn = ribBands(u + 0.5, 3.1) * clear * 0.16 + ribBands(u / 2.3, 1.9) * saturate(1.4 - raw / 1.6) * 0.20 + ribBands(u / 5.0, 5.7) * saturate(1.4 - raw / 3.5) * 0.26 + ribBands(u / 17.0, 9.2) * saturate(1.4 - raw / 12.0) * 0.22;
  var s: Ribbed; s.c = c0 * 1.43 * (1.0 + lines) * mix(lit, 1.0 + worn, rib) * (1.0 + 0.5 * worn * (1.0 - rib));
  // Each rib's top is a little round: near, it carries a line of light; far, that line is spread across the ribs.
  let sharp = 1.0 - smoothstep(0.12, 0.5, w); let across = normalize(vec3f(1.0, 0.0, 0.0) - n0 * n0.x);
  s.n = normalize(n0 + across * ((fract(u) - 0.5) * 0.7 * sharp * step(0.5, rib) + (worn + lines * 0.5) * 0.35)); s.rough = clamp(mix(0.75, r0 - 0.08 + 0.10 * (1.0 - sharp) - worn * 0.5, max(rib, 1.0 - sharp)), 0.2, 0.9);
  return s;
}`;
/** Where the world's shader calls it: on what moves, and on what does not. F.lens.w sharpens it as it does a picture, for what is drawn small and made bigger. */
const use = (axes: string): string => /* wgsl */ `let ribPx_ = length(vec2f(dpdx(v.own.x), dpdy(v.own.x)));
  if (more == ${RIBBED}) { ${axes} let ry_ = cross(rz_, rx_); let V_ = normalize(F.eye.xyz - v.at); let s_ = ribbed(v.own.x, ribPx_, exp2(F.lens.w), vec3f(dot(n, rx_), dot(n, ry_), dot(n, rz_)), vec3f(dot(V_, rx_), dot(V_, ry_), dot(V_, rz_)), c, rough_); c = s_.c; rough = s_.rough; n = normalize(rx_ * s_.n.x + ry_ * s_.n.y + rz_ * s_.n.z); }`;
export const RIBBED_MOVES = use("let rx_ = normalize(matrices[v.mine][0].xyz); let rz_ = normalize(matrices[v.mine][2].xyz);"), RIBBED_STILL = use("let rx_ = v.ox; let rz_ = v.oz;");
