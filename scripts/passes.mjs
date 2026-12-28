// What each part of a frame costs, in several places and weathers: run it with nothing else on the card.
//   node scripts/passes.mjs     PORT and WORLD as elsewhere; LINES (720) is how tall the picture is before it is shown at 1080
import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(120000);
await p.goto(`http://localhost:${process.env.PORT ?? 5180}/#${process.env.WORLD ?? "lanternside"}`); await p.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const r = await p.evaluate(async (lines) => {
  const q = proto, wait = (n) => new Promise((r) => setTimeout(r, n)), out = {}; q.setScale(lines); q.controls.mode = "her";
  for (const [name, place, hour, weather, keys] of [["street, day", "High Street", 15, "dry", []], ["street, running", "High Street", 15, "dry", ["KeyW", "ShiftLeft"]], ["street, wet night", "High Street", 21.5, "heavy", []], ["café", "Copper Kettle café", 15, "dry", []]]) {
    q.setHour(hour); q.setWeather(weather); await q.visit(place); q.controls.mode = "her"; await wait(4500); keys.forEach((k) => q.controls.keys.add(k)); await wait(keys.length ? 1200 : 0); const s = {}; let step = 0; const N = 30; for (let i = 0; i < N; i++) { for (const [n, x] of q.v.passTimes) s[n] = (s[n] ?? 0) + x / N; await wait(60); } q.controls.keys.clear();
    q.pause(true); for (let i = 0; i < 60; i++) { const a = performance.now(); q.tick(1 / 30); step += (performance.now() - a) / 60; } q.pause(false); s["everything on the card"] = Object.values(s).reduce((a, x) => a + x, 0); s["step on the processor"] = step; out[name] = s; }
  return { out, size: [q.v.renderSize.x, q.v.renderSize.y] };
}, Number(process.env.LINES ?? 720));
// Some cards (Apple's) work on two parts at once and the time is given to the one that ends last: a part on its own would read as nothing. Those are added together here; the whole is right either way.
for (const s of Object.values(r.out)) for (const [name, ...of] of [["world and probes", "world", "probes"], ["hair, upscale and glow", "hair", "upscale", "glow"]]) { s[name] = of.reduce((a, k) => a + (s[k] ?? 0), 0); for (const k of of) delete s[k]; }
await b.close(); const cols = Object.keys(r.out), last = ["everything on the card", "step on the processor"], rows = [...new Set(cols.flatMap((c) => Object.keys(r.out[c])))].sort((a, z) => last.indexOf(a) - last.indexOf(z)); console.log(`drawn ${r.size.join(" x ")}, shown 1920 x 1080; ms a frame\n`); console.log(["part".padEnd(26), ...cols.map((c) => c.padStart(18))].join("")); for (const k of rows) console.log([k.padEnd(26), ...cols.map((c) => (r.out[c][k] ?? 0).toFixed(2).padStart(18))].join(""));
