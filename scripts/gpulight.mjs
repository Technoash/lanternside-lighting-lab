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
  for (const back of ["webgl", "webgpu"]) {
    q.setBackend(back); v.probes.budget = 2048; v.settings.mirrors = false; v.probes.active = true; for (let i = 0; i < 60; i++) { q.tick(0); v.render(); if (i % 5 === 0) await v.finish(); } await v.finish();
    const pr = [0, 1, 2, 3, 4].map(() => new Float32Array(N * 4));
    if (back === "webgl") for (let k = 0; k < 5; k++) { const a = layer(v.probes.store, 240, 72, k); for (let i = 0; i < a.length; i++) pr[k][i] = half(a[i]); }
    else { const c = d.createBuffer({ size: N * 40, usage: 9 }), e = d.createCommandEncoder(); e.copyBufferToBuffer(v.gpu.probes, 0, c, 0, N * 40); d.queue.submit([e.finish()]); await c.mapAsync(1); const a = new Uint16Array(c.getMappedRange()); for (let i = 0; i < N; i++) for (let k = 0; k < 5; k++) for (let j = 0; j < 4; j++) pr[k][i * 4 + j] = half(a[(i * 5 + k) * 4 + j]); }
    pr.forEach((a, k) => say(`${back} probe ${k}`, a));
    if (back === "webgl") { const { width: w, height: h } = v.trace.target; for (let k = 0; k < 2; k++) { const a = layer(v.denoise.history.read, w, h, k); say(`webgl ${k ? "bounce" : "direct"}`, Float32Array.from(a, half)); } } else { say("webgpu direct", await pull(v.gpu.past[0])); say("webgpu bounce", await pull(v.gpu.past[1])); }
  } return out.join("\n");
}, +(process.argv[2] ?? 16.4)));
await b.close();
