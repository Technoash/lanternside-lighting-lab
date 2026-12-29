// Hands on a steering wheel, by numbers: never both off it, none dragged along the rim, and the wheel soon where it is wanted.
import { Steer } from "../src/town/steer.js";
const F = 1 / 60, keys = (t: number): number => (t < 1.2 ? 1 : t < 2.6 ? 0 : t < 2.8 ? -1 : t < 4 ? 0 : t < 4.8 ? 1 : t < 5.6 ? -1 : t < 7 ? 0 : t < 9 ? -1 : 0); let bad = 0;
for (const v of [0, 3, 9, 16, 30]) {
  const s = new Steer(), slid = [0, 0], away = [0, 0], since = [0, 0]; let road = 0, both = 0, goes = 0, late = 0; s.step(F, 0, true, 0);
  for (let t = 0; t < 11; t += F) { road += (keys(t) * (0.58 / (1 + v * 0.055)) - road) * Math.min(1, F * 7); const at = [...s.at], off = [s.off(0), s.off(1)], was = s.angle; s.step(F, road * 5, true, v); if (s.off(0) > 1e-6 && s.off(1) > 1e-6) both++; if (Math.abs(road * 5 - s.angle) > 0.35) late += F;
    for (const k of [0, 1]) { if (s.off(k) > 1e-6) { if (off[k]! < 1e-6) goes++; since[k]! += F; away[k] = Math.max(away[k]!, since[k]!); } else { since[k] = 0; if (off[k]! < 1e-6) slid[k]! += Math.abs(s.at[k]! - at[k]! - (s.angle - was)); } } }
  const ok = !both && Math.max(...away) < 0.34 && Math.max(...slid) < 0.6 && late < 5; if (!ok) bad++; console.log(ok ? "ok " : "BAD", `${v} m/s: both off ${both} frames, longest off ${Math.max(...away).toFixed(2)} s, ${goes} changes of hold in 11 s, slid ${slid.map((x) => (x * 57.3).toFixed(0)).join(" and ")} degrees in all, wheel behind the road wheels for ${late.toFixed(1)} s`);
}
process.exit(bad ? 1 : 0);
