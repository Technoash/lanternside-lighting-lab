// Rules the film crew must keep (app/director.ts), checked over minutes of walking, running, standing and driving.
//   node scripts/crew.mjs     WORLD and PORT as elsewhere
import { chromium } from "playwright";
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }); p.setDefaultTimeout(180000); let bad = 0;
p.on("pageerror", (e) => { bad++; console.log("PAGE", e.message); }); const say = (ok, t) => { if (!ok) bad++; console.log(ok ? "ok  " : "FAIL", t); };
await p.goto(`http://localhost:${process.env.PORT ?? 5180}/#${process.env.WORLD ?? "lanternside"}`); await p.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const r = await p.evaluate(async () => {
  const q = proto, V = q.people[0].at.constructor, out = { frames: 0, filmed: 0, outside: 0, hidden: 0, repeats: 0, shots: {}, early: 0, drives: 0, back: null, again: null, by: {} }; q.pause(true);
  const run = (seconds, keys) => { let last = null, before = null; for (let f = 0; f < seconds * 30; f++) {
    q.controls.keys.clear(); keys(f / 30).forEach((k) => q.controls.keys.add(k)); q.tick(1 / 30); out.frames++; const s = q.director.now; if (!s) { last = null; continue; } out.filmed++;
    if (s !== last) { out.shots[s.n] = (out.shots[s.n] ?? 0) + 1; if (last && s.n === before) out.repeats++; before = s.n; last = s; }
    const cam = q.v.camera, car = q.controls.mode === "drive", a = car ? q.car.root.position : q.people[0].at, tall = car ? 1.15 : 1.6, look = new V(a.x, a.y + tall * (s.look[0] + s.look[1]) / 2, a.z); cam.updateMatrixWorld(); cam.updateProjectionMatrix(); const n = look.clone().project(cam); if (Math.abs(n.x) > 0.95 || Math.abs(n.y) > 0.95 || n.z > 1) out.outside++;
    const all = q.town.blocks; if (car) q.town.blocks = all.filter((b) => b !== q.car); const d = cam.position.clone().sub(look), l = d.length(), h = q.town.block(look, d.divideScalar(l), l - 0.05, true); q.town.blocks = all; if (h) { out.hidden++; const k = `${s.n}${car ? " (car)" : ""}`; (out.by[k] ??= []).push(h.distance / l); } } };
  const turnAbout = (t) => (t % 9 < 6 ? ["KeyW"] : t % 9 < 7.5 ? ["KeyW", "ShiftLeft"] : []);
  for (const place of ["High Street", "Chapel Street"]) { await q.go(place); for (let i = 0; i < 300 && !q.town.idle; i++) { q.town.stream(q.v.camera.position); await new Promise((r) => setTimeout(r, 25)); }
    const me = q.people[0], o = q.v.camera.position.clone(); me.place(new V(o.x, o.y - 1.66, o.z), q.controls.yaw + Math.PI); q.controls.mode = "her"; q.controls.cut(); q.direct(true); for (let i = 0; i < 110; i++) q.tick(1 / 30); run(50, turnAbout); run(20, () => []); }
  // Looking about hands the camera back that very frame, and the crew comes back when it stops.
  q.controls.follow.look(0.2, 0); q.tick(1 / 30); out.back = q.director.now === null; for (let i = 0; i < 100; i++) q.tick(1 / 30); out.again = q.director.now !== null;
  q.controls.mode = "drive"; q.controls.cut(); for (let i = 0; i < 100; i++) q.tick(1 / 30); const was = out.filmed; run(40, (t) => (t % 12 < 9 ? ["KeyW"] : ["Space"])); out.drives = out.filmed - was; q.direct(false); q.tick(1 / 30); out.off = q.director.now === null; return out;
});
console.log(JSON.stringify(r.shots)); for (const [k, v] of Object.entries(r.by)) console.log(`     behind something, ${k}: ${v.length} frames, met ${(100 * v.reduce((a, x) => a + x, 0) / v.length).toFixed(0)}% of the way to the camera`); const share = (n) => `${((100 * n) / Math.max(1, r.filmed)).toFixed(1)}%`;
say(r.filmed > r.frames * 0.75, `the crew had the camera ${((100 * r.filmed) / r.frames).toFixed(0)}% of the time`); say(r.drives > 600, `and ${r.drives} of 1200 frames in the car`); say(r.outside < r.filmed * 0.01, `out of the picture in ${share(r.outside)} of its frames`); say(r.hidden < r.filmed * 0.04, `behind something in ${share(r.hidden)}`); say(r.repeats === 0, `${r.repeats} shots repeated straight after themselves`); say(Object.keys(r.shots).length >= 10, `${Object.keys(r.shots).length} kinds of shot used`); say(r.back, "looking about gives the camera back at once"); say(r.again, "and the crew returns afterwards"); say(r.off, "switched off, it lets go");
await b.close(); process.exit(bad ? 1 : 0);
