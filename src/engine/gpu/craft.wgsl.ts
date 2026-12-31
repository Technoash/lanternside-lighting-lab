// What is too fine to model on an aircraft, drawn on its skin from where on it a point is: paint, lettering, panel lines,
// cabin windows with the cabin behind them, and the screens in the cockpit. craft/models.ts makes the shapes; the two agree
// on where things are. Nobody's livery: the names are this town's own.
import { long, word, type Written } from "./glyphs.js"; import { HELI_WGSL } from "../../police/heli.wgsl.js";
import { cellOf, GRID } from "../lighting/lights.js";
/** Material.more.z, in the order craft/build.ts gives them. */
export const CRAFT_HULL = 23, CRAFT_WING = 24, CRAFT_SCREEN = 25, CRAFT_PANE = 26, CRAFT_FAN = 27;
/** A name on both sides of something: forward of which it starts and where its foot is, how tall, and how far it leans. It reads from left to right on either side. */
const named = (n: Written, z: number, y: number, h: number, lean = 0): string => { const l = long(n) * h, f = (v: number): string => v.toFixed(4); return `written(leant(vec2f(select(l.z - (${f(z)}), (${f(z + l)}) - l.z, l.x > 0.0), l.y - (${f(y)})), ${f(lean)}) / ${f(h)}, ${word(n)}, leant(vec2f(select(ownX.z, -ownX.z, l.x > 0.0), ownX.y), ${f(lean)}) / ${f(h)}, leant(vec2f(select(ownY.z, -ownY.z, l.x > 0.0), ownY.y), ${f(lean)}) / ${f(h)})`; };
export const CRAFT_WGSL = HELI_WGSL + /* wgsl */ `
fn leant(q: vec2f, k: f32) -> vec2f { return vec2f(q.x - q.y * k, q.y); }
fn cover(d: f32, px: f32) -> f32 { return smoothstep(px * 0.5, -px * 0.5, d); }
/** A thin dark joint every so often. */
fn joints(x: f32, every: f32, px: f32) -> f32 { let d = abs(fract(x / every + 0.5) - 0.5) * every; return smoothstep(0.004 + px, 0.002, d) * smoothstep(0.03, 0.006, px); }
/** \`l\`: where on the aircraft. \`D\`: the way it is looked along, in its own axes. */
fn craftSkin(more: i32, l: vec3f, t: vec3f, N: vec3f, D: vec3f, paint: vec3f, glow: vec3f, kind: i32, px: f32) -> Skin {
  var s = Skin(paint, 0.16, vec3f(0.0), 0.0); let x = abs(l.x); let grime = smooth2(l.zy * vec2f(0.5, 3.0) + l.x) * 0.10 + smooth2(l.zx * 5.0) * 0.04; let upright = abs(N.x) > 0.72;
  if (more == ${CRAFT_PANE}) { s.c = vec3f(0.012, 0.014, 0.017); s.rough = 0.04; return s; }
  if (kind == 3) {
    let blue = vec3f(0.012, 0.075, 0.155); let gold = vec3f(0.80, 0.42, 0.06); let k = cover(9.6 - (l.z + 0.72 * l.y - 1.1 * exp(-max(0.0, l.y + 1.0))), px);
    if (more == ${CRAFT_HULL} || (upright && l.z > 9.0 && l.y > 1.3)) { s.c = mix(vec3f(0.70, 0.70, 0.685), vec3f(0.36, 0.37, 0.385), cover(l.y + 1.22, px)); let back = l.z > 0.0 && x < 2.6; if (back) { s.c = mix(s.c, gold, cover(abs(l.z + 0.72 * l.y - 9.35) - 0.16, px)); s.c = mix(s.c, blue, k); }
      if (l.z > 9.0 && l.y > 3.0) { /* A lamp, for the town's name. */ let q = vec2f(l.z - 17.1, l.y - 5.5); let glass = rect(q, vec2f(0.0), vec2f(0.62, 0.78), 0.22); let cap = rect(q, vec2f(0.0, 1.0), vec2f(0.42, 0.13), 0.10); let foot = rect(q, vec2f(0.0, -1.0), vec2f(0.55, 0.12), 0.08); let ring = abs(length(q - vec2f(0.0, 1.32)) - 0.30) - 0.065; s.c = mix(s.c, gold, cover(min(min(max(glass, -(glass + 0.13)), min(cap, foot)), ring), px)); let flame = length(vec2f(q.x * (1.5 + 0.9 * clamp(q.y, -0.4, 0.6)), q.y + 0.1)) - 0.40; s.c = mix(s.c, vec3f(0.85, 0.62, 0.22), cover(flame, px)); }
      if (x > 1.0 && x < 2.3 && more == ${CRAFT_HULL}) {
        s.c = mix(s.c, blue, ${named("LANTERNSIDE", -12.1, 0.96, 0.70)});
        let z = l.z + 12.2; let row = floor(z / 0.533); let w = vec2f(z - (row + 0.5) * 0.533, l.y - 0.52); let win = rect(w, vec2f(0.0), vec2f(0.115, 0.165), 0.08); let there = row >= 0.0 && row < 46.0 && abs(row - 20.0) > 0.1; /* The window itself is a hole (craft/models.ts), with a cabin behind it. */
        if (there && win < 0.04) { s.c = mix(s.c, vec3f(0.50, 0.50, 0.50), cover(win - 0.033, px)); }
        for (var i = 0; i < 2; i++) { let d = rect(l.zy, vec2f(select(-13.15, 13.0, i == 1), 0.16), vec2f(0.43, 0.96), 0.14); s.c = mix(s.c, vec3f(0.10, 0.11, 0.12), smoothstep(0.012 + px, 0.006, abs(d)) * 0.8); }
      }
      if (x > 1.0 && l.z > 13.6) { s.c = mix(s.c, vec3f(0.75), ${named("MP LTR", 14.0, 0.55, 0.38)}); }
    } else { s.c = vec3f(0.47, 0.48, 0.49); if (x > 16.9) { s.c = blue; } }
  } else if (kind == 4) {
    let plum = vec3f(0.095, 0.016, 0.070); let cream = vec3f(0.74, 0.69, 0.56); let amber = vec3f(0.85, 0.38, 0.03); let sweep_ = l.y - (-0.35 - 0.0016 * (l.z + 24.0) * (l.z + 24.0) * step(-24.0, l.z) * 0.6);
    if (more == ${CRAFT_HULL} || (upright && l.z > 14.0 && l.y > 2.0)) { let engine = x > 5.0; s.c = mix(cream, plum, cover(-sweep_, px)); s.c = mix(s.c, amber, cover(abs(sweep_ + 0.16) - 0.10, px)); if (engine) { s.c = plum; }
      if (l.z > 14.0 && l.y > 3.5) { let q = vec2f(l.z - 24.35, l.y - 7.5); let moon = max(length(q) - 1.95, 1.62 - length(q - vec2f(0.95, 0.42))); s.c = mix(s.c, cream, cover(moon, px)); s.c = mix(s.c, amber, cover(length(q - vec2f(0.95, 0.42)) - 0.30, px)); }
      if (x > 1.0 && x < 3.0) { if (more == ${CRAFT_HULL}) { s.c = mix(s.c, cream, ${named("HALFMOON FREIGHT", -16.6, 0.45, 1.20, 0.16)}); } let d = rect(l.zy, vec2f(-14.6, 0.2), vec2f(1.75, 1.60), 0.12); if (l.x < 0.0) { s.c = mix(s.c, s.c * 0.35, smoothstep(0.016 + px, 0.008, abs(d))); } let e = rect(l.zy, vec2f(-20.2, 0.35), vec2f(0.50, 1.02), 0.14); s.c = mix(s.c, s.c * 0.35, smoothstep(0.014 + px, 0.007, abs(e))); if (l.z > 18.0) { s.c = mix(s.c, cream, ${named("MP HRN", 18.8, 1.15, 0.48, 0.16)}); } }
    } else { s.c = vec3f(0.46, 0.47, 0.475); if (x > 23.2) { s.c = plum; } }
  } else if (kind == 0) {
    let cream = vec3f(0.72, 0.70, 0.64); let teal = vec3f(0.020, 0.135, 0.150); let orange = vec3f(0.78, 0.23, 0.03); let line = l.y - (0.02 + 0.055 * l.z - 0.05 * exp(-(l.z + 2.2) * 2.0));
    if (more == ${CRAFT_HULL}) { s.c = mix(cream, teal, cover(line, px)); s.c = mix(s.c, orange, cover(abs(line - 0.045) - 0.016, px)); if (x > 0.05 && l.z > 1.9) { s.c = mix(s.c, teal, ${named("MP FLG", 2.2, 0.232, 0.20)}); } if (l.z < -1.02) { let d = min(abs(l.z + 1.03), abs(l.y - 0.02 + 0.02 * l.z)); s.c *= 1.0 - 0.7 * smoothstep(0.004 + px, 0.002, d); }
      if (x > 0.3 && l.z > -1.0 && l.z < 1.25) { let d = rect(l.zy, vec2f(0.08, 0.12), vec2f(0.50, 0.62), 0.10); s.c *= 1.0 - 0.6 * smoothstep(0.005 + px, 0.002, abs(d)); } }
    else if (upright) { s.c = mix(cream, teal, cover(4.62 - l.z - (l.y - 0.4) * 0.30, px)); s.c = mix(s.c, orange, cover(abs(4.55 - l.z - (l.y - 0.4) * 0.30) - 0.035, px)); }
    else { s.c = mix(cream, teal, cover(4.75 - x, px)); s.c = mix(s.c, orange, cover(abs(x - 4.68) - 0.035, px)); }
  } else if (kind == 1) {
    let orange = vec3f(0.66, 0.155, 0.018); let ink = vec3f(0.028, 0.032, 0.040); let white = vec3f(0.70, 0.69, 0.66); let line = l.y - (-0.40 + 0.16 * (l.z + 0.6) + 0.06 * sin(l.z * 1.3)); s.c = mix(orange, ink, cover(line, px)); s.c = mix(s.c, white, cover(abs(line - 0.05) - 0.03, px)); if (l.z > 2.4) { s.c = mix(s.c, ink, cover(5.0 - l.z + l.y * 0.4, px)); if (x > 0.05) { s.c = mix(s.c, white, ${named("MP GLD", 2.85, 0.275, 0.22)}); } }
    if (x > 0.4 && l.y < 0.95) { let d = min(rect(l.zy, vec2f(-0.62, 0.08), vec2f(0.56, 0.86), 0.12), rect(l.zy, vec2f(0.44, 0.12), vec2f(0.46, 0.80), 0.12)); s.c *= 1.0 - 0.65 * smoothstep(0.005 + px, 0.002, abs(d)); } if (more == ${CRAFT_WING}) { s.c = mix(orange, white, cover(abs(l.y - 1.05) - 0.05, px)); }
  } else if (kind == 2) {
    let w = l.z * 0.62 + 1.7 * smooth2(l.xz * vec2f(0.55, 0.45) + 3.0) + l.x * 0.35; let top = vec3f(0.145, 0.165, 0.190); let pale = vec3f(0.260, 0.285, 0.310); let under = vec3f(0.33, 0.355, 0.38); s.c = mix(top, pale, smoothstep(0.42, 0.58, abs(fract(w * 0.21) - 0.5) * 2.0)); s.c = mix(under, s.c, smoothstep(-0.25, 0.15, N.y + select(0.0, 0.35, more == ${CRAFT_HULL} && l.y > -0.1))); s.rough = 0.34;
    if (upright && l.y > 1.2 && l.z > 2.0) { s.c = mix(top, pale, cover(2.35 - l.y, px)); s.c = mix(s.c, vec3f(0.07), ${named("16", 4.6, 1.60, 0.58)}); s.c = mix(s.c, vec3f(0.62, 0.30, 0.05), cover(abs(l.y - 3.25) - 0.09, px)); }
    if (more == ${CRAFT_HULL}) { if (l.z < -7.55) { s.c = vec3f(0.085, 0.09, 0.095); s.rough = 0.42; } if (x < 0.30 && l.z < -5.2 && l.y > 0.0) { s.c = mix(s.c, vec3f(0.05), cover(abs(l.x) - 0.10 - 0.03 * (-5.2 - l.z), px) * step(-7.5, l.z)); } if (x > 0.7 && l.z < -2.2 && l.z > -2.95 && l.y < 0.55) { let v = l.z + 2.62 - (0.5 - l.y) * 0.35 * step(l.z, -2.3); s.c = mix(s.c, vec3f(0.50, 0.05, 0.03), cover(abs(v) - 0.045, px)); } }
  } else if (kind == 6) { s.c = heliPaint(l, N, more == ${CRAFT_HULL}, px); s.c *= 1.0 - 0.65 * heliGaps(l, px);
  } else { s.c = paint; s.rough = 0.42; if (l.y > 0.012 && abs(l.x) < 0.006 && l.z < 0.0) { s.c = vec3f(0.7, 0.25, 0.03); } return s; }
  // Plates, and what the weather leaves on them.
  let every = select(array<f32, 5>(0.72, 0.9, 1.05, 2.05, 2.6)[min(kind, 4)], 0.95, kind == 6); var gap = 0.0; if (more == ${CRAFT_HULL}) { gap = max(joints(l.z + 0.37, every, px), joints(l.y * select(1.0, 1.4, kind < 3 || kind == 6) + 0.21, every * 0.62, px)); } else if (t.x > 0.0) { gap = max(max(smoothstep(0.0035, 0.0015, abs(t.x - 0.15)), smoothstep(0.0035, 0.0015, abs(t.x - 0.58))) * smoothstep(0.03, 0.006, px), joints(select(l.x, l.y, upright), every, px));
    if (kind != 2 && kind != 1 && kind != 6 && t.x < 0.055 && !(upright && l.z > 0.0 && kind == 0)) { s.c = vec3f(0.60, 0.61, 0.62); s.rough = 0.17; gap = 0.0; } if (kind >= 3 && kind != 6 && t.z > 0.5 && !upright && abs(t.x - 0.19) < 0.002 && px < 0.02) { s.c = vec3f(0.05); } }
  /* What turns is a shade apart from what it hangs on, as panels painted on another day are: it is how it is seen to move. */ if (more == ${CRAFT_WING} && t.x > 0.0 && abs(t.z - 0.5) < 0.4) { s.c *= 0.80; }
  s.c *= 1.0 - 0.42 * gap; s.rough += 0.15 * gap; let dirt = select(0.35, 1.0, l.y < 0.0) * grime; s.c *= 1.0 - dirt * select(1.0, 1.8, kind == 2); s.rough += dirt * 0.35; return s;
}
/** Half the height of the screen being drawn, in metres: what its own measure counts in. */ var<private> tall: f32;
/** A number on a screen, right up against \`at\` from the left, and as high as its middle. \`q\` in the screen's own measure, \`h\` how tall. Every figure is as wide as the next, so none moves as they run. */
fn figures(q: vec2f, at: vec2f, value: f32, count: i32, h: f32) -> f32 {
  let w = h * 0.70; let u = (at.x - q.x) / w; let k = i32(floor(u)); if (u < 0.0 || k >= count) { return 0.0; } var v = u32(max(0.0, round(abs(value)))); for (var i = 0; i < k; i++) { v = v / 10u; } if (v == 0u && k > 0) { return 0.0; } let s = 1.0 / (h * tall);
  return letter(vec2f((0.5 - fract(u)) * w, q.y - at.y + h * 0.5) / h, v % 10u, ownX.xy * s, ownY.xy * s);
}
/** A label, its foot and its beginning at \`at\`. */
fn label(q: vec2f, at: vec2f, line: u32, h: f32) -> f32 { let s = 1.0 / (h * tall); return written((q - at) / h, line, ownX.xy * s, ownY.xy * s); }
/** The screens. \`v\`: speed in knots, height in feet, heading in degrees, climb in feet a minute; \`w\`: nose up and right wing down in radians, push 0 to 1.25; \`gear\`: flaps, and ten times the wheels (0 up, 1 on the way, 2 down). */
fn screen(l: vec2f, half: vec2f, shows: i32, v: vec4f, w: vec3f, gear: f32, bright: f32, px_: f32) -> vec3f {
  tall = half.y; let q = l / half.y; let px = px_ / half.y; let W = half.x / half.y; if (abs(q.x) > W || abs(q.y) > 1.0) { return vec3f(0.0); } var c = vec3f(0.006, 0.008, 0.011); let white = vec3f(0.85, 0.88, 0.9); let green = vec3f(0.10, 0.85, 0.30); let amber = vec3f(1.0, 0.55, 0.05); let cyan = vec3f(0.15, 0.75, 0.95);
  if (shows == 0) {
    let o = vec2f(0.0, 0.10); let r = q - o; let cs = cos(w.y); let sn = sin(w.y); let p = vec2f(r.x * cs - r.y * sn, r.x * sn + r.y * cs); let deg = 0.030; let y = p.y + w.x * 57.2958 * deg;
    if (rect(r, vec2f(0.0), vec2f(W * 0.56, 0.74), 0.08) < 0.0) { c = mix(vec3f(0.20, 0.095, 0.022), vec3f(0.020, 0.17, 0.46), cover(-y, px)); c = mix(c, white, cover(abs(y) - 0.012, px));
      let n = round(y / (5.0 * deg)); let long = select(0.09, 0.20, fract(abs(n) * 0.5) < 0.1); if (n != 0.0 && abs(n) < 17.0 && abs(p.y) < 0.52) { c = mix(c, white, cover(max(abs(y - n * 5.0 * deg) - 0.007, abs(p.x) - long), px)); if (fract(abs(n) * 0.5) < 0.1) { c = mix(c, white, figures(vec2f(p.x, y), vec2f(-0.24, n * 5.0 * deg), abs(n) * 5.0, 2, 0.085)); } }
      let a = atan2(r.x, r.y); let R = length(r); let tick = abs(fract((a + w.y) * 57.2958 / 30.0 + 0.5) - 0.5) * 30.0 / 57.2958; if (abs(a + w.y) < 1.1) { c = mix(c, white, cover(max(tick * R - 0.008, abs(R - 0.66) - 0.035), px)); } c = mix(c, amber, cover(max(abs(r.x) * 1.6 + r.y - 0.62, 0.55 - r.y), px));
      let bar = min(max(abs(r.y) - 0.018, abs(abs(r.x) - 0.30) - 0.11), rect(r, vec2f(0.0), vec2f(0.022), 0.0)); c = mix(c, vec3f(0.0), cover(bar - 0.012, px)); c = mix(c, amber, cover(bar, px)); }
    // Speed to the left, height to the right: tapes that slide by a window.
    let sx = q.x + W * 0.80; if (abs(sx) < W * 0.18 && abs(r.y) < 0.74) { c = vec3f(0.035, 0.040, 0.050); let u = v.x + r.y * 60.0; let n = round(u / 10.0) * 10.0; let d = (u - n) / 60.0; if (n >= 0.0) { c = mix(c, white, cover(max(abs(d) - 0.007, W * 0.12 - sx), px)); if (fract(n / 20.0) < 0.1 && abs(r.y) > 0.13) { c = mix(c, white, figures(vec2f(sx, d), vec2f(W * 0.09, 0.0), n, 3, 0.10)); } } let b = rect(vec2f(sx, r.y), vec2f(0.0), vec2f(W * 0.18, 0.105), 0.02); if (b < 0.0) { c = vec3f(0.0); c = mix(c, white, max(cover(-b - 0.012, px), figures(vec2f(sx, r.y), vec2f(W * 0.14, 0.0), v.x, 3, 0.145))); } }
    let hx = q.x - W * 0.77; if (abs(hx) < W * 0.185 && abs(r.y) < 0.74) { c = vec3f(0.035, 0.040, 0.050); let u = v.y + r.y * 600.0; let n = round(u / 100.0) * 100.0; let d = (u - n) / 600.0; c = mix(c, white, cover(max(abs(d) - 0.007, hx + W * 0.14), px)); if (fract(abs(n) / 200.0) < 0.1 && abs(r.y) > 0.13) { c = mix(c, white, figures(vec2f(hx, d), vec2f(W * 0.17, 0.0), n, 5, 0.085)); } let b = rect(vec2f(hx, r.y), vec2f(0.0), vec2f(W * 0.185, 0.105), 0.02); if (b < 0.0) { c = vec3f(0.0); c = mix(c, white, max(cover(-b - 0.012, px), figures(vec2f(hx, r.y), vec2f(W * 0.165, 0.0), v.y, 5, 0.115))); } }
    let cx = q.x - W * 0.975; if (abs(cx) < W * 0.03 && abs(r.y) < 0.74) { let k = clamp(v.w / 3000.0, -1.0, 1.0) * 0.70; c = mix(vec3f(0.02), green, cover(max(abs(r.y - k * 0.5) - abs(k) * 0.5, 0.0 - 1.0), px)); }
    c = mix(c, cyan, max(label(q, vec2f(-W * 0.80 - 0.06, 0.88), ${word("KT")}, 0.085), label(q, vec2f(W * 0.77 - 0.06, 0.88), ${word("FT")}, 0.085)));
    // Heading along the foot.
    if (q.y < -0.70) { let u = v.z + q.x / W * 45.0; let n = round(u / 10.0) * 10.0; let d = (u - n) / 45.0 * W; c = vec3f(0.035, 0.040, 0.050); c = mix(c, white, cover(max(abs(d) - 0.007, q.y * -1.0 - 0.78), px)); let b = rect(q, vec2f(0.0, -0.87), vec2f(0.24, 0.10), 0.02); if (b < 0.0) { c = vec3f(0.0); c = mix(c, white, max(cover(-b - 0.012, px), figures(q, vec2f(0.17, -0.87), v.z, 3, 0.14))); } else if (abs(d + 0.12) < 0.24) { c = mix(c, white, figures(vec2f(d, q.y), vec2f(0.10, -0.90), (n + 360.0) % 360.0 / 10.0, 2, 0.09)); } }
  } else if (shows == 1) {
    // Push round a dial; flaps; wheels.
    let r = q - vec2f(-W * 0.42, 0.28); let R = length(r); let a = atan2(r.x, r.y); let to = -2.3 + 4.0 * w.z / 1.25; if (R < 0.52 && a > -2.35 && a < 1.75) { c = mix(c, vec3f(0.12), cover(abs(R - 0.44) - 0.04, px)); if (a < to) { c = mix(c, select(green, amber, w.z > 1.02), cover(abs(R - 0.44) - 0.04, px)); } } c = mix(c, white, figures(q, vec2f(-W * 0.42 + 0.20, 0.24), w.z * 100.0, 3, 0.19)); c = mix(c, cyan, label(q, vec2f(-W * 0.42 - ${(long("PUSH") * 0.05).toFixed(3)}, -0.07), ${word("PUSH")}, 0.10));
    let f = fract(gear); let g = floor(gear * 0.1 + 0.001); let fl = gear - g * 10.0; let x = q.x - W * 0.42; c = mix(c, cyan, label(q, vec2f(W * 0.42 - ${(long("FLAPS") * 0.05).toFixed(3)}, 0.66), ${word("FLAPS")}, 0.10)); c = mix(c, vec3f(0.13), cover(rect(vec2f(x, q.y), vec2f(0.0, 0.50), vec2f(0.34, 0.035), 0.0), px)); c = mix(c, green, cover(rect(vec2f(x, q.y), vec2f(-0.34 + 0.34 * fl, 0.50), vec2f(0.34 * fl, 0.035), 0.0), px));
    c = mix(c, cyan, label(q, vec2f(W * 0.42 - ${(long("WHEELS") * 0.05).toFixed(3)}, 0.17), ${word("WHEELS")}, 0.10)); let tone = select(select(vec3f(0.10), amber, g > 0.5), green, g > 1.5); for (var i = -1; i < 2; i++) { let d = length(vec2f(x - f32(i) * 0.20, q.y + 0.02 - 0.08 * f32(1 - abs(i)))) - 0.065; c = mix(c, tone, cover(d, px)); }
    c = mix(c, cyan, label(q, vec2f(-W * 0.93, -0.40), ${word("CLIMB")}, 0.09)); let k = clamp(v.w / 2000.0, -1.0, 1.0); c = mix(c, vec3f(0.12), cover(rect(q, vec2f(0.1, -0.50), vec2f(W * 0.55, 0.012), 0.0), px)); c = mix(c, green, cover(rect(q, vec2f(0.1 + k * W * 0.55, -0.50), vec2f(0.02, 0.07), 0.0), px)); c = mix(c, white, figures(q, vec2f(0.32, -0.80), v.z, 3, 0.13));
  } else {
    let r = q - vec2f(0.0, -0.10); let R = length(r); let a = atan2(r.x, r.y) + v.z / 57.2958; let n = round(a * 57.2958 / 10.0); let d = (a * 57.2958 / 10.0 - n) * 10.0 / 57.2958 * R; let long = select(0.05, 0.10, fract(abs(n) / 3.0) < 0.05); c = mix(c, white, cover(max(abs(d) - 0.006, max(R - 0.78, 0.78 - long - R)), px)); c = mix(c, vec3f(0.25), cover(abs(R - 0.40) - 0.004, px)); c = mix(c, white, cover(abs(R - 0.785) - 0.006, px)); c = mix(c, amber, cover(max(abs(r.x) * 1.8 - (0.12 - r.y), -0.07 - r.y), px)); c = mix(c, green, cover(max(abs(r.x) - 0.005, abs(r.y - 0.42) - 0.33), px)); c = mix(c, white, figures(q, vec2f(0.17, 0.86), v.z, 3, 0.14)); let north = atan2(sin(a), cos(a)); c = mix(c, cyan, cover(max(abs(north) * R - (0.70 - R) * 0.5, 0.58 - R), px) * step(R, 0.70));
  } return c * bright;
}`;
export const CRAFT_USE = /* wgsl */ `if (more >= ${CRAFT_HULL} && more <= ${CRAFT_FAN}) {
    let M = matrices[v.mine]; let X = normalize(M[0].xyz); let Y = normalize(M[1].xyz); let Z = normalize(M[2].xyz); let d = normalize(v.at - F.eye.xyz); let D = vec3f(dot(d, X), dot(d, Y), dot(d, Z));
    if (more == ${CRAFT_SCREEN}) { e = screen(v.own.xy, m.colour.xy, i32(m.colour.z), m.car, m.glow.rgb, m.more.y, m.more.x, fine) ; c = vec3f(0.01); rough_ = 0.09; }
    else if (more == ${CRAFT_FAN}) { let r = length(v.own.xy); let a = atan2(v.own.y, v.own.x); let k = fract(a * 3.8197 /* two dozen of them */ + r * 1.4); let blade = 0.05 + 0.42 * smoothstep(0.0, 0.75, k) * smoothstep(1.0, 0.9, k); c = vec3f(0.42, 0.43, 0.45) * mix(blade, 0.26 + 0.06 * sin(r * 30.0), m.more.x); rough_ = 0.32; e = vec3f(0.0); }
    else { let s = craftSkin(more, v.own + m.car.yzw, v.tint, normalize(v.ownN), D, m.colour.rgb, m.glow.rgb, i32(m.car.x), fine); c = s.c; e = s.e; rough_ = s.rough; }
  }`;
/** Panes that move, and what hangs in the air: the glass pass's other kinds (GLASS in world.wgsl.ts). */
export const PANE_CANOPY = 1, PANE_DISC = 2, PANE_TRAIL = 3, PANE_FILM = 4, /** Of a car somebody looks out of, from inside it (app/trains.ts). */ PANE_ROOM = 5;
export const CRAFT_GLASS_VS = /* wgsl */ `
  if (kind == ${PANE_TRAIL} && M[2].y < 0.0) { /* A burner's flame: a sheet across the view that covers all of it, whichever way it is seen; what is in it is worked out along each line of sight. */
    let mid = M[3].xyz + M[0].xyz * 0.5; let L = length(M[0].xyz); let D = M[0].xyz / L; let to = mid - F.eye.xyz; let far = max(length(to), 0.1); let e = to / far; let c = dot(D, e); let sn = sqrt(max(0.0, 1.0 - c * c)); let R = M[1].x * 0.7; let side = normalize(cross(D, e) + vec3f(1e-5, 2e-5, 0.0)); let up = normalize(cross(e, side)); let near = far / max(far - L * 0.5 * abs(c) - R, far * 0.2);
    w = mid + (up * (pos.x - 0.5) * (L * sn + 2.0 * R) + side * (pos.y - 0.5) * 2.0 * R) * near; n = -e; own = vec3f(pos.xy, 0.0); extra = vec4f(3.0, f32(i), 0.0, M[2].y); }
  else if (kind == ${PANE_TRAIL}) { /* A stretch of vapour from one place to the next, turned to face the eye. */ let P = M[3].xyz + M[0].xyz * pos.x; let side = normalize(cross(M[0].xyz, P - F.eye.xyz) + vec3f(1e-6)); w = P + side * (pos.y - 0.5) * mix(M[1].x, M[1].y, pos.x); n = side; own = vec3f(pos.xy, 0.0); extra = vec4f(3.0, M[1].z, M[2].x, M[2].y); }
  else if (kind == ${PANE_FILM}) { /* Cloth of clear plastic, already in the world (town/raincoat.ts); round it and down it in metres come with it. */ w = pos.xyz; n = nrm.xyz; own = vec3f(pos.w, nrm.w, 0.0); extra = vec4f(4.0, 0.0, 0.0, 1.0); }
  else if (kind > 0) { let L = vec3f(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz)); n = M[0].xyz / L.x * nrm.x + M[1].xyz / L.y * nrm.y + M[2].xyz / L.z * nrm.z; own = pos.xyz * L; extra = vec4f(f32(kind), M[1].w, M[2].w, L.x); }`;
/** The spots: 1 where one is printed. */
export const SPOTS_WGSL = /* wgsl */ `
fn spots(own: vec2f, size: f32) -> f32 { let cell = own / 0.105; let g0 = vec2f(cell.x + 0.5 * (floor(cell.y) % 2.0), cell.y); let i0 = floor(g0); let d = length((fract(g0) - 0.5 - 0.28 * (vec2f(hash2(i0 + 3.1), hash2(i0 + 17.7)) - 0.5)) * 0.105) - 0.022; return 1.0 - smoothstep(-size * 0.7, size * 0.7 + 1e-4, d); }`;
/**
 * Thin milky plastic with spots printed on it. It lets most of what is behind it through, and less the more edge on it is seen; what it stops it scatters, from whichever side the
 * light came, and mostly onward: with a lamp behind it, it glows. Its creases are smooth, so each throws back a spark of every lamp.
 */
export const FILM_WGSL = SPOTS_WGSL + /* wgsl */ `
fn creases(q: vec2f, far_: bool) -> f32 { let a = q * vec2f(15.0, 8.0); let bent = a + smooth2(a * 0.7 + 3.0) * 1.8; let broad = abs(smooth2(bent) - 0.5) * 0.030; /* Behind another sheet the small ones do not show. */ if (far_) { return broad; } return broad + abs(smooth2(bent.yx * 2.7 + 11.0) - 0.5) * 0.010 + abs(smooth2(bent * 6.1 + 31.0) - 0.5) * 0.0032; }
fn film(P: vec3f, n0: vec3f, d: vec3f, own: vec2f, size: f32, at: vec2f) -> vec4f {
  /* A sheet seen from its inner side is seen through another: what it does with light is kept, but no ray is spent on it. */ let within = dot(d, n0) > 0.0; let n = n0 * -sign(dot(d, n0)); let T = normalize(cross(vec3f(0.0, 1.0, 0.001), n)); let B = cross(n, T); let e = max(0.0025, size); let h = creases(own, within); var tilt = vec2f(creases(own + vec2f(e, 0.0), within) - h, h - creases(own + vec2f(0.0, e), within)) / e * 0.9;
  let wet = F.air.x * 0.8; let bead = beads(own, size * 0.5, select(wet, 0.0, within)); tilt = mix(tilt, bead.xy * 0.8, bead.z); var N = normalize(n + T * tilt.x + B * tilt.y); if (dot(N, d) > -0.05) { N = normalize(N - d * (dot(N, d) + 0.05)); }
  let c = max(-dot(n, d), 0.10); let ink = spots(own, size);
  let stops = mix(1.0 - exp(-(0.15 + 0.16 * length(tilt)) / c), 1.0 - exp(-1.5 / c), ink); let tone = mix(vec3f(0.90, 0.92, 0.93), vec3f(0.80, 0.34, 0.03), smoothstep(0.0, 0.25, ink) /* where an edge is half ink, what is seen is mostly ink */);
  // From both sides: half of what it stops goes on through.
  let before = probeLight(P + n * 0.12, n, 0.667); var soft = before; if (!within) { soft = 0.5 * (before + probeLight(P - n * 0.12, -n, 0.667)); } let kd = dot(n, F.keyDir.xyz); if (F.keyDir.y > -0.02 && F.keyColour.r + F.keyColour.b > 0.05 * (before.r + before.b)) { soft += 0.5 * abs(kd) * F.keyColour.rgb * cloudOver(P) * transmitted(P + n * 0.03 * sign(kd), F.keyDir.xyz, 200.0); }
  var spark = vec3f(0.0); let g = ${cellOf("P")};
  if (all(g >= vec3i(0)) && all(g < vec3i(${GRID.join(", ")}))) { let b = u32((g.z * ${GRID[1]} + g.y) * ${GRID[0]} + g.x) * 3u;
    // A ray for the strongest only: a coat is several sheets deep, and a dozen rays from each of them cost as much as the rest of the picture. All are taken as open, and what that one loses on the way is taken off again.
    var most = 0.03; var to0 = vec3f(0.0); var soft0 = vec3f(0.0); var spark0 = vec3f(0.0);
    for (var k = 0u; k < 12u; k++) {
    let pair = lightGrid[b + (k >> 2u)]; let id = (select(pair.y, pair.x, (k & 2u) == 0u) >> ((k & 1u) * 16u)) & 0xffffu; if (id == 65535u) { break; } let l = lampAt(id, P, vec3f(0.0)); let sum = l.e.r + l.e.g + l.e.b; if (sum < select(0.004, 0.02, within)) { continue; }
    let to = l.at - P; let far = length(to); let L = to / far; let side = dot(n, L); let onward = pow(max(dot(L, d), 0.0), 10.0) * 2.2; /* A spark on a sheet behind another is lost in that one's own. */ var back = 0.0; if (!within && side > 0.0) { back = pow(max(dot(N, normalize(L - d)), 0.0), 260.0) * 6.0; } let s0 = l.e * (0.5 * abs(side) + onward); let s1 = l.e * back; soft += s0; spark += s1; if (sum > most) { most = sum; to0 = to; soft0 = s0; spark0 = s1; } }
    /* And none where that one is a small part of what is seen here. */ let far = length(to0); let part = dot(soft0 * stops + spark0, vec3f(1.0)) / max(dot(soft * stops + spark, vec3f(1.0)), 1e-4); if (far > 0.5 && !within && part > 0.30) { let L = to0 / far; let lost = smoothstep(0.30, 0.42, part) * (1.0 - transmitted(P + n * 0.03 * sign(dot(n, L)), L, far - 0.35)); soft = max(vec3f(0.0), soft - soft0 * lost); spark = max(vec3f(0.0), spark - spark0 * lost); } }
  let k = 1.0 + dot(N, d); let share = 0.04 + 0.7 * k * k * k * k * k; let r = reflect(d, N); /* Looked at squarely it shows a twentieth of what is before it, and what lies about does for that. */ var seen = vec4f(before, 1.0); if (share > 0.12 && !within) { seen = mix(seen, shownIn(P + n * 0.03, r), smoothstep(0.12, 0.17, share)); } let mirror = mix(skyRadiance(r), seen.rgb, seen.w) * share + spark; let a = saturate(stops + share + 0.12 * bead.z); return vec4f((soft * tone * stops + min(mirror, vec3f(8.0))) / max(a, 0.02), a);
}`;
export const CRAFT_GLASS_FS = /* wgsl */ `
  if (v.extra.x > 3.5) { return film(v.at, n, d, v.own.xy, size, v.clip.xy); }
  if (v.extra.x > 2.5 && v.extra.w < 0.0) { /* A burner's flame: blue-white where it is hottest, just inside the pipe; bright knots where the gas springs in and out; round them a red skirt that is torn and runs out to a ragged tip. Gathered along the line of sight, down to whatever stands in it. */
    let M = matrices[u32(v.extra.y)]; let L = length(M[0].xyz); let D = M[0].xyz / L; let O = F.eye.xyz - M[3].xyz; let R0 = M[1].x * 0.5; let seen = length(v.at - F.eye.xyz) * v.clip.z / max(textureLoad(gDepth, vec2i(v.clip.xy), 0), 1e-9);
    let dd = dot(d, D); let od = dot(O, D); let o = O - D * od; let b = d - D * dd; let A = max(dot(b, b), 1e-6); let B = dot(o, b); let C = dot(o, o) - R0 * R0 * 1.82 /* tongues stand out past the pipe's own width */; let q = B * B - A * C; if (q <= 0.0) { discard; } var t0 = (-B - sqrt(q)) / A; var t1 = (-B + sqrt(q)) / A;
    let inv = 1.0 / select(dd, 1e-5, abs(dd) < 1e-5); let s0 = -od * inv; let s1 = (L - od) * inv; t0 = max(max(t0, min(s0, s1)), 0.0); t1 = min(min(t1, max(s0, s1)), seen); if (t1 <= t0) { discard; }
    let U = normalize(cross(D, vec3f(0.31, 0.90, 0.17))); let W = cross(D, U); let run_ = F.air.w * 9.0; let N = 24; let step_ = (t1 - t0) / f32(N); let grain = fract(52.9829189 * fract(dot(floor(v.clip.xy), vec2f(0.06711056, 0.00583715)))); var light = vec3f(0.0); var thick = 0.0;
    for (var k = 0; k < N; k++) {
      let p = O + d * (t0 + (f32(k) + grain) * step_); let s = dot(p, D); let x = saturate(s / L); let e = vec2f(dot(p, U), dot(p, W)) / R0; let r = length(e);
      /* Tongues: drawn out along it, carried back with the gas, and wilder the further out. */ let wild = smooth2(vec2f(e.x * 1.9 + e.y * 1.1 + 7.0, s * 1.5 - run_)) * 0.62 + smooth2(vec2f(e.y * 3.7 - e.x * 1.7 + 31.0, s * 3.6 - run_ * 2.1)) * 0.38 - 0.5;
      let reach = 0.90 * pow(max(0.0, 1.0 - x * (1.0 - 0.75 * wild)), 0.75) * (1.0 + 1.1 * wild * smoothstep(0.05, 0.6, x)); let u = r / max(reach, 0.02); if (reach < 0.02 || u > 1.6) { continue; } /* Against a night sky the last hundredth of it still shows: it must run out to nothing, or it has an outline. */ let rim = 1.0 - smoothstep(0.15, 1.6, u); let begin = smoothstep(0.0, 0.25, s) * rim * rim;
      let skirt = exp(-1.8 * u * u) * pow(1.0 - x, 1.5) * (0.75 + 1.3 * wild) * begin; let hot = exp(-4.5 * r * r) * exp(-s / 0.62) * begin; let knot = exp(-13.0 * r * r) * pow(0.5 + 0.5 * cos((s - 0.95) * 8.4), 3.0) * exp(-s / 1.4) * (1.0 - x) * (0.8 + 0.8 * wild) * begin;
      light += mix(vec3f(6.0, 2.1, 0.60), vec3f(4.2, 0.85, 0.13), smoothstep(0.05, 0.7, x)) * skirt + vec3f(3.0, 3.8, 6.2) * hot + vec3f(8.5, 7.4, 7.6) * knot; thick += skirt * 0.55 + hot * 0.5 + knot * 0.9;
    }
    /* Looked into from behind it is metres deep, and yet the pipe still shows through it. */ let deep_ = step_ * mix(0.05, 1.0, sqrt(A)); let a = 1.0 - exp(-thick * deep_); if (a < 0.002) { discard; } return vec4f(light * deep_ / a, saturate(a)); }
  if (v.extra.x > 2.5) { let q = abs(v.own.y - 0.5) * 2.0; let soft = (1.0 - q * q) * (1.0 - q * q); let a = mix(v.extra.y, v.extra.z, v.own.x) * soft; let torn = 0.55 + 0.75 * smooth2(vec2f(dot(v.at, vec3f(0.11, 0.07, 0.13)), q * 1.5 + v.extra.w)); let L = skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.55 + F.horizon.rgb * 0.25 + F.keyColour.rgb * 0.27 * step(0.0, F.keyDir.y); return vec4f(L, saturate(a * torn)); }
  if (v.extra.x > 1.5) { // Blades too fast to see: how much of each ring they cover.
    let q = (v.own.xy / v.extra.w - 0.5) * 2.0; let r = length(q); if (r > 1.0 || r < 0.09) { discard; } let R = v.extra.w * 0.5; let near = select(1.0, 0.0, r > 0.985); let share = v.extra.y / max(r, 0.12); let wave = 1.0 + 0.55 * cos(2.0 * (atan2(q.y, q.x) - v.extra.z)) ; let up = select(-1.0, 1.0, dot(v.n, d) < 0.0) * normalize(v.n); let L = probeLight(v.at + up * 0.3, up, 0.667) * 0.05 + skyRadiance(reflect(d, up)) * 0.03; let tip = smoothstep(0.945, 0.96, r); return vec4f(mix(L, L * 9.0, tip), saturate(share * wave * near) * smoothstep(1.0, 0.985, r)); }`;
