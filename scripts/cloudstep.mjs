// Do the clouds go by smoothly? The same view of the sky under the moon and beside a low sun, a sixtieth of a second a frame, with the clock
// stopped and running: how much their edges change from frame to frame, how far that goes back on itself, and how rough the edges are.
//   PORT=5180 FOV=20 (closer, for the edges themselves) node scripts/cloudstep.mjs [folder for a few pictures] [names of ways to draw them, from WAYS below]
// steady: the worst frame's change against the usual one, 1 is even. back: how much of the change is undone again, 0 is a cloud that only
// drifts. rough: brightness across an edge from pixel to pixel, against its neighbours. off: how far the picture is from one drawn very finely.
import { chromium } from "playwright"; import fs from "node:fs";
const { PORT = 5180, WORLD = "lanternside", FRAMES = 330, FOV = 60 } = process.env, OUT = process.argv[2], WAYS = { now: [], ...(process.env.WAYS ? (await import(process.env.WAYS)).default : {}) }, names = process.argv.slice(3); if (OUT) fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
const SKIES = [["moon", 22.5, 32], ["low sun", 18.2, 20]], SPEEDS = (process.env.SPEEDS ?? "0,0.5,5").split(",").map(Number);
for (const way of names.length ? names : ["now"]) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.setDefaultTimeout(180000); p.on("pageerror", (e) => console.log("PAGE", e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) console.log("PAGE", m.text().slice(0, 300)); });
  // Another way of drawing them is some words of the shaders put otherwise, before the page makes them.
  await p.addInitScript((swaps) => { const make = GPUDevice.prototype.createShaderModule; window.hits = 0; GPUDevice.prototype.createShaderModule = function (d) { let code = d.code; for (const [a, z] of swaps) if (code.includes(a)) { code = code.replaceAll(a, z); window.hits++; } return make.call(this, { ...d, code }); }; }, WAYS[way].filter(Array.isArray));
  await p.goto(`http://localhost:${PORT}/#${WORLD}`); await p.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  for (const s of WAYS[way].filter((x) => typeof x === "string")) await p.evaluate(s);
  for (const [name, hour, pitch] of SKIES) for (const speed of SPEEDS) {
    const r = await p.evaluate(async ([hour, pitch, speed, FRAMES, FOV, pic]) => {
      const q = proto, v = q.v, c = v.camera, sky = v.gpu.sky, D = Math.PI / 180; q.pause(true); q.setScale(720); q.controls.mode = "fly"; q.extra("camera", false); q.setWeather("dry"); q.setHour(hour); v.setTime(hour); sky.cover = 0.6; sky.wander = 0; if (sky.now_ >= 0) sky.now_ = 0.6; sky.gone[0] = sky.gone[1] = 700; const L = hour > 20 ? v.day.moonDirection : v.day.sunDirection, yaw = Math.atan2(-L.x, -L.z) + 0.35;
      const put = () => { c.position.set(60, 40, 330); q.controls.yaw = yaw; q.controls.pitch = pitch * D; c.fov = FOV; c.rotation.set(pitch * D, yaw, 0, "YXZ"); c.updateMatrixWorld(); };
      let h = hour; const frame = async (dt) => { h += (dt * speed) / 60; q.setHour(h); v.setTime(h); q.tick(dt); v.dt = dt; put(); v.render(); await v.gpu.finish(); }; v.reset(); put(); for (let i = 0; i < 200; i++) { if (i < 4) { sky.strips = 1; sky.strip = 0; } await frame(1 / 60); }
      const W = 1280, H = 420, X = W / 2, Y = H / 2, grey = async () => { const { data, width } = await v.gpu.snapshot(), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * width + x) * 4; o[y * W + x] = data[i] * 0.25 + data[i + 1] * 0.55 + data[i + 2] * 0.2; } return o; };
      const first = await grey(), half = (o) => { const a = new Float32Array(X * Y); for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { const i = (y * W + x) * 2; a[y * X + x] = (o[i] + o[i + 1] + o[i + W] + o[i + W + 1]) / 4; } return a; }, A = half(first);
      // Edges of cloud: where it changes across six pixels, and no star near.
      const star = new Uint8Array(X * Y); for (let y = 1; y < Y - 1; y++) for (let x = 1; x < X - 1; x++) { const i = y * X + x; if (A[i] - Math.min(A[i - 1], A[i + 1], A[i - X], A[i + X]) > 14) for (let j = -9; j <= 9; j++) for (let k = -9; k <= 9; k++) { const u = (y + j) * X + x + k; if (u >= 0 && u < star.length) star[u] = 1; } }
      const mask = []; for (let y = 12; y < Y - 12; y++) for (let x = 12; x < X - 12; x++) { const i = y * X + x; if (!star[i] && Math.abs(A[i + 3] - A[i - 3]) + Math.abs(A[i + 3 * X] - A[i - 3 * X]) > (hour > 20 ? 7 : 14) * (FOV / 60)) mask.push(i); }
      const rows = [], info = []; let rough = 0, n = 0; for (let f = 0; f < FRAMES; f++) { await frame(1 / 60); const o = await grey(), a = half(o); rows.push(Float32Array.from(mask, (i) => a[i])); info.push([sky.turn, sky.strip, sky.strips]); if (f % 16 === 0) for (const i of mask) { const j = Math.floor(i / X) * 2 * W + (i % X) * 2; rough += Math.abs(4 * o[j] - o[j - 1] - o[j + 1] - o[j - W] - o[j + W]) / 4; n++; } }
      // Four frames run together, so that a cloud's own slow drift stands above the picture's rounding to whole numbers.
      const four = []; for (let f = 0; f + 4 <= FRAMES; f += 4) { const a = new Float32Array(mask.length); for (let k = 0; k < 4; k++) for (let i = 0; i < a.length; i++) a[i] += rows[f + k][i] / 4; four.push(a); }
      const apart = (a, z) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - z[i]); return s / a.length; }, step = four.slice(1).map((a, i) => apart(a, four[i])), sorted = [...step].sort((a, z) => a - z), mid = sorted[sorted.length >> 1], whole = apart(four[0], four[four.length - 1]), path = step.reduce((a, z) => a + z, 0);
      let turnBack = 0, m = 0; for (let f = 16; f + 16 < four.length; f += 4) { for (let i = 0; i < mask.length; i++) turnBack += Math.abs(four[f + 16][i] - 2 * four[f][i] + four[f - 16][i]); m += mask.length; }
      let picture = ""; if (pic) { const k = await v.gpu.snapshot(), o = new OffscreenCanvas(k.width, k.height); o.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(k.data), k.width, k.height), 0, 0); const u = new Uint8Array(await (await o.convertToBlob({ type: "image/png" })).arrayBuffer()); for (let j = 0; j < u.length; j += 32768) picture += String.fromCharCode(...u.subarray(j, j + 32768)); picture = btoa(picture); }
      return { hits: window.hits, n: mask.length, mid, worst: sorted[sorted.length - 1] / mid, back: 1 - whole / path, wobble: turnBack / m, rough: rough / n, step: step.map((x) => x.toFixed(2)).join(" "), turns: info.filter((x, i) => i % 4 === 0).map((x) => x[0]).join(" "), picture };
    }, [hour, pitch, speed, Number(FRAMES), Number(FOV), Boolean(OUT)]);
    console.log(`${way}, ${name}, speed ${speed}: change ${r.mid.toFixed(3)} a step, worst ${r.worst.toFixed(2)} times that, back ${r.back.toFixed(2)}, wobble ${r.wobble.toFixed(3)}, rough ${r.rough.toFixed(3)} (${r.n} places${WAYS[way].length ? `, ${r.hits} swaps` : ""})`); if (process.env.SAY) console.log(`  ${r.step}\n  ${r.turns}`); if (OUT) fs.writeFileSync(`${OUT}/${way}-${name.replace(" ", "-")}-${speed}.png`, Buffer.from(r.picture, "base64"));
  }
  await p.close();
} await b.close();
