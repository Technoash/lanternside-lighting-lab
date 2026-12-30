// The town drawn into the surface buffer: render/surface.ts's two patches, written out.
// A mesh's matrix comes from one long table; the last row of its first column, which a
// matrix never needs, holds the number of its material.
import { TROD_WGSL } from "./tracks.wgsl.js";
import { COUNTRY_WGSL, FAR_LAND } from "./country.wgsl.js";
import { CUT_POSED, WEAVE_WGSL } from "../../clothes/weave.wgsl.js";
import { FABRIC_WGSL } from "./fabric.wgsl.js";
import { FOLK_ROWS, FOLK_USE, FOLK_WGSL } from "./folk.wgsl.js";
import { CAR_SIDE, CAR_TOP, CAR_USE, CAR_WGSL } from "./car.wgsl.js";
import { CRAFT_GLASS_FS, CRAFT_GLASS_VS, CRAFT_USE, CRAFT_WGSL, FILM_WGSL } from "./craft.wgsl.js";
import { GLYPHS_WGSL } from "./glyphs.js";
import { BOAT, BOAT_USE, BOAT_WGSL } from "./boat.wgsl.js";
import { GROWTH_WGSL, GUST_WGSL, LAWN } from "./grass.wgsl.js";
import { HOLE, LEAFY, LETTERS, SEA, STREET_ROUGH, WEAR_WGSL, WORN } from "./surfaces.wgsl.js";
import { EMISSION_WGSL, IN_LENS_WGSL, PROBES_WGSL, RAYS_WGSL, SKY_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
import { seaLook } from "./sea.wgsl.js";
import { WET_WGSL } from "./rain.wgsl.js";
import { CABIN_USE, CABIN_WGSL } from "./cabin.wgsl.js";
import { STEEL_USE, STEEL_WGSL } from "../../arms/steel.wgsl.js";
import { GEAR, GEAR_MOVED, GEAR_POSED, GEAR_WGSL, CUT_WGSL, UNIFORM_FIRST, UNIFORM_LAST } from "../../police/gear.wgsl.js";
import { MOTOR_PAINT } from "../../police/police.wgsl.js";
export const MATERIAL_FLOATS = 16;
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
    let fibre = smooth2(round * 13.0 + r * 1.3) * 0.6 + smooth2(round * 31.0 - r * 2.0) * 0.4; let tone = select(select(vec3f(0.120, 0.056, 0.022), vec3f(0.072, 0.092, 0.080), who == 1u), F.folk[who * ${FOLK_ROWS}u + 1u].rgb, F.folk[who * ${FOLK_ROWS}u].w > 0.5);
    var iris = tone * (0.45 + 1.25 * fibre) * mix(1.35, 0.95, r) + select(vec3f(0.05, 0.026, 0.008), tone * vec3f(0.42, 0.40, 0.30), F.folk[who * ${FOLK_ROWS}u].w > 0.5) * exp(-pow((r - look.z - 0.14) / 0.10, 2.0)); iris *= 1.0 - 0.80 * smoothstep(0.76, 1.02, r); // Light crossing the lens gathers on the far side.
    iris *= 1.0 + 1.6 * saturate(-dot(round, sun.xy)) * saturate(sun.z + 0.3) * smoothstep(0.35, 0.8, r); iris = mix(vec3f(0.002), iris, smoothstep(look.z - 0.05, look.z + 0.04, r));
    let side = smoothstep(0.45, 0.95, abs(q.x)); let w1 = P.xy * 7.0 + vec2f(smooth2(P.xy * 11.0), smooth2(P.yx * 11.0 + 5.0)) * 1.6; let vein = (1.0 - smoothstep(0.0, 0.055, abs(smooth2(w1) - 0.5))) * smoothstep(0.35, 0.8, length(q.xy)) * 0.5;
    var ball = mix(vec3f(0.52, 0.475, 0.45), vec3f(0.44, 0.27, 0.23), side * 0.65); ball = mix(ball, vec3f(0.40, 0.12, 0.09), vein); { /* The whites of deep-skinned people are a little darker and warmer. */ let k = F.folk[who * ${FOLK_ROWS}u].w * smoothstep(0.35, 0.9, F.folk[who * ${FOLK_ROWS}u + 1u].w); ball *= mix(vec3f(1.0), vec3f(0.74, 0.69, 0.62), k); } c = mix(iris, ball, white);
    // The upper lid and its lashes shade what is under them.
    c *= mix(0.42, 1.0, smoothstep(0.46, 0.10, q.y + look.y * 0.9 + 0.20 * F.face[who * 6u].x)) * mix(0.75, 1.0, smoothstep(1.0, 0.6, abs(q.x)));
  }`;
/** Rain on a car: drops on its skin, that run down its sides and are pushed back over it as it goes. m.more.x is how far. */
const CAR_WET = /* wgsl */ `if (((more >= ${CAR_SIDE} && more <= ${CAR_TOP}) || ((more == ${BOAT} || more == ${MOTOR_PAINT}) && rough < 0.3)) && F.air.x > 0.0) {
    let px = fine * 0.5; let fast = smoothstep(2.0, 12.0, v.fast); let wet = F.air.x * mix(reached(v.at, 2.0), 1.0, smoothstep(0.3, 2.0, v.fast)); let B = abs(normalize(v.ownN)); let M = matrices[v.mine]; let X = normalize(M[0].xyz); let Y = normalize(M[1].xyz); let Z = normalize(M[2].xyz); let lies = B.y > max(B.x, B.z); let beside = B.x > B.z;
    let q = select(select(v.own.xy, v.own.zy, beside), vec2f(v.own.x, -v.own.z), lies); let T = select(X, Z, !lies && beside); let U = select(Y, -Z, lies);
    var d = beads(q, px, wet * (1.0 - 0.5 * fast)); let r = select(runs(q, px, wet * smoothstep(0.0, 0.25, F.rain.x), F.air.w * 0.045), runs(q, px, wet * fast * 1.5, m.more.x), lies); if (r.z > d.z) { d = r; }
    // Where the skin turns from one way of laying them out to the other, they would be cut in half.
    let on = d.z * smoothstep(0.0, 0.10, abs(B.y - max(B.x, B.z))) * select(smoothstep(0.0, 0.10, abs(B.x - B.z)), 1.0, lies); let L = T * d.x + U * d.y; n = normalize(n + L * on * 0.8);
    // Each is a little lens, and shows the world upside down: the side away from the light is the bright one.
    let foot = select(-L.y, dot(L, normalize(vec3f(v.at.x - F.eye.x, 0.0, v.at.z - F.eye.z))), lies); c = mix(c, c * (0.85 + 0.55 * foot) + 0.10 * saturate(foot) * saturate(foot), on);
    // Too small to see one by one, they still dull the shine.
    if (rough < 0.4) { rough = mix(mix(rough, max(rough, 0.16), wet * 0.7 * smoothstep(0.002, 0.007, px)), 0.04, on); }
  }`;
/** Rain on a window that is not seen through: it darkens the top of each drop and lights its foot, as a drop shows the world upside down. */
const PANE_WET = /* wgsl */ `if (kind == 3 && F.air.x > 0.0 && size < 0.024) {
    let px = size * 0.5; let wide = abs(n.x) > abs(n.z); let wet = F.air.x * reached(v.at + n * 0.6, 0.3); let q = vec2f(select(v.at.x, v.at.z, wide), v.at.y); var d = beads(q, px, wet * 0.8); let r = runs(q, px, wet * smoothstep(0.0, 0.25, F.rain.x), F.air.w * 0.04); if (r.z > d.z) { d = r; }
    let L = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), wide) * d.x + vec3f(0.0, d.y, 0.0); n = normalize(n + L * d.z * 0.8); c *= mix(1.0, 0.80 - 0.35 * d.y - 0.25 * dot(d.xy, d.xy), d.z);
  }`;
/** Somebody rained on: cloth soaks from the shoulders down and goes darker and deeper in colour. Its shine is in AIR (extras.wgsl.ts). */
const SOAKED = /* wgsl */ `if (F.rain.z + F.rain.w > 0.0 && (more == 2 || more == 3 || more >= 10)) {
    let a = (F.head[0] * vec4f(0.0, 1.6, 0.0, 1.0)).xyz - v.world; let b = (F.head[1] * vec4f(0.0, 1.6, 0.0, 1.0)).xyz - v.world; let damp = select(F.rain.z, F.rain.w, dot(b, b) < dot(a, a));
    let w = smoothstep(0.0, 0.45, damp * 2.4 - max(0.0, 1.42 - v.at.y) - 0.30 * smooth3(v.at * 13.0)); if (more == 2) { c *= 1.0 - 0.07 * w; } else { c = pow(c, vec3f(1.0 + 0.22 * w)) * (1.0 - 0.30 * w); }
  }`;
export const worldWgsl = (o: { leaf: boolean; detail: boolean; moves: boolean; both?: boolean; posed?: boolean; /** Cloth that knows where it lies on the cutter's paper (clothes/). */ cut?: boolean; over?: boolean; /** Which layer of a hedge's leaves this is, out from its shape. */ shell?: number }): string => SURFACE_WGSL + EMISSION_WGSL + /* wgsl */ `
struct Material { colour: vec4f, glow: vec4f, more: vec4f, car: vec4f }; // rgb, roughness; what it gives off, class; detail layer, repeats a metre, what rain or closeness does to it (1 wets, 2 skin, 3 cloth)
${NOISE_WGSL}${o.detail ? seaLook("repeated") + TROD_WGSL : ""}
fn hash3(p: vec3f) -> f32 { return hash2(p.xy + p.z * vec2f(37.0, 17.0)); }
fn smooth3(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let a = mix(mix(hash3(i), hash3(i + vec3f(1.0, 0.0, 0.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 0.0)), hash3(i + vec3f(1.0, 1.0, 0.0)), u.x), u.y); let b = mix(mix(hash3(i + vec3f(0.0, 0.0, 1.0)), hash3(i + vec3f(1.0, 0.0, 1.0)), u.x), mix(hash3(i + vec3f(0.0, 1.0, 1.0)), hash3(i + vec3f(1.0)), u.x), u.y); return mix(a, b, u.z); }
struct Out { @builtin(position) clip: vec4f, @location(0) tint: vec3f, @location(1) at: vec3f, @location(2) n: vec3f, @location(3) now: vec4f, @location(4) was: vec4f, @location(5) @interpolate(flat) material: u32${o.leaf ? ", @location(6) leaf: vec2f" : ""}${o.posed ? ", @location(6) world: vec3f, @location(7) rim: f32, @location(8) @interpolate(flat) who: u32" : ""}${o.cut ? ", @location(9) paper: vec2f, @location(10) edge: vec4f, @location(11) @interpolate(flat) kind: vec4f" : ""}${o.moves && o.cut ? ", @location(6) own: vec3f" : o.moves ? ", @location(6) own: vec3f, @location(7) ownN: vec3f, @location(8) @interpolate(flat) mine: u32, @location(9) @interpolate(flat) fast: f32, @location(10) @interpolate(flat) sort: f32" : ""} };
${o.posed ? FOLK_WGSL + FABRIC_WGSL + STEEL_WGSL + GEAR_WGSL + CUT_WGSL + (o.cut ? WEAVE_WGSL : "") : o.cut ? FABRIC_WGSL + STEEL_WGSL + GEAR_WGSL + CUT_WGSL + WEAVE_WGSL : ""}${o.detail ? GROWTH_WGSL + COUNTRY_WGSL : ""}
const SHELL = ${(o.shell ?? 0).toFixed(1)};
${o.posed ? "" : WEAR_WGSL + WET_WGSL}
${o.moves && !o.cut ? GLYPHS_WGSL + CAR_WGSL + STEEL_WGSL + GEAR_WGSL + CRAFT_WGSL + BOAT_WGSL + CABIN_WGSL : ""}
${o.leaf ? GUST_WGSL : ""}
/** Leaves in the wind: a crown leans over with the same gusts that cross the grass, its sprays nod a little out of step, and every leaf trembles. The rays' leaves stay still, so none goes further than they allow for. */
${o.leaf ? `fn swing(at: vec3f, l: vec2f, t: f32) -> vec3f { let blow = length(F.wind.xz); let d = F.wind.xz / max(blow, 0.01); let g = gustAt(at.xz, t); let ph = dot(at, vec3f(1.9, 1.3, 1.7)); let nod = sin(t * (1.5 + 0.3 * blow) + ph); let push = min(0.07, (0.008 + 0.06 * g * g) * (0.35 + blow * 0.62)); let shake = min(0.012, 0.0035 * blow) * (0.4 + g); return vec3f(d.x, -0.18, d.y) * push * (0.75 + 0.35 * nod) + vec3f(sin(t * 5.1 + ph * 3.0 + l.x * 9.0), sin(t * 4.3 + l.y * 9.0 + ph), sin(t * 4.7 + l.y * 7.0 - ph)) * shake; }` : ""}
/** Heads of the street turn on the neck and nod: M[1].w says how far, round in whole thousandths and down as what is left over a half, M[2].w where, its height in whole millimetres and how far forward, plus a half, behind the point (town/crowd.ts). */
${o.moves ? `fn nod(M: mat4x4f, p: vec3f, at: vec3f) -> vec3f { let a = M[1].w; if (a == 0.0) { return p; } let y = floor(M[2].w) * 0.001; let on = smoothstep(y - 0.07, y + 0.015, at.y); let k = floor(a) * 0.001 * on; let d = (fract(a) - 0.5) * on; let c = cos(k); let s = sin(k); let e = cos(d); let f = sin(d); let q = vec3f(p.x, e * p.y - f * p.z, f * p.y + e * p.z); return vec3f(c * q.x + s * q.z, q.y, c * q.z - s * q.x); }
fn nodded(M: mat4x4f, p: vec3f) -> vec3f { let z = vec3f(0.0, floor(M[2].w) * 0.001, fract(M[2].w) - 0.5); return nod(M, p - z, p) + z; }` : ""}
fn placed(M: mat4x4f, p: vec3f) -> vec3f { return M[0].xyz * p.x + M[1].xyz * p.y + M[2].xyz * p.z + M[3].xyz; }
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f, @location(2) tint: vec4f${o.leaf ? ", @location(3) leaf: vec2f" : ""}${o.posed ? ", @location(3) before: vec3f, @location(4) own: vec3f" : o.cut ? ", @location(3) own: vec3f" : ""}${o.cut ? ", @location(5) paper: vec2f, @location(6) edge: vec4f, @location(7) kind: vec4f" : ""}) -> Out {
  let M = matrices[i]; ${o.moves ? "let nrm_ = nod(M, nrm.xyz, pos.xyz);" : ""} var v: Out; var w = ${o.posed ? "pos.xyz" : o.moves ? "placed(M, select(pos.xyz, nodded(M, pos.xyz), M[1].w != 0.0))" : "placed(M, pos.xyz)"}; var sway = vec3f(0.0); var swayed = vec3f(0.0); ${o.leaf ? `{ if (i32(materials[u32(M[0].w)].more.z) != ${LETTERS} /* cut out like leaves, but painted on a board */) { sway = swing(w, leaf, F.air.w); swayed = swing(w, leaf, F.air.w - F.clock.x); w += sway; } }` : ""} ${o.detail && !o.moves && !o.leaf && !o.posed ? "if (i32(materials[u32(M[0].w)].more.z) == 19) { let far = materials[u32(M[0].w)].car.x * mix(0.45, 1.0, smoothstep(15.0, 90.0, F.eye.y)) /* from a street little of it shows */; w = M[3].xyz + (w - M[3].xyz) * (1.0 - smoothstep(far * 0.72, far * 0.97, distance(M[3].xyz, F.eye.xyz))); }" : ""} v.at = ${o.posed ? "own" : "w"}; v.n = ${o.posed ? "nrm.xyz" : ["x", "y", "z"].map((c, k) => `normalize(M[${k}].xyz) * nrm${o.moves ? "_" : ""}.${c}`).join(" + ")}; ${/* All of it or none: a corner dropped alone would drag its triangle across the picture. */ o.shell ? "w += normalize(v.n) * SHELL * 0.008; if (length(M[0].xyz) < 12.0 && distance(M[3].xyz, F.eye.xyz) > 40.0) { v.clip = vec4f(0.0, 0.0, -1.0, 1.0); return v; }" : ""} v.tint = tint.rgb; v.material = u32(M[0].w);
  let c = F.drawVP * vec4f(w, 1.0); v.clip = vec4f(c.x, -c.y, F.lens.x${/* painted on what is under it */ o.over ? " * 1.0008" : ""}, c.w);
  v.now = F.stillVP * vec4f(w, 1.0); v.was = F.prevVP * vec4f(${o.moves ? "placed(matrices[i + 1u], select(pos.xyz, nodded(matrices[i + 1u], pos.xyz), matrices[i + 1u][1].w != 0.0))" : o.posed ? "before" : o.leaf ? "w - sway + swayed" : "w"}, 1.0); ${o.leaf ? "v.leaf = leaf;" : ""}${o.moves && o.cut ? "v.own = own;" : o.moves ? "v.own = pos.xyz; v.ownN = nrm.xyz; v.mine = i; v.sort = tint.a * 255.0; v.fast = distance(M[3].xyz, matrices[i + 1u][3].xyz) / max(F.clock.x, 0.001);" : ""}${o.posed ? "v.world = w; v.rim = tint.a * 0.064; v.who = u32(M[1].w);" : ""}${o.cut ? "v.paper = paper; v.edge = edge; v.kind = kind;" : ""} return v;
}
struct Surface { @location(0) colour: vec4f, @location(1) motion: vec4f };
@fragment fn fs(v: Out${o.leaf || o.both ? ", @builtin(front_facing) front: bool" : ""}) -> Surface {
  ${o.leaf ? `let sprig = textureSampleBias(leafMap, repeated, v.leaf, F.lens.w * 0.5); let hole = select(${HOLE}, 0.5, i32(materials[v.material].more.z) == ${LETTERS}); let cut = select(sprig.a, textureSampleBias(letters, repeated, v.leaf, F.lens.w).a, i32(materials[v.material].more.z) == ${LETTERS}); if (cut < hole) { discard; }` : ""}
  ${o.posed ? "let Wx = dpdx(v.world); let Wy = dpdy(v.world); let Rx = dpdx(v.at); let Ry = dpdy(v.at);" : o.cut ? "let Wx = dpdx(v.at); let Wy = dpdy(v.at); let Rx = dpdx(v.own); let Ry = dpdy(v.own);" : ""}
  let size = length(fwidth(v.at)); let m = materials[v.material]; let kind = i32(m.glow.w); var c = m.colour.rgb; var e = m.glow.rgb; if (kind == 2) { e = glowRadiance(v.tint.r, v.tint.b); if (lampCode(v.tint.b) >= 0) { e *= v.tint.g; /* paper is brighter by its bulb */ } } else if (kind == 3) { e = paneRadiance(v.tint.r, v.tint.g); } else { c *= v.tint * v.tint; }
  ${o.detail ? "let a = abs(v.n); let at = select(select(v.at.xy, v.at.zy, a.x > a.z), v.at.xz, a.y > a.x && a.y > a.z) * m.more.y; let gx = dpdx(at) * exp2(F.lens.w); let gy = dpdy(at) * exp2(F.lens.w); let grain = textureSampleBias(details, rich, at, i32(m.more.x), F.lens.w); c *= grain.rgb * 2.0;" : ""}
  var rough_ = m.colour.a; let more = i32(m.more.z); ${o.moves && !o.cut ? CAR_USE + CRAFT_USE + BOAT_USE : ""}
  var soaked_ = false; let g = max(e.r, max(e.g, e.b)); if (g > 0.004) { c = e / g; } var n = normalize(v.n)${o.leaf || o.both ? " * select(-1.0, 1.0, front)" : ""}; var rough = rough_; var metal = false; var g_ = g; ${o.moves && !o.cut ? `n = normalize(n + vec3f(0.0, dent * 0.4, 0.0) + carve); ${STEEL_USE} ${GEAR_MOVED} ${CABIN_USE}` : ""}
  ${o.detail ? LAWN + FAR_LAND : ""}
  ${o.detail ? WORN : ""}
  // Where the town stands by the sea at nought: grass gives way to sand as the ground comes down to it, and what the waves reach is dark.
  ${o.detail ? "if (F.rain.y > 0.5 && more != " + BOAT + " /* a boat's floor lies below the sea, and is no beach */ && v.at.y < 2.0 && v.n.y > 0.5) { let q = v.at.xz; if (more == 5 || more == 9) { let bare = 1.0 - smoothstep(0.80, 1.15, v.at.y + (smooth2(q * 0.7) - 0.5) * 0.7); c = mix(c, vec3f(0.33, 0.275, 0.19) * (0.70 + 0.35 * smooth2(q * 8.0) + 0.15 * smooth2(q * 41.0)), bare); } if (more != 1) { /* Grains, and the little hollows wind and feet leave. */ let fine = saturate(1.4 - size * 55.0); let e = 0.02; let dents = saturate(1.4 - size * 9.0); let h0 = smooth2(q * 5.3) * 0.6 + smooth2(q * 13.0) * 0.4; let hx = smooth2((q + vec2f(e, 0.0)) * 5.3) * 0.6 + smooth2((q + vec2f(e, 0.0)) * 13.0) * 0.4; let hy = smooth2((q + vec2f(0.0, e)) * 5.3) * 0.6 + smooth2((q + vec2f(0.0, e)) * 13.0) * 0.4; n = normalize(n - vec3f(hx - h0, 0.0, hy - h0) / e * 0.045 * dents); c *= mix(1.0, 0.90 + 0.2 * h0, dents) * mix(1.0, 0.74 + 0.30 * smooth2(q * 130.0) + 0.22 * hash2(floor(q * 340.0)), fine); } var damp = 1.0 - smoothstep(0.16, 0.34, v.at.y + (smooth2(q * 0.5 + F.air.w * 0.03) - 0.5) * 0.16); if (F.sea.y > 0.5) { /* As far up as the last waves came, drying since. */ let left = waterAt(q, 0.0).shore.y; damp = smoothstep(0.02, 0.5, left); rough = mix(rough, 0.19, smoothstep(0.72, 0.97, left)); } c *= mix(1.0, 0.58, damp); rough = mix(rough, min(rough, 0.45), damp); }" : ""}
  // Prints: a hollow with a rim in what is loose, blades laid over on a lawn, and water off a wet sole on what is hard.
  ${o.detail ? `if (v.n.y > 0.5) { let T = trodAt(v.at); if (T.x + T.y + T.z > 0.004) { if (more == 5 || more == 9) { c *= 1.0 - 0.60 * smoothstep(0.0, 0.8, T.x); } else { let e = max(0.006, size); let Tx = trodAt(v.at + vec3f(e, 0.0, 0.0)); let Tz = trodAt(v.at + vec3f(0.0, 0.0, e)); let h = T.y * 0.35 - T.x; n = normalize(n - vec3f(Tx.y * 0.35 - Tx.x - h, 0.0, Tz.y * 0.35 - Tz.x - h) * 0.05 / e); c *= (1.0 - 0.38 * smoothstep(0.0, 0.8, T.x)) * (1.0 + 0.16 * T.y) * mix(1.0, 0.62, T.z); rough = mix(rough, min(rough, 0.32), T.z); } } }` : ""}
  ${o.leaf ? `if (more == ${LEAFY}) { c *= sprig.rgb * 1.45 * mix(vec3f(1.0), vec3f(0.50, 0.66, 0.46), smoothstep(0.92, 1.12, c.g / max(c.r, 1e-3))); /* green ones as deep as the hedge or crown they stand out from; blossom and autumn as they are */ c *= mix(vec3f(0.82, 0.9, 0.7), vec3f(1.18, 1.1, 1.0), smooth2(v.at.xz * 0.9 + v.at.y)); }` : ""}
  ${o.detail || o.leaf || o.posed || o.cut ? "" : SEA}
  // Rain: ground darkens and shines; water lies flat where the ground dips, and mirrors. Only what faces up.
  ${o.cut ? "" : o.moves ? CAR_WET : o.detail || o.leaf || o.posed ? "" : PANE_WET}
  ${o.posed ? "" : `let wet = select(0.0, F.air.x * under(v.at), more == 1 && F.air.x > 0.0 && n.y > 0.9);
  if (wet > 0.0) {
    soaked_ = wet > 0.25; let q = v.at.xz; let dip = smooth2(q * 0.42) * 0.6 + smooth2(q * 1.3 + 7.0) * 0.28 + smooth2(q * 5.1) * 0.12; let near_ = 1.0 - smoothstep(0.006, 0.03, size); /* The road is rough under it: pools have ragged edges, with stones standing out of them. */ let pool = smoothstep(0.54, 0.66, dip + (smooth2(q * 27.0) * 0.55 + smooth2(q * 61.0 + 5.0) * 0.45 - 0.5) * 0.17 * near_ + (smooth2(q * 6.3 + 3.0) - 0.5) * 0.05) * wet; let mid = dot(c, vec3f(0.33)); c *= mix(1.0, mix(0.50, 0.36, saturate(1.0 - abs(sqrt(mid) - 0.5) * 2.2)) - 0.08 * pool, wet);
    /* Between the pools a thin film runs over the stones, in long ragged threads the way the ground falls. Close to, each stone is a slope of its own and throws a lamp somewhere else: that is what breaks a streak into sparks. Farther off they are smaller than a pixel, and are roughness again. Where no film lies the stones are only damp: dark, with hardly a shine, but for a long way off, where what is seen is their wet tops. */ let runs_ = smoothstep(0.50, 0.72, smooth2(q * vec2f(3.1, 0.55) + smooth2(q * 0.8) * 1.6) * 0.65 + smooth2(q * vec2f(11.0, 2.3)) * 0.35) * (1.0 - pool); let stones = (1.0 - smoothstep(0.0025, 0.010, size)) * (1.0 - pool) * (1.0 - 0.55 * runs_) * wet;
    rough = mix(rough, mix(mix(mix(0.32, 0.20, smoothstep(0.004, 0.022, size)), 0.10, max(runs_, 0.75 * smoothstep(0.49, 0.55, dip))), 0.025, pool), wet); { /* The film is torn all over: where a hand's breadth of road stands clear of it, that is only damp, and the sheen of a lamp is broken there. */ let torn = smoothstep(0.44, 0.60, smooth2(q * 3.7 + 11.0) * 0.55 + smooth2(q * 9.3) * 0.45) * (1.0 - pool) * (1.0 - 0.6 * runs_) * (1.0 - smoothstep(0.05, 0.12, size)) * wet; rough = mix(rough, max(rough, 0.42), torn * 0.85); } if (stones > 0.01) { let e = max(0.002, size); let h = smooth2(q * 83.0) * 0.6 + smooth2(q * 191.0) * 0.28; let hx = smooth2((q + vec2f(e, 0.0)) * 83.0) * 0.6 + smooth2((q + vec2f(e, 0.0)) * 191.0) * 0.28; let hz = smooth2((q + vec2f(0.0, e)) * 83.0) * 0.6 + smooth2((q + vec2f(0.0, e)) * 191.0) * 0.28; n = normalize(n - vec3f(hx - h, 0.0, hz - h) / e * 0.0046 * stones); } { /* A road is never flat either: over a hand's breadth it leans a little this way and that, and a lamp lies on it in broken pieces. */ let far_ = 1.0 - smoothstep(0.012, 0.045, size); if (far_ > 0.0) { let e = max(0.010, size); let h = smooth2(q * 11.0) * 0.7 + smooth2(q * 29.0) * 0.3; let hx = smooth2((q + vec2f(e, 0.0)) * 11.0) * 0.7 + smooth2((q + vec2f(e, 0.0)) * 29.0) * 0.3; let hz = smooth2((q + vec2f(0.0, e)) * 11.0) * 0.7 + smooth2((q + vec2f(0.0, e)) * 29.0) * 0.3; n = normalize(n - vec3f(hx - h, 0.0, hz - h) / e * 0.0042 * far_ * wet); } } n = normalize(mix(n, vec3f(0.0, 1.0, 0.0), pool * 0.72)); if (near_ > 0.0) { /* And air is never still: a pool shivers a little. */ let s = q * 9.0 + vec2f(F.air.w * 0.25, 0.0); let a = smooth2(s); n = normalize(n + vec3f(smooth2(s + vec2f(0.25, 0.0)) - a, 0.0, smooth2(s + vec2f(0.0, 0.25)) - a) * 0.05 * near_ * pool); } ${o.detail ? "{ let o = rings(q, F.air.w, size) * mix(0.10, 0.34, pool); n = normalize(n + vec3f(o.x, 0.0, o.y)); }" : ""}
  }`}
  // Close up: pores and fine creases, or a weave, fading out before they are smaller than a pixel.
  ${o.posed ? EYE : ""}
  ${o.cut ? (o.posed ? CUT_POSED : CUT_POSED.replaceAll("v.at", "v.own").replaceAll("v.edge", "vec4f(1.0, 1.0, 1.0, 0.5)").replaceAll("v.kind.x", "0.0") /* people in the street, a hand between corners: how far a seam is cannot be read off those */) : o.posed ? `var stands = 0.0; ${FOLK_USE} ${GEAR_POSED} let sewn_ = more >= ${UNIFORM_FIRST} && more <= ${UNIFORM_LAST}; if (sewn_) { let f = uniformed(more, v.at, normalize(cross(Rx, Ry) + vec3f(1e-12)), v.rim, max(size * 0.7, 1e-5), c); c = f.rgb; stands = f.a; } else if (more >= 10 && more != ${GEAR}) { let f = fabric(more, v.at, normalize(cross(Rx, Ry) + vec3f(1e-12)), v.rim, max(size * 0.7, 1e-5), c); c = f.rgb; stands = f.a; } let hx = dpdx(stands); let hy = dpdy(stands);
  if ((more >= 10 && more != ${GEAR}) || made) { let r1 = cross(Wy, n); let r2 = cross(n, Wx); let det = dot(Wx, r1); let lean = (hx * r1 + hy * r2) * sign(det) / max(abs(det), 1e-14); n = normalize(n - lean * min(1.0, 0.8 / max(length(lean), 1e-6))); }` : ""}
  ${o.posed ? SOAKED : ""}
  // Between the teeth, and where the gums start, a mouth is warm and dim, not black.
  ${o.posed ? `if (abs(rough_ - 0.2) < 0.004) { c = max(c, vec3f(0.24, 0.115, 0.105)); let m_ = F.folk[v.who * ${FOLK_ROWS}u + 8u]; /* The cheeks shade the teeth toward the corners of a mouth: no ray knows that, and a lit one there is a white splinter. */ if (abs(v.at.y - m_.y) < 0.03) { let side_ = abs(v.at.x - m_.x) / max(m_.w, 0.01); c *= 0.86 * mix(1.0, 0.13, smoothstep(0.22, 0.68, side_)); } }` : ""}
  if (more == 2 || more == 3) {
    let near = 1.0 - smoothstep(0.0004, 0.0016, size); if (near > 0.0) { let f = select(900.0, 1400.0, more == 2); let e = 0.0005; let a = smooth3(v.at * f); let g3 = vec3f(smooth3((v.at + vec3f(e, 0.0, 0.0)) * f) - a, smooth3((v.at + vec3f(0.0, e, 0.0)) * f) - a, smooth3((v.at + vec3f(0.0, 0.0, e)) * f) - a); n = normalize(n - (g3 - n * dot(g3, n)) * near * select(0.45, 0.22, more == 2)); if (more == 2) { c *= 1.0 - 0.10 * near * (a - 0.5); } }
  }
  // Some roughnesses are names (skin, cloth, leaves, water): whatever drifts past one, wetting or drying, must not be taken for it.
  if (more < 2 || more == 5 || more == 9${o.moves && !o.cut ? " || more >= 20" : o.posed ? ` || more == ${GEAR}` : ""}) { for (var i = 0; i < 6; i++) { let named = array<f32, 6>(0.531, 0.98, 0.8665, 0.0572, 0.4575, ${STREET_ROUGH})[i]; if (abs(rough - named) < 0.009 && (i < 5 || abs(rough_ - named) > 0.0005)) { rough = named + select(0.0125, -0.0125, i == 1); } } }
  return Surface(vec4f(sqrt(clamp(c, vec3f(0.0), vec3f(1.0))), encodeSurface(rough, g_)), vec4f(octEncode(n) + vec2f(select(0.0, METAL, metal), select(0.0, WET, soaked_ && rough < 0.4 && n.y > 0.8)), (v.now.xy / v.now.w - v.was.xy / v.was.w) * 0.5));
}`;
export const GLASS = IN_LENS_WGSL + RAYS_WGSL(160) + "\n" + NOISE_WGSL + WET_WGSL + /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) n: vec3f, @location(2) own: vec3f, @location(3) @interpolate(flat) extra: vec4f };
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f) -> Out { let M = matrices[i]; let kind = i32(M[0].w); var w = M[0].xyz * pos.x + M[1].xyz * pos.y + M[2].xyz * pos.z + M[3].xyz; var n = normalize(M[0].xyz) * nrm.x + normalize(M[1].xyz) * nrm.y + normalize(M[2].xyz) * nrm.z; var own = vec3f(0.0); var extra = vec4f(0.0); ${CRAFT_GLASS_VS}
  let c = F.drawVP * vec4f(w, 1.0); return Out(vec4f(c.x, -c.y, F.lens.x, c.w), w, n, own, extra); }
/** What a pane that moves shows, looked for with a ray, or a car would drive down a street with nothing but sky in its windows. */
fn shownIn(P: vec3f, r: vec3f) -> vec4f { let h = trace(P, r, 220.0); if (!h.found) { return vec4f(0.0); } let Q = P + r * h.t + h.normal * 0.02; let film = pow(abs(dot(r, h.normal)), select(0.0, 8.0, h.kind == 0u && h.data == 8u)); /* A cockpit's screens wear a film that keeps their light from going up into the glass. */ return vec4f(emissionOf(h) * film + h.albedo * (probeLight(Q + h.normal * 0.25, h.normal, 0.667) + keyLight(Q, h.normal, vec2f(0.4, 0.3), 200.0)), 1.0); }
/** How much of what it shows covers what is behind it; k: how far from looked at squarely. */
fn shareOf(k: f32) -> f32 { return 0.05 + 0.7 * k * k * k * k * k; }
/** Looked straight through, as from the seat, it shows a twentieth, and that is asked for once for every four pixels, before the glass is drawn: a picture of half the width and height (a card works on
 *  whole groups of pixels, so leaving some of them out in place saves nothing). Kept with how far off the pane is, less than nought where the ray met only sky. */
@fragment fn ask(v: Out) -> @location(0) vec4f {
  let d = normalize(v.at - F.eye.xyz); let n = normalize(v.n); let at = vec2i(v.clip.xy) * 2; let end = vec2i(F.size.xy) - 1; var near = 1e9; for (var i = 0; i < 4; i++) { near = min(near, textureLoad(gDepth, min(at + vec2i(i & 1, i >> 1u), end), 0)); }
  if (v.extra.x < 0.5 || v.extra.x > 1.5 || v.clip.z < near || shareOf(1.0 - abs(dot(d, n))) > 0.13) { discard; } let N = n * -sign(dot(d, n)); let c = shownIn(v.at + N * 0.02, reflect(d, N)); return vec4f(c.rgb, select(-1.0, 1.0, c.w > 0.5) * (F.lens.x / v.clip.z));
}
/** That picture where this pane is the one in it, between its four nearest; w under nought where it is not. */
fn askedAt(p: vec2f, z: f32) -> vec4f {
  let q = p * 0.5 - 0.5; let i = vec2i(floor(q)); let f = fract(q); let end = vec2i(textureDimensions(asked)) - 1; var sum = vec3f(0.0); var met = 0.0; var all_ = 0.0;
  for (var k = 0; k < 4; k++) { let o = vec2i(k & 1, k >> 1u); let s = textureLoad(asked, clamp(i + o, vec2i(0), end), 0); if (abs(abs(s.w) - z) > 0.03 * z + 0.01) { continue; } let g = select(1.0 - f, f, o == vec2i(1)); let w = g.x * g.y + 1e-3; all_ += w; if (s.w > 0.0) { sum += s.rgb * w; met += w; } }
  if (all_ < 0.05) { return vec4f(0.0, 0.0, 0.0, -1.0); } return vec4f(sum / max(met, 1e-4), met / all_);
}
${FILM_WGSL}
@fragment fn fs(v: Out) -> @location(0) vec4f {
  let size = length(fwidth(v.at)); let hidden = (v.clip.z < textureLoad(gDepth, vec2i(v.clip.xy), 0) && !(v.extra.x > 2.5 && v.extra.w < 0.0)) || inLens(v.clip.xy / F.size.xy) != (F.optic[2].w > 0.5); let d = normalize(v.at - F.eye.xyz); let n = normalize(v.n); let k = 1.0 - abs(dot(d, n)); let N = n * -sign(dot(d, n)); let r = reflect(d, N); let share = shareOf(k);
  if (hidden) { discard; } ${CRAFT_GLASS_FS}
  var o = vec4f(skyRadiance(r) * 0.8, share); 
  if (v.extra.x > 0.5) { let P = v.at + N * 0.02; var c = vec4f(0.0, 0.0, 0.0, -1.0); if (share < 0.12) { c = askedAt(v.clip.xy, (F.lens.x / v.clip.z)); } if (c.w < 0.0) { c = shownIn(P, r); } o = vec4f(mix(o.rgb, c.rgb, c.w), share);
    // And the sun itself.
    let g = pow(max(dot(r, F.keyDir.xyz), 0.0), 5000.0); if (g > 0.002 && F.keyDir.y > 0.0) { let s = F.keyColour.rgb * g * 260.0 * o.a * transmitted(P, F.keyDir.xyz, 260.0) * cloudOver(P); let a = min(1.0, o.a + g * 0.6); o = vec4f((o.rgb * o.a + s) / a, a); } }
  // On an aircraft the drops keep their places on the glass, cloud leaves a mist of them, and the air drives them back.
  if (v.extra.x > 0.5) { let wet = max(v.extra.y, 0.0); if (wet > 0.0 && size < 0.02) { let px = size * 0.5; let lies = abs(n.y) > 0.75; let q = select(vec2f(v.own.z + v.own.x, v.own.y), vec2f(v.own.x, -v.own.z), lies); var w = beads(q, px, wet * 0.9); let run = runs(vec2f(v.own.x * 1.3 + v.own.y, v.own.z), px, wet, v.extra.z); if (run.z > w.z) { w = run; } if (w.z > 0.0) { let through = normalize(d - vec3f(w.x, w.y, w.x) * 0.55); let rim = smoothstep(0.5, 1.0, length(w.xy)); o = mix(o, vec4f(skyRadiance(through) * (0.75 - 0.35 * rim), 0.22 + 0.40 * rim), w.z); } } return o; }
  // Rain on whichever side of it is out of doors. A drop bends what is behind it upside down: its foot shows the sky, its top the ground, and its edge is dark.
  if (!hidden /* a card may work on after a discard */ && F.air.x > 0.0 && size < 0.024) {
    let px = size * 0.5; let lies = abs(n.y) > 0.8; let wide = abs(n.x) > abs(n.z); let one = reached(v.at + n * select(0.6, 0.0, lies), 0.3); let two = reached(v.at - n * select(0.6, 0.0, lies), 0.3); let wet = F.air.x * max(one, two); let q = select(vec2f(select(v.at.x, v.at.z, wide), v.at.y), v.at.xz, lies);
    var w = beads(q, px, wet * 0.8); if (!lies) { let run = runs(q, px, wet * smoothstep(0.0, 0.25, F.rain.x), F.air.w * 0.04); if (run.z > w.z) { w = run; } }
    if (w.z > 0.0) { let T = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), wide && !lies); let U = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), lies); let through = normalize(d - (T * w.x + U * w.y) * 0.9); let rim = smoothstep(0.5, 1.0, length(w.xy)); let L = probeLight(v.at + n * select(-0.5, 0.5, one >= two), through, 0.667); o = mix(o, vec4f(L * (1.0 - 0.5 * rim), 0.25 + 0.45 * rim), w.z); }
  }
  return o;
}`;
