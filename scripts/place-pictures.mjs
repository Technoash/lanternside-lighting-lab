// Every place a world offers in its list is gone to, as a player goes, and photographed: one that does not load fails.
//   PORT=<port> WORLD=<world> node scripts/place-pictures.mjs <folder for pictures> [part of a name ...]
import { chromium } from "playwright"; import fs from "node:fs"; import path from "node:path";
const { PORT = 5180, WORLD = "" } = process.env, [OUT, ...ONLY] = process.argv.slice(2); let bad = 0;
if (!OUT) { console.log("place-pictures.mjs <folder> [part of a name ...]"); process.exit(64); } fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(180000);
page.on("pageerror", (e) => { bad++; console.log("FAIL page error:", e.message.slice(0, 300)); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const names = (await page.evaluate(() => [...document.querySelectorAll("#places button")].map((x) => x.value))).filter((n) => !ONLY.length || ONLY.some((o) => n.includes(o)));
for (const n of names) {
  const there = await page.evaluate((n) => proto.go(n), n); await page.waitForTimeout(2500);
  const at = await page.evaluate(() => proto.v.camera.position.toArray().map((x) => +x.toFixed(2)));
  await page.screenshot({ path: path.join(OUT, `${n.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}.jpg`), type: "jpeg", quality: 85 });
  if (!there) bad++; console.log(there ? "ok  " : "FAIL", n, at.join(", "));
}
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
