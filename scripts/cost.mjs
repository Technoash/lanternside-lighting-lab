// Work per frame that doesn't depend on whose graphics card it is: main-thread ms, and tree steps a pixel.
import { chromium } from "playwright"; const [, , PORT] = process.argv;
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(0); p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => /error|warn/.test(m.type()) && !/Failed to load|GPU stall/.test(m.text()) && console.log(m.text().slice(0, 900)));
await p.goto(`http://localhost:${PORT}/`); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden);
await p.evaluate(async () => { const q = proto; q.pause(true); q.v.settings.pixelRatio = 1; q.v.resize(); for (let i = 0; i < 260; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 15)); } });
for (const [n, h, js] of [["street day", 16.4, ""], ["street night", 21, ""], ["town", 17, "await q.go('Over the town')"], ["cafe", 14, "await q.go('Copper Kettle café')"]]) console.log(n, JSON.stringify(await p.evaluate(async ([h, js]) => {
  const q = proto, v = q.v; q.setHour(h); await eval(`(async()=>{${js}})()`); const gl = v.renderer.getContext(); for (let i = 0; i < 14; i++) { q.tick(0.016); v.render(); v.finish(); }
  const T = { tick: 0, probesCpu: 0 }; const r = v.renderer.render, wrap = (o, k, n) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(); try { return f.apply(this, a); } finally { T[n] = (T[n] ?? 0) + performance.now() - t; } }; return () => { o[k] = f; }; };
  // The renderer stubbed out, so only our own scheduling is timed.
  v.renderer.render = () => {}; const un = wrap(v.probes, "render", "probesCpu"); const N = 60; for (let i = 0; i < N; i++) { v.probes.render(v.renderer, v.camera.position, i); const t = performance.now(); q.tick(0.016); T.tick += performance.now() - t; } un(); v.renderer.render = r;
  for (const k in T) T[k] = +(T[k] / N).toFixed(2);
  let gpu = 0; for (let i = 0; i < 6; i++) { q.tick(0.016); const t = performance.now(); v.probes.render(v.renderer, v.camera.position, 100 + i); v.finish(); gpu += performance.now() - t; } T.probePass = +(gpu / 6).toFixed(0);
  v.settings.view = 6; q.tick(0.016); v.render(); const t = v.trace.target, W = t.width, H = t.height, a = new Uint16Array(W * H * 4); v.renderer.readRenderTargetPixels(t, 0, 0, W, H, a); const f = (x) => { const e = (x >> 10) & 31, m = x & 1023; return e ? 2 ** (e - 15) * (1 + m / 1024) : 0; }; let s = 0, c = 0, top = 0; for (let i = 0; i < a.length; i += 4) { const x = f(a[i]); if (x) { s += x; c++; top = Math.max(top, x); } } v.settings.view = 0; T.stepsPerPixel = Math.round(s / c); T.worst = top; return T; }, [h, js])));
await b.close();
