// Wear laid over what is there: dirt, scrapes, paint gone (the kit's kit/wear, finish `wear` on the layer `marking`). It pulls the
// colour under it towards its own by its strength, and how rough that is towards one number for the finish; which way it
// faces and how it moved stay as they were. No ray sees it. A corner's strength is the fourth byte of its colour.
/** Dull: dust, dirt, scrapes. Shiny: what hands and feet have rubbed. */ export const WEAR = 140, WEAR_SHINE = 141; /* 130 to 137 are tiles (furnish.wgsl.ts); one even and one odd, as worldPass.ts tells them apart */
export const isWear = (more: number): boolean => more === WEAR || more === WEAR_SHINE;
/** The colour by strength; what stands in the alpha there is how rough it is (encodeSurface), pulled towards the pass's blend constant. */
export const WEAR_BLEND: GPUBlendState = { color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" }, alpha: { srcFactor: "constant", dstFactor: "one-minus-src-alpha" } };
/** The blend constant for a roughness: SURFACE_WGSL's encodeSurface, without glow, and never into what means glow. */
export const wearRough = (rough: number): number => Math.min(1, Math.max(0, rough)) * 0.48;
export const wearWgsl = (): string => /* wgsl */ `
struct Material { colour: vec4f, glow: vec4f, more: vec4f, car: vec4f };
struct Out { @builtin(position) clip: vec4f, @location(0) tint: vec4f, @location(1) at: vec3f };
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f, @location(2) tint: vec4f) -> Out { let M = matrices[i]; let w = M[0].xyz * pos.x + M[1].xyz * pos.y + M[2].xyz * pos.z + M[3].xyz; let c = F.drawVP * vec4f(w, 1.0); return Out(vec4f(c.x, -c.y, F.lens.x * 1.0003, c.w), tint, w); }
fn wearHash(p: vec3f) -> f32 { let q = fract(p * vec3f(0.1031, 0.1130, 0.0973)); let r = q + dot(q, q.yzx + 33.33); return fract((r.x + r.y) * r.z); }
fn wearNoise(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let o = vec2f(0.0, 1.0); return mix(mix(mix(wearHash(i), wearHash(i + o.yxx), u.x), mix(wearHash(i + o.xyx), wearHash(i + o.yyx), u.x), u.y), mix(mix(wearHash(i + o.xxy), wearHash(i + o.yxy), u.x), mix(wearHash(i + o.xyy), wearHash(i + o.yyy), u.x), u.y), u.z); }
/** The table's colours are kept as their square roots, and so is a corner's. Dirt lies uneven: more so where it is thin, and not where the surface is gone altogether. */
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let a = v.tint.a; if (a < 0.004) { discard; } let px = length(fwidth(v.at)); let coarse = wearNoise(v.at * 7.0); let fine = mix(wearNoise(v.at * 46.0), 0.5, saturate(px * 60.0));
  return vec4f(v.tint.rgb, saturate(a * (1.0 + (1.0 - a) * (0.7 * (coarse - 0.5) + 0.7 * (fine - 0.5)))));
}`;
