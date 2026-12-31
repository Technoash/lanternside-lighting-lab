// People on the move: skin on bones, faces that blend, cloth that hangs from them.
// One lot of vertices for everybody, posed once a frame into the world; the world pass,
// the hair's depth and the motion vectors all read that one result.
import { PLAY_ROWS, PLAY_WGSL } from "../../town/folk/play.js";
/** Where a bunch of cloth is made (town/bunch.ts): its middle, the body at rest. */ export const BUNCH_AT = [0, 0.5, 0.2] as const;
/** Links each point of the cloth's net has, rows a point takes in `net0`, bones a person has. */
export const LINKS = 16, NET_ROWS = 14, BONES = 19, STATIONS = 12, /** How high a skirt is held up, at rest. */ WAIST = 0.948, /** Metres between two of the eight. */ TREAD = 0.16;
/** Matrices a frame sends: everybody's bones, then for each of the two people two legs of STATIONS places, four to a matrix, then for each the ground under a skirt: heights at eight places from behind to in front, left and right. Then fifteen finger joints a hand (arms/fingers.ts), hers and then his, left and then right. */
export const FINGER_ROW = 2 * BONES + STATIONS + 2, /** And how the hips and either thigh and shin have moved since the last frame, for the cloth that goes with them. */ MOVED_ROW = FINGER_ROW + 60, TUCK_ROW = MOVED_ROW + 10, /** Each of the two: what they sit on, and how firmly a skirt is held to them (SOLID). */ /** The two bunches of a skirt each of them has taken up (town/bunch.ts): where, and how big. */ BUNCH_ROW = TUCK_ROW + 4, /** Last, the two ends of each forearm, which turn less and more than its bone does. */ TWIST_ROW = BUNCH_ROW + 4, BONE_ROWS = TWIST_ROW + 8;
const BIND = /* wgsl */ `
struct Row { a: vec4f };
fn skinned(ids: u32, share: u32) -> mat4x4f { let w = unpack4x8unorm(share); return bones[ids & 255u] * w.x + bones[(ids >> 8u) & 255u] * w.y + bones[(ids >> 16u) & 255u] * w.z + bones[ids >> 24u] * w.w; }`;
/** The breeze is not even: the same gusts for hair and cloth. */
export const GUST = /* wgsl */ `fn gust(p: vec3f, t: f32) -> f32 { return 0.55 + 0.45 * sin(t * 0.9 + p.x * 0.7 + p.z * 0.5) * sin(t * 0.37 + 1.7) + 0.35 * sin(t * 2.3 + p.y * 3.0 + p.x * 2.0) + 0.18 * sin(t * 5.1 + p.x * 9.0 + p.y * 7.0); }`;

/** The water somebody is in, for hair and cloth: which way it goes at a point, and in w how far under that point is, 0 to 1. It comes in the corners of the head's matrix nothing else reads (town/person.ts, soak). */
export const WATER = /* wgsl */ `fn water(p: vec3f, who: u32) -> vec4f { let H = F.head[who]; if (H[0].w < 1.0) { return vec4f(0.0); } return vec4f(H[1].w, 0.0, H[2].w, saturate((H[0].w - 1000.0 - p.y) / 0.08)); }
/** Metres the floor under them has taken them this frame, in a train or a lift: their clothes and hair go along, and so does the air. In the same places as the water, out of it. */ fn borne(who: u32) -> vec3f { let H = F.head[who]; if (H[0].w >= 1.0) { return vec3f(0.0); } return vec3f(H[1].w, 0.0, H[2].w); }`;
/**
 * What somebody in a skirt sits on, solid to the cloth. For now a bicycle, in its own measures (town/bicycle.ts): two wheels in their guards, chain and chainring, the tubes, the carrier and the saddle.
 * It is thin, so cloth goes back out on the side it hangs. Or the seat of a car, behind its steering wheel (underWheel). K[2]: whether there is one, where its saddle is (up, back), and 1 where all of the cloth is on its left.
 */
const SOLID = /* wgsl */ `
fn offRod(q: vec3f, a: vec3f, b: vec3f, r: f32, s: f32) -> vec3f { let d = b - a; let c = a + d * clamp(dot(q - a, d) / dot(d, d), 0.0, 1.0); let e = q - c; let l = length(e); if (l >= r) { return q; } return c + normalize(e + vec3f(s * 0.02, 0.004, 0.0)) * r; }
/** Which side of it cloth is on: where it hung, or where it was brought (sideNow). */
fn across(x: f32, up: f32) -> f32 { return select(x, sin(up - 10.0), up > 1.0); }
/** Cloth over a lap in a car lies under the steering wheel, never through it: whatever has come into the disc of the rim, or gone in past it, goes down under the rim where that hangs over it. q is from the wheel's middle, z towards her; K[3].zw how far its top leans away and how big it is. */
fn underWheel(q: vec3f, K: mat4x4f) -> vec3f {
  let R = K[3].w; let c = cos(K[3].z); let s = sin(K[3].z); if (abs(q.x) >= R) { return q; } let past = q.y * s + q.z * c; if (past > 0.022 || past < -0.30) { return q; }
  return vec3f(q.x, min(q.y, max((q.z * s - sqrt(R * R - q.x * q.x)) / c, -0.45)), q.z);
}
fn offSeat(p: vec3f, x: f32, who: u32) -> vec3f {
  let K = bones[${TUCK_ROW}u + who * 2u]; if (K[2].x < 0.5) { return p; } let B = bones[${TUCK_ROW}u + who * 2u + 1u]; var q = (B * vec4f(p, 1.0)).xyz; if (K[2].x > 1.5) { return p + (underWheel(q, K) - q) * mat3x3f(B[0].xyz, B[1].xyz, B[2].xyz); } if (abs(q.x) > 0.2 || q.y > 1.1 || abs(q.z) > 1.2) { return p; } let was = q; let s = select(select(-1.0, 1.0, x >= 0.0), 1.0, K[2].w > 0.5);
  q = offRod(q, vec3f(0.0, K[2].y - 0.045, 0.09 - K[2].z), vec3f(0.0, K[2].y - 0.045, -0.09 - K[2].z), 0.065, s); q = offRod(q, vec3f(0.0, 0.285, 0.0), vec3f(0.0, K[2].y - 0.06, -K[2].z), 0.030, s);
  /* The two that sweep down from the head are bent: each in short lengths, within a centimetre of where it is. */ let T = array(vec2f(0.735, 0.432), vec2f(0.475, 0.215), vec2f(0.285, 0.0), vec2f(0.815, 0.401), vec2f(0.619, 0.261), vec2f(0.487, 0.100), vec2f(0.425, -0.054)); for (var i = 0u; i < 6u; i++) { if (i != 2u) { q = offRod(q, vec3f(0.0, T[i].x, T[i].y), vec3f(0.0, T[i + 1u].x, T[i + 1u].y), 0.027, s); } }
  q = offRod(q, vec3f(0.0, 0.70, 0.46), vec3f(0.0, 0.98, 0.37), 0.040, s);
  q = offRod(q, vec3f(-0.02, 0.748, -0.26), vec3f(-0.02, 0.748, -0.62), 0.055, s); q = offRod(q, vec3f(0.02, 0.748, -0.26), vec3f(0.02, 0.748, -0.62), 0.055, s);
  for (var i = 0u; i < 3u; i++) { let c = array(vec4f(0.347, -0.46, 0.385, 0.078), vec4f(0.347, 0.64, 0.385, 0.040), vec4f(0.300, 0.0, 0.110, 0.080))[i]; let d = vec2f(q.y - c.x, q.z - c.y); let l = max(length(d), 1e-4); if (abs(q.x) >= c.w || l >= c.z) { continue; } let side = c.w - s * q.x; let out = c.z - l; if (out < side && i < 2u) { q.y += d.x / l * out; q.z += d.y / l * out; } else { q.x = s * c.w; } }
  return p + (q - was) * mat3x3f(B[0].xyz, B[1].xyz, B[2].xyz);
}`;
/** Where the body would carry each point of the cloth, and how far it may stray. */
export const NET_GOAL = BIND + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&net0) / ${NET_ROWS}u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; let a = net0[r]; let b = net0[r + 1u]; let c = bitcast<vec4u>(net0[r + 2u]); let at = a.xyz; let M = skinned(c.x, c.y);
  goal[id.x * 2u] = vec4f((M * vec4f(at, 1.0)).xyz, a.w); /* How far a point may sink in is what it stood off the body where it was made. Taken up over the seat it is given no more than cloth there has, or the shorts come out through it. */ var deep = b.w; /* The band of the shorts and the tail of a tucked top have to stay under it as well, not the skin alone. */ if (c.z > 0u) { deep *= 1.0 - 0.5 * smoothstep(0.66, 0.78, at.y); } if (c.z > 0u && at.y != a.y) { deep = min(deep, max(0.003, (0.80 - at.y) * 0.25) + max(0.0, 0.62 - at.y) * 20.0); }
  goal[id.x * 2u + 1u] = vec4f(normalize((M * vec4f(b.xyz, 0.0)).xyz), deep);
}`;
/** One step of the cloth on its own: it keeps going, falls, and the air it moves through pushes on its face. Its own swinging dies away, and what lies against a leg goes with the leg until it is pulled harder than it grips. */
export const NET_STEP = GUST + WATER + /* wgsl */ `
fn moved(x: vec3f, part: u32) -> vec3f { return (bones[${MOVED_ROW}u + part] * vec4f(x, 1.0)).xyz - x; }
/** Held by a leg: how firmly in w, and that leg's movement there this frame. */
fn held(x: vec3f, who: u32) -> vec4f {
  var o = vec4f(0.0); for (var leg = 0u; leg < 2u; leg++) { let m = ${2 * BONES}u + who * ${STATIONS / 2}u + leg * ${STATIONS / 4}u; var a = bones[m][0]; if (a.w <= 0.0) { return o; } for (var s = 1u; s < ${STATIONS}u; s++) {
    let b = bones[m + s / 4u][s & 3u]; let d = b.xyz - a.xyz; let t = clamp(dot(x - a.xyz, d) / max(dot(d, d), 1e-6), 0.0, 1.0); let off = distance(x, a.xyz + d * t) - mix(a.w, b.w, t); let on = 1.0 - smoothstep(0.014, 0.026, off); if (on > o.w) { o = vec4f(moved(x, who * 5u + 1u + leg * 2u + select(0u, 1u, s > 4u)), on); } a = b; } } return o;
}
/** Where cloth held to her legs lies: along the thighs, and from the knee down along the shins. Carried as it hangs, by hips and thighs alone, the hem of a dress goes straight on past a bent knee, up into the air. */
fn along(p: vec3f, g: vec3f, B: u32) -> vec3f { let q = vec4f(p, 1.0); let left = smoothstep(-0.10, 0.10, p.x); let thigh = mix((bones[B + 16u] * q).xyz, (bones[B + 13u] * q).xyz, left); let shin = mix((bones[B + 17u] * q).xyz, (bones[B + 14u] * q).xyz, left); return mix(mix(shin, thigh, smoothstep(0.42, 0.54, p.y)), g, smoothstep(0.70, 0.85, p.y)); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; let x = now[id.x].xyz;
  if (F.flags.y > 0.5 || F.clock.z > 0.5) { now[id.x] = vec4f(g.xyz, 1.0); was[id.x] = now[id.x]; return; }
  let r = id.x * ${NET_ROWS}u; var flags = bitcast<vec4u>(net0[r + 2u]); flags.w &= 255u; let skirt = flags.z > 0u; let made = net0[r + 12u]; let calm = net0[r + 13u].x;
  /* In a car the air goes along with her, and so does the cloth: it is worked out from where she sits, or at speed it is left behind. */ let within = skirt && bones[${TUCK_ROW}u + flags.w * 2u][2].x > 1.5; let go = select(borne(flags.w), moved(x, flags.w * 5u), within);
  var v = (x - was[id.x].xyz) / F.clock.y - go / F.clock.x; let fast = length(v); if (fast > 9.0) { v *= 9.0 / fast; } let dt = F.clock.x;
  let clutch = select(0.0, bones[${TUCK_ROW}u + flags.w * 2u][3].x, skirt); var rel = select(F.wind.xyz * gust(x, F.air.w), vec3f(0.0), within) - v; /* Coming down, the air under a skirt gets out through it and round the legs: it lifts the hem, not the whole of it over her waist. */ if (skirt) { rel.y = clamp(rel.y, -2.5, 2.5); } /* The side away from the wind hangs in the body's lee. */ let on = dot(rel, o.xyz); let push = (o.xyz * on * (0.55 + 0.25 * abs(on)) + rel * 0.25) * mix(1.0, 0.3, smoothstep(-0.3, 0.6, on)) * select(1.0, made.w * (1.0 - 0.8 * clutch), skirt);
  /* Under water it weighs next to nothing, and goes where the water goes: at once across its face, slowly along it. */ let wet = water(x, flags.w); let past = wet.xyz - v; let face = o.xyz * dot(past, o.xyz);
  /* Cotton by the yard has weight: air swings it, but does not hold it up like a parachute when she comes down. */
  var dry = (v + (push * vec3f(1.5, select(1.5, 0.6, skirt), 1.5) + vec3f(0.0, -9.8, 0.0)) * dt) * exp(-0.9 * dt); /* A skirt shoved up by a knee crumples: it folds, and the folds take the speed. Kept whole, it flies on over the waist after the hips have stopped. */ if (skirt && dry.y > 0.0) { dry.y *= exp(-30.0 * dt); } if (skirt) { let hips = (moved(x, flags.w * 5u) - go) / dt; /* When they drop, the waist draws it down with them, or the hem is left up round it. */ dry += (hips - dry) * vec3f(1.0, select(0.3, 2.0, dry.y > hips.y), 1.0) * (1.0 - exp(-calm * dt)); }
  v = mix(dry, v + face * (1.0 - exp(-14.0 * dt)) + (past - face) * (1.0 - exp(-4.0 * dt)) + vec3f(0.0, -0.7, 0.0) * dt, wet.w);
  /* Held to her legs by a hand, or caught between them and what she slides over. */ if (skirt && clutch > 0.0) { v = mix(v, (along(net0[r].xyz, g.xyz, flags.w * ${BONES}u) - x - go) / dt, clutch * (1.0 - exp(-20.0 * dt))); }
  if (skirt) { let h = held(x, flags.w); if (h.w > 0.0) { let slip = v - (h.xyz - go) / dt; let l = length(slip); let hold = made.z * h.w * (9.8 * 0.6 + max(0.0, -on) * 2.0) * dt; v -= slip * min(1.0, hold / max(l, 1e-4)); } }
  /* Cloth that hangs still stays still: a long frame's fall and the pull back would keep it creeping for ever. It has to be moved, or be well on its way, before it goes on by itself. */ /* A wind wakes it. */ let stirs = max(smoothstep(0.03, 0.12, fast), max(clutch, smoothstep(1.2, 3.5, length(push)))); let awake = select(1.0, max(max(wet.w, step(1.0, pins[id.x * 2u + 1u].w)), mix(0.2, 1.0, stirs)), skirt);
  /* What a hand has hold of goes where the hand goes. */ let pin = pins[id.x * 2u]; was[id.x] = vec4f(x, 1.0); now[id.x] = vec4f(mix(x + go + v * dt * awake, pin.xyz, pin.w), 1.0);
}`;
/** The last word on a skirt that hangs still: what little is left of its creeping each frame is not worth moving it for. It rests where it was, going only with the hips. */
export const NET_REST = /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&now); if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; var flags = bitcast<vec4u>(net0[r + 2u]); flags.w &= 255u; if (flags.z == 0u || net0[r].w < 0.0035 || pins[id.x * 2u].w > 0.0) { return; }
  let x = was[id.x].xyz; /* It hangs: it goes where her waist above it goes. Turned with her hips instead, a hem swings a centimetre a second with every breath she takes. */ let top = vec3f(x.x, (bones[flags.w * ${BONES}u] * vec4f(0.0, ${WAIST}, 0.0, 1.0)).y, x.z); let to = x + (bones[${MOVED_ROW}u + flags.w * 5u] * vec4f(top, 1.0)).xyz - top; let p = now[id.x].xyz; let d = p - to; now[id.x] = vec4f(to + d * smoothstep(0.0, 0.05 * F.clock.x, length(d)), now[id.x].w);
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
/** How high cloth stands over a leg, by how far to one side of its middle it is: round it, or where it is drawn tight over it (tent), straight off it both ways. Its points lie further apart than a calf is thick in the middle: only round it, the leg would come out between two of them. */
fn over(across: f32, rr: f32, k: f32, tent: f32) -> f32 { let R = sqrt(max(rr, 0.0)); let c = sqrt(max(across, 0.0)); let round = max(0.0, sqrt(max(rr - across, 0.0)) - k) * step(across, rr); if (tent <= 0.0 || rr <= 0.0) { return round; }
  let slope = select(1.155 * R - 0.577 * c, sqrt(max(rr - across, 0.0)), c < 0.5 * R); return max(round, tent * max(0.0, slope - k) * (1.0 - smoothstep(1.8 * R, 3.0 * R, c))); }
fn outsideLegs(p0: vec3f, side0: vec3f, up_: f32, tall: f32, who: u32, gap: f32, reach: f32) -> vec3f {
  let tent = bones[${TUCK_ROW}u + who * 2u][3].y; var p = p0; for (var leg = 0u; leg < 2u; leg++) { let m = ${2 * BONES}u + who * ${STATIONS / 2}u + leg * ${STATIONS / 4}u; var a = bones[m][0]; if (a.w <= 0.0) { return p; } /* How far the thigh is lifted: with a knee at the height of her hips it is the cloth from just under her waist that lies over it. */ let along = bones[m + 1u][0].xyz - a.xyz; let lift = 0.18 * smoothstep(-0.6, 0.0, along.y / max(length(along), 1e-4)); var most = 0.0; var way = vec3f(0.0);
    /* What is held up in front of her hangs from above the thigh: a knee that comes up goes under it and lifts it, and does not part it to both sides. */ var high = side0; if (up_ > 0.0) { let f = normalize(vec3f(along.x, 0.0, along.z) + vec3f(0.0, 0.0, 1e-5)); high = normalize(side0 + vec3f(0.0, 2.0 * smoothstep(-0.88, -0.6, along.y / max(length(along), 1e-4)) * smoothstep(-0.1, 0.5, dot(side0, f)), 0.0)); }
    for (var s = 1u; s < ${STATIONS}u; s++) {
      let b = bones[m + s / 4u][s & 3u]; let d = b.xyz - a.xyz; /* A shin does that only folded back: hanging, it has the cloth in front of it. */ let side = select(side0, mix(high, side0, select(smoothstep(0.42, 0.60, -d.y / max(length(d), 1e-4)), 0.0, s < 5u)), up_ > 0.0); let t = dot(p - a.xyz, d) / max(dot(d, d), 1e-6); let past = max(0.0, max(-t, t - 1.0)) * length(d); if ((t < 0.0 && s == 1u) || past > 0.08) { a = b; continue; }
      let q = p - a.xyz - d * clamp(t, 0.0, 1.0); let u = normalize(d); let lie = dot(side, u); let flat = q - u * dot(q, u); let r = mix(a.w, b.w, clamp(t, 0.0, 1.0)) + gap; let rr = r * r - past * past;
      /* Along a leg that points above level, square to it is the wrong way up: the front would hang under it and the back lie on top. So there the front is asked further up, and the back further down. */ let l2 = lie * lie; let above = 1.5 * max(u.y, 0.0) / max(abs(lie), 0.35) * smoothstep(0.0, 0.35, abs(lie));
      let to = side + vec3f(0.0, select(-0.8 * l2 * l2 - above, 0.8 * l2 + above, lie > 0.0), 0.0); let o = normalize(to - u * dot(to, u)); let k = dot(flat, o); let across = dot(flat, flat) - k * k;
      // Past a leg that only leans, cloth is moved level: square to the leg would be upward, and a hem would climb a calf step by step.
      let lean = 1.0 - lie * lie; let o1 = normalize(side - u * lie); let k1 = dot(flat, o1); let across1 = dot(flat, flat) - k1 * k1; let level = select(smoothstep(0.2, 0.45, lean), smoothstep(0.08, 0.25, lean), s > 4u);
      let by = mix(o * over(across, rr, k, tent), side * over(across1, rr, k1, tent) / sqrt(max(lean, 0.1)), level); let up = tall - select(0.48 - 0.06 * (f32(s) - 5.0), 0.82 - 0.076 * f32(s), s < 5u); let l = length(by) * (1.0 - smoothstep(0.18, 0.32, up - lift)); if (l > most) { most = l; way = normalize(by); } a = b;
    } p += way * min(most, reach); } return p;
}
/**
 * A loose top hangs to below the hips, and a thigh that comes up takes its front along: the hem rides up and lies on top of it.
 * Asked of each corner by itself, the thigh pushed out what lay in a fold and left what stood out of one, and the hem was all bumps. So it is asked of a smooth ring
 * round the hips at nine places about the corner, up, down and to the sides, and the corner takes their mean: folds are kept, and the hem is one line.
 */
fn offThigh(p: vec3f, side: vec3f, y: f32, who: u32) -> vec3f {
  let part = smoothstep(1.12, 1.0, y); if (part <= 0.0) { return vec3f(0.0); } let P = bones[who * ${BONES}u]; let R = normalize(P[0].xyz); let ahead = normalize(P[2].xyz); let m = ${2 * BONES}u + who * ${STATIONS / 2}u; var sum = vec3f(0.0); var total = 0.0; var far = 0.0;
  for (var leg = 0u; leg < 2u; leg++) { let a = bones[m + leg * ${STATIONS / 4}u][0]; let b = bones[m + leg * ${STATIONS / 4}u + 1u][0]; let c = bones[m + (1u - leg) * ${STATIONS / 4}u][0]; if (a.w >= 0.0) { return vec3f(0.0); }
    let d = b.xyz - a.xyz; let u = normalize(d); let t = dot(p - a.xyz, d) / max(dot(d, d), 1e-6); if (t < -0.6 || t > 1.1) { continue; } let lean = dot(u, ahead); let bent = smoothstep(0.06, 0.34, lean * lean); let steep = smoothstep(0.55, 0.95, lean * lean); /* sitting */ let o = normalize(cross(u, R)) * select(-1.0, 1.0, lean > 0.0);
    // Over loose trousers, which stand that far off the leg. It lies over the thigh, falls away on the outer side, and on the inner one is stretched across to the other.
    let r = mix(-a.w, -b.w, saturate(t)) + 0.024 + 0.022 * bent + 0.030 * steep + 0.012 * bent * exp(-t * t * 12.8) /* most at the hip, where the trousers buckle up */ + select(0.036, 0.0, who == 0u) * smoothstep(0.05, 0.30, -lean) * (1.0 - 0.6 * smoothstep(0.45, 0.75, -lean)); /* and behind a leg that swings back, where the seat of them goes along: it came out through the hem */ let q = p - a.xyz - d * t; let k = dot(q, o); let x = dot(q, R) * sign(dot(a.xyz - c.xyz, R)); let w = select(-x / mix(1.15, 2.3, bent), x / 2.2, x > 0.0) / r; if (w >= 1.0) { continue; }
    // What faces another way, or hangs higher, is asked for less and less. The front goes with a thigh that comes up, never with one that swings back.
    let l0 = r * pow(1.0 - w * w, 0.75) - k - 0.30 * (1.0 - smoothstep(-0.2, 0.35, max(dot(side, o), select(-1.0, dot(side, ahead) - 0.5 * (1.0 - steep), lean > 0.0)))) - 0.25 * (1.0 - part) - 0.30 * smoothstep(0.0, -0.6, t);
    let l = 0.5 * (l0 + sqrt(l0 * l0 + 0.0009)) * saturate(l0 / 0.03 + 3.0); if (l > 0.0) { sum += o * l; total += l; far = max(far, l); } }
  return sum / max(total, 1e-5) * min(far, 0.25);
}
/** How far the higher thigh is raised in front. A loose top is pushed together over the belly then, and what play its net has came out as a buckle there; so all of it is held calmer, not a part, which made a shelf. */
fn raised(who: u32) -> f32 { let ahead = normalize(bones[who * ${BONES}u][2].xyz); let m = ${2 * BONES}u + who * ${STATIONS / 2}u; var top = 0.0; for (var leg = 0u; leg < 2u; leg++) { let a = bones[m + leg * ${STATIONS / 4}u][0]; let b = bones[m + leg * ${STATIONS / 4}u + 1u][0]; if (a.w < 0.0) { top = max(top, dot(normalize(b.xyz - a.xyz), ahead)); } } return top; }
fn overThighs(rest: vec3f, who: u32) -> vec3f {
  let her = who == 0u; let low = select(0.0, 0.116, her); /* her hips are that much lower */ let y = rest.y + low; if (y > 1.36) { return vec3f(0.0); } let G = select(vec3f(0.196, 0.155, 0.018), vec3f(0.172, 0.140, 0.018), her); let e = normalize(vec2f(rest.x / G.x, (rest.z - G.z) / G.y) + vec2f(0.0, 1e-5)); let M = bones[who * ${BONES}u];
  var hem = vec3f(0.0); var sum = vec3f(0.0); var at: array<vec3f, 3>; var side: array<vec3f, 3>;
  for (var i = 0; i < 3; i++) { let s = 0.3523 * f32(i - 1); let c = select(0.9359, 1.0, i == 1); at[i] = vec3f((e.x * c - e.y * s) * G.x, 0.0, G.z + (e.x * s + e.y * c) * G.y); side[i] = sideOf(at[i], who); hem += offThigh((M * vec4f(at[i].x, 0.87 - low, at[i].z, 1.0)).xyz, side[i], 0.87, who) * select(0.25, 0.5, i == 1); }
  let far = max(length(hem), 1e-5);
  if (y < 1.20) { for (var i = 0; i < 3; i++) { for (var j = -1; j < 2; j++) { let h = f32(j) * 0.0825; sum += offThigh((M * vec4f(at[i].x, rest.y + h, at[i].z, 1.0)).xyz, side[i], y + h, who) * f32((2 - abs(i - 1)) * (2 - abs(j))); } } sum /= 16.0; }
  // The hem takes the cloth above it along, up to the chest. All of its rise in the last hand's width was a heap of creases across the belly.
  let way = hem / far; let k = min(1.0, (1.36 - y) / 0.49); let d = far * k * mix(1.0, k, 0.6) - dot(sum, way); return sum + way * clamp(0.5 * (d + sqrt(d * d + 0.000144)) * min(1.0, k * 4.0), 0.0, far * k) * smoothstep(0.015, 0.05, far);
}
/** How much of a corner an arm carries: a sleeve hangs beside the hips and has no thigh under it. */
fn onArm(b: vec4u) -> f32 { var s = 0.0; let w = unpack4x8unorm(b.y); for (var j = 0u; j < 4u; j++) { let id = (b.x >> (8u * j)) & 0xffu; let k = id % ${BONES}u; if (id >= ${TWIST_ROW}u || (k >= 6u && k <= 8u) || (k >= 10u && k <= 12u)) { s += w[j]; } } return s; }
fn sideOf(rest: vec3f, who: u32) -> vec3f { let o = (bones[who * ${BONES}u] * vec4f(rest.x, 0.0, rest.z, 0.0)).xyz; return normalize(o + vec3f(1e-5, 0.0, 0.0)); }
/** Cloth that was taken up lies where it was brought, not the way it hung: UP is ten and which way round her that is (town/gather.ts). It is told, not found from the point, so that neighbours go out the same way. */
fn sideNow(rest: vec3f, who: u32, up: f32) -> vec3f { if (up <= 0.0) { return sideOf(rest, who); } return sideOf(vec3f(sin(up - 10.0), 0.0, cos(up - 10.0)), who); }
/** And it knows nothing of the hips it has come up to: an oval as wide and as deep as they are, and out of that. So does what was only drawn round them (slid, 0 to 1), with no rise in it: pulled straight from her waist to a hand on her other side, it would go through her hip. */
fn offGirth(p: vec3f, tall: f32, who: u32, gap: f32, up: f32, slid: f32) -> vec3f { if (up <= 0.0) { return p; } let B = bones[who * ${BONES}u]; let R = mat3x3f(B[0].xyz, B[1].xyz, B[2].xyz); let q = (p - B[3].xyz) * R; /* At the waist she is all in front of her spine. */ let high = smoothstep(0.78, 0.95, q.y); let size = mix(vec2f(0.178, 0.108), vec2f(0.140, 0.103), high) + gap; let e = vec2f(q.x, q.z - mix(0.022, 0.043, high)); /* Fuller at its corners than an oval: that is where thighs begin in front, and the seat is behind. */ let h = abs(e / size); let k = pow(h.x * h.x * h.x + h.y * h.y * h.y, 0.3333); /* What did not rise keeps clear of the band, which stays where it is sewn. */ let much = max(smoothstep(0.62, 0.70, q.y) * (1.0 - smoothstep(0.94, 1.0, q.y)) * smoothstep(0.005, 0.05, q.y - tall), smoothstep(0.58, 0.66, q.y) * (1.0 - smoothstep(0.84, 0.92, max(q.y, tall))) * slid); if (k >= 1.0 || much <= 0.0) { return p; } let to = e / max(k, 0.05) - e; return p + R * vec3f(to.x, 0.0, to.y) * much; }`;
/**
 * A skirt's threads. Each point has its own to the waist, no longer than it was woven, and the next point up it no further off than their link.
 * Neighbour to neighbour a pull gets sixteen points down in a frame, and a long skirt has more: in water, which drags, or in a slow frame, the hem was left behind on links drawn out like elastic.
 * Told straight from the waist it comes along at once, whatever the frame.
 */
const THREADS = SOLID + /* wgsl */ `
/** Length that is taken up somewhere above a point and does not hang there any more, metres (town/gather.ts): it lies in folds finer than the net. Told for every point, a little more or less than the next one's, so a hem is one line all round whoever holds it where. */
fn short_(i: u32) -> f32 { return fract(pins[i * 2u + 1u].x); }
/** A link between two points as long as it is with that gone from its height. */
fn linked(L: f32, r: u32, j: u32) -> f32 { let up = short_(r / ${NET_ROWS}u) - short_(j); if (up == 0.0) { return L; } let d = clamp(net0[r + 11u].y - net0[j * ${NET_ROWS}u + 11u].y, -L, L); let e = max(abs(d) - up * sign(d), 0.15 * abs(d)); return sqrt(L * L - d * d + e * e); }
/** Where a point of a skirt that is taken up would be if it had only gone up. */
fn aloft(j: u32) -> vec3f { return goal[j * 2u].xyz + vec3f(0.0, short_(j), 0.0); }
fn hung(p0: vec3f, r: u32, give: f32) -> vec3f {
  var thread = net0[r + 11u]; { let own = pins[(r / ${NET_ROWS}u) * 2u + 1u]; let gone = fract(own.x); if (gone > 0.0) { thread.w = max(thread.w - gone + short_(u32(thread.z)), 0.15 * thread.w); if (own.y <= 0.0) { thread.y -= gone; } } } var p = p0; let pin = goal[u32(thread.x) * 2u].xyz; let d = p - pin; let l = length(d); if (l > thread.y * give) { p = pin + d * (thread.y * give / l); }
  /* Cloth below a hand that holds it hangs from there. */ let by = pins[(r / ${NET_ROWS}u) * 2u + 1u]; if (by.y > 0.0) { let hand = src[u32(by.x)].xyz; let e = p - hand; let k = length(e); if (k > by.y * give) { p = hand + e * (by.y * give / k); } }
  let next = src[u32(thread.z)].xyz; let on = p - next; let m = length(on); if (m > thread.w * give) { p = next + on * (thread.w * give / m); } /* Nor is any of it lost where it is taken up: it does not shorten, it has to fold. */ else if (by.z > 0.0 && thread.w < 1.0) { /* Between the hands its folds are finer than the net. */ /* What no hand has under it, behind her, follows its neighbours up, or one thread of it would stay down as a spike. */ let least = thread.w * select(mix(0.9, 0.72, clamp(by.z - 1.0, 0.0, 1.0)), 0.4, by.y <= 0.0 && by.z <= 1.0); if (m < least) { p = next + (on / max(m, 1e-4)) * mix(m, least, 0.5 * min(by.z, 1.0)); } } return p;
}
/** Where a skirt would hang if the hips only held its waist: straight down from there, however they lie. Carried round with them instead, it is held up in the air behind anybody who vaults with their hips level. */
fn hangs(r: u32, B: u32) -> vec3f { let at = net0[r].xyz; let drop = max(${WAIST} - at.y, 0.0); return (bones[B] * vec4f(at.x, at.y + drop, at.z, 1.0)).xyz - vec3f(0.0, drop, 0.0); }
/** Cloth may swing out but not sink into the hips. */
fn offHips(p: vec3f, g: vec3f, o: vec4f, hang: vec3f, B: u32, tall: f32, skirt: bool) -> vec3f { /* Not at the seat: however she lies, that is there, and it lies on it. */ let under = select(0.0, min(dot(hang - g, o.xyz), 0.0) * smoothstep(0.06, 0.3, 1.0 - normalize(bones[B][1].xyz).y) * (1.0 - smoothstep(0.62, 0.72, tall)), skirt); return p + o.xyz * max(-o.w - (dot(p - g, o.xyz) - under), 0.0); }`;
/**
 * Last of all, a few times over, its threads and the body and nothing else: over a raised thigh a skirt comes up at the hem, and only taking turns finds how far.
 * The body has the last word, until the `end`: what is still longer than its cloth gives then is a leg gone somewhere in one frame, and the cloth waits for the next.
 */
export const netHang = (end: boolean): string => /* wgsl */ `
${LEGS}${THREADS}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; var p = src[id.x].xyz; var flags = bitcast<vec4u>(net0[r + 2u]); flags.w &= 255u; let g = goal[id.x * 2u];
  ${end ? "" : `/* A hem is sewn double and does not curl: what the threads and the legs push out of line, its neighbours take back. */ let stiff = max(net0[r + 12u].y * smoothstep(0.32, 0.6, net0[r + 12u].y), /* So does cloth that is taken up: soft folds as wide as its net can carry, never nicks. */ 0.8 * min(pins[id.x * 2u + 1u].z, 1.0)); if (flags.z > 0u && g.w >= 0.0035 && stiff > 0.0) { let mine = p - aloft(id.x); var others = vec3f(0.0); var count = 0.0; for (var i = 0u; i < ${LINKS}u; i++) { let two = net0[r + 3u + i / 2u]; let link = select(two.zw, two.xy, (i & 1u) == 0u); if (link.x < 0.0) { continue; } let j = u32(link.x); others += src[j].xyz - aloft(j) - mine; count += 1.0; } p += others / max(count, 1.0) * stiff; }`}
  if (flags.z > 0u && g.w >= 0.0035) { ${end ? "p = hung(p, r, 1.0 + net0[r + 12u].x);" : `let B = flags.w * ${BONES}u; p = offHips(hung(p, r, 1.0), g.xyz, goal[id.x * 2u + 1u], hangs(r, B), B, net0[r].y, true); p = offSeat(p, across(net0[r].x, pins[id.x * 2u + 1u].w), flags.w); let more = pins[id.x * 2u + 1u]; p = outsideLegs(p, sideNow(net0[r].xyz, flags.w, more.w), more.w, net0[r].y, flags.w, 0.012, 9.0); p = offGirth(p, net0[r].y, flags.w, 0.022, more.w, min(more.z, 1.0));`} }
  let pin = pins[id.x * 2u]; dst[id.x] = vec4f(mix(p, pin.xyz, pin.w), 1.0);
}`;
/** Only while some of it is held up: threads pulled every way leave it in points, and cloth has none. Each point goes to the middle of its neighbours, and the folds that are left are round. The body, once more, has the last word. */
export const NET_SOFT = /* wgsl */ `
${LEGS}${THREADS}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let r = id.x * ${NET_ROWS}u; var p = src[id.x].xyz; var flags = bitcast<vec4u>(net0[r + 2u]); flags.w &= 255u; let g = goal[id.x * 2u]; let pin = pins[id.x * 2u]; let more = pins[id.x * 2u + 1u];
  /* Which way round her it lies now, in hundreds how near it is to where it is held, and above that how far it is taken up, for what is drawn between the points. */ let kept = max(more.w, 1.0) + 100.0 * floor(50.0 * select(select(0.0, 1.0 - smoothstep(0.02, 0.13, more.y), more.y > 0.0), 1.0, pin.w > 0.5)) + 10000.0 * floor(20.0 * min(more.z, 1.0));
  if (flags.z == 0u || g.w < 0.0035 || more.z <= 0.0) { dst[id.x] = vec4f(p, kept); return; }
  let mine = p - aloft(id.x); var others = vec3f(0.0); var middle = vec3f(0.0); var count = 0.0; for (var i = 0u; i < ${LINKS}u; i++) { let two = net0[r + 3u + i / 2u]; let link = select(two.zw, two.xy, (i & 1u) == 0u); if (link.x < 0.0) { continue; } let j = u32(link.x); let q = src[j].xyz; others += q - aloft(j) - mine; middle += q - p; count += 1.0; }
  /* At an edge the middle is to one side, and going there would shorten it. */ let inside = smoothstep(8.0, 14.0, count); others /= max(count, 1.0); middle /= max(count, 1.0); /* Where the legs go different ways, what they carry is no guide to where cloth between them belongs. */ others *= 1.0 - smoothstep(0.03, 0.09, distance(others, middle)); p += mix(others, 0.5 * (others + middle), inside) * 0.7 * min(more.z, 1.0);
  /* No thread comes out longer than it was, from the waist, from a hand, or from the next point. */ var thread = net0[r + 11u]; let gone = fract(more.x); if (gone > 0.0) { thread.w = max(thread.w - gone + short_(u32(thread.z)), 0.15 * thread.w); if (more.y <= 0.0) { thread.y -= gone; } } let top = goal[u32(thread.x) * 2u].xyz; let d = p - top; let l = length(d); if (l > thread.y) { p = top + d * (thread.y / l); } if (more.y > 0.0) { let hand = src[u32(more.x)].xyz; let e = p - hand; let k = length(e); if (k > more.y) { p = hand + e * (more.y / k); } } let next = src[u32(thread.z)].xyz; let on = p - next; let m = length(on); if (m > thread.w * 1.03) { p = next + on * (thread.w * 1.03 / m); }
  /* Off the hips as it was made to be, for as long as it is still about there. */ let B = flags.w * ${BONES}u; p = mix(offHips(p, g.xyz, goal[id.x * 2u + 1u], hangs(r, B), B, net0[r].y, true), p, smoothstep(0.03, 0.09, distance(p, g.xyz))); p = outsideLegs(p, sideNow(net0[r].xyz, flags.w, more.w), more.w, net0[r].y, flags.w, 0.022, /* What was rounded off, and no more: the passes before have been out of the legs already. */ 0.05); p = offGirth(p, net0[r].y, flags.w, 0.026, more.w, min(more.z, 1.0)); dst[id.x] = vec4f(mix(p, pin.xyz, pin.w), kept);
}`;
/** Pull it back into shape: each point asks its neighbours where it should be, all at once, a dozen times over. Then out of the body. */
export const NET_HOLD = /* wgsl */ `
${LEGS}${THREADS}
/** Steps are what a long hem meets: between two places the higher one counts, or it would sink into every edge. */
fn groundAt(p: vec3f, who: u32) -> f32 {
  let B = bones[who * ${BONES}u]; let f = normalize(vec2f(B[2].x, B[2].z) + vec2f(0.0, 1e-5)); let m = bones[${2 * BONES + STATIONS}u + who]; let c = bones[who * ${BONES}u] * vec4f(0.0, 1.0, 0.0, 1.0); let d = p.xz - c.xz; let x = clamp(dot(d, f) / ${TREAD} + 3.5, 0.0, 6.999); let i = u32(x); let j = i + 1u;
  let i2 = i + 8u; let j2 = j + 8u; let a = vec2f(m[i >> 2u][i & 3u], m[i2 >> 2u][i2 & 3u]); let b = vec2f(m[j >> 2u][j & 3u], m[j2 >> 2u][j2 & 3u]); let h = select(mix(a, b, fract(x)), max(a, b), abs(a - b) > vec2f(0.06)); return mix(h.x, h.y, clamp(dot(d, vec2f(-f.y, f.x)) / 0.3 + 0.5, 0.0, 1.0));
}
fn onWay(p: vec3f, a: vec3f, b: vec3f) -> vec3f { let d = b - a; return a + d * clamp(dot(p - a, d) / max(dot(d, d), 1e-6), 0.0, 1.0); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = arrayLength(&goal) / 2u; if (id.x >= n) { return; } let g = goal[id.x * 2u]; let o = goal[id.x * 2u + 1u]; var p = src[id.x].xyz; if (g.w < 0.0035) { dst[id.x] = vec4f(g.xyz, 1.0); return; }
  let r = id.x * ${NET_ROWS}u; var flags = bitcast<vec4u>(net0[r + 2u]); flags.w &= 255u; var tug = vec3f(0.0); var total = 0.0; let mine = p - aloft(id.x); var others = vec3f(0.0); var count = 0.0; let at0 = net0[r].xyz; /* Drawn together in a hand, it folds more finely between its points than they can show: across its threads it gives. */ let squeezed = 1.0 - 0.8 * min(pins[id.x * 2u + 1u].z, 1.0);
  for (var i = 0u; i < ${LINKS}u; i++) {
    let two = net0[r + 3u + i / 2u]; let link = select(two.zw, two.xy, (i & 1u) == 0u); if (link.x < 0.0) { continue; } let d = src[u32(link.x)].xyz - p; let l = length(d); let soft = link.y < 0.0; let L = linked(abs(link.y), r, u32(link.x));
    let k = select(select(1.4, 0.55, l < L), select(0.45, 0.10, l < L), soft); let j = u32(link.x); others += src[j].xyz - aloft(j) - mine; count += 1.0; tug += d * ((l - L) / max(l, 1e-5)) * 0.5 * k * select(1.0, squeezed, l < L); total += select(1.0, 0.5, soft);
  }
  // Cloth has some body: a point gives way with its neighbours, or a skirt crumples as finely as its net and is all nicks in low sun.
  p += tug / max(total, 1.0) * 1.7 + others / max(count, 1.0) * select(0.0, max(net0[r + 12u].y, 0.7 * min(pins[id.x * 2u + 1u].z, 1.0)), flags.z > 0u);
  let more = pins[id.x * 2u + 1u]; if (flags.z > 0u) { p = outsideLegs(p, sideNow(net0[r].xyz, flags.w, more.w), more.w, at0.y, flags.w, 0.012, 9.0); p = offGirth(p, at0.y, flags.w, 0.022, more.w, min(more.z, 1.0)); }
  let B = flags.w * ${BONES}u; let hang = select(g.xyz, hangs(r, B), flags.z > 0u); p = offHips(p, g.xyz, o, hang, B, at0.y, flags.z > 0u);
  // A lifted thigh carries its whole side of a skirt with it, back and all. Cloth may stay behind, hanging from the hips; and a shin that swings back may take it further than either. So how far it strays is asked of the ways between them.
  var near = g.xyz; var low = g.y; if (flags.z > 0u) { let lies = vec4f(at0, 1.0); let h0 = (bones[B] * lies).xyz; low = min(low, min(h0.y, hang.y)); near = onWay(p, h0, g.xyz); let down = array(onWay(p, hang, g.xyz), onWay(p, hang, h0)); for (var i = 0u; i < 2u; i++) { if (distance(p, down[i]) < distance(p, near)) { near = down[i]; } }
    for (var leg = 0u; leg < 2u; leg++) { let n = onWay(p, h0, (bones[B + 14u + leg * 3u] * lies).xyz); if (distance(p, n) < distance(p, near)) { near = n; } } }
  p.y = max(p.y, low - 0.006 - 0.05 * g.w); let e = p - near; let far = length(e); let most = g.w * select(1.0, 1.3, flags.z > 0u) + 3.0 * step(1.0, pins[id.x * 2u + 1u].w); /* A skirt has to be let ride over a leg at a run. */ if (far > most) { p = near + e * (most / far); }
  // Out of the shins last of all: whatever else a skirt does, it does not go through a calf.
  if (flags.z > 0u) { p = outsideLegs(p, sideNow(net0[r].xyz, flags.w, more.w), more.w, at0.y, flags.w, 0.012, 9.0); p = offGirth(p, at0.y, flags.w, 0.022, more.w, min(more.z, 1.0)); }
  if (flags.z > 0u) { p = offSeat(p, across(net0[r].x, pins[id.x * 2u + 1u].w), flags.w); p.y = max(p.y, groundAt(p, flags.w) + 0.005); }
  let pin = pins[id.x * 2u]; dst[id.x] = vec4f(mix(p, pin.xyz, pin.w), 1.0);
}`;
const LINK = /* wgsl */ `
fn packed(n: vec3f) -> f32 { return bitcast<f32>(pack4x8snorm(vec4f(n, 0.0))); }
fn unpacked(w: f32) -> vec3f { return unpack4x8snorm(bitcast<u32>(w)).xyz; }`;
/** Every vertex: bones, then a face's sixteen shapes (two a row, tools/person/pack.py) or an eye's turn, or the cloth's own wandering. */
/**
 * Folds that come and go with the pose, finer than the net under the cloth: heaped behind a bent knee and inside a bent elbow, slanting up from the fork
 * over a raised thigh, one long crease under the seat of the leg that stands or trails. Outward only, so nothing under the cloth comes through.
 * Said of the body at rest: which way is out from the limb, and how far.
 */
const FOLDS = /* wgsl */ `
fn heaped(t: f32) -> f32 { let c = abs(cos(t * 3.1416)); return 1.0 - c * c * c; }
fn folds(r: vec3f, who: u32) -> vec3f {
  let o = who * ${BONES}u; let her = who == 0u; let s = select(-1.0, 1.0, r.x > 0.0); let x = abs(r.x); let left = r.x > 0.0;
  let hip = select(vec3f(0.109, 0.943, 0.0), vec3f(0.094, 0.827, 0.017), her); let knee = select(vec3f(0.152, 0.524, 0.028), vec3f(0.133, 0.461, 0.048), her); let foot = select(vec3f(0.198, 0.088, 0.017), vec3f(0.163, 0.084, 0.030), her);
  let arm = x > select(0.165, 0.140, her) && r.y > mix(hip.y, knee.y, 0.15) && x > mix(0.215, 0.165, smoothstep(hip.y, hip.y + 0.45, r.y));
  if (arm) { let e = select(vec3f(0.232, 1.152, 0.0), vec3f(0.179, 1.037, 0.009), her); let u = bones[o + select(10u, 6u, left)]; let l = bones[o + select(11u, 7u, left)]; let bend = saturate(1.0 - dot(u[1].xyz, l[1].xyz)); if (bend < 0.02) { return vec3f(0.0); }
    let d = vec2f(x, r.z) - e.xz - vec2f(0.0, 0.06 * saturate((e.y - r.y) / 0.2)); let out_ = d / max(length(d), 0.01); let inside = smoothstep(-0.1, 0.8, out_.y); let y = r.y - e.y; let near = exp(-y * y / 0.0075); return vec3f(out_.x * s, 0.0, out_.y) * (0.011 * smoothstep(0.02, 0.6, bend) * inside * near * heaped((y + 0.010 * sin(r.x * 38.0 + s) + 0.006 * out_.x) / 0.034)); }
  let t = bones[o + select(16u, 13u, left)]; let h = bones[o + select(17u, 14u, left)]; let P = bones[o]; let bend = saturate(1.0 - dot(t[1].xyz, h[1].xyz)); let raise = -dot(t[1].xyz, P[2].xyz); if (r.y > hip.y + 0.09) { return vec3f(0.0); }
  let up = r.y > knee.y; let c = select(mix(foot, knee, saturate((r.y - foot.y) / (knee.y - foot.y))), mix(knee, hip, saturate((r.y - knee.y) / (hip.y - knee.y))), up); let d = vec2f(x, r.z) - c.xz; let out_ = d / max(length(d), 0.02); let behind = smoothstep(0.25, -0.65, out_.y); let front = smoothstep(-0.1, 0.7, out_.y); let y = r.y - knee.y; var f = 0.0;
  f += 0.0135 * smoothstep(0.03, 0.75, bend) * behind * exp(-y * y / 0.0085) * heaped((y + 0.012 * sin(x * 31.0 + 1.0 + s) + 0.010 * out_.x) / 0.040); // behind the knee
  let fork = r.y - (hip.y - 0.10); let slant = fork - 0.75 * (x - 0.02); // out and up from the fork
  f += 0.0100 * smoothstep(0.12, 0.8, raise) * front * exp(-pow((fork - 0.07) / 0.085, 2.0)) * heaped((slant + 0.008 * sin(x * 44.0 + s)) / 0.046);
  f += 0.0060 * smoothstep(0.10, 0.6, bend + max(raise, 0.0)) * front * smoothstep(knee.y + 0.03, knee.y + 0.12, r.y) * smoothstep(hip.y - 0.08, hip.y - 0.20, r.y) * heaped((r.y * 0.75 - x * 0.95 + 0.3) / 0.085); // long ones from the inside of the thigh to the outside of the knee
  let under = fork + 0.015 + 0.55 * (x - 0.09) * (x - 0.09) / 0.09; f += 0.0095 * smoothstep(-0.02, 0.35, -raise) * behind * (exp(-pow((under + 0.022) / 0.014, 2.0)) + 0.6 * exp(-pow((under + 0.068 + 0.25 * (x - 0.09)) / 0.016, 2.0))); // under the seat
  return vec3f(out_.x * s, 0.0, out_.y) * f;
}`;
export const POSE = BIND + SOLID + LINK + LEGS + FOLDS + PLAY_WGSL + /* wgsl */ `
/** Where a fist has hold of a skirt, the cloth round it is drawn in to it: folds that run out from the hand every way, sharp by it and gone two hands' widths off. */
fn fanned(w: vec3f, side: vec3f, who: u32) -> f32 {
  var f = 0.0; for (var k = 0u; k < 2u; k++) { let B = bones[${BUNCH_ROW}u + who * 2u + k]; let size = length(B[0].xyz); if (size < 0.1) { continue; } let d = w - (B * vec4f(${BUNCH_AT.join(", ")}, 1.0)).xyz; let l = length(d); if (l > 0.42) { continue; }
    let a = atan2(dot(d, normalize(cross(vec3f(0.0, 1.0, 0.0), side))), d.y); let c = abs(cos(4.5 * a + 0.5 * sin(3.0 * a + f32(k)) + 0.9 * f32(k))); f += size * 0.020 * smoothstep(0.03, 0.09, l) * (1.0 - smoothstep(0.12, 0.42, l)) * c * (0.75 + 0.25 * sin(2.0 * a + 1.0)); }
  return f;
}
fn looking(r: vec3f, a: vec2f) -> vec3f { let u = vec3f(r.x, r.y * cos(a.y) + r.z * sin(a.y), r.z * cos(a.y) - r.y * sin(a.y)); return vec3f(u.x * cos(a.x) + u.z * sin(a.x), u.y, u.z * cos(a.x) - u.x * sin(a.x)); }
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(num_workgroups) groups: vec3u) {
  let i = id.x + id.y * groups.x * 64u; if (i >= arrayLength(&bind)) { return; } let r = rest[i]; let b = bind[i]; var p = r.xyz; var n = unpacked(r.w); let M = skinned(b.x, b.y);
  if (b.z != 0u && b.z < 0x80000000u) {
    let k = (b.z & 0x1fffffffu) - 1u; let who = b.w * 6u; let bare = b.z == 0x20000000u; /* skin of a head that no shape moves */
    if ((b.z & 0x40000000u) != 0u) { let c = bitcast<vec4f>(aux[k]).xyz; let e = F.face[who + 4u].xy; p += looking(c, e) - c; n = looking(n, e); }
    else { let near = F.play[b.w * ${PLAY_ROWS}u].w > 0.5; if (near) { p = played(p, &n, b.w); } for (var j = select(0u, 16u, bare); j < 16u; j++) { var a = F.face[who + j / 4u][j & 3u]; if (near) { a *= uneven(j, r.x, b.w); } if (abs(a) < 0.002) { continue; } let two = aux[k + j / 2u]; let w = bitcast<vec2i>(select(two.zw, two.xy, (j & 1u) == 0u)); let z = bitcast<i32>((bitcast<u32>(w.x) >> 26u) | (bitcast<u32>(w.y) << 6u));
      p += vec3f(vec3i(extractBits(w.x, 0u, 13u), extractBits(w.x, 13u, 13u), extractBits(z, 0u, 13u))) * (0.04 / 4095.0 * a); n += vec3f(vec3i(extractBits(w.y, 7u, 8u), extractBits(w.y, 15u, 8u), extractBits(w.y, 23u, 8u))) * (2.0 / 127.0 * a); } }
  }
  var w = (M * vec4f(p, 1.0)).xyz;
  if (b.z >= 0x80000000u) { let s = aux[b.z & 0x1fffffffu]; let q = unpack4x8unorm(s.z); let at = vec4u(s.x & 0xffffu, s.x >> 16u, s.y & 0xffffu, s.y >> 16u); /* Cloth that lies on a thigh may slide on it and lift off it, but does not swing into it. */ var on = vec3f(0.0); var calm = 1.0; if ((b.z & 0x40000000u) != 0u) { let own = 1.0 - onArm(b); if (own > 0.02) { on = overThighs(r.xyz, b.w) * own; calm = 1.0 - 0.85 * own * smoothstep(0.15, 0.50, raised(b.w)); } } var swing = vec3f(0.0); var up = 0.0; var part = 0.0; var held = 0.0; var slid = 0.0; for (var j = 0u; j < 4u; j++) { let m = s.w + at[j]; swing += (now[m].xyz - goal[m * 2u].xyz) * q[j]; let taken = floor(now[m].w / 10000.0); slid += q[j] * taken * 0.05; let kept = now[m].w - taken * 10000.0; let near = floor(kept / 100.0); held += q[j] * near * 0.02; if (q[j] > part) { part = q[j]; up = select(0.0, kept - near * 100.0, kept - near * 100.0 > 5.0); } }  let lies = length(on); if (lies > 0.001) { let o = on / lies; swing -= o * min(dot(swing, o), 0.0) * smoothstep(0.0, 0.08, lies); } w += swing * calm;  /* Between the net's points too, where they are far apart; a turned-up hem's inner face stays inside its outer one. Only a skirt has legs to clear (person.ts sends none otherwise). */ let side = sideNow(r.xyz, b.w, up); /* The folds of what is bunched up run on into the cloth round it. */ /* But the band at the waist is sewn, and lies still. */ let sewn = smoothstep(0.945, 0.89, r.y); w += side * (0.007 * sewn * held * sin(28.0 * atan2(r.x, r.z))); if (up > 0.0) { w += side * (sewn * fanned(w, side, b.w)); /* What is taken up of its length leaves it fuller: long soft folds down to the hem. */ let a = atan2(r.x, r.z); w += side * (0.009 * slid * smoothstep(0.88, 0.45, r.y) * (sin(17.0 * a + 1.3 * sin(3.0 * a)) + 0.15 * sin(29.0 * a + 2.0))); } w = outsideLegs(w, side, up, p.y, b.w, select(0.003, 0.006, dot((M * vec4f(n, 0.0)).xyz, side) > 0.0), sewn * 0.08); w = offGirth(w, p.y, b.w, select(0.013, 0.016, dot((M * vec4f(n, 0.0)).xyz, side) > 0.0), up, slid); /* The net is clear already, and a corner that would go further is a spike; but what lies over a lifted knee is clear only at its points. */ w = offSeat(w, across(r.x, up), b.w); w += on; if ((b.z & 0x20000000u) != 0u) { w += (M * vec4f(folds(r.xyz, b.w), 0.0)).xyz; } }
  posed[i] = vec4f(w, packed(normalize((M * vec4f(n, 0.0)).xyz)));
}`;
/** The cloth's surface directions, from where its points have got to: this is what makes folds catch the light. */
export const DRAPE = LINK + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&cloth)) { return; } let i = cloth[id.x]; let k = (bind[i].z & 0x1fffffffu) + 1u; let me = posed[i]; var n = vec3f(0.0); var first = vec3f(0.0); var last = vec3f(0.0); var have = false;
  for (var j = 0u; j < 8u; j++) { let v = aux[k + j / 4u][j & 3u]; if (v == 0xffffffffu) { break; } let d = posed[v].xyz - me.xyz; if (have) { n += cross(last, d); } last = d; have = true; }
  let l = length(n); if (l < 1e-9) { return; } n /= l; let old = unpacked(me.w); if (dot(n, old) < 0.0) { n = -n; } /* Hanging quietly it keeps more of the smooth folds it was made with: the net's own are coarse in low sun. */ posed[i].w = packed(normalize(mix(old, n, mix(0.9, 0.6, smoothstep(0.7, 0.95, dot(n, old))))));
}`;
