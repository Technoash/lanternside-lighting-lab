// One bad frame is not the end of the game (app/steady.ts).
import assert from "node:assert/strict"; import { test } from "node:test"; import { Steady } from "../src/app/steady.js";
const bad = (x: number): never => { throw new Error(`the value ${x} is no good`); };
test("one that fails is told once, whatever number is in its message, and the parts after it are still done", () => {
  const said: unknown[] = [], s = new Steady((e) => said.push(e)); let drawn = 0;
  for (let i = 0; i < 100; i++) { s.part("the game", () => bad(i)); s.part("the picture", () => { drawn++; }); }
  assert.equal(drawn, 100); assert.equal(said.length, 1); assert.match((said[0] as Error).message, /value 0/); assert.match(s.failing, /^the game fails every frame \(100\): the value 99/);
});
test("another error is told as well, once is not every frame, and well again is well", () => {
  const said: unknown[] = [], s = new Steady((e) => said.push(e)); s.part("the sound", () => bad(1)); assert.equal(s.failing, ""); s.part("the sound", () => { throw new TypeError("another"); }); assert.equal(said.length, 2);
  for (let i = 0; i < 20; i++) s.part("the sound", () => bad(1)); assert.notEqual(s.failing, ""); assert.equal(said.length, 2); s.part("the sound", () => {}); assert.equal(s.failing, "");
});
test("what is thrown need not be an error, and thousands of different ones are not told for ever", () => {
  const said: unknown[] = [], s = new Steady((e) => said.push(e)); s.part("a", () => { throw "words"; }); assert.deepEqual(said, ["words"]); for (let i = 0; i < 500; i++) s.part("a", () => { throw `words ${i}`; }); assert.ok(said.length > 10 && said.length < 60); assert.ok(said.some((e) => /no more of them/.test(String(e))));
});
