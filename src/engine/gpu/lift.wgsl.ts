// What a lift is made of, on whatever moves (a car, its leaves, the plates on its landings): brushed steel whose grain
// stretches what it reflects, veneer under varnish, studded rubber, paint that has been knocked about, quilted pads, stone,
// and lettering as sharp as the eye can get to it. Worked out from where a point is on the thing itself, in metres.
/** Material.more.z of each: 80 to 87 are the lifts' and nobody else's. Steel's grain runs upright or level. */
export const LIFT_STEEL = 80, LIFT_STEEL_LEVEL = 81, LIFT_TIMBER = 82, LIFT_RUBBER = 83, LIFT_PAINT = 84, LIFT_INK = 85, LIFT_QUILT = 86, LIFT_STONE = 87, LIFT_MESH = 88;
/** In a corner's blue, for LIFT_INK: nothing written here (the ground it is written on), or all of it ink. Below these, a letter's cell (glyphs.ts, CELLS). */
export const INK_NONE = 254, INK_ALL = 255;
/** Needs hash2, smooth2 and the glyphs. */
export const LIFT_WGSL = /* wgsl */ `
/** along: the way its grain runs, on the thing itself; grain: for brushed metal that stands, 1 if it runs upright and 2 if level (light.wgsl.ts, GRAIN). */
struct LiftSkin { c: vec3f, rough: f32, metal: bool, n: vec3f, along: vec3f, grain: f32 }
/** Lines side by side, each its own grey: \`x\` in lines. */
fn liftLines(x: f32) -> f32 { let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f); return mix(hash2(vec2f(i, 7.3)), hash2(vec2f(i + 1.0, 7.3)), u); }
/** How high a quilted pad stands: diamonds 0.11 m across, sewn down along their edges. */
fn liftQuilt(p: vec2f) -> f32 { let q = p / 0.11; let a = abs(fract(q.x + q.y) - 0.5); let b = abs(fract(q.x - q.y) - 0.5); return 1.0 - pow(1.0 - saturate(min(0.5 - a, 0.5 - b) * 4.0), 2.0); }
/** How far paint has been pushed in by years of trolleys. */
fn liftDent(p: vec2f) -> f32 { return smooth2(p * 2.3) * 0.7 + smooth2(p * 6.1 + 13.0) * 0.3; }
/** \`kind\`: Material.more.z. \`own\`: metres on the thing itself; \`n0\` its normal there; \`c\` its colour so far; \`px\`: metres a pixel covers. */
fn liftSkin(kind: i32, own: vec3f, n0: vec3f, c0: vec3f, px: f32) -> LiftSkin {
  var s: LiftSkin; s.c = c0; s.rough = 0.4; s.metal = false; s.n = n0; s.along = vec3f(0.0, 1.0, 0.0); s.grain = 0.0;
  let lying = abs(n0.y) > 0.9; let up = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), lying); let side = normalize(cross(up, n0)); let p = vec2f(dot(own, side), dot(own, up));
  if (kind == ${LIFT_STEEL} || kind == ${LIFT_STEEL_LEVEL}) {
    // Grooves along the grain throw light across it: what is mirrored is drawn out into streaks.
    let level = kind == ${LIFT_STEEL_LEVEL}; let a = select(p.x, p.y, level); let t = select(side, up, level);
    let k1 = saturate(1.0 - px * 3400.0); let k2 = saturate(1.0 - px * 850.0); let k3 = saturate(1.0 - px * 210.0);
    let s1 = liftLines(a * 2300.0); let s2 = liftLines(a * 590.0 + 11.0); let s3 = liftLines(a * 143.0 + 5.0);
    // A sheet is never flat: it bows between its fixings, a little over its width and less again over a hand's, and what it mirrors bends with it.
    let b = select(p.y, p.x, level); let bow = (smooth2(vec2f(a * 1.9, b * 0.7 + 3.0)) - 0.5) * 0.022 + (smooth2(vec2f(a * 7.0, 9.0)) - 0.5) * 0.006; s.along = select(up, side, level);
    s.n = normalize(n0 + t * ((s1 - 0.5) * 0.020 * k1 + (s2 - 0.5) * 0.018 * k2 + (s3 - 0.5) * 0.008 * k3) + s.along * bow);
    s.c = c0 * (0.87 + 0.13 * s1 * k1 + 0.07 * s2 * k2 + 0.03 * s3 * k3); /* Bronzed, it is duller than bare steel: a patina, no mirror. */ s.rough = 0.13 + 0.12 * (1.0 - k2) + 0.3 * smoothstep(0.03, 0.1, c0.r - c0.b); s.metal = true; s.grain = select(select(1.0, 2.0, level), 0.0, lying);
    if (!lying) { // Keys, bags and rings at the height of a hand; fingers above that.
      let hand = smoothstep(0.72, 0.95, own.y) * (1.0 - smoothstep(1.15, 1.45, own.y)); let cell = vec2f(floor(p.x * 9.0 + own.y * 2.0), floor(own.y * 620.0));
      let mark = step(0.972, hash2(cell)) * hand * k2; s.c = mix(s.c, s.c * 1.35 + 0.05, mark); s.rough += 0.2 * mark;
      let smear = smoothstep(0.52, 0.8, smooth2(vec2f(p.x * 7.0, own.y * 5.0))) * smoothstep(0.8, 1.0, own.y) * (1.0 - smoothstep(1.5, 1.8, own.y)); s.rough += 0.10 * smear; s.c *= 1.0 - 0.06 * smear;
    }
  } else if (kind == ${LIFT_TIMBER}) {
    if (lying) { // Boards underfoot: each its own tone, butted end to end, the varnish walked off them.
      let bw = 0.085; let bi = floor(p.x / bw); let bx = fract(p.x / bw); let run = p.y + hash2(vec2f(bi, 1.7)) * 3.0; let end = fract(run / 1.4); let near = saturate(1.0 - px * 300.0);
      let gr = liftLines((bx * bw + smooth2(vec2f(bi * 3.1, run * 1.3)) * 0.02) * 420.0 + bi * 17.0); let joint = max(1.0 - smoothstep(0.0, 0.014, min(bx, 1.0 - bx)), 1.0 - smoothstep(0.0, 0.0012, min(end, 1.0 - end))) * near;
      s.c = c0 * (0.8 + 0.34 * hash2(vec2f(bi, floor(run / 1.4)))) * (0.88 + 0.18 * mix(0.5, gr, near)) * (1.0 - 0.6 * joint); s.rough = 0.3 + 0.25 * smooth2(p * 2.0);
    } else {
      // Veneer cut from one log and laid leaf beside leaf, each the last one's mirror; varnish over it.
      let leaf = 0.3; let li = floor(p.x / leaf); let m = abs(fract(p.x / leaf) - 0.5) * leaf; let k1 = saturate(1.0 - px * 1500.0); let k2 = saturate(1.0 - px * 300.0);
      let u = m + (smooth2(vec2f(m * 4.0 + li, p.y * 0.6)) - 0.5) * 0.05 + (smooth2(vec2f(m * 23.0, p.y * 2.1)) - 0.5) * 0.006;
      let fine = liftLines(u * 900.0); let band = liftLines(u * 150.0 + 3.0); let broad = smooth2(vec2f(u * 22.0, p.y * 0.35)); let pore = step(0.8, liftLines(p.x * 1300.0 + floor(p.y * 90.0) * 3.0)) * k1;
      let far = liftLines(u * 41.0 + 9.0) * 0.4 + liftLines(u * 13.0 + 2.0) * 0.35 + liftLines(u * 4.7 + 5.0) * 0.25; // The figure that is still seen across a room.
      s.c = c0 * (0.56 + 0.2 * mix(0.5, band, k2) + 0.08 * mix(0.5, fine, k1) + 0.16 * broad + 0.46 * far) * (0.93 + 0.14 * hash2(vec2f(li, 3.1))) * (1.0 - 0.14 * pore); s.rough = 0.14 + 0.05 * band; s.n = normalize(n0 + side * (band - 0.5) * 0.008 * k2);
      // Worn through to the bare wood where hands and bags go.
      let worn = smoothstep(0.6, 0.85, smooth2(vec2f(p.x * 5.0, own.y * 4.0))) * smoothstep(0.75, 0.9, own.y) * (1.0 - smoothstep(1.2, 1.4, own.y)); s.rough += 0.06 * worn;
    }
  } else if (kind == ${LIFT_RUBBER}) {
    let q = fract(own.xz / 0.03) - 0.5; let d = length(q); let k = saturate(1.0 - px * 110.0); let stud = (1.0 - smoothstep(0.27, 0.33, d)) * k; let edge = smoothstep(0.22, 0.30, d) * (1.0 - smoothstep(0.30, 0.36, d)) * k;
    s.n = normalize(n0 + vec3f(q.x, 0.0, q.y) / max(d, 0.01) * edge * 0.75); s.c = c0 * (0.72 + 0.4 * stud) * (0.85 + 0.25 * smooth2(own.xz * 3.0)); s.rough = mix(0.72, 0.42, stud);
  } else if (kind == ${LIFT_PAINT}) {
    let low = 1.0 - smoothstep(0.9, 1.7, own.y); let e = 0.02; let h = liftDent(p); let g = vec2f(liftDent(p + vec2f(e, 0.0)) - h, liftDent(p + vec2f(0.0, e)) - h) / e;
    s.n = normalize(n0 - (side * g.x + up * g.y) * (0.035 + 0.10 * low)); s.rough = 0.42 + 0.1 * smooth2(p * 9.0);
    // Scraped by what is wheeled in: long level scuffs low down, and chips to the metal.
    let band = max(1.0 - abs(own.y - 0.28) * 7.0, 1.0 - abs(own.y - 0.86) * 9.0); let scuff = saturate(band) * step(0.55, liftLines(own.y * 420.0)) * smoothstep(0.35, 0.6, smooth2(vec2f(p.x * 1.7, own.y * 30.0)));
    s.c = c0 * (0.9 + 0.2 * smooth2(p * 1.3)) * (1.0 - 0.45 * scuff); let most = mix(0.76, 0.89, smoothstep(0.25, 1.3, own.y)); let chip = smoothstep(most, most + 0.03, smooth2(p * 23.0) * 0.6 + smooth2(p * 61.0) * 0.4);
    if (chip > 0.5) { s.c = vec3f(0.38, 0.375, 0.37); s.rough = 0.38; s.metal = true; s.n = n0; }
  } else if (kind == ${LIFT_QUILT}) {
    let e = 0.004; let h = liftQuilt(p); let g = vec2f(liftQuilt(p + vec2f(e, 0.0)) - h, liftQuilt(p + vec2f(0.0, e)) - h) / e;
    s.n = normalize(n0 - (side * g.x + up * g.y) * 0.02); s.c = c0 * (0.55 + 0.5 * h) * (0.9 + 0.2 * smooth2(p * 5.0)); s.rough = 0.62;
    let grime = smoothstep(0.5, 0.8, smooth2(p * 2.1 + 40.0)) * (1.0 - smoothstep(0.9, 1.9, own.y)); s.c *= 1.0 - 0.35 * grime;
  } else if (kind == ${LIFT_STONE}) {
    // Polished stone: clouds of two tones, fine grains, a vein here and there; duller where it is walked on.
    let cloud = smooth2(p * 2.3) * 0.6 + smooth2(p * 7.1 + 5.0) * 0.4; let fine = saturate(1.0 - px * 700.0); let grain = step(0.8, hash2(floor(p * 700.0))) * fine;
    let run = p.x * 0.7 + p.y * 1.6 + (smooth2(p * 1.9 + 31.0) - 0.5) * 1.4 + (smooth2(p * 8.0) - 0.5) * 0.12; let vein = (1.0 - smoothstep(0.0, 0.006, abs(fract(run) - 0.5))) * smoothstep(0.5, 0.75, smooth2(p * 1.1 + 3.0)) * saturate(1.0 - px * 160.0);
    s.c = c0 * (0.84 + 0.24 * cloud) * (1.0 - 0.12 * grain) * (1.0 - 0.2 * vein); s.rough = 0.1 + 0.1 * cloud; if (lying) { s.rough += 0.22 * smoothstep(0.35, 0.7, smooth2(p * 3.0 + 7.0)); }  } else if (kind == ${LIFT_MESH}) {
    // A dark sheet pressed with rows of fine studs on the slant, a few millimetres apart: each catches the light on its own shoulder, and from across the car it is one soft grey.
    let u = (side + up) * 0.70711; let w = (side - up) * 0.70711; let q = vec2f(p.x + p.y, p.x - p.y) * 0.70711 / 0.0034; let f = fract(q) - 0.5; let d = length(f); let k = saturate(1.0 - px * 330.0);
    let stud = 1.0 - smoothstep(0.22, 0.4, d); let edge = smoothstep(0.16, 0.3, d) * (1.0 - smoothstep(0.3, 0.44, d)) * k;
    s.n = normalize(n0 + (u * f.x + w * f.y) / max(d, 0.01) * edge * 0.55); s.c = c0 * mix(0.95, 0.7 + 0.85 * stud, k) * (0.94 + 0.12 * smooth2(p * 2.6)); s.rough = mix(0.42, 0.3 + 0.16 * (1.0 - stud), k);
  }
  return s;
}`;
/**
 * In the world pass, once the plain surface is worked out, for what moves. Lettering last: a corner's red and green say
 * where in a letter's cell it is and its blue which letter, so the ground's colour is the material's own and not the corner's.
 * Ink is dark on a pale ground and pale on a dark one, and where the material glows it is the ink that does.
 */
export const LIFT_USE = /* wgsl */ `var liftGrain_ = 0.0; let liftQ_ = vec2f((v.tint.r - 0.5) * 1.04, v.tint.g * 1.24 - 0.12); let liftQx_ = dpdx(liftQ_); let liftQy_ = dpdy(liftQ_); let liftPx_ = length(fwidth(v.own));
  if (more >= ${LIFT_STEEL} && more <= ${LIFT_MESH}) {
    let M = matrices[v.mine];
    if (more == ${LIFT_INK}) {
      // Of a letter's cell only the letter is drawn, so it can be written on anything.
      let cell = u32(v.tint.b * 255.0 + 0.5); var ink = 0.0; if (cell == ${INK_ALL}u) { ink = 1.0; } else if (cell < ${INK_NONE}u) { if (letter(liftQ_, cell, liftQx_, liftQy_) < 0.5) { discard; } ink = 1.0; }
      let ground = m.colour.rgb; let pale = dot(ground, vec3f(0.33)) < 0.2; let mark = select(vec3f(0.02, 0.02, 0.022), vec3f(0.80, 0.80, 0.77), pale);
      if (g > 0.004) { c = mix(ground, e / g, ink); g_ = g * ink; } else { c = mix(ground, mark, ink); g_ = 0.0; } rough = mix(rough_, 0.5, ink);
    } else {
      let s = liftSkin(more, v.own, normalize(v.ownN), c, liftPx_); c = s.c; rough = s.rough; metal = s.metal; n = normalize(M[0].xyz * s.n.x + M[1].xyz * s.n.y + M[2].xyz * s.n.z);
      // A lamp in brushed steel is a line across the grain: drawn after the light is worked out, where a ray can ask whether the lamp is seen (brushed.wgsl.ts).
      liftGrain_ = s.grain;
      // The stored normal goes in steps a line's place can show as stairs: a lean along the grain smaller than a step, new each frame, wears them away.
      if (s.grain > 0.5) { n = normalize(n + normalize(M[0].xyz * s.along.x + M[1].xyz * s.along.y + M[2].xyz * s.along.z) * (hash2(floor(v.clip.xy) + fract(F.eye.w * 0.6180339) * vec2f(97.0, 61.0)) - 0.5) * 0.004); }
    }
  }`;
