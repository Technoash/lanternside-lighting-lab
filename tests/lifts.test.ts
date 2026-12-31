// The lift as state (src/town/liftworld.ts): how it moves, what its doors do, whom it answers and in what order.
import assert from "node:assert/strict"; import { test } from "node:test";
import { type Ask, type LiftPlan, LiftWorld, type Told } from "../src/town/liftworld.js";
import "./liftgroup.test.js";
const plan = (id: string, o: Partial<LiftPlan> = {}): LiftPlan => ({ id, stops: [{ y: 0 }, { y: 4 }, { y: 8 }, { y: 12 }, { y: 16, key: true }], speed: 1, accel: 1, doorTime: 2, dwell: 4, ...o }), RATE = 30;
/** Run until nothing is asked for and every door is shut, or for so many seconds. Checks at every tick what must always hold. */
function run(w: LiftWorld, seconds: number, each?: (t: number) => void, blocked?: (lift: string) => boolean): Told[] {
  const log: Told[] = []; const last = new Map<string, number>(); for (const [id, c] of w.cars) last.set(id, c.v);
  for (let i = 0; i < seconds * RATE; i++) { each?.(i / RATE); w.step(blocked); log.push(...w.told); w.told = [];
    for (const [id, c] of w.cars) { assert.ok(Math.abs(c.v) <= c.plan.speed + 1e-9, `${id} goes ${c.v} m/s`); assert.ok(Math.abs(c.v - last.get(id)!) <= c.plan.accel / RATE + 1e-9, `${id} changes speed by ${c.v - last.get(id)!} in a tick`); last.set(id, c.v); assert.ok(c.door === 0 || c.v === 0, `${id} moves with its doors open`); if (c.phase !== "moving") assert.ok(Math.abs(c.y - c.plan.stops[c.stop]!.y) < 1e-9, `${id} stands ${c.y - c.plan.stops[c.stop]!.y} m off its floor`); } }
  return log;
}
const told = (log: Told[], what: Told["what"], lift?: string): Told[] => log.filter((t) => t.what === what && (!lift || t.lift === lift)), secs = (t: Told | undefined): number => (t ? t.tick / RATE : NaN);
const ask = (w: LiftWorld, a: Omit<Ask, "by">): boolean => w.ask({ ...a, by: "test" } as Ask);

test("a call brings the car at a metre a second, and the doors open in two seconds, stay four and shut in two", () => {
  const w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "call", stop: 2 }); const log = run(w, 30);
  // 8 m: a second up to speed over half a metre, seven metres along, a second down: nine seconds.
  assert.ok(Math.abs(secs(told(log, "arrive")[0]) - 9) < 0.1, `arrived after ${secs(told(log, "arrive")[0])} s`); assert.equal(told(log, "arrive")[0]!.stop, 2);
  const open = secs(told(log, "open")[0]), closing = secs(told(log, "closing")[0]), shut = secs(told(log, "shut")[0]); assert.ok(Math.abs(open - 11) < 0.1 && Math.abs(closing - 15) < 0.1 && Math.abs(shut - 17) < 0.1, `${open} ${closing} ${shut}`);
  assert.equal(w.cars.get("a")!.phase, "shut"); assert.equal(w.cars.get("a")!.way, 0);
});
test("stops are served in the order they come on the way, then the other way", () => {
  const w = new LiftWorld([plan("a")], RATE); for (const s of [3, 1]) ask(w, { lift: "a", do: "go", stop: s }); ask(w, { lift: "a", do: "call", stop: 2 }); let log = run(w, 80);
  assert.deepEqual(told(log, "arrive").map((t) => t.stop), [1, 2, 3]);
  ask(w, { lift: "a", do: "go", stop: 0 }); ask(w, { lift: "a", do: "call", stop: 2 }); ask(w, { lift: "a", do: "call", stop: 1 }); log = run(w, 80); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [2, 1, 0]);
});
test("asked on the way, it stops there if there is still room to, and after if there is not", () => {
  const far = new LiftWorld([plan("a")], RATE); ask(far, { lift: "a", do: "go", stop: 3 }); let log = run(far, 60, (t) => { if (Math.abs(t - 2) < 1e-9) ask(far, { lift: "a", do: "go", stop: 1 }); }); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [1, 3]);
  const near = new LiftWorld([plan("a")], RATE); ask(near, { lift: "a", do: "go", stop: 3 }); log = run(near, 80, (t) => { if (Math.abs(t - 4.2) < 1e-9) ask(near, { lift: "a", do: "go", stop: 1 }); }); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [3, 1]);
});
test("somebody in the doorway: the doors open again, and shut once they are out of it", () => {
  const w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "open" }); let inWay = false; const log = run(w, 40, (t) => { inWay = t > 6.5 && t < 12; }, () => inWay);
  assert.equal(told(log, "again").length, 1); assert.ok(Math.abs(secs(told(log, "again")[0]) - 6.5) < 0.1); assert.equal(told(log, "open").length, 2);
  // Clear at 12 s: a second's grace, then two to shut.
  assert.ok(secs(told(log, "shut")[0]) > 14 && secs(told(log, "shut")[0]) < 16, `shut at ${secs(told(log, "shut")[0])}`);
});
test("the close button, the open button and the one that holds", () => {
  let w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "open" }); let log = run(w, 20, (t) => { if (Math.abs(t - 3) < 1e-9) ask(w, { lift: "a", do: "close" }); }); assert.ok(Math.abs(secs(told(log, "shut")[0]) - 5.03) < 0.1, `shut at ${secs(told(log, "shut")[0])}`);
  w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "open" }); log = run(w, 30, (t) => { if (Math.abs(t - 7) < 1e-9) ask(w, { lift: "a", do: "open" }); }); assert.equal(told(log, "again").length, 1); assert.ok(secs(told(log, "shut")[0]) > 13);
  w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "open" }); log = run(w, 40, (t) => { if (Math.abs(t - 3) < 1e-9) ask(w, { lift: "a", do: "hold", on: true }); if (Math.abs(t - 20) < 1e-9) ask(w, { lift: "a", do: "hold", on: false }); }); assert.ok(secs(told(log, "closing")[0]) >= 20, `began to shut at ${secs(told(log, "closing")[0])}`);
});
test("a locked floor wants the key", () => {
  const w = new LiftWorld([plan("a")], RATE); assert.equal(ask(w, { lift: "a", do: "go", stop: 4 }), false); let log = run(w, 5); assert.equal(told(log, "no").length, 1); assert.equal(told(log, "leave").length, 0);
  ask(w, { lift: "a", do: "key", on: true }); assert.equal(ask(w, { lift: "a", do: "go", stop: 4 }), true); log = run(w, 40); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [4]);
  // Somebody up there can always call it.
  ask(w, { lift: "a", do: "key", on: false }); ask(w, { lift: "a", do: "go", stop: 0 }); run(w, 40); assert.equal(ask(w, { lift: "a", do: "call", stop: 4 }), true); log = run(w, 40); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [4]);
});
test("of two cars side by side, the nearer answers a landing; a car with fewer floors is not sent where it has none", () => {
  const two = (): LiftWorld => new LiftWorld([plan("a", { group: "hall" }), plan("b", { group: "hall", stops: [{ y: 4 }, { y: 8 }, { y: 12 }] })], RATE, { a: 0, b: 2 });
  let w = two(); ask(w, { lift: "a", do: "call", stop: 2 }); let log = run(w, 30); assert.deepEqual(told(log, "arrive").map((t) => `${t.lift}${t.stop}`), ["b1"], "b, at 12 m, comes down to 8 m");
  w = two(); ask(w, { lift: "b", do: "call", stop: 0 }); assert.ok(w.called("a", 1) && w.called("b", 0), "one button, lit for both"); log = run(w, 30); assert.deepEqual(told(log, "arrive").map((t) => `${t.lift}${t.stop}`), ["a1"], "a, at 0 m, goes up to 4 m");
  w = two(); ask(w, { lift: "a", do: "call", stop: 0 }); log = run(w, 30); assert.deepEqual(told(log, "opening").map((t) => `${t.lift}${t.stop}`), ["a0"], "only a has a floor at 0 m");
});
test("where a car is follows from its timetable alone, and the same asks give the same lift", () => {
  const go = (): { w: LiftWorld; ys: number[]; legs: ReturnType<LiftWorld["timetable"]>[] } => { const w = new LiftWorld([plan("a")], RATE), ys: number[] = [], legs: ReturnType<LiftWorld["timetable"]>[] = []; ask(w, { lift: "a", do: "go", stop: 3 }); run(w, 30, (t) => { if (Math.abs(t - 2) < 1e-9) ask(w, { lift: "a", do: "go", stop: 2 }); ys.push(w.cars.get("a")!.y); legs.push(w.timetable("a")); }); return { w, ys, legs }; };
  const a = go(), b = go(); assert.deepEqual(a.ys, b.ys); assert.deepEqual(a.w.timetable("a"), b.w.timetable("a"));
  // Somebody who was told only the leg, at any tick while it lasted, has the car in the same place at every later tick of it.
  const p = plan("a"); let checked = 0; a.legs.forEach((t, i) => { if (!t.leg) return; for (let j = i; j < a.legs.length && a.legs[j]!.leg?.t0 === t.leg.t0; j++) { assert.ok(Math.abs(LiftWorld.along(t.leg, p, (a.legs[j]!.tick - t.leg.t0) / RATE).y - a.legs[j]!.y) < 1e-12); checked++; } }); assert.ok(checked > 1000);
  // Between ticks it is drawn where it will have been.
  const w = new LiftWorld([plan("a")], RATE); ask(w, { lift: "a", do: "go", stop: 1 }); for (let i = 0; i < 60; i++) w.step(); const half = w.at("a", 0.5).y, was = w.cars.get("a")!.y; w.step(); assert.ok(half > was && half < w.cars.get("a")!.y);
});
test("a lift with so little way to go that it never gets up to its speed still stands exactly at its stops", () => {
  // 1.2 m at 0.6 m/s/s: up to the root of 0.72, 0.85 m/s, and down again at once, in 2.83 s; its speed is a metre a second.
  const w = new LiftWorld([plan("a", { stops: [{ y: 0 }, { y: 1.2 }], accel: 0.6 })], RATE); ask(w, { lift: "a", do: "call", stop: 1 }); let fast = 0; let log = run(w, 30, () => { fast = Math.max(fast, Math.abs(w.cars.get("a")!.v)); });
  assert.ok(Math.abs(secs(told(log, "arrive")[0]) - 2.83) < 0.1, `arrived after ${secs(told(log, "arrive")[0])} s`); assert.ok(fast > 0.75 && fast < 0.86, `${fast} m/s at most`); assert.equal(w.cars.get("a")!.stop, 1); assert.ok(Math.abs(w.cars.get("a")!.y - 1.2) < 1e-9);
  ask(w, { lift: "a", do: "go", stop: 0 }); log = run(w, 30); assert.equal(told(log, "arrive")[0]!.stop, 0); assert.ok(Math.abs(w.cars.get("a")!.y) < 1e-9); assert.equal(w.cars.get("a")!.phase, "shut");
});
