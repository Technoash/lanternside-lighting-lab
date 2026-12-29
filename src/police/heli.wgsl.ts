// The force's colours over its helicopter (heli.ts), called from gpu/craft.wgsl.ts, with the letters its cars carry (letters.ts).
import { ink } from "./force.js";
import { WORDS } from "./letters.js";
const word = (w: (typeof WORDS)[number]): number => WORDS.indexOf(w);
export const HELI_WGSL = /* wgsl */ `
/** White above, petrol below on a line that dips under the doors, climbs to the boom and closes beneath it, coral on that line. \`skin\`: the body, not a fin. The nose is toward -z. */
fn heliPaint(l: vec3f, N: vec3f, skin: bool, px: f32) -> vec3f {
  let petrol = ${ink("petrol")}; let coral = ${ink("coral")}; let white = ${ink("white")}; let x = abs(l.x); let read = select(-l.z, l.z, l.x < 0.0); let left = l.x < 0.0; let upright = abs(N.x) > 0.55; var c = white;
  let u = saturate((l.z + 0.4) / 4.6); let crest = -0.46 + 0.10 * smoothstep(-1.2, -2.7, l.z) + 0.80 * u * u * (3.0 - 2.0 * u) - 0.9 * smoothstep(2.2, 3.0, l.z);
  if (skin && l.z < 5.75) {
    c = mix(c, petrol, inked(l.y - crest, px)); c = mix(c, coral, inked(abs(l.y - crest - 0.036) - 0.016, px));
    if (upright && x > 0.3 && l.z < 1.6) { let high = 0.165; c = mix(c, petrol, inked(inkOf(${word("POLICE")}, vec2f(read - select(-0.36, 0.36, left), l.y + 0.305) / high) * high, px)); let low = 0.085; c = mix(c, white, inked(inkOf(${word("LANTERNSIDE")}, vec2f(read - select(-0.40, 0.40, left), l.y + 0.640) / low) * low, px)); }
    if (upright && l.z > 0.98 && l.z < 1.9) { let b = badge(vec2f(read - select(-1.38, 1.38, left), l.y - 0.40) / 0.34, px / 0.34); c = mix(c, b.rgb, b.a); }
    if (upright && l.z > 2.4 && l.z < 4.3) { let high = 0.235; c = mix(c, petrol, inked(inkOf(${word("POLICE")}, vec2f(read - select(-3.25, 3.25, left), l.y - 0.405) / high) * high, px)); }
    if (upright && l.z > 4.75) { let high = 0.105; c = mix(c, petrol, inked(inkOf(${word("LN 07")}, vec2f(read - select(-5.32, 5.32, left), l.y - 0.540) / high) * high, px)); }
    /* Under it, for whoever looks up, its head toward the nose. */ if (N.y < -0.6 && l.y < -0.6 && l.z > -1.2) { let high = 0.52; c = mix(c, white, inked(inkOf(${word("POLICE")}, vec2f(l.z - 0.02, 0.26 - l.x) / high * 1.32) * high / 1.32, px)); }
  } else if (l.z > 5.70 && l.y > -0.2 && l.z < 7.6 && x < 0.3) { /* The ring and the fins: petrol, with coral where the fin starts. */
    c = petrol; let tip = l.y - 2.02; c = mix(c, coral, inked(abs(tip) - 0.030, px)); c = mix(c, white, inked(-(tip - 0.055), px));
    if (upright && l.y > 1.25) { let b = badge(vec2f(read - select(-6.60, 6.60, left), l.y - 1.62) / 0.34, px / 0.34); c = mix(c, b.rgb, b.a); }
  } else if (x > 1.12) { c = mix(petrol, coral, inked(abs(l.y - 0.90) - 0.022, px)); }
  return c;
}
/** Where its doors and covers part, as a share of the light that is lost in the gap. */
fn heliGaps(l: vec3f, px: f32) -> f32 {
  let x = abs(l.x); if (x < 0.42 || l.y > 0.96 || l.z > 1.8) { return 0.0; } let front = rect(l.zy, vec2f(-0.815, 0.02), vec2f(0.545, 0.83), 0.13); let slide = rect(l.zy, vec2f(0.375, 0.02), vec2f(0.610, 0.83), 0.11); return smoothstep(0.0045 + px, 0.0015, abs(min(front, slide))) * smoothstep(0.03, 0.006, px);
}
`;
