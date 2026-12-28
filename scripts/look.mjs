// Headless look: node scripts/look.mjs <w> <h> <out prefix> <json steps>
import { chromium } from "playwright";
const [, , W, H, OUT, STEPS] = process.argv;
const b = await chromium.launch({ executablePath: process.env.CHROME || "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: +W, height: +H } });
const seen = new Set(); p.on("console", (m) => { const t = m.text().slice(0, 1800); if (!seen.has(t) && !/GPU stall|swiftshader/i.test(t)) { seen.add(t); console.log(m.type(), t); } }); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto("http://localhost:4801/"); const t0 = Date.now();
await p.waitForFunction(() => document.getElementById("load").parentElement.hidden || document.getElementById("boot").classList.contains("bad"), null, { timeout: 280000 });
console.log("ready", Date.now() - t0, await p.textContent("#load"));
await p.evaluate(() => window.proto.pause(true));
for (const s of JSON.parse(STEPS)) {
  const t = Date.now();
  await p.evaluate(async (s) => { const q = window.proto; if (s.mode) q.setMode(s.mode); if (s.scale) q.setScale(s.scale); if (s.go) await q.go(s.go); if (s.hour !== undefined) q.setHour(s.hour); if (s.js) await eval(`(async()=>{${s.js}})()`); if (s.view !== undefined) q.v.settings.view = s.view; q.v.probes.budget = s.budget ?? 1500; for (let i = 0; i < (s.frames ?? 12); i++) { q.tick(s.dt ?? 0.016); q.v.render(); if (i % 2) await new Promise((r) => setTimeout(r)); } }, s);
  await p.evaluate(() => { document.getElementById("panel").hidden = true; }); 
  const url = await p.evaluate(() => { const v = window.proto.v; v.render(); return v.renderer.domElement.toDataURL("image/png"); });
  (await import("node:fs")).writeFileSync(`${OUT}${s.name}.png`, Buffer.from(url.split(",")[1], "base64")); console.log(s.name, Date.now() - t, "ms", await p.evaluate(() => `${window.proto.v.renderer.getContext().getError()} cam ${window.proto.v.camera.position.toArray().map((x) => x.toFixed(1))} tiles ${window.proto.town.tiles.size} tris ${window.proto.v.rays.triangles}`));
}
await b.close();
