// A short film inside a lift's car, to see that the lines its lamps draw in brushed steel are alive: the camera steps left
// and right, crouches, walks up to the door wall and back; somebody walks along that wall between it and the lamps; then the
// lamps go out. Frames are written as pictures; the last line printed is the command that joins them into a film.
//   PORT=<port> WORLD=<a world with lifts> LIFT=<a lift's id> node scripts/lifts-steel.mjs <folder for frames> [frames a second, 20]
import { chromium } from "playwright"; import fs from "node:fs";
const { PORT = 5180, WORLD = "", LIFT = "" } = process.env, [OUT, RATE = "20"] = process.argv.slice(2), FPS = +RATE; let bad = 0; if (!OUT) { console.log("lifts-steel.mjs <folder> [frames a second]"); process.exit(64); } fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 960, height: 540 } }); page.setDefaultTimeout(180000);
page.on("pageerror", (e) => { bad++; console.log("FAIL page error:", e.message.slice(0, 400)); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
await page.addStyleTag({ content: "#gear, #panel, #rail, #touch, #note, #results { display: none !important }" });
const r = await page.evaluate(async ([id, fps]) => {
  const q = proto, L = q.lifts, l = L?.list.find((x) => x.spec.id === id) ?? L?.list[0]; if (!l) return null; q.pause(true); q.setWeather("dry"); q.setHour(14); const s = l.spec, car = L.world.cars.get(s.id), c = Math.cos(s.yaw), n = Math.sin(s.yaw), cam = q.v.camera, V3 = cam.position.constructor, me = q.people[0], X = s.car.w / 2, Z = s.car.d / 2;
  const out = (x, y, z) => new V3(s.at[0] + x * c + z * n, s.stops[car.stop].y + y, s.at[2] - x * n + z * c), run = async (t) => { for (let i = 0; i < Math.max(1, Math.round(t * 60)); i++) { q.tick(1 / 60); if (i % 10 === 9) await new Promise((r) => setTimeout(r)); } };
  L.request({ lift: s.id, by: "film", do: "hold", on: false }); L.request({ lift: s.id, by: "film", do: "close" }); for (let t = 0; t < 30 && car.phase !== "shut"; t += 0.1) await run(0.1);
  // Somebody in the corner by the door, who will walk along the door wall; the camera is nobody's.
  const wall = Z - 0.28, side = Math.min(0.55, X - 0.22); q.controls.mode = "her"; me.place(out(side, 0, wall), s.yaw - Math.PI / 2); await run(0.5);
  /** Where the camera is and what on the door wall it looks at, in the car's metres, at so many seconds: [t, eye x, y, z, look x, y]. It ends low and to one side, looking up along the door wall: from there the part of the wall she hides from the lamps is in plain sight beside her, and the lines the far lamps draw are low enough for her shoulders to hide. */
  const far = -Math.min(0.5, Z - 0.35), sx = Math.min(0.4, X - 0.3), low = [-sx - 0.15, 0.6, Z - 0.8, 0.15, 1.2], keys = [[0, 0, 1.6, far, 0, 1.6], [0.7, -sx, 1.6, far, -sx * 0.3, 1.6], [1.7, sx, 1.6, far, sx * 0.3, 1.6], [2.4, 0, 1.6, far, 0, 1.6], [3.1, 0, 1.0, far, 0, 1.45], [3.8, 0, 1.6, far, 0, 1.6], [4.8, 0.05, 1.62, Z - 0.5, 0, 1.72], [5.8, ...low], [9.6, ...low]];
  const at = (t) => { let i = 0; while (i < keys.length - 2 && keys[i + 1][0] <= t) i++; const a = keys[i], b = keys[i + 1], u = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))), e = u * u * (3 - 2 * u); return a.map((v, k) => v + (b[k] - v) * e); };
  window.film = { fps, walking: false, t: 0, step: async (i) => { const t = i / fps, f = window.film; f.t = t;
    if (t >= 6 && t < 8.6) { /* To and fro along the wall. */ const to = out(t < 6.8 || t >= 7.6 ? 0.1 : side, 0, wall), near = Math.hypot(to.x - me.at.x, to.z - me.at.z) < 0.08; if (!near) { q.controls.keys.add("KeyW"); q.controls.yaw = Math.atan2(-(to.x - me.at.x), -(to.z - me.at.z)); } else q.controls.keys.delete("KeyW"); } else q.controls.keys.delete("KeyW");
    if (t >= 8.5) L.lamps(s.id, false);
    for (let k = 0; k < Math.round(60 / fps); k++) q.tick(1 / 60); const [, x, y, z, lx, ly] = at(t); cam.fov = 62; cam.updateProjectionMatrix(); cam.position.copy(out(x, y, z)); cam.lookAt(out(lx, ly, Z)); cam.updateMatrixWorld(); if (!i) q.v.jump = true; q.v.render(); await q.v.finish(); } };
  for (let i = 0; i < 40; i++) { q.tick(0); const [, x, y, z, lx, ly] = at(0); cam.fov = 62; cam.updateProjectionMatrix(); cam.position.copy(out(x, y, z)); cam.lookAt(out(lx, ly, Z)); cam.updateMatrixWorld(); if (!i) q.v.jump = true; q.v.render(); await q.v.finish(); }
  return { lift: s.id, maker: s.maker, car: s.car, lamps: l.lamps.length, given: q.v.gpu.brushed.count };
}, [LIFT, FPS]);
if (!r) { console.log("FAIL: this world has no lifts."); await b.close(); process.exit(1); } console.log("    ", JSON.stringify(r));
const N = Math.round(9.6 * FPS), ms = (name) => page.evaluate((name) => proto.v.gpu.clock?.ms.get(name) ?? -1, name); let steel = 0, whole = 0, count = 0;
for (let i = 0; i < N; i++) { await page.evaluate((i) => window.film.step(i), i); await page.screenshot({ path: `${OUT}/f${String(i).padStart(4, "0")}.jpg`, type: "jpeg", quality: 84 }); if (i > 10 && i < 8 * FPS) { const a = await ms("steel"), all = await page.evaluate(() => [...(proto.v.gpu.clock?.ms ?? [])].reduce((t, [, v]) => t + v, 0)); if (a >= 0) { steel += a; whole += all; count++; } } }
const dark = await page.evaluate(() => ({ given: proto.v.gpu.brushed.count, all: [...(proto.v.gpu.clock?.ms ?? [])].reduce((t, [, v]) => t + v, 0) }));
console.log(`     on the card, a frame: the lines ${(steel / Math.max(1, count)).toFixed(2)} ms of ${(whole / Math.max(1, count)).toFixed(2)} ms in all; lamps given at the end ${dark.given}`);
console.log(`ffmpeg -y -loglevel error -framerate ${FPS} -i ${OUT}/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 27 -preset slow <film>.mp4`);
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
