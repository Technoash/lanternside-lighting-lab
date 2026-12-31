// Passers-by and a group of lifts, for ten minutes, with nothing drawn: they press, wait, let whoever is in the car out
// first, go in through open doors only, ride, and get out; an alarm sends nobody to a lift. The lifts are the real ones
// (town/liftworld.ts); the hall is a stand-in for what draws them. Built and run as tests/riders.test.ts is.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import { Between } from "../src/town/between.js"; import { gate, LiftRiders, slid, type Cab, type Halls, type Trip } from "../src/town/liftriders.js"; import { LiftWorld } from "../src/town/liftworld.js"; import type { Town } from "../src/town/town.js"; import type { LiftSpec } from "../src/town/types.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), FLOORS = [0, 4, 8, 12];
/** Cars side by side along x, their doors to +z (or, at a stop of side 1, to -z); every floor is flat and goes on for ever. */
function hall(n: number, kind: "calls" | "floors" | null, o: { floors?: number[]; sides?: (0 | 1)[]; car?: { w: number; d: number; h: number }; door?: number; persons?: number } = {}): { halls: Halls; cabs: (Cab & { y: number })[]; world: LiftWorld; town: Town; tick: () => void } {
  const floors = o.floors ?? FLOORS, specs = Array.from({ length: n }, (_, i) => ({ id: `l${i}`, ...(kind && { group: "g", hall: { kind, lobby: 0 } }), at: [i * 2.4, 0, 0], yaw: 0, car: o.car ?? { w: 1.6, d: 1.5, h: 2.3 }, door: { w: o.door ?? 1 }, stops: floors.map((y, k) => ({ label: `${k}`, name: `${k}`, y, ...(o.sides?.[k] && { side: o.sides[k] }) })), load: { kg: 1000, persons: o.persons ?? 13 }, speed: 1.6, accel: 0.9, doorTime: 1.6, dwell: 3 })) as unknown as LiftSpec[];
  const world = new LiftWorld(specs.map((s) => ({ id: s.id, ...(s.group && { group: s.group }), stops: s.stops.map((x) => ({ y: x.y })), speed: s.speed, accel: s.accel, doorTime: s.doorTime, dwell: s.dwell, persons: 13 })), 30, {}, kind ? [{ id: "g", kind, lobby: 0 }] : []);
  const cabs = specs.map((spec) => { const at = V(spec.at[0], 0, spec.at[2]); return { spec, at, y: 0, soon: new Map<number, number>(), doorAt: (stop: number, out: number, to = V()) => to.set(at.x, spec.stops[stop]!.y, at.z + gate(spec, stop).g * (spec.car.d / 2 + out)), out(p: readonly number[], to = V()) { return to.set(at.x + p[0]!, this.y + p[1]!, at.z + p[2]!); }, into(p: THREE.Vector3, to = V()) { return to.set(p.x - at.x, p.y - this.y, p.z - at.z); } }; });
  const of = (id: string) => cabs.find((c) => c.spec.id === id)!, mates = (l: Cab) => cabs.filter((c) => c === l || (l.spec.group && c.spec.group === l.spec.group));
  const halls: Halls = { list: cabs, world,
    waitAt: (lift, stop, to = V(), way = 0) => { const l = of(lift), lit = mates(l).find((c) => c.soon.has(stop) && (!way || !c.soon.get(stop) || c.soon.get(stop) === way)); if (lit) return lit.doorAt(stop, 0.9, to); to.set(0, 0, 0); for (const c of mates(l)) to.add(c.doorAt(stop, 1.6, V())); return to.multiplyScalar(1 / mates(l).length); },
    plateAt: (lift, stop, _from, to = V()) => { const { g, w } = gate(of(lift).spec, stop); return { at: of(lift).doorAt(stop, 0.5, to).add(V((w / 2 + 0.4) * g, 0, 0)), yaw: g > 0 ? Math.PI : 0 }; },
    hail: (lift, stop, to, by) => { if (kind === "floors") { if (!world.ask({ lift, by, do: "floor", stop, to })) return null; return [...world.told].reverse().find((t) => t.what === "sent" && t.by === by)?.lift ?? ""; } return world.ask({ lift, by, do: "call", stop, ...(kind && { way: to > stop ? 1 as const : -1 as const }) }) ? "" : null; },
    choose: (lift, to, by) => world.ask({ lift, by, do: "go", stop: to }) };
  const under = (y: number, far: number): number | null => { const f = floors.filter((h) => h <= y + 1e-6).pop(); return f !== undefined && y - f <= far ? y - f : null; };
  const town = { here: () => true, wall: () => null, solids: { near: () => [] }, cast: (o: THREE.Vector3, _d: THREE.Vector3, far: number) => { const d = under(o.y, far); return d === null ? null : { distance: d }; }, floor: (_x: number, _z: number, y: number, far: number) => { const d = under(y, far); return d === null ? null : { y: y - d, mat: "x" }; } } as unknown as Town;
  /** What whoever draws them does with what the lifts say: the lamps over the doors. */
  const tick = (): void => { world.step((id) => { const c = of(id), { g, w } = gate(c.spec, world.cars.get(id)!.stop), d = c.spec.car.d / 2; return folkOf.some((q) => { const l = c.into(q, V()); return Math.abs(l.x) < w / 2 + 0.12 && l.z * g > d - 0.12 && l.z * g < d + 0.5 && Math.abs(l.y) < 0.5; }); }); for (const t of world.told) { const c = of(t.lift); if (t.what === "soon" || t.what === "arrive") c.soon.set(t.stop, t.way ?? 0); else if (t.what === "shut" || t.what === "leave" || t.what === "park") c.soon.clear(); } world.told = []; for (const c of cabs) c.y = world.cars.get(c.spec.id)!.y; };
  return { halls, cabs, world, town, tick };
}
let folkOf: THREE.Vector3[] = [];
for (const [n, kind] of [[4, "calls"], [4, "floors"], [1, null]] as const) for (const from of [5, 6, 7, 8, 9, 11, 13, 17]) test(`${n} ${kind ?? "alone"}, luck ${from}: ten minutes of people`, () => {
  const { halls, cabs, world, town, tick } = hall(n, kind), riders = new LiftRiders(town, halls), between = new Between().add(riders), eye = V(1.2 * (n - 1), 1.6, 9), look = V(0, 0, -1); let seed = from; const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const folk = Array.from({ length: 9 }, (_, k) => ({ at: V(0, -50, 0), vel: V(), yaw: 0, turn: 0, v: 0, pace: 1.1 + 0.05 * k, lane: k / 9, errand: null as Trip | null, was: "", before: 0 })); folkOf = folk.map((q) => q.at);
  let rides = 0, boarded = 0, pressed = 0, close = 9, most = 0, alarm = false, sentAfter = 0, came = 0; between.alarm = () => alarm; const dt = 1 / 30; let waited = 0;
  for (let i = 1; i < 600 * 30; i++) {
    if (i === 520 * 30) alarm = true; tick(); between.tick(dt); const out = folk.filter((q) => q.errand); most = Math.max(most, out.length); const presses = world.told.length;
    for (const q of folk) { if (!q.errand) { q.at.set(0, -50, 0); q.errand = between.enter(q, eye, look, i < 300, random) as Trip | null; if (q.errand && alarm) sentAfter++; if (q.errand?.does === "ride") came++; q.was = q.errand?.does ?? ""; continue; }
      const e = q.errand, before = q.at.clone(), cab = e.cab; if (!between.step(q, e, dt, out, eye, look)) { between.leave(e); q.errand = null; continue; }
      assert.ok(q.at.distanceTo(before) < 3.5 * dt + 0.2, `thrown from ${before.toArray()} to ${q.at.toArray()} while ${q.was} then ${e.does}`);
      // Through a doorway only when it is open, and never while somebody who gets out here is still in the car.
      const c = e.cab ?? cab; if (c && (e.does === "in" || e.does === "out")) { const l = c.into(q.at, V()), car = world.cars.get(c.spec.id)!; if (Math.abs(l.z - 0.75) < 0.12) assert.ok(car.door > 0.6, `${e.does} through a door ${car.door} open`); if (e.does === "in" && l.z < 1.1) assert.ok(!riders.out.some((o) => o.cab === c && o.does === "out" && c.into(folk.find((f) => f.errand === o)!.at, V()).z < 0.7), "went in past somebody coming out"); }
      if (e.does === "ride") { const l = e.cab!.into(q.at, V()); assert.ok(Math.abs(l.x) < 0.8 && Math.abs(l.z) < 0.75 && Math.abs(l.y) < 0.01, `rides at ${l.toArray()}`); }
      // Whoever stands waiting stands before no door: beside one, near the wall, where the way past is free.
      // Whoever waits stands before no door, but beside one near the wall, where the way past is free (somebody held up by another may stand a few seconds on the way there).
      q.before = e.does === "wait" && q.v < 0.02 && cabs.some((c) => Math.abs(q.at.x - c.at.x) < 0.5 && q.at.z > 0.75) ? q.before + dt : 0; assert.ok(q.before < 6, `waits before a door at ${q.at.toArray()}`);
      if (e.does === "wait") waited++; if (q.was !== e.does) { if (e.does === "ride" && q.was === "in") boarded++; if (q.was === "out") rides++; if (q.was === "plate" && e.does === "wait") pressed++; if (alarm && i > 540 * 30) assert.ok(e.does !== "in" && e.does !== "plate" && e.does !== "wait", `${e.does} with the alarm sounding`); q.was = e.does; } }
    void presses; for (const a of out) for (const b of out) if (a !== b && a.errand?.does === "ride" && b.errand?.does === "ride" && a.errand.cab === b.errand.cab && /* at their places, not on the way to them */ !a.errand.path.length && !b.errand.path.length) close = Math.min(close, a.at.distanceTo(b.at));
  }
  console.log("   ", JSON.stringify({ rides, came, boarded, pressed, most, close, waited: Math.round(waited / 30), left: folk.map((q) => q.errand?.does ?? "-").join(" ") }));
  assert.ok(rides >= (n > 1 ? 12 : 5), `${rides} rides`); assert.ok(boarded >= (n > 1 ? 6 : 3), `${boarded} went in`); assert.ok(came >= 2, `${came} came by lift`); assert.ok(pressed >= 3, `${pressed} pressed`); assert.ok(most >= 2 && most <= (n > 1 ? 5 : 2), `${most} at once`); assert.ok(close > 0.45, `${close} m apart in a car`); assert.equal(sentAfter, 0, "sent to a lift with the alarm sounding"); void cabs;
  // Before a door is a landing, on every floor it serves; beside the row, behind it and between floors is not.
  assert.ok(between.landing(V(0, 4, 1.6)) && between.landing(V(0.9, 0, 2.2)) && !between.landing(V(0, 0, 2.6)) && !between.landing(V(-1.3, 0, 1.2)) && !between.landing(V(0, 2, 1.6)) && !between.landing(V(0, 0, 0.2)), "where a lift's landing is");
});

// A car with a door at each end, as a goods lift between a yard and a dock has: the low stop's doorway is at the car's +z
// end and the high stop's at its -z end, and the car never gets up to its speed between them.
test("a leaf slides only at a stop of its own end", () => {
  const spec = { stops: [{}, { side: 1 as const }, { side: 0 as const }] };
  assert.equal(slid({}, spec, 0, 0.7), 0.7); assert.equal(slid({ side: 1 }, spec, 0, 0.7), 0); assert.equal(slid({}, spec, 1, 0.7), 0); assert.equal(slid({ side: 1 }, spec, 1, 0.7), 0.7); assert.equal(slid({ side: 0 }, spec, 2, 1), 1); assert.equal(slid({ side: 1 }, spec, 2, 1), 0);
  // A lift written before there were two ends: every leaf, at every stop.
  const old = { stops: [{}, {}] }; for (const k of [0, 1]) assert.equal(slid({}, old, k, 0.4), 0.4);
  const door = { w: 1, h: 2.1, x: 0.2, car: [], landing: [] }; assert.deepEqual(gate({ door, stops: spec.stops as LiftSpec["stops"] }, 0), { g: 1, x: 0.2, w: 1, h: 2.1 }); assert.deepEqual(gate({ door, stops: spec.stops as LiftSpec["stops"] }, 1), { g: -1, x: 0.2, w: 1, h: 2.1 }); assert.deepEqual(gate({ door: { ...door, back: { w: 2, h: 2.3 } }, stops: spec.stops as LiftSpec["stops"] }, 1), { g: -1, x: 0.2, w: 2, h: 2.3 }); assert.deepEqual(gate({ door: { ...door, back: { w: 2, h: 2.3, x: -0.1 } }, stops: spec.stops as LiftSpec["stops"] }, 1), { g: -1, x: -0.1, w: 2, h: 2.3 });
});
for (const [sides, name] of [[[0, 1], "in at the front, out at the back"], [[1, 0], "in at the back, out at the front"]] as const) for (const from of [5, 7, 11, 13]) test(`a car with a door at each end, ${name}, luck ${from}: ten minutes of people`, () => {
  const car = { w: 2, d: 2.6, h: 2.4 }, half = car.d / 2, { halls, cabs, world, town, tick } = hall(1, null, { floors: [0, 1.2], sides: [...sides], car, door: 2 }), riders = new LiftRiders(town, halls), between = new Between().add(riders), c = cabs[0]!, look = V(0, 0, sides[0] ? 1 : -1), eye = V(0, 1.6, -9 * look.z); let seed = from; const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const folk = Array.from({ length: 6 }, (_, k) => ({ at: V(0, -50, 0), vel: V(), yaw: 0, turn: 0, v: 0, pace: 1.1 + 0.05 * k, lane: k / 6, errand: null as Trip | null, was: "", before: 0, z: 0, cab: false })); folkOf = folk.map((q) => q.at);
  /** Which end of the car serves the floor somebody is on: 1 its +z end, -1 the other. */ const endAt = (y: number): number => gate(c.spec, c.spec.stops.findIndex((s) => Math.abs(s.y - y) < 0.3)).g;
  const n = { up: 0, down: 0, front: 0, back: 0, across: 0, fast: 0 }, dt = 1 / 30;
  for (let i = 1; i < 600 * 30; i++) {
    tick(); between.tick(dt); const out = folk.filter((q) => q.errand), state = world.cars.get(c.spec.id)!; n.fast = Math.max(n.fast, Math.abs(state.v));
    for (const q of folk) { if (!q.errand) { q.at.set(0, -50, 0); q.errand = between.enter(q, eye, look, i < 300, random) as Trip | null; q.was = q.errand?.does ?? ""; q.cab = false; continue; }
      const e = q.errand, before = q.at.clone(), had = e.cab, did = e.does; if (!between.step(q, e, dt, out, eye, look)) { between.leave(e); q.errand = null; continue; }
      assert.ok(q.at.distanceTo(before) < 3.5 * dt + 0.2, `thrown from ${before.toArray()} to ${q.at.toArray()} while ${q.was} then ${e.does}`);
      const l = c.into(q.at, V()), z0 = c.into(before, V()).z, g = gate(c.spec, state.stop).g;
      // Across the line of either doorway only at the end that serves the stop the car stands at, and only with the doors open.
      if (e.cab ?? had) for (const end of [1, -1]) if ((l.z * end - half) * (z0 * end - half) < 0) { assert.equal(end, g, `${did} through the ${end > 0 ? "front" : "back"} doorway with the car at stop ${state.stop}`); assert.ok(state.door > 0.6 && state.phase !== "moving", `${did} through a door ${state.door} open, ${state.phase}`); if (end > 0) n.front++; else n.back++; }
      if (e.does === "ride") assert.ok(Math.abs(l.x) < car.w / 2 - 0.2 && Math.abs(l.z) < half - 0.1 && Math.abs(l.y) < 0.01, `rides at ${l.toArray()}`);
      // Whoever is on a landing is on the side its doorway is on, never behind the shaft or before a wall of it.
      if (!e.cab && !had) assert.ok(q.at.z * endAt(q.at.y) > half - 0.05, `${e.does} at ${q.at.toArray()}: the wrong side of the shaft`);
      q.before = e.does === "wait" && q.v < 0.02 && Math.abs(q.at.x) < car.w / 2 - 0.1 ? q.before + dt : 0; assert.ok(q.before < 6, `waits before the door at ${q.at.toArray()}`);
      if (q.was !== e.does) { if (q.was === "out") { /* Out at the far end from where they came in. */ const up = Math.abs(q.at.y - 1.2) < 0.1; if (up) n.up++; else n.down++; assert.ok(q.at.z * endAt(q.at.y) > half + 0.5, `got out at ${q.at.toArray()}`); if (q.cab) n.across++; } if (e.does === "ride" && q.was === "in") q.cab = true; if (e.does === "stand") q.cab = false; q.was = e.does; } }
  }
  console.log("   ", JSON.stringify({ ...n, fast: +n.fast.toFixed(2), left: folk.map((q) => q.errand?.does ?? "-").join(" ") }));
  assert.ok(n.up >= 2 && n.down >= 2, `${n.up} rides up, ${n.down} down`); assert.ok(n.front >= 4 && n.back >= 4, `${n.front} through the front doorway, ${n.back} through the back`); assert.ok(n.across >= 3, `${n.across} came in at one end and went out at the other`);
  // 1.2 m at 0.9 m/s/s: no faster than a metre a second on the way, under its 1.6.
  assert.ok(n.fast > 0.5 && n.fast < 1.1, `${n.fast} m/s at most`);
  // A landing is before the doorway of its own stop only.
  const s0 = sides[0] ? -1 : 1; assert.ok(between.landing(V(0, 0, s0 * (half + 0.8))) && !between.landing(V(0, 0, -s0 * (half + 0.8))) && between.landing(V(0, 1.2, -s0 * (half + 0.8))) && !between.landing(V(0, 1.2, s0 * (half + 0.8))), "where its landings are");
});
test("nobody is sent to a lift that carries goods and no people", () => {
  for (const persons of [0, 13]) { const { halls, town, tick } = hall(1, null, { persons }), riders = new LiftRiders(town, halls), between = new Between().add(riders), eye = V(0, 1.6, 9), look = V(0, 0, -1); let seed = 5, sent = 0; const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647, q = { at: V(0, -50, 0), vel: V(), yaw: 0, turn: 0, v: 0, pace: 1.2, lane: 0.5 }; folkOf = [q.at];
    for (let i = 1; i < 120 * 30 && !sent; i++) { tick(); between.tick(1 / 30); if (between.enter(q, eye, look, i < 300, random)) sent++; }
    assert.equal(sent, persons ? 1 : 0, `${sent} sent to a lift for ${persons}`); }
});
