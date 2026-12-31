// What furniture is made of, close up: timber whose grain runs along each member and shows its rings on the ends,
// woven cloth, linen, velvet, looped wool, creased leather, sprayed paint, powder coat, laminate, veined stone, glazed
// clay, bright metal, paper, a rug's pile, a dark screen. Worked out from where a point is on the thing itself, in
// metres, so a pattern stays with the thing wherever it stands and however it is turned. Nothing here is a picture.
/** Material.more.z of each: 100 to 117 are furniture's and nobody else's. Timber's grain runs along the thing's own x, y or z. */
export const FURNISH_WOOD_X = 100, FURNISH_WOOD_Y = 101, FURNISH_WOOD_Z = 102, FURNISH_LACQUER = 103, FURNISH_POWDER = 104, FURNISH_CLOTH = 105, FURNISH_LINEN = 106, FURNISH_VELVET = 107, FURNISH_BOUCLE = 108, FURNISH_LEATHER = 109, FURNISH_PLASTIC = 110, FURNISH_LAMINATE = 111, FURNISH_MARBLE = 112, FURNISH_CERAMIC = 113, FURNISH_CHROME = 114, FURNISH_PAPER = 115, FURNISH_RUG = 116, FURNISH_SCREEN = 117;
/** Tiles on a room's walls and floor, a kind for each size and bond: 130 to 137. */
export const FURNISH_TILE_SQUARE = 130, FURNISH_TILE_BRICK = 131, FURNISH_TILE_OBLONG = 132, FURNISH_TILE_LARGE = 133, FURNISH_TILE_FLOOR = 134, FURNISH_TILE_SLAB = 135, FURNISH_TILE_MOSAIC = 136, FURNISH_TILE_CHECKER = 137, FURNISH_TERRAZZO = 138;
export const FURNISH_FIRST = FURNISH_WOOD_X, FURNISH_LAST = FURNISH_SCREEN;
/** The roughness the light pass knows as cloth: it gives the soft light along an edge that woven things have. */
const CLOTH_ROUGH = "0.98";
/** Needs hash2, smooth2 and smooth3. */
export const FURNISH_WGSL = /* wgsl */ `
struct FurnishSkin { c: vec3f, rough: f32, metal: bool, n: vec3f }
/** Lines side by side, each its own grey: \`x\` in lines. */
fn furnishLines(x: f32) -> f32 { let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f); return mix(hash2(vec2f(i, 3.7)), hash2(vec2f(i + 1.0, 3.7)), u); }
/** How high woven threads stand at \`q\` (in threads): one over, one under. */
fn furnishWeave(q: vec2f) -> f32 { let i = floor(q); let f = fract(q) - 0.5; let over = (i32(i.x) + i32(i.y)) % 2 == 0; let along = select(f.x, f.y, over); let across = select(f.y, f.x, over); return (1.0 - 4.0 * across * across) * (0.55 + 0.45 * cos(along * 3.1416)); }
/** Folds in a hide: lines where two cells of it meet. */
fn furnishCrease(p: vec2f) -> f32 { let a = abs(smooth2(p * 95.0) - 0.5) * 2.0; let b = abs(smooth2(p * 230.0 + 7.0) - 0.5) * 2.0; return max(1.0 - smoothstep(0.0, 0.16, a), 0.6 * (1.0 - smoothstep(0.0, 0.2, b))); }
/** Cloth that has been sat on and leant against: long soft creases, some one way and some the other, and stretches left smooth. 0 to 1. */
fn furnishFold(p: vec2f) -> f32 {
  let a = 1.0 - abs(2.0 * smooth2(p * vec2f(7.0, 19.0)) - 1.0); let b = 1.0 - abs(2.0 * smooth2(p.yx * vec2f(9.0, 27.0) + 4.0) - 1.0);
  return (a * a * 0.6 + b * b * 0.4) * smoothstep(0.3, 0.7, smooth2(p * 2.6 + 11.0));
}
/** Loops of wool standing out of a cloth. */
fn furnishLoops(p: vec2f) -> f32 { return smooth2(p * 240.0) * 0.6 + smooth2(p * 530.0 + 3.0) * 0.4; }
/**
 * \`kind\`: Material.more.z. \`own\`: metres on the thing itself; \`n0\` the way it faces there, on the thing; \`c0\` its colour
 * so far; \`r0\` its roughness as the material gives it; \`px\`: metres a pixel covers; \`vn\`: how squarely it is looked at.
 */
/** The nearest chip of stone to \`q\` (in cells; \`some\` of them hold a chip): how far into it (under 1 is inside) and its own number. */
fn furnishChip(q: vec2f, some: f32) -> vec2f {
  let i = floor(q); var best = 9.0; var id = 0.0;
  for (var a = -1; a <= 1; a++) { for (var b = -1; b <= 1; b++) {
    let c = i + vec2f(f32(a), f32(b)); let h1 = hash2(c + 1.3); let h2 = hash2(c.yx + 7.9); let h3 = hash2(c + 4.1);
    let d = q - (c + vec2f(h1, h2)); let ang = fract(h3 * 17.3) * 6.2832; let r = vec2f(d.x * cos(ang) + d.y * sin(ang), d.y * cos(ang) - d.x * sin(ang));
    // A broken piece: neither round nor square, longer one way than the other.
    let m = (max(abs(r.x), abs(r.y) * (0.75 + 0.7 * fract(h1 * 31.7))) + 0.4 * (abs(r.x) + abs(r.y))) / (0.2 + 0.32 * h3);
    if (fract(h1 * 91.7) < some && m < best) { best = m; id = fract(h2 * 53.1); }
  } }
  return vec2f(best, id);
}
/**
 * Terrazzo: chips of marble of three sizes in a ground of the floor's own colour, ground flat and polished. \`h\` is half of what
 * a pixel covers: each size of chip runs into its mean tone where a pixel holds a whole one, the largest last, and far off the
 * floor is one clouded tone.
 */
fn furnishTerrazzo(p: vec2f, c0: vec3f, h: f32) -> vec3f {
  let mean = vec3f(0.58, 0.54, 0.50); var c = c0 * (0.95 + 0.10 * smooth2(p * 3.0)) * (0.97 + 0.06 * smooth2(p * 23.0));
  for (var g = 0; g < 3; g++) {
    let cells = select(select(24.0, 62.0, g == 1), 150.0, g == 0); let some = select(1.0, 0.45, g == 2); let cover = select(0.2, 0.07, g == 2);
    let k = saturate((0.5 - h * cells) / 0.375); let even = mix(c, mean, cover); if (k <= 0.0) { c = even; continue; }
    let ch = furnishChip(p * cells + f32(g) * 37.0, some); let inside = saturate((1.0 - ch.x) / (0.05 + h * cells * 3.0));
    let stone = select(select(select(vec3f(0.58, 0.40, 0.27), vec3f(0.20, 0.20, 0.21), ch.y < 0.8), vec3f(0.52, 0.51, 0.50), ch.y < 0.6), vec3f(0.84, 0.83, 0.79), ch.y < 0.36);
    c = mix(even, mix(c, stone * (0.94 + 0.12 * fract(ch.y * 91.0)), inside * 0.92), k);
  }
  return c;
}
fn furnishSkin(kind: i32, own: vec3f, n0: vec3f, c0: vec3f, r0: f32, px: f32, vn: f32) -> FurnishSkin {
  var s: FurnishSkin; s.c = c0; s.rough = r0; s.metal = false; s.n = n0;
  // The side of the thing a point is on: its two ways across that side, and the place along them.
  let a = abs(n0); let top = a.y >= a.x && a.y >= a.z; let east = !top && a.x > a.z;
  let T = select(select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), east), vec3f(1.0, 0.0, 0.0), top); let U = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), top);
  let p = vec2f(dot(own, T), dot(own, U)); let Tt = normalize(T - n0 * dot(T, n0)); let Ut = normalize(U - n0 * dot(U, n0));
  // What is soft is creased, most where it is sat and leant on (its upward sides): too broad ever to be finer than a pixel in a room.
  let soft = kind == ${FURNISH_CLOTH} || kind == ${FURNISH_LINEN} || kind == ${FURNISH_VELVET} || kind == ${FURNISH_LEATHER} || kind == ${FURNISH_BOUCLE};
  var fold = 0.0; var nf = n0;
  if (soft) { let e = 0.006; fold = furnishFold(p); let fx = furnishFold(p + vec2f(e, 0.0)) - fold; let fy = furnishFold(p + vec2f(0.0, e)) - fold; nf = normalize(n0 - (Tt * fx + Ut * fy) * (select(0.0028, 0.0055, top) / e)); }
  if (kind <= ${FURNISH_WOOD_Z}) {
    // One log, sawn along its length: rings about a line far off to one side, drawn out along the grain.
    let g = select(select(own.zxy, own.yzx, kind == ${FURNISH_WOOD_Y}), own.xyz, kind == ${FURNISH_WOOD_X}); let along = g.x; let q = g.yz;
    let k1 = saturate(1.0 - px * 1400.0); let k2 = saturate(1.0 - px * 260.0);
    let warp = (smooth3(vec3f(along * 1.6, q * 5.0)) - 0.5) * 0.05 + (smooth3(vec3f(along * 9.0, q * 31.0)) - 0.5) * 0.004;
    let r = length(q - vec2f(0.37, -0.61)) + warp; let fine = furnishLines(r * 820.0); let band = furnishLines(r * 150.0 + 2.0); let fig = furnishLines(r * 34.0 + 9.0); let k3 = saturate(1.0 - px * 45.0); /* the figure a board shows across a room: rings three centimetres apart, bent as the log was */ let broad = smooth3(vec3f(along * 0.5, q * 3.0 + r * 9.0));
    let pore = step(0.83, furnishLines(r * 1500.0 + floor(along * 55.0) * 2.7)) * k1;
    s.c = c0 * (0.69 + 0.16 * mix(0.5, band, k2) + 0.08 * mix(0.5, fine, k1) + 0.18 * broad + 0.24 * mix(0.5, fig, k3)) * (1.0 - 0.16 * pore);
    s.rough = clamp(r0 + 0.10 * (band - 0.5) * k2 + 0.08 * pore, 0.05, 1.0);
    // Across the grain the surface is a little ribbed, where the soft wood has sunk under the oil.
    let G = select(select(vec3f(0.0, 0.0, 1.0), vec3f(0.0, 1.0, 0.0), kind == ${FURNISH_WOOD_Y}), vec3f(1.0, 0.0, 0.0), kind == ${FURNISH_WOOD_X}); let X = cross(n0, G); let l = length(X);
    if (l > 0.3) { s.n = normalize(n0 + (X / l) * ((band - 0.5) * 0.02 * k2 + (fine - 0.5) * 0.03 * k1)); } else { s.c *= 0.86; s.rough = min(1.0, s.rough + 0.15); }
  } else if (kind == ${FURNISH_LACQUER} || kind == ${FURNISH_PLASTIC} || kind == ${FURNISH_LAMINATE} || kind == ${FURNISH_CERAMIC}) {
    // Sprayed, moulded, pressed or glazed: smooth, with the faint waviness a gun, a mould or a kiln leaves.
    let k = saturate(1.0 - px * 300.0); let amp = select(select(0.010, 0.004, kind == ${FURNISH_LAMINATE}), 0.016, kind == ${FURNISH_CERAMIC}); let f = select(170.0, 60.0, kind == ${FURNISH_CERAMIC});
    let e = 0.5 / f; let h = smooth3(own * f); let gx = smooth3(own * f + T * (e * f)) - h; let gy = smooth3(own * f + U * (e * f)) - h;
    s.n = normalize(n0 - (Tt * gx + Ut * gy) * amp * 8.0 * k); s.c = c0 * (0.97 + 0.06 * smooth3(own * 2.3));
    if (kind == ${FURNISH_LAMINATE}) { s.c *= 0.96 + 0.08 * hash2(floor(p * 2600.0)) * saturate(1.0 - px * 2600.0); }
  } else if (kind == ${FURNISH_POWDER}) {
    let k = saturate(1.0 - px * 1200.0); let h = hash2(floor(p * 1700.0)); let h2 = hash2(floor(p * 1700.0) + vec2f(1.0, 0.0)); let h3 = hash2(floor(p * 1700.0) + vec2f(0.0, 1.0));
    s.n = normalize(n0 - (Tt * (h2 - h) + Ut * (h3 - h)) * 0.10 * k); s.rough = min(1.0, r0 + 0.06 * h * k);
  } else if (kind == ${FURNISH_CLOTH} || kind == ${FURNISH_LINEN}) {
    // Threads over and under each other; here and there a thick one; the whole a little uneven in the dye.
    let linen = kind == ${FURNISH_LINEN}; let pitch = select(0.0016, 0.0011, linen); let q = p / pitch; let k = saturate(1.0 - px / pitch * 0.9); let k2 = saturate(1.0 - px * 260.0);
    let e = 0.12; let h = furnishWeave(q); let gx = furnishWeave(q + vec2f(e, 0.0)) - h; let gy = furnishWeave(q + vec2f(0.0, e)) - h;
    let i = floor(q); let over = (i32(i.x) + i32(i.y)) % 2 == 0; let thread = hash2(vec2f(select(i.y, i.x, over), select(11.0, 23.0, over)));
    let slub = smooth2(vec2f(p.x * 14.0, floor(q.y) * 0.37)) * smooth2(vec2f(floor(q.x) * 0.41, p.y * 14.0));
    s.n = normalize(nf - (Tt * gx + Ut * gy) * (0.9 / e) * 0.16 * k);
    // From across a room the threads are gone but not the cloth: yarns of unlike greys lie in flecks, the nap is paler looked along, a crease is darker in its depth.
    let fleck = mix(1.0, 0.9 + 0.2 * smooth2(p * 310.0), saturate(1.0 - px * 150.0)) * (0.94 + 0.12 * smooth2(p * 47.0));
    s.c = c0 * mix(1.0, 0.62 + 0.5 * h, k) * mix(1.0, 0.86 + 0.28 * thread, k * select(0.6, 1.0, linen)) * (1.0 + select(0.10, 0.28, linen) * (slub - 0.25) * k2) * (0.95 + 0.10 * smooth2(p * 7.0)) * fleck * mix(1.32, 1.0, smoothstep(0.0, 0.7, vn)) * (1.0 - 0.14 * fold);
    s.rough = ${CLOTH_ROUGH};
  } else if (kind == ${FURNISH_VELVET}) {
    // A pile: dark looked into, bright along it, and brushed this way and that by whoever sat there.
    let brush = smooth2(p * vec2f(6.0, 11.0)) * 0.6 + smooth2(p * vec2f(23.0, 17.0) + 5.0) * 0.4; let k = saturate(1.0 - px * 1500.0);
    s.n = nf; s.c = c0 * mix(1.9, 0.72, smoothstep(0.0, 0.85, vn)) * (0.78 + 0.44 * brush) * (1.0 + 0.5 * fold) * (1.0 - 0.12 * hash2(floor(p * 2400.0)) * k); s.rough = ${CLOTH_ROUGH};
  } else if (kind == ${FURNISH_BOUCLE} || kind == ${FURNISH_RUG}) {
    let rug = kind == ${FURNISH_RUG}; let f = select(1.0, 0.45, rug); let k = saturate(1.0 - px * 190.0 * f); let e = 0.0012 / f;
    let h = furnishLoops(p * f); let gx = furnishLoops((p + vec2f(e, 0.0)) * f) - h; let gy = furnishLoops((p + vec2f(0.0, e)) * f) - h;
    s.n = normalize(nf - (Tt * gx + Ut * gy) * (0.0035 / e) * k); s.c = c0 * mix(1.0, 0.6 + 0.62 * h, k) * (0.93 + 0.14 * smooth2(p * 5.0)) * mix(1.25, 1.0, smoothstep(0.0, 0.7, vn)); s.rough = ${CLOTH_ROUGH};
    // A rug that has lain some years: trodden pale in broad patches, its pile brushed this way and that, its rows of knots showing as faint lines.
    if (rug) {
      let worn = smooth2(p * 1.9 + 3.0) * 0.6 + smooth2(p * 5.3) * 0.4; let nap = smooth2(p * vec2f(9.0, 14.0) + 7.0); let rows = furnishLines(p.y * 180.0) * saturate(1.0 - px * 220.0);
      s.c = mix(s.c, vec3f(dot(s.c, vec3f(0.33))) * 1.15 + 0.03, 0.28 * smoothstep(0.45, 0.8, worn)) * (0.8 + 0.4 * worn) * (0.9 + 0.2 * nap) * (0.94 + 0.12 * rows) * (0.92 + 0.16 * smooth2(vec2f(p.x * 3.0, p.y * 40.0)));
      let ex = (smooth2((p + vec2f(0.02, 0.0)) * vec2f(9.0, 14.0) + 7.0) - nap); let ey = (smooth2((p + vec2f(0.0, 0.02)) * vec2f(9.0, 14.0) + 7.0) - nap); s.n = normalize(s.n - (Tt * ex + Ut * ey) * 0.35);
    }
  } else if (kind == ${FURNISH_LEATHER}) {
    let k = saturate(1.0 - px * 420.0); let e = 0.0012; let h = furnishCrease(p); let gx = furnishCrease(p + vec2f(e, 0.0)) - h; let gy = furnishCrease(p + vec2f(0.0, e)) - h;
    let pore = hash2(floor(p * 2100.0)) * saturate(1.0 - px * 2100.0);
    s.n = normalize(nf + (Tt * gx + Ut * gy) * (0.0011 / e) * k); s.c = c0 * (1.0 - 0.30 * mix(0.2, h, k)) * (0.90 + 0.20 * smooth2(p * 9.0)) * (0.86 + 0.28 * smooth2(p * 3.1 + 2.0)) * (1.0 + 0.22 * fold) * (1.0 - 0.07 * pore); s.rough = clamp(r0 + 0.16 * h * k + 0.10 * (smooth2(p * 4.0) - 0.5), 0.2, 0.9);
  } else if (kind == ${FURNISH_MARBLE}) {
    // Veins through the block: where it is cut they run on across every side.
    // Each vein is a crack that ran one way through the block and wandered: a few strong, many hair thin, fading in and out.
    let bend = (vec3f(smooth3(own * 1.3), smooth3(own * 1.3 + 9.0), smooth3(own * 1.3 + 21.0)) - 0.5) * 0.32 + (vec3f(smooth3(own * 14.0), smooth3(own * 14.0 + 5.0), smooth3(own * 14.0 + 13.0)) - 0.5) * 0.035;
    let w = own + bend; let t1 = dot(w, vec3f(0.62, 0.31, 0.72)) * 2.3; let t2 = dot(w, vec3f(-0.55, 0.4, 0.73)) * 7.0 + 3.0; let cloud = smooth3(own * 3.0 + 2.0);
    let v1 = (1.0 - smoothstep(0.0, 0.012 + 0.03 * smooth3(own * 5.0 + 3.0), abs(fract(t1) - 0.5))) * smoothstep(0.35, 0.6, smooth3(own * 1.7 + floor(t1) * 3.1));
    let v2 = (1.0 - smoothstep(0.0, 0.05, abs(fract(t2) - 0.5))) * smoothstep(0.45, 0.75, smooth3(own * 4.0 + floor(t2) * 1.7));
    let dark = dot(c0, vec3f(0.33)) < 0.2; let vein = saturate(v1 * (0.5 + 0.5 * cloud) + 0.3 * v2);
    s.c = select(c0 * (0.86 + 0.16 * cloud) * (1.0 - 0.55 * vein), c0 * (0.8 + 0.5 * cloud) + vec3f(0.55, 0.52, 0.45) * vein * 0.7, dark); s.rough = clamp(r0 + 0.05 * vein, 0.04, 1.0);
  } else if (kind == ${FURNISH_CHROME}) {
    s.metal = true; s.rough = r0;
  } else if (kind == ${FURNISH_PAPER}) {
    let k = saturate(1.0 - px * 900.0); s.c = c0 * (0.95 + 0.08 * smooth2(p * 60.0)) * (1.0 - 0.05 * hash2(floor(p * 1800.0)) * k);
  } else if (kind >= ${FURNISH_TILE_SQUARE}) {
    // A tiled wall or floor: each kind its tile's size, bond, joint, glaze and how far one tile differs from the next.
    var sz = vec2f(0.15, 0.15); var bond = 0.0; var joint = 0.003; var gloss = 0.12; var bevel = 0.004; var tone = 0.03; var cloud = 0.0; var lay = 1.0;
    if (kind == ${FURNISH_TILE_BRICK}) { sz = vec2f(0.15, 0.075); bond = 0.5; joint = 0.0025; gloss = 0.10; bevel = 0.006; tone = 0.025; }
    else if (kind == ${FURNISH_TILE_OBLONG}) { sz = vec2f(0.4, 0.25); gloss = 0.2; bevel = 0.003; tone = 0.015; }
    else if (kind == ${FURNISH_TILE_LARGE}) { sz = vec2f(0.6, 0.3); bond = 0.5; joint = 0.002; gloss = 0.36; bevel = 0.002; tone = 0.03; cloud = 0.10; }
    else if (kind == ${FURNISH_TILE_FLOOR}) { sz = vec2f(0.3, 0.3); joint = 0.004; gloss = 0.5; bevel = 0.003; tone = 0.035; cloud = 0.04; }
    else if (kind == ${FURNISH_TILE_SLAB}) { sz = vec2f(0.6, 0.6); gloss = 0.42; bevel = 0.002; cloud = 0.10; }
    else if (kind == ${FURNISH_TILE_MOSAIC}) { sz = vec2f(0.05, 0.05); gloss = 0.3; tone = 0.05; }
    else if (kind == ${FURNISH_TILE_CHECKER}) { sz = vec2f(0.15, 0.15); joint = 0.0025; gloss = 0.3; }
    else if (kind == ${FURNISH_TERRAZZO}) { sz = vec2f(1.2, 1.2); joint = 0.005; gloss = 0.3; bevel = 0.0006; tone = 0.008; lay = 0.0; }
    let row = floor(p.y / sz.y); let x = p.x + row * bond * sz.x; let cell = vec2f(floor(x / sz.x), row); let f = vec2f(x - cell.x * sz.x, p.y - row * sz.y);
    let ex = min(f.x, sz.x - f.x); let ey = min(f.y, sz.y - f.y); let d = min(ex, ey);
    // How much of the pixel is joint: looked at along the wall a pixel covers more of it. Far off the tiles run into one tone.
    let h = max(0.5 * px / max(vn, 0.2), 0.00001); let j2 = joint * 0.5; let cov = saturate(max(0.0, min(d + h, j2) - max(d - h, -j2)) / (2.0 * h));
    let near = saturate(1.0 - 4.0 * h / sz.x); let own1 = hash2(cell + 17.0); let own2 = hash2(cell.yx + 5.3);
    var tile = c0; if (kind == ${FURNISH_TILE_CHECKER} && fract((cell.x + cell.y) * 0.5) > 0.25) { tile = vec3f(0.74, 0.73, 0.69); }
    tile *= 1.0 + tone * 2.0 * (own1 - 0.5) * near;
    if (cloud > 0.0) { tile *= 1.0 + cloud * near * (1.2 * (smooth2(f * 5.0 + cell * 13.7) - 0.5) + 0.8 * (smooth2(f * 21.0 + cell * 5.1) - 0.5)); }
    if (kind == ${FURNISH_TERRAZZO}) { tile = furnishTerrazzo(p, c0, h) * (1.0 + tone * 2.0 * (own1 - 0.5) * near); }
    let lum = dot(c0, vec3f(0.3333)); var grout = select(select(c0 * 0.62, vec3f(0.5, 0.49, 0.455), lum > 0.45), vec3f(0.14, 0.14, 0.145) + c0 * 0.5, lum < 0.12);
    if (kind == ${FURNISH_TERRAZZO}) { grout = vec3f(0.60, 0.49, 0.29); /* a strip of brass between the pours */ }
    s.c = mix(tile, grout * (0.9 + 0.2 * smooth2(p * 90.0)), cov); s.rough = mix(gloss, select(0.9, 0.38, kind == ${FURNISH_TERRAZZO}), cov);
    // No tile lies quite in the plane of the next, its edge falls to the joint, and a glaze is never flat.
    let kb = saturate(1.0 - h / bevel); let fall = (1.0 - smoothstep(0.0, bevel, d - j2)) * 0.28 * kb * (1.0 - cov);
    let toX = select(0.0, select(1.0, -1.0, f.x < sz.x * 0.5), ex <= ey); let toY = select(select(1.0, -1.0, f.y < sz.y * 0.5), 0.0, ex <= ey);
    let wav = saturate(1.0 - px * 200.0) * select(0.0, 0.012, gloss < 0.25); let g0 = smooth2(p * 38.0); let gx = smooth2(p * 38.0 + vec2f(0.4, 0.0)) - g0; let gy = smooth2(p * 38.0 + vec2f(0.0, 0.4)) - g0;
    s.n = normalize(n0 + Tt * (toX * fall + (own1 - 0.5) * 0.010 * near * lay - gx * wav) + Ut * (toY * fall + (own2 - 0.5) * 0.010 * near * lay - gy * wav));
  } else if (kind == ${FURNISH_SCREEN}) {
    s.rough = r0;
  }
  return s;
}`;
/** Where the world's shader calls it: on what does not move, whose own metres it carries from the corner. */
export const FURNISH_USE = /* wgsl */ `if ((more >= ${FURNISH_FIRST} && more <= ${FURNISH_LAST}) || (more >= ${FURNISH_TILE_SQUARE} && more <= ${FURNISH_TERRAZZO})) {
    let oy_ = cross(v.oz, v.ox); let n0_ = vec3f(dot(n, v.ox), dot(n, oy_), dot(n, v.oz));
    let s_ = furnishSkin(more, v.own, n0_, c, rough_, size /* metres a pixel covers, taken before any branch */, abs(dot(n, normalize(F.eye.xyz - v.at)))); c = s_.c; rough = s_.rough; metal = metal || s_.metal; n = normalize(v.ox * s_.n.x + oy_ * s_.n.y + v.oz * s_.n.z);
  }`;
