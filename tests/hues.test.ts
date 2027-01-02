// A lamp's own colour: the table, the fittings in a tile's loader, and the sample town's.
import assert from "node:assert/strict"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { test } from "node:test";
import { HUES, hueOf, lampOf, LAMPS } from "../src/engine/lighting/lamps.js"; import { paint, repaint } from "../src/town/roomlamps.js";
const q = { min: [0, 0, 0], size: [10, 10, 10] };
/** One corner of a fitting at a place, its kind the byte `kind`, with rubbish where its hue goes. */
const corner = (x: number, kind: number): Uint8Array => { const v = new Uint8Array(16), u = new Uint16Array(v.buffer); u[0] = (x / 10) * 65535; v[10] = kind; v[11] = 99; return v; };
test("no hue and an unknown one are 0, and the table fits the byte and the class's spare bits", () => { assert.equal(hueOf(undefined), 0); assert.equal(hueOf("mauve"), 0); assert.equal(hueOf(HUES[0]![0]), 1); assert.ok(HUES.length < 256); });
test("neon is a lamp kind of its own", () => assert.equal(lampOf(LAMPS.neon.code / 255), "neon"));
test("a fitting takes the hue of the nearest lamp of its kind, and none where there is none", () => {
  const near = { mat: "glow", vertices: corner(1, 128) }, other = { mat: "glow", vertices: corner(1, 76) }, far = { mat: "glow", vertices: corner(9, 128) };
  paint([near, other, far], q, [[1.2, 0, 0, 128, 3], [2, 0, 0, 128, 5]]); assert.deepEqual([near, other, far].map((p) => p.vertices[11]), [3, 0, 0]);
  repaint([other], 7); assert.equal(other.vertices[11], 7);
});
test("the sample town's hues are those the tool gives, every time", () => { const file = path.join(os.tmpdir(), `hues-${process.pid}.json`), had = fs.readFileSync("public/town/town.json", "utf8"); fs.writeFileSync(file, had); execFileSync("node", ["tools/hues.mjs", file]); assert.equal(fs.readFileSync(file, "utf8"), had); fs.rmSync(file); assert.ok((JSON.parse(had) as { lamps: { hue?: string }[] }).lamps.every((l) => !l.hue || hueOf(l.hue))); });
