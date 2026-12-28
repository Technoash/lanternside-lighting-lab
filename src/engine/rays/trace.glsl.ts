// The one traversal. Sun shadows, lamp shadows, bounce light, reflections and the
// light probes all call `trace`; nothing else in the engine casts a shadow.
export const TRACE_GLSL = /* glsl */ `
precision highp usampler2D;
uniform usampler2D bvhNodes;
uniform usampler2D bvhTris;
uniform highp sampler2D bvhInstances;
uniform vec3 topScale, topOffset;
#define BVH_LEAF 0x80000000u
#ifndef MAX_STEPS
#define MAX_STEPS 384
#endif
struct Hit { float t; vec3 normal; vec3 albedo; uint kind; uint data; };
int rayCost = 0;

ivec2 texelAt(uint i) { return ivec2(int(i & 4095u), int(i >> 12u)); }
vec3 safeInverse(vec3 d) { vec3 a = max(abs(d), vec3(1e-7)); return vec3(d.x < 0.0 ? -1.0 : 1.0, d.y < 0.0 ? -1.0 : 1.0, d.z < 0.0 ? -1.0 : 1.0) / a; }
vec3 unpack565(uint c) { vec3 v = vec3(float(c >> 11u) / 31.0, float((c >> 5u) & 63u) / 63.0, float(c & 31u) / 31.0); return v * v; }
// Entry distance of a child's box, or 1e30 for a miss.
float boxEntry(uvec4 n, vec3 o, vec3 inv, float tmax) {
  vec3 lo = (vec3(n.xyz & 0xffffu) - o) * inv, hi = (vec3(n.xyz >> 16u) - o) * inv;
  vec3 a = min(lo, hi), b = max(lo, hi);
  float t0 = max(max(a.x, a.y), max(a.z, 0.0)), t1 = min(min(b.x, b.y), min(b.z, tmax));
  return t0 <= t1 ? t0 : 1e30;
}
// anyHit: stop at the first thing in the way (a shadow ray).
bool trace(vec3 origin, vec3 dir, float tmax, bool anyHit, out Hit hit) {
  uint stack[40];
  int sp = 0, base = -1;
  vec3 topO = origin * topScale + topOffset, topI = safeInverse(dir * topScale);
  vec3 o = topO, inv = topI, d = dir;
  uint cur = 0u;
  float best = tmax;
  bool found = false;
  uvec3 bestTri = uvec3(0u); mat3 bestM = mat3(1.0); uint bestColour = 0u;
  mat3 M = mat3(1.0); uint colour = 0u;
  for (int step = 0; step < MAX_STEPS; step++) {
    rayCost++;
    bool pop = true;
    if ((cur & BVH_LEAF) != 0u) {
      uint first = cur & 0x03ffffffu, count = (cur >> 26u) & 31u;
      if (base < 0 && count > 0u) {
        // Into an instance: move the ray, not the geometry.
        ivec2 at = ivec2(int(first & 255u) * 4, int(first >> 8u));
        vec4 r0 = texelFetch(bvhInstances, at, 0), r1 = texelFetch(bvhInstances, at + ivec2(1, 0), 0), r2 = texelFetch(bvhInstances, at + ivec2(2, 0), 0), r3 = texelFetch(bvhInstances, at + ivec2(3, 0), 0);
        vec4 w = vec4(origin, 1.0);
        o = vec3(dot(r0, w), dot(r1, w), dot(r2, w));
        d = vec3(dot(r0.xyz, dir), dot(r1.xyz, dir), dot(r2.xyz, dir));
        inv = safeInverse(d);
        M = mat3(r0.xyz, r1.xyz, r2.xyz); // rows as columns: the transpose, which is what carries a normal back
        colour = uint(r3.y);
        base = sp; cur = uint(r3.x);
        continue;
      }
      for (uint k = 0u; k < count; k++) {
        uint at = first + k * 3u;
        uvec4 A = texelFetch(bvhTris, texelAt(at), 0), B = texelFetch(bvhTris, texelAt(at + 1u), 0), C = texelFetch(bvhTris, texelAt(at + 2u), 0);
        vec3 a = vec3(A.xyz) - o, e1 = vec3(B.xyz) - vec3(A.xyz), e2 = vec3(C.xyz) - vec3(A.xyz);
        vec3 p = cross(d, e2);
        float det = dot(e1, p);
        if (det == 0.0) continue;
        float f = 1.0 / det;
        vec3 s = -a;
        float u = dot(s, p) * f;
        if (u < 0.0 || u > 1.0) continue;
        vec3 q = cross(s, e1);
        float v = dot(d, q) * f;
        if (v < 0.0 || u + v > 1.0) continue;
        float t = dot(e2, q) * f;
        if (t <= 0.0 || t >= best) continue;
        // Leaf cards: holes in a fixed pattern on each card, so light comes through in flecks.
        if ((B.w & 7u) == 1u && fract(sin(dot(floor(vec2(u, v) * 7.0), vec2(12.9898, 78.233)) + float(at & 1023u)) * 43758.5453) < 0.42) continue;
        best = t; found = true;
        if (anyHit) { hit.t = t; return true; }
        bestTri = uvec3(A.w, B.w, C.w); bestM = M; bestColour = colour;
        hit.normal = cross(e1, e2);
      }
    } else {
      ivec2 at = ivec2(int(cur & 2047u) * 2, int(cur >> 11u));
      uvec4 L = texelFetch(bvhNodes, at, 0), R = texelFetch(bvhNodes, at + ivec2(1, 0), 0);
      float tl = boxEntry(L, o, inv, best), tr = boxEntry(R, o, inv, best);
      if (tl < 1e30 && tr < 1e30) {
        bool nearLeft = tl <= tr;
        if (sp < 39) stack[sp++] = nearLeft ? R.w : L.w;
        cur = nearLeft ? L.w : R.w; pop = false;
      } else if (tl < 1e30) { cur = L.w; pop = false; }
      else if (tr < 1e30) { cur = R.w; pop = false; }
    }
    if (pop) {
      if (sp == base) { base = -1; o = topO; inv = topI; d = dir; }
      if (sp == 0) break;
      cur = stack[--sp];
    }
  }
  if (!found) { hit.t = tmax; return false; }
  hit.t = best;
  vec3 n = normalize(bestM * hit.normal);
  hit.normal = dot(n, dir) > 0.0 ? -n : n;
  hit.kind = bestTri.y & 7u; hit.data = bestTri.z;
  hit.albedo = unpack565(bestTri.x);
  if (hit.kind == 4u) hit.albedo = unpack565(bestColour);
  return true;
}
bool blocked(vec3 o, vec3 d, float tmax) { Hit h; return trace(o, d, tmax, true, h); }
`;
