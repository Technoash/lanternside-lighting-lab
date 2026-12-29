// What is written on the screen, in pictures of the whole page: the driving dial by day and night, a stand-in motorbike's, the list of
// keys, a phone, and everything hidden; and what it costs a frame.
//   PORT=<port> WORLD=lanternside node scripts/screen.mjs <out folder> [name ...]
import { chromium } from "playwright"; import fs from "node:fs";
const [, , OUT, ...ONLY] = process.argv, { PORT = 5180, WORLD = "" } = process.env; fs.mkdirSync(OUT, { recursive: true }); let bad = 0;
const SHOTS = [
  { n: "car-day", hour: 14, go: 2.5, keys: ["KeyW"], set: "proto.car.speed = 14" }, { n: "car-night", hour: 22.5, go: 1.5, keys: ["KeyW", "KeyA"], set: "proto.car.speed = 22" }, { n: "car-reverse", hour: 14, go: 1.4, keys: ["KeyS"] },
  { n: "motorbike", hour: 14, go: 0.3, keys: [], set: `S.dial.from(() => ({ name: "Stand-in motorbike", kmh: 96, revs: 0.93, red: 0.9, gear: "4", camera: "rider", lean: -31, refused: "Too fast for 1st" }))` },
  { n: "motorbike-back", hour: 14, go: 0.3, keys: [], set: `S.dial.from(() => ({ name: "Stand-in motorbike", kmh: 3, revs: 0.12, red: 0.9, gear: "N", camera: "chase", lean: 4, walking: true, hold: true }))` },
  { n: "help-car", hour: 14, go: 0.5, keys: [], tap: "KeyH" }, { n: "help-foot", as: "her", hour: 14, go: 0.5, keys: [], tap: "KeyH" }, { n: "panel", as: "her", hour: 14, go: 0.2, keys: [], set: `document.querySelector('#rail [value="move"]').click()` },
  { n: "phone", hour: 14, go: 3, keys: ["KeyW", "KeyA"], w: 844, h: 390, touch: true }, { n: "small", hour: 14, go: 3, keys: ["KeyW", "KeyA", "Space"], w: 900, h: 500 }, { n: "bare", hour: 14, go: 2, keys: ["KeyW"], set: `S.show("all", false, false)` },
].filter((s) => !ONLY.length || ONLY.includes(s.n));
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
for (const s of SHOTS) {
  const page = await b.newPage({ viewport: { width: s.w ?? 1280, height: s.h ?? 720 }, hasTouch: Boolean(s.touch) }); page.setDefaultTimeout(120000); page.on("pageerror", (e) => { bad++; console.log(s.n, "PAGE", e.message.slice(0, 300)); });
  await page.goto(`http://localhost:${PORT}/#${[WORLD, s.touch && "touch"].filter(Boolean).join("&")}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  await page.evaluate(async (s) => { const q = proto; q.pause(true); q.setHour(s.hour); if (s.as) document.querySelector(`#move [value="${s.as}"]`).click(); else await q.go("The car"); for (let i = 0; i < 200 && !q.town.idle; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 25)); } document.getElementById("note").hidden = true; window.run = async (n) => { for (let i = 0; i < n; i++) { q.tick(1 / 30); q.v.render(); await q.v.finish(); } }; await run(12); if (s.set) new Function("S", s.set)(q.screen); }, s);
  for (const k of s.keys) await page.keyboard.down(k); if (s.tap) await page.keyboard.press(s.tap); await page.evaluate((s) => run(Math.round(s.go * 30)), s); await page.screenshot({ path: `${OUT}/${s.n}.png` });
  console.log(s.n, await page.evaluate(() => `${proto.screen.ms.toFixed(3)} ms a frame, ${proto.screen.caption.said.map((x) => `[${x.cap}] ${x.words}`).join(" ")}`)); await page.close();
}
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
