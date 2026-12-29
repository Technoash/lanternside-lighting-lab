// What the police's vehicles have over anybody's car: markings, windows that are really open, lamps and the screen by the
// driver. Drawn from where on the car a point is, as gpu/car.wgsl.ts draws the rest, and with its functions.
import { ink } from "./force.js";
import { LETTERS_WGSL, named as NAMED } from "./letters.js";
/** Material.more.z: the inside of a car's skin, a lamp's lens, and the cabin's screen. */
export const LINING = 34, LENS = 35, TERMINAL = 36, MOTOR_PAINT = 37, TYRE = 38, MIRROR = 39, DASH = 41;
/** Material.more.y of the kit on the motorbike, which gathers dust and scuffs; and of what turns with its wheels. */ export const ROAD_KIT = 9, ROAD_WHEEL = 8;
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
/** Specks of dried mud: one in a few cells of this size, each a round spot of its own. */
fn flecks(l: vec3f, size: f32, px: f32) -> f32 { let q = l / size; let at = floor(q); let a = hash2(at.xy + at.z * 17.3); let b = hash2(at.yz * 1.7 + at.x * 9.1); let d = hash2(at.zx * 2.3 + at.y * 5.7); if (d > 0.42) { return 0.0; } let r = 0.06 + 0.20 * a * a; return smoothstep(r + 0.03 + px / size, r, length(q - at - 0.5 - (vec3f(a, b, fract(a * 7.0 + b * 3.0)) - 0.5) * 0.44)) * saturate(1.5 - px / size * 3.0); }
/** A gap between two panels, \`d\` metres to one side of it, the way \`to\`: dark in the middle, its two edges rounded. */
fn parted(s: ptr<function, Steel>, d: f32, to: vec3f, px: f32) { if (abs(d) > 0.008 + px) { return; } let line = inked(abs(d) - 0.0013, px); let near = saturate(1.6 - px / 0.0016); (*s).c *= 1.0 - 0.90 * line * mix(0.55, 1.0, near); (*s).rough = mix((*s).rough, 0.6, line); (*s).n += to * sign(d) * -0.75 * smoothstep(0.0048, 0.0014, abs(d)) * (1.0 - line) * near; }
/** The same colours over the motorbike, which heads toward +z with +x on its left. n: its number, or less than nothing on a part that carries no lettering. */
fn motorPaint(l: vec3f, N: vec3f, n: f32, px: f32) -> Steel {
  let petrol = ${ink("petrol")}; let coral = ${ink("coral")}; let white = ${ink("white")}; let x = abs(l.x); let read = select(l.z, -l.z, l.x > 0.0); let side = vec3f(sign(l.x), 0.0, 0.0); var c = white; var s = Steel(white, 0.065, false, N, 0.0); let Y = vec3f(0.0, 1.0, 0.0); let Z = vec3f(0.0, 0.0, 1.0);
  let boxes = l.z < -0.482 && x > 0.205 && l.y < 0.80; let radio = l.z < -0.49 && l.y > 0.845;
  if (l.z < -0.90 && x < 0.13 && l.y > 0.59) { /* The number behind. */ let q = vec2f(-l.x, (l.y - 0.672) / 0.985); s.rough = 0.22; s.c = mix(vec3f(0.62, 0.62, 0.585), ${ink("night")}, max(inked(min(inkOf(6, (q - vec2f(0.0, 0.005)) / 0.044), inkOf(7, (q + vec2f(0.0, 0.049)) / 0.044)) * 0.044, px), inked(abs(boxy(q, vec2f(0.105, 0.053), 0.006)) - 0.0008, px))); }
  else if (n < 0.0) { /* The guard over the front wheel: a stripe along its middle. */ c = mix(c, petrol, inked(x - 0.021, px)); c = mix(c, coral, inked(abs(x - 0.027) - 0.0035, px)); s.c = c; }
  else if (boxes) { c = mix(c, petrol, inked(l.y - 0.505, px)); c = mix(c, coral, inked(abs(l.y - 0.522) - 0.007, px)); /* On the side away from the wheel. */ if (N.x * sign(l.x) > 0.6) { let high = 0.078; c = mix(c, petrol, inked(inkOf(0, vec2f(read - select(-0.712, 0.712, l.x > 0.0), l.y - 0.560) / high) * high, px)); } if (N.z < -0.6) { c = mix(c, coral, inked(max(abs(l.y - 0.60) - 0.028, abs(fract((x + l.y) / 0.056) - 0.5) * 0.056 - 0.014), px)); } s.c = c; parted(&s, l.y - 0.668, Y, px); }
  else if (radio) { if (N.y > 0.6) { let high = 0.15; c = mix(c, petrol, inked(inkOfNumber(i32(n + 0.5), vec2f(-l.x, l.z + 0.725) / high) * high, px)); } else if (N.z < -0.6) { let high = 0.044; c = mix(c, petrol, inked(inkOf(0, vec2f(-l.x, l.y - 0.965) / high) * high, px)); c = mix(c, coral, inked(max(abs(l.y - 0.905) - 0.013, abs(fract((x + l.y) / 0.04) - 0.5) * 0.04 - 0.010), px)); } s.c = c; parted(&s, l.y - 0.945, Y, px); }
  else {
    // Along the creases of its side: petrol below, coral on the line, from the wing by the knee to under the nose; then the tail's own swell.
    let tail = l.z < -0.10; let lower = l.y < 0.63 && l.z > 0.0; let u = saturate((0.62 - l.z) / 1.15); let wing = 0.735 + (l.z - 0.118) * 0.26 - 0.95 * max(0.0, l.z - 0.40) * max(0.0, l.z - 0.40) - 0.012; let crest = select(select(wing, 0.592, lower), 0.56 + 0.30 * u * u, tail); if (tail || lower || x > 0.205 || l.z > 0.40) { c = mix(c, petrol, inked(l.y - crest, px)); c = mix(c, coral, inked(abs(l.y - crest - 0.012) - 0.0050, px)); }
    if (x > 0.205 && l.z > 0.0 && l.z < 0.5 && abs(N.x) > 0.55) { let b = badge(vec2f(read - select(0.345, -0.345, l.x > 0.0), l.y - 0.882) / 0.112, px / 0.112); c = mix(c, b.rgb, b.a); }
    if (l.z > 0.55 && l.y > 0.86) { let high = 0.040; c = mix(c, petrol, inked(inkOf(0, vec2f(l.x, l.y - 0.925) / high) * high, px)); }
    s.c = c;
    if (tail) { parted(&s, l.z + 0.455 + (l.y - 0.74) * 0.5, Z, px); parted(&s, l.y - 0.800, Y, px); }
    else if (l.y > 0.72 && l.z < 0.398 && x < 0.202) { /* The tank: a cover along its back, and its foot. */ if (N.y > 0.35) { parted(&s, x - 0.074 - 0.03 * l.z, side, px); } parted(&s, l.y - 0.752, Y, px); }
    else if (l.z > 0.52 && x < 0.275) { /* The nose is a piece of its own, and so is what is over the lamps. */ parted(&s, l.z - 0.690 - (l.y - 0.80) * 0.22, Z, px); if (l.z < 0.69 + (l.y - 0.80) * 0.22) { parted(&s, l.y - 0.945 - (l.z - 0.60) * 0.12, Y, px); } }
    else if (lower && x > 0.12) { parted(&s, l.z - 0.300 - (l.y - 0.45) * 0.55, Z, px); }
  }
  // Clear lacquer over it: brighter face on than edge on, and a few hairs where cloths have been.
  let hair_ = smooth2(vec2f((l.y + l.x) * 900.0 + l.z * 60.0, l.z * 22.0)); s.rough += 0.05 * smoothstep(0.90, 0.98, hair_) * saturate(1.5 - px * 900.0);
  // Road dirt, thrown up by the wheels: a film low down, thicker behind the front one, with spots in it; and dust on what lies flat.
  let film = smooth2(vec2f(l.z * 9.0, l.y * 14.0 + l.x * 5.0)); let spots = flecks(l, 0.009, px); let low = smoothstep(select(0.74, 0.62, n < 0.0), 0.34, l.y); let dirt = saturate(low * (0.16 + 0.34 * film) + low * spots * 0.38 + 0.10 * smoothstep(0.5, 0.95, N.y) * film); s.c = mix(s.c, vec3f(0.115, 0.104, 0.088), dirt); s.rough = mix(s.rough, 0.75, saturate(dirt * 1.5)); return s;
}
/** How far the tread stands up, in millimetres, at so far round and so far across: 0 is the bottom of a groove. \`half_\` is half its width. */
fn treadAt(round: f32, across: f32, half_: f32) -> f32 {
  let k = abs(across) / half_; if (k > 0.86) { return 4.0; } let far = 6.283185 / 26.0; let shift = select(0.0, 0.5, across > 0.0); let bend = 0.20 * pow(k, 1.3); let turn = fract((round - bend) / far + shift + 0.5) - 0.5; let d = abs(turn) * far * 308.0 * 0.86; let wide = 3.1 * smoothstep(0.05, 0.20, k) * smoothstep(0.86, 0.62, k); var h = 4.0 * smoothstep(wide - 0.7, wide + 0.7, d + select(0.0, 9.0, wide < 0.4));
  /* A short cut between each two of those, further out. */ let short_ = abs(fract((round - bend * 0.7) / far + shift) - 0.5) * far * 308.0; let out_ = 1.7 * smoothstep(0.42, 0.50, k) * smoothstep(0.84, 0.74, k); if (out_ > 0.3) { h = min(h, 4.0 * smoothstep(out_ - 0.6, out_ + 0.6, short_)); } /* And one all round, either side of the crown, on the narrow one in front. */ if (half_ < 70.0) { h = min(h, 4.0 * smoothstep(1.4, 2.6, abs(abs(across) - 11.0))); } return h;
}
/** What stands on a tyre's side: whose, what for, how big. Less than nothing is in a letter. In metres. */
fn tyreInk(round: f32, r: f32, left: bool, half_: f32) -> f32 { let turn = select(round, -round, left); let quarter = floor(turn / 1.5708 + 0.5); let which = (i32(quarter) + 8) % 4; let a = (turn - quarter * 1.5708) * 0.258; let word = array<i32, 4>(2, 3, 2, select(4, 5, half_ > 0.07))[which]; let high = select(0.0125, 0.017, which % 2 == 0); return inkOf(word, vec2f(a, r - 0.258 + high * 0.5) / high) * high; }
/** A tyre, about its own axle, which runs along x. */
fn tyre(l: vec3f, N: vec3f, half_: f32, px: f32) -> Steel {
  let r = length(l.yz); let out_ = vec3f(0.0, l.yz / max(r, 1e-4)); let round = atan2(l.z, l.y); let way = vec3f(0.0, -out_.z, out_.y); let mm = px * 1000.0; let k = abs(l.x) / half_; let blot = smooth3(l * 30.0); let grit = soft3(l * 1400.0, mm * 1.4); var s = Steel(vec3f(0.0165, 0.0160, 0.0155) * (0.80 + 0.40 * blot), 0.70, false, N, 0.0);
  if (r > 0.276) {
    let seen = saturate(1.5 - mm / 2.2); let h = treadAt(round, l.x * 1000.0, half_ * 1000.0); let e = max(0.35, mm * 0.5); let hr = treadAt(round + e / 308.0, l.x * 1000.0, half_ * 1000.0); let hx = treadAt(round, l.x * 1000.0 + e, half_ * 1000.0); let over = normalize(vec3f(1.0, 0.0, 0.0) - N * N.x); s.n = N - (way * clamp((hr - h) / e, -2.0, 2.0) + over * clamp((hx - h) / e, -2.0, 2.0)) * 0.42 * seen;
    // Scrubbed grey in the middle, where it runs; the edges of it have hardly met the road.
    let worn = smoothstep(0.74, 0.30, k + 0.10 * (smooth2(vec2f(round * 40.0, l.x * 60.0)) - 0.5)); s.c = mix(s.c, vec3f(0.046, 0.044, 0.041) * (0.75 + 0.5 * grit), worn * 0.75); s.rough = mix(0.58, 0.86, worn); let deep = mix(0.80, h / 4.0, saturate(1.7 - mm / 3.0)); s.c = mix(vec3f(0.0035), s.c, deep); s.c = mix(s.c, vec3f(0.095, 0.086, 0.074), (1.0 - deep) * 0.22 * blot + 0.05 * worn);
  } else {
    let d = tyreInk(round, r, l.x > 0.0, half_); let up = inked(d, px); let e = max(0.0004, px * 0.5); let near = saturate(1.6 - mm / 1.6); if (d < 0.004) { let da = tyreInk(round + e / 0.258, r, l.x > 0.0, half_) - d; let dr = tyreInk(round, r + e, l.x > 0.0, half_) - d; s.n = N + (way * da + out_ * dr) / e * 0.55 * smoothstep(0.0014, 0.0003, abs(d)) * near; } s.c *= 1.0 + 0.75 * up; s.rough = mix(0.66, 0.50, up);
    // Fine ribs in and out of the lettering, as a mould leaves them.
    let rib = min(abs(r - 0.2715), abs(r - 0.2440)); s.n += out_ * sign(r - 0.258) * 0.30 * smoothstep(0.0016, 0.0004, rib) * near; let fine = sin(r * 6283.0 / 1.6); if (abs(r - 0.258) > 0.0148) { s.n += out_ * 0.10 * fine * saturate(1.4 - mm * 1.6); }
    s.c = mix(s.c, vec3f(0.125, 0.113, 0.096), saturate(0.05 + 0.17 * blot * smoothstep(0.35, 0.75, smooth2(vec2f(round * 6.0, r * 60.0))) - 0.03 * up)); }
  s.n = normalize(s.n + (vec3f(grit) - 0.5) * 0.05); return s;
}
/** The motorbike's screen: how fast, which gear, and a bar of the engine's turns that goes coral near the red. What it shows comes from the machine. */
fn motorDash(l: vec3f, kmh: f32, revs: f32, gear_: i32, px: f32) -> vec3f {
  let p = l - vec3f(0.0, 1.090, 0.512); let q = vec2f(-p.x, 0.8660 * p.y + 0.5 * p.z); let pale = vec3f(0.70, 0.74, 0.73); let coral = ${ink("coral")}; var c = vec3f(0.004, 0.030, 0.034) * (0.8 + 4.0 * (q.y + 0.045)); if (dot(p, vec3f(0.0, -0.5, 0.8660)) > -0.0155) { return vec3f(0.0); /* its sides */ }
  let high = 0.040; let n = i32(kmh + 0.5); let step_ = 54.0 / 62.0 * high; for (var i = 0; i < 3; i++) { let d = array<i32, 3>(n % 10, (n / 10) % 10, n / 100)[i]; if (i > 0 && n < array<i32, 3>(0, 10, 100)[i]) { break; } c = mix(c, pale, inked(penned(u32(d), vec2f(q.x - 0.012 + f32(i) * step_, q.y + 0.010) / high) * high, px)); }
  c = mix(c, pale * 0.6, inked(inkOf(8, vec2f(q.x - 0.012, q.y + 0.027) / 0.009) * 0.009, px)); let G = vec2f(q.x - 0.066, q.y + 0.006) / 0.030; c = mix(c, vec3f(0.10, 0.80, 0.36), inked(select(penned(u32(gear_), G + vec2f(0.24, 0.0)), penned(${NAMED("N")}u, G + vec2f(0.24, 0.0)), gear_ == 0) * 0.030, px));
  let bar = vec2f(q.x, q.y - 0.040); let t = (q.x + 0.088) / 0.176; if (abs(bar.y) < 0.0045 && t > 0.0 && t < 1.0) { let lit = step(t, revs) * step(0.18, fract(t * 34.0)); let late = t > 0.94; c = mix(c, select(vec3f(0.06, 0.46, 0.48), coral, late), select(0.18, 1.0, lit > 0.5) * select(1.0, 0.0, fract(t * 34.0) < 0.18)); }
  c = mix(c, pale * 0.5, inked(max(abs(q.y - 0.031) - 0.0003, abs(q.x) - 0.088), px)); return c * clamp(dot(F.zenith.rgb, vec3f(0.6)), 0.14, 1.1);
}
/** What the road and boots do to the motorbike's bare parts: \`wheel\` turns, and is dusty all round. */
fn roadWorn(s0: Steel, l: vec3f, N: vec3f, wheel: bool, px: f32) -> Steel {
  var s = s0; if (s.glow > 0.0) { return s; } let film = smooth3(l * 11.0) * 0.6 + smooth3(l * 37.0 + 5.0) * 0.4; let spots = flecks(l, 0.010, px); let low = select(smoothstep(0.62, 0.20, l.y), 0.55, wheel);
  if (!wheel) { /* Where a boot rubs, by the pegs and the pedals. */ let foot = vec3f(abs(l.x) - 0.195, l.y - 0.375, l.z - 0.015) / vec3f(0.075, 0.060, 0.115); let rub = smoothstep(1.0, 0.25, length(foot)) * smoothstep(0.45, 0.72, smooth3(vec3f(l.x * 60.0, l.y * 210.0, l.z * 46.0)) * 0.6 + film * 0.5); if (s.metal) { s.c = mix(s.c, vec3f(0.40, 0.39, 0.37), rub * 0.75); s.rough = mix(s.rough, 0.36, rub); } else { s.c = mix(s.c, vec3f(0.060, 0.058, 0.055), rub * 0.7); s.rough = mix(s.rough, 0.40, rub); } }
  let dirt = saturate(low * (0.08 + 0.42 * film * film * 1.6) + low * spots * 0.35 + 0.16 * smoothstep(0.55, 0.95, N.y) * film * select(1.0, 0.0, wheel)); s.c = mix(s.c, vec3f(0.125, 0.112, 0.094), dirt); s.rough = mix(s.rough, 0.85, dirt); if (dirt > 0.55) { s.metal = false; } return s;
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
    else if (more == ${DASH}) { e = motorDash(v.own, m.glow.r * 250.0, m.glow.g, i32(m.glow.b * 10.0 + 0.5), px * 0.6); c = vec3f(0.008); rough_ = 0.10; }
    else if (more == ${TERMINAL}) { e = terminal(v.own.xy, m.car.xy, m.car.z, vec2f(m.glow.r, m.glow.g) * 100.0, m.glow.b, px) * m.car.w; c = vec3f(0.01); rough_ = 0.12; } }`;
/** After the kit's own (gear.wgsl.ts): the motorbike's paint, tyres and mirrors, and the road on all of it. */
export const MOTOR_MOVED = /* wgsl */ `{ let px = length(fwidth(v.own)) * 0.6; let N = normalize(v.ownN); let M = matrices[v.mine]; var s = Steel(c, rough, metal, N, g_); var mine_ = true; if (more == ${MOTOR_PAINT}) { s = motorPaint(v.own, N, m.more.y, px); let facing = abs(dot(n, normalize(F.eye.xyz - v.at))); s.c *= 0.62 + 0.42 * facing * facing; }
    else if (more == ${TYRE}) { s = tyre(v.own, N, m.more.y, px); } else if (more == ${MIRROR}) { s.metal = true; s.c = vec3f(0.86, 0.87, 0.88); s.rough = 0.02; }
    else if (more == 45 && m.more.y > 7.5) { s.n = normalize(vec3f(dot(M[0].xyz, n), dot(M[1].xyz, n), dot(M[2].xyz, n))); s = roadWorn(s, v.own, N, m.more.y < 8.5, px); } else { mine_ = false; }
    if (mine_) { c = s.c; rough = s.rough; metal = s.metal; n = normalize(M[0].xyz * s.n.x + M[1].xyz * s.n.y + M[2].xyz * s.n.z); } }`;
