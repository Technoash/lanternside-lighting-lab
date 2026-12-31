// A group of lifts with one brain (src/town/liftworld.ts): who is sent, the lamps, the waiting places, a car out of
// service, floors chosen on the landing; and a thousand people carried, with the same cars unlinked beside it.
import assert from "node:assert/strict"; import { test } from "node:test";
import { type Ask, type GroupPlan, type LiftPlan, LiftWorld, type Told } from "../src/town/liftworld.js";
const RATE = 30, RISE = 3.6, NAMES = "ABCDEF";
const cars = (n: number, floors: number, group?: string, o: Partial<LiftPlan> = {}): LiftPlan[] => Array.from({ length: n }, (_, i) => ({ id: `${group ?? "x"}${NAMES[i]}`, ...(group && { group }), stops: Array.from({ length: floors }, (_, k) => ({ y: k * RISE })), speed: 2.5, accel: 1, doorTime: 1.5, dwell: 3, persons: 16, ...o }));
const world = (n: number, floors: number, kind: GroupPlan["kind"] = "calls", at: Record<string, number> = {}): LiftWorld => new LiftWorld(cars(n, floors, "g"), RATE, at, [{ id: "g", kind, lobby: 0 }]);
const ask = (w: LiftWorld, a: Omit<Ask, "by">, by = "test"): boolean => w.ask({ ...a, by } as Ask);
function run(w: LiftWorld, seconds: number, each?: (t: number) => void): Told[] { const log: Told[] = []; for (let i = 0; i < seconds * RATE; i++) { each?.(i / RATE); w.step(); log.push(...w.told); w.told = []; } return log; }
const told = (log: Told[], what: Told["what"]): Told[] => log.filter((t) => t.what === what);

test("one button, one car: the nearest is sent, the others stay, and the button goes out when it is answered", () => {
  const w = world(4, 10, "calls", { gA: 0, gB: 3, gC: 6, gD: 9 }); ask(w, { lift: "gA", do: "call", stop: 5, way: 1 });
  for (const id of ["gA", "gB", "gC", "gD"]) assert.ok(w.called(id, 5, 1) && !w.called(id, 5, -1), "every plate of the group shows the up button lit, and only that one");
  const log = run(w, 8); assert.deepEqual(told(log, "leave").map((t) => t.lift), ["gC"], "only the car one floor away sets off"); assert.equal(told(log, "arrive")[0]!.way, 1);
  for (const id of ["gA", "gB", "gC", "gD"]) assert.ok(!w.called(id, 5, 1), "answered: out on every plate");
  // A second press while it stands there open keeps it; nobody else comes.
  ask(w, { lift: "gA", do: "call", stop: 5, way: 1 }); assert.equal(told(run(w, 6), "opening").length, 0);
  // A landing's one button (no way said) is the group's up button there, and its down at the top.
  ask(w, { lift: "gA", do: "call", stop: 9 }); assert.ok(w.called("gA", 9, -1) && !w.called("gA", 9, 1)); ask(w, { lift: "gA", do: "call", stop: 2 }); assert.ok(w.called("gB", 2, 1) && !w.called("gB", 2, -1)); run(w, 20); assert.ok(!w.called("gA", 9, -1) && !w.called("gA", 2, 1));
});
test("the lamp over a door is lit three to five seconds before its car, and says which way it will go", () => {
  const w = world(2, 12, "calls", { gA: 0, gB: 0 }); ask(w, { lift: "gA", do: "call", stop: 8, way: -1 }); ask(w, { lift: "gA", do: "call", stop: 4, way: 1 }); const log = run(w, 40);
  for (const a of told(log, "arrive")) { const s = told(log, "soon").find((t) => t.lift === a.lift && t.stop === a.stop && t.tick <= a.tick)!; assert.ok(s, `no lamp before ${a.lift} at ${a.stop}`); const before = (a.tick - s.tick) / RATE; assert.ok(before >= 3 && before <= 5, `lit ${before} s before`); assert.equal(s.way, a.way); }
  assert.equal(told(log, "arrive").find((t) => t.stop === 4)!.way, 1); assert.equal(told(log, "arrive").find((t) => t.stop === 8)!.way, -1);
});
test("a car going up does not stop for somebody going down, and takes them on its way back", () => {
  const w = world(1, 10); ask(w, { lift: "gA", do: "go", stop: 8 }); ask(w, { lift: "gA", do: "call", stop: 4, way: -1 }); ask(w, { lift: "gA", do: "call", stop: 3, way: 1 }); const log = run(w, 80);
  assert.deepEqual(told(log, "arrive").map((t) => `${t.stop}${t.way! > 0 ? "^" : t.way! < 0 ? "v" : ""}`), ["3^", "8v", "4v"]);
});
test("a car out of service is sent to nobody; the rest answer", () => {
  const w = world(3, 10, "calls", { gA: 5, gB: 0, gC: 9 }); ask(w, { lift: "gA", do: "out", on: true }); ask(w, { lift: "gB", do: "call", stop: 5, way: 1 }); const log = run(w, 30);
  assert.ok(!told(log, "opening").some((t) => t.lift === "gA")); assert.equal(told(log, "arrive").length, 1); assert.notEqual(told(log, "arrive")[0]!.lift, "gA");
  // Taken out with a landing already given to it, the landing goes to another.
  const v = world(2, 10, "calls", { gA: 0, gB: 9 }); ask(v, { lift: "gA", do: "call", stop: 2, way: 1 }); run(v, 1); ask(v, { lift: "gA", do: "out", on: true }); assert.equal(told(run(v, 40), "arrive").find((t) => t.stop === 2)!.lift, "gB");
});
test("cars with nothing to do go and wait apart by day, at the door in the morning, high in the evening", () => {
  const stand = (h: number): number[] => { const w = world(4, 20); w.hour("g", h); const log = run(w, 90); assert.equal(told(log, "opening").length, 0, "a car that comes to wait does not open"); return [...w.cars.values()].map((c) => c.stop).sort((a, b) => a - b); };
  assert.deepEqual(stand(12), [0, 5, 10, 15]); assert.deepEqual(stand(8), [0, 0, 0, 0]); const eve = stand(17.5); assert.ok(eve.every((s) => s >= 10) && new Set(eve).size === 4, `evening: ${eve}`);
});
test("two groups in one house do not answer each other", () => {
  const w = new LiftWorld([...cars(2, 10, "low"), ...cars(2, 10, "high")], RATE, {}, [{ id: "low" }, { id: "high" }]); ask(w, { lift: "lowA", do: "call", stop: 6, way: -1 }); const log = run(w, 30);
  assert.ok(told(log, "arrive").every((t) => t.lift.startsWith("low"))); assert.ok(!w.called("highA", 6, -1));
});
test("the floor chosen on the landing: the landing is told a car at once, and the car goes there with nobody pressing in it", () => {
  const w = world(4, 16, "floors", { gA: 0, gB: 5, gC: 10, gD: 15 }); ask(w, { lift: "gA", do: "floor", stop: 6, to: 12 }, "ann"); const sent = w.told.find((t) => t.what === "sent" && t.by === "ann")!; assert.equal(sent.lift, "gB"); assert.equal(sent.stop, 6);
  // Somebody else going the same way from the same landing is given the same car.
  ask(w, { lift: "gC", do: "floor", stop: 6, to: 9 }, "ben"); assert.equal(w.told.find((t) => t.what === "sent" && t.by === "ben")!.lift, "gB");
  const log = run(w, 60).filter((t) => t.lift === "gB"); assert.deepEqual(told(log, "arrive").map((t) => t.stop), [6, 9, 12]); assert.ok(!told(log, "press").length);
});

test("with a car out of service the others wait apart and then stay; a car on its way to wait that is wanted there lights its lamp", () => {
  const w = world(4, 16, "calls", { gA: 0, gB: 0, gC: 0, gD: 0 }); ask(w, { lift: "gB", do: "out", on: true }); run(w, 90); const at = ["gA", "gC", "gD"].map((id) => w.cars.get(id)!.stop); assert.deepEqual([...at].sort((a, b) => a - b), [0, 5, 11]); assert.equal(w.cars.get("gB")!.stop, 0);
  assert.equal(told(run(w, 120), "leave").length, 0, "nobody shuffles from one waiting place to another");
  // Back in service it goes to the place that is now a fourth car's; called to that floor on its way, it says so before it comes.
  ask(w, { lift: "gB", do: "out", on: false }); let asked = false; const log = run(w, 40, () => { const b = w.cars.get("gB")!; if (!asked && b.phase === "moving" && b.parking && b.plan.stops[b.to]!.y - b.y < 12) { asked = true; ask(w, { lift: "gA", do: "call", stop: b.to, way: 1 }); } });
  assert.ok(asked, "it set off to wait"); const soon = told(log, "soon").find((t) => t.lift === "gB"), came = told(log, "arrive").find((t) => t.lift === "gB"); assert.ok(soon && came && soon.tick < came.tick && soon.way === 1 && came.way === 1, "its lamp was lit before it came"); assert.equal(told(log, "park").filter((t) => t.lift === "gB").length, 0);
});

// ---- A thousand people.
interface Rider { id: number; at: number; from: number; to: number; state: "coming" | "waiting" | "riding" | "there"; car: string; own: string; pressed: number; boarded: number; arrived: number }
const rng = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
function people(count: number, floors: number, seconds: number, names: string[]): Rider[] {
  const r = rng(20261231), out: Rider[] = []; for (let i = 0; i < count; i++) { const kind = r(); let from = 0, to = 0; if (kind < 0.45) to = 1 + Math.floor(r() * (floors - 1)); else if (kind < 0.8) from = 1 + Math.floor(r() * (floors - 1)); else { from = 1 + Math.floor(r() * (floors - 1)); do to = 1 + Math.floor(r() * (floors - 1)); while (to === from); }
    out.push({ id: i, at: Math.floor(r() * seconds * RATE), from, to, state: "coming", car: "", own: names[Math.floor(r() * names.length)]!, pressed: -1, boarded: -1, arrived: -1 }); } return out.sort((a, b) => a.at - b.at || a.id - b.id);
}
/** Everybody presses, waits, boards a car that is going their way, and gets out. `kind`: "group" (up and down buttons), "floors" (chosen on the landing), "apart" (the same cars, each with its own button). */
function carry(kind: "group" | "floors" | "apart", count: number, n: number, floors: number, seconds: number): { mean: number; longest: number; ride: number; stops: number } {
  const plans = cars(n, floors, kind === "apart" ? undefined : "g"), w = new LiftWorld(plans, RATE, {}, kind === "apart" ? [] : [{ id: "g", kind: kind === "floors" ? "floors" : "calls", lobby: 0 }]), ids = plans.map((p) => p.id), all = people(count, floors, seconds, ids);
  const way = (r: Rider): 1 | -1 => (r.to > r.from ? 1 : -1), aboard = new Map<string, Rider[]>(ids.map((id) => [id, []])), went = new Map<string, number>(), lit = new Map<string, number>(), last = new Map<string, number>(ids.map((id) => [id, 0])); let waiting: Rider[] = [], next = 0, done = 0, stops = 0;
  const press = (r: Rider): void => { if (kind === "group") ask(w, { lift: ids[0]!, do: "call", stop: r.from, way: way(r) }, `r${r.id}`); else if (kind === "apart") ask(w, { lift: r.own, do: "call", stop: r.from }, `r${r.id}`); else { ask(w, { lift: ids[0]!, do: "floor", stop: r.from, to: r.to }, `r${r.id}`); r.car = [...w.told].reverse().find((t) => t.what === "sent" && t.by === `r${r.id}`)?.lift ?? ""; } };
  for (let tick = 0; done < count; tick++) {
    assert.ok(tick < (seconds + 3600) * RATE, `${kind}: ${count - done} of ${count} never arrived; one waits at ${waiting[0]?.from} for ${waiting[0]?.to}`);
    while (next < all.length && all[next]!.at <= tick) { const r = all[next++]!; r.state = "waiting"; r.pressed = tick; waiting.push(r); press(r); }
    w.step(); const heard = w.told; w.told = [];
    for (const t of heard) { if (t.what === "arrive") stops++; if (t.what !== "leave") continue; const c = w.cars.get(t.lift)!, was = went.get(t.lift) ?? 0;
      // It turns round only when nobody in it is still going the first way.
      if (was && c.way !== was) for (const r of aboard.get(t.lift)!) assert.ok((r.to - c.stop) * was <= 0, `${t.lift} turned at ${c.stop} with rider ${r.id} still going to ${r.to}`); went.set(t.lift, c.way); }
    for (const id of ids) { const c = w.cars.get(id)!, in_ = aboard.get(id)!;
      // Nobody is passed over: a car with room does not go by a landing whose button its way has been lit long enough for it to stop.
      if (kind === "group" && c.phase === "moving") { const y0 = last.get(id)!; for (let k = 0; k < floors; k++) { const y = k * RISE; if ((y0 - y) * c.way < 0.01 && (c.y - y) * c.way >= 0.01 && in_.length < 12) { const since = lit.get(`${k}:${c.way}`); assert.ok(since === undefined || tick - since < 4.5 * RATE, `${id} with ${in_.length} aboard passed floor ${k} going ${c.way}, its button lit ${since === undefined ? 0 : (tick - since) / RATE} s`); } } } last.set(id, c.y);
      if (c.phase !== "open") continue;
      for (let i = in_.length - 1; i >= 0; i--) if (in_[i]!.to === c.stop) { const r = in_[i]!; r.state = "there"; r.arrived = tick; in_.splice(i, 1); done++; }
      waiting = waiting.filter((r) => { if (r.from !== c.stop || in_.length >= 16) return true; if (kind !== "apart" && c.next !== 0 && c.next !== way(r)) return true; if (kind === "floors" && r.car !== id) return true;
        r.state = "riding"; r.boarded = tick; in_.push(r); if (kind !== "floors") ask(w, { lift: id, do: "go", stop: r.to }, `r${r.id}`); return false; });
      w.carry(id, in_.length);
    }
    if (kind === "group") for (let k = 0; k < floors; k++) for (const d of [1, -1]) { const key = `${k}:${d}`; if (w.called(ids[0]!, k, d)) { if (!lit.has(key)) lit.set(key, tick); } else lit.delete(key); }
    // Left behind by a full car, or by one that went the other way: they press again.
    if (tick % RATE === 0) for (const r of waiting) { if (kind === "group") { if (!w.called(ids[0]!, r.from, way(r)) && !ids.some((id) => { const c = w.cars.get(id)!; return c.stop === r.from && c.to < 0 && c.phase !== "shut" && c.phase !== "moving"; })) press(r); }
      else if (kind === "apart") { const c = w.cars.get(r.own)!; if (!c.call[r.from] && !(c.stop === r.from && c.phase !== "shut" && c.phase !== "moving")) press(r); }
      else { const c = w.cars.get(r.car); if (!c || (!c.pick[r.from]!.includes(r.to) && !(c.stop === r.from && c.phase !== "shut" && c.phase !== "moving"))) press(r); } }
  }
  const waits = all.map((r) => (r.boarded - r.pressed) / RATE), rides = all.map((r) => (r.arrived - r.pressed) / RATE); return { mean: waits.reduce((s, v) => s + v, 0) / count, longest: Math.max(...waits), ride: rides.reduce((s, v) => s + v, 0) / count, stops };
}
test("a thousand calls, six cars, twenty floors: everybody arrives, nobody is passed over, no car turns with somebody going on; and the group beats the same cars apart", () => {
  const group = carry("group", 1000, 6, 20, 3000), floors = carry("floors", 1000, 6, 20, 3000), apart = carry("apart", 1000, 6, 20, 3000), line = (name: string, r: typeof group): string => `#   ${name.padEnd(34)} wait ${r.mean.toFixed(1).padStart(5)} s on average, ${r.longest.toFixed(0).padStart(4)} s the longest; door to door ${r.ride.toFixed(1).padStart(5)} s; ${r.stops} stops made`;
  console.log(["# 1,000 people in 50 minutes, 6 cars of 16, 20 floors:", line("one group, up and down buttons", group), line("one group, floor chosen in the hall", floors), line("the same cars, each its own button", apart)].join("\n"));
  assert.ok(group.mean < apart.mean && group.longest < apart.longest, "linked, people wait less"); assert.ok(group.longest < 150 && floors.longest < 200);
});
