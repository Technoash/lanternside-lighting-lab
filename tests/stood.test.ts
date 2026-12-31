// Standing places in a hall full of moving stairs, with nothing drawn: a good part of the people take them although there is
// always a ride for everybody, none in a doorway or on a landing, and none appears where one is looking. Without any the crowd is asked
// for nothing new. Built and run as tests/riders.test.ts is; packages are left out of the bundle.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import { Between, type Rides } from "../src/town/between.js"; import { Crowd } from "../src/town/crowd.js"; import type { Town } from "../src/town/town.js"; import type { Viewer } from "../src/engine/viewer.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), LOOK = V(0, 0, -1), DT = 1 / 30;
/** A flat floor; a doorway 1 m wide in a wall along z = -10, between x = 9.5 and 10.5. */
const town = { here: () => true, solids: { near: () => [] }, blocks: [], places: [], near: () => null, floor: () => ({ y: 0, mat: "x" }), cast: (o: THREE.Vector3, _d: THREE.Vector3, far: number) => (o.y <= far ? { distance: o.y } : null), pane: () => null, wall: (o: THREE.Vector3, d: THREE.Vector3, far: number) => { if (Math.abs(o.z + 10) > 0.2 || Math.abs(d.x) < 1e-6) return null; const t = ((d.x > 0 ? 10.5 : 9.5) - o.x) / d.x; return t >= 0 && t <= far ? t : null; } } as unknown as Town;
interface Seen { live: boolean; still: boolean; errand?: unknown; at: THREE.Vector3; line: unknown }
interface Inside { people: Seen[]; casts: unknown[]; posts: { at: THREE.Vector3; who: Seen | null }[]; pose(p: Seen, dt: number): void; part(p: Seen): void; random(): number }
const reel = { rays: [null], seconds: 1, speed: 1.2, close: [0.2, 0.7], lead: 0, frames: [] };
/** A ride that never says no and never ends, whose landing is the square metre about (3, -3). */
function greedy(): Rides & { asked: number } { return { kind: "escalator", asked: 0, enter(p) { this.asked++; p.at.set(50, 0, 0); return { on: true }; }, leave() {}, tick() {}, step: () => true, landing: (at: THREE.Vector3) => Math.hypot(at.x - 3, at.z + 3) < 1 } as Rides & { asked: number }; }
function crowd(n: number, stood: number[][], ride: Rides): Inside & Crowd {
  const c = new Crowd({ rays: {} } as unknown as Viewer, town, [], stood) as unknown as Inside & Crowd; c.casts.push({}); c.riders = new Between().add(ride); c.part = () => {};
  c.pose = (p) => { const q = c.posts.find((o) => o.who === p); if (q && !p.errand) p.at.copy(q.at); };
  for (let i = 0; i < n; i++) { const root = new THREE.Group(), manner = { walk: reel, stroll: null, stand: [reel], into: null, share: 100 }; c.people.push({ officer: false, kit: [], root, prev: { value: new THREE.Matrix4() }, meshes: {}, cast: {}, at: root.position, vel: V(), line: null, tip: [0, 0, 0, 0], slip: [0, 0], weigh: { u: 0, to: 0, wait: 9 }, chat: { up: 0 }, manner, walk: reel, live: false, still: false, lane: i / n, pace: 1.1, yaw: 0, v: 0, turn: 0, t: 0, wait: 0, body: { at: root.position, r: 0.22 }, bag: null, phone: null, scare: 0 } as unknown as Seen); }
  return c;
}
const PLACES = [...Array(38).keys()].map((i) => [((i % 10) - 5) * 1.6 + 0.3, 0, -14 - Math.floor(i / 10) * 1.6, 0]), DOOR = [10, 0, -10, 0], LANDING = [3, 0, -3, 0];

test("40 places, 36 people, a ride for each of them: after 40 s at least a third of the places are taken", () => {
  const c = crowd(36, [DOOR, LANDING, ...PLACES], greedy()); for (let i = 0; i < 40 * 30; i++) c.step(DT, V(0, 1.6, 0), LOOK, [], i === 0); const taken = c.posts.filter((q) => q.who?.live && !q.who.errand); console.log("   ", taken.length, "of", c.posts.length, "places;", c.people.filter((p) => p.errand).length, "ride");
  assert.ok(taken.length * 3 >= c.posts.length, `${taken.length} of ${c.posts.length}`); assert.ok(c.people.filter((p) => p.errand).length >= 18, "too few are left to ride"); assert.equal(c.posts[0]!.who, null, "somebody stands in the doorway"); assert.equal(c.posts[1]!.who, null, "somebody stands on the landing"); assert.equal(new Set(taken.map((q) => q.who)).size, taken.length);
});
test("later on nobody comes to stand where one is looking, only behind", () => {
  const c = crowd(36, [...PLACES, [0, 0, 8, 0], [1.5, 0, 8, 0]], greedy()); for (let i = 0; i < 700; i++) c.step(DT, V(0, 1.6, 200), LOOK, [], false); /* too far for any */ assert.equal(c.posts.filter((q) => q.who?.live).length, 0); for (const p of c.people) { p.live = false; p.errand = null; } for (let i = 0; i < 60; i++) c.step(DT, V(0, 1.6, 0), LOOK, [], false);
  assert.deepEqual(c.posts.filter((q) => q.who?.live).map((q) => q.at.z), [8, 8]);
});
test("a world without such places: everybody is offered a ride first, as ever, and no number is drawn for it", () => {
  const ride = greedy(), c = crowd(36, [], ride); let drawn = 0; const random = c.random.bind(c); c.random = () => { drawn++; return random(); }; for (let i = 0; i < 300; i++) c.step(DT, V(0, 1.6, 0), LOOK, [], i === 0); assert.equal(ride.asked, 36); assert.equal(c.people.filter((p) => p.errand).length, 36); assert.equal(drawn, 36, "one each, to choose a ride by");
});
test("on a foot way that crosses a landing nobody comes to a stand there, or is put there standing; without the rule they do", () => {
  const stops = (rule: boolean): { there: number; elsewhere: number } => {
    const ground = (x: number, z: number): number => (Math.min(Math.abs(x), Math.abs(z)) < 3 ? 0 : 0.12), way = (f: (t: number) => number[]): number[][] => Array.from({ length: 60 }, (_, i) => f(i * 2 - 59)), T = { ...town, filled: () => false, wall: () => null, floor: (x: number, z: number) => ({ y: ground(x, z), mat: "x" }), cast: (o: THREE.Vector3, _d: THREE.Vector3, far: number) => { const h = o.y - ground(o.x, o.z); return h >= 0 && h <= far ? { distance: h } : null; } } as unknown as Town, on = (at: THREE.Vector3): boolean => at.x > 10 && at.x < 16;
    const none = { kind: "escalator", enter: () => null, leave() {}, tick() {}, step: () => true, landing: (at: THREE.Vector3) => rule && on(at) } as unknown as Rides, base = crowd(24, [], none), c = new Crowd({ rays: {} } as unknown as Viewer, T, [way((t) => [t, 0]), way((t) => [0, t])], []) as unknown as Inside & Crowd & Record<string, unknown>; c.casts.push({}); c.riders = new Between().add(none); c.part = () => {}; c.pair = () => {}; c.gait = () => {}; c.people.push(...base.people); for (const p of c.people) Object.assign(p, { amble: 0, round: 0, foot: 0, slow: 0, halt: 0, bored: 9, mate: null });
    c.browse = (p: { halt: number; bored: number }) => { p.bored = 6; if (!p.halt) p.halt = 2.5; };
    c.pose = ((p: Record<string, any>, dt: number) => { const i = Math.floor(p.along), a = p.line.spots[i], b = p.line.spots[i + 1], u = p.along - i, x = p.at.x, z = p.at.z; p.at.set(a.x + a.ox * p.out + (b.x + b.ox * p.out - a.x - a.ox * p.out) * u, 0.12, a.z + a.oz * p.out + (b.z + b.oz * p.out - a.z - a.oz * p.out) * u); if (dt > 0) p.vel.set((p.at.x - x) / dt, 0, (p.at.z - z) / dt); }) as never;
    const was = new Map<Seen, boolean>(); let there = 0, elsewhere = 0; for (let i = 0; i < 180 * 30; i++) { c.step(DT, V(0, 1.6, 0), LOOK, [], i === 0); for (const p of c.people) { if (p.live && p.still && !was.get(p)) { if (on(p.at)) there++; else elsewhere++; } was.set(p, p.live && p.still); } } return { there, elsewhere }; };
  const w = stops(true), o = stops(false); console.log("   ", JSON.stringify({ with: w, without: o })); assert.ok(o.there > 3, "nobody stops there anyway: this proves nothing"); assert.ok(w.elsewhere > 20); assert.equal(w.there, 0);
});
