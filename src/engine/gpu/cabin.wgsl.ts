// The inside of an aircraft, painted: what craft/cabin/kit.ts builds, each stuff by its number there, worked out in the
// aircraft's own millimetres so that nothing swims. Letters come from the sheet (glyphs.ts), one to a cell, so they are as
// sharp at a hand's breadth as across the cockpit; at night they shine by themselves, as lettering lit from behind does.
/** Material.more.z of all of it. */ export const CABIN = 70; /** And of the end of a jet's pipe. */ export const BURN = 71;
export const CABIN_WGSL = /* wgsl */ `
/** What the dials are told. car: speed in knots, height in feet, nose up and right wing down in radians; glow: push, heading as a share of a turn, wheels (0 up, 1 on the way, 2 down); more: how far its lamps are up, the most the speed dial shows. */
struct Told { car: vec4f, glow: vec3f, night: f32, most: f32 };
fn mark_(q: vec2f, at: vec2f, n: u32, h: f32, dx: vec2f, dy: vec2f) -> f32 { return letter(vec2f(q.x - at.x, q.y - at.y + h * 0.5) / h, n, dx / h, dy / h); }
/** A number, its middle at a place. */
fn count_(q: vec2f, at: vec2f, value: f32, h: f32, dx: vec2f, dy: vec2f) -> f32 { var v = u32(max(0.0, value + 0.5)); let n = select(select(1.0, 2.0, v > 9u), 3.0, v > 99u); let w = h * 0.70; let k = i32(floor((at.x + w * n * 0.5 - q.x) / w)); if (k < 0 || f32(k) >= n) { return 0.0; } for (var i = 0; i < k; i++) { v = v / 10u; } return mark_(q, vec2f(at.x + w * (n * 0.5 - 0.5 - f32(k)), at.y), v % 10u, h, dx, dy); }
/** A pointer from the middle out: how far off its edge. */
fn hand_(q: vec2f, a: f32, long: f32, wide: f32) -> f32 { let d = vec2f(sin(a), cos(a)); let u = dot(q, d); let w = abs(q.x * d.y - q.y * d.x); return max(max(-0.16 - u, u - long), w - wide * (1.0 - 0.75 * saturate(u / long))); }
/** Marks round a dial: \`n\` of them over a sweep that begins at \`from\`. */
fn ticks_(q: vec2f, start: f32, sweep: f32, n: f32, r0: f32, r1: f32, wide: f32) -> f32 { let R = length(q); var a = atan2(q.x, q.y) - start; a = a - floor(a / 6.283185) * 6.283185; let k = min(round(a / sweep * n), n); let d = abs(a - k * sweep / n) * R - wide; return max(d, max(r0 - R, R - r1)); }
/** The face of a dial: how much of it is marked, and in what colour. q runs from -1 to 1. */
fn dial_(kind: i32, q: vec2f, t: Told, px: f32, dx: vec2f, dy: vec2f) -> vec4f {
  let white = vec3f(0.66, 0.65, 0.60); let R = length(q); var c = vec3f(0.010, 0.010, 0.011); var on = 0.0;
  if (kind == 24) {
    let cs = cos(t.car.w); let sn = sin(t.car.w); let p = vec2f(q.x * cs - q.y * sn, q.x * sn + q.y * cs); let y = p.y + clamp(t.car.z, -0.7, 0.7) * 1.15; c = mix(vec3f(0.060, 0.040, 0.026), vec3f(0.050, 0.130, 0.200), cover(-y, px)); on = cover(abs(y) - 0.012, px); let k = round(y / 0.20); if (k != 0.0 && abs(k) < 4.5) { on = max(on, cover(max(abs(y - k * 0.20) - 0.008, abs(p.x) - select(0.13, 0.26, fract(abs(k) * 0.5) < 0.1)), px)); } on *= step(R, 0.80);
    if (R > 0.80) { c = vec3f(0.012); on = cover(ticks_(p, -1.0472, 2.0944, 12.0, 0.84, 0.95, 0.012), px); } let bar = min(max(abs(q.y) - 0.022, abs(abs(q.x) - 0.36) - 0.18), length(q) - 0.035); let a = cover(bar, px); c = mix(c, vec3f(0.62, 0.30, 0.03), a); on = max(on, a * 0.6); return vec4f(mix(c, white, on * (1.0 - a)), max(on, 0.05));
  }
  if (kind == 25) { // Speed.
    let from_ = 0.35; let sweep = 5.5; let n = 10.0; on = max(cover(ticks_(q, from_, sweep, n, 0.78, 0.95, 0.014), px), cover(ticks_(q, from_, sweep, n * 5.0, 0.87, 0.95, 0.007), px)); for (var i = 1; i <= 10; i += 1) { let a = from_ + sweep * f32(i) / n; on = max(on, count_(q, vec2f(sin(a), cos(a)) * 0.60, f32(i) * t.most / n, 0.17, dx, dy)); }
    let a = atan2(q.x, q.y); let u = a - floor(a / 6.283185) * 6.283185; if (u > from_ + sweep * 0.92 && u < from_ + sweep && R > 0.95) { c = vec3f(0.42, 0.03, 0.02); } let h = cover(hand_(q, from_ + sweep * clamp(t.car.x / t.most, 0.0, 1.04), 0.80, 0.055), px); on = max(on * (1.0 - cover(hand_(q, from_ + sweep * clamp(t.car.x / t.most, 0.0, 1.04), 0.84, 0.085), px)), h);
  } else if (kind == 26) { // Height: a long hand for hundreds, a short one for thousands.
    on = max(cover(ticks_(q, 0.0, 6.283185, 10.0, 0.80, 0.95, 0.014), px), cover(ticks_(q, 0.0, 6.283185, 50.0, 0.88, 0.95, 0.007), px)); for (var i = 0; i < 10; i += 1) { let a = 0.6283185 * f32(i); on = max(on, count_(q, vec2f(sin(a), cos(a)) * 0.64, f32(i), 0.20, dx, dy)); }
    let a1 = t.car.y / 1000.0 * 6.283185; let a2 = t.car.y / 10000.0 * 6.283185; let edge = max(cover(hand_(q, a1, 0.86, 0.075), px), cover(hand_(q, a2, 0.52, 0.12), px)); on = max(on * (1.0 - edge), max(cover(hand_(q, a1, 0.82, 0.045), px), cover(hand_(q, a2, 0.48, 0.085), px)));
  } else if (kind == 27) { // A share of something, 0 to 100 and a little over.
    let from_ = -2.2; let sweep = 4.4; on = cover(ticks_(q, from_, sweep, 11.0, 0.76, 0.95, 0.018), px); for (var i = 0; i <= 10; i += 5) { let a = from_ + sweep * f32(i) / 11.0; on = max(on, count_(q, vec2f(sin(a), cos(a)) * 0.54, f32(i), 0.24, dx, dy)); } let a = atan2(q.x, q.y); if (a > from_ + sweep * 10.0 / 11.0 && a < from_ + sweep && R > 0.86) { c = vec3f(0.42, 0.03, 0.02); } else if (a > 0.1 && a < from_ + sweep * 10.0 / 11.0 && R > 0.90) { c = vec3f(0.04, 0.26, 0.08); }
    let to = from_ + sweep * clamp(t.glow.x / 1.1, 0.0, 1.05); on = max(on, cover(hand_(q, to, 0.84, 0.075), px));
  } else { // The heading, on a card that turns.
    let h = t.glow.y * 6.283185; let cs = cos(h); let sn = sin(h); let p = vec2f(q.x * cs + q.y * sn, q.y * cs - q.x * sn); on = max(cover(ticks_(p, 0.0, 6.283185, 12.0, 0.74, 0.92, 0.014), px), cover(ticks_(p, 0.0, 6.283185, 72.0, 0.83, 0.92, 0.007), px)); for (var i = 0; i < 12; i += 1) { let a = 0.5235988 * f32(i); on = max(on, count_(p, vec2f(sin(a), cos(a)) * 0.58, f32(i) * 3.0, 0.18, dx, dy)); } let bug = max(abs(q.x) * 1.6 - (q.y - 0.72) , q.y - 0.98); let a = cover(max(bug, 0.72 - q.y), px); c = mix(c, vec3f(0.62, 0.30, 0.03), a); on *= 1.0 - a; on = max(on, cover(max(abs(q.x) - 0.016, abs(q.y) - 0.42), px));
  }
  return vec4f(mix(c, white, on), on);
}
/** own in millimetres, uv where on a face or a letter it lies, cell the letter (255 for none), px millimetres to a pixel. */
fn cabin(kind: i32, own: vec3f, n0: vec3f, uv: vec2f, cell: i32, t: Told, px: f32, dx: vec2f, dy: vec2f) -> Steel {
  var s = Steel(vec3f(0.02), 0.6, false, n0, 0.0); let plain = cell == 255; let faced = (kind >= 24 && kind <= 28) || kind == 30; let worn = select(0.0, uv.x, plain && !faced); let open_ = select(1.0, uv.y, plain && !faced); let q = own; let blot = smooth3(q * 0.045) * 0.6 + smooth3(q * 0.19 + 4.0) * 0.4; let fine = soft3(q * 1.7, px * 1.7); let grit = soft3(q * 4.5 + 9.0, px * 4.5); let w2 = lying(n0, q); let lit = t.night > 0.25;
  let rub = smoothstep(0.60, 1.0, worn * (0.55 + 0.75 * blot + 0.35 * (fine - 0.5) + 0.15 * grit)); let chip = smoothstep(0.80, 0.87, worn * (0.45 + 0.80 * smooth3(q * 0.33 + 3.0))) ;
  let line_ = smooth2(vec2f(w2.x * 0.10 + w2.y * 2.3, w2.x * 0.045 + 3.0)); let scratch = smoothstep(0.955, 0.99, line_) * saturate(1.3 - px * 1.6) * smoothstep(0.52, 0.75, smooth3(q * 0.03 + 7.0));
  switch (kind) {
    case 0: { let k = smooth3(q * 1.05); s.c = vec3f(0.0265, 0.0282, 0.0312) * (0.86 + 0.18 * k + 0.16 * blot); s.rough = 0.50 + 0.07 * grit; s.n = n0 - bumps(q, 0.95, px) * 0.13 - bumps(q, 2.6, px) * 0.05; s.c = mix(s.c, vec3f(0.075, 0.078, 0.082), max(rub * 0.45, scratch * 0.5)); if (chip > 0.5) { s.c = vec3f(0.44, 0.44, 0.43); s.rough = 0.36; s.metal = true; } }
    case 1: { s.c = vec3f(0.078, 0.086, 0.092) * (0.86 + 0.22 * blot + 0.06 * fine); s.rough = 0.46 + 0.06 * grit; s.n = n0 - bumps(q, 1.6, px) * 0.05; s.c = mix(s.c, vec3f(0.17, 0.17, 0.09), scratch * 0.35); if (chip > 0.5) { s.c = vec3f(0.46, 0.46, 0.45); s.rough = 0.34; s.metal = true; } }
    case 2: { s.metal = true; let hair_ = smooth2(vec2f(w2.x * 0.5 + w2.y * 6.0, w2.x * 0.2)); s.c = vec3f(0.50, 0.49, 0.47) * (0.80 + 0.20 * blot + 0.08 * hair_); s.rough = 0.27 + 0.10 * hair_; }
    case 3: { s.c = vec3f(0.0175) * (0.9 + 0.2 * blot); s.rough = 0.43 + 0.06 * grit; s.n = n0 - bumps(q, 2.8, px) * 0.14; s.c = mix(s.c, vec3f(0.050), rub * 0.7); }
    case 4: { s.c = vec3f(0.030, 0.031, 0.033) * (0.88 + 0.24 * blot); s.rough = 0.60; s.c = mix(s.c, vec3f(0.062), rub * 0.6); }
    case 5: { s.c = vec3f(0.011); s.rough = 0.38; }
    case 6: { s.c = vec3f(0.0145, 0.0150, 0.0168) * (0.88 + 0.22 * blot); s.rough = 0.42 + 0.08 * grit; s.n = n0 - bumps(q, 2.2, px) * 0.07; s.c = mix(s.c, vec3f(0.050, 0.051, 0.054), max(rub * 0.6, scratch * 0.4)); if (chip > 0.5 && blot > 0.55) { s.c = vec3f(0.40); s.rough = 0.36; s.metal = true; } }
    case 7: { s.c = vec3f(0.0135) * (0.85 + 0.3 * blot); s.rough = 0.72; s.n = n0 - bumps(q, 1.6, px) * 0.10; s.c = mix(s.c, vec3f(0.032), rub * 0.6); }
    case 8: { s.metal = true; s.c = vec3f(0.058, 0.059, 0.064) * (0.9 + 0.2 * fine); s.rough = 0.38 + 0.06 * grit; s.c = mix(s.c, vec3f(0.52), max(rub, scratch * 0.6) * 0.75); }
    case 9: { s.c = vec3f(0.60, 0.59, 0.55) * (0.88 + 0.12 * fine); s.rough = 0.55; if (lit) { s.glow = 0.22 * t.night; s.c = vec3f(0.62, 0.95, 0.70); } }
    case 10: { s.c = vec3f(0.0035); s.rough = 0.8; }
    case 11: { s.c = vec3f(0.005, 0.006, 0.009); s.rough = 0.06; }
    case 12: { let w = woven(w2, vec2f(1.15, 1.15), px); s.c = vec3f(0.050, 0.056, 0.036) * (0.62 + 0.55 * w.x) * (0.82 + 0.34 * blot); s.rough = 0.88; s.n = n0 + leaning(n0, w.yz) * 0.04 - bumps(q, 0.09, px * 0.1) * 0.22; }
    case 13: { let g = smooth3(q * 1.4) * 0.6 + smooth3(q * 3.2 + 5.0) * 0.4; s.c = vec3f(0.105, 0.054, 0.028) * (0.72 + 0.34 * g) * (0.84 + 0.3 * blot); s.rough = 0.42 + 0.08 * blot; s.n = n0 - bumps(q, 1.4, px) * 0.09 - bumps(q, 0.07, px * 0.1) * 0.14; s.c = mix(s.c, vec3f(0.19, 0.11, 0.065), rub * 0.6); }
    case 14: { s.c = vec3f(0.36, 0.020, 0.014) * (0.84 + 0.26 * blot); s.rough = 0.40; s.c = mix(s.c, vec3f(0.44, 0.12, 0.09), rub * 0.6); }
    case 15: { let u = fract((q.x + q.y * 0.9 + q.z * 0.6) / 17.0); let k = cover(abs(u - 0.5) * 17.0 - 4.25, px); s.c = mix(vec3f(0.62, 0.42, 0.020), vec3f(0.012), k) * (0.86 + 0.2 * blot); s.rough = 0.46; s.c = mix(s.c, vec3f(0.30, 0.27, 0.20), rub * 0.5); }
    case 16: { let w = woven(w2, vec2f(1.7, 1.1), px); s.c = vec3f(0.160, 0.146, 0.102) * (0.55 + 0.65 * w.x) * (0.85 + 0.3 * blot); s.rough = 0.80; s.n = n0 + leaning(n0, w.yz) * 0.055; s.c = mix(s.c, vec3f(0.24, 0.225, 0.175), rub * (0.3 + 0.6 * grit)); }
    case 17: { let g = smooth3(q * 1.25) * 0.65 + smooth3(q * 2.9 + 5.0) * 0.35; let pore = mix(0.75, smoothstep(0.22, 0.62, g), saturate(1.5 - px * 1.6)); s.c = vec3f(0.0215, 0.0215, 0.0230) * (0.72 + 0.36 * pore) * (0.86 + 0.26 * blot); s.rough = 0.66 + 0.10 * (1.0 - pore); s.n = n0 - bumps(q, 1.25, px) * 0.12; s.c = mix(s.c, vec3f(0.058, 0.057, 0.056), rub * 0.45); }
    case 18, 19, 20, 21: { // A lens: dark until it is lit.
      let own_ = array<vec3f, 4>(vec3f(1.0, 0.46, 0.05), vec3f(0.12, 1.0, 0.34), vec3f(1.0, 0.06, 0.03), vec3f(0.9, 0.85, 0.7))[kind - 18]; let up = (kind == 19 && t.glow.z > 1.5) || (kind == 20 && t.glow.z > 0.5 && t.glow.z < 1.5); s.rough = 0.24; s.c = mix(vec3f(0.018), own_ * 0.017, select(0.9, 0.35, kind == 21)); if (up) { s.c = own_; s.glow = mix(1.3, 0.35, t.night); } }
    case 22: { s.metal = true; s.c = vec3f(0.42, 0.41, 0.39) * (0.86 + 0.16 * blot); s.rough = 0.26 + 0.10 * grit; s.c *= mix(1.0, 0.5, smoothstep(0.62, 0.9, smooth3(q * 0.4 + 2.0)) * (1.0 - worn) * 0.5); }
    case 23: { // Quilted: stitched across both ways, and full between.
      let u = (vec2f(w2.x + w2.y, w2.x - w2.y)) / 52.0; let f = abs(fract(u) - 0.5) * 2.0; let seam = min(1.0 - f.x, 1.0 - f.y); let e = sign(fract(u) - 0.5) * pow(f, vec2f(5.0)); let g = vec2f(e.x + e.y, e.x - e.y) * 0.42; let w = woven(w2, vec2f(0.9, 0.9), px); let thread = smoothstep(0.035, 0.015, seam) * step(0.35, fract((u.x + u.y) * 9.0)); s.c = vec3f(0.078, 0.086, 0.070) * (0.70 + 0.35 * w.x) * (0.84 + 0.28 * blot) * mix(0.55, 1.0, smoothstep(0.0, 0.14, seam)); s.c = mix(s.c, vec3f(0.17, 0.175, 0.14), thread * saturate(1.4 - px * 1.6)); s.rough = 0.86; s.n = n0 + leaning(n0, g); }
    case 24, 25, 26, 27, 28: { let r = max(length(dx), length(dy)) * 2.0; let d = dial_(kind, uv * 2.0 - 1.0, t, r, dx * 2.0, dy * 2.0); s.c = d.rgb; s.rough = 0.36; s.c *= mix(1.0, 0.45, smoothstep(0.90, 1.0, length(uv * 2.0 - 1.0))); if (lit && d.a > 0.02) { s.c = d.rgb / max(0.2, max(d.r, max(d.g, d.b))); s.glow = 0.24 * t.night * d.a; } }
    case 29: { s.metal = true; s.c = vec3f(0.78, 0.80, 0.80); s.rough = 0.035; }
    case 30: { let p = vec2f((uv.x - 0.5) * 4.4, uv.y - 0.5); let D = vec2f(4.4, 1.0); let on = max(count_(p, vec2f(-1.35, 0.0), t.car.x, 0.56, dx * D, dy * D), count_(p, vec2f(1.35, 0.0), select(t.glow.y * 360.0, 360.0, t.glow.y < 0.001), 0.56, dx * D, dy * D)); s.rough = 0.08; s.c = vec3f(0.005, 0.009, 0.007); if (on > 0.02) { s.c = vec3f(0.28, 1.0, 0.42); s.glow = on * mix(0.85, 0.28, t.night); } }
    default: { s.c = vec3f(0.036, 0.037, 0.038) * (0.86 + 0.24 * blot); s.rough = 0.62; let g = lying(n0, q) / 2.6; let f = abs(fract(g) - 0.5); s.c *= mix(1.0, 0.7 + 0.6 * step(0.22, max(f.x, f.y)), saturate(1.4 - px * 1.2)); s.c = mix(s.c, vec3f(0.075), rub * 0.6); }
  }
  if (!plain) { // A letter, over whatever it stands on.
    let a = letter(vec2f(uv.x - 0.5, (uv.y - 0.5) * 1.16 + 0.5), u32(cell), dx * vec2f(1.0, 1.16), dy * vec2f(1.0, 1.16)); let lens = kind >= 18 && kind <= 21;
    if (lens) { let ink_ = select(vec3f(0.20, 0.19, 0.16), vec3f(0.01), s.glow > 0.0); s.c = mix(s.c, ink_, a); s.glow *= 1.0 - a * 0.96; }
    else { s.c = mix(s.c, vec3f(0.62, 0.61, 0.57), a); if (lit && a > 0.03) { s.c = vec3f(0.62, 0.95, 0.70); s.glow = 0.26 * t.night * a; } if (a > 0.5) { s.metal = false; } }
  }
  // Dust lies on what faces up, and corners are darker than the rays can say.
  if ((kind < 9 || kind == 17 || kind == 12) && s.glow == 0.0) { s.c = mix(s.c, vec3f(0.15, 0.14, 0.12), smoothstep(0.35, 0.95, n0.y) * 0.07 * smooth3(q * 0.16 + 3.0)); }
  s.c *= mix(0.3, 1.0, open_); s.n = normalize(s.n); return s;
}`;
/** Beside the weapons' own line in the world pass. */
export const CABIN_USE = /* wgsl */ `let cabX = dpdx(v.tint.yz); let cabY = dpdy(v.tint.yz); if (more == ${CABIN}) {
    let M = matrices[v.mine]; let s = cabin(i32(v.tint.x * 32.0 + 0.5), v.own * 1000.0, normalize(v.ownN), v.tint.yz, i32(v.sort + 0.5), Told(m.car, m.glow.rgb, m.more.x, max(1.0, m.more.y)), fine_, cabX, cabY); c = s.c; rough = s.rough; metal = s.metal; g_ = s.glow; n = normalize(M[0].xyz * s.n.x + M[1].xyz * s.n.y + M[2].xyz * s.n.z);
  }
  if (more == ${BURN}) { /* The hot end of a jet's pipe: the turbine's end, the rings and spokes that hold the flame, and the lining. Unlit it is soot and scale, dull red only where the gas has run: hotter behind some burners than others, cold at its rim and its middle. Lit, the rings burn white, the turbine glows between them, and the lining is lit by both, less toward its mouth. */
    let p = v.own.xy; let z = v.own.z; let r = length(p); let a = atan2(p.y, p.x); let e_ = max(m.glow.r, max(m.glow.g, m.glow.b)); let wall = r > 0.45 && z > 4.23; let bar = !wall && z > 4.3; let hoop = min(abs(r - 0.22), abs(r - 0.36)); let blot = smooth2(vec2f(cos(a), sin(a)) * 1.7 + r * 3.0 + 5.0) * 0.75 + smooth2(p * 7.0 + 3.0) * 0.25; let can = 0.55 + 0.45 * cos(a * 14.0 + 0.6 * sin(a * 3.0));
    let warm = select(mix(0.05, 0.62, smoothstep(0.22, 0.88, blot)) * (0.55 + 0.45 * can) * smoothstep(0.14, 0.26, r) * smoothstep(0.52, 0.38, r), 0.0, wall || bar); let lit_ = saturate(e_ - 0.3); let flick = 0.78 + 0.44 * smooth2(p * 5.0 + vec2f(F.air.w * 7.0, z * 2.0 - F.air.w * 5.0)); var fire = vec4f(1.0, 0.44, 0.13, 0.45 + 1.9 * exp(-pow(hoop / 0.05, 2.0)) * (0.6 + 0.4 * can));
    if (bar) { fire = mix(vec4f(1.0, 0.46, 0.17, 2.4), vec4f(1.0, 0.90, 0.82, 11.0), smoothstep(0.035, 0.018, hoop)); } if (wall) { fire = vec4f(1.0, 0.36, 0.10, 0.16 + 1.7 * exp(-abs(z - 4.62) / 0.45)); }
    g_ = mix(e_ * warm, fire.w * flick * saturate(e_ / 12.0), lit_); var soot = vec3f(0.035, 0.029, 0.025) * (0.6 + 0.8 * smooth2(p * 40.0)); if (bar) { soot = vec3f(0.11, 0.095, 0.080) * (0.7 + 0.5 * blot); } if (wall) { soot *= 0.45; } c = mix(soot, mix(m.glow.rgb / max(e_, 1e-4), fire.rgb, lit_), saturate(g_ * 30.0)); rough = 0.74; metal = false;
  }`;
