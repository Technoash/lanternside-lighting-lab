// People on the move: skin on bones, faces that blend, cloth that hangs from them.
// One lot of vertices for everybody, posed once a frame into the world; the world pass,
// the hair's depth and the motion vectors all read that one result.
/** Links each point of the cloth's net has, rows a point takes in `net0`, bones a person has. */
export const LINKS = 16, NET_ROWS = 12, BONES = 19, STATIONS = 12, /** Metres between two of the eight. */ TREAD = 0.16;
/** Matrices a frame sends: everybody's bones, then for each of the two people two legs of STATIONS places, four to a matrix, then for each the ground under a skirt: heights at eight places from behind to in front, left and right. Last, fifteen finger joints a hand (arms/fingers.ts), hers and then his, left and then right. */
export const FINGER_ROW = 2 * BONES + STATIONS + 2, BONE_ROWS = FINGER_ROW + 60;
const BIND = /* wgsl */ `
struct Row { a: vec4f };
fn skinned(ids: u32, share: u32) -> mat4x4f { let w = unpack4x8unorm(share); return bones[ids & 255u] * w.x + bones[(ids >> 8u) & 255u] * w.y + bones[(ids >> 16u) & 255u] * w.z + bones[ids >> 24u] * w.w; }`;
/** The breeze is not even: the same gusts for hair and cloth. */
export const GUST = /* wgsl */ `fn gust(p: vec3f, t: f32) -> f32 { return 0.55 + 0.45 * sin(t * 0.9 + p.x * 0.7 + p.z * 0.5) * sin(t * 0.37 + 1.7) + 0.35 * sin(t * 2.3 + p.y * 3.0 + p.x * 2.0) + 0.18 * sin(t * 5.1 + p.x * 9.0 + p.y * 7.0); }`;

/** The water somebody is in, for hair and cloth: which way it goes at a point, and in w how far under that point is, 0 to 1. It comes in the corners of the head's matrix nothing else reads (town/person.ts, soak). */
export const WATER = /* wgsl */ `fn water(p: vec3f, who: u32) -> vec4f { let H = F.head[who]; if (H[0].w < 1.0) { return vec4f(0.0); } return vec4f(H[1].w, 0.0, H[2].w, saturate((H[0].w - 1000.0 - p.y) / 0.08)); }`;
/** Where the body would carry each point of the cloth, and how far it may stray. */
export const NET_GOAL = BIND + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&net0) / ${NET_ROWS}u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; let a = net0[r]; let b = net0[r + 1u]; let c = bitcast<vec4u>(net0[r + 2u]); let M = skinned(c.x, c.y);
  goal[id.x * 2u] = vec4f((M * vec4f(a.xyz, 1.0)).xyz, a.w); goal[id.x * 2u + 1u] = vec4f(normalize((M * vec4f(b.xyz, 0.0)).xyz), b.w);
}`;
/** One step of the cloth on its own: it keeps going, falls, and the air it moves through pushes on its face. */
export const NET_STEP = GUST + WATER + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; let x = now[id.x].xyz;
  if (F.flags.y > 0.5 || F.clock.z > 0.5) { now[id.x] = vec4f(g.xyz, 1.0); was[id.x] = now[id.x]; return; }
  var v = (x - was[id.x].xyz) / F.clock.y; let fast = length(v); if (fast > 9.0) { v *= 9.0 / fast; } let dt = F.clock.x;
  let rel = F.wind.xyz * gust(x, F.air.w) - v; /* The side away from the wind hangs in the body's lee. */ let on = dot(rel, o.xyz); let push = (o.xyz * on * (0.55 + 0.25 * abs(on)) + rel * 0.25) * mix(1.0, 0.3, smoothstep(-0.3, 0.6, on));
  /* Under water it weighs next to nothing, and goes where the water goes: at once across its face, slowly along it. */ let wet = water(x, bitcast<vec4u>(net0[id.x * ${NET_ROWS}u + 2u]).w & 255u); let past = wet.xyz - v; let face = o.xyz * dot(past, o.xyz);
  let dry = (v + (push * 1.5 + vec3f(0.0, -9.8, 0.0)) * dt) * exp(-0.9 * dt); v = mix(dry, v + face * (1.0 - exp(-14.0 * dt)) + (past - face) * (1.0 - exp(-4.0 * dt)) + vec3f(0.0, -0.7, 0.0) * dt, wet.w); was[id.x] = vec4f(x, 1.0); now[id.x] = vec4f(x + v * dt, 1.0);
}`;
/**
 * The legs as they are, not as tubes: how wide and where the middle is, measured off the body at STATIONS heights
 * (town/person.ts), so a calf stands out behind the shin.
 */
const LEGS = /* wgsl */ `
/**
 * A skirt goes round both legs, so each point of it has a side to be on: outward of either leg, the way it hangs at rest.
 * A leg swings further in a frame than it is wide, so asking only what is inside it would let the cloth out on the wrong side.
 * Nor does all of it reach every part of a leg: cloth that hangs at the waist (tall is its height at rest) has no business in front of a shin, however high the knee.
 * Over a leg held out flat the way it hangs runs along the leg, and there cloth lies on top; but the back of a skirt hangs under a thigh lifted in front, and must not be put on top of that. A bent knee is round, not a gap between two tubes.
 */
fn outsideLegs(p0: vec3f, side: vec3f, tall: f32, who: u32, gap: f32, reach: f32) -> vec3f {
  var p = p0; for (var leg = 0u; leg < 2u; leg++) { let m = ${2 * BONES}u + who * ${STATIONS / 2}u + leg * ${STATIONS / 4}u; var a = bones[m][0]; if (a.w <= 0.0) { return p; } var most = 0.0; var way = vec3f(0.0);
    for (var s = 1u; s < ${STATIONS}u; s++) {
      let b = bones[m + s / 4u][s & 3u]; let d = b.xyz - a.xyz; let t = dot(p - a.xyz, d) / max(dot(d, d), 1e-6); let past = max(0.0, select(max(-t, t - 1.0), -t, s == ${STATIONS - 1}u)) * length(d); if ((t < 0.0 && s == 1u) || past > 0.08) { a = b; continue; }
      let q = p - a.xyz - d * clamp(t, 0.0, 1.0); let u = normalize(d); let lie = dot(side, u); let flat = q - u * dot(q, u); let r = mix(a.w, b.w, clamp(t, 0.0, 1.0)) + gap; let rr = r * r - past * past;
      let top = max(lie, 0.0); let to = side + vec3f(0.0, 0.8 * top * top, 0.0); let o = normalize(to - u * dot(to, u)); let k = dot(flat, o); let across = dot(flat, flat) - k * k;
      // Past a leg that only leans, cloth is moved level: square to the leg would be upward, and a hem would climb a calf step by step.
      let lean = 1.0 - lie * lie; let o1 = normalize(side - u * lie); let k1 = dot(flat, o1); let across1 = dot(flat, flat) - k1 * k1; let level = select(smoothstep(0.2, 0.45, lean), smoothstep(0.08, 0.25, lean), s > 4u);
      let by = mix(o * max(0.0, sqrt(max(rr - across, 0.0)) - k) * step(across, rr), side * max(0.0, sqrt(max(rr - across1, 0.0)) - k1) * step(across1, rr) / sqrt(max(lean, 0.1)), level); let up = tall - select(0.48 - 0.06 * (f32(s) - 5.0), 0.82 - 0.076 * f32(s), s < 5u); let l = length(by) * (1.0 - smoothstep(0.18, 0.32, up)); if (l > most) { most = l; way = normalize(by); } a = b;
    } p += way * min(most, reach); } return p;
}
/**
 * A loose top hangs to below the hips, and a thigh that comes up takes its front along: the hem rides up and lies on top of it.
 * Who wears one has the leg's widths sent below nothing, so that all made for skirts leaves it alone. It clears the trousers too, but only over a leg that is up: standing, it hangs where it was hung.
 */
fn offThighs(p: vec3f, side: vec3f, rest: vec3f, who: u32) -> vec3f {
  let part = smoothstep(1.12, 1.0, rest.y) * step(abs(rest.x), 0.26); /* not a sleeve, however low the arm */ if (part <= 0.0) { return p; } let P = bones[who * ${BONES}u]; let R = normalize(P[0].xyz); let ahead = normalize(P[2].xyz); let m = ${2 * BONES}u + who * ${STATIONS / 2}u; var sum = vec3f(0.0); var total = 0.0; var far = 0.0;
  for (var leg = 0u; leg < 2u; leg++) { let a = bones[m + leg * ${STATIONS / 4}u][0]; let b = bones[m + leg * ${STATIONS / 4}u + 1u][0]; let c = bones[m + (1u - leg) * ${STATIONS / 4}u][0]; if (a.w >= 0.0) { return p; }
    let d = b.xyz - a.xyz; let u = normalize(d); let t = dot(p - a.xyz, d) / max(dot(d, d), 1e-6); if (t < -0.6 || t > 1.1) { continue; } let lean = dot(u, ahead); let bent = smoothstep(0.06, 0.34, lean * lean); let steep = smoothstep(0.55, 0.95, lean * lean); /* sitting */ let o = normalize(cross(u, R)) * select(-1.0, 1.0, lean > 0.0);
    // Over loose trousers, which stand that far off the leg. It lies over the thigh, falls away on the outer side, and on the inner one is stretched across to the other.
    let r = mix(-a.w, -b.w, saturate(t)) + 0.006 + 0.008 * bent + 0.030 * steep + 0.010 * bent * exp(-t * t * 12.8); /* most at the hip, where the trousers buckle up */ let q = p - a.xyz - d * t; let k = dot(q, o); let x = dot(q, R) * sign(dot(a.xyz - c.xyz, R)); let w = select(-x / mix(1.15, 2.3, bent), x / 1.15, x > 0.0) / r; if (w >= 1.0) { continue; }
    // What faces another way, or hangs higher, is asked for less and less, so there is no edge to it.
    let l0 = r * pow(1.0 - w * w, 0.75) - k - 0.30 * (1.0 - smoothstep(-0.2, 0.35, max(dot(side, o), select(-1.0, dot(side, ahead) - 0.5 * (1.0 - steep), lean > 0.0)) /* the front goes with a thigh that comes up, never with one that swings back */)) - 0.25 * (1.0 - part) - 0.30 * smoothstep(0.0, -0.6, t); /* It begins softly, or there is a ledge in the cloth where it does. */ let l = 0.5 * (l0 + sqrt(l0 * l0 + 0.0009)) * saturate(l0 / 0.03 + 3.0); if (l > 0.0) { sum += o * l; total += l; far = max(far, l); } }
  return p + sum / max(total, 1e-5) * min(far, 0.25);
}
fn sideOf(rest: vec3f, who: u32) -> vec3f { let o = (bones[who * ${BONES}u] * vec4f(rest.x, 0.0, rest.z, 0.0)).xyz; return normalize(o + vec3f(1e-5, 0.0, 0.0)); }`;
/**
 * A skirt's threads. Each point has its own to the waist, no longer than it was woven, and the next point up it no further off than their link.
 * Neighbour to neighbour a pull gets sixteen points down in a frame, and a long skirt has more: in water, which drags, or in a slow frame, the hem was left behind on links drawn out like elastic.
 * Told straight from the waist it comes along at once, whatever the frame.
 */
const THREADS = /* wgsl */ `
fn hung(p0: vec3f, r: u32, give: f32) -> vec3f {
  let thread = net0[r + 11u]; var p = p0; let pin = goal[u32(thread.x) * 2u].xyz; let d = p - pin; let l = length(d); if (l > thread.y * give) { p = pin + d * (thread.y * give / l); }
  let next = src[u32(thread.z)].xyz; let on = p - next; let m = length(on); if (m > thread.w * give) { p = next + on * (thread.w * give / m); } return p;
}
/** Cloth may swing out but not sink into the hips. */
fn offHips(p: vec3f, g: vec3f, o: vec4f) -> vec3f { return p + o.xyz * max(-o.w - dot(p - g, o.xyz), 0.0); }`;
/**
 * Last of all, a few times over, its threads and the body and nothing else: over a raised thigh a skirt comes up at the hem, and only taking turns finds how far.
 * The body has the last word, until the `end`: what is still more than three parts in a hundred too long then is a leg gone somewhere in one frame, and the cloth waits for the next.
 */
export const netHang = (end: boolean): string => /* wgsl */ `
${LEGS}${THREADS}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; var p = src[id.x].xyz; let flags = bitcast<vec4u>(net0[r + 2u]); let g = goal[id.x * 2u];
  if (flags.z > 0u && g.w >= 0.0035) { ${end ? "p = hung(p, r, 1.03);" : `p = offHips(hung(p, r, 1.0), g.xyz, goal[id.x * 2u + 1u]); p = outsideLegs(p, sideOf(net0[r].xyz, (flags.w & 255u)), net0[r].y, (flags.w & 255u), 0.012, 9.0);`} }
  dst[id.x] = vec4f(p, 1.0);
}`;
/** Pull it back into shape: each point asks its neighbours where it should be, all at once, a dozen times over. Then out of the body. */
export const NET_HOLD = /* wgsl */ `
${LEGS}
/** Steps are what a long hem meets: between two places the higher one counts, or it would sink into every edge. */
fn groundAt(p: vec3f, who: u32) -> f32 {
  let B = bones[who * ${BONES}u]; let f = normalize(vec2f(B[2].x, B[2].z) + vec2f(0.0, 1e-5)); let m = bones[${2 * BONES + STATIONS}u + who]; let c = bones[who * ${BONES}u] * vec4f(0.0, 1.0, 0.0, 1.0); let d = p.xz - c.xz; let x = clamp(dot(d, f) / ${TREAD} + 3.5, 0.0, 6.999); let i = u32(x); let j = i + 1u;
  let i2 = i + 8u; let j2 = j + 8u; let a = vec2f(m[i >> 2u][i & 3u], m[i2 >> 2u][i2 & 3u]); let b = vec2f(m[j >> 2u][j & 3u], m[j2 >> 2u][j2 & 3u]); let h = select(mix(a, b, fract(x)), max(a, b), abs(a - b) > vec2f(0.06)); return mix(h.x, h.y, clamp(dot(d, vec2f(-f.y, f.x)) / 0.3 + 0.5, 0.0, 1.0));
}
fn onWay(p: vec3f, a: vec3f, b: vec3f) -> vec3f { let d = b - a; return a + d * clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0.0, 1.0); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; var p = src[id.x].xyz; let r = id.x * ${NET_ROWS}u; let flags = bitcast<vec4u>(net0[r + 2u]);
  if (g.w < 0.0035) { p = g.xyz; dst[id.x] = vec4f(p, 1.0); return; } var tug = vec3f(0.0); var total = 0.0; let mine = p - g.xyz; var others = vec3f(0.0); var count = 0.0;
  for (var i = 0u; i < ${LINKS}u; i++) {
    let two = net0[r + 3u + i / 2u]; let link = select(two.zw, two.xy, (i & 1u) == 0u); if (link.x < 0.0) { continue; } let d = src[u32(link.x)].xyz - p; let l = length(d); let soft = link.y < 0.0; let L = abs(link.y);
    let k = select(select(1.4, 0.55, l < L), select(0.45, 0.10, l < L), soft); let j = u32(link.x); others += src[j].xyz - goal[j * 2u].xyz - mine; count += 1.0; tug += d * ((l - L) / max(l, 1e-5)) * 0.5 * k; total += select(1.0, 0.5, soft);
  }
  // Cloth has some body: a point gives way with its neighbours, or a skirt crumples as finely as its net and is all nicks in low sun.
  p += tug / max(total, 1.0) * 1.7 + others / max(count, 1.0) * select(0.0, 0.12, flags.z > 0u);
  if (flags.z > 0u) { p = outsideLegs(p, sideOf(net0[r].xyz, (flags.w & 255u)), net0[r].y, (flags.w & 255u), 0.012, 9.0); }
  let away = p - g.xyz; let h = dot(away, o.xyz); if (h < -o.w) { p += o.xyz * (-o.w - h); } // Cloth barely stretches, so it may swing but not sink below where it hangs at rest.
  // A lifted thigh carries its whole side of a skirt with it, back and all. Cloth may stay behind, hanging from the hips; and a shin that swings back may take it further than either. So how far it strays is asked of the ways between them.
  var near = g.xyz; var low = g.y; if (flags.z > 0u) { let B = (flags.w & 255u) * ${BONES}u; let rest = vec4f(net0[r].xyz, 1.0); let h0 = (bones[B] * rest).xyz; low = min(low, h0.y); near = onWay(p, h0, g.xyz);
    for (var leg = 0u; leg < 2u; leg++) { let n = onWay(p, h0, (bones[B + 14u + leg * 3u] * rest).xyz); if (distance(p, n) < distance(p, near)) { near = n; } } }
  p.y = max(p.y, low - 0.006 - 0.05 * g.w); let e = p - near; let far = length(e); let most = g.w * select(1.0, 1.3, flags.z > 0u); /* A skirt has to be let ride over a leg at a run. */ if (far > most) { p = near + e * (most / far); }
  // Out of the shins last of all: whatever else a skirt does, it does not go through a calf.
  if (flags.z > 0u) { p = outsideLegs(p, sideOf(net0[r].xyz, (flags.w & 255u)), net0[r].y, (flags.w & 255u), 0.012, 9.0); }
  if (flags.z > 0u) { p.y = max(p.y, groundAt(p, (flags.w & 255u)) + 0.005); }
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
  if (b.z >= 0x80000000u) { let s = aux[b.z & 0x1fffffffu]; let q = unpack4x8unorm(s.z); let at = vec4u(s.x & 0xffffu, s.x >> 16u, s.y & 0xffffu, s.y >> 16u); for (var j = 0u; j < 4u; j++) { let m = s.w + at[j]; w += (now[m].xyz - goal[m * 2u].xyz) * q[j]; }  /* Between the net's points too, where they are far apart; a turned-up hem's inner face stays inside its outer one. Only a skirt has legs to clear (person.ts sends none otherwise). */ let side = sideOf(r.xyz, b.w); w = outsideLegs(w, side, r.y, b.w, select(0.003, 0.006, dot((M * vec4f(n, 0.0)).xyz, side) > 0.0), 0.1); /* The net is clear already: a corner that would go further is a spike. */ if ((b.z & 0x40000000u) != 0u) { w = offThighs(w, side, r.xyz, b.w); } }
  posed[i] = vec4f(w, packed(normalize((M * vec4f(n, 0.0)).xyz)));
}`;
/** The cloth's surface directions, from where its points have got to: this is what makes folds catch the light. */
export const DRAPE = LINK + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&cloth)) { return; } let i = cloth[id.x]; let k = (bind[i].z & 0x1fffffffu) + 1u; let me = posed[i]; var n = vec3f(0.0); var first = vec3f(0.0); var last = vec3f(0.0); var have = false;
  for (var j = 0u; j < 8u; j++) { let v = aux[k + j / 4u][j & 3u]; if (v == 0xffffffffu) { break; } let d = posed[v].xyz - me.xyz; if (have) { n += cross(last, d); } last = d; have = true; }
  let l = length(n); if (l < 1e-9) { return; } n /= l; let old = unpacked(me.w); if (dot(n, old) < 0.0) { n = -n; } /* Hanging quietly it keeps more of the smooth folds it was made with: the net's own are coarse in low sun. */ posed[i].w = packed(normalize(mix(old, n, mix(0.9, 0.6, smoothstep(0.7, 0.95, dot(n, old))))));
}`;
