// Our own joints on a straight flat walk or run, for the gait sums that are also made on films.
//   node node_modules/.cache/joints.mjs <out.json> [pace,pace,...]   one entry a body and pace: "f walk 1.25": frames of 57 numbers (19 joints, x y z), 60 a second
import fs from "node:fs";
import { body, go, Land, make } from "./course.js";
const [file = "joints.json", paces = "1.25,1.6,3,4.9"] = process.argv.slice(2), land = new Land(), out: Record<string, number[][]> = {};
for (const sex of ["f", "m"] as const) { const p = await body(sex, land); for (const pace of paces.split(",").map(Number)) { const c = make("flat", 1000, sex); c.path = [[0, 0], [0, 12 + pace * 10]]; c.pace = pace; const rows: number[][] = [], S = p.body.head.skeleton;
  go(land, p, c, (_t, q) => { const r: number[] = []; for (let b = 0; b < S.length; b++) { const e = q.bones[b]!.elements, a = S[b]!.at; r.push(e[0]! * a[0] + e[4]! * a[1] + e[8]! * a[2] + e[12]!, e[1]! * a[0] + e[5]! * a[1] + e[9]! * a[2] + e[13]!, e[2]! * a[0] + e[6]! * a[1] + e[10]! * a[2] + e[14]!); } rows.push(r.map((v) => Math.round(v * 1e4) / 1e4)); }); out[`${sex} ${pace}`] = rows; } }
fs.writeFileSync(file, JSON.stringify(out)); console.log(Object.entries(out).map(([k, v]) => `${k}: ${v.length} frames`).join(", "));
