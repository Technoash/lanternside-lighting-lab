// The town drawn into the surface buffer: render/surface.ts's two patches, written out.
// A mesh's matrix comes from one long table; the last row of its first column, which a
// matrix never needs, holds the number of its material.
import { FABRIC_WGSL } from "./fabric.wgsl.js";
import { GROWTH_WGSL, LAWN } from "./grass.wgsl.js";
import { EMISSION_WGSL, SKY_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
export const MATERIAL_FLOATS = 12;
export const NOISE_WGSL = /* wgsl */ `
fn hash2(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn smooth2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(hash2(i), hash2(i + vec2f(1.0, 0.0)), u.x), mix(hash2(i + vec2f(0.0, 1.0)), hash2(i + 1.0), u.x), u.y); }
`;
/** An eye. The iris lies behind a lens of water: looked at from the side, it shifts and swells. Worked out on the ball at rest, where up is up. */
const EYE = /* wgsl */ `if (more == 4) {
    var k = 0u; for (var i = 1u; i < 4u; i++) { if (distance(v.at, F.eyes[i].xyz) < distance(v.at, F.eyes[k].xyz)) { k = i; } } let who = k / 2u; let look = F.face[who * 6u + 4u]; let P = (v.at - F.eyes[k].xyz) / F.eyes[k].w;
    // A direction in the world, brought back to the ball at rest: this triangle knows how it has been turned.
    let Wn = cross(Wx, Wy); let Rn = cross(Rx, Ry); let whole = max(dot(Wn, Wn), 1e-30); let V = normalize(F.eye.xyz - v.world); let Vr = (Rx * dot(V, cross(Wy, Wn)) + Ry * dot(V, cross(Wn, Wx)) + Rn * dot(V, Wn)) / whole; let S = F.keyDir.xyz; let Sr = (Rx * dot(S, cross(Wy, Wn)) + Ry * dot(S, cross(Wn, Wx)) + Rn * dot(S, Wn)) / whole;
    let g = normalize(vec3f(select(0.05, -0.05, (k & 1u) == 1u), -0.01, 1.0)); let X = normalize(cross(vec3f(0.0, 1.0, 0.0), g)); let Y = cross(g, X); let q = vec3f(dot(P, X), dot(P, Y), dot(P, g)); let view = normalize(vec3f(dot(Vr, X), dot(Vr, Y), dot(Vr, g))); let sun = vec3f(dot(Sr, X), dot(Sr, Y), dot(Sr, g));
    let edge = length(q.xy) / 0.444; let white = select(1.0, smoothstep(0.93, 1.07, edge), q.z > 0.0);
    let into = refract(-view, normalize(vec3f(q.xy * 1.5, q.z)), 0.746); let to = q.xy + into.xy * ((q.z - 0.83) / max(0.15, -into.z)); let r = length(to) / 0.444; let round = to / max(length(to), 1e-4);
    let fibre = smooth2(round * 13.0 + r * 1.3) * 0.6 + smooth2(round * 31.0 - r * 2.0) * 0.4; let tone = select(vec3f(0.120, 0.056, 0.022), vec3f(0.072, 0.092, 0.080), who == 1u);
    var iris = tone * (0.45 + 1.25 * fibre) * mix(1.35, 0.95, r) + vec3f(0.05, 0.026, 0.008) * exp(-pow((r - look.z - 0.14) / 0.10, 2.0)); iris *= 1.0 - 0.80 * smoothstep(0.76, 1.02, r); // Light crossing the lens gathers on the far side.
    iris *= 1.0 + 1.6 * saturate(-dot(round, sun.xy)) * saturate(sun.z + 0.3) * smoothstep(0.35, 0.8, r); iris = mix(vec3f(0.002), iris, smoothstep(look.z - 0.05, look.z + 0.04, r));
    let side = smoothstep(0.45, 0.95, abs(q.x)); let w1 = P.xy * 7.0 + vec2f(smooth2(P.xy * 11.0), smooth2(P.yx * 11.0 + 5.0)) * 1.6; let vein = (1.0 - smoothstep(0.0, 0.055, abs(smooth2(w1) - 0.5))) * smoothstep(0.35, 0.8, length(q.xy)) * 0.5;
    var ball = mix(vec3f(0.52, 0.475, 0.45), vec3f(0.44, 0.27, 0.23), side * 0.65); ball = mix(ball, vec3f(0.40, 0.12, 0.09), vein); c = mix(iris, ball, white);
    // The upper lid and its lashes shade what is under them.
    c *= mix(0.42, 1.0, smoothstep(0.46, 0.10, q.y + look.y * 0.9 + 0.20 * F.face[who * 6u].x)) * mix(0.75, 1.0, smoothstep(1.0, 0.6, abs(q.x)));
  }`;
export const worldWgsl = (o: { leaf: boolean; detail: boolean; moves: boolean; both?: boolean; posed?: boolean }): string => SURFACE_WGSL + EMISSION_WGSL + /* wgsl */ `
struct Material { colour: vec4f, glow: vec4f, more: vec4f }; // rgb, roughness; what it gives off, class; detail layer, repeats a metre, what rain or closeness does to it (1 wets, 2 skin, 3 cloth)
${NOISE_WGSL}fn hash3(p: vec3f) -> f32 { return hash2(p.xy + p.z * vec2f(37.0, 17.0)); }
fn smooth3(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let a = mix(mix(hash3(i), hash3(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 0.0)), hash3(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y); let b = mix(mix(hash3(i + vec3f(0.0, 0.0, 1.0)), hash3(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 1.0)), hash3(i + vec3f(1.0)), u.x), u.y); return mix(a, b, u.z); }
struct Out { @builtin(position) clip: vec4f, @location(0) tint: vec3f, @location(1) at: vec3f, @location(2) n: vec3f, @location(3) now: vec4f, @location(4) was: vec4f, @location(5) @interpolate(flat) material: u32${o.leaf ? ", @location(6) leaf: vec2f" : ""}${o.posed ? ", @location(6) world: vec3f, @location(7) rim: f32" : ""} };
${o.posed ? FABRIC_WGSL : ""}${o.detail ? GROWTH_WGSL : ""}
fn placed(M: mat4x4f, p: vec3f) -> vec3f { return M[0].xyz * p.x + M[1].xyz * p.y + M[2].xyz * p.z + M[3].xyz; }
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f, @location(2) tint: vec4f${o.leaf ? ", @location(3) leaf: vec2f" : ""}${o.posed ? ", @location(3) before: vec3f, @location(4) own: vec3f" : ""}) -> Out {
  let M = matrices[i]; var v: Out; let w = ${o.posed ? "pos.xyz" : "placed(M, pos.xyz)"}; v.at = ${o.posed ? "own" : "w"}; v.n = ${o.posed ? "nrm.xyz" : "normalize(M[0].xyz) * nrm.x + normalize(M[1].xyz) * nrm.y + normalize(M[2].xyz) * nrm.z"}; v.tint = tint.rgb; v.material = u32(M[0].w);
  let c = F.drawVP * vec4f(w, 1.0); v.clip = vec4f(c.x, -c.y, (c.z + c.w) * 0.5, c.w);
  v.now = F.stillVP * vec4f(w, 1.0); v.was = F.prevVP * vec4f(${o.moves ? "placed(matrices[i + 1u], pos.xyz)" : o.posed ? "before" : "w"}, 1.0); ${o.leaf ? "v.leaf = leaf;" : ""}${o.posed ? "v.world = w; v.rim = tint.a * 0.064;" : ""} return v;
}
struct Surface { @location(0) colour: vec4f, @location(1) motion: vec4f };
@fragment fn fs(v: Out${o.leaf || o.both ? ", @builtin(front_facing) front: bool" : ""}) -> Surface {
  ${o.leaf ? "if (textureSample(leafMap, repeated, v.leaf).a < 0.45) { discard; }" : ""}
  ${o.posed ? "let Wx = dpdx(v.world); let Wy = dpdy(v.world); let Rx = dpdx(v.at); let Ry = dpdy(v.at);" : ""}
  let size = length(fwidth(v.at)); let m = materials[v.material]; let kind = i32(m.glow.w); var c = m.colour.rgb; var e = m.glow.rgb; if (kind == 2) { e = glowRadiance(v.tint.r, v.tint.b); } else if (kind == 3) { e = paneRadiance(v.tint.r, v.tint.g); } else { c *= v.tint * v.tint; }
  ${o.detail ? "let a = abs(v.n); let at = select(select(v.at.xy, v.at.zy, a.x > a.z), v.at.xz, a.y > a.x && a.y > a.z) * m.more.y; c *= textureSampleBias(details, rich, at, i32(m.more.x), F.lens.w).rgb * 2.0;" : ""}
  let g = max(e.r, max(e.g, e.b)); if (g > 0.004) { c = e / g; } var n = normalize(v.n)${o.leaf || o.both ? " * select(-1.0, 1.0, front)" : ""}; var rough = m.colour.a; let more = i32(m.more.z);
  ${o.detail ? LAWN : ""}
  // Rain: ground darkens and shines; water lies flat where the ground dips, and mirrors. Only what faces up.
  if (more == 1 && F.air.x > 0.0 && n.y > 0.9) {
    let q = v.at.xz; let dip = smooth2(q * 0.42) * 0.6 + smooth2(q * 1.3 + 7.0) * 0.28 + smooth2(q * 5.1) * 0.12; let pool = smoothstep(0.52, 0.60, dip) * F.air.x; let mid = dot(c, vec3f(0.33)); c *= mix(1.0, mix(0.72, 0.42, saturate(1.0 - abs(sqrt(mid) - 0.5) * 2.2)) - 0.08 * pool, F.air.x);
    rough = mix(rough, mix(0.23 - 0.11 * smoothstep(0.30, 0.52, dip), 0.025, pool), F.air.x); n = normalize(mix(n, vec3f(0.0, 1.0, 0.0), pool));
  }
  // Close up: pores and fine creases, or a weave, fading out before they are smaller than a pixel.
  ${o.posed ? EYE : ""}
  ${o.posed ? `var stands = 0.0; if (more >= 10) { let f = fabric(more, v.at, normalize(cross(Rx, Ry) + vec3f(1e-12)), v.rim, max(size * 0.7, 1e-5), c); c = f.rgb; stands = f.a; } let hx = dpdx(stands); let hy = dpdy(stands);
  if (more >= 10) { let r1 = cross(Wy, n); let r2 = cross(n, Wx); let det = dot(Wx, r1); let lean = (hx * r1 + hy * r2) * sign(det) / max(abs(det), 1e-14); n = normalize(n - lean * min(1.0, 0.8 / max(length(lean), 1e-6))); }` : ""}
  if (more == 2 || more == 3) {
    let near = 1.0 - smoothstep(0.0004, 0.0016, size); if (near > 0.0) { let f = select(900.0, 1400.0, more == 2); let e = 0.0005; let a = smooth3(v.at * f); let g3 = vec3f(smooth3((v.at + vec3f(e, 0.0, 0.0)) * f) - a, smooth3((v.at + vec3f(0.0, e, 0.0)) * f) - a, smooth3((v.at + vec3f(0.0, 0.0, e)) * f) - a); n = normalize(n - (g3 - n * dot(g3, n)) * near * select(0.45, 0.22, more == 2)); if (more == 2) { c *= 1.0 - 0.10 * near * (a - 0.5); } }
  }
  return Surface(vec4f(sqrt(clamp(c, vec3f(0.0), vec3f(1.0))), encodeSurface(rough, g)), vec4f(octEncode(n), (v.now.xy / v.now.w - v.was.xy / v.was.w) * 0.5));
}`;
export const GLASS = SKY_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) n: vec3f };
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f) -> Out { let M = matrices[i]; let w = M[0].xyz * pos.x + M[1].xyz * pos.y + M[2].xyz * pos.z + M[3].xyz; let c = F.drawVP * vec4f(w, 1.0); return Out(vec4f(c.x, -c.y, (c.z + c.w) * 0.5, c.w), w, nrm.xyz); }
@fragment fn fs(v: Out) -> @location(0) vec4f {
  if (v.clip.z > textureLoad(gDepth, vec2i(v.clip.xy), 0)) { discard; } let d = normalize(v.at - F.eye.xyz); let n = normalize(v.n); let k = 1.0 - abs(dot(d, n)); let r = reflect(d, n * -sign(dot(d, n)));
  return vec4f(mix(F.horizon.rgb, F.zenith.rgb, max(r.y, 0.0)) * 0.7, 0.05 + 0.7 * k * k * k * k * k);
}`;
