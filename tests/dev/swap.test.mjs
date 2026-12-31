// A plot made again comes into the running game: its walls, what is solid of it and its rays, while everything else goes on. The town's list is changed on its way in, as a generator would have changed it on the disk.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";

import { open } from "./open.mjs";

const world = process.env.LAB_WORLD ?? "lanternside", ask = (a) => window.lab.ask(a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const awake = setInterval(() => {}, 1000); /* The tiles are built in threads, which alone don't keep Node going. */ let lab, g, name, town = null, menu;
before(async () => {
  await open(world, { crowd: false }); lab = window.lab.lab; g = lab.game; await ask({ do: "run", seconds: 0.5 }); await lab.cost.ready();
  const real = globalThis.fetch; globalThis.fetch = window.fetch = async (u, o) => { const r = await real(u, o); if (!town || !/town\.json$/.test(String(u))) return r; const m = await r.json(); town(m); return { ok: true, status: 200, json: async () => m }; };
  name = [...g.town.tiles.values()].filter((t) => t.collision && t.spec.meshes.length > 6).sort((a, b) => b.triangles - a.triangles)[0].spec.name;
}, { timeout: 400000 });
after(() => clearInterval(awake) ?? setTimeout(() => process.exit(process.exitCode ?? 0), 50));
const half = (m) => { const t = m.tiles.find((x) => x.name === name); t.hash = "madeagain"; t.meshes = t.meshes.filter((_, i) => i % 2 === 0); };

test("nothing changed on the disk, nothing changes here", async () => { const r = await ask({ do: "swap" }); assert.ok(r.ok, r.says); assert.deepEqual([r.swapped, r.gone, r.waits], [[], [], []]); });
test("a plot with another file takes the place of the old one while the game goes on", async () => {
  const old = g.town.tiles.get(name), others = [...g.town.tiles].filter(([n]) => n !== name).map(([, t]) => t), steps = lab.clock.steps; town = half; const r = await ask({ do: "swap" }); assert.ok(r.ok, r.says); assert.deepEqual(r.swapped, [name]);
  const now = g.town.tiles.get(name); assert.notEqual(now, old); assert.ok(now.triangles < old.triangles, `${old.triangles} then ${now.triangles}`); assert.ok(now.collision); assert.equal(old.group.parent, null); assert.ok(others.every((t) => g.town.tiles.get(t.spec.name) === t)); const p = await ask({ do: "run", seconds: 1 }); assert.ok(p.ok); assert.equal(lab.clock.steps, steps + 60);
});
test("the counts and the places follow it", async () => { await lab.cost.ready(); const rows = lab.cost.count(true); assert.ok(rows.get("world").n.triangles > 0); assert.ok(lab.where.all.has(name)); assert.equal((await ask({ do: "swap" })).swapped.length, 0); });
test("what is only read at the start is named, not lost", async () => { town = (m) => { half(m); m.lamps.pop(); }; const r = await ask({ do: "swap" }); assert.deepEqual(r.waits, ["lamps"]); assert.match(r.says, /lamps/); });
test("a file that can't be read leaves the old plot standing", async () => { const old = g.town.tiles.get(name); town = (m) => { half(m); const t = m.tiles.find((x) => x.name === name); t.hash = "broken"; t.file = "nowhere.bin"; }; const r = await ask({ do: "swap" }); assert.equal(r.ok, false); assert.equal(g.town.tiles.get(name), old); town = half; assert.ok((await ask({ do: "swap" })).ok); });
test("the page makes a plot again with the server's help, and says what waits", async () => {
  menu = await window.labMenu(); const { root, kit } = menu, settle = async (n = 10) => { for (let i = 0; i < n; i++) { await wait(5); kit.live.turn(true); } }, until = async (f) => { for (let i = 0; i < 400 && !f(); i++) { await wait(20); kit.live.turn(true); } }, said = () => root.querySelector("main").textContent; let now = null; const asked = [];
  const rolls = { can: { rebuild: true, reroll: true, says: "" }, seeds: { [name]: 4 }, rolls: [{ plot: name, seed: 9, was: 4, when: "2026-12-31T01:00:00Z", took: 60, ok: true }, { plot: name, seed: 11, was: 4, when: "2026-12-31T00:00:00Z", took: 6, ok: false, says: "too wide for its lot" }] };
  const keeper = { rolls: async () => rolls, making: async () => now, stopMaking: async () => {}, rebuild: async (o) => { asked.push(o); now = { world, ...o, seed: 5, was: 4, ok: null, says: "", line: "planning", usual: 60, so_far: 30, ended: null }; await wait(150); town = (m) => { half(m); m.tiles.find((x) => x.name === name).hash = `n${asked.length}`; m.doors = [...(m.doors ?? []), {}]; }; now = { ...now, ok: true, ended: 1, so_far: 60 }; return now; } };
  if (kit.desk) Object.assign(kit.desk.keeper, keeper); else kit.desk = { keeper, hear: () => () => {}, all: [] }; lab.outside = { ...lab.outside, rebuild: keeper.rebuild, rolls: keeper.rolls };
  menu.toggle(); kit.store.set({ page: "plots" }); await settle(20); const row = [...root.querySelectorAll("main tr")].find((r) => r.querySelector("td")?.getAttribute("title") === name); if (!row) { assert.match(said(), /only ground/); return; }
  const press = (w) => [...root.querySelectorAll("main button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent).startsWith(w) && (w === "Bring" || row.contains(b))).click(); press("Reroll"); await settle(12); assert.match(said(), /You can go on playing/); await until(() => /is in, number 5/.test(said())); assert.deepEqual(asked, [{ plot: name, seed: "new" }]); assert.match(said(), /is in, number 5/); assert.match(said(), /only read as the lab starts: doors/);
  press("Earlier"); await settle(); assert.match(said(), /too wide for its lot/); press("Bring"); await until(() => asked.length > 1); assert.deepEqual(asked[1], { plot: name, seed: 9 });
});

