// Places and values that are no number, turned away where they enter and told once with who sent them.
import test from "node:test"; import assert from "node:assert/strict";
import { cue, defaultMix, layer } from "../../src/audio/model/defaults.js"; import { forget, isPlace, refused, saneValues } from "../../src/audio/model/sane.js"; import { hear, makeVoice } from "../../src/audio/voice.js";
import { AudioEngine } from "../../src/audio/engine.js";
const heard = (f) => { const was = console.error, said = []; console.error = (...a) => said.push(a.join(" ")); try { f(); } finally { console.error = was; } return said; };
const listener = { at: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } }, open = { path: (_i, a, _s, b) => ({ blocked: 0, metres: Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), via: null }) }, mix = defaultMix(), thing = cue("engine", { place: "object", channel: mix.channels[0].id, layers: [layer({ sounds: ["x"] })] });
const voice = (follow, at) => makeVoice(1, { cue: thing, db: 0, pitch: 0, layers: [] }, mix.channels[0], () => 1, {}, at, follow, undefined), numbers = (v) => [v.lost, v.wall, v.seen.x, v.seen.y, v.seen.z, v.seen.metres, v.placed, v.extra, v.blocked ?? 0].every(Number.isFinite), run = (v, by = open) => hear(v, listener, by, 1 / 60, 0, 0);

test("told once for each thing, with the place it came from; good values are kept as they are", () => {
  forget(); const good = { speed: 1, surface: "setts" }, said = heard(() => { assert.equal(saneValues("step", good), good); for (let i = 0; i < 5; i++) assert.deepEqual(saneValues("step", { speed: NaN, surface: "setts" }), { surface: "setts" }); refused("another"); });
  assert.equal(said.length, 2); assert.match(said[0], /step: the value speed is no number/); assert.match(said[0], /sane\.test\.mjs/); assert.equal(isPlace({ x: 0, y: Infinity, z: 0 }), false);
});
test("what a sound follows is lost: it stays where that was, and goes on with it when it is back", () => {
  forget(); const at = { x: 3, y: 0, z: 0 }, v = voice(at); run(v); const x = v.seen.x; at.x = NaN; const said = heard(() => { for (let i = 0; i < 9; i++) run(v); }); assert.ok(numbers(v)); assert.equal(v.seen.x, x); assert.equal(said.length, 1); assert.match(said[0], /engine: what it follows/); assert.match(said[0], /sane\.test\.mjs/); at.x = -3; run(v); assert.ok(v.seen.x < -0.9);
});
test("it was never anywhere: not heard, and heard once it is somewhere", () => { forget(); const at = { x: NaN, y: 0, z: 0 }, v = voice(at); heard(() => run(v)); assert.ok(numbers(v)); assert.equal(v.lost, -80); at.x = 2; run(v); assert.ok(v.lost > -40); });
test("walls that answer with no number are as no walls, and nothing of it stays", () => { forget(); const v = voice(null, { x: 3, y: 0, z: 0 }); heard(() => run(v, { path: () => ({ blocked: NaN, metres: NaN, via: null }) })); assert.ok(numbers(v)); run(v); assert.ok(numbers(v)); });
test("the engine's own doors: the listener, a cue, a move and a value", () => {
  forget(); const E = AudioEngine.prototype, was = {}, me = { listener: was, globals: {}, revision: 0, deck: { get: () => thing }, context: {}, voices: [] }, nowhere = { x: NaN, y: 0, z: 0 };
  const said = heard(() => { E.listen.call(me, { ...listener, at: nowhere }); assert.equal(me.listener, was); assert.equal(E.cue.call(me, "engine", { at: nowhere }), null); E.value.call(me, "rain", NaN); assert.deepEqual(me.globals, {}); }); assert.equal(said.length, 3); E.listen.call(me, listener); assert.equal(me.listener, listener);
});
