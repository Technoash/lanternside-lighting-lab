// The crowd and the train (src/town/trainriders.ts): ten minutes of it, with everything that must always hold looked at on
// every tick. Nobody in a gap, on the track or through a pole; off before on; the train still keeps its time.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import type { Walker } from "../src/town/between.js"; import { type Journey, throughCar, TrainRiders } from "../src/town/trainriders.js"; import type { TrainSpec } from "../src/town/types.js"; import { stage, V } from "./trainstage.js";
const DOORS = [-6.6, 0, 6.6];
test("a way through a car goes round the middle poles, from any place to any other", () => {
  const xs = [-1.08, -0.75, 0.75, 1.08], zs = [-9, -7.6, -6.6, -5.6, -3, -1, 0, 1, 3, 5.6, 6.6, 7.6, 9]; let least = Infinity;
  for (const ax of xs) for (const az of zs) for (const bx of xs) for (const bz of zs) { if (ax === bx && az === bz) continue; let p = { x: ax, z: az }; const way = throughCar(p, { x: bx, z: bz }, DOORS); assert.ok(Math.hypot(way.at(-1)!.x - bx, way.at(-1)!.z - bz) < 1e-9); for (const q of way) { for (let u = 0; u <= 1; u += 0.05) for (const d of DOORS) { const g = Math.hypot(p.x + (q.x - p.x) * u, p.z + (q.z - p.z) * u - d); if (g < least) least = g; assert.ok(g > 0.27, `${ax},${az} to ${bx},${bz}: ${g} from the pole at ${d}`); } p = q; } }
  assert.ok(least < 1);
});
function crowd(minutes: number, rate: number, seats: boolean, n = 44, pieces?: TrainSpec["line"]["pieces"]) {
  const s = stage([], pieces), t = s.t, r = new TrainRiders(() => s.trains.list, () => s.trains.time, seats), eye = t.line.at(300), E = V(eye.x + 30, 4, eye.z), L = V(-1, 0, 0), dt = 1 / rate; let k = 3; const rnd = (): number => (k = (k * 48271) % 2147483647) / 2147483647;
  /* The eye in the middle of the line would see neither platform: they are asked for as if it stood at each. */ const people: { p: Walker; e: Journey }[] = []; for (let i = 0; i < n; i++) { const p: Walker = { at: V(), vel: V(), yaw: 0, turn: 0, v: 0, pace: 1.15 + 0.35 * rnd(), lane: rnd() }, q = t.line.at(i % 2 ? 60 : 540), e = r.enter(p, V(q.x + 5, 3, q.z), L, true, rnd); if (e) people.push({ p, e }); }
  const tally = { rides: 0, aboard: 0, sat: 0, legs: 0, stuck: 0, late: 0, offFirst: 0 }, arrivals: number[] = []; t.rail.on = (e) => { if (e.do === "arrive") { tally.legs++; arrivals.push(e.t); } }; const B = V(); void E;
  const still = new Map<Journey, number>();
  for (let i = 0; i < minutes * 60 * rate; i++) {
    const bodies = people.map((x) => x.p.at); s.trains.step(dt, [], bodies, null, () => {}); s.frames.step(); r.tick(dt); const time = s.trains.time, moving = Math.abs(t.now.v) > 0.01;
    for (const { p, e } of people) {
      const was = e.within, spot = e.spot; void spot; /* Looked at from beside them, so that nobody is ever taken away. */ assert.ok(r.step(p, e, dt, people.map((x) => x.p), p.at, L), "still about");
      const c = t.cars[e.car]!, l = c.body.frame.into(p.at, B), x = Math.abs(l.x), at = `${e.does} at ${time.toFixed(2)} s: ${p.at.toArray().map((v) => v.toFixed(2))} (${l.x.toFixed(2)} ${l.z.toFixed(2)})`;
      if (moving && t.rail.state.does !== "stand") assert.ok(e.within ? x < 1.4 : true, `through the wall of a car that goes: ${at}`);
      if (!e.within) { const m = t.line.near(p.at.x, p.at.z), off = m.off * t.plan.stops[e.stop]!.side; assert.ok(off > 1.56 + 0.2 || e.does === "in", `over the edge: ${at}`); assert.ok(Math.abs(p.at.y - 1.38) < 0.03 && Math.abs(m.s - t.plan.stops[e.stop]!.s) < 35, `off the platform: ${at}`); if (moving && t.rail.state.does !== "stand") assert.ok(off > 1.56 + 0.3, `in the gap as it goes: ${at}`); }
      else { for (const d of DOORS) assert.ok(Math.hypot(l.x, l.z - d) > 0.2, `in a pole: ${at}`); if (x > 1.2) assert.ok(DOORS.some((d) => Math.abs(l.z - d) < 0.45) && t.open(e.door, time) > 0.3, `through a wall or a shut door: ${at}`); assert.ok(Math.abs(l.z) < 9.95, `out of the end: ${at}`); }
      // Off before on: nobody goes in by a door that somebody is still to come out of.
      if (!was && e.within) { const w = people.find((o) => o.e !== e && o.e.does === "out" && o.e.within && o.e.door === e.door); if (w) tally.offFirst++; }
      if (e.does === "ride") { if (e.sits) tally.sat++; } if (e.does !== "ride" && e.does !== "stand") { const q = (still.get(e) ?? 0) + (Math.hypot(p.vel.x, p.vel.z) < 0.02 && !e.within && e.does !== "wait" ? dt : -(still.get(e) ?? 0)); still.set(e, q); tally.stuck = Math.max(tally.stuck, q); }
    }
    const inside = people.filter((x) => x.e.within); tally.aboard = Math.max(tally.aboard, inside.length); const at = inside.filter((x) => x.e.does === "ride").map((x) => x.e.spot); assert.equal(new Set(at).size, at.length, "two in one place");
  }
  tally.rides = people.reduce((m, x) => m + x.e.rides, 0); return { ...tally, people: people.length, arrivals };
}
for (const [name, rate, seats, pieces] of [["at 60 a second", 60, false, undefined], ["with seats, at 20 a second, round bends", 20, true, [{ long: 150 }, { long: 120, radius: 180 }, { long: 150, radius: -200 }, { long: 180 }]]] as const) test(`ten minutes of people, ${name}: on and off, nobody left in a gap, in a pole, a wall or on the track`, () => {
  const o = crowd(10, rate, seats, 44, pieces as TrainSpec["line"]["pieces"]); const { arrivals, ...said } = o; console.log(`     ${JSON.stringify(said)}`); assert.ok(o.legs >= 8, `${o.legs} legs`); assert.ok(o.rides >= 24, `${o.rides} rides`); assert.ok(o.aboard >= 8 && o.aboard <= 18, `${o.aboard} aboard`); assert.equal(o.offFirst, 0, "in while somebody comes out"); assert.ok(o.stuck < 6, `held up ${o.stuck} s`); if (seats) assert.ok(o.sat > 0); const gaps = arrivals.slice(1).map((t, i) => t - arrivals[i]!); assert.ok(Math.max(...gaps) < Math.min(...gaps) + 25, `late: ${gaps.map((g) => g.toFixed(0))}`);
});
