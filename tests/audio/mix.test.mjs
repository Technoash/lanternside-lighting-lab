import test from "node:test"; import assert from "node:assert/strict";
import { checkCues, checkMix, parseMix, upgrade } from "../../src/audio/model/check.js";
import { band, channel, defaultMix } from "../../src/audio/model/defaults.js";
import { Tree } from "../../src/audio/model/tree.js"; import { random } from "../../src/audio/model/math.js";
const of = (m, id) => m.channels.find((c) => c.id === id);

test("the usual mix passes its own check without a change or a note", () => { const m = defaultMix(), r = checkMix(structuredClone(m)); assert.deepEqual(r.notes, []); assert.deepEqual(r.value, m); });
test("it survives being written out and read back", () => assert.deepEqual(parseMix(JSON.stringify(defaultMix())).value, defaultMix()));
test("numbers that would hurt are held in range, and said", () => {
  const m = defaultMix(); of(m, "voice").level = 400; of(m, "cars").level = "loud"; m.limiter.ceiling = 30; const r = checkMix(m);
  assert.equal(of(r.value, "voice").level, 12); assert.equal(of(r.value, "cars").level, 0); assert.ok(r.value.limiter.ceiling < 0); assert.equal(r.notes.length, 3);
});
test("channels in a circle, lost or doubled all end under one master", () => {
  const r = checkMix({ channels: [channel("a", "A", { parent: "b" }), channel("b", "B", { parent: "a" }), channel("c", "C", { parent: "gone" }), channel("c", "C again")] }).value;
  assert.equal(r.channels.length, 4); assert.equal(new Tree(r.channels).order.length, 4); assert.equal(r.channels[0].id, "master");
});
test("a send only goes to an effect, and an effect sends nowhere", () => { const m = defaultMix(); of(m, "voice").sends = { cars: -3, reverb: -9 }; of(m, "reverb").sends = { reverb: 0 }; const v = checkMix(m).value; assert.deepEqual(of(v, "voice").sends, { reverb: -9 }); assert.deepEqual(of(v, "reverb").sends, {}); });
test("a channel cannot duck what holds it", () => { const m = defaultMix(); m.ducks = [{ by: "voice", of: "master", db: -9 }]; assert.deepEqual(checkMix(m).value.ducks, []); });
test("text that is no mix is refused, so the one playing stays", () => { for (const t of ["", "{", "[]", "42", '{"a":1}']) assert.equal(parseMix(t).value, null, t); });
test("old versions are brought up a step at a time, newer ones read as far as they go", () => {
  const notes = [], r = { note: (t) => notes.push(t) }, steps = { 1: (m) => ({ ...m, b: m.a }), 2: (m) => ({ ...m, c: m.b + 1 }) };
  assert.equal(upgrade({ version: 1, a: 4 }, r, 3, steps).c, 5); upgrade({ version: 9 }, r, 3, steps); assert.equal(notes.length, 1);
});
test("hidden names cannot get in", () => { const r = checkMix(JSON.parse('{"channels":[{"id":"__proto__"},{"id":"constructor"},{"id":"a","sends":{"__proto__":3}}],"trims":{"__proto__":9}}')).value; assert.deepEqual(r.channels.map((c) => c.id), ["master", "a"]); assert.equal({}.reverb, undefined); });
test("four hundred broken mixes all come out whole", () => {
  const rng = random(7), junk = [null, NaN, Infinity, -1e9, 1e9, "x", [], {}, true, [[1]], { id: "voice" }];
  const spoil = (v) => { if (rng() < 0.12) return junk[Math.floor(rng() * junk.length)]; if (Array.isArray(v)) return v.map(spoil); if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, spoil(x)])); return v; };
  const finite = (v, at) => { if (typeof v === "number") assert.ok(Number.isFinite(v), at); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) finite(x, `${at}.${k}`); };
  for (let i = 0; i < 400; i++) { const v = checkMix(spoil(defaultMix())).value; finite(v, "mix"); assert.equal(new Tree(v.channels).order.length, v.channels.length); assert.deepEqual(checkMix(structuredClone(v)).value, v); }
});
test("solo keeps what it holds, what holds it, and its reverb", () => {
  const m = defaultMix(); m.channels.push(channel("traffic", "Traffic", { parent: "cars", solo: true, sends: { reverb: -9 } })); assert.deepEqual([...new Tree(m.channels).heard()].sort(), ["cars", "master", "reverb", "traffic"]);
  const l = new Tree(m.channels).levels(); assert.equal(l.get("voice"), -80); assert.equal(l.get("cars"), -3);
});
test("cues: a bad one is left out, a curve is sorted, a single number is a range", () => {
  const { value, notes } = checkCues([{ id: "none" }, { id: "a", loud: 999, pitch: 2, layers: [{ sounds: ["x"], params: [{ from: "speed", to: "level", curve: [[5, 0], [0, -20]] }] }] }]);
  assert.equal(value.length, 1); assert.equal(value[0].loud, 140); assert.deepEqual(value[0].pitch, [2, 2]); assert.deepEqual(value[0].layers[0].params[0].curve[0], [0, -20]); assert.ok(notes.length >= 2);
});
test("a band keeps its kind", () => { const m = defaultMix(); of(m, "voice").eq = [band("notch", 500), { type: "wobble" }]; assert.deepEqual(of(checkMix(m).value, "voice").eq.map((b) => b.type), ["notch"]); });
