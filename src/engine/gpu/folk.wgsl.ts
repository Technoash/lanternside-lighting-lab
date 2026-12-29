// Skin finer than its vertices, for somebody made (town/folk): freckles, moles, stubble and the lines of age. Drawn on the
// body as it was before it was changed (v.at), so everything stays on the feature it belongs to however that has moved.
// Whoever is as they came has a nought in the first row, and none of this runs for them.
/** Rows of four a person has in the frame: how freckled, how lined, how unshaven, and whether they are changed at all; the irises, and how deep the skin is; how much darker or lighter the brows are than they would be, and how grey the hair; stubble's colour, and age; four moles, where and how wide; the mouth's middle and half its width; what the skin's colour was multiplied by. */
export const FOLK_ROWS = 10;
export const FOLK_WGSL = /* wgsl */ `
/** Round spots scattered through space, some of them there: how covered this place is. Smaller than a pixel, their average. */
fn spotted(p: vec3f, cell: f32, r: f32, share: f32, px: f32) -> f32 {
  let q = p / cell; let b = floor(q - 0.5); var s = 0.0; for (var i = 0; i < 8; i++) { let c = b + vec3f(f32(i & 1), f32((i >> 1u) & 1), f32(i >> 2u)); let h = hash3(c); if (h > share) { continue; } let at = c + 0.28 + 0.44 * vec3f(hash3(c + 17.3), hash3(c + 41.9), hash3(c + 73.1)); let w = r * (0.6 + 0.4 * h / max(share, 0.01)); s = max(s, 1.0 - smoothstep(w * 0.55, w * 1.1 + px * 0.5 / cell, distance(q, at))); }
  return mix(s, share * r * r * 1.5, smoothstep(cell * 0.22, cell * 0.6, px));
}
/** Freckles as the sun leaves them: over the bridge of the nose and the tops of the cheeks, a few on the forehead, none on lids and lips. Most are under a millimetre across and barely there, no two alike; further off than two metres they are only a little warmth. */
fn freckled(p: vec3f, d: vec3f, who: u32, many: f32, px: f32) -> f32 {
  let half_ = abs(F.eyes[who * 2u].x - F.eyes[who * 2u + 1u].x) * 0.5; let m = F.folk[who * ${FOLK_ROWS}u + 8u]; let x = abs(d.x); if (d.z < -0.06 || d.y < -0.062 || d.y > 0.07) { return 0.0; }
  let cheek = exp(-pow((x - 0.030) / 0.021, 2.0) - pow((d.y + 0.029) / 0.013, 2.0)); let nose = exp(-pow(x / 0.013, 2.0) - pow((d.y + 0.021) / 0.019, 2.0)); var on = max(max(cheek, nose), 0.13 * smoothstep(0.022, 0.032, d.y)); on *= smoothstep(1.0, 1.25, length(vec2f((x - half_) / 0.0175, (d.y - 0.001) / 0.0125))) * smoothstep(1.0, 1.35, length((p.xy - m.xy) / vec2f(m.w + 0.002, 0.0105)));
  let share = 0.78 * pow(many, 1.2) * on * (0.45 + 1.1 * smooth3(p * 130.0)); if (share < 0.004) { return 0.0; } let far = smoothstep(0.0006, 0.0015, px); var s = 0.0;
  if (far < 1.0) { let w = p + (vec3f(smooth3(p * 1500.0), smooth3(p * 1500.0 + 31.0), smooth3(p * 1500.0 + 67.0)) - 0.5) * 0.0006; let q = w / 0.0026; let b = floor(q - 0.5); for (var i = 0; i < 8; i++) { let c = b + vec3f(f32(i & 1), f32((i >> 1u) & 1), f32(i >> 2u)); if (hash3(c) > share) { continue; } let at = c + 0.25 + 0.5 * vec3f(hash3(c + 17.3), hash3(c + 41.9), hash3(c + 73.1)); let u = hash3(c + 101.7); let t = hash3(c + 151.3); let r = 0.00040 + 0.00055 * u * u * u + px * 0.35; let l = distance(q, at) * 0.0026 / r; s += exp(-l * l * l * 0.9) * (0.42 + 0.58 * t) * min(1.0, 0.0005 / px); } }
  return mix(min(s, 1.0), share * 0.045, far);
}
fn groove(x: f32, w: f32, px: f32) -> f32 { return exp(-x * x / (w * w)) * (1.0 - smoothstep(w * 0.7, w * 2.2, px)); }
/** How deep the lines of a face are here, 0 to about 1: brow, frown, the corners of the eyes, under them, beside the nose and the mouth, and the neck. Moving the face there deepens them. */
fn lined(p: vec3f, who: u32, px: f32) -> f32 {
  let a = F.eyes[who * 2u].xyz; let b = F.eyes[who * 2u + 1u].xyz; let mid = (a + b) * 0.5; let half_ = abs(a.x - b.x) * 0.5; let m = F.folk[who * ${FOLK_ROWS}u + 8u]; let d = p - mid; let x = abs(d.x); let y = d.y; let u = p.y - m.y; let mx = abs(p.x - m.x); let wob = smooth2(p.xy * 70.0) - 0.5; if (d.z < -0.09) { return 0.0; } let A = F.face[who * 6u]; let up = A.z; let smile = A.y; let squint = A.w; var g = 0.0;
  if (y > 0.020) { let across = 1.0 - smoothstep(0.018, 0.042, x + wob * 0.012); for (var i = 0; i < 3; i++) { let h = 0.034 + 0.0098 * f32(i) + 0.0022 * cos(d.x * 95.0 + f32(i) * 1.3) + wob * 0.0018; g = max(g, groove(y - h, 0.0007, px) * across * (0.34 - 0.06 * f32(i)) * (1.0 + 3.0 * up)); } g = max(g, groove(x - 0.0068 - 0.08 * (y - 0.02) - wob * 0.001, 0.0010, px) * smoothstep(0.010, 0.016, y) * (1.0 - smoothstep(0.022, 0.031, y)) * 0.55); }
  { let r = vec2f(x - half_ - 0.0105, y + 0.001); let l = length(r); let t = atan2(r.y, r.x); let fan = pow(max(0.0, cos((t + wob * 0.22) * 8.5)), 10.0); g = max(g, fan * step(0.0, r.x) * smoothstep(0.0055, 0.0085, l) * (1.0 - smoothstep(0.012, 0.022, l + wob * 0.006)) * (1.0 - smoothstep(0.75, 1.0, abs(t))) * (1.0 - smoothstep(0.0008, 0.0022, px)) * 0.62 * (1.0 + 0.9 * smile + squint)); }
  { let e = vec2f((x - half_) / 0.0175, (y + 0.0035) / 0.0145); g = max(g, groove((length(e) - 1.0) * 0.015, 0.0013, px) * smoothstep(0.0065, 0.0105, -y) * 0.42); }
  { let t = saturate((0.026 - u) / 0.031); let c = mix(0.0172, m.w + 0.0065, pow(t, 0.80)); g = max(g, groove(mx - c, 0.0017, px) * smoothstep(0.029, 0.022, u) * smoothstep(-0.009, 0.0, u) * 0.85 * (1.0 + 0.5 * smile)); g = max(g, groove(mx - m.w - 0.0030 - 0.16 * (-0.006 - u), 0.0014, px) * smoothstep(-0.005, -0.009, u) * smoothstep(-0.026, -0.012, u) * 0.30); }
  if (u < -0.055) { for (var i = 0; i < 2; i++) { g = max(g, groove(u + 0.088 + 0.021 * f32(i) + 0.22 * x * x / 0.04 + wob * 0.002, 0.0013, px) * (1.0 - smoothstep(0.03, 0.06, x)) * 0.6); } }
  return g;
}`;
/** In the skin's colour, before what stands out of it is turned to the light. */
export const FOLK_USE = /* wgsl */ `var made = false; if (more == 2 && F.folk[v.who * ${FOLK_ROWS}u].w > 0.5) {
    made = true; let o = v.who * ${FOLK_ROWS}u; let k = F.folk[o]; let p = v.at; let px = max(size * 0.6, 1e-5); let mid = (F.eyes[v.who * 2u].xyz + F.eyes[v.who * 2u + 1u].xyz) * 0.5; let d = p - mid;
    if (k.x > 0.0) { let f = freckled(p, d, v.who, k.x, px); if (f > 0.0) { c *= mix(vec3f(1.0), vec3f(0.50, 0.35, 0.27), f * (0.55 + 0.60 * F.folk[o + 9u].w)); } }
    { /* At the very edge of a cheek or a jaw skin does not turn to glass: without this the edge is a pale line. */ let V = normalize(F.eye.xyz - v.world); n = normalize(n + V * max(0.0, 0.34 - dot(n, V))); }
    if (k.z > 0.0) { let beard = v.rim / 0.064; let w = beard * smoothstep(0.0, 0.35, beard) * k.z; if (w > 0.002) { let hair = F.folk[o + 3u].rgb; let dots = spotted(p + (smooth3(p * 700.0) - 0.5) * 0.0009, 0.00082, 0.24, min(1.0, w * 1.4), px); c = mix(c, hair, max(dots * 0.55, w * 0.42)); stands += dots * 0.00012 * w; } }
    for (var i = 4u; i < 8u; i++) { let q = F.folk[o + i]; if (q.w <= 0.0) { continue; } let r = distance(p, q.xyz) / (q.w * (0.93 + 0.14 * smooth2(p.xy * 1400.0))); if (r < 1.3 + px / q.w) { let w = (1.0 - smoothstep(0.72, 1.12 + px / q.w * 0.5, r)) * min(1.0, q.w / px); c *= mix(vec3f(1.0), vec3f(0.46, 0.33, 0.28), w); stands += q.w * 0.35 * sqrt(max(0.0, 1.0 - r * r)); } }
    if (k.y > 0.0) { let g = lined(p, v.who, px) * k.y; let rough_skin = (smooth3(p * 420.0) - 0.5) * (1.0 - smoothstep(0.0006, 0.0018, px)); stands -= g * 0.00042 - rough_skin * 0.00016 * k.y; c *= mix(vec3f(1.0), vec3f(0.74, 0.62, 0.58), saturate(g)); /* Skin that has seen years of sun is not all one colour. */ let age = F.folk[o + 3u].w; c *= 1.0 - 0.10 * age * spotted(p + 9.1, 0.0085, 0.40, 0.30 * age, px); }
  } `;
