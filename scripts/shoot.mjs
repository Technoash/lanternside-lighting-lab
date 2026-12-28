// node scripts/shoot.mjs <w> <h> <out dir> <steps.json>: stills and frame sequences, stepped by a fixed clock.
import { chromium } from "playwright"; import fs from "node:fs";
const [, , W, H, OUT, FILE] = process.argv;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 320, height: 180 } }); p.setDefaultTimeout(0); p.on("pageerror", (e) => console.log("ERR", e.message));
await p.goto("http://localhost:4801/"); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden || document.querySelector(".bad"));
await p.evaluate(() => proto.pause(true)); await p.setViewportSize({ width: +W, height: +H }); await p.waitForTimeout(500);
for (const s of JSON.parse(fs.readFileSync(FILE))) {
  const t = Date.now();
  await p.evaluate(async (s) => { const q = proto; q.v.settings.pixelRatio = 1; q.v.probes.budget = 1500; q.setMode(s.mode ?? "rays"); q.setScale(s.scale ?? 0.67); if (s.go) await q.go(s.go); if (s.hour !== undefined) q.setHour(s.hour); for (let i = 0; i < (s.load ?? 200); i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 15)); } await eval(`(async()=>{${s.js ?? ""}})()`); }, s);
  const step = (dt, js) => p.evaluate(([dt, js]) => { const q = proto; eval(js ?? ""); q.tick(dt); q.v.render(); q.v.finish(); }, [dt, js]);
  for (let i = 0; i < (s.settle ?? 16); i++) await step(s.dt ?? 1 / 60, s.each);
  const save = async (name, q) => { const u = await p.evaluate((q) => { proto.v.render(); return proto.v.renderer.domElement.toDataURL(q ? "image/jpeg" : "image/png", q); }, q); fs.writeFileSync(`${OUT}/${name}`, Buffer.from(u.split(",")[1], "base64")); };
  if (s.film) for (let i = 0; i < s.film; i++) { const u = await p.evaluate(([dt, js]) => { const q = proto; eval(js ?? ""); q.tick(dt); q.v.render(); return q.v.renderer.domElement.toDataURL("image/jpeg", 0.95); }, [1 / 30, s.each]); fs.writeFileSync(`${OUT}/${s.name}_${String(i).padStart(4, "0")}.jpg`, Buffer.from(u.split(",")[1], "base64")); }
  else await save(`${s.name}.png`);
  console.log(s.name, Math.round((Date.now() - t) / 1000), "s", await p.evaluate(() => `${proto.car.speed.toFixed(1)} m/s car ${proto.car.root.position.toArray().map((x) => x.toFixed(0))}`));
}
await b.close();
