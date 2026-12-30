// Short bursts of frames, versions against the first one named: node scripts/bursts.mjs <out folder> <name=address> <name=address> ...
//   hair: one head is out of the picture, the other in it, while the light changes, day to night and back, then in it again: the first 15 frames, against the first version's.
//   crawl: 24 frames on end, walking and standing, at night in rain and in fog: how much each place flickers (a frame against the mean of the two beside it), against the first version's.
//   ONLY=hair|crawl   WORLD=lanternside
import { chromium } from "playwright"; import fs from "node:fs";
const [, , OUT, ...V] = process.argv, E = process.env, list = V.map((v) => [v.slice(0, v.indexOf("=")), v.slice(v.indexOf("=") + 1)]), got = {}; fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] });
for (const [name, at] of list) {
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(240000); p.on("pageerror", (e) => console.log("PAGE", e.message)); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) console.log("PAGE", m.text().slice(0, 500)); });
  await p.goto(`${at}#${E.WORLD ?? "lanternside"}`); await p.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
  await p.evaluate(async () => {
    const q = proto, v = q.v, g = v.gpu; q.pause(true); q.setScale(720); q.setHour(14.5); q.setWeather("dry"); await q.go("High Street"); q.controls.mode = "her"; for (let i = 0; i < 400 && !q.town.idle; i++) { q.town.stream(v.camera.position); await new Promise((f) => setTimeout(f, 20)); } await q.dressed(); g.clock.smooth = false;
    const text = (u) => { let t = ""; for (let j = 0; j < u.length; j += 32768) t += String.fromCharCode(...u.subarray(j, j + 32768)); return btoa(t); };
    window.one = async (hold) => { q.rainOn(1 / 30); q.tick(1 / 30); if (hold) hold(); v.dt = 1 / 30; v.render(); await v.finish(); };
    window.part = async (x, y, w, h) => { const k = await g.snapshot(), o = new Uint8Array(w * h * 3); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) for (let c = 0; c < 3; c++) o[(j * w + i) * 3 + c] = k.data[((y + j) * k.width + x + i) * 4 + c]; return text(o); };
    window.shrunk = async () => { const k = await g.snapshot(), W = k.width >> 1, H = k.height >> 1, o = new Uint8Array(W * H); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let s = 0; for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const n = ((j * 2 + c) * k.width + i * 2 + a) * 4; s += k.data[n] * 0.3 + k.data[n + 1] * 0.6 + k.data[n + 2] * 0.1; } o[j * W + i] = s / 4; } return text(o); };
  });
  const bytes = (l) => l.map((t) => Buffer.from(t, "base64")), mine = (got[name] = {});
  if (E.ONLY !== "crawl") for (const [way, from, to] of [["day to night", 14.5, 21.5], ["night to day", 21.5, 14.5]]) mine[way] = bytes(await p.evaluate(async ([from, to]) => {
    const q = proto, v = q.v, him = q.people[1], her = q.people[0], V = him.at.constructor, out = []; q.setHour(from); const f = new V(Math.sin(her.yaw), 0, Math.cos(her.yaw)); him.place(her.at.clone().addScaledVector(f, -2.5), her.yaw + 0.6); await one();
    let turn = 0; /* Between the two, so that one of them is always seen: with nobody in sight all hair starts afresh anyway. */ const eye = him.eyes.clone().addScaledVector(f, 1.15).add(new V(0, 0.05, 0)), hold = () => { const c = v.camera, d = him.eyes.clone().sub(eye); c.position.copy(eye); d.applyAxisAngle(new V(0, 1, 0), turn); c.lookAt(eye.clone().add(d)); c.fov = 40; };
    for (let i = 0; i < 40; i++) await one(hold); turn = Math.PI; /* At once: on the way round neither would be seen, and that too starts all hair afresh. */ for (let i = 0; i < 8; i++) await one(hold); q.setHour(to); for (let i = 0; i < 50; i++) await one(hold); turn = 0;
    for (let i = 0; i < 15; i++) { await one(hold); out.push(await part(660, 240, 600, 600)); } for (let i = 0; i < 40; i++) await one(hold); out.push(await part(660, 240, 600, 600)); return out;
  }, [from, to]));
  if (E.ONLY !== "hair") for (const [what, haze, wet, walks] of [["rain, walking", 1, 1, 1], ["rain, standing", 1, 1, 0], ["fog, walking", 5, 0, 1], ["fog, standing", 5, 0, 0]]) mine[what] = bytes(await p.evaluate(async ([haze, wet, walks]) => {
    const q = proto, s = q.v.settings, K = q.controls.keys, was = s.haze, out = []; await q.go("High Street"); q.controls.mode = "her"; q.setHour(21.5); q.setWeather(wet ? "heavy" : "dry"); s.haze = was * haze; s.rain = 0; s.wet = wet; /* The drops themselves would be all one saw. */ for (let i = 0; i < 50; i++) await one(); if (walks) K.add("KeyW"); for (let i = 0; i < 20; i++) await one(); for (let i = 0; i < 24; i++) { await one(); out.push(await shrunk()); } K.clear(); s.haze = was; return out;
  }, [haze, wet, walks]));
  await p.close();
}
const [first] = list[0], ppm = (f, w, h, d) => fs.writeFileSync(f, Buffer.concat([Buffer.from(`P${d.length === w * h ? 5 : 6}\n${w} ${h}\n255\n`), d]));
const flick = (l, W = 960, H = 540) => { const B = 20, o = new Float64Array((W / B) * (H / B)); for (let t = 1; t < l.length - 1; t++) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; o[((y / B) | 0) * (W / B) + ((x / B) | 0)] += Math.abs(l[t][i] - (l[t - 1][i] + l[t + 1][i]) / 2); } return o.map((x) => x / (B * B * (l.length - 2))); };
for (const what of Object.keys(got[first])) for (const [name] of list) {
  const l = got[name][what], ref = got[first][what];
  if (/ to /.test(what)) { const mean = (d) => d.reduce((a, x) => a + x, 0) / d.length; console.log(`${what.padEnd(14)} ${name.padEnd(8)} brightness ${l.map((d) => mean(d).toFixed(1)).join(" ")}`); if (name !== first) console.log(`${" ".repeat(14)} ${name.padEnd(8)} off by     ${l.map((d, k) => { let s = 0; for (let i = 0; i < d.length; i++) s += Math.abs(d[i] - ref[k][i]); return (s / d.length).toFixed(2); }).join(" ")}`); for (const k of [0, 1, 3, 7, 14]) ppm(`${OUT}/${name}-${what.replaceAll(" ", "-")}-${k}.ppm`, 600, 600, l[k]); }
  else { const o = flick(l), r = flick(ref), all = (z) => z.reduce((a, x) => a + x, 0) / z.length; let most = -9, at = 0; o.forEach((x, i) => { if (x - r[i] > most) { most = x - r[i]; at = i; } }); console.log(`${what.padEnd(14)} ${name.padEnd(8)} flicker ${all(o).toFixed(3)}, worst place ${Math.max(...o).toFixed(2)}${name === first ? "" : `; most above ${first}: ${most.toFixed(2)} at ${(at % 48) * 40},${((at / 48) | 0) * 40} (${o[at].toFixed(2)} for ${r[at].toFixed(2)})`}`); ppm(`${OUT}/${name}-${what.replace(", ", "-")}.ppm`, 960, 540, l[12]); }
}
await Promise.race([b.close(), new Promise((f) => setTimeout(f, 5000))]); process.exit(0);
