// Average of each FSR 3 trust mask with nothing moving: uncovered and light-changed should be near 0, history near 1.
import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(0); p.on("console", (m) => m.type() === "error" && !/Failed to load/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.goto("http://localhost:4804/"); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden);
for (const [scale, move] of [[0.5, 0], [1, 0], [0.5, 1]]) console.log(scale, move ? "moving" : "still", JSON.stringify(await p.evaluate(async ([scale, move]) => {
  const q = proto; q.pause(true); q.v.settings.pixelRatio = 1; q.setScale(scale); q.controls.mode = "fly"; const e0 = [13.2, 4.9, 236];
  for (let i = 0; i < 20; i++) { q.v.camera.position.set(e0[0], e0[1], e0[2] - move * i * 0.15); q.controls.yaw = 0.16; q.controls.pitch = -0.06; q.tick(0); q.v.render(); if (i % 5 === 0) await new Promise((r) => setTimeout(r)); }
  const t = q.v.fsr3.reacts[1], w = t.width, h = t.height, a = new Uint16Array(w * h * 4), s = [0, 0, 0, 0], big = [0, 0, 0, 0]; q.v.renderer.readRenderTargetPixels(t, 0, 0, w, h, a);
  const f = (x) => { const e = (x >> 10) & 31, m = x & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : m / 2 ** 24; }; for (let i = 0; i < a.length; i++) { const v = f(a[i]); s[i % 4] += v; if (v > 0.1) big[i % 4]++; } const n = w * h; return { mean: s.map((v) => +(v / n).toFixed(3)), over: big.map((v) => +(v / n).toFixed(3)) };
}, [scale, move])));
await b.close();
