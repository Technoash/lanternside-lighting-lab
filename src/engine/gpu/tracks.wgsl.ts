// Prints from above, near the eye: one sheet 16 m wide for what is at one's feet and one of 64 m for the trail behind.
export const SPANS = [16, 64] as const, SHEET = 2048, STEP = 2;
/** What is pressed at a place: how deep, the rim thrown up round it, and water off a sole. Needs \`trodden\`, \`F\` and a clamped, linear sampler called \`clamped\`. */
export const TROD_WGSL = /* wgsl */ `
fn trodAt(at: vec3f) -> vec3f {
  let d = at.xz - floor(F.eye.xz / ${STEP}.0 + 0.5) * ${STEP}.0; let m = max(abs(d.x), abs(d.y)); if (m > 31.0) { return vec3f(0.0); }
  var t = textureSampleLevel(trodden, clamped, d / ${SPANS[1]}.0 + 0.5, 1, 0.0); if (m < 7.8) { t = mix(textureSampleLevel(trodden, clamped, d / ${SPANS[0]}.0 + 0.5, 0, 0.0), t, smoothstep(6.4, 7.8, m)); }
  // Kept with its height, round and round every eight metres, so that what is under a bridge does not show on top of it.
  if (t.r + t.g + t.a < 0.004) { return vec3f(0.0); } let q = textureLoad(trodden, vec2i((d / ${SPANS[1]}.0 + 0.5) * ${SHEET}.0), 1, 0).b; let off = abs(fract(at.y / 8.0) - q); if (min(off, 1.0 - off) > 0.09) { return vec3f(0.0); }
  return vec3f(t.r, t.g, t.a) * (1.0 - smoothstep(27.0, 31.0, m));
}`;
export const PRINT_WGSL = /* wgsl */ `
struct Sheet { at: vec2f, span: f32, pad: f32 }; struct Print { place: vec4f, size: vec4f, left: vec4f };
@group(0) @binding(0) var<uniform> S: Sheet; @group(0) @binding(1) var<storage, read> prints: array<Print>;
struct Out { @builtin(position) clip: vec4f, @location(0) p: vec2f, @location(1) @interpolate(flat) i: u32 };
@vertex fn vs(@builtin(vertex_index) v: u32, @builtin(instance_index) i: u32) -> Out {
  let k = prints[i]; let c = vec2f(f32(v & 1u), f32(v >> 1u)) * 2.0 - 1.0; let p = c * (vec2f(k.size.y, k.size.x) * 0.5 + 0.035 + S.span / ${SHEET}.0 * 2.0); let f = k.place.zw; /* along it, and to its right */ let w = k.place.xy + f * p.y + vec2f(-f.y, f.x) * p.x;
  let q = (w - S.at) / S.span * 2.0; return Out(vec4f(q.x, -q.y, 0.0, 1.0), p, i);
}
fn oval(p: vec2f, c: vec2f, r: vec2f) -> f32 { let q = (p - c) / r; return (length(q) - 1.0) * min(r.x, r.y); }
fn bar(p: vec2f, a: vec2f, b: vec2f, r: f32) -> f32 { let d = b - a; return length(p - a - d * saturate(dot(p - a, d) / max(dot(d, d), 1e-8))) - r; }
fn melt(a: f32, b: f32, k: f32) -> f32 { let h = saturate(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }
/** How far outside its outline a place is, and how deep the sole goes just there. */
fn shape(p0: vec2f, L: f32, W: f32, kind: i32, side: f32, thin: f32) -> vec2f {
  var p = p0;
  if (kind <= 1) { // A foot: heel, a waist on the outer side, the ball, and toes that turn in.
    p.x *= select(1.0, side, side != 0.0); let heel = oval(p, vec2f(0.0, -0.33 * L), vec2f(0.34 * W, 0.17 * L)); let ball = oval(p, vec2f(-0.02 * W, 0.17 * L), vec2f(0.5 * W, 0.19 * L)); let waist = bar(p, vec2f(0.12 * W, -0.25 * L), vec2f(0.10 * W, 0.10 * L), 0.22 * W); var d = melt(melt(heel, waist, 0.02), ball, 0.02);
    if (kind == 0) { d = melt(d, oval(p, vec2f(-0.08 * W, 0.32 * L), vec2f(0.38 * W, 0.18 * L)), 0.02); return vec2f(d, 0.86 + 0.14 * step(0.45, fract(p.y * 95.0)) * step(abs(p.y + 0.08 * L), 0.42 * L) - 0.22 * smoothstep(0.05, 0.0, abs(p.y + 0.08 * L) / L)); }
    for (var i = 0; i < 5; i++) { let t = f32(i); d = min(d, oval(p, vec2f((-0.34 + 0.185 * t) * W, (0.42 - 0.028 * t * t * 0.55) * L), vec2f(select(0.085, 0.14, i == 0) * W, select(0.035, 0.05, i == 0) * L))); } return vec2f(d, 1.0);
  }
  if (kind == 2) { // A pad with a dent behind, four toes, and the tips of the claws.
    var d = melt(oval(p, vec2f(-0.13 * W, -0.2 * L), vec2f(0.23 * W, 0.2 * L)), oval(p, vec2f(0.13 * W, -0.2 * L), vec2f(0.23 * W, 0.2 * L)), 0.01); d = melt(d, oval(p, vec2f(0.0, -0.08 * L), vec2f(0.2 * W, 0.16 * L)), 0.01); let a = vec2f(abs(p.x), p.y); d = min(d, min(oval(a, vec2f(0.38 * W, 0.08 * L), vec2f(0.12 * W, 0.15 * L)), oval(a, vec2f(0.15 * W, 0.29 * L), vec2f(0.12 * W, 0.16 * L)))); d = min(d, min(oval(a, vec2f(0.16 * W, 0.49 * L), vec2f(0.03 * W)), oval(a, vec2f(0.42 * W, 0.28 * L), vec2f(0.03 * W)))); return vec2f(d, 1.0);
  }
  if (kind == 3 || kind == 4) { // A bird: three toes forward and one back, or none back and skin between them.
    let o = vec2f(0.0, -0.22 * L); let r = max(0.055 * W, thin); let a = vec2f(abs(p.x), p.y); let tip = vec2f(0.46 * W, 0.34 * L); var d = min(bar(p, o, vec2f(0.0, 0.48 * L), r), bar(a, o, tip, r)); if (kind == 3) { return vec2f(min(d, bar(p, o, vec2f(0.0, -0.48 * L), r)), 1.0); }
    let e = tip - o; let out_ = dot(a - o, normalize(vec2f(e.y, -e.x))); let top = mix(0.40, 0.30, saturate(a.x / tip.x)) * L - 0.05 * L * sin(3.14159 * saturate(a.x / tip.x)); let skin = max(out_, a.y - top); return vec2f(min(d, skin), select(0.45, 1.0, d < 0.0));
  }
  if (kind == 5) { let a = vec2f(abs(p.x), p.y); return vec2f(max(oval(a, vec2f(0.2 * W, 0.0), vec2f(0.32 * W, 0.5 * L)), 0.045 * W - a.x), 1.0); }
  let d = abs(p.x) - 0.5 * W; let z = fract((p.y + abs(p.x) * 0.7) * 26.0); return vec2f(d, 0.72 + 0.28 * step(0.35, z) * step(0.012, abs(abs(p.x) - 0.22 * W)));
}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let k = prints[v.i]; let texel = S.span / ${SHEET}.0; let kind = i32(k.size.z); let s = shape(v.p, k.size.x, k.size.y, kind, k.size.w, texel * 0.75); let loose = k.left.w * min(1.0, k.size.y / 0.09); /* sand slides in from the edge */ let soft = max(0.0025 + 0.006 * loose, texel * 0.75); let small = saturate(min(k.size.x, k.size.y) / (texel * 2.5)); /* what is finer than the sheet is fainter, not wider */
  let ends = select(1.0, smoothstep(0.5, 0.36, abs(v.p.y) / k.size.x), kind == 6); let inside = smoothstep(soft, -soft, s.x) * mix(1.0, s.y, smoothstep(0.02, 0.008, texel)) * ends * small; let rim = exp(-pow((s.x - 0.014) / 0.012, 2.0)) * step(0.0, s.x) * ends * k.left.w * small;
  return vec4f(inside * k.left.x, rim * k.left.x, fract(k.left.z / 8.0), inside * k.left.y);
}`;
