// Fewer bounce rays: what is lost? Against many rays a pixel, still and arriving at speed; and how much the shade crawls from frame to frame.
import { chromium } from "playwright"; import fs from "node:fs";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(0); const seen = new Set(); p.on("console", (m) => { const t = m.text().slice(0, 900); if (["error", "warning"].includes(m.type()) && !/Failed to load|GPU stall|swiftshader/i.test(t) && !seen.has(t)) { seen.add(t); console.log("PAGE", t); } }); p.on("pageerror", (e) => console.log("PAGE", e.message));
await p.goto("http://localhost:4804/"); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden); fs.mkdirSync("/tmp/rate", { recursive: true });
await p.evaluate(async () => { const q = proto; q.pause(true); q.setBackend("webgl"); q.v.settings.pixelRatio = 1; q.setMode("rays"); q.setScale(0.5); for (let i = 0; i < 200; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 15)); }
  window.half = (x) => { const e = (x >> 10) & 31, m = x & 1023, s = x >> 15 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m / 2 ** 24); };
  window.lit = () => { const v = proto.v, t = v.compose.target, a = new Uint16Array(t.width * t.height * 4); v.renderer.readRenderTargetPixels(t, 0, 0, t.width, t.height, a); return Float32Array.from(a, half); }; });
const scenes = [["street", "The car", 16.4], ["night", "High Street", 21], ["pub", "The Anchor pub", 14]];
for (const [n, place, hour] of scenes) {
  await p.evaluate(async ([place, hour]) => { const q = proto, v = q.v; q.setHour(hour); await q.go(place); q.controls.mode = "fly"; window.home = v.camera.position.clone(); window.yaw = q.controls.yaw; window.pitch = q.controls.pitch; v.probes.frozen = false; v.probes.budget = 2048; for (let i = 0; i < 60; i++) { q.tick(0); v.probes.render(v.renderer, v.camera.position, i); } v.probes.frozen = true; }, [place, hour]);
  for (const [name, rate, samples, frames] of [["truth", 1, 6, 40], ["every", 1, 1, 40], ["half", 2, 1, 40], ["quarter", 4, 1, 40]]) for (const moving of [0, 1]) {
    const r = await p.evaluate(async ([rate, samples, N, moving]) => {
      const q = proto, v = q.v, s = v.settings, d = new home.constructor(-Math.sin(yaw), 0, -Math.cos(yaw)); s.samples = samples; q.setRate(rate); s.view = 0; v.frame = 0; v.reset(); const pose = (i) => { const k = moving ? (N - i) / 60 : 0; v.camera.position.copy(home).addScaledVector(d, -k * (moving ? 5 : 0)); q.controls.yaw = yaw + k * 0.5; q.controls.pitch = pitch; };
      s.view = 2; let crawl = 0, last = null, sum = 0; for (let i = 0; i <= N; i++) { pose(i); q.tick(0); v.render(); if (i >= N - 5) { const a = lit(); if (last && !moving) { let e = 0, t = 0; for (let j = 0; j < a.length; j++) if (j % 4 < 3) { e += Math.abs(a[j] - last[j]); t += a[j]; } crawl += e / t; } last = a; } if (i % 4 === 0) await new Promise((r) => setTimeout(r)); }
      s.view = 0; v.render(); const url = v.renderer.domElement.toDataURL(); return [[...last].map((x) => +x.toFixed(4)), crawl / 5, url];
    }, [rate, samples, frames, moving]);
    fs.writeFileSync(`/tmp/rate/${n}_${name}_${moving}.png`, Buffer.from(r[2].split(",")[1], "base64")); fs.writeFileSync(`/tmp/rate/${n}_${name}_${moving}.json`, JSON.stringify(r[0])); console.log(n, name, moving ? "moving" : "still", "crawl", (r[1] * 100).toFixed(2) + "%");
  }
}
await b.close();
