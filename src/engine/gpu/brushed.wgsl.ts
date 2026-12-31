// A lamp in brushed metal: a long line across the grain, worked out afresh for every pixel of every frame from where the eye,
// the lamp and the sheet are now, and asked for with a ray, so whatever stands between sheet and lamp takes the line away.
// For any brushed metal, a lift's wall or a fridge's door: the world pass marks it (light.wgsl.ts, GRAIN) and nothing else.
import { cellOf, GRID } from "../lighting/lights.js";
import { RAYS_WGSL, SURFACE_WGSL } from "./light.wgsl.js";
/** Lamps given by hand at most (the town's own are found in its grid): two rows each after the first, which holds how many. */
export const MOST = 24;
/** How many rays a pixel may send: one for each lamp whose line passes through it. Lamps beyond that many are taken to be seen as much as those asked after were. */
const RAYS = 8;
export const BRUSHED = SURFACE_WGSL + RAYS_WGSL(256) + /* wgsl */ `
struct Sheet_ { P: vec3f, N: vec3f, A: vec3f, B: vec3f, V: vec3f, thin: f32, away: f32, tint: vec3f, u: vec2f };
var<private> rays_: i32; var<private> seen_: f32;
/**
 * What of a lamp \`at\`, as wide as \`wide\`, giving \`e\` a metre off, comes to the eye by way of the grooves here. Along the grain a groove is a
 * mirror: the line is as thin as the lamp is small; across it the grooves lean every way, and the line runs on and on.
 */
fn lineOf(s: Sheet_, at: vec3f, wide: f32, e: vec3f) -> vec3f {
  let d = at - s.P; let r2 = dot(d, d); let r = sqrt(r2); let l = d / r; let nl = dot(l, s.N); if (nl <= 0.02) { return vec3f(0.0); }
  let H = normalize(l + s.V); let hn = max(dot(H, s.N), 0.05); let ha = dot(H, s.A) / hn; let hb = dot(H, s.B) / hn;
  // A lamp is not a point: the line is as thick as the lamp looks from here, halved (a groove turned by so much turns what it throws by twice that); and no thinner than a pixel can show.
  let own = 0.10 * wide / max(r, 0.2); let core = 0.00012 + 2.0 * own * own + s.thin; let k = sqrt(0.00003 / core);
  // Along its length it is never even: the brushing is heavier here and lighter there. And it is a smear more than a line: a bright heart
  // no wider than a finger in a glow a hand wide, dying away towards both its ends.
  let run = dot(s.P, s.B); let uneven = 0.7 + 0.3 * sin(run * 17.0 + 2.0 * sin(run * 5.3 + dot(at, vec3f(3.1, 0.0, 1.7))));
  let lobe = (k * exp(-ha * ha / core) + 0.3 * k * exp(-ha * ha / (core * 9.0 + 0.0008))) * exp(-hb * hb / 0.42) * uneven;
  let got = e * lobe / (r2 + 0.3); if (max(got.r, max(got.g, got.b)) < 0.003) { return vec3f(0.0); }
  if (rays_ >= ${RAYS}) { return got * s.tint * seen_ / f32(rays_); }
  // Asked of some place on the lamp, a new one each frame: its edge behind somebody's shoulder is soft.
  rays_++; let to = at + (vec3f(s.u.x, 0.0, s.u.y) - vec3f(0.5, 0.0, 0.5)) * wide - s.P; let far = length(to); let seen = transmitted(s.P + s.N * min(0.012, 0.0015 + s.away * 0.0012), to / far, far - 0.07);
  seen_ += dot(seen, vec3f(0.3333)); return got * seen * s.tint;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= vec2u(F.size.xy))) { return; } let at = vec2i(id.xy); var c = textureLoad(lit, at, 0).rgb; let depth = textureLoad(gDepth, at, 0); let m = textureLoad(gMotion, at, 0); let grain = grainAt(m.xy);
  if (depth <= 0.0 || grain < 0.5) { textureStore(oLit, at, vec4f(c, 1.0)); return; }
  let uv = (vec2f(at) + 0.5) / F.size.xy; var s: Sheet_; s.P = worldAt(uv, depth); s.N = octDecode(m.xy); s.V = normalize(F.eye.xyz - s.P); s.away = distance(s.P, F.eye.xyz);
  let lying = abs(s.N.y) > 0.9; let up = select(vec3f(0.0, 1.0, 0.0), vec3f(0.0, 0.0, 1.0), lying); let along = normalize(up - s.N * dot(up, s.N)); let across = cross(s.N, along); if (grain > 1.5) { s.A = across; s.B = along; } else { s.A = along; s.B = across; }
  // A line narrower than a pixel is drawn a pixel wide and that much fainter: it neither crawls nor sparkles.
  let pix = length(rayAt(uv + vec2f(0.0, 1.0 / F.size.y)) - rayAt(uv)) * 0.5; s.thin = 2.0 * pix * pix;
  // Each groove throws its own share: the line is made of hairs, brighter and darker than the grooves beside them.
  let g = textureLoad(gColour, at, 0).rgb; let base = g * g; let here = dot(base, vec3f(0.33)); var round = 0.0; for (var k = 0; k < 4; k++) { let o = vec2i(select(-2, 2, (k & 1) == 1), select(-3, 3, k > 1)); let q = textureLoad(gColour, clamp(at + o, vec2i(0), vec2i(F.size.xy) - 1), 0).rgb; round += dot(q * q, vec3f(0.33)) * 0.25; }
  s.tint = mix(vec3f(1.0), base / max(here, 0.02), 0.7) * clamp(1.0 + 1.6 * (here - round) / max(round, 0.02), 0.6, 1.5); seed(id.xy, u32(F.eye.w)); s.u = vec2f(rnd(), rnd()); rays_ = 0; seen_ = 0.0; var add = vec3f(0.0);
  let n = i32(lamps[0].x); for (var i = 0; i < n; i++) { let p = lamps[1 + i * 2]; let e = lamps[2 + i * 2]; let d = p.xyz - s.P; let q = dot(d, d) / (p.w * p.w); if (q >= 1.0) { continue; } let w = 1.0 - q * q; add += lineOf(s, p.xyz, e.w, e.rgb * w * w); }
  // The town's own lamps that reach here.
  let cell = ${cellOf("s.P")};
  if (all(cell >= vec3i(0)) && all(cell < vec3i(${GRID.join(", ")}))) {
    let b = u32((cell.z * ${GRID[1]} + cell.y) * ${GRID[0]} + cell.x) * 3u;
    for (var k = 0u; k < 12u; k++) {
      let pair = lightGrid[b + (k >> 2u)]; let j = (select(pair.y, pair.x, (k & 2u) == 0u) >> ((k & 1u) * 16u)) & 0xffffu; if (j == 65535u) { break; }
      let e = lightTable[j * 3u + 1u]; if (e.r <= 0.0) { continue; } let p = lightTable[j * 3u]; let d = p.xyz - s.P; let q = dot(d, d) / (p.w * p.w); if (q >= 1.0) { continue; } let w = 1.0 - q * q; add += lineOf(s, p.xyz, 0.12, e.rgb * w * w);
    }
  }
  textureStore(oLit, at, vec4f(c + min(add, vec3f(12.0)), 1.0));
}`;
