// What the police's vehicles have over anybody's car: markings, windows that are really open, lamps and the screen by the
// driver. Drawn from where on the car a point is, as gpu/car.wgsl.ts draws the rest, and with its functions.
import { ink } from "./force.js";
import { LETTERS_WGSL } from "./letters.js";
/** Material.more.z: the inside of a car's skin, a lamp's lens, and the cabin's screen. */
export const LINING = 34, LENS = 35, TERMINAL = 36;
/** Material.more.y of a car's skin: 1 is anybody's. These, and the vehicle's number on top, have open windows. */
export const PLAIN_SKIN = 100, MARKED_SKIN = 200;
export const POLICE_WGSL = LETTERS_WGSL + /* wgsl */ `
/** The force's colours over a marked car: a swell of petrol from the front wheel to the tail, coral along its crest, and the lettering. */
fn marked(more: i32, l: vec3f, white: vec3f, n: i32, tall: f32, px: f32) -> vec3f {
  let petrol = ${ink("petrol")}; let coral = ${ink("coral")}; let x = abs(l.x); var c = white; let read = select(-l.z, l.z, l.x < 0.0); let lift = tall * 0.13;
  if (more == 20) {
    let end = abs(l.z); let nose = l.z < -1.98 && x < 0.74; let tail = l.z > 2.06 && x < 0.74; if (x < 0.187 && end > 1.9 && abs(l.y - select(0.665, 0.40, l.z < 0.0) - tall * 0.10) < 0.063) { return white; /* under the plate, whose letters come from it */ }
    let u = saturate((l.z + 1.25) / 3.3); let crest = 0.30 + lift + u * u * (0.30 + 0.34 * u) + 0.02 * sin(l.z * 2.2); if (!nose) { c = mix(c, petrol, inked(l.y - crest, px)); c = mix(c, coral, inked(abs(l.y - crest - 0.028) - 0.011, px)); }
    if (tail) { c = mix(c, white, inked(inkOf(0, vec2f(l.x, l.y - 0.500 - tall * 0.10) / 0.075) * 0.075, px)); }
    if (x > 0.6 && !tail && !nose) {
      let high = 0.215; c = mix(c, petrol, inked(inkOf(0, vec2f(read - select(-0.20, 0.20, l.x < 0.0), l.y - 0.555 - lift) / high) * high, px));
      let b = badge(vec2f(read - select(1.02, -1.02, l.x < 0.0), l.y - 0.735 - lift) / 0.22, px / 0.22); c = mix(c, b.rgb, b.a);
      if (l.z > 1.70) { c = mix(c, white, inked(inkOfNumber(n, vec2f(read - select(-1.90, 1.90, l.x < 0.0), l.y - 0.49 - lift) / 0.105) * 0.105, px)); } }
  } else if (more == 22) {
    if (l.z < -1.1) { let high = 0.17; c = mix(c, petrol, inked(inkOf(0, vec2f(-l.x, l.z + 1.72) / high) * high, px)); } else if (l.z > 0.30 && x < 0.50 && l.y > 1.2) { let high = 0.36; c = mix(c, petrol, inked(inkOfNumber(n, vec2f(l.x, 0.86 - l.z) / high) * high, px)); }
  } return c;
}
/** A lens over rows of lamps. \`turn\`: which way the blue beam points; \`on\`: 0 is off. */
fn lens(l: vec3f, N: vec3f, turn: f32, on: f32, px: f32) -> Skin {
  var s = Skin(vec3f(0.16, 0.17, 0.19), 0.07, vec3f(0.0), 0.0); let flat_ = normalize(vec2f(N.x, N.z) + vec2f(1e-5)); let to = vec2f(-sin(turn), -cos(turn)); let along = select(l.x, l.z, abs(N.x) > 0.75);
  let cell = vec2f(abs(fract(along / 0.034) - 0.5), abs(fract(l.y / 0.030) - 0.5)); let far = smoothstep(0.004, 0.014, px); let dot_ = mix(smoothstep(0.42, 0.20, length(cell)), 0.42, far); s.c *= mix(0.55 + 0.5 * dot_, 0.8, far); if (on <= 0.0) { return s; }
  let k = dot(flat_, to); let blue = clamp((k - 0.1) / 0.5, 0.0, 1.0); let red = clamp((-k - 0.1) / 0.5, 0.0, 1.0); s.e = (vec3f(0.05, 0.20, 1.0) * blue * 13.0 + vec3f(1.0, 0.055, 0.03) * red * 10.0) * on * (0.25 + 0.75 * dot_); return s;
}
/** The driver's screen: the streets about the car, where it is, and what it has been told, as bars of writing. */
fn terminal(l: vec2f, half: vec2f, heading: f32, at: vec2f, alert: f32, px: f32) -> vec3f {
  if (abs(l.x) > half.x || abs(l.y) > half.y) { return vec3f(0.0); } let q = l / half.y; let W = half.x / half.y; let p = px / half.y; var c = vec3f(0.010, 0.022, 0.030); let teal = vec3f(0.05, 0.42, 0.46); let pale = vec3f(0.62, 0.66, 0.66); let coral = vec3f(0.95, 0.20, 0.10);
  if (q.x < W * 0.16) { let r = q - vec2f(-W * 0.42, -0.05); let cs = cos(heading); let sn = sin(heading); let g = vec2f(r.x * cs - r.y * sn, r.x * sn + r.y * cs) * 60.0 + at; let a = abs(fract(g / vec2f(46.0, 62.0)) - 0.5) * vec2f(46.0, 62.0); let block = min(a.x, a.y); c = mix(c, vec3f(0.028, 0.075, 0.085), inked((block - 3.4) / 60.0, p)); c = mix(c, vec3f(0.11, 0.17, 0.18), inked((min(a.x, a.y * 1.8) - 1.6) / 60.0, p)); let me = max(abs(r.x) * 1.9 + r.y - 0.085, -0.075 - r.y); c = mix(c, coral, inked(me, p)); }
  else { let row = floor((0.70 - q.y) / 0.17); let y = fract((0.70 - q.y) / 0.17); let x = (q.x - W * 0.20) / (W * 0.76); let long = 0.45 + 0.5 * fract(row * 0.618 + 0.2); if (row >= 0.0 && row < 8.0 && x > 0.0 && x < long) { let word = step(0.16, fract(x * (5.0 + row % 3.0) + row * 0.37)); let ink = smoothstep(0.24, 0.34, y) * smoothstep(0.72, 0.62, y) * word; c = mix(c, select(teal, pale, row % 3.0 > 0.5), ink * 0.85); } }
  if (q.y > 0.82) { c = mix(vec3f(0.012, 0.11, 0.13), coral, alert); c = mix(c, pale, inked(inkOf(0, vec2f(q.x + W * 0.72, q.y - 0.86) / 0.09) * 0.09, p)); } return c;
}`;
/** At the end of CAR_USE: for the police's own surfaces, and their windows cut out of the skin. Needs `v`, `m`, `more`. */
export const POLICE_USE = /* wgsl */ `{ let px = length(fwidth(v.own)); if (more == ${LINING}) { if (v.tint.z < 0.7 && carPane(v.tint.z >= 0.4, v.own, v.tint, m.car) > 0.004) { discard; } let up = v.tint.z > 0.4 && v.tint.z < 0.7; c = select(vec3f(0.045, 0.047, 0.050), vec3f(0.34, 0.335, 0.32), up); if (!up && v.tint.z < 0.4) { c = vec3f(0.10, 0.10, 0.105); } rough_ = 0.86; }
    else if (more == ${LENS}) { let s = lens(v.own, normalize(v.ownN), m.glow.r, m.glow.g, px); c = s.c; e = s.e; rough_ = s.rough; }
    else if (more == ${TERMINAL}) { e = terminal(v.own.xy, m.car.xy, m.car.z, vec2f(m.glow.r, m.glow.g) * 100.0, m.glow.b, px) * m.car.w; c = vec3f(0.01); rough_ = 0.12; } }`;
