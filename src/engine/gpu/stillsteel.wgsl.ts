// Brushed steel on what stands still: a fridge, a hood, an oven's front. The steel itself is the lifts' (lift.wgsl.ts,
// liftSkin): there is one. This only says where a point is on a thing that does not move, and marks its grain, so that a
// lamp is drawn out into a line there as well (brushed.wgsl.ts).
import { INK_ALL, INK_NONE, LIFT_INK, LIFT_STEEL, LIFT_STEEL_LEVEL } from "./lift.wgsl.js";
/** Whether a material is that steel: while any is in sight, lamps are looked for in it. */
export const isBrushed = (more: number): boolean => more === LIFT_STEEL || more === LIFT_STEEL_LEVEL;
/** Its own metres count from the thing's lowest corner. What is brushed level is hoods, handles and knob rows, which hands do not grey as they do a door: it is read from below the height of a hand. */
export const STILL_STEEL_USE = /* wgsl */ `var liftGrain_ = 0.0; let steelPx_ = length(fwidth(v.own));
  if (more == ${LIFT_STEEL} || more == ${LIFT_STEEL_LEVEL}) {
    let sy_ = cross(v.oz, v.ox); let own_ = v.own - vec3f(0.0, select(0.0, 10.0, more == ${LIFT_STEEL_LEVEL}), 0.0);
    let s = liftSkin(more, own_, vec3f(dot(n, v.ox), dot(n, sy_), dot(n, v.oz)), c, steelPx_); c = s.c; rough = s.rough; metal = s.metal; liftGrain_ = s.grain; n = normalize(v.ox * s.n.x + sy_ * s.n.y + v.oz * s.n.z);
    // As on a lift: a lean along the grain smaller than the stored normal's step, new each frame, or a lamp's line goes in stairs.
    if (s.grain > 0.5) { n = normalize(n + (v.ox * s.along.x + sy_ * s.along.y + v.oz * s.along.z) * (hash2(floor(v.clip.xy) + fract(F.eye.w * 0.6180339) * vec2f(97.0, 61.0)) - 0.5) * 0.004); }
  }`;
/**
 * What brushed metal mirrors is drawn out across its grooves, for every groove leans its own way: a ray is thrown from one
 * of them. A window in a fridge's door is a tall soft streak and not a cloud. \`u\`: 0 to 1, new each frame.
 */
export const GROOVED_WGSL = /* wgsl */ `
fn grooved(N: vec3f, grain: f32, u: f32) -> vec3f {
  if (grain < 0.5) { return N; } let along = normalize(vec3f(0.0, 1.0, 0.0) - N * N.y); let across = cross(N, along); let t = u * 2.0 - 1.0;
  return normalize(N + select(across, along, grain > 1.5) * t * (0.12 + 0.30 * t * t));
}`;

/** What is written on a thing that stands still, as on what moves (LIFT_USE): of a letter's cell only the letter is drawn. */
export const STILL_INK_USE = /* wgsl */ `let inkQ_ = vec2f((v.tint.r - 0.5) * 1.04, v.tint.g * 1.24 - 0.12); let inkX_ = dpdx(inkQ_); let inkY_ = dpdy(inkQ_);
  if (more == ${LIFT_INK}) {
    let cell = u32(v.tint.b * 255.0 + 0.5); var ink = 0.0; if (cell == ${INK_ALL}u) { ink = 1.0; } else if (cell < ${INK_NONE}u) { if (letter(inkQ_, cell, inkX_, inkY_) < 0.5) { discard; } ink = 1.0; }
    let ground = m.colour.rgb; c = mix(ground, select(vec3f(0.02, 0.02, 0.022), vec3f(0.80, 0.80, 0.77), dot(ground, vec3f(0.33)) < 0.2), ink); rough = mix(rough_, 0.5, ink);
  }`;
