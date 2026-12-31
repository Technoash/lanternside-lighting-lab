// Short films of the lab on a real graphics card, a fixed step at a time, so every run shows the same thing.
//   node scripts/clip.mjs <out folder> <scenes.json> [name ...]
// A scene: { n, go, hour, weather, lines, w, h, seconds, fps, warm, from, set, keys, each, sheet }
//   keys   [[from second, to second, "KeyW", ...], ...], held between those times
//   from   where the camera follows the person played from: [turn from behind in degrees, metres away, height, height looked at]
//   set    run once before; each: run before every frame, with t in seconds
//   steps  [rise, tread, how many up, metres of landing, how many down]: real ones, drawn and solid, a metre and a half in front of the person played, on a flat stretch
//   still  only the sheet, and no film: for a look with little disk to spare
//   crf    how hard the film is squeezed: 17 unless said, 24 for a small file
//   sheet  how many frames to lay out in one picture beside the film
import { chromium } from "playwright"; import fs from "node:fs"; import path from "node:path"; import { spawn, execFileSync } from "node:child_process"; import { laying } from "./steps.mjs";
const [, , OUT, FILE, ...ONLY] = process.argv, PORT = process.env.PORT || 5180, WORLD = process.env.WORLD ?? "", all = JSON.parse(fs.readFileSync(FILE, "utf8")), scenes = all.filter((s) => !ONLY.length || ONLY.includes(s.n)); fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
let bad = 0;
for (const s of scenes) {
  const W = s.w ?? 1280, H = s.h ?? 720, fps = s.fps ?? 30, page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 }), seen = new Set(); page.setDefaultTimeout(120000);
  const say = (t) => { if (!seen.has(t)) { seen.add(t); bad++; console.log(s.n, "PAGE", t.slice(0, 500)); } }; page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/Failed to load resource|GPU stall/i.test(m.text())) say(m.text()); }); page.on("pageerror", (e) => say(e.message));
  await page.goto(`http://localhost:${PORT}/${process.env.QUERY ?? ""}${WORLD ? `#${WORLD}` : ""}`); /* QUERY="?moves=learned" and the like */ await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  if (!(await page.evaluate(() => proto.v.onGpu))) { console.log(s.n, "WebGPU is not running:", await page.textContent("#nogpu")); process.exit(1); }
  await page.evaluate(laying); await page.evaluate(async (s) => {
    const q = proto; q.pause(true); q.setHour(s.hour ?? 15.5); q.setScale(s.lines ?? 720); q.setWeather(s.weather ?? "dry"); await q.go(s.go ?? "The people"); for (let i = 0; i < 400 && !q.town.idle; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 25)); }
    const run = (js) => (js ? new Function("q", "t", "THREE", js) : null), look = s.from && { a: (s.from[0] * Math.PI) / 180, r: s.from[1], y: s.from[2], at: s.from[3] };
    if (s.set) await new Function("q", `return (async () => { ${s.set} })()`)(q); if (s.steps) await window.lay(q, s.steps); const each = run(s.each);
    window.__frame = []; window.step = async (f, dt, shoot) => { const T0 = performance.now(), t = f * dt; q.controls.keys.clear(); for (const [a, z, ...k] of s.keys ?? []) if (t >= a && t < z) for (const x of k) q.controls.keys.add(x); each?.(q, t); q.rainOn(dt); q.tick(dt);
      if (look) { const k = q.controls.mode === "him" ? 1 : 0, p = q.people[k], yaw = p.yaw + Math.PI + look.a, c = q.v.camera; c.position.set(p.at.x + Math.sin(yaw) * look.r, p.at.y + look.y, p.at.z + Math.cos(yaw) * look.r); c.lookAt(p.at.x, p.at.y + look.at, p.at.z); }
      q.v.render(); await q.v.finish(); if (f >= 0) window.__frame.push(performance.now() - T0); if (!shoot) return null; const k = await q.v.gpu.snapshot(), c = new OffscreenCanvas(k.width, k.height); c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(k.data.buffer), k.width, k.height), 0, 0); const u = new Uint8Array(await (await c.convertToBlob({ type: "image/jpeg", quality: 0.93 })).arrayBuffer()); let o = ""; for (let i = 0; i < u.length; i += 32768) o += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(o); };
  }, s);
  const dt = 1 / fps, warm = s.warm ?? 40, N = Math.round((s.seconds ?? 3) * fps); for (let f = 0; f < warm; f++) await page.evaluate(([f, dt]) => step(f, dt, false), [-1e6, dt]);
  const n = s.sheet ?? 12, cols = s.cols ?? 4, tiled = `select='not(mod(n\\,${Math.max(1, Math.floor(N / n))}))',${s.crop ? `crop=${s.crop},` : ""}scale=${s.cell ?? 480}:-2,tile=${cols}x${Math.ceil(n / cols)}`, out = path.join(OUT, `${s.n}.jpg`);
  const film = path.join(OUT, `${s.n}.mp4`), ff = spawn("ffmpeg", s.still ? ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(fps), "-i", "-", "-vf", tiled.replace(/^select=.*?',/, ""), "-frames:v", "1", "-q:v", "3", out] : ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(fps), "-i", "-", "-vf", "crop=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", String(s.crf ?? 17), "-pix_fmt", "yuv420p", film], { stdio: ["pipe", "inherit", "inherit"] }), t0 = Date.now();
  for (let f = 0; f < N; f++) { const each = Math.max(1, Math.floor(N / n)); if (s.still && (f % each || f / each >= n)) { await page.evaluate(([f, dt]) => step(f, dt, false), [f, dt]); continue; } const jpg = Buffer.from(await page.evaluate(([f, dt]) => step(f, dt, true), [f, dt]), "base64"); if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r)); }
  ff.stdin.end(); await new Promise((r) => ff.on("close", r));
  if (!s.still) execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", film, "-vf", tiled, "-frames:v", "1", "-q:v", "3", out]);
  { const ms = await page.evaluate(() => { const m = window.__ms; if (!m?.length) return null; const o = [...m].sort((a, b) => a - b), at = (f) => o[Math.min(o.length - 1, Math.floor(o.length * f))].toFixed(3); return `${(m.reduce((a, b) => a + b, 0) / m.length).toFixed(3)} ms (middle ${at(0.5)}, nine in ten under ${at(0.9)}, most ${at(1)} at step ${m.indexOf(Math.max(...m))}, over 2 ms: ${m.map((x, i) => (x > 2 ? `${i}:${x.toFixed(1)}` : '')).filter(Boolean).join(' ') || 'none'}, ${m.length} steps)`; }); if (ms) console.log(s.n, `a step of the person played: ${ms}`); } { const fr = await page.evaluate(() => { const m = (window.__frame ?? []).slice(60); if (!m.length) return null; const o = [...m].sort((a, b) => a - b), at = (f) => o[Math.min(o.length - 1, Math.floor(o.length * f))].toFixed(2); return `${(m.reduce((a, b) => a + b, 0) / m.length).toFixed(2)} ms (middle ${at(0.5)}, nine in ten under ${at(0.9)}, most ${at(1)}; ${m.length} frames after the first 60: keys, the whole world's step, drawing and waiting for the card, no picture taken)`; }); if (fr) console.log(s.n, `a whole frame: ${fr}`); }
  console.log(s.n, `${N} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`); await page.close();
}
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 2 : 0);
