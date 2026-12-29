// What a boat is made of, painted on it from where on it a point is. town/boats/build.ts gives every triangle a number for
// its material (MADE); everything finer than the shape is here: grain and caulking, stitches of rope, grip in a deck, dials.
/** Material.more.z of anything that floats. */ export const BOAT = 40;
/** Needs hash2, smooth2, smooth3, rect (car.wgsl.ts) and letter (glyphs.ts). m.glow: lamps lit, engine on, and how bright a dial is. m.car: revs and speed, 0 to 1, how high it has been splashed, and its heading in turns. */
export const BOAT_WGSL = /* wgsl */ `
struct Hull { c: vec3f, rough: f32, e: vec3f };
fn grainOf(l: vec3f) -> f32 { let q = l.x * 1.7 + l.y * 2.3; let w = smooth2(vec2f(q * 9.0, l.z * 1.3)) * 0.9; return smooth2(vec2f((q + w * 0.055) * 210.0, l.z * 5.0)) * 0.6 + smooth2(vec2f((q + w * 0.03) * 640.0, l.z * 14.0)) * 0.4; }
/** How the surface stands out, in metres: only felt from near by. */
fn reliefOf(k: i32, l: vec3f) -> f32 {
  switch k {
    case 3: { let p = fract(vec2f(l.x + l.z, l.x - l.z) * 62.0) - 0.5; let d = min(abs(p.x), abs(p.y)); return 0.0011 * smoothstep(0.10, 0.22, d); }
    case 5: { let u = fract(l.x / 0.052 + 0.5) - 0.5; return -0.0008 * smoothstep(0.42, 0.47, abs(u)) + 0.00025 * grainOf(l); }
    case 6: { return 0.00035 * smooth3(l * 700.0) + 0.0005 * smooth3(l * 260.0); }
    case 7, 11: { return 0.00012 * smooth3(l * 1400.0); }
    case 8: { return 0.0011 * abs(sin(dot(l, vec3f(410.0, 290.0, 350.0)))); }
    case 16: { let p = l * 1100.0; return 0.0003 * (sin(p.x + p.y) * sin(p.z - p.y)); }
    case 17: { let u = abs(fract(l.x * 46.0) - 0.5); return -0.0014 * smoothstep(0.32, 0.42, u); }
    case 23: { let p = vec2f(l.x, l.z) * 150.0; return 0.0010 * max(abs(sin(p.x)), abs(sin(p.y))); }
    case 24: { return 0.0009 * grainOf(l); } case 25: { return 0.0009 * grainOf(l.zyx); } case 26: { return 0.0009 * grainOf(l.xzy); }
    default: { return 0.0; }
  }
}
/** How far across a dial the next pixels are. */ var<private> dialX: vec2f; var<private> dialY: vec2f;
fn figure(p: vec2f, n: u32, tall: f32) -> f32 { return letter(p / tall + vec2f(0.0, 0.5), n, dialX / tall, dialY / tall); }
fn needle(p: vec2f, a: f32, long: f32) -> f32 { let d = vec2f(sin(a), cos(a)); let on = dot(p, d); return (1.0 - smoothstep(0.022, 0.045, abs(p.x * d.y - p.y * d.x) + max(0.0, on) * 0.02)) * step(-0.16, on) * step(on, long); }
/** An instrument, u and v from 0 to 1: revs, speed, fuel, volts, a compass, or a chart plotter. */
fn dialOf(kind: i32, uv: vec2f, s: vec4f, on: f32, t: f32) -> Hull {
  let p = uv * 2.0 - 1.0; let r = length(p); var h = Hull(vec3f(0.008), 0.10, vec3f(0.0)); let ink = vec3f(0.72, 0.74, 0.70);
  if (kind == 5) { // Its own little chart: water, land, soundings, and the boat in the middle.
    if (max(abs(p.x), abs(p.y)) > 0.93) { return Hull(vec3f(0.012), 0.35, vec3f(0.0)); } let q = p * 1.6 + vec2f(cos(s.w * 6.2832), sin(s.w * 6.2832)); let land = smooth2(q * 1.7 + 3.0) * 0.65 + smooth2(q * 5.0) * 0.35; var c = mix(vec3f(0.10, 0.33, 0.52), vec3f(0.30, 0.55, 0.66), smoothstep(0.44, 0.50, land)); c = mix(c, vec3f(0.62, 0.52, 0.24), smoothstep(0.545, 0.55, land)); c = mix(c, vec3f(0.05, 0.12, 0.18), 1.0 - smoothstep(0.0, 0.014, abs(land - 0.47)));
    let a = abs(p.x) * 2.0 + p.y; if (p.y > -0.10 && a < 0.14) { c = vec3f(0.7, 0.04, 0.02); } if (p.y > 0.76) { c = vec3f(0.02); let n = u32(clamp(s.y * 40.0, 0.0, 39.0)); c = mix(c, ink, max(figure(p - vec2f(-0.10, 0.85), n / 10u, 0.13), figure(p - vec2f(0.04, 0.85), n % 10u, 0.13))); }
    h.c = c * 0.12; h.e = c * on * 0.55; h.rough = 0.07; return h;
  }
  if (kind == 4) { let a = atan2(p.x, p.y) / 6.2832 + s.w; let tick = abs(fract(a * 24.0 + 0.5) - 0.5); let big = abs(fract(a * 4.0 + 0.5) - 0.5); if (r > 0.60 && r < 0.92 && tick < 0.07 / r) { h.c = ink; } if (r > 0.40 && r < 0.66 && big < 0.028) { h.c = ink; } if (abs(p.x) < 0.03 && p.y > 0.55) { h.c = vec3f(0.7, 0.05, 0.02); } h.e = h.c * on * 0.22; h.rough = 0.03; return h; }
  var turn = atan2(p.x, p.y); let least = select(2.36, 1.05, kind >= 2); let many = select(select(8.0, 6.0, kind == 0), 4.0, kind >= 2); let along = (turn + least) / (2.0 * least); let value = select(select(s.y, s.x, kind == 0), select(0.72, 0.62, kind == 3), kind >= 2) * select(0.0, 1.0, on > 0.0 || kind >= 2) * select(1.0, on * 3.0, kind >= 2 && on < 0.33);
  if (along > -0.01 && along < 1.01) { let small = abs(fract(along * many * 5.0 + 0.5) - 0.5) / (many * 5.0) * 2.0 * least * r; let large = abs(fract(along * many + 0.5) - 0.5) / many * 2.0 * least * r; if (r > 0.80 && r < 0.93 && small < 0.012) { h.c = ink * 0.7; } if (r > 0.72 && r < 0.93 && large < 0.020) { h.c = ink; } if (kind == 0 && along > 0.86 && r > 0.90 && r < 0.95) { h.c = vec3f(0.62, 0.03, 0.02); } }
  if (kind < 2) { /* The first and the last hang past the ends of the scale. */ let n = clamp(round(along * many), 0.0, many); let a = n / many * 2.0 * least - least; let v = u32(n) * select(1u, 1u, kind == 0); h.c = mix(h.c, ink, figure(p - vec2f(sin(a), cos(a)) * 0.55, min(v, 9u), 0.21)); }
  h.e = h.c * on * vec3f(0.24, 0.30, 0.26); let n = needle(p, value * 2.0 * least - least, 0.80); if (n > 0.0) { h.c = mix(h.c, vec3f(0.75, 0.10, 0.02), n); h.e = mix(h.e, vec3f(0.62, 0.09, 0.02) * on, n); } if (r < 0.10) { h.c = vec3f(0.02); h.e = vec3f(0.0); } h.rough = 0.05; return h;
}
fn boatSkin(k: i32, l: vec3f, tint: vec3f, paint: vec3f, glow: vec3f, s: vec4f, px: f32, t: f32) -> Hull {
  var h = Hull(tint * tint, 0.4, vec3f(0.0)); let near = 1.0 - smoothstep(0.0015, 0.005, px); let soft = max(px, 0.0008);
  switch k {
    case 0: { h.rough = 0.6; }
    case 1: { h.c = paint; h.rough = 0.075; let boot = tint.r - 0.5; if (tint.r > 0.004) {
        // Bottom paint, a white line over it, and the tide-mark water leaves on what is just above.
        let under = 1.0 - smoothstep(-soft, soft, l.y - boot + 0.026); let line = (1.0 - smoothstep(-soft, soft, l.y - boot)) * (1.0 - under); let old = smooth3(l * vec3f(7.0, 14.0, 7.0)); h.c = mix(h.c, vec3f(0.70), line); let foul = mix(vec3f(0.115, 0.018, 0.014), vec3f(0.085, 0.030, 0.022), old) * (0.8 + 0.4 * smooth3(l * 55.0)); h.c = mix(h.c, foul, under); h.rough = mix(h.rough, 0.62, under);
        let mark = exp(-max(0.0, l.y - boot) * 34.0) * (1.0 - under) * (0.35 + 0.65 * smooth2(vec2f(l.z * 34.0 + l.x * 21.0, l.y * 3.0))); h.c = mix(h.c, vec3f(0.30, 0.27, 0.16), 0.34 * mark); h.rough = mix(h.rough, 0.38, 0.6 * mark);
        let rub = smoothstep(0.66, 0.80, smooth2(vec2f(l.z * 2.6 + 4.0, l.y * 19.0))) * smoothstep(0.55, 0.9, smooth2(vec2f(l.z * 41.0, l.y * 160.0))) * (1.0 - under); h.rough = mix(h.rough, 0.42, rub * near); h.c = mix(h.c, h.c * 0.7 + vec3f(0.10), rub * near * 0.55); } }
    case 2: { h.rough = 0.15; let dirt = smooth3(l * 9.0) * 0.6 + smooth3(l * 31.0) * 0.4; h.c *= 0.93 + 0.09 * dirt; h.rough += 0.16 * smoothstep(0.55, 0.8, dirt); }
    case 3: { h.rough = 0.55; let trod = smooth2(l.xz * 5.0) * 0.7 + smooth2(l.xz * 21.0) * 0.3; h.c *= mix(1.0, 0.80 + 0.24 * trod, 0.9); let p = fract(vec2f(l.x + l.z, l.x - l.z) * 62.0) - 0.5; h.c *= mix(0.94, mix(0.80, 1.0, smoothstep(0.08, 0.20, min(abs(p.x), abs(p.y)))), near); }
    case 4: { let g = grainOf(l); h.c *= mix(1.0, 0.62 + 0.72 * g, 0.85) * vec3f(1.0, 0.97, 0.92); h.rough = 0.085; }
    case 5: { let plank = floor(l.x / 0.052 + 0.5); let u = abs(fract(l.x / 0.052 + 0.5) - 0.5) * 0.052; let g = grainOf(l + vec3f(0.0, plank * 0.7, plank * 3.1)); h.c *= (0.70 + 0.55 * g) * (0.86 + 0.28 * hash2(vec2f(plank, 3.0))); let grey = smooth2(l.xz * 3.0); h.c = mix(h.c, vec3f(dot(h.c, vec3f(0.33))) * vec3f(1.06, 1.0, 0.93), 0.25 + 0.35 * grey); let seam = smoothstep(0.0232 - soft, 0.0232 + soft, u); h.c = mix(h.c, vec3f(0.014), seam); h.rough = mix(0.78, 0.5, seam); }
    case 6: { h.rough = 0.40 + 0.10 * smooth3(l * 40.0); h.c *= 0.94 + 0.09 * smooth3(l * 14.0); }
    case 7: { h.rough = 0.72; h.c *= 0.88 + 0.22 * smooth3(l * 23.0); }
    case 8: { let a = abs(sin(dot(l, vec3f(410.0, 290.0, 350.0)))); h.c *= mix(0.86, mix(0.45, 1.05, a) * (0.9 + 0.2 * smooth3(l * 900.0)), near); h.rough = 0.9; }
    case 9: { h.rough = 0.14 + 0.07 * smooth3(l * 60.0); }
    case 10: { h.rough = 0.34; h.c *= 0.94 + 0.1 * smooth2(vec2f(l.y * 700.0 + l.x * 700.0, l.z * 9.0)); }
    case 11: { h.rough = 0.42; }
    case 12, 22: { return dialOf(i32(tint.b * 8.0), tint.rg, s, glow.b, t); }
    case 13, 14, 15: { h.rough = 0.12; if (glow.r > 0.0) { h.e = select(select(vec3f(1.0, 0.93, 0.82), vec3f(0.03, 1.0, 0.30), k == 14), vec3f(1.0, 0.03, 0.01), k == 13) * 7.0 * glow.r; } }
    case 16: { h.rough = 0.94; h.c *= 0.9 + 0.16 * smooth3(l * 30.0); }
    case 17: { let u = abs(fract(l.x * 46.0) - 0.5); h.c *= mix(0.92, mix(1.0, 0.45, smoothstep(0.32, 0.42, u)), near); h.rough = 0.88; }
    case 18: { h.rough = 0.8; }
    case 19: { h.c *= 0.8 + 0.4 * smooth3(l * 40.0); h.rough = 0.62; }
    case 20: { let old = smooth3(l * 50.0); h.c *= 0.75 + 0.35 * old; h.rough = 0.20 + 0.22 * old; }
    case 21: { let strip = floor(l.y / 0.019 + abs(l.x) * 9.0); let e = abs(fract(l.y / 0.019 + abs(l.x) * 9.0) - 0.5); let g = grainOf(l * vec3f(1.0, 1.0, 1.0) + vec3f(0.0, strip * 0.37, strip * 1.9)); h.c *= (0.60 + 0.62 * g) * (0.72 + 0.56 * hash2(vec2f(strip, 7.0))); h.c = mix(h.c, h.c * 0.35, smoothstep(0.455, 0.49, e) * near); h.rough = 0.38; /* oiled, not varnished: a shiny floor looks full of water */ }
    case 23: { let p = vec2f(l.x, l.z) * 150.0; let a = max(abs(sin(p.x)), abs(sin(p.y))); h.c *= mix(0.8, mix(0.30, 1.05, a), near); h.rough = 0.55; }
    case 24, 25, 26: { // Timber that has stood in the weather: silver on top, split along the grain, and green to where the tide comes.
        var q = l; if (k == 25) { q = l.zyx; } if (k == 26) { q = l.xzy; } let cut = floor(q.x * 6.7 + 0.5) * 1.7 + floor(l.z * 6.7 + 0.5) * select(0.0, 0.9, k == 25); let one = hash2(vec2f(cut, 5.0)); let g = grainOf(q + vec3f(0.0, cut * 0.31, cut)); h.c *= (0.62 + 0.62 * g) * (0.74 + 0.5 * one); let split_ = smoothstep(0.80, 0.86, smooth2(vec2f((q.x + q.y) * 90.0 + cut, q.z * 1.9))); h.c = mix(h.c, h.c * 0.25, split_ * near); h.rough = 0.86;
        let weed = 1.0 - smoothstep(0.10, 0.55, l.y + 0.35 * (smooth3(l * 5.0) - 0.5)); if (weed > 0.0) { let tuft = smooth3(l * vec3f(60.0, 14.0, 60.0)); h.c = mix(h.c, mix(vec3f(0.018, 0.030, 0.010), vec3f(0.055, 0.075, 0.022), tuft), weed * 0.85); h.rough = mix(h.rough, 0.45, weed); let shell = smoothstep(0.66, 0.74, smooth3(l * 48.0)) * (1.0 - smoothstep(-0.1, 0.2, l.y)); h.c = mix(h.c, vec3f(0.42, 0.40, 0.35), shell * 0.7); } }
    case 27: { // The jet ski: paint, a white flash low on the bow with a dark line over it, black flanks under the saddle, ribbed mats in the wells.
        let x = abs(l.x); let w = 0.50 + 0.10 * sin(l.z * 2.1 + 0.6); let edge = l.z - 0.26 - 0.42 * l.y; h.c = paint; h.rough = 0.075; let ahead_ = smoothstep(-soft, soft, edge); h.c = mix(h.c, vec3f(0.70, 0.71, 0.70), ahead_ * (1.0 - smoothstep(-soft, soft, l.y - w + 0.075))); let line = smoothstep(-soft, soft, edge - 0.10) * smoothstep(-soft, soft, l.y - w + 0.075) * (1.0 - smoothstep(-soft, soft, l.y - w + 0.054 + 0.03 * saturate(l.z - 1.0)));
        let flank = smoothstep(-soft, soft, l.y - 0.17) * (1.0 - smoothstep(-soft, soft, l.y - 0.455 - 0.03 * l.z)) * (1.0 - smoothstep(-soft, soft, l.z - 0.42 + 0.55 * (l.y - 0.17))) * (1.0 - smoothstep(0.30, 0.302, x)); let well = (1.0 - smoothstep(-soft, soft, l.y - 0.168)) * smoothstep(-soft, soft, x - 0.235) * (1.0 - smoothstep(-soft, soft, l.z - 0.50)); let dark = max(flank, line);
        h.c = mix(h.c, vec3f(0.028, 0.030, 0.034), dark); h.rough = mix(h.rough, 0.42, dark); let u = abs(fract(l.x * 46.0) - 0.5); h.c = mix(h.c, vec3f(0.045, 0.047, 0.05) * mix(0.92, mix(1.0, 0.45, smoothstep(0.32, 0.42, u)), near), well); h.rough = mix(h.rough, 0.88, well); }
    default: {}
  } return h;
}`;
/** After the car's own (car.wgsl.ts): sets c, e, rough_ and \`carve\`, which leans the normal. */
export const BOAT_USE = /* wgsl */ `var carve = vec3f(0.0); dialX = dpdx(v.tint.xy) * 2.0; dialY = dpdy(v.tint.xy) * 2.0; if (more == ${BOAT}) {
    let k = i32(v.sort + 0.5); let s = boatSkin(k, v.own, v.tint, m.colour.rgb, m.glow.rgb, m.car, fine, F.air.w); c = s.c; e = s.e; rough_ = s.rough; let M = matrices[v.mine]; let X = normalize(M[0].xyz); let Y = normalize(M[1].xyz); let Z = normalize(M[2].xyz);
    if (fine < 0.0045 && k > 2 && k != 4 && k != 9 && k != 10) { let q = 0.0006 + fine * 0.5; let h0 = reliefOf(k, v.own); let g = vec3f(reliefOf(k, v.own + vec3f(q, 0.0, 0.0)), reliefOf(k, v.own + vec3f(0.0, q, 0.0)), reliefOf(k, v.own + vec3f(0.0, 0.0, q))) - h0; let N = normalize(v.ownN); let lean = (g - N * dot(g, N)) / q * (1.0 - smoothstep(0.0012, 0.0045, fine)); let o = -lean * min(1.0, 0.9 / max(length(lean), 1e-4)); carve = X * o.x + Y * o.y + Z * o.z; }
    // Spray and rain: darker where it soaks in, brighter where it stands.
    let splash = m.car.z * smoothstep(0.0, 0.25, m.car.z * 1.5 - max(0.0, v.own.y - 0.05) * 1.1 - 0.35 * smooth3(v.own * 11.0)); var damp = splash; if (F.air.x > 0.0) { damp = max(damp, F.air.x * reached(v.at + vec3f(0.0, 0.05, 0.0), 0.6)); }
    if (damp > 0.0 && k != 12 && k != 22) { let soaks = smoothstep(0.35, 0.8, rough_); c *= mix(1.0, 0.62, damp * soaks); let lies = smoothstep(0.75, 0.97, normalize(v.n).y); rough_ = mix(rough_, mix(min(rough_, 0.24), 0.045, lies * smoothstep(0.45, 0.62, smooth2(v.own.xz * 7.0))), damp * (0.55 + 0.45 * lies)); /* never what says water */ if (abs(rough_ - 0.0572) < 0.007) { rough_ = 0.0645; } }
  }`;
