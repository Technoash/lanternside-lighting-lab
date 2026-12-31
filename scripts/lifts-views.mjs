// Every lift of a world, looked at the same way each time: inside toward the door and toward the back, up at its lamps,
// its panel close, its landing with the doors shut and open, its call plate close, and the landing again at night.
// Where to stand is worked out from each lift's own description, so it needs to know nothing of the world.
//   PORT=<port> WORLD=<a world with lifts> [ONLY=<lift,lift>] [STOP=<which stop, counted from 0>] node scripts/lifts-views.mjs <folder for pictures>
import { chromium } from "playwright"; import fs from "node:fs";
const { PORT = 5180, WORLD = "", ONLY = "", STOP = "" } = process.env, OUT = process.argv[2]; let bad = 0; if (!OUT) { console.log("lifts-views.mjs <folder>"); process.exit(64); } fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(180000);
page.on("pageerror", (e) => { bad++; console.log("FAIL page error:", e.message.slice(0, 400)); }); page.on("console", (m) => { if (m.type() === "error" || /wgsl|shader|pipeline/i.test(m.text())) console.log("     console:", m.text().slice(0, 600)); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const lifts = await page.evaluate(async () => { const q = proto; q.pause(true); q.setWeather("dry"); q.setHour(14); if (!q.lifts) return [];
  window.run = async (t) => { for (let i = 0; i < Math.max(1, Math.round(t * 60)); i++) { q.tick(1 / 60); if (i % 10 === 9) await new Promise((r) => setTimeout(r)); } };
  window.see = async (eye, at, fov = 60) => { const cam = q.v.camera; for (let i = 0; i < 44; i++) { /* A little time at first, for the eye and the lens to settle on what is looked at; then none, so nothing moves while the light gathers. */ q.tick(i < 14 ? 1 / 60 : 0); cam.fov = fov; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld(); if (!i) q.v.jump = true; q.v.render(); await q.v.finish(); if (i % 8 === 7) await new Promise((r) => setTimeout(r, 20)); } };
  await run(0.5); return q.lifts.list.map((l) => ({ id: l.spec.id, maker: l.spec.maker, model: l.spec.model, quality: l.spec.quality, car: l.spec.car, door: [l.spec.door.w, l.spec.door.h, l.spec.door.kind], load: l.spec.load, stops: l.spec.stops.length, buttons: l.spec.buttons.length, lamps: (l.spec.lamps ?? []).length, moving: l.movers.length })); });
if (!lifts.length) { console.log("This world has no lifts."); await b.close(); process.exit(1); }
for (const l of lifts) {
  if (ONLY && !ONLY.split(",").includes(l.id)) continue; console.log("    ", JSON.stringify(l)); const name = l.id.replace(/[^a-z0-9]+/gi, "-");
  const shot = async (view, args) => { const r = await page.evaluate(async ([id, view, a]) => { const q = proto, L = q.lifts, l = L.list.find((x) => x.spec.id === id), s = l.spec, car = L.world.cars.get(id), k = a.stop ?? car.stop, c = Math.cos(s.yaw), n = Math.sin(s.yaw), V = (x, y, z) => q.v.camera.position.clone().set(s.at[0] + x * c + z * n, s.stops[k].y + y, s.at[2] - x * n + z * c);
      const w = s.car.w, d = s.car.d, h = s.car.h, x0 = s.door.x ?? 0, front = d / 2 + 0.2, calls = l.presses.filter((p) => p.stop === k), wall = calls.length ? calls[0].spec.at.slice() : null, face = wall ? (() => { const p = q.v.camera.position.clone().set(...wall).applyMatrix4(l.car.frame.inv ?? l.car.frame.now.clone().invert()); return p.z; })() : front + 0.2;
      const state = () => ({ phase: car.phase, stop: car.stop, door: +l.door.toFixed(2) }), until = async (f, most = 40) => { let t = 0; while (t < most && !f()) { await run(1 / 30); t += 1 / 30; } };
      if (car.stop !== k || car.phase === "moving") { L.request({ lift: id, by: "views", do: "go", stop: k }); await until(() => car.stop === k && (car.phase === "open" || car.phase === "shut" || car.phase === "closing"), 90); }
      q.setHour(a.hour ?? 14);
      if (a.open) { L.request({ lift: id, by: "views", do: "hold", on: true }); L.request({ lift: id, by: "views", do: "open" }); L.request({ lift: id, by: "views", do: "call", stop: k }); await until(() => car.phase === "open" && l.door > 0.99, 20); }
      else { L.request({ lift: id, by: "views", do: "hold", on: false }); L.request({ lift: id, by: "views", do: "close" }); await until(() => car.phase === "shut", 30); }
      const B = s.buttons, mid = B.reduce((m, p) => m.map((v, i) => v + p.at[i] / B.length), [0, 0, 0]), bn = B[0].n, lit = a.lit ? l.presses.filter((p) => p.stop < 0 && p.spec.id.startsWith("stop:")).slice(-1)[0] : null; if (lit) { /* Held, it takes the press and lights the button, and stays. */ L.request({ lift: id, by: "views", do: "hold", on: true }); L.request({ lift: id, by: "views", do: "open" }); await until(() => car.phase === "open", 20); L.request({ lift: id, by: "views", do: "go", stop: +lit.spec.id.slice(5) }); lit.flash = 0; await run(0.05); }
      const P = { inside: [V(w / 2 - 0.22, 1.56, -d / 2 + 0.2), V(-w / 4, 1.2, d / 2), 82], back: [V(Math.min(0.12, w / 2 - 0.2), 1.56, d / 2 - 0.12), V(-0.08, 1.2, -d / 2), 82], up: [V(0.05, 0.7, 0.25), V(0, h, -0.05), 88],
        panel: [V(mid[0] + bn[0] * 0.56 - Math.sign(mid[0]) * Math.abs(bn[2]) * 0.12, mid[1] + 0.3, mid[2] + bn[2] * 0.56 - Math.sign(mid[2]) * Math.abs(bn[0]) * 0.12), V(mid[0], mid[1] + 0.26, mid[2]), 62], buttons: [V(mid[0] + bn[0] * 0.24, mid[1] + 0.02, mid[2] + bn[2] * 0.24), V(mid[0], mid[1], mid[2]), 50],
        landing: [V(x0 + 0.9, 1.56, face + 2.6), V(x0 + 0.15, 1.2, face), 60], open: [V(x0 - 0.35, 1.56, face + 2.1), V(x0 + 0.05, 1.15, 0), 62] }[view];
      let eye = P?.[0], at = P?.[1], fov = P?.[2];
      if (view === "call" && wall) { const p = q.v.camera.position.clone().set(...wall), nn = q.v.camera.position.clone().set(...calls[0].spec.n); eye = p.clone().addScaledVector(nn, 0.62).setY(p.y + 0.22); eye.x += nn.z * 0.12; eye.z -= nn.x * 0.12; at = p.clone().setY(p.y + 0.2); fov = 50; }
      if (!eye) return null; await see(eye, at, fov); return state(); }, [l.id, view, args ?? {}]);
    if (!r) { console.log("     no view", view); return; } await page.screenshot({ path: `${OUT}/${name}-${args?.as ?? view}.jpg`, type: "jpeg", quality: 88 }); console.log("ok   ", `${name}-${args?.as ?? view}`, JSON.stringify(r)); };
  const stop = STOP === "" ? undefined : +STOP;
  await shot("inside", { stop }); await shot("back", { stop }); await shot("up", { stop }); await shot("panel", { stop }); await shot("buttons", { stop, lit: true, as: "buttons-lit" });
  await shot("landing", { stop }); await shot("call", { stop }); await shot("open", { stop, open: true }); await shot("open", { stop, open: true, hour: 22, as: "open-night" }); await shot("landing", { stop, hour: 22, as: "landing-night" }); await shot("inside", { stop, hour: 22, as: "inside-night" });
}
await Promise.race([b.close(), new Promise((r) => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
