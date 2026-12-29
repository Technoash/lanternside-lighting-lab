// Every place in the panel, as her, as him, and the other way about: whoever is played has to be there. node scripts/places.mjs
import { chromium } from "playwright";
const PORT = process.env.PORT || 5180, WORLD = process.env.WORLD ?? "", b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 640, height: 360 } }); let bad = 0;
page.setDefaultTimeout(120000); page.on("pageerror", (e) => { bad++; console.log("PAGE", e.message); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const out = await page.evaluate(async () => {
  const q = proto, c = q.controls, cam = q.v.camera, V = cam.position.constructor, said = [], press = (box, v) => document.querySelector(`#${box} button[value="${v}"]`).click(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const there = async (k, name, note) => { await wait(500); const p = q.people[k], at = cam.position, d = at.distanceTo(p.at), g = q.town.cast(p.at.clone().setY(p.at.y + 1), new V(0, -1, 0), 3) ?? afloat(p.at); said.push([d < 5 && Math.abs(at.y - p.at.y) < 4 && g !== null && c.mode === (k ? "him" : "her"), `${name}, ${note}`, `${d.toFixed(1)} m from the camera, height ${p.at.y.toFixed(1)}, ${c.mode}`]); };
  // The landing the boats lie at is no part of the town: it goes up and down with the water. On its boards counts as ground.
  const afloat = (at) => (q.boats?.shore?.stage.rafts ?? []).some((m) => { const l = at.clone().applyMatrix4(m.clone().invert()); return Math.abs(l.x) < 1.3 && Math.abs(l.z) < 1.9 && Math.abs(l.y - 0.6) < 0.15; }) ? true : null;
  const arrive = (name) => q.visit(name);
  const names = [...document.querySelectorAll("#places button")].map((x) => x.value), streets = names.filter((n) => !/people|close|over the|the car/i.test(n));
  press("move", "him"); for (const n of streets) { await arrive(n); await there(1, n, "taken along"); }
  for (const n of names.filter((n) => !/over the/i.test(n)) /* that one can be over the sea */) { press("move", "walk"); await arrive(n); press("move", "her"); await there(0, n, "called to it"); }
  await arrive(names.find((n) => /over the/i.test(n))); press("move", "her"); await wait(800); const y = q.people[0].at.y; said.push([!q.v.settings.shore || y > 0, "called from over the town, she is not on the sea bed", y.toFixed(1)]);
  for (const n of streets) { press("move", "walk"); press("places", n); press("move", "her"); await wait(100); await q.visit(n); await there(0, n, "picked on the way"); }
  return said;
});
for (const [good, name, note] of out) { if (!good) bad++; console.log(good ? "ok  " : "BAD ", name, `(${note})`); } await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
