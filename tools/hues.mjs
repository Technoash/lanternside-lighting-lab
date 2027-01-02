// Writes a hue into every lamp of the sample town that a building's fitter would have chosen: `node tools/hues.mjs [town.json]`. Each is settled by
// the building the lamp is in (or by the 8 m square it stands in) and by nothing else, so the same place has the same colour every time.
import fs from "node:fs";
const file = process.argv[2] ?? "public/town/town.json", town = JSON.parse(fs.readFileSync(file, "utf8"));
const dealt = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const pick = (list, s) => list[Math.floor(dealt(s) * list.length)];
const HOMES = ["2200k", "2700k", "2700k", "3000k", "4000k"], WORK = ["3000k", "3500k", "4000k", "4000k", "5000k", "6500k"], NEON = ["neon-red", "neon-blue", "neon-pink", "neon-green", "neon-violet", "neon-amber", "neon-cyan"];
const count = {};
for (const l of town.lamps) {
  const [x, y, z] = l.at, b = town.buildings.findIndex((o) => o.rect && x > o.rect[0] - 0.6 && x < o.rect[1] + 0.6 && z > o.rect[2] - 0.6 && z < o.rect[3] + 0.6), who = b < 0 ? `at ${Math.floor(x / 8)} ${Math.floor(z / 8)}` : `building ${b}`, kind = l.c[2];
  delete l.hue;
  if (kind < 0.2) continue; // street lamps are the council's, all alike
  if (kind < 0.4) l.hue = pick(HOMES, `porch ${who}`);
  else if (kind < 0.6) l.hue = dealt(`neon ${who}`) < 0.4 ? pick(NEON, `colour ${who}`) : pick(WORK, `sign ${who}`);
  else if (kind < 0.8) l.hue = pick(/house|home|flat|apartment/.test(town.buildings[b]?.type ?? "") ? HOMES : WORK, `room ${who} ${Math.floor(y / 3.6)}`);
  else if (kind > 0.925) l.hue = pick(WORK, `always ${who}`);
  else continue; // signals
  count[l.hue] = (count[l.hue] ?? 0) + 1;
}
fs.writeFileSync(file, JSON.stringify(town));
console.log(count);
