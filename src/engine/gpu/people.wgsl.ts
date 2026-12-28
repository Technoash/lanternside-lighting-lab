// People on the move: skin on bones, faces that blend, cloth that hangs from them.
// One lot of vertices for everybody, posed once a frame into the world; the world pass,
// the hair's depth and the motion vectors all read that one result.
/** Links each point of the cloth's net has, rows a point takes in `net0`, bones a person has. */
export const LINKS = 16, NET_ROWS = 11, BONES = 19, STATIONS = 12;
/** Matrices a frame sends: everybody's bones, then for each of the two people two legs of STATIONS places, four to a matrix. */
export const BONE_ROWS = 2 * BONES + STATIONS;
const BIND = /* wgsl */ `
struct Row { a: vec4f };
fn skinned(ids: u32, share: u32) -> mat4x4f { let w = unpack4x8unorm(share); return bones[ids & 255u] * w.x + bones[(ids >> 8u) & 255u] * w.y + bones[(ids >> 16u) & 255u] * w.z + bones[ids >> 24u] * w.w; }`;
/** The breeze is not even: the same gusts for hair and cloth. */
export const GUST = /* wgsl */ `fn gust(p: vec3f, t: f32) -> f32 { return 0.55 + 0.45 * sin(t * 0.9 + p.x * 0.7 + p.z * 0.5) * sin(t * 0.37 + 1.7) + 0.35 * sin(t * 2.3 + p.y * 3.0 + p.x * 2.0) + 0.18 * sin(t * 5.1 + p.x * 9.0 + p.y * 7.0); }`;

/** Where the body would carry each point of the cloth, and how far it may stray. */
export const NET_GOAL = BIND + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&net0) / ${NET_ROWS}u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; let a = net0[r]; let b = net0[r + 1u]; let c = bitcast<vec4u>(net0[r + 2u]); let M = skinned(c.x, c.y);
  goal[id.x * 2u] = vec4f((M * vec4f(a.xyz, 1.0)).xyz, a.w); goal[id.x * 2u + 1u] = vec4f(normalize((M * vec4f(b.xyz, 0.0)).xyz), b.w);
}`;
/** One step of the cloth on its own: it keeps going, falls, and the air it moves through pushes on its face. */
export const NET_STEP = GUST + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; let x = now[id.x].xyz;
  if (F.flags.y > 0.5 || F.clock.z > 0.5) { now[id.x] = vec4f(g.xyz, 1.0); was[id.x] = now[id.x]; return; }
  var v = (x - was[id.x].xyz) / F.clock.y; let fast = length(v); if (fast > 9.0) { v *= 9.0 / fast; } let dt = F.clock.x;
  let rel = F.wind.xyz * gust(x, F.air.w) - v; /* The side away from the wind hangs in the body's lee. */ let on = dot(rel, o.xyz); let push = (o.xyz * on * (0.55 + 0.25 * abs(on)) + rel * 0.25) * mix(1.0, 0.3, smoothstep(-0.3, 0.6, on));
  v = (v + (push * 1.5 + vec3f(0.0, -9.8, 0.0)) * dt) * exp(-0.9 * dt); was[id.x] = vec4f(x, 1.0); now[id.x] = vec4f(x + v * dt, 1.0);
}`;
/**
 * The legs as they are, not as tubes: how wide and where the middle is, measured off the body at STATIONS heights
 * (town/person.ts), so a calf stands out behind the shin. A point inside is brought to the surface on its own side.
 */
const LEGS = /* wgsl */ `
fn clearOfLegs(p0: vec3f, out: vec3f, who: u32, gap: f32, start: u32) -> vec3f {
  var p = p0; for (var leg = 0u; leg < 2u; leg++) { let m = ${2 * BONES}u + who * ${STATIONS / 2}u + leg * ${STATIONS / 4}u; var a = bones[m + start / 4u][start & 3u]; if (a.w <= 0.0) { return p; }
    for (var s = start + 1u; s < ${STATIONS}u; s++) {
      let b = bones[m + s / 4u][s & 3u]; let d = b.xyz - a.xyz; let t = clamp(dot(p - a.xyz, d) / max(dot(d, d), 1e-6), 0.0, 1.0); let q = p - a.xyz - d * t; let l = length(q); let r = mix(a.w, b.w, t) + gap;
      if (l < r) { let way = normalize(q / max(l, 1e-4) + out * 0.35); let k = dot(q, way); p += way * (sqrt(max(k * k - l * l + r * r, 0.0)) - k); } a = b;
    } } return p;
}
/**
 * A skirt goes round both legs, so each point of it has a side to be on: outward of either leg, the way it hangs at rest.
 * A leg swings further in a frame than it is wide, so asking only what is inside it would let the cloth out on the wrong side.
 */
fn outsideLegs(p0: vec3f, side: vec3f, who: u32, gap: f32) -> vec3f {
  var p = p0; for (var leg = 0u; leg < 2u; leg++) { let m = ${2 * BONES}u + who * ${STATIONS / 2}u + leg * ${STATIONS / 4}u; var a = bones[m][0]; if (a.w <= 0.0) { return p; } var most = 0.0; var way = vec3f(0.0);
    for (var s = 1u; s < ${STATIONS}u; s++) {
      let b = bones[m + s / 4u][s & 3u]; let d = b.xyz - a.xyz; let t = dot(p - a.xyz, d) / max(dot(d, d), 1e-6); let last = s == ${STATIONS - 1}u; if (t < 0.0 || (t > 1.0 && !last)) { a = b; continue; }
      let q = p - a.xyz - d * min(t, 1.0); let u = normalize(d); let o = normalize(side - u * dot(side, u)); let flat = q - u * dot(q, u); let k = dot(flat, o); let r = mix(a.w, b.w, min(t, 1.0)) + gap; let across = dot(flat, flat) - k * k;
      if (across < r * r) { let by = sqrt(r * r - across) - k; if (by > most) { most = by; way = o; } } a = b;
    } p += way * most; } return p;
}
fn sideOf(rest: vec3f, who: u32) -> vec3f { let o = (bones[who * ${BONES}u] * vec4f(rest.x, 0.0, rest.z, 0.0)).xyz; return normalize(o + vec3f(1e-5, 0.0, 0.0)); }`;
/** Pull it back into shape: each point asks its neighbours where it should be, all at once, a dozen times over. Then out of the body. */
export const NET_HOLD = /* wgsl */ `
${LEGS}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; var p = src[id.x].xyz; if (g.w < 0.0035) { dst[id.x] = vec4f(g.xyz, 1.0); return; }
  let r = id.x * ${NET_ROWS}u; var tug = vec3f(0.0); var total = 0.0;
  for (var i = 0u; i < ${LINKS}u; i++) {
    let two = net0[r + 3u + i / 2u]; let link = select(two.zw, two.xy, (i & 1u) == 0u); if (link.x < 0.0) { continue; } let d = src[u32(link.x)].xyz - p; let l = length(d); let soft = link.y < 0.0; let L = abs(link.y);
    let k = select(select(1.0, 0.55, l < L), select(0.45, 0.10, l < L), soft); tug += d * ((l - L) / max(l, 1e-5)) * 0.5 * k; total += select(1.0, 0.5, soft);
  }
  p += tug / max(total, 1.0) * 1.7;
  let flags = bitcast<vec4u>(net0[r + 2u]); if (flags.z > 0u) { p = outsideLegs(p, sideOf(net0[r + 1u].xyz, flags.w), flags.w, 0.012); }
  let away = p - g.xyz; let h = dot(away, o.xyz); if (h < -o.w) { p += o.xyz * (-o.w - h); } // Cloth barely stretches, so it may swing but not sink below where it hangs at rest.
  p.y = max(p.y, g.y - 0.006 - 0.05 * g.w); let e = p - g.xyz; let far = length(e); if (far > g.w) { p = g.xyz + e * (g.w / far); }
  // Out of the shins last of all: whatever else a skirt does, it does not go through a calf.
  if (flags.z > 0u) { p = outsideLegs(p, sideOf(net0[r + 1u].xyz, flags.w), flags.w, 0.012); }
  dst[id.x] = vec4f(p, 1.0);
}`;
const LINK = /* wgsl */ `
fn packed(n: vec3f) -> f32 { return bitcast<f32>(pack4x8snorm(vec4f(n, 0.0))); }
fn unpacked(w: f32) -> vec3f { return unpack4x8snorm(bitcast<u32>(w)).xyz; }`;
/** Every vertex: bones, then a face's sixteen shapes (two a row, tools/person/pack.py) or an eye's turn, or the cloth's own wandering. */
export const POSE = BIND + LINK + LEGS + /* wgsl */ `
fn looking(r: vec3f, a: vec2f) -> vec3f { let u = vec3f(r.x, r.y * cos(a.y) + r.z * sin(a.y), r.z * cos(a.y) - r.y * sin(a.y)); return vec3f(u.x * cos(a.x) + u.z * sin(a.x), u.y, u.z * cos(a.x) - u.x * sin(a.x)); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let i = id.x + id.y * groups.x * 64u; if (i >= arrayLength(&bind)) { return; } let r = rest[i]; let b = bind[i]; var p = r.xyz; var n = unpacked(r.w); let M = skinned(b.x, b.y);
  if (b.z != 0u && b.z < 0x80000000u) {
    let k = (b.z & 0x1fffffffu) - 1u; let who = b.w * 6u;
    if ((b.z & 0x40000000u) != 0u) { let c = bitcast<vec4f>(aux[k]).xyz; let e = F.face[who + 4u].xy; p += looking(c, e) - c; n = looking(n, e); }
    else { for (var j = 0u; j < 16u; j++) { let a = F.face[who + j / 4u][j & 3u]; if (abs(a) < 0.002) { continue; } let two = aux[k + j / 2u]; let w = bitcast<vec2i>(select(two.zw, two.xy, (j & 1u) == 0u)); let z = bitcast<i32>((bitcast<u32>(w.x) >> 26u) | (bitcast<u32>(w.y) << 6u));
      p += vec3f(vec3i(extractBits(w.x, 0u, 13u), extractBits(w.x, 13u, 13u), extractBits(z, 0u, 13u))) * (0.04 / 4095.0 * a); n += vec3f(vec3i(extractBits(w.y, 7u, 8u), extractBits(w.y, 15u, 8u), extractBits(w.y, 23u, 8u))) * (2.0 / 127.0 * a); } }
  }
  var w = (M * vec4f(p, 1.0)).xyz;
  if (b.z >= 0x80000000u) { let s = aux[b.z & 0x1fffffffu]; let q = unpack4x8unorm(s.z); let at = vec4u(s.x & 0xffffu, s.x >> 16u, s.y & 0xffffu, s.y >> 16u); for (var j = 0u; j < 4u; j++) { let m = s.w + at[j]; w += (now[m].xyz - goal[m * 2u].xyz) * q[j]; }  /* Between the net's points too, where they are far apart; a turned-up hem's inner face stays inside its outer one. Only a skirt has legs to clear (person.ts sends none otherwise). */ let side = sideOf(r.xyz, b.w); w = outsideLegs(w, side, b.w, select(0.003, 0.006, dot((M * vec4f(n, 0.0)).xyz, side) > 0.0)); }
  posed[i] = vec4f(w, packed(normalize((M * vec4f(n, 0.0)).xyz)));
}`;
/** The cloth's surface directions, from where its points have got to: this is what makes folds catch the light. */
export const DRAPE = LINK + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&cloth)) { return; } let i = cloth[id.x]; let k = (bind[i].z & 0x1fffffffu) + 1u; let me = posed[i]; var n = vec3f(0.0); var first = vec3f(0.0); var last = vec3f(0.0); var have = false;
  for (var j = 0u; j < 8u; j++) { let v = aux[k + j / 4u][j & 3u]; if (v == 0xffffffffu) { break; } let d = posed[v].xyz - me.xyz; if (have) { n += cross(last, d); } last = d; have = true; }
  let l = length(n); if (l < 1e-9) { return; } n /= l; let old = unpacked(me.w); if (dot(n, old) < 0.0) { n = -n; } posed[i].w = packed(normalize(mix(old, n, 0.9)));
}`;
