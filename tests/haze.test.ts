// The haze: about half of what it once always was on a clear day, a little different by the day and the hour, thicker in
// mist, under grey skies and in rain, never thicker than it was, and never a step that an eye could see.
// `node --experimental-strip-types --test tests/haze.test.ts`; `TABLE=1` prints how much contrast is kept, before and after.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Haze, hazeAt, mistOf, NEAR, type Weather } from "../src/engine/time/haze.ts";

const clearSky: Weather = { cover: 0.46, rain: 0, wind: 1.6 }, grey: Weather = { cover: 1.3, rain: 0, wind: 1.6 }, pouring: Weather = { cover: 1.6, rain: 1, wind: 6 }, still: Weather = { cover: 0.2, rain: 0, wind: 0 };
const DAYS = 400, hours = Array.from({ length: 24 * 12 }, (_, i) => i / 12);
/** What is left of the contrast of a thing `m` metres off along a street, as `airLeft` has it (light.wgsl.ts), green. */
const kept = (haze: number, m: number): number => Math.exp(-(0.000151 * haze + 0.000014) * m);

test("a clear afternoon has less than half the haze there was, on every day", () => {
  for (let d = 0; d < DAYS; d++) for (const h of [11, 13.5, 16]) { const k = hazeAt(d, h, clearSky); assert.ok(k < 0.5 && k >= 0.3, `day ${d} at ${h}: ${k}`); }
});
test("it is never thicker than it once was, nor gone", () => {
  for (let d = 0; d < DAYS; d++) for (const h of hours) for (const w of [clearSky, grey, pouring, still]) { const k = hazeAt(d, h, w); assert.ok(k <= 1 && k >= 0.3, `day ${d} at ${h}: ${k}`); }
});
test("grey skies and rain thicken it, and more rain more", () => {
  for (let d = 0; d < 40; d++) for (const h of [3, 9, 14, 20]) {
    const dry = hazeAt(d, h, clearSky), over = hazeAt(d, h, grey), light = hazeAt(d, h, { ...grey, rain: 0.3 }), heavy = hazeAt(d, h, { ...grey, rain: 1 });
    assert.ok(over > dry + 0.1 && light > over + 0.1 && heavy > light, `day ${d} at ${h}: ${dry} ${over} ${light} ${heavy}`);
  }
});
test("still mornings are mistier than the afternoon, some days far more than others, and wind clears it", () => {
  let most = 0, least = 1;
  for (let d = 0; d < DAYS; d++) { const m = hazeAt(d, 7, still) - hazeAt(d, 14, still); most = Math.max(most, m); least = Math.min(least, m); assert.ok(m > 0, `day ${d}`); assert.ok(hazeAt(d, 7, { ...still, wind: 6 }) < hazeAt(d, 7, still)); assert.ok(mistOf(d) >= 0.05 && mistOf(d) <= 1); }
  assert.ok(most > 0.4 && least < 0.25, `${least} to ${most}`);
});
test("the same day, hour and weather give the same air, and days differ", () => {
  const seen = new Set<number>(); for (let d = 0; d < 50; d++) { assert.equal(hazeAt(d, 8.25, clearSky), hazeAt(d, 8.25, { ...clearSky })); seen.add(hazeAt(d, 8.25, clearSky)); } assert.ok(seen.size > 40);
});
test("it runs on without a step through the hours and from one day into the next", () => {
  const minute = 1 / 60; let worst = 0;
  for (let d = 0; d < DAYS; d++) for (const w of [clearSky, still]) {
    for (let h = 0; h < 24; h += minute) worst = Math.max(worst, Math.abs(hazeAt(d, h + minute, w) - hazeAt(d, h, w)));
    assert.ok(Math.abs(hazeAt(d, 24, w) - hazeAt(d + 1, 0, w)) < 1e-9, `midnight after day ${d}`);
  }
  // The mistiest morning lifting is the fastest it ever goes. With the clock let run an hour a second, the fastest there is, a frame at 20 a second is three minutes of it.
  assert.ok(worst < 0.006, `${worst} in a minute`); assert.ok(Math.abs(kept(0.5 + 3 * worst, 2000) - kept(0.5, 2000)) < 0.005);
});
test("weather that changes at once changes the air slowly, at any frame rate", () => {
  for (const fps of [20, 60, 144]) {
    const z = new Haze(); z.step(0, 14, clearSky); const from = z.now; let was = from, worst = 0;
    for (let i = 0; i < 90 * fps; i++) { z.step(1 / fps, 14, pouring); worst = Math.max(worst, Math.abs(z.now - was) * fps); was = z.now; }
    assert.ok(worst < 0.08, `${worst} a second at ${fps}`); assert.ok(Math.abs(kept(from + worst / 20, 2000) - kept(from, 2000)) < 0.001, "a frame's change is under a thousandth at two kilometres");
    assert.ok(Math.abs(z.now - hazeAt(0, 14, pouring)) < 0.01, "and gets there");
  }
  const a = new Haze(), b = new Haze(); a.step(0, 14, clearSky); b.step(0, 14, clearSky); for (let i = 0; i < 600; i++) a.step(1 / 20, 14, pouring); for (let i = 0; i < 1800; i++) b.step(1 / 60, 14, pouring);
  assert.ok(Math.abs(a.now - b.now) < 1e-6, "the same after the same seconds, however many frames they were");
});
test("somebody put down elsewhere has that weather's air at once", () => { const z = new Haze(); z.step(0, 14, clearSky); z.step(1, 14, clearSky); z.cut(); z.step(0.05, 14, pouring); assert.equal(z.now, hazeAt(0, 14, pouring)); });
test("the clock running past midnight is the next day, and back is the day before", () => {
  const z = new Haze(); z.step(0, 23.9, clearSky); z.step(0.05, 0.02, clearSky); assert.equal(z.day, 1); z.step(0.05, 23.99, clearSky); assert.equal(z.day, 0); z.step(0.05, 9, clearSky); assert.equal(z.day, 0);
});
test("held, it stays where it is put", () => { const z = new Haze(); z.varies = false; z.held = 0.8; z.step(1, 7, pouring); assert.equal(z.now, 0.8); z.step(1, 15, clearSky); assert.equal(z.now, 0.8); });
test("the lit air close by goes by the same number, thinned less at night, and is none with no strength", () => {
  const z = new Haze(); z.varies = false; z.held = 0.4; z.step(0, 14, clearSky);
  assert.ok(Math.abs(z.near(1, 1, 0) - NEAR * 0.4) < 1e-12); assert.ok(Math.abs(z.near(1, 1, 1) - NEAR * 0.75) < 1e-12); assert.equal(z.near(0, 1, 1), 0); assert.ok(z.near(1, 2, 0) > z.near(1, 1, 0));
  z.held = 1; z.step(0, 14, clearSky); assert.ok(Math.abs(z.near(1, 1, 0) - NEAR) < 1e-12, "and at 1 is what it was");
});
if (process.env.TABLE) {
  const mean = (h: number, w: Weather): number => { let s = 0; for (let d = 0; d < DAYS; d++) s += hazeAt(d, h, w); return s / DAYS; }, pc = (x: number): string => `${Math.round(100 * x)}%`;
  const rows: [string, number][] = [["before, any hour and weather", 1], ["clear, 14:00", mean(14, clearSky)], ["clear, 07:00", mean(7, clearSky)], ["clear night, 22:00", mean(22, clearSky)], ["still and misty, 07:00", mean(7, still)], ["grey, 14:00", mean(14, grey)], ["light rain, 14:00", mean(14, { ...grey, rain: 0.3 })], ["heavy rain, 14:00", mean(14, pouring)]];
  console.log("| When | Haze | Kept at 500 m | 1 km | 2 km | 4 km |\n|---|---|---|---|---|---|"); for (const [n, k] of rows) console.log(`| ${n} | ${k.toFixed(2)} | ${[500, 1000, 2000, 4000].map((m) => pc(kept(k, m))).join(" | ")} |`);
}
