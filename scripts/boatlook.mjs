// Pictures of the boats (or anything): one page, many views, a fixed step at a time.
//   PORT=5180 WORLD=lanternside node scripts/boatlook.mjs <out folder> <views.json> [name ...]
// A view: { n, hour, weather, set, each, frames, dt, at: [x, y, z], look: [x, y, z], fov, w, h, lines }. `set` runs once, `each` before every frame (q, t, i); without `at` the game's own camera is kept. What `set` returns is printed.
import { chromium } from "playwright"; import fs from "node:fs"; import path from "node:path";
const [, , OUT, FILE, ...ONLY] = process.argv, views = JSON.parse(fs.readFileSync(FILE, "utf8")).filter((s) => !ONLY.length || ONLY.includes(s.n)); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: views[0].w ?? 1280, height: views[0].h ?? 720 }, deviceScaleFactor: 1 }), seen = new Set(); page.setDefaultTimeout(180000);
const say = (t) => { if (!seen.has(t)) { seen.add(t); console.log("PAGE", t.slice(0, 900)); } }; page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Failed to load resource|GPU stall/i.test(m.text())) say(m.text()); }); page.on("pageerror", (e) => say(e.stack ?? e.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5180}/#${process.env.WORLD ?? "lanternside"}`); await page.waitForFunction(() => (window.proto && document.getElementById("load").parentElement.hidden) || document.getElementById("load").parentElement.classList.contains("bad"));
if (!(await page.evaluate(() => window.proto?.v.onGpu))) { console.log("not running:", await page.textContent("#load"), await page.textContent("#nogpu")); process.exit(1); }
for (const s of views) {
  const r = await page.evaluate(async (s) => {
    const q = proto, v = q.v, c = v.camera; q.pause(true); q.setHour(s.hour ?? 15.5); q.setScale(s.lines ?? 900); if (s.weather) q.setWeather(s.weather); let out = null; if (s.at) q.controls.mode = "fly"; if (s.set) out = await new Function("q", `return (async () => { ${s.set} })()`)(q); const each = s.each ? new Function("q", "t", "i", s.each) : null;
    const put = () => { if (s.at) { c.position.set(...s.at); c.lookAt(...s.look); c.fov = s.fov ?? 50; c.updateProjectionMatrix(); c.updateMatrixWorld(); } }; put(); for (let i = 0; i < 300; i++) { q.town.stream(c.position); if (q.town.idle) break; await new Promise((r) => setTimeout(r, 25)); }
    const dt = s.dt ?? 1 / 30; for (let i = 0; i < (s.frames ?? 40); i++) { put(); each?.(q, i * dt, i); q.rainOn(dt); q.tick(dt); put(); each?.(q, i * dt, i); v.render(); if (i % 3 === 0) await v.finish(); } await v.finish();
    const k = await v.gpu.snapshot(), o = new OffscreenCanvas(k.width, k.height); o.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(k.data.buffer), k.width, k.height), 0, 0); const u = new Uint8Array(await (await o.convertToBlob({ type: "image/jpeg", quality: 0.93 })).arrayBuffer()); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return { jpg: btoa(t), out };
  }, s); fs.writeFileSync(path.join(OUT, `${s.n}.jpg`), Buffer.from(r.jpg, "base64")); console.log(s.n, r.out === null || r.out === undefined ? "" : JSON.stringify(r.out));
} await b.close();
