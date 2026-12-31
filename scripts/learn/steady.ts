// Does a body hold a steady walk, jog and run? Twenty seconds straight on flat ground, both bodies: how far shoulders and hips are off the way
// they go in the worst second, how the hips' height wanders, steps a minute, and whether the pace asked for was kept. What the score cannot see.
//   node node_modules/.cache/steady.mjs [paces 1.25,1.6,3,4.9] [out.json]      GAIT=, NUMBERS=, FIRM= as for run.ts
import fs from "node:fs";
import { body, go, Land, make } from "./course.js";
const [paces = "1.25,1.6,3,4.9", file] = process.argv.slice(2), land = new Land(), rows: Record<string, number | string>[] = []; let bad = 0;
console.log("body pace | shoulders off  hips off  hips low..high-low cm  steps/min  pace kept | steady?");
for (const sex of ["f", "m"] as const) { const p = await body(sex, land); for (const pace of paces.split(",").map(Number)) { const c = make("flat", 1000, sex); c.path = [[0, 0], [0, 3 + pace * 20]]; c.pace = pace; c.marks = []; let x0 = 0, z0 = 0, far = 0, n = 0;
  const g = go(land, p, c, (t, q) => { if (t < 2) { x0 = q.at.x; z0 = q.at.z; } else if (t < 18) { far = Math.hypot(q.at.x - x0, q.at.z - z0); n++; } }), kept = far / (n / 60) / pace, m = g.more, ok = m.twist! < 20 && m.hipsOff! < 20 && m.bob! < 0.1 && kept > 0.85 && kept < 1.15; if (!ok) bad++;
  rows.push({ sex, pace, twist: m.twist!, hipsOff: m.hipsOff!, hipLow: m.hipLow!, bob: m.bob!, steps: (g.steps / g.secs) * 60, kept, slide: g.found.slide, jolt: g.found.jolt, self: g.found.self, ok: ok ? 1 : 0 });
  console.log(`${sex}   ${pace.toFixed(2).padStart(5)} | ${m.twist!.toFixed(0).padStart(8)} deg ${m.hipsOff!.toFixed(0).padStart(7)} deg   ${(m.hipLow! * 100).toFixed(0).padStart(4)} .. +${(m.bob! * 100).toFixed(0).padEnd(3)} ${((g.steps / g.secs) * 60).toFixed(0).padStart(12)} ${(kept * 100).toFixed(0).padStart(9)}% | ${ok ? "steady" : "NOT STEADY"}`); } }
console.log(`${rows.length - bad} of ${rows.length} steady (shoulders and hips within 20 degrees, hips' height within 10 cm, pace within 15%)`); if (file) fs.writeFileSync(file, JSON.stringify(rows));
