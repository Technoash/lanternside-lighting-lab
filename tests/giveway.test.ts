// People who make room: in a way 1.2 m wide, on a landing, beside a rail, before a lift. Whoever is played walks at a
// steady pace and is kept out of walls and bodies as the lab does it (town.ts, apart); they must never be brought to a stop.
// The walker is moved by the lifts' own code. Built and run as tests/riders.test.ts is.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import { girth, giveWay, giving, loose } from "../src/town/giveway.js"; import { LiftRiders, type Halls } from "../src/town/liftriders.js"; import type { Town } from "../src/town/town.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z); type Seg = [number, number, number, number];
/** Flat floor inside a box, upright walls and rails given as lines on the plan. */
function place(walls: Seg[], floor: Seg, rails: Seg[] = []): Town {
  const hit = (o: THREE.Vector3, d: THREE.Vector3, far: number): number | null => { let best: number | null = null; for (const [x0, z0, x1, z1] of walls) { const ex = x1 - x0, ez = z1 - z0, k = d.x * ez - d.z * ex; if (Math.abs(k) < 1e-9) continue; const t = ((x0 - o.x) * ez - (z0 - o.z) * ex) / k, u = ((x0 - o.x) * d.z - (z0 - o.z) * d.x) / k; if (t >= 0 && t <= far && u >= 0 && u <= 1 && (best === null || t < best)) best = t; } return best; };
  const near = (o: THREE.Vector3, r: number, out: THREE.Vector3): THREE.Vector3 | null => { let far = r, met = false; for (const [x0, z0, x1, z1] of [...walls, ...rails]) { const ex = x1 - x0, ez = z1 - z0, u = Math.max(0, Math.min(1, ((o.x - x0) * ex + (o.z - z0) * ez) / (ex * ex + ez * ez))), x = x0 + ex * u, z = z0 + ez * u, d = Math.hypot(o.x - x, o.z - z); if (d < far) { far = d; met = true; out.set(x, o.y, z); } } return met ? out : null; };
  return { wall: hit, near, solids: { near: () => [] }, cast: (o: THREE.Vector3, _d: THREE.Vector3, far: number) => (o.x > floor[0] && o.x < floor[2] && o.z > floor[1] && o.z < floor[3] && o.y <= far ? { distance: o.y } : null), floor: () => ({ y: 0, mat: "x" }) } as unknown as Town;
}
interface Body { at: THREE.Vector3; vel: THREE.Vector3; yaw: number; turn: number; v: number; pace: number; lane: number }
const body = (x: number, z: number, yaw: number): Body => ({ at: V(x, 0, z), vel: V(), yaw, turn: 0, v: 0, pace: 1.2, lane: 0.4 });
/** The one played goes from z = -6 to z = 6, straight on; gives how long they were held, how near they came, and how near others came to a wall or a rail. */
function run(town: Town, folk: { b: Body; to?: THREE.Vector3; errand?: object }[], on: boolean, from = V(0, 0, -6)): { t: number; held: number; close: number; wall: number; at: THREE.Vector3[] } {
  const me = { at: from, vel: V(0, 0, 1.4) }, all = [me, ...folk.map((f) => f.b)], lifts = new LiftRiders(town, { list: [] } as unknown as Halls) as unknown as { walk(p: Body, to: THREE.Vector3, dt: number, others: object[], e: object, near: number): boolean }, dt = 1 / 60, st = folk.map((f) => ({ g: giving(), e: { does: f.to ? "off" : "stand", stuck: 0, ...f.errand } })), T = V(), W = V(); let t = 0, held = 0, close = 9, wall = 9;
  for (; t < 30 && me.at.z < 6; t += dt) {
    folk.forEach((f, i) => { const { g, e } = st[i]!, p = f.b, x = p.at.x, z = p.at.z; p.yaw -= g.twist; if (f.to) { if (e.does === "off" && lifts.walk(p, f.to, dt, all, e, 0.3)) e.does = "stand"; } if (e.does !== "off") p.v = Math.max(0, p.v - 3.2 * dt); p.vel.set((p.at.x - x) / dt, 0, (p.at.z - z) / dt); p.yaw += g.twist; if (on && loose(e)) giveWay(town, p, g, e, e.does === "off", dt, all); const q = town.near(T.set(p.at.x, 1, p.at.z), 2, W); if (q) wall = Math.min(wall, Math.hypot(q.x - p.at.x, q.z - p.at.z)); });
    const z0 = me.at.z, x0 = me.at.x; me.at.z += 1.4 * dt; me.at.x += Math.max(-0.4 * dt, Math.min(0.4 * dt, -me.at.x)); /* Out of bodies, then out of walls. */ for (const [i, f] of folk.entries()) { const x = me.at.x - f.b.at.x, z = me.at.z - f.b.at.z, l = Math.hypot(x, z), deep = 0.3 + (on ? girth(st[i]!.g) : 0.22) - l; if (deep > 0 && l > 1e-4) { const k = Math.min(deep, 2.9 * dt); me.at.x += (x / l) * k; me.at.z += (z / l) * k; } } for (let n = 0; n < 2; n++) { const q = town.near(T.set(me.at.x, 1, me.at.z), 0.22, W); if (q) { const x = me.at.x - q.x, z = me.at.z - q.z, l = Math.hypot(x, z) || 1; me.at.x = q.x + (x / l) * 0.22; me.at.z = q.z + (z / l) * 0.22; } }
    me.vel.set((me.at.x - x0) / dt, 0, (me.at.z - z0) / dt); if (me.vel.z < 0.5) held += dt; for (const f of folk) close = Math.min(close, me.at.distanceTo(f.b.at));
  }
  return { t, held, close, wall, at: folk.map((f) => f.b.at) };
}
const say = (n: string, r: object): void => console.log("   ", n, JSON.stringify(r, (_k, v) => (typeof v === "number" ? +v.toFixed(3) : v)));
const narrow = place([[-0.6, -9, -0.6, 9], [0.6, -9, 0.6, 9]], [-0.6, -9, 0.6, 9]), FREE = 12 / 1.4;

test("a way 1.2 m wide, somebody coming: past without a stop; without this they are held", () => {
  for (const x of [-0.25, -0.1, 0, 0.1, 0.25]) { const one = (on: boolean) => run(narrow, [{ b: body(x, 5, Math.PI), to: V(0, 0, -8) }], on), r = one(true), was = one(false); say(`x ${x}`, { r, was: was.held }); assert.ok(r.t < FREE + 1.2 && r.held < 0.15, `held ${r.held} s of ${r.t}`); assert.ok(r.wall > 0.25, `${r.wall} m from the wall`); assert.ok(r.at[0]!.z < -3, "the other did not get on"); }
  assert.ok(run(narrow, [{ b: body(0, 5, Math.PI), to: V(0, 0, -8) }], false).held > 1, "the fault this is for is gone: this proves nothing");
});
test("somebody stands in the middle of it, whichever way they face: they make room before the other is there", () => {
  for (const yaw of [0, 1, Math.PI / 2, Math.PI, -2]) { const r = run(narrow, [{ b: body(0.02, 1, yaw) }], true); say(`yaw ${yaw.toFixed(1)}`, r); assert.ok(r.held < 0.15 && r.t < FREE + 1, `held ${r.held}`); assert.ok(r.wall > 0.25); }
  assert.ok(run(narrow, [{ b: body(0, 1, 0) }], false).held > 1);
});
test("two abreast coming down a corridor of 2.2 m, and one who stands in it", () => {
  const town = place([[-1.1, -9, -1.1, 9], [1.1, -9, 1.1, 9]], [-1.1, -9, 1.1, 9]), r = run(town, [{ b: body(-0.35, 5, Math.PI), to: V(-0.35, 0, -8) }, { b: body(0.35, 5.4, Math.PI), to: V(0.35, 0, -8) }, { b: body(0.1, -2, 2) }], true); say("three", r); assert.ok(r.held < 0.3 && r.t < FREE + 1.5, `held ${r.held}`); assert.ok(r.wall > 0.25);
});
test("two who stand on either side of a corridor of 2.2 m, each in from the wall: the gate they make opens", () => {
  const town = place([[-1.1, -9, -1.1, 9], [1.1, -9, 1.1, 9]], [-1.1, -9, 1.1, 9]); for (const [a, b] of [[-0.3, 0.3], [-0.5, 0.2], [-0.1, 0.35]] as const) { const r = run(town, [{ b: body(a, 0, 1) }, { b: body(b, 0.4, -2) }], true); say(`${a} and ${b}`, r); assert.ok(r.held < 0.15 && r.t < FREE + 0.6, `held ${r.held} of ${r.t}`); }
});
test("a landing with a drop on one side and a rail on the other: nobody steps off it or through the bars", () => {
  for (const x of [-0.5, 0, 0.5]) { const town = place([], [-0.8, -9, 2, 9], [[0.8, -9, 0.8, 9]]), b = body(x, 0, Math.PI), r = run(town, [{ b }], true); say(`x ${x}`, r); assert.ok(b.at.x > -0.62 && b.at.x < 0.8 - 0.2, `at ${b.at.x}`); assert.ok(r.held < 0.3, `held ${r.held}`); }
});
test("nobody stays in a doorway, nor in the middle of a corridor; in a hall they are let be", () => {
  const still = (town: Town, x: number, z: number): Body => { const b = body(x, z, 0.4), g = giving(); for (let i = 0; i < 900; i++) { b.v = Math.max(0, b.v - 3.2 / 60); b.yaw -= g.twist; b.yaw += g.twist; giveWay(town, b, g, { does: "stand" }, false, 1 / 60, [b]); } return b; };
  const door = place([[-5, 0, -0.5, 0], [0.5, 0, 5, 0], [-0.5, 0, -0.5, 0.3], [0.5, 0, 0.5, 0.3], [-5, 0.3, -0.5, 0.3], [0.5, 0.3, 5, 0.3]], [-5, -5, 5, 5]), d = still(door, 0, 0.15); say("door", { at: d.at }); assert.ok(d.at.z < -0.35 || d.at.z > 0.65, `still in it at ${d.at.z}`);
  const c = still(place([[-1.1, -9, -1.1, 9], [1.1, -9, 1.1, 9]], [-1.1, -9, 1.1, 9]), 0.2, 0); say("corridor", { at: c.at }); assert.ok(c.at.x > 0.65 && c.at.x < 0.82, `${c.at.x}`); assert.ok(c.v < 0.01, "their feet have not stopped");
  const h = still(place([], [-9, -9, 9, 9]), 0, 0); assert.ok(h.at.length() < 1e-6);
});
test("whoever is at a lift's button, door or car, or getting on a moving stair, is not touched, and none is put before a lift's door", () => {
  for (const does of ["plate", "wait", "in", "out", "ride"]) assert.equal(loose({ does, on: false }), false); assert.equal(loose({ on: true, boards: false }), false); assert.equal(loose({ on: false, boards: true }), false); assert.equal(loose({ on: false, boards: false }), true); assert.equal(loose({ does: "stand", on: true }), true);
  const home = { at: V(), spec: { car: { d: 1.5 }, door: { w: 1 }, stops: [{ y: 0 }] }, into: (p: THREE.Vector3, to = V()) => to.set(p.z, p.y, 1.25 - p.x) }; /* A door in the wall at x = 0.6, looking down -x. */ const b = body(-0.05, 0, 0), r = run(place([[-1.1, -9, -1.1, 9], [0.6, -9, 0.6, 9]], [-1.1, -9, 0.6, 9]), [{ b, errand: { home } }], true); say("lift", r); assert.ok(b.at.x < -0.1 && r.held < 0.15, `before the door at ${b.at.x}, held ${r.held}`);
});
