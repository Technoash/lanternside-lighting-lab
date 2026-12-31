// A train as the lab runs it (src/app/trains.ts), with nothing drawn: whoever stands, sits or jumps in it keeps their place to
// a millimetre however uneven the ticks; doors and the plate at them are there when they should be; nobody is run over.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import "./railrun.test.js"; import "./trainriders.test.js"; import "./trainsound.test.js"; import "./seatview.test.js"; import type { Person } from "../src/town/person.js"; import type { TrainSpec } from "../src/town/types.js"; import { body, type Body, DOWN, stage, uneven, V } from "./trainstage.js";
const BENDS = [{ long: 150 }, { long: 120, radius: 180 }, { long: 150, radius: -200 }, { long: 180 }], START = V(0, 1.4, -240), DOORSTEP = V(1.45, 1.4, -240);
for (const [name, pieces] of [["straight on", undefined], ["round bends", BENDS]] as const) test(`there and back, ${name}, on uneven ticks: standing and seated bodies keep their place to under a millimetre`, () => {
  const people = [body(V(0.4, 1.4, -240)), body(V(-0.5, 1.4, -218))], s = stage(people, pieces as TrainSpec["line"]["pieces"]), dt = uneven(), first = people.map((p, k) => s.on(p, k + 1)); let clock = 0, drift = 0, fast = 0, came = 0; s.t.rail.on = (e) => { if (e.do === "arrive") came++; };
  assert.ok(s.trains.key(people[1] as unknown as Person), "a seat within reach"); first[1] = s.on(people[1]!, 2);
  while (clock < 150) { const d = dt(); clock += d; s.tick(d); fast = Math.max(fast, Math.abs(s.t.now.v)); people.forEach((p, k) => { drift = Math.max(drift, s.on(p, k + 1).distanceTo(first[k]!)); }); }
  assert.ok(came >= 2 && fast > 16.6, `${came} stops, ${fast} m/s`); assert.ok(drift < 0.001, `${(drift * 1000).toFixed(3)} mm`);
});
test("a hop at full speed comes down where it went up, at a car's very end too; and a walk goes through all three cars", () => {
  const people = [body(V(0, 1.4, -240 + 10.2)), body(V(0.3, 1.4, -240 - 30))], s = stage(people), dt = uneven(), [a, b] = people as [Body, Body]; let clock = 0; while (s.t.now.v < 16.6) { const d = dt(); clock += d; s.tick(d); assert.ok(clock < 60); }
  const at = s.on(a, 1); let up = 0, most = 0, off = 0; a.walker.act = "hop"; while (a.walker.act) { const d = dt(); s.tick(d, (p, k) => { if (k) return; up += d; const y = 3 * up - 4.9 * up * up; most = Math.max(most, y); p.at.y = p.goal.y = 1.4 + Math.max(0, y); if (y < 0) p.walker.act = null; }); const q = s.on(a, 1); off = Math.max(off, Math.hypot(q.x - at.x, q.z - at.z)); } assert.ok(most > 0.4 && off < 0.001, `${most} up, ${off} aside`);
  let walked = 0; const z0 = s.t.cars[1]!.body.frame.into(b.at).z; const ids = new Set<string>(); while (walked < 60 && Math.abs(s.t.now.v) > 0.5) { const d = dt(); s.tick(d, (p, k) => { if (k && walked < 60) { const step = Math.min(3.2 * d, 60 - walked); walked += step; p.at.z += step; p.goal.z += step; } }); ids.add(s.riders[1]!.frame?.id ?? "none"); } const z1 = s.t.cars[1]!.body.frame.into(b.at).z; assert.ok(walked >= 60 && Math.abs(z1 - z0 - 60) < 0.001, `${z1 - z0} of 60`); assert.deepEqual([...ids], ["train:t:0", "train:t:1", "train:t:2"]);
});
test("at a stop only the platform's side opens, with a plate over the gap; on the way every side is shut", () => {
  const s = stage([]), sides = (): string => s.t.cars.map((c) => c.sides.map((x) => (x.frame.solid ? "x" : "-")).join("")).join(" "); for (let i = 0; i < 60 * 6; i++) s.tick(1 / 60);
  const gap = (x: number): string | undefined => s.frames.cast(V(x, 2, -240), DOWN, 1)?.frame.id; assert.equal(gap(1.5), "train:t:1:plate"); assert.equal(gap(-1.5), undefined); /* The first car is turned about: its own other side. */ assert.equal(sides(), "x- -x -x"); assert.equal(s.frames.cast(V(0, 2.5, -240), V(1, 0, 0), 3), null, "a way out"); assert.ok(s.frames.cast(V(0, 2.5, -240), V(-1, 0, 0), 3), "and none on the other side");
  while (Math.abs(s.t.now.v) < 5) s.tick(1 / 60); assert.equal(sides(), "xx xx xx"); while (s.t.rail.state.does !== "stand") s.tick(1 / 60); for (let i = 0; i < 60 * 4; i++) s.tick(1 / 60); assert.equal(sides(), "-x x- x-");
});
test("somebody in a doorway holds the train; it leaves once they are in, and they with it", () => {
  const p = body(DOORSTEP.clone()), s = stage([p]); p.at.copy(DOORSTEP); for (let i = 0; i < 60 * 45; i++) { s.tick(1 / 60); assert.equal(s.t.now.v, 0); } assert.ok(s.t.rail.state.leaves.some((l) => l.met >= 2));
  p.at.x = p.goal.x = 0; for (let i = 0; i < 60 * 40; i++) s.tick(1 / 60); assert.ok(s.on(p, 1).distanceTo(V(0, 0, 0)) < 0.001 && p.at.z > START.z + 100);
});
test("on the track: far off, the train stops for them; stepped down too near, they are back on the platform, never under it", () => {
  const p = body(V(0, 0.3, -90)), s = stage([p]); s.tick(0); p.place(V(0, 0.3, -90), 0); for (let i = 0; i < 60 * 70; i++) s.tick(1 / 60); const gap = -90 - (s.t.now.s - 300) - 30.9; assert.equal(s.t.rail.state.does, "brake"); assert.ok(gap > 5 && Math.abs(p.at.z + 90) < 1e-6, `it stands ${gap} m from them`);
  // They go, it goes on; and at full speed somebody is 20 m before its nose.
  p.place(V(5, 0.3, -90), 0); while (s.t.now.v < 16) s.tick(1 / 60); const z = s.t.now.s - 300 + 50.9; p.place(V(0.5, 0.3, z), 0); let nearest = Infinity; for (let i = 0; i < 60 * 20; i++) { s.tick(1 / 60); if (p.at.y < 1) nearest = Math.min(nearest, p.at.z - (s.t.now.s - 300) - 30.9); } assert.ok(nearest > 0, `${nearest}`); assert.ok(Math.abs(p.at.y - 1.38) < 0.01 && Math.abs(p.at.x) > 2.5, `put at ${p.at.toArray()}`);
});
test("lamps: six by itself, three while a lift has its own, none from far", () => { const s = stage([]); assert.equal(s.trains.beams(V(0, 3, -240)).length, 6); assert.equal(s.trains.beams(V(0, 3, -240), 6).length, 3); assert.equal(s.trains.beams(V(0, 3, 100)).length, 0); const all = s.trains.beams(V(0, 3, -240)).slice(0, 4).reduce((n, l) => n + l.power, 0); assert.ok(Math.abs(all - 80) < 1e-6, "four give what the eight in the car do"); });
