// Grass, a blade at a time. What is agreed on here by the blades and by the lawn they stand on: how it grows from place
// to place, and its colours, so that where the blades thin out the lawn carries on looking like them.
import { SURFACE_WGSL } from "./light.wgsl.js";
export const REACH = 38, NEAR = 4, CELL = 4;
/** Blades standing in a whole cell close by. Each is one instance, and close up an instance is three blades on one root. */
export const PER_CELL = 16000;
const lin = (hex: string): string => { const v = [1, 3, 5].map((i) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4); }); return `vec3f(${v.join(", ")})`; };
/** Needs hash2 and smooth2 (world.wgsl.ts). */
export const GROWTH_WGSL = /* wgsl */ `
const G_ROOT = ${lin("#1f3717")}; const G_TIP = ${lin("#628b30")}; const G_SOIL = ${lin("#322c1d")}; const G_STRAW = vec3f(0.30, 0.225, 0.095);
struct Growth { clump: f32, slope: vec2f, flat: f32, dry: f32, bare: f32, len: f32, hue: vec3f };
/** A noise, and which way it rises. */
fn rise(p: vec2f) -> vec3f { let e = 0.35; let a = smooth2(p); return vec3f(a, (smooth2(p + vec2f(e, 0.0)) - a) / e, (smooth2(p + vec2f(0.0, e)) - a) / e); }
fn growth(xz: vec2f) -> Growth {
  let a = rise(xz * 1.9 + 3.1); let b = rise(vec2f(xz.x * 0.8 - xz.y * 0.6, xz.x * 0.6 + xz.y * 0.8) * 5.3); let wide = smooth2(xz * 0.16 + 11.0); let region = smooth2(xz * 0.021 + 5.0); let patches = smooth2(xz * 0.47 + b.yz * 0.10 + 40.0);
  var g: Growth; g.clump = clamp(0.62 * a.x + 0.38 * b.x, 0.0, 1.0); g.slope = a.yz * 0.55 + b.yz * 0.25; g.flat = smoothstep(0.74, 0.92, a.x) * step(0.45, wide);
  let own = (region - 0.5) * 0.7; let edge = 0.74 - 0.3 * own; let dried = smoothstep(edge, edge + 0.12, 0.6 * patches + 0.25 * wide + 0.15 * b.x); g.dry = clamp(max(own, 0.0) * 0.5 + dried * (0.45 + 0.4 * wide), 0.0, 1.0);
  g.bare = smoothstep(0.72, 0.95, g.dry) * smoothstep(0.55, 0.75, b.x) * 0.7; g.len = clamp(1.0 + (region - 0.5) * 0.7 + (wide - 0.5) * 0.9, 0.65, 1.7);
  g.hue = mix(vec3f(0.95, 1.03, 0.98), vec3f(1.06, 0.99, 0.90), clamp(0.5 + (region - 0.5) * 1.5 + (wide - 0.5) * 0.5, 0.0, 1.0)) * (1.0 + 0.30 * (b.x - 0.5) + 0.2 * (patches - 0.5)); return g;
}
fn clumpTint(v: f32) -> vec3f { return mix(vec3f(1.12, 1.04, 0.90), vec3f(0.86, 0.98, 0.95), v); }
fn dryShare(d: f32) -> f32 { return mix(0.03, 0.5, d); }
fn graded(c: vec3f) -> vec3f { return mix(vec3f(dot(c, vec3f(0.2126, 0.7152, 0.0722))), c, 0.66) * vec3f(1.04, 0.98, 1.0); }
/** A field of blades from afar: mostly tips seen low, more root and shade from above. */
fn fromAfar(g: Growth, tint: vec3f, graze: f32) -> vec3f { let green = mix(G_ROOT, G_TIP, mix(0.5, 0.66, graze)) * clumpTint(g.clump); return mix(mix(green, G_STRAW * 0.9, dryShare(g.dry) * 0.65) * tint * g.hue * 0.9, G_SOIL * 1.4, g.bare * 0.6); }
/** What a lawn's own tint says of its hue; how bright it is, the palette says. */
fn lawnTint(t: vec3f) -> vec3f { return clamp(mix(vec3f(1.0), t / max(dot(t, vec3f(0.3, 0.6, 0.1)), 0.02), 0.4), vec3f(0.6), vec3f(1.6)); }`;
/** In world.wgsl.ts, for the lawn itself: thatch and soil under the blades, their far colour beyond them. */
export const LAWN = /* wgsl */ `if (more == 5) {
    let to = F.eye.xyz - v.at; let far = length(to); let g = growth(v.at.xz); let tint = lawnTint(v.tint * v.tint); let speck = (smooth2(v.at.xz * 38.0) - 0.5) * (1.0 - smoothstep(0.004, 0.02, size)) + (smooth2(v.at.xz * 17.0 + 7.0) - 0.5) * 0.45 * (1.0 - smoothstep(0.02, 0.08, size));
    let there = fromAfar(g, tint, 1.0 - abs(to.y) / max(far, 0.001)) * (1.0 + 0.9 * speck); let under = mix(there * 0.74, G_SOIL * (1.0 + speck), clamp(smoothstep(0.15, 0.45, -speck) * 0.3 + g.bare, 0.0, 1.0));
    c = graded(mix(under, there, select(1.0, smoothstep(1.0, ${(REACH * 0.6).toFixed(1)}, far), m.more.w > 0.5 && n.y > 0.6))); n = normalize(n - vec3f(g.slope.x, 0.0, g.slope.y) * 0.10); rough = 0.9;
  }`;
/** The lawn from straight above: how high, whether, and its slope; then its tint; then what lies over it. */
export const MAP_WGSL = /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) y: f32, @location(1) n: vec3f, @location(2) tint: vec3f };
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f, @location(2) tint: vec4f) -> Out { let M = placedAt[i]; let w = M[0].xyz * pos.x + M[1].xyz * pos.y + M[2].xyz * pos.z + M[3].xyz; return Out(vec4f((w.x - map.x) / map.z, -(w.z - map.y) / map.z, 0.5, 1.0), w.y - map.w, normalize(nrm.xyz), tint.rgb * tint.rgb); }
struct Two { @location(0) lawn: vec4f, @location(1) tint: vec4f };
@fragment fn lawn(v: Out) -> Two { if (v.n.y < 0.35) { discard; } return Two(vec4f(v.y, 1.0, v.n.x, v.n.z), vec4f(sqrt(lawnTint(v.tint) * 0.6), 1.0)); }
@fragment fn cover(v: Out) -> @location(0) vec4f { let l = textureLoad(lawnMap, vec2i(v.clip.xy), 0); if (abs(v.n.y) < 0.35 || l.y < 0.5 || v.y < l.x - 0.12 || v.y > l.x + 1.6) { discard; } return vec4f(1.0); }`;
export const MAP_TINT = /* wgsl */ `fn lawnTint(t: vec3f) -> vec3f { return clamp(mix(vec3f(1.0), t / max(dot(t, vec3f(0.3, 0.6, 0.1)), 0.02), 0.4), vec3f(0.6), vec3f(1.6)); }`;
/** rows: how many pairs of points up a blade: 8 close by (three blades of two each), 3, 1. */
export const bladeWgsl = (noise: string, rows: number): string => SURFACE_WGSL + noise + GROWTH_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) colour: vec3f, @location(1) n: vec3f, @location(2) now: vec4f, @location(3) was: vec4f };
fn dice(p: vec2f) -> vec2f { var v = bitcast<vec2u>(p); v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> vec2u(16u); return vec2f(v) / 4294967296.0; }
fn turned(v: vec3f, k: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
fn curve(p1: vec3f, p2: vec3f, t: f32) -> vec3f { return 2.0 * (1.0 - t) * t * p1 + t * t * p2; }
// How far the wind lays a blade over, in radians: gusts travel, and each blade is a little out of step.
fn swayAt(xz: vec2f, h: f32, own: f32, t: f32) -> f32 { let blow = length(F.wind.xz); let d = F.wind.xz / max(blow, 0.01); let gust = smooth2(xz * 0.09 - d * t * (0.35 + blow * 0.28)); let tall = mix(0.6, 1.0, smoothstep(0.05, 0.25, h)); return min(1.0, (0.02 + 0.09 * gust * gust) * tall * (0.35 + blow * 0.62)) + (0.004 + 0.007 * blow) * sin(t * (1.7 + blow * 1.3) + own * 40.0); }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> Out {
  var v: Out; v.clip = vec4f(0.0, 0.0, 2.0, 1.0); let at = cells[ii >> 15u]; let id = f32(ii & 32767u); let origin = at.xy; let seed0 = origin * 64.0 + id;
  // Any first part of a cell's blades is spread evenly over it, so a cell can draw as few as its distance needs.
  let xz = origin + fract(vec2f(0.7548776662, 0.5698402910) * id + dice(origin + 0.5)) * ${CELL}.0 + (dice(seed0 + 3.13) - 0.5) * 1.5 * min(${CELL}.0 / sqrt(id + 1.0), 0.25);
  let away = vec3f(xz.x, at.z, xz.y) - F.eye.xyz; let far = length(away); let share = clamp(pow(${NEAR}.0 / max(far, 0.001), 1.5), 0.03, 1.0); if ((id + 0.5) / ${PER_CELL}.0 >= share || far > ${REACH}.0) { return v; }
  let uv = (xz - map.xy) / map.z * 0.5 + 0.5; let L = textureSampleLevel(lawnMap, smoothly, uv, 0.0); if (L.y < 0.3 || any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || textureLoad(coverMap, vec2i(uv * vec2f(textureDimensions(coverMap))), 0).r > 0.5) { return v; }
  let T = textureSampleLevel(tintMap, smoothly, uv, 0.0); let tint0 = T.rgb / max(T.a, 0.01); let tint = tint0 * tint0 / 0.6; let y = L.x / L.y + map.w; if (F.rain.y > 0.5 && y + (smooth2(xz * 0.7) - 0.5) * 0.7 < 1.0) { return v; } /* a beach */ let g = growth(xz); var side = 0.0; var row = ${rows}.0; if (vi < ${rows * 2}u) { side = f32(vi & 1u) * 2.0 - 1.0; row = f32(vi >> 1u); } var t = row / ${rows}.0; var half = 1.0; var seed = seed0; var aside = vec3f(0.0);
  ${rows === 8 ? "let nth = min(floor(row / 3.0), 2.0); let step3 = min(row - 3.0 * nth, 2.0); t = 0.5 * step3; if (nth > 0.5) { half = select(1.0, 0.0, step3 < 0.5) * (1.0 - smoothstep(7.0, 10.0, far)); seed += 131.71 * nth; let a = (dice(seed + 7.37) - 0.5) * 0.06; aside = vec3f(a.x, 0.0, a.y); }" : ""}
  let r = vec4f(dice(seed), dice(seed + 17.3)); let q = vec4f(dice(seed + 41.9), dice(seed + 9.57)); let fade = smoothstep(${(REACH * 0.55).toFixed(1)}, ${REACH}.0, far); let stalk = step(0.985, q.x) * smoothstep(1.15, 1.5, g.len);
  let h = mix(0.045, 0.095, r.x) * mix(0.75, 1.25, g.clump) * g.len * (1.0 + 0.9 * stalk) * (1.0 - 0.3 * g.dry) * (1.0 - 0.75 * g.bare) * smoothstep(0.3, 0.9, L.y) * (1.0 - fade); if (h < 0.005) { return v; }
  let slope = vec3f(L.z / L.y, 0.0, L.w / L.y); var gn = normalize(vec3f(slope.x, sqrt(max(0.05, 1.0 - dot(slope, slope))), slope.z) - vec3f(g.slope.x, 0.0, g.slope.y) * 0.10); if (gn.y < 0.6) { return v; }
  let a = r.y * 6.2831853; let lay = normalize(g.slope + vec2f(1e-4, 0.0)); let leanTo = normalize(vec2f(cos(a), sin(a)) - g.slope * 0.6 + lay * g.flat * 2.5 + 1e-4); let tilt = min(1.35, 0.28 * mix(0.5, 3.2, pow(r.z, 1.5)) + 0.2 * min(1.0, length(g.slope)) + 0.6 * g.flat * mix(0.6, 1.0, r.x));
  // Its width lies across its lean; edge-on, it turns part of the way to the eye rather than thin to a line.
  var w = vec3f(-leanTo.y, 0.0, leanTo.x); let view = normalize(away.xz + 1e-4); let on = abs(dot(w.xz, view)); let face = vec3f(-view.y, 0.0, view.x); w = normalize(mix(w, face * select(-1.0, 1.0, dot(w, face) >= 0.0), 0.5 * on * on)); var lean = vec3f(w.z, 0.0, -w.x); lean *= select(-1.0, 1.0, dot(lean.xz, leanTo) >= 0.0);
  let pixel = 2.0 / (abs(F.drawVP[1][1]) + abs(F.drawVP[0][1]) + abs(F.drawVP[2][1])) / F.size.y; let width = max(0.0016 * mix(0.8, 1.25, q.y) * min(4.0, inverseSqrt(share)), 0.45 * far * pixel);
  let up = vec3f(0.0, 1.0, 0.0); let root = tilt * (1.0 - 0.7 * r.w); let tip = min(tilt * (1.0 + 0.8 * r.w) + 0.5 * smoothstep(0.12, 0.3, h), 1.9); var p1 = 0.5 * h * (cos(root) * up + sin(root) * lean); var p2 = p1 + 0.5 * h * (cos(tip) * up + sin(tip) * lean);
  // Trodden: away from each foot and wheel, and flat under it.
  var trod = vec2f(0.0); for (var i = 0; i < 8; i++) { let f = push[i]; if (f.w <= 0.0) { continue; } let d = xz - f.xz; let l = length(d); if (abs(y - f.y) < 0.8 && l < f.w * 1.6) { trod += d / max(l, 0.001) * (1.0 - smoothstep(f.w * 0.5, f.w * 1.6, l)); } }
  let press = min(1.0, length(trod)); if (press > 0.0) { let k = normalize(cross(up, vec3f(trod.x, 0.0, trod.y) / max(length(trod), 1e-4))); p1 = turned(p1, k, press * 1.1); p2 = turned(p2, k, press * 1.45); }
  half *= width * select(0.9 * (1.0 - t) / 0.34, 1.0 - 0.15 * t, t < 0.66); let axis = normalize(cross(up, vec3f(F.wind.x, 0.0, F.wind.z) + vec3f(1e-3, 0.0, 0.0))); let s0 = swayAt(xz, h, r.x, F.air.w) * (1.0 - press); let s1 = swayAt(xz, h, r.x, F.air.w - F.clock.x) * (1.0 - press); let foot = vec3f(xz.x, y - 0.01, xz.y) + aside;
  let c1 = turned(p1, axis, s0 * 0.4); let c2 = turned(p2, axis, s0); let along = normalize(2.0 * (1.0 - t) * c1 + 2.0 * t * (c2 - c1) + 1e-5); var across = normalize(cross(along, lean) + 1e-5); across *= select(-1.0, 1.0, dot(across, w) >= 0.0); let P = foot + curve(c1, c2, t) + across * side * half; let O = foot + curve(turned(p1, axis, s1 * 0.4), turned(p2, axis, s1), t) + across * side * half;
  // Lit nearly as the ground is, so a field shades as one thing and the light on it settles.
  var bn = normalize(cross(across, along)); bn *= select(-1.0, 1.0, bn.y >= 0.0); v.n = normalize(mix(gn, bn, 0.16 * t * (1.0 - fade)));
  var c = mix(G_ROOT, G_TIP * 1.12, smoothstep(0.0, 1.0, t)) * mix(0.72, 1.26, q.z) * mix(vec3f(1.08, 0.98, 0.88), vec3f(0.92, 1.02, 1.10), q.w); let straw = dryShare(g.dry); c = mix(c, G_STRAW * mix(0.55, 1.05, t) * mix(0.85, 1.15, q.z), smoothstep(1.0 - straw, 1.0 - 0.6 * straw, dice(seed + 2.77).x) * mix(0.55, 1.0, t));
  c *= clumpTint(g.clump) * tint * g.hue * mix(0.42, 1.0, smoothstep(0.0, 0.4, t)); v.colour = graded(mix(c, fromAfar(g, tint, clamp(1.0 - abs(away.y) / max(far, 0.001), 0.0, 1.0)), max(fade, 0.6 * smoothstep(${(REACH * 0.3).toFixed(1)}, ${REACH}.0, far))));
  let clip = F.drawVP * vec4f(P, 1.0); v.clip = vec4f(clip.x, -clip.y, (clip.z + clip.w) * 0.5, clip.w); v.now = F.stillVP * vec4f(P, 1.0); v.was = F.prevVP * vec4f(O, 1.0); return v;
}
struct Surface { @location(0) colour: vec4f, @location(1) motion: vec4f };
@fragment fn fs(v: Out) -> Surface { return Surface(vec4f(sqrt(clamp(v.colour, vec3f(0.0), vec3f(1.0))), encodeSurface(0.9, 0.0)), vec4f(octEncode(normalize(v.n)), (v.now.xy / v.now.w - v.was.xy / v.was.w) * 0.5)); }`;
