// What costs performance, by place: that the sums are what would be drawn, that they add up, and that the page and its pin show them.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import * as THREE from "three";
import { open } from "./open.mjs";

let menu, root, kit, cost, g;
const world = process.env.LAB_WORLD ?? "lanternside";
const ask = (a) => window.lab.ask(a), $ = (q) => root.querySelector(q), $$ = (q) => [...root.querySelectorAll(q)];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const settle = async (n = 6) => { for (let i = 0; i < n; i++) { await wait(5); kit.live.turn(true); } };
const counted = async () => { const n = cost.counts; for (let i = 0; i < 400 && cost.counts < n + 2; i++) await settle(1); await settle(2); };
const button = (says) => { const b = $$("button").find((x) => (x.getAttribute("aria-label") ?? x.textContent) === says); assert.ok(b, `there is a button that says ${says}`); return b; };

before(async () => {
  await open(world, { crowd: false });
  ({ cost, game: g } = window.lab.lab);
  await ask({ do: "run", seconds: 0.5 });
  await cost.ready();
  menu = await window.labMenu();
  ({ root, kit } = menu);
}, { timeout: 400000 });
after(() => setTimeout(() => process.exit(process.exitCode ?? 0), 50));

// The drawing pass's own rule, written out again here so that the count is held against it.
const drawn = () => {
  const cam = g.v.camera, f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  let n = 0;
  g.v.scene.traverseVisible((o) => {
    if (!o.isMesh || !o.geometry?.getAttribute?.("position")) return;
    const k = o.isInstancedMesh ? o.count : 1;
    if (!k || (o.frustumCulled && !f.intersectsObject(o))) return;
    n += ((o.geometry.index?.count ?? o.geometry.getAttribute("position").count) / 3) * k;
  });
  return n;
};

test("the map's sum is every triangle the drawing pass would take", () => {
  const mine = cost.count(true).get("world").n.triangles, real = drawn();
  assert.ok(real > 1e5, `${real}`);
  assert.ok(Math.abs(mine - real) < 1, `${mine} counted, ${real} there`);
});

test("places add up, floor by floor and room by room", () => {
  const rows = cost.count(true);
  for (const r of rows.values()) {
    for (const k of ["triangles", "there", "lamps", "moving"]) {
      let inside = 0, own = 0;
      for (const b of r.area.inside) inside += rows.get(b.id)?.n[k] ?? 0;
      for (const t of r.things.values()) own += t.n[k] ?? 0;
      assert.ok(Math.abs((r.n[k] ?? 0) - inside - own) < 1, `${r.id} ${k}: ${r.n[k]} and ${inside} + ${own}`);
    }
    assert.ok((r.n.unseen ?? 0) <= (r.n.triangles ?? 0) + 1);
  }
});

test("some places are in view and some aren't, and the one the camera is in is", () => {
  const rows = cost.count(true), here = rows.get(cost.here("room").id);
  if (here) assert.equal(here.seen, "yes");
  assert.ok([...rows.values()].some((r) => r.seen === "no"));
});

test("the lab command gives the same table", async () => {
  const a = await ask({ do: "cost", most: 5 });
  assert.ok(a.ok, a.says);
  assert.ok(a.rows.length >= 3);
  for (let i = 1; i < a.rows.length; i++) assert.ok(a.rows[i - 1].triangles >= a.rows[i].triangles);
  const b = await ask({ do: "cost", by: "item", in: a.rows[0].id, most: 3 });
  assert.ok(b.rows.length > 0);
  assert.equal((await ask({ do: "cost", sort: "smell" })).ok, false);
  const f = await ask({ do: "fly", to: a.rows[0].id });
  assert.ok(f.ok, f.says);
  await ask({ do: "act", path: "camera.release" });
});

test("places are things of the list too", async () => {
  const t = await ask({ do: "list", kind: "areas", sort: "-triangles", most: 2 });
  assert.equal(t.rows[0].name, "map");
  assert.ok(t.rows[1].triangles > 0);
});

test("left out for a moment, a place's triangles go, and come back", async () => {
  const id = (await ask({ do: "cost", most: 1 })).rows[0].id, was = cost.count(true).get(id).n.triangles, all = drawn();
  const w = window.lab.lab.without(id);
  g.town.cullProps(g.v.camera.position);
  const now = cost.count(true).get(id)?.n.triangles ?? 0;
  w.back();
  g.town.cullProps(g.v.camera.position);
  assert.ok(now < was * 0.35, `${was} down to ${now}`);
  assert.ok(Math.abs(drawn() - all) < 1, `${all} before, ${drawn()} after`);
});

test("times are only for a game that draws", async () => {
  const r = await ask({ do: "measure", what: "world" });
  assert.equal(r.ok, false);
  assert.match(r.says, /nothing is drawn/);
});

test("something new to count has its column and its sum by itself", async () => {
  cost.kinds.set("puddles", { name: "Puddles", about: "How many puddles there are", cost: true });
  cost.sources.set("puddles", (put) => { put(cost.here("room"), "a puddle", "water", "puddles", 3); });
  assert.equal(cost.count(true).get("world").n.puddles, 3);
  assert.equal((await ask({ do: "cost", sort: "puddles", most: 1 })).rows[0].puddles, 3);
});

test("the page shows it, goes into a place, and pins it", async () => {
  menu.toggle();
  kit.store.set({ page: "cost" });
  await counted();
  assert.ok($$(".lm-cost tbody tr").length >= 3, $("main").textContent.slice(0, 300));
  assert.doesNotMatch($("main").textContent, /NaN|undefined/);
  button("Single things").click();
  await counted();
  assert.ok($$(".lm-cost tbody tr").length > 5);
  button("Pin it, following you").click();
  await counted();
  assert.match($(".lm-pin").textContent, /Triangles drawn/);
  button("Pin the five dearest things in view").click();
  await counted();
  assert.ok([...$$(".lm-pin")[1].querySelectorAll("tr")].length >= 1);
  $$("main input").find((i) => i.type === "checkbox").click();
  await settle();
  assert.ok($(".lm-sketch"), "the world is coloured");
});

test("counting never holds a picture up for long, and stops when nobody looks", async () => {
  const n = cost.counts, free = cost.watch();
  let most = 0;
  for (let i = 0; i < 2000 && cost.counts < n + 3; i++) {
    const t = process.hrtime.bigint();
    cost.pump(3);
    most = Math.max(most, Number(process.hrtime.bigint() - t) / 1e6);
    await wait(2);
  }
  free();
  assert.ok(cost.counts >= n + 3);
  assert.ok(most < 12, `${most} ms`);
  kit.store.set({ open: false, pins: [] });
  await settle();
  await wait(400);
  const c = cost.counts;
  for (let i = 0; i < 200; i++) kit.live.turn(true);
  assert.ok(cost.counts <= c + 1);
});
