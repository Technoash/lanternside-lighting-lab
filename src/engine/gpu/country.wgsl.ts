// The country round the town, as it looks from the air: fields of every shape with their crops, hedges, woods, tracks and
// lanes. All of it comes from where a place is, so nothing is stored and nothing repeats; town/country.ts works out the same
// fields, number for number, to stand trees in the hedges. Change one, change the other.
//
// Each thing fades out before it is smaller than a pixel, into the tone it would average to, so that none of it shimmers.
/** Material.more.z of ground that is country beyond the town. */
export const COUNTRY = 9;
/** Metres across a field, about; how far its edges are bent; metres from wood to wood. */
export const FIELD = 190, BENT = 150, WOOD = 640;
/** Needs F. */
export const COUNTRY_WGSL = /* wgsl */ `
fn die(p: vec2i, k: u32) -> f32 { var h = bitcast<u32>(p.x) * 747796405u + bitcast<u32>(p.y) * 2891336453u + k * 1013904223u; h = (h ^ (h >> 15u)) * 2246822519u; h = (h ^ (h >> 13u)) * 3266489917u; return f32((h ^ (h >> 16u)) >> 8u) / 16777216.0; }
fn lie(p: vec2f, k: u32) -> f32 { let i = vec2i(floor(p)); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(die(i, k), die(i + vec2i(1, 0), k), u.x), mix(die(i + vec2i(0, 1), k), die(i + vec2i(1, 1), k), u.x), u.y); }
/** The field a place is in; how far off the hedge is, and which way; whose field lies over it. */
struct Field { id: vec2i, other: vec2i, edge: f32, way: vec2f, /** which of the two, if it was divided */ half: i32 };
fn fieldAt(q: vec2f) -> Field {
  let p = (q + (vec2f(lie(q / 430.0, 1u), lie(q / 430.0, 2u)) - 0.5) * ${BENT}.0 + (vec2f(lie(q / 90.0, 3u), lie(q / 90.0, 4u)) - 0.5) * 14.0) / ${FIELD}.0; let i = vec2i(floor(p)); let f = fract(p); var a = 9.0; var b = 9.0; var ra = vec2f(0.0); var rb = vec2f(0.0); var o: Field;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = i + vec2i(x, y); let r = vec2f(f32(x), f32(y)) + 0.5 + (vec2f(die(c, 5u), die(c, 6u)) - 0.5) * 0.86 - f; let d = dot(r, r); if (d < a) { b = a; rb = ra; o.other = o.id; a = d; ra = r; o.id = c; } else if (d < b) { b = d; rb = r; o.other = c; } } }
  o.way = normalize(rb - ra + 1e-6); o.edge = dot(0.5 * (ra + rb), o.way) * ${FIELD}.0;
  if (die(o.id, 28u) < 0.55) { let t = die(o.id, 13u) * 3.14159; let s = vec2f(-sin(t), cos(t)); let d = -dot(ra, s) * ${FIELD}.0 + (die(o.id, 29u) - 0.5) * 60.0; o.half = select(2, 1, d > 0.0); if (abs(d) < o.edge) { o.edge = abs(d); o.way = select(s, -s, d > 0.0); o.other = o.id; } } return o;
}
/** Over nought in a wood. */
fn woodAt(q: vec2f) -> f32 { return lie(q / ${WOOD}.0, 7u) * 0.62 + lie(q / 210.0, 8u) * 0.28 + lie(q / 47.0, 9u) * 0.10 - 0.655; }
/** How much of a pixel a line across it takes up, \`off\` from its middle; and lines \`every\` so many metres. */
fn line(off: f32, half: f32, px: f32) -> f32 { return clamp((half + px * 0.5 - abs(off)) / px, 0.0, min(1.0, 2.0 * half / px)); }
fn lines(x: f32, every: f32, half: f32, px: f32) -> f32 { return mix(line((fract(x / every) - 0.5) * every, half, px), 2.0 * half / every, smoothstep(every * 0.25, every * 0.5, px)); }
/** Crowns side by side: which way the nearest leans, how deep the gap is, and a number of its own. */
fn crowns(q: vec2f, wide: f32) -> vec4f { let p = q / wide; let i = vec2i(floor(p)); let f = fract(p); var a = 9.0; var r0 = vec2f(0.0); var own = 0.0; for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let c = i + vec2i(x, y); let r = f - vec2f(f32(x), f32(y)) - 0.5 - (vec2f(die(c, 21u), die(c, 22u)) - 0.5) * 0.8; let d = dot(r, r) / (0.7 + 0.6 * die(c, 23u)); if (d < a) { a = d; r0 = r; own = die(c, 24u); } } } return vec4f(r0, sqrt(a), own); }
struct Land { c: vec3f, n: vec2f };
/** \`c\`: the plain grass this would be; \`px\`: metres in a pixel; \`under\`: 1 where the trees themselves are standing (wayside.ts), and it is the floor of the wood that is seen. */
fn country(q: vec2f, c0: vec3f, px: f32, under: f32) -> Land {
  let f = fieldAt(q); /* Some parts are ploughed and some are left to grass. */ let part = smoothstep(0.30, 0.70, lie(q / 3400.0, 30u) * 0.7 + lie(q / 1100.0, 31u) * 0.3); let kind = pow(die(f.id + f.half * 37, 11u), mix(2.3, 0.75, part)); let own = die(f.id + f.half * 37, 12u); let turn = die(f.id, 13u) * 3.14159; let along = vec2f(cos(turn), sin(turn)); let u = dot(q, along); let v = dot(q, vec2f(-along.y, along.x)); var o = Land(c0, vec2f(0.0));
  // How the ground itself varies, damp here and thin there, at every size there is a pixel for.
  let wide = lie(q / 900.0, 14u) - 0.5; let mid = lie(q / 170.0, 15u) - 0.5; let small = (lie(q / 38.0, 16u) - 0.5) * smoothstep(38.0, 12.0, px); let fine = (lie(q / 7.0, 17u) - 0.5) * smoothstep(6.0, 2.0, px);
  var c: vec3f; var lit = 1.0 + 0.30 * mid + 0.28 * small + 0.16 * fine; let headland = line(f.edge - 13.0, 0.9, px) + smoothstep(12.0 + px, 12.0, f.edge) * 0.35;
  if (kind < 0.50) { c = mix(vec3f(0.048, 0.092, 0.020), vec3f(0.092, 0.118, 0.030), own) * (1.0 + 0.35 * small); /* grazed */ if (own > 0.62) { lit *= 1.0 + 0.16 * (smoothstep(-0.3, 0.3, sin(u * 0.70)) - 0.5) * smoothstep(5.0, 1.5, px); /* mown up and down */ } }
  else { if (kind < 0.66) { c = mix(vec3f(0.215, 0.165, 0.058), vec3f(0.165, 0.146, 0.050), own); } else if (kind < 0.79) { c = mix(vec3f(0.040, 0.092, 0.018), vec3f(0.070, 0.122, 0.026), own); } else if (kind < 0.90) { c = mix(vec3f(0.098, 0.074, 0.046), vec3f(0.138, 0.108, 0.070), own); } else if (kind < 0.96) { c = vec3f(0.185, 0.155, 0.075); } else { c = vec3f(0.24, 0.225, 0.022); }
    let worked = lines(u, 21.0, 0.32, px) + lines(u + 1.9, 21.0, 0.32, px); c = mix(c, vec3f(0.110, 0.088, 0.052), saturate(worked * 0.65 + headland * 0.35)); lit *= 1.0 + 0.10 * (lie(vec2f(u / 3.2, v / 160.0), 18u) - 0.5) * smoothstep(3.0, 1.0, px); }
  c *= mix(vec3f(1.08, 0.99, 0.90), vec3f(0.90, 1.0, 0.98), saturate(0.5 + wide * 1.4)); c *= lit;
  // Hedges, thick and thin, with trees grown up in them; now and then a bare track, or only the change from one crop to the next. Each throws its shade away from the sun.
  let pair = die(f.id + f.other, 19u); let S = F.keyDir.xyz; let far = min(length(S.xz) / max(S.y, 0.08), 5.0); let to = S.xz / max(length(S.xz), 1e-3); let lump = smoothstep(0.60, 0.80, lie(q / 13.0, 20u)); var half = 0.0; var tall = 0.0;
  if (pair > 0.16) { half = 1.3 + 1.0 * lie(q / 8.0, 25u) + 3.6 * lump; tall = 2.2 + 5.5 * lump; } else if (pair < 0.08) { c = mix(c, vec3f(0.24, 0.205, 0.155), line(f.edge, 1.7, px) * 0.9); }
  let wood = woodAt(q); let wpx = px / 260.0; let inside = smoothstep(-wpx, wpx, wood); let shades = max(smoothstep(-wpx, wpx, woodAt(q + to * min(far * 9.0, 40.0))), 0.0) * (1.0 - inside);
  var shade = shades; if (half > 0.0) { shade = max(shade, smoothstep(px, -px, f.edge - half - tall * far * max(dot(f.way, to), 0.0)) * min(1.0, tall * far / max(px, 0.5))); } c *= 1.0 - 0.62 * shade * smoothstep(0.02, 0.12, S.y);
  let leaf = mix(vec3f(0.030, 0.052, 0.017), vec3f(0.052, 0.074, 0.022), lie(q / 31.0, 26u));
  if (half > 0.0) { let h = line(f.edge, half, px); c = mix(c, leaf * (0.75 + 0.6 * lie(q / 2.3, 27u)), h); o.n -= f.way * h * smoothstep(half * 0.2, half, f.edge) * 0.7 * smoothstep(6.0, 2.0, px); }
  if (inside > 0.0) { let k = crowns(q, 8.5); let near = smoothstep(7.0, 2.5, px) * (1.0 - under); let gap = smoothstep(0.42, 0.75, k.z) * near; let tone = mix(vec3f(0.028, 0.050, 0.016), vec3f(0.058, 0.074, 0.022), saturate(k.w * near + 0.5 * (1.0 - near) + mid * 0.6)); c = mix(c, tone * (1.12 - 0.75 * gap) * (1.0 + 0.5 * small), inside); if (under > 0.0) { let floor_ = mix(vec3f(0.060, 0.046, 0.026), vec3f(0.040, 0.058, 0.018), smoothstep(0.35, 0.65, lie(q / 3.1, 33u) * 0.6 + lie(q / 0.9, 34u) * 0.4)) * (0.7 + 0.6 * lie(q / 0.22, 35u)); c = mix(c, floor_, inside * under); } o.n = mix(o.n, k.xy * 1.5 * near, inside); }
  o.c = c; return o;
}`;
/** In world.wgsl.ts, after LAWN has laid plain grass. The map: how sandy, metres from the middle of the nearest road out of town and which side, how much is country rather than town. */
export const FAR_LAND = /* wgsl */ `if (more == 19) { /* a hedge or a tree out there: the colour the ground is painted under it, darker below */
    let near = smoothstep(1.0, 0.3, size); let b = (smooth3(v.at * 1.5) - 0.5) * near; c = graded(mix(vec3f(0.031, 0.054, 0.017), vec3f(0.058, 0.080, 0.023), lie(v.at.xz / 31.0, 26u)) * (0.45 + 0.85 * saturate(v.n.y * 0.6 + 0.5)) * (0.45 + 0.65 * v.tint.r) * (1.0 + 1.1 * b + 0.5 * (lie(v.at.xz / 6.0, 32u) - 0.5)), F.air.x); n = normalize(n + (vec3f(smooth3(v.at * 1.5 + 9.0), 0.5, smooth3(v.at * 1.5 + 31.0)) - 0.5) * 0.9 * near); if (v.tint.g < 0.5) { c = graded(vec3f(0.085, 0.066, 0.046) * (0.7 + 0.6 * smooth3(v.at * vec3f(9.0, 1.5, 9.0))), F.air.x); n = normalize(v.n); } rough = 0.9;
  }
  if (more == ${COUNTRY}) {
    let q = v.at.xz; let L = textureSampleLevel(lands, clamped, (q - m.car.xy) / m.car.z, 0.0); let open = L.b * smoothstep(1.0, 2.6, v.at.y); let px = max(size * 0.7, 0.05);
    if (open > 0.0) { let k = country(q, c, px, smoothstep(128.0, 100.0, length(v.at - F.eye.xyz))); c = mix(c, graded(k.c * 1.12, F.air.x), open); n = normalize(n + vec3f(k.n.x, 0.0, k.n.y) * open); }
    let road = line(L.g, 3.1, px) * L.a; let verge = line(L.g, 5.0, px) * L.a; c = mix(c, vec3f(0.085, 0.10, 0.045), verge * 0.5); c = mix(c, vec3f(0.115, 0.115, 0.12), road);
    // Sand comes and goes at its edge in tongues, and thins out into the grass.
    let bare = smoothstep(0.40, 0.60, L.r + (smooth2(q * 0.021) - 0.5) * 0.42 + (smooth2(q * 0.11 + 7.0) - 0.5) * 0.24 + (smooth2(q * 0.9 + 3.0) - 0.5) * 0.12 * smoothstep(1.5, 0.3, px)); if (bare > 0.0) { c = mix(c, m.colour.rgb * (0.90 + 0.20 * smooth2(q * 0.05) + 0.14 * (smooth2(q * 0.4) - 0.5)), bare); n = normalize(mix(n, normalize(v.n), bare)); }
  }`;
