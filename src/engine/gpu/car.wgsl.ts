// The parts of a car too fine to model, drawn on its skin from where on the car a point is: metres from the middle of its
// floor, nose toward -z. town/car.ts makes the shape; the two agree on the arches, the belt line and the windows.
import { MARKED_SKIN, POLICE_USE, POLICE_WGSL } from "../../police/police.wgsl.js";
/** Material.more.z: the sides, the band the side windows are in, and the bonnet, screens and roof. */
export const CAR_SIDE = 20, CAR_BAND = 21, CAR_TOP = 22; /** The inside of the roof and the pillars. */ export const CAR_LINING = 28;
/** Needs hash2 and the lettering (glyphs.ts). Before what glows is settled. m.glow.r is on when its lamps are, m.glow.g when it brakes, m.glow.b when it goes backwards. */
export const CAR_WGSL = /* wgsl */ `
fn rect(p: vec2f, c: vec2f, h: vec2f, r: f32) -> f32 { let q = abs(p - c) - h + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
/** How much ink there is, \`p\` metres from the middle of a plate: three letters, a gap and three figures, narrow as plates' are. None of them is an I, O, Q or Z, which read as figures. */
fn plate(p: vec2f, side: f32, car: f32) -> f32 {
  let wide = 0.0475; var x = p.x + 0.166; if (x > 3.0 * wide) { x -= 0.047; if (x < 3.0 * wide) { return 0.0; } } let col = floor(x / wide); if (col < 0.0 || col > 5.0) { return 0.0; }
  let h = hash2(vec2f(col * 7.0 + 3.0, car)); let n = select(u32(h * 9.99), 10u + u32(h * 19.99), col < 3.0); let s = vec2f(1.0 / (0.077 * 0.76), 1.0 / 0.077); return letter(vec2f(x - (col + 0.5) * wide, p.y + 0.0385) * s, n, ownX.xy * s * vec2f(side, 1.0), ownY.xy * s * vec2f(side, 1.0));
}
/** How far to each side a pane in the top goes, as paneHalf in town/car.ts: in front it narrows with the roof, and the pillar beside it keeps its width. */
fn paneHalf(z: f32, glass: vec4f) -> f32 { if (z > 0.5 * (glass.y + glass.z)) { return 0.62; } return select(0.553, 0.612, glass.w > 2.0) + 0.139 * (glass.y - z); }
/** How far inside a pane a place on the skin is, in metres: what is more than nothing is a hole, with a pane of its own in it (town/car.ts says the same in paneAt). */
fn carPane(top: bool, l: vec3f, t: vec3f, glass: vec4f) -> f32 {
  if (top) { let front = l.z < 0.5 * (glass.y + glass.z); let a = select(glass.z, glass.x, front); let b = select(glass.w, glass.y, front); return min(min(l.z - a, b - l.z), paneHalf(l.z, glass) - abs(l.x)) - 0.035; }
  if (t.y <= 0.075) { return -1.0; } let up = t.x * t.y; let down = (1.0 - t.x) * t.y; let e = min(min(up - 0.010, down - 0.020), min(glass.w - 0.30 - up * 0.95 - l.z, l.z - glass.x - 0.16)); let post = min(abs(l.z - 0.30 + up * 0.10), abs(l.z - glass.w + 0.78 + up * 0.55)); return min(e, post - 0.022) - 0.014;
}
struct Skin { c: vec3f, rough: f32, e: vec3f, dent: f32 };
/** \`l\`: where on the car. \`px\`: how many metres a pixel is there. \`t\`: along the window band, how far up, and how tall it is. */
fn carSkin(more: i32, l: vec3f, t: vec3f, paint: vec3f, glow: vec3f, glass: vec4f, face: vec3f, px: f32) -> Skin {
  var s = Skin(paint, 0.10, vec3f(0.0), 0.0); let x = abs(l.x); let soft = max(px, 0.0015); let black = vec3f(0.012); var gap = 1.0; let side = abs(face.x) > 0.55;
  if (more == ${CAR_TOP}) {
    let front = l.z > glass.x && l.z < glass.y; let back = l.z > glass.z && l.z < glass.w; if (front || back) {
      let a = select(glass.z, glass.x, front); let b = select(glass.w, glass.y, front); let e = min(min(l.z - a, b - l.z), paneHalf(l.z, glass) - x); var open = e > 0.035; s.c = black * 1.4; s.rough = 0.04; let band = 1.0 - smoothstep(0.035, 0.035 + soft, e); s.c = mix(s.c, vec3f(0.004), band); s.rough = mix(s.rough, 0.10, band);
      if (front) { for (var i = 0; i < 2; i++) { let o = vec2f(select(-0.05, -0.62, i == 1), glass.x + 0.035); let d = vec2f(l.x, l.z) - o; let w = normalize(vec2f(0.60, 0.075)); let k = clamp(dot(d, w), 0.0, 0.58); if (length(d - w * k) < 0.011) { open = false; s.c = vec3f(0.01); s.rough = 0.5; } } }
      if (back && x < 0.52) { let line = abs(fract((l.z - glass.z) * 26.0) - 0.5) / 26.0; if (line < 0.0012 && px < 0.004 && e > 0.06) { open = false; s.c = vec3f(0.09, 0.05, 0.03); } } if (open) { discard; } return s;
    }
    if (l.z < glass.x) { gap = min(abs(l.z - glass.x + 0.03), abs(x - 0.655)); if (l.z < -2.02) { gap = 1.0; } } else if (l.z > glass.w) { gap = min(abs(l.z - glass.w - 0.035), abs(x - 0.60)); }
    else { gap = abs(x - 0.50); if (l.z < glass.y + 0.10 || l.z > glass.z - 0.05) { gap = 1.0; } if (rect(l.xz, vec2f(0.0, glass.z - 0.12), vec2f(0.018, 0.07), 0.018) < 0.0) { s.c = black * 2.0; s.rough = 0.25; } }
  } else if (more == ${CAR_BAND}) {
    let up = t.x * t.y; let down = (1.0 - t.x) * t.y; let rear = glass.w - 0.30 - up * 0.95; let e = min(min(up - 0.010, down - 0.020), min(rear - l.z, l.z - glass.x - 0.16)); if (t.y > 0.075 && e > 0.0) { s.c = black; s.rough = 0.045; let post = min(abs(l.z - 0.30 + up * 0.10), abs(l.z - glass.w + 0.78 + up * 0.55)); let frame = min(e, post - 0.022); if (frame >= 0.014) { discard; } s.c = vec3f(0.006); s.rough = 0.12; } else if (t.y > 0.075 && e > -0.010) { s.c = vec3f(0.30); s.rough = 0.16; }
    else if (l.z > -0.70 && l.z < 1.1) { gap = min(abs(l.z - 0.30 + up * 0.10), 1.0); }
  } else {
    let wz = min(abs(l.z + 1.32), abs(l.z - 1.30)); let arch = length(vec2f(wz, l.y - 0.312)); if (x > 0.5 && arch < 0.375) { discard; } let lip = arch - 0.375; let skirt = l.y < 0.30 || (lip < 0.032 && side);
    let end = select(-l.z, l.z, l.z > 0.0); let nose = l.z < 0.0; let y0 = select(0.0, 0.10, glass.w > 2.0); // the tall one sits higher
    if (skirt) { s.c = vec3f(0.022); s.rough = 0.62; }
    else if (side && end < 1.75) {
      // Doors, handles, a filler flap.
      gap = min(min(abs(l.z + 0.78 - (l.y - 0.6) * 0.10), abs(l.z - 0.30)), select(1.0, abs(l.z - 1.02 + (l.y - 0.55) * 0.35), l.y > 0.45)); if (l.z > -0.74 && l.z < 1.05) { gap = min(gap, abs(l.y - 0.335)); }
      for (var i = 0; i < 2; i++) { let h = rect(l.zy, vec2f(select(0.13, 0.80, i == 1), 0.805 + y0 * 1.5), vec2f(0.095, 0.014), 0.013); if (h < 0.0) { s.dent = 0.9 * sign(l.y - 0.805 - y0 * 1.5); s.c = paint * 0.95; } else if (h < 0.010) { s.c = paint * 0.35; } }
      if (l.x > 0.0) { gap = min(gap, abs(rect(l.zy, vec2f(1.42, 0.80 + y0), vec2f(0.075, 0.07), 0.03))); } if (rect(l.zy, vec2f(-1.68, 0.60 + y0), vec2f(0.03, 0.010), 0.008) < 0.003) { s.c = vec3f(0.6, 0.25, 0.02); }
    } else {
      let lampY = select(0.755, 0.655, nose) + y0 * 1.4; let inner = select(0.36, 0.42, nose); let outer = select(0.95, 0.93, nose); let slope = (x - inner) * select(0.06, 0.10, nose); let d = rect(vec2f(x, l.y - slope), vec2f((inner + outer) * 0.5, lampY), vec2f((outer - inner) * 0.5, select(0.062, 0.050, nose)), 0.028); let along = end > select(1.80, 1.74, nose);
      if (d < 0.0 && along) {
        let q = vec2f(x, l.y - slope - lampY); s.rough = 0.05; if (nose) { let eye = min(length(q - vec2f(0.56, 0.0)), length(q - vec2f(0.70, 0.0))); s.c = mix(vec3f(0.05), vec3f(0.42), smoothstep(0.044, 0.030, eye)); let strip = abs(q.y + 0.036); if (strip < 0.007) { s.c = vec3f(0.8); s.e = vec3f(1.0, 0.98, 0.94) * 2.6; } if (glow.r > 0.0) { s.e = max(s.e, vec3f(1.0, 0.95, 0.86) * 14.0 * glow.r * smoothstep(0.038, 0.020, eye)); } }
        else { let rib = smoothstep(0.25, 0.75, abs(fract(x * 38.0) - 0.5) * 2.0); s.c = vec3f(0.34, 0.006, 0.006) * (0.55 + 0.6 * rib); let bar = smoothstep(0.050, 0.030, abs(q.y)) * smoothstep(0.0, -0.014, d); if (glow.r > 0.0) { s.e = vec3f(1.0, 0.012, 0.006) * 1.1 * glow.r * bar * (0.5 + 0.5 * rib); } if (glow.g > 0.0) { s.e = max(s.e, vec3f(1.0, 0.014, 0.007) * 3.0 * bar); } if (x < inner + 0.12 && abs(q.y) < 0.020) { s.c = vec3f(0.55); s.e *= 0.1; if (glow.b > 0.0) { s.e = vec3f(1.0, 0.96, 0.88) * 3.0; } } }
        s.c = mix(s.c, vec3f(0.01), smoothstep(-0.006, 0.0, d));
      } else if (d < 0.006 && along) { s.c = black; s.rough = 0.4; }
      else if (nose) {
        let grille = min(rect(vec2f(x, l.y), vec2f(0.0, 0.40 + y0), vec2f(0.60, 0.075), 0.03), rect(vec2f(x, l.y), vec2f(0.0, 0.585 + y0 * 1.3), vec2f(0.34, 0.035), 0.02)); if (grille < 0.0) { let cell = abs(fract(vec2f(l.x, l.y) * vec2f(42.0, 60.0) + vec2f(0.5 * floor(fract(l.y * 30.0) * 2.0), 0.0)) - 0.5); s.c = mix(vec3f(0.004), vec3f(0.045), smoothstep(0.32, 0.42, max(cell.x, cell.y))); s.rough = 0.35; } else if (grille < 0.007) { s.c = vec3f(0.45); s.rough = 0.12; } if (rect(l.xy, vec2f(0.0, 0.675 + y0 * 1.4), vec2f(0.045, 0.026), 0.026) < 0.0) { s.c = vec3f(0.6); s.rough = 0.08; } gap = abs(l.y - 0.70 - y0 * 1.4); if (x > 0.4) { gap = 1.0; }
      } else { if (l.y < 0.40 + y0) { s.c = vec3f(0.022); s.rough = 0.6; } gap = min(abs(l.y - 0.60 - y0), select(1.0, abs(x - 0.60), l.y > 0.60 + y0)); }
      // The plate, front and back.
      let py = select(0.665, 0.40, nose) + y0; let p = rect(l.xy, vec2f(0.0, py), vec2f(0.186, 0.062), 0.008); if (p < 0.0 && end > 1.9) { s.c = vec3f(0.62, 0.62, 0.58); s.rough = 0.45; let way = select(1.0, -1.0, nose); let ink = plate(vec2f(l.x * way, l.y - py), way, floor(paint.r * 900.0) + floor(paint.b * 500.0) + floor(paint.g * 700.0) * 3.0); s.c = mix(s.c, vec3f(0.012, 0.014, 0.03), ink); } else if (p < 0.012 && end > 1.9) { s.c = vec3f(0.02); s.rough = 0.5; }
    }
  }
  let line = 1.0 - smoothstep(0.0022, 0.0022 + soft, gap); if (all(s.c == paint)) { s.c = mix(paint, vec3f(0.004), line * 0.92 * smoothstep(0.02, 0.006, px)); s.rough = mix(s.rough, 0.7, line); }
  return s;
}` + POLICE_WGSL;
export const CAR_USE = /* wgsl */ `var dent = 0.0; ownX = dpdx(v.own); ownY = dpdy(v.own); let fine = length(fwidth(v.own)); if (more >= ${CAR_SIDE} && more <= ${CAR_TOP}) {
    var body = m.colour.rgb; if (m.more.y >= ${MARKED_SKIN}.0) { body = marked(more, v.own, body, i32(m.more.y + 0.5) - ${MARKED_SKIN}, select(0.0, 1.0, m.car.w > 2.0), fine); }
    let s = carSkin(more, v.own, v.tint, body, m.glow.rgb, m.car, normalize(v.ownN), fine); let V = normalize(F.eye.xyz - v.at); let facing = abs(dot(normalize(v.n), V)); c = s.c; e = s.e; rough_ = s.rough; dent = s.dent;
    // Flakes in the paint: brighter face on, darker edge on.
    if (all(s.c == body)) { c *= 0.62 + 0.62 * facing * facing; /* Each a millimetre: from further off than they can be told apart, their average, or the few a pixel happens to land on stand out as a grid of dots. */ c += vec3f(0.05) * mix(0.015, step(0.985, hash2(floor(v.own.xy * 900.0) + floor(v.own.z * 900.0))), 1.0 - smoothstep(0.4, 1.0, fine * 900.0)) * facing; }
  } else if (more == ${CAR_LINING}) { if (carPane(v.tint.z > 0.5, v.own, v.tint, m.car) > 0.006) { discard; } c = m.colour.rgb; }` + POLICE_USE;

