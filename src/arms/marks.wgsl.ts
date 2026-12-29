// What a round leaves in what it hits, laid on the surface before any light falls on it: a hole with a slope to its sides and a rim is
// lit by the sun and the lamps like the wall round it. A square for each, cut to shape here; its kind and its own number come with its matrix.
import { SURFACE_WGSL } from "../engine/gpu/light.wgsl.js";
export const enum Mark { stone, metal, wood, glass, soil, scorch, plaster, cut }
export const markWgsl = (): string => SURFACE_WGSL + /* wgsl */ `
struct Material { colour: vec4f, glow: vec4f, more: vec4f, car: vec4f };
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) x: vec3f, @location(2) @interpolate(flat) y: vec3f, @location(3) @interpolate(flat) n: vec3f, @location(4) @interpolate(flat) kind: f32, @location(5) @interpolate(flat) s: f32 };
struct Two { @location(0) colour: vec4f, @location(1) turned: vec4f };
@vertex fn vs(@builtin(instance_index) i: u32, @location(0) pos: vec4f, @location(1) nrm: vec4f, @location(2) tint: vec4f) -> Out { let M = matrices[i]; let w = M[0].xyz * pos.x + M[1].xyz * pos.y + M[3].xyz; let c = F.drawVP * vec4f(w, 1.0); return Out(vec4f(c.x, -c.y, F.lens.x * 1.0008, c.w), pos.xy, normalize(M[0].xyz), normalize(M[1].xyz), M[2].xyz, M[1].w, M[2].w); }
fn h(p: vec2f) -> f32 { let q = fract(p * vec2f(0.1031, 0.1130)); let r = q + dot(q, q.yx + 33.33); return fract((r.x + r.y) * r.x); }
fn s2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2f(1.0, 0.0)), u.x), mix(h(i + vec2f(0.0, 1.0)), h(i + 1.0), u.x), u.y); }
/** How high the surface stands here, and what shows: x height, y the hole's dark, z how much fresh stuff, w how solid the mark is. */
fn shape(kind: i32, p: vec2f, s: f32) -> vec4f {
  let r = length(p); let a = atan2(p.y, p.x); let round = vec2f(cos(a), sin(a)); let rag = s2(round * 2.3 + s * 57.0) * 0.55 + s2(round * 6.1 + s * 23.0) * 0.30 + s2(p * 9.0 + s * 11.0) * 0.15;
  switch (kind) {
    case 1: { let hole = 0.20 + 0.03 * rag; let rim = exp(-pow((r - hole - 0.05) / 0.055, 2.0)); let bare = 1.0 - smoothstep(0.30 + 0.34 * rag, 0.40 + 0.34 * rag, r); return vec4f(rim * 0.55 - (1.0 - smoothstep(hole - 0.05, hole + 0.03, r)) * 1.2 + exp(-r * r * 5.0) * -0.5, 1.0 - smoothstep(hole - 0.03, hole + 0.02, r), bare, max(bare, 1.0 - smoothstep(0.5, 0.95, r + rag * 0.2) ) ); }
    case 2: { let q = p * vec2f(1.0, 0.42); let l = length(q); let torn = s2(vec2f(p.x * 15.0 + s * 31.0, p.y * 1.7)); let hole = 0.15; let chip = 1.0 - smoothstep(0.20 + 0.32 * torn, 0.28 + 0.32 * torn, l * 1.25); return vec4f(-chip * 0.55 + torn * 0.35 * chip, 1.0 - smoothstep(hole - 0.02, hole + 0.03, length(p * vec2f(1.0, 0.8))), chip, chip); }
    case 3: { // Cracks away from the middle, and a few that go round between them.
      let k = 9.0 + floor(s * 6.0); let w = (a / 6.2831853 + 0.5) * k; let id = floor(w); let bend = (h(vec2f(id, s * 91.0)) - 0.5) * 0.5; let off = abs(fract(w + bend * r) - 0.5) * 6.2831853 / k * r; let len = 0.45 + 0.55 * h(vec2f(id + 3.0, s * 37.0)); let line = (1.0 - smoothstep(0.003, 0.011, off)) * step(r, len);
      let ring = floor(r * 5.0 + 0.5) / 5.0 * (0.9 + 0.12 * h(vec2f(id, 7.0))); let rings = (1.0 - smoothstep(0.004, 0.012, abs(r - ring))) * step(0.55, h(vec2f(id, ring * 41.0 + s))) * step(r, 0.72); let white = 1.0 - smoothstep(0.08 + 0.09 * rag, 0.13 + 0.12 * rag, r); let hole = 1.0 - smoothstep(0.045, 0.06, r); return vec4f(0.0, hole, 1.0, saturate(max(max(line, rings) * 0.75, white * 0.9))); }
    case 4: { let d = 1.0 - smoothstep(0.25 + 0.45 * rag, 0.55 + 0.5 * rag, r); return vec4f(-exp(-r * r * 7.0) * 1.0 + rag * 0.35 * d, 1.0 - smoothstep(0.10, 0.24, r), s2(p * 13.0 + s * 7.0), d * 0.92); }
    case 5: { let ray = s2(round * 7.0 + s * 41.0); let soot = saturate(1.15 - r * (1.15 + 0.7 * ray) - 0.3 * s2(p * 5.0 + s)); return vec4f(-exp(-r * r * 26.0) * 0.8, soot, 0.0, soot * 0.9); }
    case 7: { let along = abs(p.x); let w = 0.045 * (1.0 - along * along) * (0.7 + 0.6 * rag); let d = 1.0 - smoothstep(w * 0.6, w * 1.4, abs(p.y + 0.05 * sin(p.x * 3.0 + s * 9.0))); return vec4f(-d * 0.6, d * 0.75, 0.0, d * step(along, 1.0)); }
    default: { let big = select(0.34, 0.50, kind == 6); let pit = 1.0 - smoothstep(big * (0.55 + 0.75 * rag), big * (0.75 + 0.95 * rag), r); let hole = 1.0 - smoothstep(0.09, 0.19, r + rag * 0.05); let dust = (1.0 - smoothstep(0.35, 0.98, r + 0.3 * rag)) * 0.42; return vec4f(-pit * (0.45 + 0.75 * (1.0 - smoothstep(0.0, big, r))) + s2(p * 8.0 + s * 13.0) * 0.28 * pit, hole, pit, max(pit, dust)); }
  }
}
@fragment fn fs(v: Out) -> Two {
  let kind = i32(v.kind + 0.5); let q = shape(kind, v.uv, v.s); let a = q.w * (1.0 - smoothstep(0.94, 1.0, length(v.uv))); if (a < 0.01) { discard; } let e = 0.035; let hx = shape(kind, v.uv + vec2f(e, 0.0), v.s).x - q.x; let hy = shape(kind, v.uv + vec2f(0.0, e), v.s).x - q.x; let n = normalize(v.n - (v.x * hx + v.y * hy) / e * 0.40); let fine = s2(v.uv * 21.0 + v.s * 9.0);
  var c = vec3f(0.52, 0.50, 0.47); var deep = vec3f(0.035);
  switch (kind) { case 1: { c = mix(vec3f(0.10, 0.095, 0.09), vec3f(0.46, 0.455, 0.44), q.z * (0.6 + 0.4 * fine)); deep = vec3f(0.006); } case 2: { c = vec3f(0.56, 0.38, 0.21) * (0.7 + 0.5 * s2(vec2f(v.uv.x * 26.0, v.uv.y * 3.0) + v.s)); deep = vec3f(0.03, 0.018, 0.01); } case 3: { c = vec3f(0.78, 0.82, 0.82); deep = vec3f(0.01); } case 4: { c = vec3f(0.13, 0.092, 0.058) * (0.7 + 0.6 * q.z); deep = vec3f(0.045, 0.03, 0.02); } case 5: { c = vec3f(0.018); deep = vec3f(0.010); } case 6: { c = vec3f(0.74, 0.72, 0.68) * (0.85 + 0.2 * fine); deep = vec3f(0.10); } case 7: { c = vec3f(0.30); deep = vec3f(0.02); } default: { c = vec3f(0.50, 0.48, 0.45) * (0.72 + 0.4 * fine); } }
  c = mix(c, deep, q.y); return Two(vec4f(sqrt(c), a), vec4f(octEncode(n), 0.0, select(a, a * 0.5, kind == 3)));
}`;
