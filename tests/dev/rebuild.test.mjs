// Making a plot again: that only this computer's own settings say how, that a refusal leaves everything as it was, and that a number tried before can be had back. The generator here is a small stand-in.
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { before, test } from "node:test";
import { Files } from "../../tools/lab/files.mjs";
import { place, Rebuild } from "../../tools/lab/rebuild.mjs";
import { handler } from "../../tools/lab/server.mjs";

const GENERATOR = `
import fs from "node:fs";
const a = process.argv.slice(2), of = (k) => a[a.indexOf(k) + 1], lab = of("--lab"), plot = of("--plot"), lots = JSON.parse(fs.readFileSync("lots.json", "utf8")).lots, lot = lots.find((l) => l.id === plot);
console.log("planning " + plot);
const f = lab + "/public/toy/town.json", town = JSON.parse(fs.readFileSync(f, "utf8")), t = town.tiles.find((x) => x.name === plot);
t.hash = "s" + lot.seed; fs.writeFileSync(f, JSON.stringify(town));
const p = lab + "/public/toy/places.json", places = JSON.parse(fs.readFileSync(p, "utf8"));
for (const l of places.lots) if (l.id !== plot) for (const r of l.spaces) { delete r.y0; delete r.y1; }
fs.writeFileSync(p, JSON.stringify(places));
if (lot.seed === 13) { console.error("Error: a hall of 50 by 72 m on a lot of 47 by 71"); process.exit(1); }
if (lot.seed === 99) setTimeout(() => {}, 60000); else console.log("done");
`;
let root, town, again;
const lots = () => fs.readFileSync(path.join(town, "lots.json"), "utf8"), list = (n) => fs.readFileSync(path.join(root, "public/toy", n), "utf8");
before(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "lab-")); town = fs.mkdtempSync(path.join(os.tmpdir(), "town-"));
  fs.mkdirSync(path.join(root, "public/toy"), { recursive: true }); fs.mkdirSync(path.join(root, "lab"));
  fs.writeFileSync(path.join(root, "public/toy/town.json"), JSON.stringify({ tiles: [{ name: "lot_a", hash: "1" }, { name: "lot_b", hash: "2" }] }));
  fs.writeFileSync(path.join(root, "public/toy/places.json"), JSON.stringify({ lots: ["lot_a", "lot_b"].map((id) => ({ id, spaces: [{ id: "G.hall", y0: 0, y1: 3 }] })) }));
  fs.writeFileSync(path.join(town, "make.mjs"), GENERATOR);
  fs.writeFileSync(path.join(town, "lots.json"), '{\n  "lots": [\n    { "id": "lot_a", "seed": 4,   "note": "keep \\"this\\", [as] {it} is" },\n    { "id": "lot_b", "seed": 5 }\n  ]\n}\n');
  again = new Rebuild(root);
});
const settle = (s) => fs.writeFileSync(path.join(root, "lab/rebuild.json"), JSON.stringify({ toy: { in: town, run: [process.execPath, "make.mjs", "--lab", "{lab}", "--plot", "{plot}"], roll: { file: "lots.json", at: "lots.{plot}.seed" }, ...s } }));

test("without settings on this computer nothing is run, and it says what is missing", async () => {
  await assert.rejects(again.make({ world: "toy", plot: "lot_a" }), /lab\/rebuild\.json/);
  assert.equal(again.can("toy").rebuild, false);
});
test("a value is found in a JSON text by its steps, and nothing else moves", () => {
  const t = '{"a": [1, {"id":"x", "s": "}]", "n": { "seed": 12 }}], "b": -3.5e2}', at = place(t, ["a", "x", "n", "seed"]);
  assert.equal(t.slice(at.from, at.to), "12"); const b = place(t, ["b"]); assert.equal(t.slice(b.from, b.to), "-3.5e2"); assert.equal(place(t, ["a", "y"]), null); const c = place(t, ["a", "0"]); assert.equal(t.slice(c.from, c.to), "1");
});
test("a plot is made again with the number it has", async () => {
  settle(); const r = await again.make({ world: "toy", plot: "lot_a" });
  assert.ok(r.ok, r.says); assert.equal(r.seed, 4); assert.deepEqual(r.changed, ["lot_a"]); assert.equal(r.line, "done");
});
test("rooms of the other plots keep their heights when the generator drops them", () => {
  assert.equal(again.now.mended, 1); assert.deepEqual(JSON.parse(list("places.json")).lots[1].spaces[0], { id: "G.hall", y0: 0, y1: 3 });
});
test("another number is written where the settings say, with every other letter as it was", async () => {
  const was = lots(), r = await again.make({ world: "toy", plot: "lot_a", seed: 71 });
  assert.ok(r.ok); assert.equal(r.was, 4); assert.equal(lots(), was.replace('"seed": 4,', '"seed": 71,')); assert.equal(again.seed("toy", "lot_a"), 71);
});
test("a refused roll says why, and leaves the number and the town's list as they were", async () => {
  const was = [lots(), list("town.json"), list("places.json")], r = await again.make({ world: "toy", plot: "lot_a", seed: 13 });
  assert.equal(r.ok, false); assert.equal(r.says, "a hall of 50 by 72 m on a lot of 47 by 71"); assert.deepEqual([lots(), list("town.json"), list("places.json")], was);
});
test("a roll of the dice has its number kept, and an earlier one can be had back", async () => {
  const r = await again.make({ world: "toy", plot: "lot_a", seed: "new" }); assert.ok(Number.isSafeInteger(r.seed));
  const l = again.rolls("toy", "lot_a"); assert.equal(l[0].seed, r.seed); assert.equal(l[1].ok, false); assert.equal(l[1].seed, 13); assert.equal(l[2].seed, 71);
  assert.ok((await again.make({ world: "toy", plot: "lot_a", seed: 71 })).ok); assert.equal(JSON.parse(list("town.json")).tiles[0].hash, "s71");
});
test("one at a time, and one under way can be stopped", async () => {
  const was = lots(), p = again.make({ world: "toy", plot: "lot_b", seed: 99 }); await assert.rejects(again.make({ world: "toy", plot: "lot_a" }), /one at a time/);
  await new Promise((r) => setTimeout(r, 400)); assert.equal(again.state().ok, null); again.stop(); const r = await p; assert.equal(r.ok, false); assert.match(r.says, /stopped/); assert.equal(lots(), was);
});
test("names that aren't plots, and words that aren't numbers, never reach the command", async () => {
  for (const plot of ["lot_c", "--lab", "lot_a;ls", "../lot_a", "$(ls)", "", "lot_a lot_b", 7]) await assert.rejects(again.make({ world: "toy", plot }), /no plot/, String(plot));
  for (const seed of [-1, 1.5, NaN, "7; ls", 1e30]) await assert.rejects(again.make({ world: "toy", plot: "lot_a", seed }), /whole/, String(seed));
  for (const world of ["../toy", "", "__proto__", "constructor"]) await assert.rejects(again.make({ world, plot: "lot_a" }));
});
test("a page may say which plot and number, never the command", async () => {
  const KEY = "k".repeat(48), h = handler(new Files(root), KEY, again), server = http.createServer((q, r) => { q.url = q.url.replace(/^\/__lab/, ""); void h(q, r); }); await new Promise((r) => server.listen(0, "127.0.0.1", r)); const { port } = server.address();
  const ask = (method, what, body, more = {}) => new Promise((ok, no) => { const q = http.request({ host: "127.0.0.1", port, method, path: `/__lab/${what}`, headers: { host: `localhost:${port}`, "sec-fetch-site": "same-origin", "x-lab-key": KEY, ...more } }, (r) => { let s = ""; r.on("data", (c) => (s += c)); r.on("end", () => ok({ code: r.statusCode, j: JSON.parse(s) })); }); q.on("error", no); q.end(body && JSON.stringify(body)); });
  try {
    assert.equal((await ask("POST", "rebuild", { world: "toy", plot: "lot_a" }, { "x-lab-key": "wrong" })).code, 403);
    const flag = path.join(root, "ran"); await ask("POST", "rebuild", { world: "toy", plot: "lot_a", run: ["touch", flag], in: root, roll: { file: flag, at: "x" } }); let s; do { await new Promise((r) => setTimeout(r, 50)); s = (await ask("GET", "rebuild")).j.now; } while (!s.ended);
    assert.ok(s.ok); assert.ok(!fs.existsSync(flag)); const l = (await ask("GET", "rolls?world=toy")).j; assert.deepEqual(l.can, { rebuild: true, reroll: true, says: "" }); assert.equal(l.seeds.lot_a, 71); assert.equal((await ask("POST", "rebuild", { world: "toy", plot: "nowhere" })).code, 400);
  } finally { server.close(); }
});
