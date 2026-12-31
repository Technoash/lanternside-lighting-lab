// The run of a train as state (src/town/railrun.ts): where it stops however fast it is drawn, how far the hard brake takes,
// what its doors do, and that a machine told only the events has the same train as the one that made them.
import assert from "node:assert/strict"; import { test } from "node:test";
import { begin, brake, glideOf, leafAt, leg, Line, type Moved, placeOf, Rail, type RailEvent, type RailPlan, type RailState, type Sees, stopsIn, told, warns } from "../src/town/railrun.js";
const PLAN: RailPlan = { id: "t", pull: { speed: 60 / 3.6, up: 1, down: 1, ease: 0.8, hard: 1.3, bite: 1.5 }, stops: [{ name: "a", s: 60, side: 1 }, { name: "b", s: 540, side: -1 }], half: 30, doors: 6, times: { wait: 0.6, open: 1.6, dwell: 12, warn: 2, shut: 2, lock: 1 }, back: { wait: 2.5, tries: 2, long: 8 } };
const CLEAR: Sees = { inDoor: () => false, ahead: () => Infinity };
/** Ticks of a rate, or as uneven as a slow machine's; the same every time. */
const ticks = (rate: number): (() => number) => { let k = 7; return () => (rate ? 1 / rate : ((k = (k * 48271) % 2147483647), 0.004 + 0.12 * (k / 2147483647) ** 3)); };
const run = (rail: Rail, till: number, dt: () => number, sees: Sees | ((t: number) => Sees) = CLEAR, each?: (t: number) => void): void => { let t = 0; while (t < till) { t += dt(); rail.step(t, typeof sees === "function" ? sees(t) : sees); each?.(t); } };

test("a leg: as fast as it may and no faster, no jerk, and it ends where it should", () => {
  for (const far of [0.5, 12, 200, 480, 5000]) { const g = leg(far, PLAN.pull); assert.ok(Math.abs(g.far - far) < 1e-6, `${g.far} for ${far}`); let was = g.at(0); for (let t = 0; t <= g.long; t += 0.01) { const m = g.at(t); assert.ok(m.v <= PLAN.pull.speed + 1e-9 && m.v > -1e-6 && Math.abs(m.a) <= 1 + 1e-9 && m.s >= was.s - 1e-9); assert.ok(Math.abs(m.a - was.a) <= 0.8 * 0.01 + 1e-9, "the pull comes on evenly"); was = m; } }
});
test("at 20, 60 and 144 ticks a second and at uneven ones, it stands within 5 mm of each stop, and never moves with a door open", () => {
  const times: number[][] = []; for (const rate of [20, 60, 144, 0]) { const r = new Rail(PLAN), seen: number[] = []; let n = 0; r.on = (e) => { if (e.do === "arrive" || e.do === "go") seen.push(e.t); }; run(r, 400, ticks(rate), CLEAR, (t) => { const m = placeOf(PLAN, r.state, t), open = r.state.does === "stand" && r.state.leaves.some((l) => leafAt(PLAN, l, t) > 0); if (open) { n++; assert.equal(m.v, 0); assert.ok(Math.abs(m.s - PLAN.stops[r.state.stop]!.s) < 0.005); } }); assert.ok(n > 100 && seen.length > 8); times.push(seen); }
  for (const s of times) s.forEach((t, k) => k < times[0]!.length && assert.ok(Math.abs(t - times[0]![k]!) < 1e-6, "the ticks decide nothing"));
});
test("the hard brake from full speed, easing on and off, takes 114.1 m; the train looks further ahead than that", () => {
  const v = PLAN.pull.speed, g = brake(v, 0, PLAN.pull); let s = 0, w = v, a = 0; for (let t = 0; t < g.long; t += 1e-4) { const m = g.at(t + 5e-5); a = m.a; w += a * 1e-4; s += w * 1e-4; } console.log(`     hard brake: ${g.far.toFixed(2)} m in ${g.long.toFixed(2)} s; without easing ${((v * v) / 2.6).toFixed(2)} m`); assert.ok(Math.abs(s - g.far) < 0.02, `${s} added up, ${g.far} said`); assert.ok(Math.abs(g.far - 114.1) < 0.1 && Math.abs(w) < 0.01);
  // From any moment of a leg it ends at a stand, going forwards all the way.
  const l = leg(480, PLAN.pull); for (let t = 0.1; t < l.long; t += 0.37) { const m = l.at(t), b = brake(m.v, m.a, PLAN.pull), e = b.at(b.long - 1e-9); assert.ok(Math.abs(e.v) < 1e-4, `${t}: ends at ${e.v}`); for (let u = 0; u < b.long; u += 0.05) assert.ok(b.at(u).v > -1e-4); }
});
test("somebody on the track 150 m on: it stops short of them, waits until it is clear, and goes on to the same stop", () => {
  const r = new Rail(PLAN), did: string[] = []; r.on = (e) => did.push(e.do); let least = Infinity; run(r, 260, ticks(0), (t) => ({ inDoor: () => false, ahead: (way, nose) => { const gap = (400 - nose) * way; return t > 20 && t < 90 && gap > 0 ? gap : Infinity; } }), (t) => { if (t > 25 && t < 90) least = Math.min(least, 400 - 30 - placeOf(PLAN, r.state, t).s); });
  assert.ok(least > 5 && least < 30, `${least} m short`); assert.deepEqual(did.slice(0, 4), ["go", "brake", "go", "arrive"]);
});
test("a door that meets somebody goes back, and the train does not leave while they stand there", () => {
  for (const rate of [20, 144, 0]) { const r = new Rail(PLAN); let backs = 0, went = 0; r.on = (e) => { if (e.do === "back") { backs++; assert.equal(e.door, 2); } if (e.do === "go" && !went) went = e.t; }; run(r, 80, ticks(rate), (t) => ({ inDoor: (d) => d === 2 && t < 40, ahead: () => Infinity }), (t) => { if (t < 40) { assert.equal(r.state.does, "stand"); assert.ok(t < 3 || leafAt(PLAN, r.state.leaves[2]!, t) > 0.8, "it goes back as soon as it touches"); } }); assert.ok(backs >= 2, `${backs}`); assert.ok(went > 40 && went < 55, `left at ${went}`); }
});
test("it says so before its doors shut", () => { const s = begin(PLAN), shuts = s.leaves[0]!.shuts; assert.ok(!warns(PLAN, s, shuts - 2.1) && warns(PLAN, s, shuts - 1.9) && warns(PLAN, s, shuts + 1) && !warns(PLAN, s, shuts + 2.1)); });

/** An hour with everything in it: doors held, people on the track. */
const busy = (t: number): Sees => ({ inDoor: (d) => d === Math.floor(t / 30) % 6 && t % 70 < 22, ahead: (way, nose) => { const gap = (300 - nose) * way; return t % 260 > 190 && gap > 0 ? gap : Infinity; } });
test("two machines given the same events agree, at any rate, late, twice, or from a snapshot; and whoever is told nothing more follows the clock", () => {
  const one = new Rail(PLAN), sent: RailEvent[] = [], states: RailState[] = [one.state], marks: { t: number; n: number; m: Moved; doors: number[] }[] = []; one.on = (e) => { sent.push(e); states.push(one.state); };
  run(one, 1800, ticks(60), busy, (t) => { if (Math.floor(t * 60) % 7 === 0) marks.push({ t, n: one.state.n, m: placeOf(PLAN, one.state, t), doors: one.state.leaves.map((l) => leafAt(PLAN, l, t)) }); });
  const kinds = new Set(sent.map((e) => e.do)); assert.deepEqual([...kinds].sort(), ["arrive", "back", "brake", "go"], "all of it happened");
  const wire = sent.map((e) => JSON.parse(JSON.stringify(e)) as RailEvent), same = (s: RailState, from: number): void => { let checked = 0; for (const k of marks) { if (k.n < from) continue; while (s.n < k.n) { s = told(PLAN, s, wire[s.n]!); s = told(PLAN, s, wire[s.n - 1]!); /* Twice: nothing. */ } const m = placeOf(PLAN, s, k.t); assert.equal(m.s, k.m.s); assert.equal(m.v, k.m.v); assert.deepEqual(s.leaves.map((l) => leafAt(PLAN, l, k.t)), k.doors); checked++; } assert.ok(checked > 1000); };
  same(begin(PLAN), 0); for (const n of [3, Math.floor(states.length / 2)]) same(JSON.parse(JSON.stringify(states[n]!)) as RailState, n); assert.ok(JSON.stringify(states.at(-1)).length < 700, "small enough to send");
});
test("bends: what stands on two bogies keeps its length, and a place finds its way back on to the line", () => {
  const l = new Line({ x: 5, z: -8, yaw: 0.3 }, [{ long: 40 }, { long: 60, radius: 50 }, { long: 30 }, { long: 50, radius: -40 }, { long: 20 }]); assert.equal(l.long, 200); let was = l.at(0);
  for (let s = 0.5; s < 200; s += 0.5) { const p = l.at(s); assert.ok(Math.abs(Math.hypot(p.x - was.x, p.z - was.z) - 0.5) < 1e-4 && Math.abs(p.yaw - was.yaw) < 0.013, `${s}`); was = p; for (const off of [-1.2, 0, 1.2]) { const n = l.near(p.x + Math.cos(p.yaw) * off, p.z - Math.sin(p.yaw) * off); assert.ok(Math.abs(n.s - s) < 1e-6 && Math.abs(n.off - off) < 1e-6, `${s} ${off}: ${n.s} ${n.off}`); } const c = l.carried(s, 7); assert.ok(Math.hypot(c.x - p.x, c.z - p.z) < 0.7); }
});
test("what it still needs to stop is what it then takes", () => { const s = { ...begin(PLAN), does: "go" as const, to: 540, stop: 1 }; for (const t of [5, 15, 25]) { const m = placeOf(PLAN, s, t), b = { ...s, does: "brake" as const, t, ...m }; assert.ok(Math.abs(placeOf(PLAN, b, t + 60).s - m.s - stopsIn(PLAN, m)) < 1e-9); assert.ok(glideOf(PLAN, b)!.long > 0); } });
