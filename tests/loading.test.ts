// The loading layer: blocks cut and drawn in runs, the lists written and read, and what is chosen moment by moment.
import assert from "node:assert/strict"; import { test } from "node:test";
import { blockAt, cut } from "../src/town/blocks.js"; import { read, squeeze, unsqueeze, write, type Listed } from "../src/town/lists.js"; import { CHANGES, Chooser, runsOf, STAYS } from "../src/town/loading.js"; import type { Part } from "../src/town/types.js";
test("cut keeps every triangle, and the runs of all blocks are the whole list", () => {
  const vertices = new Uint8Array(16 * 12), u = new Uint16Array(vertices.buffer), at = [[0, 0], [60000, 0], [0, 60000], [100, 100], [200, 100], [100, 200], [40000, 40000], [40100, 40000], [40000, 40100], [300, 300], [400, 300], [300, 400]];
  at.forEach(([x, z], v) => { u[v * 8] = x!; u[v * 8 + 2] = z!; }); const p: Part = { mat: "brick", layer: "shell", vertices, index: Uint32Array.from({ length: 12 }, (_, i) => i) };
  const c = cut(p, { min: [0, 0, 0], size: [20, 3, 20] }); assert.deepEqual([...p.index].sort((a, b) => a - b), Array.from({ length: 12 }, (_, i) => i)); assert.equal(c.plain, 3);
  assert.deepEqual(runsOf(c, () => true, 0), [[0, 12]]); assert.deepEqual(runsOf(c, () => false, 0), [[0, 3]]); assert.equal(runsOf(c, (i) => c.blocks[i] === blockAt(0, 0, 0), 0).reduce((n, r) => n + r[1], 0), 9);
});
test("the lists read back as written, squeezed too", async () => {
  const l: Listed = { tile: Uint16Array.of(0, 1, 1), block: Float64Array.of(5e11, 5e11 + 3, 7), prop: Uint32Array.of(2, 9000), cells: Int32Array.of(-3, 0, 4, -2, 0, 4, -2, 1, 4), start: Uint32Array.of(0, 3, 5, 5), things: Uint32Array.of(0, 1, 4, 1, 3) };
  assert.deepEqual(read(await unsqueeze(await squeeze(write(l)))), l);
});
test("what is in sight now comes at once, what is ahead a few at a time, and things leave late", () => {
  const c = new Chooser(), ahead = Array.from({ length: 300 }, (_, i) => 1000 + i); c.update(0, 0, 0, 0, [1], []); c.update(0.05, 0, 0, 0, [1, 2, 3], ahead); assert.equal(c.size, 3 + CHANGES); assert.ok(c.has(2) && c.has(1000));
  c.update(1, 0, 0, 0, [1], []); assert.ok(c.has(2)); c.update(STAYS + 2, 0, 0, 0, [1], []); assert.ok(c.size < 3 + CHANGES);
  c.update(STAYS + 3, 500, 0, 0, [7], ahead); assert.equal(c.size, 301, "a jump does it all at once");
});
