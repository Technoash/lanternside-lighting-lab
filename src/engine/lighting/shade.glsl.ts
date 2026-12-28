// Shared by every pass that fires rays: random numbers, the light at a point.
import { TRACE_GLSL } from "../rays/trace.glsl.js";
import { EMISSION_GLSL, LIGHTS_GLSL } from "./lights.js";
import { SKY_LIGHT_GLSL } from "./sky.glsl.js";
export const RANDOM_GLSL = /* glsl */ `
uint rngState;
void seed(uvec2 p, uint f) { rngState = p.x * 1973u + p.y * 9277u + f * 26699u + 1u; }
float rnd() { rngState = rngState * 747796405u + 2891336453u; uint w = ((rngState >> ((rngState >> 28u) + 4u)) ^ rngState) * 277803737u; return float((w >> 22u) ^ w) / 4294967296.0; }
// Evenly spread over the screen and over time: neighbouring pixels disagree, so the smoothing has something to average.
float spread(vec2 p, float f) { return fract(52.9829189 * fract(dot(p + 5.588238 * mod(f, 64.0), vec2(0.06711056, 0.00583715)))); }
mat3 basisOf(vec3 n) { float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), b = n.x * n.y * a; return mat3(vec3(1.0 + s * n.x * n.x * a, s * b, -s * n.x), vec3(b, s + n.y * n.y * a, -n.y), n); }
vec3 cosineDir(vec3 n, vec2 u) { float r = sqrt(u.x), p = 6.2831853 * u.y; return basisOf(n) * vec3(r * cos(p), r * sin(p), sqrt(max(0.0, 1.0 - u.x))); }
vec3 coneDir(vec3 d, vec2 u, float radius) { float r = sqrt(u.x) * radius, p = 6.2831853 * u.y; return normalize(d + basisOf(d) * vec3(r * cos(p), r * sin(p), 0.0)); }
`;
export const SHADE_GLSL = /* glsl */ `
${RANDOM_GLSL}
${TRACE_GLSL}
${EMISSION_GLSL}
${LIGHTS_GLSL}
${SKY_LIGHT_GLSL}
uniform float sunRadius;
vec3 emissionOf(Hit h) {
  if (h.kind == 2u) return glowRadiance(float(h.data >> 8u) / 255.0, float(h.data & 255u) / 255.0);
  if (h.kind == 3u) return paneRadiance(float(h.data >> 8u) / 255.0, float(h.data & 255u) / 255.0);
  return vec3(0.0);
}
vec3 keyLight(vec3 P, vec3 N, vec2 u, float reach) {
  float c = dot(N, keyDir); if (c <= 0.0 || keyDir.y < -0.02 || keyColour.r + keyColour.b < 1e-4) return vec3(0.0);
  vec3 d = coneDir(keyDir, u, sunRadius);
  return blocked(P, d, reach) ? vec3(0.0) : keyColour * max(0.0, dot(N, d));
}
vec3 lampLight(vec3 P, vec3 N, vec3 u) {
  vec3 e, L; if (!pickLamp(P, N, u.x, e, L)) return vec3(0.0);
  vec3 to = L - P + (vec3(u.y, u.z, fract(u.y * 7.0 + u.z)) - 0.5) * vec3(0.3, 0.05, 0.3); float r = length(to);
  return r < 0.35 || !blocked(P, to / r, r - 0.3) ? e : vec3(0.0);
}
`;
