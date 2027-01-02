// The frame's compute passes, in the order they run. Each is its WebGL twin's body
// (lighting/trace.ts, probes.ts, denoise.ts, compose.ts, render/exposure.ts, output.ts):
// change one, change the other. Row 0 is the bottom of the picture throughout, as in
// WebGL; only the last pass turns it over.
import { cellOf, GRID } from "../lighting/lights.js";
import { DIM, PROBE_RAYS as RAYS } from "../lighting/probes.js";
import { WAXY_ROUGH } from "./leaf.wgsl.js"; import { GROOVED_WGSL } from "./stillsteel.wgsl.js";
import { LEAF_ROUGH, SATIN_ROUGH, STREET_ROUGH, WATER_ROUGH } from "./surfaces.wgsl.js";
import { EYE_AT } from "./folk.wgsl.js";
import { seaLook } from "./sea.wgsl.js";
import { RAYS_WGSL, SKY_VIEW_WGSL, SKY_WGSL, SURFACE_WGSL } from "./light.wgsl.js";

/** Whether somebody in the water is near this pixel. */ const BESIDE = `fn beside(c: vec2i) -> bool { let a = vec2f(c) - F.bathers[0].xy; let b = vec2f(c) - F.bathers[1].xy; return dot(a, a) < F.bathers[0].z || dot(b, b) < F.bathers[1].z; }\n`;
/** The same shader for when nobody is in the water: only to ask costs a fifth of a millisecond over the whole picture. */ export const nobody = (code: string): string => { if (!code.includes(BESIDE)) throw new Error("this shader does not ask who is beside"); return code.replace(BESIDE, "fn beside(c: vec2i) -> bool { return false; }\n"); };
const PIXEL = seaLook("skySamp") + BESIDE + /* wgsl */ `
struct Pixel { at: vec2i, P: vec3f, N: vec3f, O: vec3f, view: vec3f, coat: Coat, u: vec2f, pick: f32, sky: bool, skin: bool, worn: bool, silt: f32, thin: bool, leaf: bool, water: bool, sea: bool, metal: bool, wet: bool, gap: f32 };
// Skin's roughness is a number nothing else in the town has: that is how a pass knows it.
const SKIN = 0.531;
// Sun through what is thin (an ear, the edge of a nose), and only from behind: where skin merely turns from the sun the ray is out again at once, and that is no thin place. How thick it is along the way to the light is a ray's answer too.
fn through(p: Pixel) -> vec3f {
  let c = dot(p.N, F.keyDir.xyz); if (!p.skin || c > -0.12 || F.keyDir.y < 0.0) { return vec3f(0.0); } let h = trace(p.P - p.N * 0.0012, F.keyDir.xyz, 0.03); /* A way out, not in: a chin is held a little back in the rays' copy (person.ts). */ if (!h.found || !back_) { return vec3f(0.0); }
  return F.keyColour.rgb * 0.40 * smoothstep(0.12, 0.55, -c) * exp(-h.t / vec3f(0.0048, 0.0016, 0.0009)) * transmitted(p.P + F.keyDir.xyz * (h.t + 0.004), F.keyDir.xyz, 3000.0);
}
/** Thin cotton with the sun behind it: some comes through the far side of the garment and this one, a little yellower. The ray starts past the wearer, whose stiff copy is no guide to where cloth hangs. */
fn sheer(p: Pixel) -> vec3f { if (!p.thin || F.keyDir.y < 0.0) { return vec3f(0.0); } let c = dot(p.N, F.keyDir.xyz); if (c > -0.04) { return vec3f(0.0); } return F.keyColour.rgb * vec3f(0.080, 0.074, 0.064) * smoothstep(0.04, 0.6, -c) * transmitted(p.P + F.keyDir.xyz * 0.5, F.keyDir.xyz, 3000.0); }
/**
 * How far round its circle each pixel's rays have gone by this frame. These two steps cover it evenly whether a pixel is
 * asked every frame, every second or every fourth. Check a new pair at all three: one that is even every frame can creep
 * every fourth, and settled walls then show each pixel's own offset as a weave.
 */
fn onward(f: u32) -> vec2f { return vec2f(f32(f * 2958027371u), f32(f * 1685603177u)) / 4294967296.0; }
/** Whose skirt a piece of cloth may be: the nearer of the two people, if it faces out from them. The lining still has the skirt round it, and its shade. */
fn skirtOf(P: vec3f, N: vec3f) -> f32 {
  let a = P - (F.head[0] * vec4f(0.0, 1.0, 0.0, 1.0)).xyz; let b = P - (F.head[1] * vec4f(0.0, 1.0, 0.0, 1.0)).xyz; let first = dot(a.xz, a.xz) < dot(b.xz, b.xz); let d = select(b.xz, a.xz, first);
  /* In metres, not by angle: cloth swung in between the legs passes under the head, and a hair past it is still the outside. */ if (dot(d, d) > 1.4 || dot(d, N.xz) < -0.09) { return 0.0; } return select(2.0, 1.0, first);
}
fn pixelAt(at: vec2i) -> Pixel {
  var p: Pixel; p.at = at; let depth = textureLoad(gDepth, at, 0); p.sky = depth <= 0.0; if (p.sky) { return p; }
  let c = vec2f(at) + 0.5; p.P = worldAt(c / F.size.xy, depth); var view = p.P - F.eye.xyz; let dist = length(view); view /= dist; p.view = view; p.gap = dist;
  let turned_ = textureLoad(gMotion, at, 0).xy; p.metal = metalAt(turned_); p.wet = wetAt(turned_); p.N = octDecode(turned_); let seen = textureLoad(gColour, at, 0); p.sea = abs(seen.a - encodeSurface(${WATER_ROUGH}, 0.0)) < 0.002 && seen.g > 0.5; p.silt = seen.b * seen.b;
  // The far side of a wave still faces up, not down: what is turned away is only turned back to the edge. From under the water it is the surface's other side.
  /* So has cloth that turns away at an outline, between one corner's way of facing and the next: turned right round, the pixels there were lit from behind her, one by one, and the outline came out in steps. */ let cloth_ = decodeSurface(seen.a).rough; let round_ = abs(cloth_ - 0.98) < 0.012 || abs(cloth_ - ${STREET_ROUGH}) < 0.003 || abs(cloth_ - ${SATIN_ROUGH}) < 0.003;
  if (dot(p.N, view) > 0.0) { if ((p.sea && F.sea.z <= 0.0) || round_) { p.N = normalize(p.N - view * (dot(p.N, view) + 0.03)); } else { p.N = -p.N; } }
  p.coat = decodeSurface(textureLoad(gColour, at, 0).a);
  // Skin is drawn and traced as one shape, so a ray may start close to it: a nose shades a cheek.
  p.skin = abs(p.coat.rough - SKIN) < 0.003; // Cloth on somebody has moved away from the stiff copy the rays know: start well clear of it.
  p.thin = abs(p.coat.rough - 0.98856) < 0.003; let worn = p.thin || abs(p.coat.rough - 0.98) < 0.003 || abs(p.coat.rough - ${SATIN_ROUGH}) < 0.003; /* Of somebody in the street the rays know a plainer shape, a centimetre and more off the drawn one, and in fewer moments: from too near, its flat faces lay on their clothes as hard black and white patches. */ let street = abs(p.coat.rough - ${STREET_ROUGH}) < 0.003; p.worn = worn || street; p.leaf = abs(p.coat.rough - ${LEAF_ROUGH}) < 0.003 || abs(p.coat.rough - ${WAXY_ROUGH}) < 0.003; p.water = abs(p.coat.rough - ${WATER_ROUGH}) < 0.003; // The rays know a body as stiff pieces, which stand proud of the skin where a joint bends: start clear of them. A face is one piece, and exact.
  if (worn) { leave = skirtOf(p.P, p.N); }
  let close = select(0.024, 0.003, min(distance(p.P, (F.head[0] * vec4f(${EYE_AT("0", "0u")}, 1.0)).xyz), distance(p.P, (F.head[1] * vec4f(${EYE_AT("2", "1u")}, 1.0)).xyz)) < 0.17);
  p.O = p.P + p.N * (select(select(0.02, 0.045, p.worn), close, p.skin) + dist * 0.0011) - view * (select(0.004, 0.001, p.skin) + dist * 0.0006);
  // What is held up to the eye is traced as it is drawn, and is full of small things that shade each other.
  if (dist < 1.1 && !p.worn && !p.skin && !p.sea) { p.O = p.P + p.N * (0.0008 + dist * 0.0012) - view * 0.0004; }
  // Teeth: some light comes through and round the lips, so they are not cut off by them as by a wall.
  if (dist < 1.1 && abs(p.coat.rough - 0.2) < 0.004 && close < 0.004) { p.O = p.P + p.N * 0.011 - view * 0.001; }
  if (p.sea) { p.O = p.P + vec3f(0.0, 0.03 + dist * 0.0009, 0.0) - view * (select(0.004, 0.03, dist < 12.0) + dist * 0.0006); } // Straight up: its foam may lean into the sand it lies on.
  p.u = fract(vec2f(spread(c, 0.0), spread(c.yx + 31.7, 17.0)) + onward(u32(F.eye.w))); p.pick = fract(spread(c + vec2f(19.4, 71.2), 0.0) + f32(u32(F.eye.w) * 2811092591u) / 4294967296.0); return p;
}
fn lightHit(P: vec3f, n: vec3f) -> vec3f {
  // One shadow ray for what a ray has landed on: the sun or a lamp, by turns.
  let near = probeLight(P + n * 0.25, n, 0.667) * open_;
  // Mostly the lamps after dark, when the moon has little to say.
  let q = clamp(dot(F.keyColour.rgb, vec3f(0.33)), 0.12, 0.5); if (rnd() < q) { let a = rnd(); return near + keyLight(P, n, vec2f(a, rnd()), 260.0) / q; }
  let a = rnd(); let b = rnd(); return near + lampLight(P, n, vec3f(a, b, rnd())) / (1.0 - q);
}
/** What comes from a way with nothing near in it. High up the probes have only just been put down, and know nothing the sky does not. */
fn beyond(e: vec3f, d: vec3f) -> vec3f { if (e.y < 160.0 && probeRing(e) >= 0) { return probeLight(e, d, 1.0); } return skyRadiance(d); }
/** Inside a cabin or a flight deck: one more ray says how much of the sky, or of a lit seat, that place sees. */
fn within(P: vec3f, n: vec3f) -> vec3f { let a = rnd(); let d = cosineDir(n, vec2f(a, rnd())); let h = trace(P, d, 12.0); if (!h.found) { return beyond(P + d * 12.0, d); }
  // What it lands on in a room is lit in its turn by the sun or a lamp: the patch of sun on a floor lights the wall that lights the ceiling. Past that, a little of the sky stands for all the turns not followed.
  if (indoors(h)) { let at = P + d * h.t + h.normal * 0.004; let q = clamp(dot(F.keyColour.rgb, vec3f(0.33)), 0.12, 0.5); var l: vec3f; if (rnd() < q) { let u = rnd(); l = keyLight(at, h.normal, vec2f(u, rnd()), 260.0) / q; } else { let u = rnd(); let w = rnd(); l = lampLight(at, h.normal, vec3f(u, w, rnd())) / (1.0 - q); } return emissionOf(h) + h.albedo * (skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.06 + min(l, vec3f(8.0))); }
  return emissionOf(h) + h.albedo * skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.35; }
fn lit(h: Hit, P: vec3f) -> vec3f { if (!indoors(h)) { return lightHit(P, h.normal); } let q = clamp(dot(F.keyColour.rgb, vec3f(0.33)), 0.12, 0.5); let near = within(P, h.normal); if (rnd() < q) { let a = rnd(); return near + keyLight(P, h.normal, vec2f(a, rnd()), 260.0) / q; } let a = rnd(); let b = rnd(); return near + lampLight(P, h.normal, vec3f(a, b, rnd())) / (1.0 - q); }
/** The same with both asked: in a mirror a point is seen itself, and a guess between sun and lamps never quite settles. */
fn lightSeen(P: vec3f, n: vec3f, inside: bool) -> vec3f { var near = vec3f(0.0); if (inside) { near = within(P, n); } else { near = probeLight(P + n * 0.25, n, 0.667) * open_; } let a = rnd(); let b = rnd(); let c = rnd(); return near + keyLight(P, n, vec2f(a, b), 260.0) + lampLight(P, n, vec3f(b, c, a)); }
/** A number of the frame: any run of frames covers 0 to 1 evenly, so a memory of a few frames holds nearly the same sum whichever frames they are. The shift moves a pixel's run along. */
fn ofFrame(k: u32, shift: f32) -> f32 { return fract(f32((u32(F.eye.w) * k) >> 8u) / 16777216.0 + shift); }
/**
 * What lights a point seen in a mirror. Lighting it is a lottery (one lamp of many, one way round the room), and a mirror shows every pixel's own draw as a speckle its memory never stills.
 * So the lots are numbers of the frame, which a few frames cover evenly, and both the sun and the lamps are asked, two lamps half the table apart. With no shift every pixel
 * would draw the same lots and the picture would show their pattern: the shift moves a pixel's lots along, each pixel by its own amount, and the smoothing joins neighbours.
 */
fn lightMirrored(P: vec3f, n: vec3f, inside: bool, shift: vec2f) -> vec3f {
  let a = ofFrame(2654435769u, fract(shift.x + shift.y / 3.0)); let b = ofFrame(3242174889u, shift.x); let c = ofFrame(2447445414u, shift.y); let d = ofFrame(1779033704u, fract(shift.y * 3.91 + shift.x * 0.5)); let e = ofFrame(3144134277u, fract(shift.x * 7.13 + shift.y * 2.3)); var near = vec3f(0.0);
  if (inside) { let w = cosineDir(n, vec2f(b, c)); let h = trace(P, w, 12.0);
    if (!h.found) { near = beyond(P + w * 12.0, w); }
    else if (indoors(h)) { let at = P + w * h.t + h.normal * 0.004; /* A lamp's own face is left out: the lamp itself is asked below, and its face would come and go as a flash. */ near = select(emissionOf(h), vec3f(0.0), h.kind == 2u) + h.albedo * (skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.06 + min(keyLight(at, h.normal, vec2f(d, e), 260.0) + lampLight(at, h.normal, vec3f(e, a, d)), vec3f(8.0))); }
    else { near = emissionOf(h) + h.albedo * skyRadiance(vec3f(0.0, 1.0, 0.0)) * 0.35; }
  } else { near = probeLight(P + n * 0.25, n, 0.667) * open_; }
  return near + keyLight(P, n, vec2f(c, d), 260.0) + 0.5 * (lampLight(P, n, vec3f(a, d, e)) + lampLight(P, n, vec3f(fract(a + 0.5), e, d)));
}
fn turned(u: vec2f, i: i32) -> vec2f { return fract(u + vec2f(f32(i) / F.topOffset.w, f32(i) * 0.61803399)); }
/** Light in water: what lies on the bottom, dimmer and bluer the deeper it is, and the water's own glow. */
fn grain2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let h = fract(sin(vec4f(dot(i, vec2f(12.99, 78.23)), dot(i + vec2f(1.0, 0.0), vec2f(12.99, 78.23)), dot(i + vec2f(0.0, 1.0), vec2f(12.99, 78.23)), dot(i + 1.0, vec2f(12.99, 78.23)))) * 43758.5); return mix(mix(h.x, h.y, u.x), mix(h.z, h.w, u.x), u.y); }
/** What a lamp gives to the bed "deep" metres under the top at P, and to the water over it. Where the water ends, it is what it gives the sand. */
struct Sunk { bed: vec3f, water: vec3f };
fn lampUnder(p: Pixel, Q: vec3f, deep: f32, u: vec3f) -> Sunk {
  let l = pickLamp(vec3f(Q.x, p.P.y, Q.z), vec3f(0.0), u.x); if (!l.ok) { return Sunk(vec3f(0.0), vec3f(0.0)); }
  let to = l.at - p.P + (vec3f(u.y, u.z, fract(u.y * 7.0 + u.z)) - 0.5) * vec3f(0.3, 0.05, 0.3); let far = length(to); let way = to / far; let e = l.e * transmitted(p.O, way, max(far - 0.3, 0.01));
  // Light that comes in low is mostly thrown off flat water; ripples let in more. Inside it goes down at no less than 49 degrees.
  let c = max(way.y, 0.0); let k = 1.0 - max(c, 0.22); let goes = 1.0 - k * k * k * k * k; let steep = sqrt(1.0 - 0.5625 * (1.0 - c * c)); let thin = smoothstep(0.0, 0.06, deep);
  return Sunk(e * c * mix(1.0, goes, thin) * exp(-deep / steep * DRINKS), e * goes);
}
/** Foam passes light about inside: a low lamp lights it by how the wave under it leans, not by each bubble, which would only be specks. */
fn lampOnFoam(p: Pixel, u: vec3f) -> vec3f {
  let l = pickLamp(p.P, vec3f(0.0), u.x); if (!l.ok) { return vec3f(0.0); } let to = l.at - p.P + (vec3f(u.y, u.z, fract(u.y * 7.0 + u.z)) - 0.5) * vec3f(0.3, 0.05, 0.3); let far = length(to); let lean = waterAt(p.P.xz, 0.0).now.yz;
  return l.e * (0.10 + 0.75 * saturate((dot(normalize(vec3f(-lean.x, 1.0, -lean.y)), to / far) + 0.22) / 1.22)) * transmitted(p.O, to / far, max(far - 0.3, 0.01));
}
/** Lamps on ripples: the share of slopes that throw each to the eye, as for the sun. "s": how much they lean. */
fn glints(p: Pixel, s: f32, u: vec3f) -> vec3f {
  let c = ${cellOf("p.P")}; var xi = u.x; var total = 0.0; var pick = vec3f(0.0); var L = vec3f(0.0); let lamps = i32(F.more.y); let inside = all(c >= vec3i(0)) && all(c < vec3i(${GRID.join(", ")})); let b = u32((c.z * ${GRID[1]} + c.y) * ${GRID[0]} + c.x) * 3u;
  for (var i = 0; i < lamps + select(0, 12, inside); i++) {
    var l: Lamp; if (i < lamps) { l = beamAt(i, p.P, vec3f(0.0)); } else { let j = u32(i - lamps); let pair = lightGrid[b + (j >> 2u)]; let id = (select(pair.y, pair.x, (j & 2u) == 0u) >> ((j & 1u) * 16u)) & 0xffffu; if (id == 65535u) { break; } l = lampAt(id, p.P, vec3f(0.0)); }
    if (dot(l.e, vec3f(0.33)) <= 0.0) { continue; } let H = normalize(normalize(l.at - p.P) - p.view); if (H.y < 0.2) { continue; } let lean = H.xz / H.y - p.N.xz / max(p.N.y, 0.2);
    var e = l.e * 3.14 * exp(-dot(lean, lean) / (2.0 * s * s)) / (6.2832 * s * s) / (4.0 * pow(H.y, 4.0) * max(-p.view.y, 0.06)); e /= 1.0 + dot(e, vec3f(0.33)) / 4.0; /* eased off, not cut off, or the brightest are flat white patches */ let w = dot(e, vec3f(0.33)); if (w < 1e-4) { continue; } total += w; let r = w / total; if (xi < r) { pick = e / w; L = l.at; xi /= r; } else { xi = (xi - r) / (1.0 - r); }
  }
  if (total < 1e-3) { return vec3f(0.0); } let to = L - p.P; let far = length(to); return pick * total * transmitted(p.O, to / far, max(far - 0.3, 0.01));
}
/** The way into the water, followed over the picture of what was drawn before the sea was laid on it: the cloth and the limbs themselves, where the rays have only stiff copies. How far to it (nought: nothing there; less: it cannot be said, for something in front hides the way), and its colour, and which way it faces. */
struct Beneath { t: f32, colour: vec3f, normal: vec3f };
fn sunkAt(P: vec3f, d: vec3f, floor_: f32) -> Beneath {
  var o: Beneath; var was = 0.0; var s = 0.012; var c = vec2i(0);
  for (var i = 0; i < 12; i++) {
    let q = F.stillVP * vec4f(P + d * s, 1.0); let uv = q.xy / q.w * 0.5 + 0.5; if (any(uv <= vec2f(0.0)) || any(uv >= vec2f(1.0))) { o.t = -1.0; return o; } c = vec2i(uv * F.size.xy); let z = viewDepthOf(textureLoad(sunkDepth, c, 0));
    if (q.w > z) {
      if (q.w - z > 0.05 + (s - was) * 1.2) { o.t = -1.0; return o; }
      var lo = was; var hi = s; for (var k = 0; k < 4; k++) { let m = (lo + hi) * 0.5; let r = F.stillVP * vec4f(P + d * m, 1.0); let e = clamp(vec2i((r.xy / r.w * 0.5 + 0.5) * F.size.xy), vec2i(0), vec2i(F.size.xy) - 1); if (r.w > viewDepthOf(textureLoad(sunkDepth, e, 0))) { hi = m; c = e; } else { lo = m; } }
      let at = P + d * hi; if (at.y < floor_ + 0.12) { return o; } /* that is the bed */ for (var k = 0; k < 2; k++) { if (distance(at, (F.head[k] * vec4f(${EYE_AT("k * 2", "u32(k)")}, 1.0)).xyz) < 0.21) { o.t = -1.0; return o; } } /* Hair is drawn later, and is not in that picture: the copy of a head has it. */
      let g = textureLoad(sunkColour, c, 0); o.t = max(hi, 1e-3); o.colour = g.rgb * g.rgb; o.normal = octDecode(textureLoad(sunkMotion, c, 0).xy); if (dot(o.normal, d) > 0.0) { o.normal = -o.normal; } return o;
    } was = s; s *= 1.5; }
  return o;
}
/** Into the sea: the same, but where the rays no longer have the bed the waves' own map of it does, and what is thrown up in front of the light glows. */
fn seaUnder(p: Pixel, v: vec2f) -> vec3f {
  if (F.sea.z > 0.0) { return vec3f(0.0); } let d = normalize(refract(p.view, p.N, 0.75)); let w = waterAt(p.P.xz, 0.0); let sun = F.keyColour.rgb * max(0.0, F.keyDir.y) * cloudOver(p.P); let sky = skyRadiance(vec3f(0.0, 1.0, 0.0)); var lit = 1.0; let by = p.gap < 200.0 && beside(p.at); if (!by) { lit = keySeen(p.O, v); }
  var t = 60.0; var ground = vec3f(0.27, 0.235, 0.165); var sunward = 1.0; var mottle = 1.0; var swum = false; var body = vec3f(0.0); var faces = vec3f(0.0, 1.0, 0.0); let near = p.gap < 200.0; var hid = true; if (by) { let k = sunkAt(p.P, d, w.shore.x); hid = k.t < 0.0; if (k.t > 0.0) { t = k.t; swum = true; body = k.colour; faces = k.normal; } } if (near && !swum) { let h = trace(p.P - p.view * 0.03, d, 24.03); /* From a little nearer the eye, where nothing can be: from straight above, a ray by somebody's back began inside their clothes and found skin. */ if (h.found) { t = max(h.t - 0.03, 0.0); /* Only the bed is silted over; somebody swimming keeps their own colours, and is lit as the round thing they are. */ if (loose_ && !hid && t < 1.0) { t = 60.0; /* only the stiff copy is there */ } else if (loose_) { swum = true; body = h.albedo; faces = h.normal; } else { ground = select(h.albedo, mix(h.albedo, ground, 0.75), h.normal.y > 0.5); } } }
  if (swum) { ground = body; mottle = 0.0; let S = -refract(-F.keyDir.xyz, vec3f(0.0, 1.0, 0.0), 0.75); sunward = saturate(dot(faces, S) * 0.9 + 0.1) / S.y; /* Where the top meets them it climbs a little, and bends light away: a thin wet line. */ let climbs = saturate(1.0 - t / (0.012 + 0.0016 * p.gap)); ground *= 1.0 - 0.42 * climbs * climbs; }
  if (!near || t > 59.0) { let deep = max(p.P.y - w.shore.x, 0.02); t = mix(60.0, min(60.0, deep / max(-d.y, 0.25)), smoothstep(-8.9, -6.0, w.shore.x)); /* past the map of the bed there is only deep water, with no edge to be seen from the air */ }
  let gone = exp(-t * DRINKS); let deep = t * max(-d.y, 0.0); let q = p.P.xz + d.xz * t;
  if (by) { /* The light on what lies below came in some way off, where the sun goes and not where one looks in; and deeper down it comes from everywhere, so an arm's shadow is gone there. What is taller than a swimmer still shades it. */ let K = F.keyDir.xyz; let S = -refract(-K, vec3f(0.0, 1.0, 0.0), 0.75); let clear = fract(p.pick * 7.31) < smoothstep(0.25, 0.9, deep); lit = keySeen(p.O + vec3f(S.x, 0.0, S.z) / S.y * min(deep, 1.0) + select(vec3f(0.0), K * 1.1 / max(K.y, 0.2), clear), v); }
  let thin = saturate(p.P.y * 0.9) * pow(saturate(0.5 + 0.5 * dot(normalize(p.view.xz + vec2f(1e-5)), normalize(F.keyDir.xz + vec2f(1e-5)))), 2.0) * saturate(1.2 - F.keyDir.y); let glow = (sun * (0.35 + 2.2 * thin * lit) + sky) * vec3f(0.012, 0.050, 0.054);
  let fine = 1.0 - smoothstep(20.0, 70.0, p.gap); let bent = q + F.keyDir.xz * deep * 0.6 / max(F.keyDir.y, 0.3); var gather = 1.0; if (fine > 0.0) { gather = mix(1.0, 0.80 + 0.80 * netOf(bent, F.air.w) * exp(-deep * 0.3), fine * smoothstep(0.02, 0.35, deep)); }
  let sunk = lampUnder(p, vec3f(q.x, p.P.y - deep, q.y), deep, vec3f(fract(p.pick), fract(v + 0.37))); ground *= mix(1.0, 0.9 + 0.2 * grain2(q * 0.7), mottle);
  return ground * (sun * lit * sunward * gather * exp(-deep * DRINKS) + sky * 0.8) * gone + glow * (1.0 - gone.g) + sunk.bed * ground * gone + sunk.water * 0.35 * vec3f(0.030, 0.062, 0.058) * (1.0 - gone.g);
}
/** Seen from below: straight up a round window onto the world, bent small, and past its edge a mirror of the bed. */
fn fromBelow(p: Pixel) -> vec4f {
  let up = refract(p.view, p.N, 1.333); let sky = skyRadiance(vec3f(0.0, 1.0, 0.0)); let sun = F.keyColour.rgb * max(0.0, F.keyDir.y); let glow = (sun * 0.35 + sky) * vec3f(0.018, 0.075, 0.081);
  let r = normalize(reflect(p.view, p.N)); let h = trace(p.P + p.N * 0.05, r, 24.0); var back = glow; if (h.found) { let at = p.P + r * h.t; back = mix(glow, h.albedo * (sun * (0.4 + netOf(at.xz, F.air.w)) + sky) * exp(-max(0.0, -at.y) * DRINKS), exp(-h.t * DRINKS)); } if (dot(up, up) < 0.5) { return vec4f(back, 1.0 + min(h.t, 60.0)); }
  let d = normalize(up); let c = saturate(dot(d, -p.N)); let k = pow(1.0 - c, 4.0); let m = trace(p.P - p.N * 0.05, d, 260.0); var over = min(skyRadiance(d), vec3f(6.0)) + min(F.keyColour.rgb * 160.0 * pow(saturate(dot(d, F.keyDir.xyz)), 700.0), vec3f(40.0)) * cloudOver(p.P); if (m.found) { over = min(m.albedo * lightSeen(p.P - p.N * 0.05 + d * m.t + m.normal * 0.02, m.normal, false) + emissionOf(m), vec3f(6.0)); }
  return vec4f(mix(over, back, k), 100.0);
}
fn under(p: Pixel, v: vec2f) -> vec3f {
  if (p.sea) { return seaUnder(p, v); }
  let d = normalize(refract(p.view, p.N, 0.75)); let h = trace(p.O - p.N * 0.04, d, 24.0); let sun = F.keyColour.rgb * max(0.0, F.keyDir.y) * cloudOver(p.P); let sky = skyRadiance(vec3f(0.0, 1.0, 0.0)); /* A river carries silt: it is seen into for less than a metre, and throws back a fifth of the day itself, greener than the mud it is. */ let glow = (sun * 0.35 + sky) * vec3f(0.010, 0.042, 0.050) * (1.0 - p.silt) + (sun * keySeen(p.O, v) + sky) * vec3f(0.290, 0.345, 0.265) * p.silt; if (!h.found) { return glow; }
  let gone = exp(-h.t * (vec3f(0.42, 0.13, 0.10) + 2.6 * p.silt)); let deep = max(0.0, h.t * -d.y); let at = p.P + d * h.t; let t = F.air.w * 0.7; let basin = abs(p.silt - 0.04) < 0.014; /* Over a hand's breadth of still ripples light is drawn into a net of its own size: fine threads. */ let w = at.xz * select(3.4, 9.5, basin) + grain2(at.xz * select(0.9, 2.3, basin)) * 2.0; let net = pow(saturate(1.0 - abs(sin(w.x + sin(w.y * 1.3 + t) * 1.2 + t * 0.6) + sin(w.y * 1.15 + sin(w.x * 1.2 - t) * 1.1)) * 0.75), select(3.0, 6.0, basin)) * exp(-deep * 0.5) * smoothstep(0.03, 0.4, deep) * (1.0 - smoothstep(12.0, 45.0, p.gap));
  // Whatever the land is made of, its bed is silt: grass and paths stop at the water's edge. But not a built basin's, whose water is also too still to gather much light.
  let bed = h.normal.y > 0.5 && !basin; let ground = select(h.albedo, mix(h.albedo, vec3f(0.27, 0.245, 0.175) * (0.8 + 0.4 * grain2(at.xz * 0.7)), smoothstep(0.02, 0.45, deep)), bed);
  let sunk = lampUnder(p, at, deep, vec3f(fract(p.pick), fract(v + 0.37)));
  var c = ground * (sun * keySeen(p.O, v) * (0.75 + 1.8 * net * select(1.0, 0.45, basin)) + sky * 0.8 + sunk.bed) * gone + (glow + sunk.water * 0.35 * vec3f(0.025, 0.052, 0.054)) * (1.0 - gone.g);
  // Foam where it runs out: a lapping edge, broken up, and gone before the very edge so the shore is not outlined.
  if (bed) { let q = p.P.xz; let lap = sin(F.air.w * 0.55 + q.x * 0.21 + q.y * 0.17) * 0.05 + (grain2(q * 0.6 + F.air.w * 0.05) - 0.5) * 0.10; let far = saturate(p.gap / 90.0); let lace = mix(smoothstep(0.42, 0.72, grain2(q * 2.3 + vec2f(0.0, F.air.w * 0.2)) * 0.6 + grain2(q * 7.1 - F.air.w * 0.15) * 0.4), 0.35, far); let edge = smoothstep(0.24 + lap, 0.10 + lap, deep) * smoothstep(0.0, 0.05, deep); c = mix(c, (sun * keySeen(p.O, v) + sky + sunk.water * 0.3) * 0.62, edge * lace * 0.7); } return c;
}
fn keySeen(O: vec3f, v: vec2f) -> f32 { return dot(transmitted(O, coneDir(F.keyDir.xyz, v, F.horizon.w), 400.0), vec3f(0.33)); }
fn direct(p: Pixel, i: i32) -> vec3f { let v = turned(p.u, i); if (p.water) { return under(p, v); }
  // A leaf lets light through: lit from behind it glows, yellower than from in front.
  if (p.leaf) { let c = dot(p.N, F.keyDir.xyz); /* What sun gets into a crown is passed on from leaf to leaf: some rays start past the next few. */ let k = keyLight(p.O + F.keyDir.xyz * (0.12 + 0.6 * v.y * v.y), F.keyDir.xyz, fract(v.yx * vec2f(7.0, 1.0)), 3000.0); let l = lampLight(p.O, p.N, vec3f(fract(p.pick + f32(i) * 0.61803399), fract(v + 0.37))); return k * (max(c, 0.0) * 0.82 + max(-c, 0.0) * vec3f(0.62, 0.66, 0.20) + 0.06) + l; } let k = keyLight(p.O + F.keyDir.xyz * select(0.0, 0.06, p.worn), select(p.N, normalize(p.N + F.keyDir.xyz * 0.24), p.worn) /* light wanders through threads: cloth has no hard edge where it turns away */, v, 3000.0); /* Past the stiff copy of what it hangs from. */ let l = lampLight(p.O, p.N, vec3f(fract(p.pick + f32(i) * 0.61803399), fract(v + 0.37))); return k + l + through(p) + sheer(p); }
/** Light from all round. For water, which has none, how deep it is instead: compose() lets the shallows lose their shine. */
fn bounced(p: Pixel, i: i32) -> vec4f { if (p.sea) { /* For the sea, what falls on its foam. */ let up = normalize(p.N + vec3f(0.0, 0.9, 0.0)); let a = turned(p.u, i); let k = keyLight(p.O, up, a, 400.0) + lampOnFoam(p, vec3f(fract(p.pick + f32(i) * 0.61803399 + 0.5), fract(a + 0.71))); return vec4f(k + probeLight(p.O + vec3f(0.0, 0.3, 0.0), vec3f(0.0, 1.0, 0.0), 0.667), 1.0); }
  if (p.water) { let d = trace(p.P + vec3f(0.0, 0.01, 0.0), vec3f(0.0, -1.0, 0.0), 0.6); return vec4f(vec3f(select(1.0, saturate((d.t - 0.01) / 0.5), d.found)), 1.0); }
  let v = turned(p.u, i); let reach = F.topScale.w; var q = fract(v.yx + vec2f(0.61, 0.17)); var N = p.N; var O = p.O; /* A leaf is lit on both its sides: every other ray asks behind it, and each stands for two. */ if (p.leaf) { q.x *= 2.0; if (q.x >= 1.0) { q.x -= 1.0; N = -N; O = p.P * 2.0 - O; } } let d = cosineDir(N, q); let h = trace(O, d, reach); var B: vec3f;
  if (h.found) { let at = O + d * h.t + h.normal * select(0.02, 0.004, indoors(h)); B = min(h.albedo * lit(h, at) + emissionOf(h), vec3f(6.0)); }
  else { B = beyond(O + d * reach, d); }
  if (p.leaf) { B *= 1.7; } return vec4f(B, clamp(h.t / reach, 0.0, 1.0));
}
fn glossy(p: Pixel) -> bool { return F.flags.z > 0.5 && p.coat.rough < select(0.4, 0.7, p.metal) && p.coat.glow == 0.0; }
/**
 * One of the small slopes of wet ground, and how much of the light it throws on reaches the eye. A lamp in it is drawn out toward whoever looks, and the more the lower
 * they look along it, because the slopes lean every way and not because the mirror is blurred: a round blur makes a cloud of a lamp, and never a streak.
 */
struct Slope { way: vec3f, share: f32 };
fn wetSlope(p: Pixel) -> Slope {
  let s = 0.62 * max(p.coat.rough - 0.021, 0.004); /* 0.13 on tarmac with a film on it, next to nothing in a pool */ let r = min(sqrt(-2.0 * log(1.0 - 0.995 * p.u.x)), 2.8) * s; let a = 6.2831853 * p.u.y; let H = normalize(p.N + vec3f(cos(a) * r, 0.0, sin(a) * r)); let c = dot(-p.view, H); if (c <= 0.01) { return Slope(vec3f(0.0, 1.0, 0.0), 0.0); }
  let d = reflect(p.view, H); let nl = dot(d, p.N); if (nl <= 0.004) { return Slope(d, 0.0); } let nv = max(-dot(p.view, p.N), 0.02); let k = 1.0 - c; let k0 = 1.0 - nv;
  // What stands in the way of a low look or a low lamp is the next slope along.
  let q = 2.0 * s * s; let hides = 1.0 / (1.0 + 0.5 * (sqrt(1.0 + q * (1.0 - nv * nv) / (nv * nv)) - 1.0) + 0.5 * (sqrt(1.0 + q * (1.0 - nl * nl) / (nl * nl)) - 1.0));
  return Slope(d, min(hides * c / (nv * max(dot(H, p.N), 0.3)) * (0.04 + 0.96 * k * k * k * k * k) / (0.04 + 0.96 * k0 * k0 * k0 * k0 * k0) /* compose() has counted this for flat ground */, 5.0));
}
/** Its light, and one more than how far away what it shows is. */
${GROOVED_WGSL}
/** What a sharp mirror shows, apart from the light on it: the colour of the thing there, and one more than which of 32 by 32 ways it faces. Nought in the fourth: the light stored is the whole answer. */
var<private> shown_: vec4f = vec4f(1.0, 1.0, 1.0, 0.0);
fn facing32(n: vec3f) -> f32 { let e = clamp(vec2i(floor((octEncode(n) * 0.5 + 0.5) * 32.0)), vec2i(0), vec2i(31)); return f32(1 + e.x + 32 * e.y); }
fn mirrored(p: Pixel) -> vec4f {
  shown_ = vec4f(1.0, 1.0, 1.0, 0.0); if (p.sea && F.sea.z > 0.0) { return fromBelow(p); }
  let N = grooved(p.N, select(0.0, grainAt(textureLoad(gMotion, p.at, 0).xy), p.metal), fract(p.pick + 0.47)); var share = 1.0; var most = 6.0;
  var r = coneDir(reflect(p.view, N), p.u, p.coat.rough * p.coat.rough * 1.5); if (p.wet) { let s = wetSlope(p); if (s.share <= 0.0) { return vec4f(0.0, 0.0, 0.0, 2.0); } r = s.way; share = s.share; most = 24.0; } if (dot(r, p.N) < 0.01) { r = normalize(r + p.N * 0.05); }
  // The sea leans every way: what would look into it looks along it.
  if (p.water && r.y < 0.012) { r = normalize(vec3f(r.x, 0.012 - r.y * 0.3, r.z)); }
  var lamps = vec3f(0.0); if (p.water) { lamps = glints(p, 0.05 + 0.04 * smoothstep(8.0, 160.0, p.gap), vec3f(fract(p.pick + 0.29), p.u)); }
  let m = trace(p.O, r, 260.0); if (!m.found && p.water) {
    // Far out, waves are smaller than a pixel, and it sees the sky from all of their slopes at once: several, always the same, so the sea is still where it should be. The sun is the share of slopes that throw it here.
    let s = 0.014 + 0.075 * smoothstep(8.0, 160.0, p.gap); var c = vec3f(0.0); for (var k = 0; k < 5; k++) { let a = f32(k) * 2.39996; let w = sqrt(f32(k) * 0.45) * s; let n = normalize(N + vec3f(cos(a) * w, 0.0, sin(a) * w)); var q = reflect(p.view, n); q.y = max(abs(q.y), 0.012); c += min(skyRadiance(normalize(q)), vec3f(6.0)); } c *= 0.2;
    let H = normalize(F.keyDir.xyz - p.view); let lean = H.xz / max(H.y, 0.05) - N.xz / max(N.y, 0.2); if (F.keyDir.y > 0.0) { c += min(F.keyColour.rgb * 3.14 * exp(-dot(lean, lean) / (2.0 * s * s)) / (6.2832 * s * s) / (4.0 * pow(H.y, 4.0) * max(-p.view.y, 0.06)), vec3f(30.0)) * cloudOver(p.P); } return vec4f(c + lamps, 261.0); }
  if (!m.found) { // The sun itself, as wide as the surface makes it.
    let tight = select(mix(900.0, 90.0, saturate(p.coat.rough * 3.0)), clamp(2.0 / pow(p.coat.rough, 4.0), 24.0, 900.0), p.metal); let sun = F.keyColour.rgb * (tight * 0.5) * pow(saturate(dot(r, F.keyDir.xyz)), tight); return vec4f((min(skyRadiance(r), vec3f(6.0)) + min(sun, vec3f(select(14.0, 40.0, p.water))) * cloudOver(p.P)) * share, 261.0); }
  let at = p.O + r * m.t + m.normal * 0.02;
  // Every pixel has lots of its own: all of them are smoothed over their neighbours, a sharp mirror's too, whose light is kept apart from what it shows.
  let own = max(smoothstep(0.05, 0.14, p.coat.rough), select(0.0, 1.0, p.metal && grainAt(textureLoad(gMotion, p.at, 0).xy) > 0.5)); let px = vec2f(p.at);
  let shift = vec2f(fract(52.9829189 * fract(dot(px, vec2f(0.06711056, 0.00583715)))), fract(52.9829189 * fract(dot(px + vec2f(47.0, 17.0), vec2f(0.06711056, 0.00583715)))));
  let seen = lightMirrored(at, m.normal, indoors(m), shift); let glow_ = emissionOf(m);
  // A sharp mirror: the colour of the thing it shows is kept apart (shown_) and what is stored is the light on that thing, which the smoothing then spreads over neighbours
  // that show the same thing facing the same way. So the light settles as it does on a wall looked at straight, and what is seen stays sharp.
  if (own == 0.0 && !p.wet && !p.water && m.t < 120.0 && dot(glow_, vec3f(1.0)) == 0.0 && max(m.albedo.r, max(m.albedo.g, m.albedo.b)) > 0.03) { shown_ = vec4f(m.albedo, facing32(m.normal)); return vec4f(min(seen, vec3f(most * 4.0)) * share, 1.0 + m.t); }
  return vec4f(lamps + mix(min(m.albedo * seen + emissionOf(m), vec3f(most)), skyRadiance(normalize(vec3f(r.x, 0.03, r.z))), 1.0 - exp(-m.t * (0.00003 + 0.00017 * F.probeOrigin[2].w))) * share, 1.0 + m.t);
}`;
const HEAD = `@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {\n  if (any(id.xy >= vec2u(F.size.xy))) { return; } let at = vec2i(id.xy); let vUv = (vec2f(id.xy) + 0.5) / F.size.xy;`;
const traced = SURFACE_WGSL + RAYS_WGSL() + PIXEL;
/** Every ray a pixel fires, in one shader: the shape of the WebGL pass. */
export const RAYS_ONE = traced + /* wgsl */ `
${HEAD}
  let p = pixelAt(at); var D = vec3f(0.0); var B = vec4f(0.0); var R = vec4f(0.0);
  if (!p.sky) { seed(id.xy, u32(F.eye.w)); let n = i32(F.topOffset.w); for (var i = 0; i < n; i++) { D += direct(p, i); B += bounced(p, i); } D /= f32(n); B /= f32(n); if (glossy(p)) { R = mirrored(p); } }
  textureStore(oDirect, at, vec4f(D, 1.0)); textureStore(oBounce, at, B); textureStore(oMirror, at, R); textureStore(oSeen, at, shown_);
}`;
/** The same rays as three jobs, so each kind runs beside its own kind, and reflections only where something is glossy. */
export const RAYS_DIRECT = traced + /* wgsl */ `
${HEAD}
  let p = pixelAt(at); var D = vec3f(0.0);
  if (!p.sky) { seed(id.xy, u32(F.eye.w)); let n = i32(F.topOffset.w); for (var i = 0; i < n; i++) { D += direct(p, i); } D /= f32(n); if (glossy(p)) { list[atomicAdd(&todo.count, 1u)] = id.x | (id.y << 16u); } }
  textureStore(oDirect, at, vec4f(D, 1.0)); textureStore(oMirror, at, vec4f(0.0));
}`;
/** Rate 2 is a checkerboard, rate 4 one pixel of each 2x2, a different one each frame. */
const RATE = /* wgsl */ `
fn bounceAt(lo: vec2i) -> vec2i { let s = vec3i(F.low.xyz); if (s.z == 1) { return lo; } if (s.z == 2) { return vec2i(lo.x * 2 + ((lo.y + s.x) & 1), lo.y); } return lo * 2 + s.xy; }
fn bounceLow(at: vec2i) -> vec2i { let r = i32(F.low.z); if (r == 1) { return at; } if (r == 2) { return vec2i(at.x >> 1u, at.y); } return at / 2; }`;
export const RAYS_BOUNCE = traced + RATE + /* wgsl */ `
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(oBounce))) { return; } let full = vec2i(F.size.xy); let at = min(bounceAt(vec2i(id.xy)), full - 1); let p = pixelAt(at); var B = vec4f(0.0);
  if (!p.sky) { seed(vec2u(at) + vec2u(4099u, 0u), u32(F.eye.w)); let n = i32(F.topOffset.w); for (var i = 0; i < n; i++) { B += bounced(p, i); } B /= f32(n); }
  textureStore(oBounce, id.xy, B);
}`;
/** A list is worked through in rows of 1024 groups: a card takes at most 65,535 in a row, and silently does none of them if asked for more (4.2 million pixels). */
const ROWED = "let g = (n + 63u) / 64u; let wide = min(g, 1024u); let tall = (g + 1023u) / 1024u;", NTH = "let nth = id.x + id.y * 65536u;";
export const MIRROR_ARGS = /* wgsl */ `@compute @workgroup_size(1) fn main() { let n = atomicLoad(&todo.count); ${ROWED} todo.x = wide; todo.y = tall; todo.z = 1u; }`;
export const RAYS_MIRROR = traced + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  ${NTH} if (nth >= todoCount.count) { return; } let q = list[nth]; let at = vec2i(i32(q & 0xffffu), i32(q >> 16u));
  seed(vec2u(at) + vec2u(0u, 4099u), u32(F.eye.w)); textureStore(oMirror, at, mirrored(pixelAt(at))); textureStore(oSeen, at, shown_);
}`;

/** The mirror's fourth number is two counts in one, whole and small enough for a half float to keep: bounce rays remembered (up to 63), and 64 times how many reflections are (up to 31; none, and it shows nothing). */
/** How far off a point was a frame ago, seen from where the camera was then. Something that goes along with the camera was not where it is now: if going back with it leads to where the picture says it came from, it is part of that. */
const WAS = "fn depthWas(P: vec3f, uv: vec2f, size: vec2f) -> f32 { let Q = (F.ride * vec4f(P, 1.0)).xyz; let c = F.prevVP * vec4f(Q, 1.0); if (length((c.xy / c.w * 0.5 + 0.5 - uv) * size) < 0.75) { return dot(F.prevDepthRow, vec4f(Q, 1.0)); } return dot(F.prevDepthRow, vec4f(P, 1.0)); }\n" +
/* Somebody running ahead of the camera keeps their place in the picture and turns under the light all the same: by their pixels alone they passed for a wall, got a ray in four and remembered the folds of half a second ago. Their skin, cloth and hair are known by how rough they are (world.wgsl.ts keeps everything else off those values). */
`fn alive(rough: f32, moved: vec2f, size: vec2f, z: f32, was: f32) -> bool { return (abs(rough - 0.531) < 0.004 || abs(rough - 0.98) < 0.0125 || abs(rough - 0.8665) < 0.004 || abs(rough - ${SATIN_ROUGH}) < 0.004) && (length(moved * size) > 0.3 || abs(z - was) > 0.012); }\n`;
const COUNTS = "fn counts(a: f32) -> vec2f { let i = u32(a + 0.5); return vec2f(f32(i & 63u), f32(i >> 6u)); }";
/**
 * Where to look, before any ray: every pixel whose light is still being gathered (just come into view) gets its rays;
 * one that has settled gets one in four, and is back to all of them the frame its neighbourhood changes. Three lists
 * come out, tile by tile so that rays run beside their neighbours'. WebGL2 cannot write such a list.
 */
export const AIM = SURFACE_WGSL + WAS + COUNTS + /* wgsl */ `
var<workgroup> found: array<atomic<u32>, 3>; var<workgroup> start: array<u32, 3>;
fn turn(at: vec2i) -> u32 { let a = array<u32, 4>(0u, 3u, 2u, 1u); return a[(at.x & 1) + (at.y & 1) * 2]; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_index) li: u32) {
  let size = F.size.xy; let at = vec2i(id.xy); var want = vec3<bool>(false);
  if (all(id.xy < vec2u(size))) {
    let depth = textureLoad(gDepth, at, 0);
    if (depth > 0.0) {
      let coat = decodeSurface(textureLoad(gColour, at, 0).a); let uv0 = (vec2f(at) + 0.5) / size; let m = textureLoad(gMotion, at, 0).zw; let uv = uv0 - m; var n = 0.0; var nb = 0.0; var stir = 1.0;
      if (F.flags.x < 0.5 && all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) {
        let c = clamp(vec2i(floor(uv * size)), vec2i(0), vec2i(size) - 1); let was = depthWas(worldAt(uv0, depth), uv, size);
        if (abs(textureLoad(pBounce, c, 0).a - was) < 0.04 * was + 0.08 + 0.3 * length(m) * was) { n = textureLoad(pDirect, c, 0).a; nb = counts(textureLoad(pMirror, c, 0).a).x; stir = textureLoad(pStir, c, 0).r; }
      }
      let t = (turn(at) + u32(F.eye.w)) & 3u; let quarter = t == 0u; let half = (t & 1u) == 0u; let water = abs(coat.rough - ${WATER_ROUGH}) < 0.003; /* Waves move under a still camera: never settled. */ let metal = metalAt(textureLoad(gMotion, at, 0).xy); var gloss = F.flags.z > 0.5 && coat.rough < select(0.4, 0.7, metal) && coat.glow == 0.0;
      // A settled reflection is asked for by turns: every other frame, or every fourth where so little of it shows (looking down at a wet road).
      // A car keeps its place in the picture while the street goes by in its paint: still to look at, and nothing in it settled.
      let c4 = F.prevVP * vec4f(worldAt(uv0, depth), 1.0); let moves = length((uv0 - heldAt(uv0, c4.xy / c4.w * 0.5 + 0.5) - m) * size) > 0.75 || alive(coat.rough, m, size, viewDepthOf(depth), dot(F.prevDepthRow, vec4f(worldAt(uv0, depth), 1.0)));
      if (gloss && !water && !moves && length(m * size) < 0.6) { let k = 1.0 - abs(dot(normalize(worldAt(uv0, depth) - F.eye.xyz), octDecode(textureLoad(gMotion, at, 0).xy))); let faint = !metal && k * k * k * k * k < 0.06; if (n >= 10.0) { gloss = select(half, quarter, faint); } else if (faint && n >= 4.0) { gloss = half; } }
      want = vec3<bool>(water || moves || n < 14.0 || stir > 0.04 || quarter, water || nb < 6.0 || ((moves || nb < mix(12.0, 30.0, F.probeOrigin[1].w)) && half) || quarter, gloss);
    }
    textureStore(oDirect, at, vec4f(0.0)); textureStore(oBounce, at, vec4f(0.0)); textureStore(oMirror, at, vec4f(0.0));
  }
  var mine = vec3u(0u); for (var k = 0; k < 3; k++) { if (want[k]) { mine[k] = atomicAdd(&found[k], 1u); } }
  workgroupBarrier(); if (li == 0u) { for (var k = 0; k < 3; k++) { start[k] = atomicAdd(&todo[k * 4 + 3], atomicLoad(&found[k])); } } workgroupBarrier();
  let room = u32(size.x) * u32(size.y); for (var k = 0; k < 3; k++) { if (want[k]) { list[u32(k) * room + start[k] + mine[k]] = id.x | (id.y << 16u); } }
}`;
export const AIM_ARGS = /* wgsl */ `@compute @workgroup_size(1) fn main() { for (var k = 0; k < 3; k++) { let n = atomicLoad(&todo[k * 4 + 3]); ${ROWED} atomicStore(&todo[k * 4], wide); atomicStore(&todo[k * 4 + 1], tall); atomicStore(&todo[k * 4 + 2], 1u); } }`;
const listed = (k: number, body: string): string => traced + /* wgsl */ `
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  ${NTH} if (nth >= todo[${k * 4 + 3}]) { return; } let q = list[${k}u * u32(F.size.x) * u32(F.size.y) + nth]; let at = vec2i(i32(q & 0xffffu), i32(q >> 16u)); let p = pixelAt(at); let n = i32(F.topOffset.w);
  ${body}
}`;
export const LIST_DIRECT = listed(0, "seed(vec2u(at), u32(F.eye.w)); var D = vec3f(0.0); for (var i = 0; i < n; i++) { D += direct(p, i); } textureStore(oDirect, at, vec4f(D / f32(n), 1.0));");
export const LIST_BOUNCE = listed(1, "seed(vec2u(at) + vec2u(4099u, 0u), u32(F.eye.w)); var B = vec4f(0.0); for (var i = 0; i < n; i++) { B += bounced(p, i); } textureStore(oBounce, at, vec4f(B.rgb / f32(n), 1.0));");
export const LIST_MIRROR = listed(2, "seed(vec2u(at) + vec2u(0u, 4099u), u32(F.eye.w)); textureStore(oMirror, at, mirrored(p)); textureStore(oSeen, at, shown_);");

const PATTERN = /* wgsl */ `
fn probeRay(i: i32, row: u32) -> vec3f {
  var h = ((row + 1u) * 2654435761u) ^ (u32(F.more.w) * 1597334677u); h ^= h >> 15u; h *= 2246822519u; h ^= h >> 13u;
  let turn = f32(h & 65535u) / 65536.0; let lift = f32(h >> 16u) / 65536.0; let y = 1.0 - 2.0 * (f32(i) + lift) / ${RAYS}.0; let a = 6.2831853 * (f32(i) * 0.61803399 + turn); let k = sqrt(max(0.0, 1.0 - y * y));
  return vec3f(k * cos(a), y, k * sin(a));
}`;
/** One ray an invocation: x is the ray, y the probe's row. */
export const PROBE_TRACE = RAYS_WGSL(256) + PATTERN + /* wgsl */ `
@compute @workgroup_size(${RAYS}, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.y >= arrayLength(&rows)) { return; } let p = rows[id.y].at; if (p.w < 0.0) { return; } let s = probeSpacing(i32(p.w)); let reach = s * 24.0 + 40.0; let o = p.xyz * s; let d = probeRay(i32(id.x), id.y); let slot = id.y * ${RAYS}u + id.x;
  seed(id.xy + 7u, u32(F.more.w)); let h = trace(o, d, reach); if (!h.found) { rayLight[slot] = vec4f(min(skyRadiance(d), vec3f(8.0)), reach); return; }
  let P = o + d * h.t + h.normal * 0.03; let u = vec2f(rnd(), rnd()); let k = keyLight(P, h.normal, u, 300.0); let v = vec3f(rnd(), rnd(), rnd());
  rayLight[slot] = vec4f(min(h.albedo * (k + lampLight(P, h.normal, v) + probeLight(P + h.normal * 0.2, h.normal, 0.667)) + emissionOf(h), vec3f(8.0)), h.t);
}`;
export const PROBE_GATHER = PATTERN + /* wgsl */ `
fn keep(at: u32, now: vec4f, blend: f32) { let was = vec4f(unpack2x16float(probes[at].x), unpack2x16float(probes[at].y)); let v = select(mix(was, now, blend), now, blend >= 1.0); probes[at] = vec2u(pack2x16float(v.xy), pack2x16float(v.zw)); }
@compute @workgroup_size(16) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= arrayLength(&rows)) { return; } let row = rows[id.x]; if (row.at.w < 0.0) { return; } let ring = i32(row.at.w); let s = array<f32, 3>(2.0, 6.0, 18.0)[ring];
  var c0 = vec3f(0.0); var r1 = vec3f(0.0); var g1 = vec3f(0.0); var b1 = vec3f(0.0); var d1 = vec3f(0.0); var d0 = 0.0; var inside = 0.0;
  for (var i = 0; i < ${RAYS}; i++) { let d = probeRay(i, id.x); let L = rayLight[id.x * ${RAYS}u + u32(i)]; if (L.a < 0.12) { inside += 1.0; } c0 += L.rgb; r1 += L.r * d; g1 += L.g * d; b1 += L.b * d; let e = min(L.a, s * 2.0); d0 += e; d1 += e * d; }
  let D = vec3i(${DIM.join(", ")}); let g = vec3i(row.at.xyz); let m = ((g % D) + D) % D; let at = u32(((ring * D.z + m.z) * D.y + m.y) * D.x + m.x) * 5u; let n = 1.0 / ${RAYS}.0; let e = row.more.x;
  keep(at, vec4f(c0 * n, select(1.0, 0.03, inside * n > 0.3)), e); keep(at + 1u, vec4f(r1 * n * 3.0, 0.0), e); keep(at + 2u, vec4f(g1 * n * 3.0, 0.0), e); keep(at + 3u, vec4f(b1 * n * 3.0, 0.0), e); keep(at + 4u, vec4f(d0 * n, d1 * n * 3.0), e);
}`;

const L3 = "vec3f(0.33)";
/**
 * A pixel and those round it, read once for the whole 8 by 8 group into memory it shares, instead of by every pixel for
 * itself: 144 reads where there were 1,600. Nothing it computes changes. \`reach\`: how far round.
 */
const block = (reach: number, fields: { name: string; type: string; read: string }[]): string => { const w = 8 + reach * 2; return /* wgsl */ `
${fields.map((f) => `var<workgroup> ${f.name}: array<${f.type}, ${w * w}>;`).join(" ")}
var<private> spot: vec2i;
fn cell(o: vec2i) -> u32 { let c = spot + o + ${reach}; return u32(c.y * ${w} + c.x); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u, @builtin(local_invocation_id) l: vec3u, @builtin(local_invocation_index) li: u32) {
  let corner = vec2i(id.xy) - vec2i(l.xy) - ${reach}; for (var i = li; i < ${w * w}u; i += 64u) { let c = inFrame(corner + vec2i(i32(i % ${w}u), i32(i / ${w}u))); ${fields.map((f) => `${f.name}[i] = ${f.read};`).join(" ")} }
  workgroupBarrier(); spot = vec2i(l.xy); work(id);
}
`; };
const WORK = HEAD.replace(/^.*?\{/, "fn work(id: vec3u) {");
export const joinWgsl = (shared: boolean): string => SURFACE_WGSL + WAS + RATE + COUNTS + /* wgsl */ `
${BESIDE}fn inFrame(c: vec2i) -> vec2i { return clamp(c, vec2i(0), vec2i(F.size.xy) - 1); }
${shared ? block(2, [{ name: "nearD", type: "vec4f", read: "textureLoad(tDirect, c, 0)" }, { name: "nearR", type: "vec4f", read: "textureLoad(tMirror, c, 0)" }]) + WORK : HEAD}
  let size = F.size.xy; let raw = textureLoad(gDepth, at, 0); let m = textureLoad(gMotion, at, 0);
  if (raw <= 0.0) { textureStore(oDirect, at, vec4f(0.0, 0.0, 0.0, 1.0)); textureStore(oBounce, at, vec4f(0.0, 0.0, 0.0, 1e4)); textureStore(oMirror, at, vec4f(0.0)); textureStore(oStir, at, vec4f(0.0)); return; }
  let d4 = textureLoad(tDirect, at, 0); var d = d4.rgb; let fired = d4.a > 0.5; let smart = F.low.w > 0.5; let r4 = textureLoad(tMirror, at, 0); var r = r4.rgb; let shone = r4.a > 0.5; let z = viewDepthOf(raw);
  // At a lower rate only some pixels had a bounce ray this frame: the rest keep what they remember.
  let rated = F.low.z > 1.5 || smart; let lo = bounceLow(at); let b4 = textureLoad(tBounce, lo, 0); let got = all(bounceAt(lo) == at) && (!smart || b4.a > 0.5); var b = vec3f(0.0); if (got) { b = b4.rgb; }
  // How far away this point was from last frame's camera: what its memory should say.
  let P = worldAt(vUv, raw); let was = depthWas(P, vUv - m.zw, size);
  // Something that moves by itself was not at this point last frame: its screen motion says so, and its depth then can only be guessed at.
  let coat = decodeSurface(textureLoad(gColour, at, 0).a); let water = abs(coat.rough - ${WATER_ROUGH}) < 0.003; let c4 = F.prevVP * vec4f(P, 1.0); let living = alive(coat.rough, m.zw, size, z, dot(F.prevDepthRow, vec4f(P, 1.0))); let moves = length((vUv - heldAt(vUv, c4.xy / c4.w * 0.5 + 0.5) - m.zw) * size) > 0.75 || living;
  let uv = vUv - m.zw; let p = uv * size - 0.5; let f = fract(p); let q = vec2i(floor(p)); var hd = vec4f(0.0); var hb = vec4f(0.0); var seen = 0.0; var ht = vec4f(0.0); var total = 0.0;
  if (F.flags.x < 0.5 && all(uv > vec2f(0.0)) && all(uv < vec2f(1.0))) { for (var i = 0; i < 4; i++) {
    let o = vec2i(i & 1, i >> 1u); let c = inFrame(q + o); let pb = textureLoad(pBounce, c, 0);
    let wt = select(1.0 - f.x, f.x, o.x == 1) * select(1.0 - f.y, f.y, o.y == 1) * step(abs(pb.a - was), select(0.0, 1.2, moves) + 0.04 * was + 0.08 + 3.0 * length(m.zw) * 0.1 * was);
    if (wt < 0.001) { continue; } hd += textureLoad(pDirect, c, 0) * wt; hb += pb * wt; seen += counts(textureLoad(pMirror, c, 0).a).x * wt; ht += textureLoad(pStir, c, 0) * wt; total += wt;
  } }
  let still = !moves && length(m.zw * size) < 0.6; var n = 1.0; var nr = 0.0; var nb = select(0.0, 1.0, got);
  // What the neighbourhood's direct light is this frame, and how much it varies there.
  var a = vec3f(0.0); var a2 = vec3f(0.0); var k = vec3f(0.0); var k2 = vec3f(0.0); var count = 0.0; var kn = 0.0; var l = vec3f(0.0); var l2 = vec3f(0.0); var ln = 0.0; var near = 0.0; var away = 0.0; let gap = distance(P, F.eye.xyz); let glossy = coat.rough < select(0.4, 0.7, metalAt(m.xy)) && coat.glow == 0.0;
  /* What is kept for water is a colour, and for anything else the light on it: somebody in it must not count among its neighbours, or their light stays behind as a white rim. Nine say enough there: little of it is left to chance. */ let alone = water && beside(at);
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) { if (alone && (max(abs(x), abs(y)) > 1 || abs(decodeSurface(textureLoad(gColour, inFrame(at + vec2i(x, y)), 0).a).rough - ${WATER_ROUGH}) > 0.003)) { continue; } ${shared ? "let e = cell(vec2i(x, y)); let s = nearD[e];" : "let c = inFrame(at + vec2i(x, y)); let s = textureLoad(tDirect, c, 0);"} a += s.rgb * s.a; a2 += s.rgb * s.rgb * s.a; count += s.a; if (!glossy && max(abs(x), abs(y)) > 1) { continue; } /* what does not shine still takes its neighbours' mean, or it would darken theirs */ let t = ${shared ? "nearR[e]" : "textureLoad(tMirror, c, 0)"}; let g = min(t.a, 1.0); let e2 = g * (dot(t.rgb, vec3f(0.33)) + 0.002); near += e2 / (gap + max(t.a - 1.0, 0.0)); away += e2; l += t.rgb * g; l2 += t.rgb * t.rgb * g; ln += g; if (abs(x) < 2 && abs(y) < 2) { k += t.rgb * g; k2 += t.rgb * t.rgb * g; kn += g; } } }
  a /= max(count, 1.0); let sd = sqrt(max(a2 / max(count, 1.0) - a * a, vec3f(0.0))); if (!fired) { d = a; } k /= max(kn, 1.0); l /= max(ln, 1.0); if (!shone) { r = select(l, k, kn > 0.5); }
  // A lamp picked by lot is noisy, and a shadow crossing its light hides in the noise: held to the memory above it would trail for half a second.
  // The same neighbourhood remembered over a few frames and over many tells them apart: where the two part, the light has changed and what is remembered is old.
  let la = dot(a, vec3f(0.33)); var quick = la; var slow = la; var new_ = 0.0; if (total > 0.02) { ht /= total; if (count > 0.5) { quick = mix(ht.g, la, 1.0 / min(ht.a + 1.0, 4.0)); slow = mix(ht.b, la, 1.0 / min(ht.a + 1.0, 24.0)); } else { quick = ht.g; slow = ht.b; } new_ = smoothstep(0.03, 0.12, abs(quick - slow) / (max(quick, slow) + 0.004)) * smoothstep(3.0, 8.0, ht.a); slow = mix(slow, quick, new_ * 0.25); }
  textureStore(oStir, at, vec4f(dot(sd, vec3f(0.33)) / (la + 0.01) + new_, quick, slow, min(ht.a + 1.0, 32.0)));
  if (total > 0.02) {
    hd /= total; hb /= total; seen /= total;
    // Water that has only now run over sand must not remember the sand's light.
    if (water && textureLoad(gColour, at, 0).g < 0.9 && textureLoad(gColour, at, 0).g > 0.5) { hd.a = 0.0; hb = vec4f(b, hb.a); seen = 0.0; }
    n = min(hd.a + select(0.0, 1.0, fired), mix(64.0, 4.0, new_)); nb = min(seen + nb, 63.0);
    // Direct light may really have changed (a shadow went by): keep memory within what the neighbourhood shows.
    let kept = mix(select(hd.rgb, clamp(hd.rgb, a - sd * 1.1 - 0.004, a + sd * 1.1 + 0.004), count > 0.5), a, select(0.0, 0.35 * new_, count > 0.5));
    if (fired) { d = mix(kept, d, 1.0 / clamp(n, 1.0, select(select(select(14.0, 7.0, living), select(28.0, /* Under a roof the sun's shadows do not run, and a lamp among ten is picked by lot: remembered as long as if nothing moved. */ mix(F.low.w, 28.0, F.probeOrigin[1].w), smart), still), 4.0, water))); } else { d = kept; } if (!rated) { b = mix(hb.rgb, b, 1.0 / min(n, 40.0)); } else if (got) { b = mix(hb.rgb, b, 1.0 / clamp(nb, 1.0, select(select(40.0 / F.low.z, /* In a room all the light is rays, and one in ten of them finds the window: remembered longer. */ mix(14.0, 44.0, F.probeOrigin[1].w), smart), 4.0, water))); } else { b = hb.rgb; }
  }
  // What a smooth surface shows does not move with the surface but as if it stood behind it, as far again: look there for last frame's, and nowhere else. Where that was out of the picture there is none,
  // and what the surface itself showed is no help: it would be dragged along, copy after copy. So it keeps its own count, and a short memory while the view moves.
  // How far: what shines brightest is what is seen to move, so it counts for most, and as one over the distance, which is how things slide past each other.
  if (glossy && F.flags.x < 0.5) { let wet = saturate(F.air.x); let rough = smoothstep(0.05, 0.12, coat.rough) * wet; /* In the dry there are only panes and paint, which want a longer memory and no leaning. */
    let c5 = F.prevVP * vec4f(F.eye.xyz + (P - F.eye.xyz) * select(1.0, away / near / gap, near > 0.0), 1.0); /* The eye riding with the surface (a lift's car, a cab): what it shows rides too, so last frame's picture is where the surface was, not where a standing thing would have been. */ let ride_ = (vUv - m.zw) - heldAt(vUv, c4.xy / c4.w * 0.5 + 0.5); let rides = !living && length(ride_ * size) > 0.75 && length(m.zw * size) < 0.6; let vr = heldAt(vUv, c5.xy / c5.w * 0.5 + 0.5) + select(vec2f(0.0), ride_ * c4.w / max(c5.w, 0.01), rides); let pr = vr * size - 0.5; let fr = fract(pr); let qr = vec2i(floor(pr)); var hs = vec4f(0.0); var ts = 0.0;
    if (c5.w > 0.0 && all(vr > vec2f(0.0)) && all(vr < vec2f(1.0))) { for (var i = 0; i < 4; i++) { let o = vec2i(i & 1, i >> 1u); let c = inFrame(qr + o); let pm = textureLoad(pMirror, c, 0); let had = counts(pm.a).y; let wt = select(1.0 - fr.x, fr.x, o.x == 1) * select(1.0 - fr.y, fr.y, o.y == 1) * step(abs(textureLoad(pBounce, c, 0).a - was), 0.35 * was) * min(had, 1.0); hs += vec4f(pm.rgb, had) * wt; ts += wt; } }
    if (ts > 0.05) {
      hs /= ts; nr = hs.a; if (shone) { nr = min(nr + 1.0, select(select(mix(10.0, 4.0, wet), 28.0, still), 2.0, water)); }
      let kd = sqrt(max(k2 / max(kn, 1.0) - k * k, vec3f(0.0))); /* A settled one is held more loosely: a rough pane's rays scatter, and memory kept close to nine of them crawls as they do. */ let loose = select(1.5, 3.5, still && hd.a > 20.0); let held = select(hs.rgb, clamp(hs.rgb, k - kd * loose - 0.01, k + kd * loose + 0.01), kn > 1.5);
      // On damp ground few rays find the lamp that lights it, and nine without one say nothing: held to them it loses a third of its light, and more standing still than moving. There, ask twenty-five, and lean only a little on their answer.
      let ld = sqrt(max(l2 / max(ln, 1.0) - l * l, vec3f(0.0))) * select(1.2, 2.5, still) + 0.01; let leant = mix(hs.rgb, clamp(hs.rgb, l - ld, l + ld), select(0.0, select(0.3, 0.08, still), ln > 3.5));
      let mirror = mix(held, leant, rough); if (shone) { r = mix(mirror, r, 1.0 / max(nr, 1.0)); } else { r = mirror; }
    }
  }
  if (nb < 0.5) {
    // No bounce ray here and none remembered (just uncovered): borrow from the nearest pixels that had one, on a like surface.
    let top = vec2i(textureDimensions(tBounce)) - 1; let N = octDecode(m.xy); var sum = vec3f(0.0); var ws = 0.0; let o = array<vec2i, 5>(vec2i(0), vec2i(1, 0), vec2i(-1, 0), vec2i(0, 1), vec2i(0, -1));
    for (var i = 0; i < 5; i++) { let c = clamp(lo + o[i], vec2i(0), top); let q = inFrame(bounceAt(c)); let zs = viewDepthOf(textureLoad(gDepth, q, 0)); let wt = exp(-abs(zs - z) / (0.03 * z + 0.02)) * pow(max(0.0, dot(N, octDecode(textureLoad(gMotion, q, 0).xy))), 8.0) + 1e-4; let s = textureLoad(tBounce, c, 0); if (smart && s.a < 0.5) { continue; } sum += s.rgb * wt; ws += wt; }
    if (ws > 0.0) { b = sum / ws; }
  }
  textureStore(oDirect, at, vec4f(d, max(n, 1.0))); textureStore(oBounce, at, vec4f(b, z)); textureStore(oMirror, at, vec4f(r, floor(select(1.0, nb, rated) + 0.5) + 64.0 * select(0.0, clamp(floor(nr + 0.5), 1.0, 31.0), glossy)));
}`;
export const smoothWgsl = (stride: number, shared: boolean): string => { const near = shared && stride < 3; return SURFACE_WGSL + COUNTS + /* wgsl */ `
${BESIDE}fn inFrame(c: vec2i) -> vec2i { return clamp(c, vec2i(0), vec2i(F.size.xy) - 1); }
/** The way a thing seen in a sharp mirror faces, from its number (mirrored(), shown_). */
fn faced32(a: f32) -> vec3f { let k = max(i32(a + 0.5) - 1, 0); return octDecode((vec2f(f32(k % 32), f32(k / 32)) + 0.5) / 16.0 - 1.0); }
${near ? block(stride, [{ name: "nearD", type: "vec3f", read: "textureLoad(tDirect, c, 0).rgb" }, { name: "nearB", type: "vec4f", read: "textureLoad(tBounce, c, 0)" }, { name: "nearN", type: "vec3f", read: "octDecode(textureLoad(gMotion, c, 0).xy)" }]) + WORK : HEAD}
  let d = textureLoad(tDirect, at, 0); let b = textureLoad(tBounce, at, 0); let r = textureLoad(tMirror, at, 0);
  if (b.a > 5e3) { textureStore(oDirect, at, d); textureStore(oBounce, at, b); textureStore(oMirror, at, r); return; }
  let N = octDecode(textureLoad(gMotion, at, 0).xy); let n = d.a; let had = counts(r.a); let nB = select(n, max(had.x, 1.0), F.low.z > 1.5 || F.low.w > 0.5); let lb = dot(b.rgb, ${L3}); let ld = dot(d.rgb, ${L3}); let sd = 0.06 + 1.2 / n; let coat = decodeSurface(textureLoad(gColour, at, 0).a); let shiny = coat.rough < select(0.4, 0.7, metalAt(textureLoad(gMotion, at, 0).xy));
  // Few remembered, they need their neighbours more; but a true mirror's one ray is nearly the whole answer, and it stays sharp while the view turns. Waves are left as they are.
  let sea = abs(coat.rough - ${WATER_ROUGH}) < 0.003; if (sea && beside(at)) { textureStore(oDirect, at, d); textureStore(oBounce, at, b); textureStore(oMirror, at, r); return; } /* What is seen through the water there is a picture, not light: spread, it would only be blurred, and a body's own light would run out into it. */ let watched = select(max(had.y, 1.0), n, sea); let nr = select(mix(min(watched * watched, 2.0 * watched + 6.0), watched, smoothstep(0.05, 0.12, coat.rough)), n, sea);
  let drawn_ = select(0.0, 0.7, grainAt(textureLoad(gMotion, at, 0).xy) > 0.5 && metalAt(textureLoad(gMotion, at, 0).xy)); /* What brushed metal mirrors is blurred by nature. */
  // Depth changes along the surface too: judge a neighbour against the slope, not against this pixel.
  let zx = textureLoad(tBounce, inFrame(at + vec2i(1, 0)), 0).a - b.a; let zxb = b.a - textureLoad(tBounce, inFrame(at - vec2i(1, 0)), 0).a; let zy = textureLoad(tBounce, inFrame(at + vec2i(0, 1)), 0).a - b.a; let zyb = b.a - textureLoad(tBounce, inFrame(at - vec2i(0, 1)), 0).a;
  let slope = vec2f(select(zxb, zx, abs(zx) < abs(zxb)), select(zyb, zy, abs(zy) < abs(zyb)));
  var sumD = d.rgb; var sumB = b.rgb; var sumR = r.rgb; var wd = 1.0; var wb = 1.0; var wr = 1.0; let tight = F.more.z > 0.5; let wide_ = select(0.0, max(smoothstep(0.14, 0.3, coat.rough), step(0.5, drawn_)), shiny); let lr0 = dot(r.rgb, vec3f(0.33)); let seen0 = textureLoad(tSeen, at, 0); let apart = shiny && seen0.a > 0.5; let n0 = faced32(seen0.a);${stride < 3 ? " var m1 = 0.0; var m2 = 0.0; var mw = 0.0; var q1 = 0.0; var q2 = 0.0; var g1 = 0.0; var g2 = 0.0; var gw = 0.0;" : ""}
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    if (x == 0 && y == 0) { continue; } let o = vec2i(x, y) * ${stride}; let c = at + o; if (any(c < vec2i(0)) || any(c >= vec2i(F.size.xy))) { continue; } 
    ${near ? "let e0 = cell(o); let sb = nearB[e0]; let sn = nearN[e0];" : "let sb = textureLoad(tBounce, c, 0); let sn = octDecode(textureLoad(gMotion, c, 0).xy);"} let f2 = max(0.0, dot(N, sn)) * max(0.0, dot(N, sn)); let f4 = f2 * f2; let f8 = f4 * f4;
    let w = select(0.36, 0.6, x == 0 || y == 0) * f8 * f8 * f8 * exp(-abs(sb.a - b.a - dot(slope, vec2f(o))) / (0.01 * b.a + 0.02 * ${stride}.0)); if (w < 0.003) { continue; }
    let s = ${near ? "nearD[e0]" : "textureLoad(tDirect, c, 0).rgb"}; let ls = dot(s, ${L3}); let e = w * exp(-abs(ls - ld) / (sd * (max(ld, ls * min(1.0, 4.0 / n)) + 0.02)))${stride > 2 ? " * clamp(6.0 / n, 0.15, 1.0)" : ""}; sumD += s * e; wd += e;
    // Judged against the brighter of the two, or one unlucky black pixel would refuse all its neighbours and stay black.
    let lsb = dot(sb.rgb, ${L3}); var k = w; if (tight) { k = w${stride > 1 ? " * clamp(10.0 / nB, 0.06, 1.0)" : ""} * exp(-abs(lsb - lb) / ((0.12 + 3.0 / nB) * max(lb, lsb) + 0.004)); /* In a room a ray finds the window or it does not, and neighbours on one wall that differ so are the same light: they are believed. */ k = mix(k, w, 0.85 * F.probeOrigin[1].w); } sumB += sb.rgb * k; wb += k;${stride < 3 ? " m1 += lsb * w; m2 += lsb * lsb * w; mw += w; q1 += ls * w; q2 += ls * ls * w;" : ""}
    let ss = textureLoad(tSeen, c, 0);
    if (apart) { /* The light on what a sharp mirror shows: spread over neighbours that show the same thing facing the same way, at every step, but not across the edge of a patch of sun. */
      let s4 = textureLoad(tMirror, c, 0); let l4 = dot(s4.rgb, vec3f(0.33)); let da = ss.rgb - seen0.rgb; let fn_ = max(0.0, dot(n0, faced32(ss.a))); let same = w * step(63.5, s4.a) * step(0.5, ss.a) * exp(-dot(da, da) * 12.0) * fn_ * fn_ * fn_ * fn_;
      let g = same * exp(-abs(l4 - lr0) / ((1.0 + 4.0 / nr) * max(l4, lr0) + 0.02)); sumR += s4.rgb * g; wr += g;${stride < 3 ? " g1 += l4 * same; g2 += l4 * l4 * same; gw += same;" : ""}
    } else
    ${stride < 3 ? "if (shiny) { /* What a sharp mirror shows by its own light, or the sky: one ray is the whole answer, and it is left alone. A neighbour whose light is kept apart is no light to take. */ let g = step(ss.a, 0.5) * mix(0.0, w * clamp(coat.rough * coat.rough * 16.0 + 1.2 / nr + drawn_, 0.0, 1.0), max(smoothstep(0.05, 0.14, coat.rough), step(0.5, drawn_))); let sr = textureLoad(tMirror, c, 0).rgb; sumR += sr * g; wr += g; let lr = dot(sr, vec3f(0.33)); g1 += lr * w; g2 += lr * lr * w; gw += w; }" : "if (wide_ > 0.0) { /* Rough metal mirrors a whole room in every pixel, and two steps of smoothing leave it mottled: it goes on out, but not across a streak of light. */ let s4 = textureLoad(tMirror, c, 0); let l4 = dot(s4.rgb, vec3f(0.33)); let g = w * wide_ * step(63.5, s4.a) * step(ss.a, 0.5) * exp(-abs(l4 - lr0) / (0.6 * max(l4, lr0) + 0.02)); sumR += s4.rgb * g; wr += g; }"}
  } }
  ${stride < 3 ? `/* One ray in a thousand finds a lamp, and its pixel then matches nobody and is left alone, a speck: bring it back among its own surface. */ if (mw > 1.2) { m1 /= mw; let far = 0.7 * sqrt(max(m2 / mw - m1 * m1, 0.0)) + 0.02 * m1; sumB += b.rgb * (clamp(lb, m1 - far, m1 + far) / max(lb, 1e-5) - 1.0);
    // The same for a lamp seldom drawn or seldom in sight, and for what shines. The longer a pixel has been watched the more it is believed: a sliver of sun is no speck.
    q1 /= mw; let farD = (0.9 + n * 0.07) * sqrt(max(q2 / mw - q1 * q1, 0.0)) + 0.04 * q1; sumD += d.rgb * (min(ld, q1 + farD) / max(ld, 1e-5) - 1.0);
    if (gw > 1.2 && (apart || coat.rough >= 0.05)) { g1 /= gw; let lr = dot(r.rgb, vec3f(0.33)); let farR = (1.2 + watched * 0.12) * sqrt(max(g2 / gw - g1 * g1, 0.0)) + 0.06 * g1; sumR += r.rgb * (min(lr, g1 + farR) / max(lr, 1e-5) - 1.0); } }` : ""}
  ${stride === 4 ? `// A lamp in damp ground is found by one ray in many: while few are remembered, look further round for the rest. Its light is spread wider than this anyway. Three steps off and not four, or even pixels never meet odd ones and a grid of dots is left.
  if (F.air.x > 0.0 && coat.rough > 0.1 && coat.rough < 0.4) { let more = smoothstep(0.1, 0.16, coat.rough) * clamp(4.0 / nr, 0.0, 1.0); for (var i = 0; i < 9; i++) { let o = vec2i(i % 3 - 1, i / 3 - 1) * 3; let c = at + o; if (i == 4 || any(c < vec2i(0)) || any(c >= vec2i(F.size.xy))) { continue; }
    let f = max(0.0, dot(N, octDecode(textureLoad(gMotion, c, 0).xy))); let f4 = f * f * f * f; let g = more * select(0.36, 0.6, o.x == 0 || o.y == 0) * f4 * f4 * f4 * f4 * exp(-abs(textureLoad(tBounce, c, 0).a - b.a - dot(slope, vec2f(o))) / (0.01 * b.a + 0.06)); let s4 = textureLoad(tMirror, c, 0); let shows = step(63.5, s4.a); sumR += s4.rgb * g * shows; wr += g * shows; } }` : ""}
  textureStore(oDirect, at, vec4f(sumD / wd, n)); textureStore(oBounce, at, vec4f(sumB / wb, b.a)); textureStore(oMirror, at, vec4f(sumR / wr, r.a));
}`; };
export const COMPOSE = SURFACE_WGSL + SKY_WGSL + SKY_VIEW_WGSL + seaLook("skySamp") + /* wgsl */ `
/** The view through water: what it takes from things, and the sun coming down through it in shafts, each hung from a bright place in the net the waves make. */
fn drowned(c0: vec3f, v: vec3f, dist: f32, at: vec2f) -> vec3f {
  let top = F.eye.y + F.sea.z; let S = normalize(refract(-F.keyDir.xyz, vec3f(0.0, 1.0, 0.0), 0.75)); let sun = F.keyColour.rgb * max(0.0, F.keyDir.y); let sky = skyRadiance(vec3f(0.0, 1.0, 0.0)); let far = min(dist, 45.0); let thick = DRINKS * 0.62;
  let ahead = dot(v, -S); let toward = 0.35 + 1.5 * pow(saturate(ahead), 6.0) + 0.35 * saturate(ahead); var air = vec3f(0.0); let u = fract(52.9829189 * fract(dot(at + 5.588238 * (F.eye.w % 64.0), vec2f(0.06711056, 0.00583715))));
  for (var i = 0; i < 14; i++) { let a = (f32(i) + u) / 14.0; let t = far * a * a; let dt = far * 2.0 * a / 14.0; let P = F.eye.xyz + v * t; let deep = max(0.0, top - P.y); let q = P.xz - S.xz * deep / min(S.y, -0.2) * -1.0; let beam = netOf(q * 0.42, F.air.w * 0.6); let lit = exp(-(deep + t) * thick); air += (sun * toward * (0.25 + 2.0 * beam * beam * exp(-deep * 0.07)) + sky * 0.9) * lit * dt; }
  return c0 * exp(-dist * thick) + air * vec3f(0.0045, 0.0135, 0.0150);
}
/** What a pixel mirrors: its light, times the colour of what a sharp mirror shows there (mirrored(), shown_). */
fn mirrorAt(at: vec2i) -> vec3f { let s = textureLoad(tSeen, at, 0); return textureLoad(tMirror, at, 0).rgb * select(vec3f(1.0), s.rgb, s.a > 0.5); }
${HEAD}
  let depth = textureLoad(gDepth, at, 0); var v = worldAt(vUv, depth) - F.eye.xyz; let dist = length(v); v /= dist; if (depth <= 0.0) { textureStore(oLit, at, vec4f(select(skyView(v, plainAt(vUv)), drowned(vec3f(0.0), v, 200.0, vec2f(at)), F.sea.z > 0.0), 1.0)); return; }
  let g = textureLoad(gColour, at, 0); let m = textureLoad(gMotion, at, 0); var base = g.rgb * g.rgb; let N = octDecode(m.xy); let coat = decodeSurface(g.a);
  let D4 = textureLoad(tDirect, at, 0); let D = D4.rgb; var B = textureLoad(tBounce, at, 0).rgb; let water = abs(coat.rough - ${WATER_ROUGH}) < 0.003; let sea = water && base.g > 0.5; let foam = select(0.0, base.r, sea); let heap = base.b; let fell = B; if (sea) { B = vec3f(1.0 - foam); } if (water) { base = vec3f(1.0); } let P = F.eye.xyz + v * dist; let sunk = F.sea.z > 0.0 && !water;
  var D2 = D; if (sunk) { let deep = max(0.0, F.eye.y + F.sea.z - P.y); D2 *= exp(-deep * DRINKS) * (0.55 + 1.5 * netOf(P.xz + F.keyDir.xz / max(F.keyDir.y, 0.3) * deep * 0.6, F.air.w) * exp(-deep * 0.12)); B *= exp(-deep * DRINKS); }
  var c = base * (D2 + select(B, vec3f(0.0), water)); if (sea) { c = mix(c, fell * 0.62 * heap, foam); } if (coat.glow > 0.0) { c = base * coat.glow; }
  if (metalAt(m.xy) && coat.glow == 0.0) { let k = 1.0 - max(0.0, abs(dot(v, N))); let f = base + (max(vec3f(1.0 - coat.rough), base) - base) * k * k * k * k * k; c = c * 0.16 * smoothstep(0.04, 0.18, coat.rough) /* a true mirror scatters nothing: in the sun it was white all over */ + mirrorAt(at) * f; }
  else if (coat.rough < 0.4 && coat.glow == 0.0) { let k = 1.0 - max(0.0, abs(dot(v, N))); c = mix(c, mirrorAt(at), (0.04 + 0.96 * k * k * k * k * k) * (1.0 - smoothstep(0.355, 0.4, coat.rough)) /* a drying road loses its reflections by degrees */ * select(1.0, smoothstep(0.02, 0.45, B.r), water)); }
  if (F.sea.z > 0.0) { if (sea) { c = textureLoad(tMirror, at, 0).rgb; } c = drowned(c, v, dist, vec2f(at)); } else { c = clouded(haze(c, v, dist), v, dist, plainAt(vUv)); } let view = i32(F.flags.w);
  switch (view) { case 1: { c = D + B; } case 2: { c = B; } case 3: { c = D; } case 4: { c = vec3f(0.5) + vec3f(m.zw * 40.0, 0.0); } case 5: { c = N * 0.5 + 0.5; } case 7: { c = select(vec3f(D4.a / 64.0), vec3f(1.0, 0.1, 0.1), D4.a < 3.0); } default: {} }
  textureStore(oLit, at, vec4f(c, 1.0));
}`;
/** The picture's log-average, centre-weighted, over 64 by 64 places; then the eye's slow turn toward it. */
export const EXPOSURE = SURFACE_WGSL + /* wgsl */ `
var<workgroup> part: array<vec3f, 64>;
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) row: u32) {
  var sum = vec3f(0.0);
  for (var x = 0; x < 64; x++) {
    let uv = (vec2f(f32(x), f32(row)) + 0.5) / 64.0; var c = vec3f(0.0); for (var i = 0; i < 4; i++) { c += textureSampleLevel(picture, linear, uv + vec2f(f32(i & 1) - 0.5, f32(i >> 1u) - 0.5) * 0.5 / 64.0, 0.0).rgb; }
    let q = uv * 2.0 - 1.0; let w = (1.0 - 0.25 * dot(q, q)) * (1.2 - 0.75 * uv.y); // The ground counts for more than the sky, or a bright evening sky leaves the street black.
    /* Nothing counts for more than three stops under what the eye was last open to: one black thing in a pale room is no dark room. The floor follows the eye down, so a dark street still opens it. */ sum += vec3f(log(clamp(dot(c * 0.25, vec3f(0.2126, 0.7152, 0.0722)), max(1e-4, exp(eye4.x) * 0.12), 64.0)) * w, w, 0.0);
    if (F.probeOrigin[0].w > 0.0) { let px = vec2i(uv * F.size.xy); let g = textureLoad(gColour, px, 0); /* A metal is pale in what it mirrors, not in itself: a car lined with mirror and steel is no white room. */ if (g.a < 0.5 && !metalAt(textureLoad(gMotion, px, 0).xy)) { sum.z += smoothstep(0.35, 0.75, dot(g.rgb * g.rgb, vec3f(0.2126, 0.7152, 0.0722))) * w; } }
  }
  part[row] = sum; workgroupBarrier(); if (row != 0u) { return; }
  var whole = vec3f(0.0); for (var i = 0; i < 64; i++) { whole += part[i]; }
  // A meter takes a white room for a grey one brightly lit, and makes it grey. Whoever is in it sees that it is the paint: up to a stop and a half is left standing for as much of the view as is light by its own colour.
  let now = whole.x / whole.y - F.probeOrigin[0].w * 1.04 * whole.z / whole.y; eye4.x = mix(eye4.x, now, F.keyDir.w);
  // What the lens is focused on: whatever is in the middle, nearest first. And how much of the sun it can see.
  var f = 0.0; var fw = 0.0; for (var i = 0; i < 81; i++) { let o = (vec2f(f32(i % 9), f32(i / 9)) - 4.0) / 4.0; let d = textureLoad(gDepth, vec2i((vec2f(0.5, 0.52) + o * vec2f(0.075, 0.10)) * F.size.xy), 0); let z = 1.0 / select(viewDepthOf(d), 400.0, d <= 0.0); /* Much the nearest counts, or a cheek with a street behind it puts the focus between the two, on nothing. */ let near = 0.05 + z; let k = (1.2 - dot(o, o) * 0.5) * near * near * near; f += z * k; fw += k; } eye4.y = mix(eye4.y, f / fw, min(1.0, F.keyDir.w * 3.0));
  let s = F.stillVP * vec4f(F.keyDir.xyz, 0.0); var seen = 0.0; if (s.w > 0.0 && F.keyColour.r > 0.2) { let at = s.xy / s.w * 0.5 + 0.5; for (var i = 0; i < 25; i++) { let q = at + (vec2f(f32(i % 5), f32(i / 5)) - 2.0) * vec2f(0.004, 0.007); if (all(q > vec2f(0.0)) && all(q < vec2f(1.0)) && textureLoad(gDepth, vec2i(q * F.size.xy), 0) <= 0.0) { seen += smoothstep(8.0, 30.0, dot(textureSampleLevel(picture, linear, at, 0.0).rgb, vec3f(0.33))) / 25.0; } } } eye4.z = mix(eye4.z, seen, min(1.0, F.keyDir.w * 8.0));
  // An eye that opened for every cloud would hide it. It lets some of the shade stand: most under a passing cloud, less under a sky grey all over.
  let day = smoothstep(0.2, 1.0, F.keyColour.r); let dim = mix(0.66, mix(1.35, 0.86, saturate(F.rain.x * 4.0)), saturate(F.cloudy.w * 3.0 - 2.0)) /* with no sun anywhere the sky is the brightest thing there is, and nobody finds a grey day dark until it rains */; eye4.w = mix(eye4.w, mix(mix(1.0, mix(dim, 1.0, cloudOver(F.eye.xyz)), day), 1.6, day * F.aloft[1].w) /* and inside one it is dazzled: all round is white, not grey */, min(1.0, F.keyDir.w * 3.0));
}`;
/** How light becomes what the screen is given. Whatever is drawn over the finished picture goes the same way, or it takes on another colour in the dark. Needs `wide`, `linear` and `eye4`. */
export const FINISH = /* wgsl */ `
fn film(x: vec3f) -> vec3f {
  let A = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777); let B = mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  let v = A * x; return clamp(B * ((v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)), vec3f(0.0), vec3f(1.0));
}
fn lumOf(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
// The camera's finish, in light and before the film curve. Broad dark parts are opened up and broad bright ones held back, each a
// share of the way, so a room and its window both read; then contrast about mid grey, which gives back the punch that costs.
fn finish(c0: vec3f, uv: vec2f) -> vec3f {
  var c = c0; if (F.camera.x > 0.0) { var far = log2(max(lumOf(textureSampleLevel(wide, linear, uv, 0.0).rgb) * eyeOpen(), 1e-4) / 0.20); /* What is far darker than something bright beside it is no part of the bright place. Held back with it, and not opened up as the rest of the dark is, a night sky has a black ring round every flame. By day the shade beside a bright sky is let be. */ let own = log2(max(lumOf(c), 1e-6) / 0.20); far = mix(far, min(far, own + mix(0.5, 3.5, smoothstep(0.2, 1.0, F.keyColour.r) * (1.0 - F.probeOrigin[0].w) /* in a room the wall round a window is no part of the window's brightness */)), smoothstep(-4.0, -2.0, far)); c *= exp2(clamp(-far * F.camera.x * select(1.0, 0.6, far > 0.0), -0.8, 1.3)); }
  // From a room by day the street is five stops over: a camera lets it down by its own shoulder, so that it is bright and still has shapes. Only what is far over mid grey is touched.
  if (F.camera.x > 0.0 && F.probeOrigin[0].w > 0.0) { let o = max(log2(max(lumOf(c), 1e-6) / 0.20) - 1.5, 0.0); c *= exp2(-0.85 * F.probeOrigin[0].w * o * o / (o + 1.0)); }
  let y = max(lumOf(c), 1e-5); let y2 = 0.18 * pow(y / 0.18, F.camera.y); return max(mix(vec3f(y2), c * (y2 / y), F.camera.z), vec3f(0.0));
}
// In a room by day the eye opens nearly all the way to what it meters, and far wider than it may in the street: a room is a fiftieth as bright as the pavement outside, and whoever stands in it sees the room, with its windows white.
fn eyeOpen() -> f32 { let room = F.probeOrigin[0].w; return eye4.w * clamp(F.ground.w * pow(F.meter.x / max(exp(eye4.x) * F.ground.w, 1e-4), mix(F.meter.y, 0.95, room)), F.ground.w * F.meter.z, max(F.meter.w * mix(1.0, 3.75, room), F.ground.w)); }
fn inked(c: vec3f) -> vec3f { return mix(c * 12.92, 1.055 * pow(max(c, vec3f(1e-5)), vec3f(0.41666)) - 0.055, step(vec3f(0.0031308), c)); }
`;
/** Tone mapping, sharpening (RCAS, from AMD FidelityFX ffx_fsr1.h, MIT: notice in upscale/fsr3.ts) and the encode, onto the canvas. */
export const OUTPUT = FINISH + /* wgsl */ `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f { return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0); }
// Hair is laid on after the lens, so a head that is out of focus has its hair softened here.
/** How far a point spreads, as the lens pass has it (coc in extras.wgsl.ts). */
fn spread(z: f32) -> f32 { if (F.shot.y > 0.0) { return min(abs(1.0 / z - F.shot.x) * F.shot.y, 0.018); } if (F.camera.x <= 0.0) { return 0.0; } let f = max(eye4.y, 0.02); return min(abs(1.0 / z - f) * 0.0055 * mix(1.0, 0.25, F.craft.w) * smoothstep(4.5, 1.1, 1.0 / f), 0.012); }
fn hairAt(q: vec2f) -> vec4f {
  let h = textureSampleLevel(hair, linear, q, 0.0); if (F.shot.y <= 0.0 && (F.camera.x <= 0.0 || eye4.y < 0.23)) { return h; } let uv = F.crop.xy + q * F.crop.zw; var z = 1.0; var best = 1e9;
  for (var k = 0; k < 2; k++) { let s = F.stillVP * (F.head[k] * vec4f(0.0, 1.6, 0.0, 1.0)); if (s.w < 0.1) { continue; } let d = distance((s.xy / s.w * 0.5 + 0.5 - uv) * s.w, vec2f(0.0)); if (d < best) { best = d; z = s.w; } }
  let c = spread(z); if (c * F.size.w < 1.0) { return h; } var sum = h; for (var i = 0; i < 12; i++) { let a = f32(i) * 2.39996; sum += textureSampleLevel(hair, linear, q + vec2f(cos(a) * F.size.w / F.size.z, sin(a)) * c * sqrt((f32(i) + 0.5) / 12.0) / F.crop.zw, 0.0); } return sum / 13.0;
}
fn screen(p0: vec2i, e: f32) -> vec3f { let p = clamp(p0, vec2i(0), vec2i(F.size.zw) - 1); var c = textureLoad(picture, p, 0).rgb; let uv = (vec2f(p) + 0.5) / F.size.zw;
  if (F.camera.x > 0.0) { let b = textureSampleLevel(blurred, linear, uv, 0.0); if (b.a > 0.0) { c = mix(c, b.rgb, b.a); } }
  if (F.air.z > 0.0) { c = mix(c, textureSampleLevel(glow, linear, uv, 0.0).rgb, F.air.z); }
  if (F.crop.z > 0.0) { let q = (uv - F.crop.xy) / F.crop.zw; if (all(q > vec2f(0.0)) && all(q < vec2f(1.0))) { let h = hairAt(q); c = c * (1.0 - h.a) + h.rgb; } } if (F.flags.w > 3.5) { return c; } return film(finish((c + flare(uv)) * e, uv) / 0.6); }
/** The sun in the lens: a streak, a veil, and a few pale ghosts of the aperture strung through the middle. */
fn flare(uv: vec2f) -> vec3f {
  if (F.camera.x <= 0.0 || eye4.z < 0.01) { return vec3f(0.0); } let s = F.stillVP * vec4f(F.keyDir.xyz, 0.0); let wide = vec2f(F.size.z / F.size.w, 1.0); let at = (s.xy / s.w * 0.5) * wide; let p = (uv - 0.5) * wide; let d = p - at; let r = length(d); var c = vec3f(0.0); let k = F.keyColour.rgb * eye4.z;
  c += k * 0.030 / (1.0 + r * r * 60.0); c += k * vec3f(0.55, 0.75, 1.0) * 0.05 * exp(-abs(d.y) * 190.0) * exp(-abs(d.x) * 3.2); let a = atan2(d.y, d.x); c += k * 0.020 * pow(abs(cos(a * 3.0 + 0.4)), 60.0) * exp(-r * 7.0);
  for (var i = 0; i < 5; i++) { let t = array<f32, 5>(-0.35, -0.62, -1.05, 0.45, -1.5)[i]; let size = array<f32, 5>(0.035, 0.018, 0.075, 0.025, 0.13)[i]; let q = length(p - at * t) / size; let tint = array<vec3f, 5>(vec3f(0.5, 1.0, 0.7), vec3f(1.0, 0.7, 0.4), vec3f(0.5, 0.6, 1.0), vec3f(1.0, 0.8, 0.6), vec3f(0.7, 0.5, 1.0))[i]; c += k * tint * 0.0055 * (smoothstep(1.0, 0.92, q) * (0.35 + 0.65 * q * q)); }
  return c;
}
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let p = vec2i(i32(pos.x), i32(F.size.w) - 1 - i32(pos.y)); let e = eyeOpen(); var c = screen(p, e);
  if (F.keyColour.w > 0.0) {
    let n = screen(p + vec2i(0, 1), e); let s = screen(p - vec2i(0, 1), e); let l = screen(p - vec2i(1, 0), e); let r = screen(p + vec2i(1, 0), e); let lo = min(min(n, s), min(l, r)); let hi = max(max(n, s), max(l, r)); let L = vec3f(0.5, 1.0, 0.5);
    let least = min(min(dot(n, L), dot(s, L)), min(dot(l, L), dot(r, L))); let k = clamp(dot(c, L) / max(least, 1e-5), 0.0, 1.0);
    let a3 = max(-lo / max(4.0 * hi, vec3f(1e-5)) * k, (1.0 - hi) / min(4.0 * lo - 4.0, vec3f(-1e-5))); let a = max(-0.1875, min(max(a3.r, max(a3.g, a3.b)), 0.0)) * exp2(2.0 * F.keyColour.w - 2.0);
    c = clamp((c + (n + s + l + r) * a) / (1.0 + 4.0 * a), vec3f(0.0), vec3f(1.0));
  }
  // Corners a little darker, as a lens leaves them.
  let q = pos.xy / F.size.zw - 0.5; c *= 1.0 - F.camera.w * smoothstep(0.12, 0.62, dot(q, q) * 1.25);
  c = inked(c);
  // The last picture, laid over this one while a cut settles or two shots run into each other.
  if (F.shot.z > 0.0 && all(textureDimensions(kept) == vec2u(F.size.zw))) { c = mix(c, textureLoad(kept, vec2i(pos.xy), 0).rgb, F.shot.z); }
  return vec4f(c * (1.0 - F.shot.w), 1.0);
}`;
