// Which switch makes the small picture closest to a clean full-size one? Still, and after moving to the same spot.
import { chromium } from "playwright"; import fs from "node:fs";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 768, height: 432 } }); p.setDefaultTimeout(0); p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && !/Failed to load/.test(m.text()) && console.log(m.text().slice(0, 500)));
await p.goto("http://localhost:4804/"); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden);
await p.evaluate(async () => { const q = proto; q.pause(true); q.v.settings.pixelRatio = 1; q.setMode("rays"); q.setHour(16.4); for (let i = 0; i < 260; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 15)); } q.controls.mode = "fly"; });
const now = { samples: 1, sharpTextures: true, tightLight: true, holdStill: true }, old = { samples: 1, sharpTextures: false, tightLight: false, holdStill: false };
await p.evaluate(() => { const q = proto; q.v.camera.position.set(13.2, 4.9, 236); q.v.probes.budget = 2048; for (let i = 0; i < 90; i++) q.v.probes.render(q.v.renderer, q.v.camera.position, i); q.v.probes.frozen = true; });
const cases = { fsr: { ...now, up: "fsr3" }, fsrfull: { ...now, up: "fsr3", scale: 1 } };
const out = {};
for (const [n, c] of Object.entries(cases)) for (const motion of [0, 1]) for (const view of [0, 1]) {
  if (motion && n === "ref") continue;
  const r = await p.evaluate(async ({ c, motion, view }) => {
    const q = proto, s = q.v.settings; Object.assign(s, { samples: c.samples, sharpTextures: c.sharpTextures, tightLight: c.tightLight, holdStill: c.holdStill, denoise: c.denoise ?? 4, view, upscaler: c.up }); q.v.upscaler.tune.set(...(c.tune ?? [1.4, 0.9, 0.35, 0])); q.setScale(c.scale ?? 0.5); q.v.reset(); const N = c.frames ?? 24; let ms = 0;
    for (let i = 0; i <= N; i++) { const k = (N - i) / 60; q.v.camera.position.set(13.2 + (motion ? k * 0.8 : 0), 4.9, 236 + (motion ? k * 9 : 0)); q.controls.yaw = 0.16 + (motion ? k * 0.12 : 0); q.controls.pitch = -0.06; q.tick(0); const t = performance.now(); q.v.render(); q.v.finish(); ms += performance.now() - t; if (i % 4 === 0) await new Promise((r) => setTimeout(r)); }
    return [ms / N, (() => { q.v.render(); return q.v.renderer.domElement.toDataURL(); })()];
  }, { c, motion, view });
  fs.writeFileSync(`/tmp/ab/${n}_${motion}${view}.png`, Buffer.from(r[1].split(",")[1], "base64")); if (!motion && !view) console.log(n, r[0].toFixed(0), "ms");
}
await b.close();
