// The lamps of a steel car drawn out into streaks in its walls, seen from inside the shut car: the top of a side wall from
// one standing place and from a step further on (the streaks have to have moved along the wall), and the doors from the
// rear wall, from the middle and from a step aside. Says how many lamps the pass was given.
//   PORT=<port> WORLD=<world> LIFT=<its id, or how it begins> [HOUR=14] node scripts/lifts-streaks.mjs <folder for pictures>
import { chromium } from "playwright"; import fs from "node:fs";
const { PORT = 5180, WORLD = "", LIFT = "", HOUR = "14" } = process.env, OUT = process.argv[2]; if (!OUT || !LIFT) { console.log("LIFT=<id> node scripts/lifts-streaks.mjs <folder for pictures>"); process.exit(1); }
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(240000); page.on("pageerror", (e) => console.log("FAIL no errors:", e.message.slice(0, 300)));
page.on("framenavigated", (f) => { if (f === page.mainFrame()) console.log("     the page went to", f.url()); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const ev = (f, a) => page.evaluate(f, a); fs.mkdirSync(OUT, { recursive: true });
const r = await ev(async ([LIFT, HOUR]) => { const q = proto, L = q.lifts, l = (L?.list ?? []).find((x) => x.spec.id.startsWith(LIFT)); if (!l) return { none: `no lift ${LIFT}` }; const s = l.spec, id = s.id, car = L.world.cars.get(id), cam = q.v.camera, dt = 1 / 30, k = Math.max(0, s.hall?.lobby ?? s.stops.findIndex((x) => x.y > -1 && !x.key)), d = s.car.d / 2, w = s.car.w / 2;
  q.pause(true); q.setWeather("dry"); q.setHour(+HOUR); q.extra("crowd", false); document.getElementById("rail").hidden = true; q.controls.mode = "fly";
  const P = (px, py, pz) => { const c = Math.cos(s.yaw), m = Math.sin(s.yaw); return cam.position.clone().set(s.at[0] + px * c + pz * m, s.at[1] + s.stops[k].y + py, s.at[2] - px * m + pz * c); };
  window.frame = async (eye, at, cut = false) => { q.tick(dt); cam.fov = 60; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld(); if (cut) q.v.jump = true; q.v.render(); await q.v.finish(); };
  window.look = async (eye, at, frames = 50) => { await frame(eye, at, true); for (let i = 0; i < frames; i++) await frame(eye, at); return q.v.gpu.brushed.count; };
  const out = P(0.25, 1.66, d + 3), door = P(0, 1.5, d); await frame(out, door, true); L.request({ lift: id, by: "eye", do: "go", stop: k }); let t = 0; const open = () => car.stop === k && car.to < 0 && car.phase === "open"; while (t < 90 && !open()) { if (car.stop === k && car.to < 0 && car.phase === "shut") L.request({ lift: id, by: "eye", do: "open" }); await frame(out, door); t += dt; } if (!open()) return { none: "the car did not come", phase: car.phase };
  const mid = P(0, 1.66, 0); await frame(mid, P(0, 1.6, -d), true); L.request({ lift: id, by: "eye", do: "close" }); t = 0; while (t < 40 && car.phase !== "shut") { await frame(mid, P(0, 1.6, -d)); t += dt; }
  window.S = { wallA: [P(w - 0.3, 1.66, d - 0.35), P(-w, 1.95, -0.1)], wallB: [P(w - 0.3, 1.66, d - 0.65), P(-w, 1.95, -0.1)], doorsA: [P(0, 1.66, -d + 0.25), P(0, 1.8, d)], doorsB: [P(0.25, 1.66, -d + 0.25), P(0, 1.8, d)] };
  return { id, model: s.model ?? "", lamps: s.lamps.length, phase: car.phase }; }, [LIFT, HOUR]);
if (r.none) { console.log("FAIL", JSON.stringify(r)); await b.close(); process.exit(1); } const n = r.id.replace(/[^a-zA-Z0-9]+/g, "-"), drawn = {};
for (const [v, name] of [["wallA", "1-top-of-a-side-wall"], ["wallB", "2-the-same-a-step-on"], ["doorsA", "3-the-doors-from-the-rear"], ["doorsB", "4-the-same-a-step-aside"]]) { drawn[v] = await ev((v) => look(S[v][0], S[v][1]), v); await page.screenshot({ path: `${OUT}/${n}-${name}.jpg`, type: "jpeg", quality: 86 }); }
console.log("    ", JSON.stringify({ ...r, drawn })); console.log(Object.values(drawn).every((c) => c >= Math.min(12, r.lamps)) ? "ok  " : "FAIL", "the pass is given a dozen lamps or more of a ceiling that has them", JSON.stringify(drawn)); await b.close();
