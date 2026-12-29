// What weapons are made of, painted from the vertex colour kit.ts gives them: which stuff, how rubbed an edge is, how open
// it lies. Worked out in the weapon's own millimetres, so nothing swims when it moves, and faded out before it is finer
// than a pixel. A metal says so by a turn of its normal (light.wgsl.ts, METAL): COMPOSE then gives it a metal's reflection.
export const ARMS = 30, MARK = 31;
export const STEEL_WGSL = /* wgsl */ `
struct Steel { c: vec3f, rough: f32, metal: bool, n: vec3f, glow: f32 };
fn soft3(p: vec3f, px: f32) -> f32 { return mix(0.5, smooth3(p), saturate(1.6 - px * 1.2)); }
/** Lean of a surface of bumps h, by its slope a step away. */
fn bumps(q: vec3f, f: f32, px: f32) -> vec3f { let e = 0.35; let a = smooth3(q * f); let g = vec3f(smooth3(q * f + vec3f(e, 0.0, 0.0)), smooth3(q * f + vec3f(0.0, e, 0.0)), smooth3(q * f + vec3f(0.0, 0.0, e))) - a; return g * saturate(1.5 - px * f * 1.6); }
/** own: millimetres. px: how many of them a pixel is across. */
fn steel(kind: i32, own: vec3f, n0: vec3f, worn: f32, open_: f32, px: f32) -> Steel {
  var s = Steel(vec3f(0.02), 0.5, false, n0, 0.0); let q = own; let blot = smooth3(q * 0.055) * 0.6 + smooth3(q * 0.21 + 4.0) * 0.4; let fine = soft3(q * 1.7, px * 1.7); let grit = soft3(q * 5.0 + 9.0, px * 5.0);
  // Edges are rubbed in places, not all along: more where the hands and the sling go, and with a few nicks.
  let rub = smoothstep(0.62, 1.02, worn * (0.62 + 0.55 * blot + 0.35 * (fine - 0.5) + 0.20 * grit)); let hand = smoothstep(0.55, 0.9, blot);
  // A few fine scratches that run mostly along the weapon.
  let sc = smooth2(vec2f(q.y * 7.0 + q.z * 0.35 + q.x * 5.0, q.z * 0.11 + 3.0)); let scratch = smoothstep(0.93, 0.985, sc) * saturate(1.2 - px * 5.0) * smoothstep(0.45, 0.7, smooth3(q * 0.09 + 7.0));
  switch (kind) {
    case 0: { s.metal = true; s.c = mix(vec3f(0.066, 0.070, 0.082), vec3f(0.094, 0.090, 0.088), hand) * (0.88 + 0.24 * fine); s.rough = 0.27 + 0.08 * blot + 0.05 * grit; let bare = max(rub, scratch * 0.7); s.c = mix(s.c, vec3f(0.40, 0.385, 0.365), bare * 0.85); s.rough = mix(s.rough, 0.30, bare); s.n = n0 - bumps(q, 1.3, px) * 0.03; }
    case 1: { s.metal = true; s.c = vec3f(0.098, 0.098, 0.092) * (0.80 + 0.40 * fine) * (0.9 + 0.2 * grit); s.rough = 0.47 + 0.06 * grit; let bare = max(rub, scratch * 0.5); s.c = mix(s.c, vec3f(0.36, 0.35, 0.33), bare * 0.8); s.rough = mix(s.rough, 0.34, bare); s.n = n0 - bumps(q, 4.5, px) * 0.10; }
    case 2: { s.metal = true; let brush = smooth2(vec2f(q.x * 6.0 + q.y * 9.0, q.z * 0.22)); s.c = vec3f(0.50, 0.485, 0.46) * (0.82 + 0.22 * brush * saturate(1.4 - px * 7.0) + 0.10 * blot); s.rough = 0.25 + 0.10 * brush; /* Smoke and oil settle on it. */ s.c *= mix(1.0, 0.50, smoothstep(0.55, 0.85, smooth3(q * 0.13 + 2.0)) * (1.0 - worn)); }
    case 3: { s.c = vec3f(0.0165, 0.0165, 0.0175) * (0.9 + 0.2 * blot); s.rough = 0.44 + 0.07 * grit; s.n = n0 - bumps(q, 2.6, px) * 0.22; s.c = mix(s.c, vec3f(0.034, 0.034, 0.035), rub * 0.8); s.rough = mix(s.rough, 0.385, rub * 0.7); }
    case 4: { // Birch in layers, stained and lacquered: the grain runs along it, the layers show where it is cut on the slant.
      let g = vec3f(q.x, q.y + 1.2 * sin(q.z * 0.016 + q.x * 0.05), q.z * 0.05); let ply = abs(fract((q.x + 0.35 * sin(q.z * 0.021)) * 0.62) - 0.5) * 2.0; let line = smooth3(g * vec3f(0.9, 1.1, 1.0)); let pore = smooth3(g * vec3f(5.0, 5.5, 1.6)) ; let fig = smooth3(vec3f(q.xy * 0.12, q.z * 0.03));
      s.c = mix(vec3f(0.215, 0.080, 0.026), vec3f(0.115, 0.036, 0.012), smoothstep(0.35, 0.8, line) * 0.75); s.c = mix(s.c, vec3f(0.30, 0.135, 0.050), smoothstep(0.55, 0.95, fig) * 0.45); s.c *= mix(1.0, 0.74, smoothstep(0.72, 0.95, ply) * saturate(1.4 - px * 1.2)); s.c *= 1.0 - 0.38 * smoothstep(0.58, 0.85, pore) * saturate(1.5 - px * 3.0);
      s.rough = 0.305 + 0.05 * pore + 0.05 * blot; s.n = n0 - bumps(g * vec3f(1.0, 1.0, 1.0), 4.0, px) * 0.05; let bare = max(rub, scratch * 0.6); s.c = mix(s.c, vec3f(0.34, 0.20, 0.10), bare * 0.55); s.rough = mix(s.rough, 0.46, bare); s.c *= 1.0 - 0.25 * hand * smoothstep(0.4, 0.8, fine); }
    case 5: { s.metal = true; s.c = vec3f(0.74, 0.50, 0.21) * (0.80 + 0.25 * blot); s.rough = 0.24 + 0.08 * fine; }
    case 6: { s.metal = true; s.c = vec3f(0.68, 0.33, 0.18) * (0.82 + 0.25 * blot); s.rough = 0.25 + 0.07 * fine; }
    case 7: { s.c = vec3f(0.013, 0.013, 0.0135) * (0.85 + 0.3 * blot); s.rough = 0.72; s.n = n0 - bumps(q, 1.8, px) * 0.12; }
    case 8: { s.metal = true; s.c = vec3f(0.054, 0.055, 0.060) * (0.90 + 0.20 * fine); s.rough = 0.40 + 0.05 * grit; let bare = max(rub, scratch * 0.6); s.c = mix(s.c, vec3f(0.55, 0.55, 0.56), bare * 0.75); s.rough = mix(s.rough, 0.33, bare); s.n = n0 - bumps(q, 5.5, px) * 0.06; }
    case 9: { s.c = vec3f(0.56, 0.54, 0.49) * (0.72 + 0.35 * fine) * (0.75 + 0.4 * grit); s.rough = 0.62; }
    case 10: { s.c = vec3f(0.0035); s.rough = 0.8; }
    case 11: { s.c = vec3f(0.006, 0.008, 0.014); s.rough = 0.045; }
    case 12: { s.c = vec3f(0.062, 0.066, 0.038) * (0.86 + 0.28 * blot); s.rough = 0.50 + 0.06 * grit; s.n = n0 - bumps(q, 2.4, px) * 0.16; s.c = mix(s.c, vec3f(0.12, 0.12, 0.09), rub * 0.6); }
    case 13: { s.c = vec3f(0.185, 0.138, 0.082) * (0.86 + 0.24 * blot); s.rough = 0.48 + 0.06 * grit; s.n = n0 - bumps(q, 2.4, px) * 0.18; s.c = mix(s.c, vec3f(0.27, 0.22, 0.15), rub * 0.6); s.c *= 1.0 - 0.22 * hand; }
    case 14: { s.c = vec3f(0.40, 0.022, 0.016) * (0.8 + 0.3 * fine); s.rough = 0.5; }
    default: { s.c = vec3f(0.10, 0.70, 0.18); s.rough = 0.4; s.glow = 0.35; }
  }
  // Dirt in the corners, and less light finds its way there than the rays, which start a little off the surface, would say.
  s.c *= mix(0.25, 1.0, smoothstep(0.0, 1.0, open_)); s.n = normalize(s.n); return s;
}`;
/** In the world pass, once the plain surface is worked out: `more` says it is a weapon. */
export const STEEL_USE = /* wgsl */ `let fine_ = length(fwidth(v.own)) * 600.0; if (more == ${ARMS}) {
    let own = v.own * 1000.0; let M = matrices[v.mine]; let s = steel(i32(v.tint.x * 32.0 + 0.5), own, normalize(v.ownN), v.tint.y, v.tint.z, fine_); c = s.c; rough = s.rough; metal = s.metal; g_ = s.glow; n = normalize(M[0].xyz * s.n.x + M[1].xyz * s.n.y + M[2].xyz * s.n.z);
    if (m.more.x > 0.0) { let hot = m.more.x * exp(-max(0.0, own.z - m.car.x) * 0.02); if (hot > 0.55) { c = mix(c, vec3f(1.0, 0.16, 0.02), hot - 0.5); } }
  }`;
