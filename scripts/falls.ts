// Falls, without a graphics card: put in the air, and walked off an edge, from one to three metres. Nobody comes down in one frame, and the controller feels the ground.
//   npx esbuild scripts/falls.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/falls.mjs && node node_modules/.cache/falls.mjs
import { Yard, person, v3 } from "./yard.js"; import { Rumble } from "../src/app/rumble.js";
let bad = 0; const ok = (name: string, good: boolean, says: string): void => { if (!good) bad++; console.log(`${good ? "ok  " : "FAIL"} ${name}: ${says}`); };
for (const sex of ["f", "m"] as const) for (const h of [1, 2, 3]) for (const walks of [false, true]) {
  const yard = new Yard(); if (walks) yard.boxes = [{ x0: -4, x1: 4, z0: -6, z1: 0, y1: h }]; const p = await person(sex, yard as never), rumble = new Rumble({ last: "pad", on: true, shake() {} } as never), gaze = { x: 0, y: 0 } as never; let felt = 0, most = 0; rumble.hit = (k: number): void => { felt = Math.max(felt, k); };
  if (walks) p.place(v3(0, h, -2), 0); else { p.place(v3(0, 0, 0), 0); for (let i = 0; i < 30; i++) p.step(1 / 60, gaze); p.place(v3(0, h, 0), 0); } let was = p.at.y;
  for (let i = 0; i < 240; i++) { if (walks) p.walker.want.set(0, 0, 1.4); p.step(1 / 60, gaze); most = Math.max(most, (was - p.at.y) * 60); was = p.at.y; rumble.step(1 / 60, { foot: { y: p.at.y, who: p.who } }); }
  const free = Math.sqrt(2 * 9.8 * h); ok(`${sex === "f" ? "her" : "him"}, ${h} m, ${walks ? "walks off" : "put in the air"}`, most < free * 1.35 && most > free * 0.6 && felt > 0.15 && Math.abs(was) < 0.05, `${most.toFixed(1)} m/s at most (${free.toFixed(1)} if nothing slowed it), felt ${felt.toFixed(2)}, ends at ${was.toFixed(2)} m`); }
console.log(bad ? `${bad} wrong` : "all as it should be"); process.exit(bad ? 1 : 0);
