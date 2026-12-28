// Are the two light caches and the two ray passes giving the same light? Averages over many frames, from a cold start.
import { chromium } from "playwright";
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome", args: ["--enable-unsafe-webgpu", "--use-webgpu-adapter=swiftshader", "--enable-features=Vulkan", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const p = await b.newPage({ viewport: { width: 256, height: 144 } }); p.setDefaultTimeout(0); p.on("console", (m) => /webgpu/i.test(m.text()) && console.log(m.text().slice(0, 700)));
await p.goto("http://localhost:4804/"); await p.waitForFunction(() => document.getElementById("load").parentElement.hidden);
console.log(await p.evaluate(async (hour) => {
  const q = proto, v = q.v; q.pause(true); v.settings.pixelRatio = 1; q.setScale(0.5); q.setHour(hour); for (let i = 0; i < 260; i++) { q.town.stream(v.camera.position); await new Promise((r) => setTimeout(r, 15)); }
  const half = (x) => { const e = (x >> 10) & 31, m = x & 1023, s = x >> 15 ? -1 : 1; return s * (e ? 2 ** (e - 15) * (1 + m / 1024) : m / 2 ** 24); }, out = [], N = 17280, d = v.gpu.device;
  const say = (n, a, ch = 4) => { const s = new Array(ch).fill(0); for (let i = 0; i < a.length; i++) s[i % ch] += a[i]; out.push(n.padEnd(22) + s.map((x) => (x / (a.length / ch)).toFixed(4)).join("  ")); };
  const layer = (t, w, h, k) => { const gl = v.renderer.getContext(), a = new Uint16Array(w * h * 4), was = gl.getParameter(gl.FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.FRAMEBUFFER, v.renderer.properties.get(t).__webglFramebuffer); gl.readBuffer(gl.COLOR_ATTACHMENT0 + k); gl.readPixels(0, 0, w, h, gl.RGBA, gl.HALF_FLOAT, a); gl.readBuffer(gl.COLOR_ATTACHMENT0); gl.bindFramebuffer(gl.FRAMEBUFFER, was); return a; };
  const pull = async (t) => { const row = Math.ceil((t.w * 8) / 256) * 256, buf = d.createBuffer({ size: row * t.h, usage: 9 }), e = d.createCommandEncoder(); e.copyTextureToBuffer({ texture: t.texture }, { buffer: buf, bytesPerRow: row }, [t.w, t.h]); d.queue.submit([e.finish()]); await buf.mapAsync(1); const a = buf.getMappedRange(), o = new Float32Array(t.w * t.h * 4); for (let y = 0; y < t.h; y++) { const r = new Uint16Array(a, y * row, t.w * 4); for (let i = 0; i < r.length; i++) o[y * t.w * 4 + i] = half(r[i]); } return o; };
  const raw = {}; const { width: w, height: h } = { width: 128, height: 72 };
  for (const back of ["webgl", "webgpu"]) {
    q.setBackend(back); v.settings.split = false; v.probes.budget = 2048; for (let i = 0; i < 40; i++) { q.tick(0); v.render(); if (i % 5 === 0) await v.finish(); } v.reset(); v.frame = 500; q.tick(0); v.render(); await v.finish();
    raw[back] = back === "webgl" ? Float32Array.from(layer(v.trace.target, w, h, 1), half) : await pull(v.gpu.rays[1]);
  }
  const bins = {}; for (let i = 0; i < w * h; i++) { const a = raw.webgl, b = raw.webgpu, o = i * 4, key = `gl ${a[o + 3] >= 0.999 ? "miss" : a[o + 3] > 0 ? "hit" : "none"} / gpu ${b[o + 3] >= 0.999 ? "miss" : b[o + 3] > 0 ? "hit" : "none"}`, x = (bins[key] ??= { n: 0, a: [0, 0, 0, 0], b: [0, 0, 0, 0], eg: [] }); x.n++; for (let k = 0; k < 4; k++) { x.a[k] += a[o + k]; x.b[k] += b[o + k]; } if (x.eg.length < 4 && i % 97 === 0) x.eg.push([...a.slice(o, o + 4)].map((z) => z.toFixed(3)) + " vs " + [...b.slice(o, o + 4)].map((z) => z.toFixed(3))); }
  for (const [k, x] of Object.entries(bins)) out.push("web " + k + " n=" + x.n + " gl " + x.a.map((z) => (z / x.n).toFixed(3)) + " gpu " + x.b.map((z) => (z / x.n).toFixed(3)) + "\nweb   " + x.eg.join("\nweb   "));
  return out.join("\n");
}, +(process.argv[2] ?? 16.4)));
await b.close();
