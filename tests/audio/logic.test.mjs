import test from "node:test"; import assert from "node:assert/strict";
import { curveAt, random, toDb } from "../../src/audio/model/math.js"; import { cue, defaultMix, duck, layer, snapshot, spatial } from "../../src/audio/model/defaults.js";
import { applyParams, CueDeck, matches } from "../../src/audio/model/cues.js"; import { rank } from "../../src/audio/model/ranking.js"; import { Ducker } from "../../src/audio/model/ducking.js";
import { blend, SnapshotFader } from "../../src/audio/model/snapshots.js"; import { blockedDb, coneDb, distanceDb, evenGain, HdrWindow, hdrDb, placedBySize } from "../../src/audio/model/loudness.js";
import { bedGains, LAYOUTS, objectGains, ringGains, seenFrom } from "../../src/audio/model/place.js";
import { Governor } from "../../src/audio/model/governor.js"; import { testBank, testCues } from "../../src/audio/testSounds.js"; import { checkCues } from "../../src/audio/model/check.js"; import { FOOT } from "../../src/town/surfaces.js";
const near = (a, b, by = 0.01, m) => assert.ok(Math.abs(a - b) <= by, `${m ?? ""} ${a} is not ${b}`), power = (g) => g.reduce((s, x) => s + x * x, 0);

test("curves: straight between points, flat outside", () => { const c = [[0, -20], [10, 0], [20, 5]]; assert.deepEqual([-5, 0, 5, 15, 99].map((x) => curveAt(c, x)), [-20, -20, -10, 2.5, 5]); assert.equal(curveAt([], 3), 0); });
test("shuffle hears every one before any again, and never the same twice running", () => {
  const d = new CueDeck([cue("s", { layers: [layer({ sounds: ["a", "b", "c", "d"] })] })], random(3)), got = Array.from({ length: 400 }, (_, i) => d.plan("s", {}, i).layers[0].sound);
  for (let i = 1; i < got.length; i++) assert.notEqual(got[i], got[i - 1]); for (let i = 0; i < 400; i += 4) assert.equal(new Set(got.slice(i, i + 4)).size, 4);
});
test("random never repeats at once either, and order goes round", () => {
  const d = new CueDeck([cue("r", { layers: [layer({ sounds: ["a", "b", "c"], pick: "random" })] }), cue("o", { layers: [layer({ sounds: ["a", "b"], pick: "order" })] })], random(5)); let last = "";
  for (let i = 0; i < 200; i++) { const s = d.plan("r", {}, i).layers[0].sound; assert.notEqual(s, last); last = s; } assert.equal([0, 1, 2].map((i) => d.plan("o", {}, i).layers[0].sound).join(""), "aba");
});
test("layers are chosen by the game's values", () => {
  const d = new CueDeck([cue("step", { layers: [layer({ sounds: ["stone"], when: { surface: ["setts", "rock"] } }), layer({ sounds: ["grass"], when: { surface: ["grass"] } }), layer({ sounds: ["splash"], when: { wet: [0.4, 1] } })] })], random(1));
  const names = (v) => d.plan("step", v, 0)?.layers.map((l) => l.sound); assert.deepEqual(names({ surface: "setts", wet: 0.9 }), ["stone", "splash"]); assert.deepEqual(names({ surface: "grass", wet: 0 }), ["grass"]); assert.equal(names({ surface: "ice" }), undefined); assert.equal(matches({ toString: ["x"] }, {}), false);
});
test("a cooldown holds, and only counts what played", () => { const d = new CueDeck([cue("c", { cooldown: 1, layers: [layer({ sounds: ["a"] })] })], random(1)); assert.deepEqual([0, 0.5, 1.1].map((t) => Boolean(d.plan("c", {}, t))), [true, false, true]); });
test("ranges stay inside their ends; a value not given does nothing", () => {
  const d = new CueDeck([cue("p", { pitch: [-2, 2], level: [-3, 0], layers: [layer({ sounds: ["a"] })] })], random(9)); for (let i = 0; i < 200; i++) { const p = d.plan("p", {}, i); assert.ok(p.pitch >= -2 && p.pitch <= 2 && p.db >= -3 && p.db <= 0); }
  const params = [{ from: "speed", to: "pitch", curve: [[0, 0], [10, 12]] }, { from: "speed", to: "revs", curve: [[0, 800], [10, 4800]] }]; assert.deepEqual(applyParams(params, { speed: 5 }), { db: 0, told: 0, pitch: 6, lowpass: Infinity, set: { revs: 2800 } }); assert.equal(applyParams(params, {}).pitch, 0);
});

const lim = (over = {}) => ({ real: 3, fine: 1, floor: -60, priorityDb: 4, chain: (c) => (c === "traffic" ? ["traffic", "cars", "master"] : [c, "master"]), limit: () => 99, ...over }), v = (id, db, o = {}) => ({ id, channel: "town", db, priority: 0, real: false, fine: false, placed: true, ...o });
test("ranking: importance can beat loudness, the quiet are dropped, the best gets the fine filter", () => {
  const r = rank([v(1, -10), v(2, -30, { priority: 6 }), v(3, -12), v(4, -11), v(5, -70)], lim()); assert.equal(r.get(2).why, "playing"); assert.equal(r.get(3).why, "all full"); assert.equal(r.get(5).why, "too quiet"); assert.equal(r.get(2).fine, true); assert.equal([...r.values()].filter((x) => x.fine).length, 1);
});
test("ranking: what is playing holds on against an equal", () => { const r = rank([v(1, -10), v(2, -11, { real: true })], lim({ real: 1 })); assert.equal(r.get(2).why, "playing"); assert.equal(rank([v(1, -7), v(2, -11, { real: true })], lim({ real: 1 })).get(1).why, "playing"); });
test("ranking: a channel's limit counts what its children play", () => { const r = rank([v(1, -5, { channel: "traffic" }), v(2, -6, { channel: "cars" }), v(3, -7, { channel: "town" })], lim({ limit: (c) => (c === "cars" ? 1 : 99) })); assert.deepEqual([1, 2, 3].map((i) => r.get(i).why), ["playing", "channel full", "playing"]); });

test("ducking: 95% there in its attack, waits, then comes back in its release", () => {
  const d = new Ducker(), rule = { ...duck("voice", "cars", -10), attack: 0.1, hold: 0.3, release: 0.5 }; let on = -20; const run = (s) => { let r = 0; for (let t = 0; t < s - 1e-9; t += 0.005) r = d.step(0.005, [rule], () => on, () => 1).get("cars"); return r; };
  near(run(0.1), -9.5, 0.1); near(run(0.4), -10, 0.01); on = -90; near(run(0.29), -10, 0.01, "still held"); near(run(0.51), -0.5, 0.15); near(run(3), 0, 0.001);
});
test("ducking: two rules on one channel take the deeper, not both", () => { const d = new Ducker(); let r; for (let i = 0; i < 400; i++) r = d.step(0.01, [duck("voice", "cars", -6), duck("music", "cars", -9)], () => -10, () => 1); near(r.get("cars"), -9, 0.01); });

test("snapshots: added ones add, a covering one covers what is under it only", () => {
  const base = { window: 40, night: 0, clarity: 0.7 }, a = snapshot("a", "A", { priority: 1, channels: { town: { level: -4, lowpass: 5000 } } }), b = snapshot("b", "B", { priority: 2, channels: { town: { level: -3, lowpass: 9000 } }, master: { night: 1 } }), c = snapshot("c", "C", { priority: 9, mode: "replace", channels: { town: { level: -20 } } });
  const at = (...l) => blend(l.map(([snapshot, weight]) => ({ snapshot, weight })), base); near(at([a, 1], [b, 1]).channels.get("town").level, -7); near(at([a, 1], [b, 1]).channels.get("town").lowpass, 5000); near(at([b, 0.5]).master.night, 0.5); near(at([c, 1], [a, 1]).channels.get("town").level, -20); near(at([c, 0.5], [a, 1]).channels.get("town").level, -12);
});
test("snapshots: each on its own clock, and turning back never jumps", () => {
  const f = new SnapshotFader(), all = [snapshot("slow", "", { fadeIn: 2, fadeOut: 1 }), snapshot("fast", "", { fadeIn: 0.5 })]; f.set("slow", true); f.set("fast", true); let last = 0; for (let i = 0; i < 60; i++) f.step(0.01, all); near(f.weight("fast"), 1); near(f.weight("slow"), 0.216, 0.01);
  last = f.weight("slow"); f.set("slow", false); for (let i = 0; i < 60; i++) { f.step(0.01, all); assert.ok(Math.abs(f.weight("slow") - last) < 0.03); last = f.weight("slow"); } assert.equal(last, 0); f.step(0.01, []); assert.equal(f.weight("fast"), 0);
});

test("distance: 6 dB a doubling, silent at the end, drawn curves win", () => { const s = spatial({ near: 1, far: 100 }); near(distanceDb(0.2, s), 0); near(distanceDb(2, s), -6.02); near(distanceDb(16, s), -24.08); assert.ok(distanceDb(100, s) <= -120); let last = 0; for (let m = 0; m < 101; m++) { const d = distanceDb(m, s); assert.ok(d <= last + 1e-9); last = d; } assert.equal(distanceDb(5, spatial({ curve: [[0, 0], [10, -10]] })), -5); });
test("walls, cones and size", () => { near(blockedDb(1, 1), -18); near(blockedDb(1, 0.5), -9); const cone = { inner: 90, outer: 270, outerDb: -12 }; near(coneDb(1, cone), 0); near(coneDb(-1, cone), -12); near(placedBySize(2, 4), 0.5); assert.equal(placedBySize(3, 0), 1); });
test("loudness window: a siren pushes the rest down, then lets go", () => {
  const w = new HdrWindow(), hdr = { ...defaultMix().hdr, top: 75, window: 40 }; near(w.step(0.01, [{ loud: 60, age: 0 }], hdr), 75); near(hdrDb(60, 75, hdr).db, 0); near(w.step(0.01, [{ loud: 100, age: 0 }], hdr), 100); near(hdrDb(100, 100, hdr).db, -25); assert.equal(hdrDb(55, 100, hdr).out, true); near(w.step(1, [], hdr), 88); near(w.step(1, [{ loud: 100, age: 2 }], hdr), 94); near(w.step(9, [], hdr), 75);
  assert.ok(hdrDb(45, 75, { ...hdr, night: 1 }).db > 5 && hdrDb(80, 80, { ...hdr, night: 1 }).db < -7);
});
test("sounds are evened out without passing full scale", () => { const loud = Float32Array.from({ length: 48000 }, (_, i) => Math.sin(i / 10)), quiet = loud.map((x) => x / 50); near(toDb(0.7071 * evenGain([loud], 48000)), -12, 0.1); near(evenGain([quiet], 48000) / evenGain([loud], 48000), 50, 0.1); const click = new Float32Array(4800); click[0] = 0.5; assert.equal(evenGain([click], 48000), 2); assert.equal(evenGain([new Float32Array(9)], 48000), 1); });

test("directions: right is right, whichever way you face", () => {
  const up = { x: 0, y: 1, z: 0 }, at = { x: 5, y: 0, z: 5 }; const r = seenFrom({ at, forward: { x: 0, y: 0, z: -1 }, up }, { x: 8, y: 0, z: 5 }); near(r.x, 1); near(r.metres, 3); const f = seenFrom({ at, forward: { x: 1, y: 0, z: 0 }, up }, { x: 8, y: 0, z: 5 }); near(f.z, -1); near(f.x, 0);
  assert.equal(seenFrom({ at, forward: { x: 0, y: 0, z: 0 }, up }, at).z, -1); assert.ok(Number.isFinite(seenFrom({ at, forward: up, up }, { x: 1, y: 2, z: 3 }).x));
});
test("speakers: even power all the way round, only the two nearest, never the bass one", () => {
  for (const layout of Object.values(LAYOUTS)) for (let a = -180; a < 180; a += 3) { const g = ringGains(a, layout); near(power(g), 1, 1e-6); assert.ok(g.filter((x) => x > 1e-9).length <= 2); layout.forEach((s, i) => s === null && assert.equal(g[i], 0)); }
  near(ringGains(0, LAYOUTS["5.1"])[2], 1); near(ringGains(110, LAYOUTS["5.1"])[5], 1); const over = objectGains({ x: 0, y: 1, z: 0, metres: 1 }, 1, LAYOUTS["7.1"]); near(over[0], over[5]); near(power(over), 1, 1e-6);
});
test("beds: the same loudness whichever way you turn, and they stay put in the world", () => {
  for (const layout of Object.values(LAYOUTS)) for (const parts of [1, 2, 4]) for (let h = 0; h < 6.3; h += 0.4) near(bedGains(parts, h, layout).reduce((s, g) => s + power(g), 0), 1, 1e-6, `${parts} parts`);
  const ahead = bedGains(4, 0, LAYOUTS.stereo), behind = bedGains(4, Math.PI, LAYOUTS.stereo); ahead.forEach((g, i) => near(g[0], behind[i][1], 1e-6));
});
test("keeping up: one dropout is let go, two in a row cut cost, calm gives it back a step at a time", () => { const g = new Governor(); g.update(0, 3); assert.equal(g.update(1, 4).fine, 1); assert.equal(g.update(3, 5).fine, 0.5); assert.equal(g.update(5, 6).fine, 0); for (let t = 6; t < 24; t++) g.update(t, 6); assert.equal(g.step, 2); g.update(26, 6); assert.equal(g.step, 1); g.update(27, 6); assert.equal(g.step, 1); });
test("the test cues are sound: nothing to mend, every sound there, a step on every surface", () => { const { value, notes } = checkCues(testCues()); assert.deepEqual(notes, []); assert.deepEqual(value, testCues()); const have = new Set(testBank().names()); for (const c of value) for (const l of c.layers) for (const s of l.sounds) assert.ok(have.has(s), s); const d = new CueDeck(value, random(1)); FOOT.forEach((surface, i) => assert.ok(d.plan("test-step", { surface }, i), surface)); });
