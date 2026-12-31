// What years outdoors do to a surface, and what is too small to model: relief, cracks, patches, stains, runs of dirt, the
// leaves of a hedge, waves. Worked out from where a point is, so nothing repeats and nothing is stored.
/** The numbers in Material.more.z beyond rain, skin, cloth, eyes and lawns. */
export const LEAFY = 6, WATER = 7, LETTERS = 8; /** Bare metal that is nothing else: it reflects in its own colour (a mirror, brass, a steel wall). */ export const METAL = 33;
/** Roughnesses nothing else has, by which the light knows leaves and water. See SKIN in passes.wgsl.ts. */
export const LEAF_ROUGH = 0.8665, WATER_ROUGH = 0.0572, /** Satin on somebody: cloth as the rest is, with a shine of its own. */ SATIN_ROUGH = 0.4575, /** Cloth on people in the street, whose shape for the rays is a rougher one than the one drawn. */ STREET_ROUGH = 0.95588;
export const SHELLS = 5;
/** How much of a leaf there has to be, of 1, for it to be drawn. */
export const HOLE = 0.45;
/** Needs hash2 and smooth2. */
export const WEAR_WGSL = /* wgsl */ `
fn spot2(p: vec2f) -> vec2f { return vec2f(hash2(p), hash2(p + 19.19)); }
/** How far from the nearest edge between scattered cells: a net of cracks. */
fn net(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); var a = 8.0; var b = 8.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let o = vec2f(f32(x), f32(y)); let r = o + spot2(i + o) - f; let d = dot(r, r); if (d < a) { b = a; a = d; } else if (d < b) { b = d; } } } return sqrt(b) - sqrt(a); }
struct Worn { c: vec3f, rough: f32, h: f32 };
/** A road or a pavement underfoot. \`q\` in metres, \`px\` how much of a metre a pixel is, \`high\` how high the stones stand here. */
fn wornGround(c0: vec3f, r0: f32, q: vec2f, px: f32, high: f32, layer: i32) -> Worn {
  var w = Worn(c0, r0, 0.0); let wide = smooth2(q * 0.11 + 4.0); let mid = smooth2(q * 0.63 + 9.0); let near = smooth2(q * 2.9 + 31.0); w.c *= 0.86 + 0.18 * wide + 0.12 * mid;
  if (layer == 0) {
    // Dug up and filled again: a rectangle of newer, darker, smoother tar, with a sealed edge.
    let cell = floor(q / 9.0); let r = spot2(cell + 3.7); if (r.x > 0.72) { let s = spot2(cell + 57.0); let half = vec2f(0.5 + s.x * 1.7, 0.35 + s.y * 0.8); let m = (cell + 0.5 + (spot2(cell + 11.0) - 0.5) * 0.4) * 9.0; let e = max(abs(q.x - m.x) - half.x, abs(q.y - m.y) - half.y) + (near - 0.5) * 0.03; if (e < 0.0) { w.c = mix(w.c, w.c * mix(0.62, 0.82, r.y), smoothstep(0.0, -0.02, e)); w.h -= 0.15; } let seal = 1.0 - smoothstep(0.02, 0.045, abs(e)); w.c *= 1.0 - 0.55 * seal; w.rough = mix(w.rough, 0.55, seal); }
    // Cracks, where the ground has moved.
    let lost = smoothstep(0.62, 0.80, smooth2(q * 0.21 + 70.0)); if (lost > 0.0 && px < 0.03) { let d = net(q * 0.85 + vec2f(smooth2(q * 2.3), smooth2(q * 2.3 + 40.0)) * 0.55); let thin = 0.003 + 0.012 * near * near; let k = (1.0 - smoothstep(thin * 0.5, thin + px * 0.8, d)) * lost * smoothstep(0.03, 0.012, px); w.c *= 1.0 - 0.6 * k; w.h -= k * 1.0; }
    // Oil, tyres, dust.
    let oil = smoothstep(0.80, 0.90, smooth2(q * 0.9 + 200.0)) * smoothstep(0.4, 0.7, near); w.c *= 1.0 - 0.42 * oil; w.rough = mix(w.rough, 0.42, oil * 0.8); w.c = mix(w.c, vec3f(0.30, 0.27, 0.23), 0.16 * smoothstep(0.55, 0.9, wide) * (1.0 - high));
  } else {
    let damp = smoothstep(0.62, 0.86, mid * 0.6 + wide * 0.4); w.c = mix(w.c, w.c * vec3f(0.70, 0.68, 0.64), damp * 0.8); w.c = mix(w.c, vec3f(0.10, 0.12, 0.05), smoothstep(0.34, 0.18, high) * smoothstep(0.5, 0.75, near) * 0.7);
    let cell = floor(q * 1.7); let r = spot2(cell + 5.0); if (r.x > 0.80 && px < 0.02) { let d = length(q * 1.7 - cell - 0.25 - 0.5 * spot2(cell + 23.0)) / 1.7; w.c = mix(w.c, w.c * mix(0.45, 0.62, r.y), 1.0 - smoothstep(0.010 + 0.008 * r.y, 0.016 + 0.008 * r.y + px, d)); }
  }
  return w;
}
/** A wall: rain runs down it and leaves marks, and it is dirtier under ledges and paler where it is washed. */
fn wornWall(c0: vec3f, r0: f32, along: f32, up: f32, px: f32, high: f32, layer: i32) -> Worn {
  var w = Worn(c0, r0, 0.0); let wide = smooth2(vec2f(along, up) * 0.33 + 17.0); let run = smooth2(vec2f(along * 4.3, up * 0.22)) * 0.6 + smooth2(vec2f(along * 13.0, up * 0.5 + 9.0)) * 0.4; let soot = smoothstep(0.50, 0.85, run) * smoothstep(0.30, 0.75, smooth2(vec2f(along * 0.5 + 60.0, up * 0.4)));
  w.c *= 0.90 + 0.18 * wide; w.c = mix(w.c, w.c * vec3f(0.60, 0.575, 0.54), soot * select(0.55, 0.42, layer == 2));
  if (layer == 2) { let salt = smoothstep(0.70, 0.88, smooth2(vec2f(along, up) * 0.8 + 90.0)) * high; w.c = mix(w.c, vec3f(0.55, 0.50, 0.46), salt * 0.05 * smooth2(vec2f(along * 9.0, up * 13.0))); }
  else if (layer == 4 && px < 0.012) { let hair = smoothstep(0.66, 0.80, smooth2(vec2f(along, up) * 0.45 + 140.0)); if (hair > 0.0) { let d = net(vec2f(along, up) * 0.55 + vec2f(smooth2(vec2f(along, up) * 3.0), smooth2(vec2f(up, along) * 3.0 + 7.0)) * 0.5); let k = (1.0 - smoothstep(0.002, 0.005 + px, d)) * hair; w.c *= 1.0 - 0.5 * k; w.h -= k; } }
  return w;
}
struct Leaves { h: f32, shade: f32, lean: vec2f, own: f32 };
/** Small leaves lying over one another: which is on top here, how light it is, and which way it leans. \`q\` in leaves. */
fn leavesAt(q: vec2f) -> Leaves {
  let i = floor(q); let f = fract(q); var best = Leaves(0.0, 0.30, vec2f(0.0), 0.5); var over = 0.0; var dim = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let o = vec2f(f32(x), f32(y)); let r = spot2(i + o); let s = spot2(i + o + 41.0); let d0 = f - o - 0.5 - (r - 0.5) * 0.8; let a = s.x * 6.2832; let u = vec2f(cos(a), sin(a)); let d = vec2f(dot(d0, u), dot(d0, vec2f(-u.y, u.x))); let l = d.x / 0.78; if (abs(l) > 1.0) { continue; } let wide = 0.40 * (1.0 - l * l) * (1.0 - 0.25 * l); let h = 0.25 + 0.75 * s.y - 0.25 * abs(l); if (abs(d.y) > wide) { let near = 1.0 - (abs(d.y) - wide) / 0.16; if (near > 0.0 && h > over) { over = h; dim = near; } continue; }
    if (h > best.h) { best = Leaves(h, (0.55 + 0.6 * s.y) * (0.85 + 0.3 * r.y) * select(1.0, 0.86, d.y > 0.0) + 0.18 * (1.0 - smoothstep(0.0, 0.05, abs(d.y))), u * (r.x - 0.5) * 1.5 + vec2f(-u.y, u.x) * sign(d.y) * 0.35, r.y); }
  } } if (over > best.h) { best.shade *= 1.0 - 0.5 * dim; } /* the shadow of the leaf on top */ return best;
}
/** The sea's shape: which way it leans here, from long swells down to ripples, leaving out what is too small to see. */
fn waves(q: vec2f, t: f32, px: f32, open: f32) -> vec3f {
  // Each train of waves runs within some sixty degrees of the wind, its crests broken where it meets the others: no two ever line up.
  var lean = vec2f(0.0); var lost = 0.0; var len = 15.0; var steep = 0.050 * open + 0.010; for (var i = 0; i < 10; i++) {
    let a = 0.62 + (fract(f32(i) * 0.61803 + 0.35) - 0.5) * 2.3; let d = vec2f(cos(a), sin(a)); let k = 6.2832 / len; let speed = sqrt(9.81 / k); let push = smooth2(q / (len * 1.9) + f32(i) * 7.3) * 6.0; let group = 0.45 + 1.1 * smooth2(q / (len * 3.3) - t * 0.05 + f32(i) * 3.1);
    let p = dot(d, q) * k - speed * k * t + push; let seen = saturate(len / (px * 5.0) - 0.4); let s = sin(p); lean += d * steep * group * cos(p) * (0.6 + 0.4 * s) * seen; lost += steep * steep * (1.0 - seen); len *= 0.64; steep *= select(0.90, 1.02, i < 5);
  }
  return vec3f(lean, lost);
}
/** Rings where drops land, as a lean of the surface. */
fn rings(q0: vec2f, t: f32, px: f32) -> vec2f {
  var lean = vec2f(0.0); let near = 1.0 - smoothstep(0.012, 0.035, px); if (near <= 0.0 || F.rain.x <= 0.0) { return lean; }
  for (var i = 0; i < 3; i++) { let q = q0 * (4.6 - f32(i) * 0.7) + f32(i) * 13.7; let c = floor(q); let n = t * 1.5 + hash2(c + f32(i) * 5.0) * 7.0; let age = fract(n); let r = spot2(c + floor(n) * 17.0); if (hash2(c + floor(n) * 3.0) > 0.25 + 0.7 * F.rain.x) { continue; }
    let d = fract(q) - (0.3 + 0.4 * r); let l = length(d); let x = (l - age * 0.42) * 30.0; lean += d / max(l, 1e-3) * sin(x) * exp(-x * x * 0.16) * (1.0 - age) * smoothstep(0.5, 0.36, l); } return lean * near;
}`;
/** After the detail pattern has been laid on: wear, relief and leaves. Works on c, n and rough. */
export const WORN = /* wgsl */ `
  let layer = i32(m.more.x); let flat_ = a.y > a.x && a.y > a.z; let q2 = at / max(m.more.y, 1e-4); var lift = 0.0; var bite = array<f32, 8>(0.55, 0.9, 1.15, 0.0, 0.5, 0.45, 0.6, 1.1)[layer];
  if (more == ${LEAFY}) {
    let near = 1.0 - smoothstep(0.014, 0.036, size); c = m.colour.rgb * v.tint * v.tint; let big = smooth2(q2 * 1.7) * 0.5 + smooth2(q2 * 0.45 + 8.0) * 0.5; c *= mix(vec3f(0.80, 0.86, 0.72), vec3f(1.22, 1.16, 1.05), big); { let far = smoothstep(0.012, 0.05, size); let lump = smooth2(q2 * 3.1 + 5.0) * 0.6 + smooth2(q2 * 7.7) * 0.4; c *= mix(1.0, 0.42 + 0.75 * lump, far) * mix(1.0, 0.72 + 0.28 * n.y, far); let g = dot(c, vec3f(0.3, 0.6, 0.1)); c = mix(c, vec3f(g) * vec3f(1.0, 1.02, 0.8), 0.25 * far); n = normalize(n + (vec3f(smooth2(q2 * 3.1 + 31.0), lump, smooth2(q2 * 3.1 + 67.0)) - 0.5) * 1.3 * far); } 
    // Too far off to see one leaf, it is clumps of them that catch the light, twice the size each time the leaves are lost.
    let step2 = floor(clamp(log2(max(size, 1e-5) / 0.015) + hash2(floor(q2 * 2.3)) * 0.8, 0.0, 4.0)); if (SHELL == 0.0 || near > 0.0) { let L = leavesAt(q2 * 31.0 * exp2(-step2) + SHELL * vec2f(7.37, 3.19)); if (SHELL > 0.0 && (step2 > 0.0 || L.h < 0.42 + SHELL * 0.07 + 0.12 * (1.0 - near))) { discard; } let part = 1.0 - 0.14 * step2; let deep = mix(0.62 + 0.45 * L.h, 0.30 + 0.70 * saturate(L.h * 0.55 + SHELL / ${SHELLS}.0 * 0.75), near); c *= mix(1.0, L.shade * 1.25 * deep, part) * mix(vec3f(0.92, 0.97, 0.90), vec3f(1.22, 1.10, 0.76), smoothstep(0.55, 1.0, L.own) * part); let s = select(select(vec3f(L.lean, 0.0), vec3f(0.0, L.lean.y, L.lean.x), a.x > a.z), vec3f(L.lean.x, 0.0, L.lean.y), flat_); n = normalize(n + s * 0.8 * part); let grey = dot(c, vec3f(0.3, 0.6, 0.1)); c = mix(vec3f(grey), c, 0.84); } else if (SHELL > 0.0) { discard; } rough = ${LEAF_ROUGH};
  } else {
    let high = grain.a;
    if (m.colour.r > 0.8 && layer == 0) { // Paint on the road, worn off the tops of the stones where wheels go.
      let gone = smooth2(q2 * 0.8 + 3.0) * 0.55 + smooth2(q2 * 5.0) * 0.25 + high * 0.55; c = m.colour.rgb * v.tint * v.tint * (0.80 + 0.2 * smooth2(q2 * 2.1)); c = mix(c, vec3f(0.11), smoothstep(0.70, 0.95, gone)); lift = 0.0;
    } else if (more == 1) { let w = wornGround(c, rough, q2, size, high, layer); c = w.c; rough = w.rough; lift = w.h; }
    else if (!flat_ && (layer == 2 || layer == 4)) { let w = wornWall(c, rough, q2.x, q2.y, size, high, layer); c = w.c; rough = w.rough; lift = w.h; }
    // Light catches the joints and the stones: the slope of the pattern's own heights.
    let near = (1.0 - smoothstep(0.004, 0.02, size)) * bite; if (near > 0.0) { let e = 1.0 / 512.0; let hx = textureSampleGrad(details, rich, at + vec2f(e, 0.0), layer, gx, gy).a - high; let hy = textureSampleGrad(details, rich, at + vec2f(0.0, e), layer, gx, gy).a - high; let l = vec2f(hx, hy) * near * 2.2; n = normalize(n - select(select(vec3f(l, 0.0), vec3f(0.0, l.y, l.x), a.x > a.z), vec3f(l.x, 0.0, l.y), flat_)); }
  }`;
export const SEA = /* wgsl */ `if (more == ${WATER}) { let open = select(select(0.25, 1.0, abs(v.at.y) < 0.6), 0.08, abs(v.tint.b - 0.96) < 0.012 /* a basin (main.ts) */); let fine_ = select(1.0, 2.6, v.tint.b < 0.5) /* a river has no swell, only ripples */; let w = waves(v.at.xz * fine_, F.air.w * sqrt(fine_), size * fine_, open * (0.5 + 0.25 * min(length(F.wind.xy), 4.0))); let o = rings(v.at.xz, F.air.w, size) * 0.30; n = normalize(vec3f(-w.x - o.x, 1.0, -w.y - o.y)); c = vec3f(0.0, 0.0, 1.0 - v.tint.b) /* how much silt it carries */; rough = ${WATER_ROUGH}; }`;
