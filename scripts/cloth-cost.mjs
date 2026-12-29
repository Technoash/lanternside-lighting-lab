// What the loose cloth costs a frame on the card, turn about: trousers, then each skirt, running. Alone on the card: gpu.sh time.
//   PORT=<port> WORLD=lanternside node scripts/cloth-cost.mjs [wear ...]
import { chromium } from "playwright";
const WEARS = process.argv.length > 2 ? process.argv.slice(2) : ["gym", "maxi", "dress", "skirt"], b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }); page.setDefaultTimeout(150000); page.on("pageerror", (e) => console.log("PAGE", e.message));
await page.goto(`http://localhost:${process.env.PORT || 5180}/#${process.env.WORLD ?? "lanternside"}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const out = await page.evaluate(async (wears) => { const q = proto, got = {}, mid = (l) => [...l].sort((x, y) => x - y)[l.length >> 1] ?? 0; q.pause(true); q.setHour(15.5); await q.go("High Street"); q.controls.mode = "her"; q.v.gpu.clock && (q.v.gpu.clock.smooth = false);
  for (const w of wears) got[w] = { people: [], all: [] };
  for (let round = 0; round < 5; round++) for (const w of wears) { await q.dress(0, "wear", w); q.controls.keys.clear(); q.controls.keys.add("KeyW"); for (let i = 0; i < 90; i++) { if (i === 45) { q.controls.yaw += Math.PI; } q.tick(1 / 60); q.v.render(); await q.v.finish(); if (i > 25) { const t = Object.fromEntries(q.v.passTimes); let s = 0; for (const k in t) s += t[k]; got[w].people.push(t.people ?? 0); got[w].all.push(s); } } }
  return Object.fromEntries(wears.map((w) => [w, { people: mid(got[w].people), all: mid(got[w].all), names: [...q.v.passTimes].map((x) => x[0]).join(" ") }])); }, WEARS);
for (const w in out) console.log(`${w.padEnd(10)} people ${out[w].people.toFixed(2)} ms, the whole frame ${out[w].all.toFixed(2)} ms on the card`); console.log("parts:", Object.values(out)[0].names); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]);
process.exit(0);
