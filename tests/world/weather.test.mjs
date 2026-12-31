// Each weather button sets the weather and reports no error. (The panel once looked for an effect of the same name after every press.)
import test from "node:test"; import assert from "node:assert/strict"; import { away, play, world } from "./world.mjs";
if (!away()) {
  const { G, run, act } = await play(), said = [], real = globalThis.console.error; globalThis.console.error = (...a) => { said.push(a.map((x) => x?.message ?? String(x)).join(" ")); }; const late = (e) => said.push(String(e?.message ?? e)); process.on("uncaughtException", late); const got = [];
  for (const choice of ["wet", "Light rain", "Heavy rain", "dry"]) { try { await act("controls.weather.press", { choice }); await run(0.2); got.push([choice, G.weather]); } catch (e) { got.push([choice, `refused: ${e.message.slice(0, 160)}`]); } } globalThis.console.error = real; process.off("uncaughtException", late);
  test(`${world}: the weather is as pressed`, () => { for (const [c, w] of got) { assert.ok(!/refused/.test(w), w); if (/^(wet|dry)$/.test(c)) assert.equal(w, c); } }); test(`${world}: no press reports an error`, () => assert.deepEqual(said, []));
}
