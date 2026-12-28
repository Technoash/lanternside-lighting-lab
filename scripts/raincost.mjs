// What a frame costs the card in heavy rain, pass by pass: the lower quarter of many readings, as anything else using the card only ever adds. PORT=5182 node scripts/raincost.mjs <scenes.json> <name ...>
import { chromium } from "playwright"; import fs from "node:fs";
const [, , FILE, ...ONLY] = process.argv, PORT = process.env.PORT || 5180, b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
for (const s of JSON.parse(fs.readFileSync(FILE, "utf8")).filter((s) => ONLY.includes(s.n))) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(120000); await p.goto(`http://localhost:${PORT}/${process.env.WORLD ? `#${process.env.WORLD}` : ""}`); await p.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  console.log(s.n, JSON.stringify(await p.evaluate(async (s) => {
    const q = proto; q.pause(true); q.setHour(s.hour); q.setScale(720); q.setWeather(s.weather); await q.go(s.go); for (let i = 0; i < 400 && !q.town.idle; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 25)); }
    if (s.set) await new Function("q", `return (async () => { ${s.set} })()`)(q); const wall = [], each = s.each ? new Function("q", "t", s.each) : null, all = {}; q.v.gpu.clock.smooth = false;
    for (let f = 0; f < 260; f++) { each?.(q, -1); q.rainOn(1 / 30); q.tick(1 / 30); const t = performance.now(); q.v.render(); await q.v.finish(); if (f < 100) continue; wall.push(performance.now() - t); let sum = 0; for (const [k, ms] of q.v.passTimes) { (all[k] ??= []).push(ms); sum += ms; } (all.total ??= []).push(sum); }
    return Object.fromEntries(Object.entries(all).map(([k, a]) => [k, +a.sort((x, y) => x - y)[a.length >> 2].toFixed(2)]).concat([["wall", +wall.sort((x, y) => x - y)[wall.length >> 2].toFixed(2)]]));
  }, s))); await p.close();
} await b.close();
