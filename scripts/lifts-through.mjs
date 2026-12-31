// A lift whose car has a door at each end, used through both: called to one landing, walked into at that end, ridden,
// walked out of at the other end onto the other landing; and back again. At every stand it is asked, with rays such as
// stop whoever walks, that the doorway of the stop's own end is free and the other end's is shut, that only the leaves of
// that end have slid, and that each landing has the leaves of its own end and no others. Photographed as it goes.
//   PORT=<port> WORLD=<world> LIFT=<its id, or how it begins> [HOUR=14] node scripts/lifts-through.mjs <folder for pictures>
import { chromium } from "playwright"; import fs from "node:fs";
const { PORT = 5180, WORLD = "", LIFT = "", HOUR = "14" } = process.env, OUT = process.argv[2]; if (!OUT || !LIFT) { console.log("LIFT=<id> node scripts/lifts-through.mjs <folder for pictures>"); process.exit(1); }
let bad = 0; const ok = (t, good, more = "") => { if (!good) bad++; console.log(good ? "ok  " : "FAIL", t, more === "" ? "" : `: ${typeof more === "string" ? more : JSON.stringify(more)}`); };
const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--enable-unsafe-webgpu", "--enable-gpu", "--use-angle=metal", "--ignore-gpu-blocklist"] }), page = await b.newPage({ viewport: { width: 1280, height: 720 } }); page.setDefaultTimeout(240000); page.on("pageerror", (e) => ok("no errors", false, e.message.slice(0, 300))); /* A page that is loaded again under the script (somebody saved a file of the lab, or wrote a world) says so: the run is to be made again, and nothing is wrong with the lift. */ page.on("console", (m) => { if (/\[vite\]|reload/i.test(m.text())) console.log("     the page:", m.text().slice(0, 200)); }); page.on("framenavigated", (f) => { if (f === page.mainFrame()) console.log("     the page went to", f.url()); });
await page.goto(`http://localhost:${PORT}/${WORLD ? `#${WORLD}` : ""}`); await page.waitForFunction(() => window.proto && document.getElementById("load").parentElement.hidden);
const ev = (f, a) => page.evaluate(f, a); fs.mkdirSync(OUT, { recursive: true }); let shots = 0; const shot = (n) => page.screenshot({ path: `${OUT}/${String(++shots).padStart(2, "0")}-${n}.jpg`, type: "jpeg", quality: 84 });
const r = await ev(([LIFT, HOUR]) => { const q = proto, L = q.lifts, l = (L?.list ?? []).find((x) => x.spec.id.startsWith(LIFT)); if (!l) return { none: `no lift ${LIFT}`, have: (L?.list ?? []).map((x) => x.spec.id) }; const s = l.spec, id = s.id, car = L.world.cars.get(id), cam = q.v.camera, dt = 1 / 30, d = s.car.d / 2;
  const a = s.stops.findIndex((x) => !x.side), b_ = s.stops.findIndex((x) => x.side === 1); if (a < 0 || b_ < 0) return { none: "not a car with a door at each end", stops: s.stops };
  q.pause(true); q.setWeather("dry"); q.setHour(+HOUR); q.extra("crowd", false); document.getElementById("rail").hidden = true; q.controls.mode = "fly";
  const V = (x, y, z) => cam.position.clone().set(x, y, z), c = Math.cos(s.yaw), m = Math.sin(s.yaw), g = (k) => (s.stops[k].side === 1 ? -1 : 1);
  /** A place in the metres of the doorway of a stop (+z out through it), with the car standing there; and a way in them. */
  const D = (k, x, y, z) => V(s.at[0] + g(k) * (x * c + z * m), s.at[1] + s.stops[k].y + y, s.at[2] + g(k) * (-x * m + z * c)), way = (k) => V(g(k) * m, 0, g(k) * c);
  window.frame = async (eye, at, cut = false) => { q.tick(dt); cam.fov = 62; cam.updateProjectionMatrix(); cam.position.copy(eye); cam.lookAt(at); cam.updateMatrixWorld(); if (cut) q.v.jump = true; q.v.render(); await q.v.finish(); };
  window.go = async (e0, a0, e1, a1, seconds) => { const n = Math.max(1, Math.round(seconds / dt)); for (let i = 1; i <= n; i++) { const k = i / n; await frame(e0.clone().lerp(e1, k), a0.clone().lerp(a1, k)); } };
  /** Until something is so, the eye held; false if it never is. */ window.until = async (eye, at, so, most = 60) => { let t = 0; while (t < most && !so()) { const [e, o] = typeof eye === "function" ? eye() : [eye, at]; await frame(e, o); t += dt; } return so(); };
  /** Rays from the middle of the car out through the doorway a stop has, at five heights and nine places across: how many are stopped before they are 0.45 m past it. */
  const stopped = (k) => { let n = 0; for (const y of [0.3, 0.7, 1.1, 1.5, 1.9]) for (let i = -4; i <= 4; i++) { const o = D(k, i * 0.08, 0, 0); o.y = s.at[1] + l.y + y; const h = q.town.cast(o, way(k), d + 0.45); if (h) n++; } return n; };
  /** How far each leaf has slid, by the end it shuts: the car's, and the landing's at a stop. */
  const slidOf = (k) => ({ car: l.leaves.map((x) => ({ side: x.side, by: +Math.hypot(x.m.frame.local.elements[12], x.m.frame.local.elements[13], x.m.frame.local.elements[14]).toFixed(3) })), door: +car.door.toFixed(2) });
  const landing = s.stops.map((x, k) => l.landing.filter((y) => y.stop === k).map((y) => +/leaf(\d+)$/.exec(y.m.frame.id)[1]).map((i) => s.door.landing[i].side ?? 0));
  Object.assign(window, { T: { q, L, l, s, id, car, a, b: b_, d, D, g, stopped, slidOf, open: (k) => car.stop === k && car.to < 0 && car.phase === "open", /** The eye in the car, so far along it towards the doorway of a stop, looking that way; it goes with the car. */ within: (k, z, down = 0.25) => { const e = D(k, 0, 0, z), o = D(k, 0, 0, d + 2); e.y = s.at[1] + l.y + 1.66; o.y = e.y - down; return [e, o]; } } });
  return { id, name: s.name, stops: s.stops.map((x) => `${x.label} side ${x.side ?? 0} y ${x.y}`), landing, leaves: s.door.car.map((x) => x.side ?? 0), speed: s.speed, persons: s.load?.persons }; }, [LIFT, HOUR]);
if (r.none) { ok("the lift is there, with a door at each end", false, r); await b.close(); process.exit(1); } console.log("    ", JSON.stringify(r));
ok("each landing has the leaves of its own end and no others", r.landing.every((ends, k) => ends.length > 0 && ends.every((e) => e === +/side (\d)/.exec(r.stops[k])[1])), r.landing);
/** One crossing: called to `from`, in through its doorway, ridden to `to`, out through that one's. */
async function cross(from, to, tag) {
  const names = await ev(([from, to]) => [T.s.stops[from].name, T.s.stops[to].name], [from, to]), n = (t) => `${tag}-${t}`.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  // From the landing, three metres before the door: the car is called and waited for.
  let got = await ev(async ([from]) => { const { L, id, car, D, d, open } = T, out = D(from, 0.35, 1.66, d + 3), door = D(from, 0, 1.2, d); window.out_ = out; window.door_ = door; await frame(out, door, true); L.request({ lift: id, by: "eye", do: "call", stop: from });
    return until(out, door, () => { if (car.stop === from && car.to < 0 && car.phase === "shut") L.request({ lift: id, by: "eye", do: "call", stop: from }); return open(from); }, 90); }, [from]);
  ok(`${tag}: called, it comes to ${names[0]} and opens`, got); await shot(n(`called-to-${names[0]}`));
  let at = await ev(([from, to]) => ({ near: T.stopped(from), far: T.stopped(to), ...T.slidOf(from), side: T.s.stops[from].side ?? 0 }), [from, to]);
  ok(`${tag}: at ${names[0]} its own doorway is free and the other end is shut`, at.near === 0 && at.far === 45, { stoppedNear: at.near, stoppedFar: at.far });
  ok(`${tag}: at ${names[0]} only the car's leaves of that end have slid`, at.car.every((x) => (x.side === at.side ? x.by > 1 : x.by === 0)), at.car);
  // In at a walk, to the middle of the car, facing the end to go out by.
  await ev(async ([from, to]) => { const { D, d, within, L, id } = T, sill = D(from, 0, 1.66, d + 0.4), deep = D(from, 0, 1.3, -d), [e, o] = within(to, 0); await go(out_, door_, sill, deep, 2); await go(sill, deep, e, o, 2); L.request({ lift: id, by: "eye", do: "go", stop: to }); L.request({ lift: id, by: "eye", do: "close" }); await go(e, o, e, o, 0.5); }, [from, to]); await shot(n(`in-facing-the-way-out`));
  got = await ev(async ([to]) => { const { car, within } = T; if (!(await until(() => within(to, 0), null, () => car.phase === "moving", 40))) return { phase: car.phase }; for (let i = 0; i < 20; i++) { const [e, o] = within(to, 0); await frame(e, o); } return { phase: car.phase, near: T.stopped(T.car.stop), far: T.stopped(to), slid: T.slidOf(to).car.map((x) => x.by), v: +car.v.toFixed(2) }; }, [to]);
  ok(`${tag}: it sets off with both ends shut`, got.phase === "moving" && got.slid.every((x) => x === 0), got); await shot(n("riding"));
  got = await ev(async ([to]) => { const { within, open } = T; return until(() => within(to, 0), null, () => open(to), 60); }, [to]); ok(`${tag}: it comes to ${names[1]} and opens`, got); await shot(n(`arrived-at-${names[1]}`));
  at = await ev(([from, to]) => ({ near: T.stopped(to), far: T.stopped(from), ...T.slidOf(to), side: T.s.stops[to].side ?? 0, y: +(T.l.y - T.s.stops[to].y).toFixed(4) }), [from, to]);
  ok(`${tag}: at ${names[1]} its own doorway is free and the end come in by is shut`, at.near === 0 && at.far === 45, { stoppedNear: at.near, stoppedFar: at.far });
  ok(`${tag}: at ${names[1]} only the car's leaves of that end have slid`, at.car.every((x) => (x.side === at.side ? x.by > 1 : x.by === 0)), at.car); ok(`${tag}: the car stands level with ${names[1]}`, Math.abs(at.y) < 0.002, at.y);
  // A look back at the end come in by, then out at a walk onto the landing, and a look back at the car.
  await ev(async ([from, to]) => { const { within } = T, [e, o] = within(to, 0), [, back] = within(from, 0); await go(e, o, e, back, 0.8); await go(e, back, e, back, 0.3); }, [from, to]); await shot(n("the-end-come-in-by-shut"));
  got = await ev(async ([from, to]) => { const { D, d, within, q, s } = T, [e, o] = within(to, 0), [, back] = within(from, 0), sill = D(to, 0, 1.66, d + 0.4), ahead = D(to, 0, 1.3, d + 4), land = D(to, 0.5, 1.66, d + 3), car_ = D(to, 0, 1.2, d); await go(e, back, e, o, 0.8); await go(e, o, sill, ahead, 2); await go(sill, ahead, land, ahead, 2); await go(land, ahead, land, car_, 0.8); await go(land, car_, land, car_, 0.4);
    const f = q.town.floor(land.x, land.z, s.at[1] + s.stops[to].y + 0.6, 1.2); return f ? +(f.y - s.at[1] - s.stops[to].y).toFixed(3) : null; }, [from, to]);
  ok(`${tag}: there is floor to stand on outside at ${names[1]}, level with the stop`, got !== null && Math.abs(got) < 0.15, got); await shot(n(`out-at-${names[1]}-looking-back`));
}
const ends = await ev(() => [T.a, T.b]); await cross(ends[0], ends[1], "a"); await cross(ends[1], ends[0], "b");
console.log(bad ? `${bad} wrong` : "all as it should be"); await b.close(); process.exit(bad ? 1 : 0);
