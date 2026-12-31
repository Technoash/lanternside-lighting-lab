// People in a shop, with nothing drawn: a small one with two shelves, a till and a street door. They come in, take a basket,
// look at shelves, queue, pay and go out; nobody goes through the door while it is shut, past another in the queue or
// through a shelf, and nobody appears where one looks. A built world's shop is walked by scripts/shop-town.ts.
//   npx esbuild tests/shoppers.test.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/shoppers.test.mjs && node node_modules/.cache/shoppers.test.mjs
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import { giving, onErrand, type Give } from "../src/town/giveway.js"; import { Shoppers, type Buyer, type Shop, type Shopping } from "../src/town/shoppers.js"; import type { Town } from "../src/town/town.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), DT = 1 / 30, LOOK = V(0, 0, 1);
/** Shelves as solids: at x, z, half as wide, half as deep. */ const SHELF = [[-1.5, -8, 0.4, 2], [1.5, -8, 0.4, 2]].map(([x, z, hx, hz]) => ({ x: x!, z: z!, hx: hx!, hz: hz!, c: 1, s: 0, r: 0, far: 3, top: 2, y: 0 }));
const town = { here: () => true, solids: { near: (x: number, z: number, r: number) => SHELF.filter((s) => Math.abs(s.x - x) < r + 3 && Math.abs(s.z - z) < r + 3) }, near: () => null, wall: () => null, floor: () => ({ y: 0, mat: "x" }), cast: (o: THREE.Vector3, _d: THREE.Vector3, far: number) => (o.y <= far ? { distance: o.y } : null) } as unknown as Town;
/** The door is at 0, 0 and one goes out by +z; the till is at 3, -3, its queue behind it towards -z. */
const tour = (side: number): Shop["tours"][number] => ({ line: [[0.4, 2.6], [0.4, -1.5], [-2.6, -2], [-2.6, -5], [side * 0.7, -5.4], [side * 0.7, -8], [side * 0.7, -10.8], [3, -10.8], [3, -7.2], [3, -3], [-0.4, -1.5], [-0.4, 2.6]], stops: [{ i: 2, yaw: 3, does: "basket", s: [1, 1] }, { i: 5, yaw: side * Math.PI / 2, does: "look", s: [3, 6] }, { i: 9, yaw: Math.PI / 2, does: "pay", s: [6, 9], till: 0 }], from: 8 });
const SHOP: Shop = { id: "shop", y: 0, door: [0, 0, 0, 0, 1.8], most: 6, basket: [0, 0.3, 0.1], tours: [tour(1), tour(-1)], rounds: [], tills: [{ at: [3, -3], yaw: Math.PI / 2, queue: [[3, -3.9, 0], [3, -4.8, 0], [3, -5.7, 0]], seat: [3.8, 0, -3, 0.5, -1.5] }] };
interface P extends Buyer { e: Shopping | null; g: Give; had: string[] }
const people = (n: number): P[] => Array.from({ length: n }, (_, i) => ({ at: V(), vel: V(), yaw: 0, turn: 0, v: 0, pace: 1.1, lane: i / n, e: null, g: giving(), had: [] }));
/** So many seconds of it. `each` sees them after every step. */
function run(s: Shoppers, all: P[], secs: number, eye: THREE.Vector3, look: THREE.Vector3, first: boolean, each: (p: P, t: number) => void = () => {}): number { let out = 0, seed = 5; const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647; for (let i = 0; i < secs / DT; i++) { s.tick(DT, eye); for (const p of all) if (!p.e) { p.e = s.enter(p, eye, look, first && i === 0, random); p.had = []; } const others = all.filter((p) => p.e); for (const p of others) { const e = p.e!; onErrand(town, p, p.g, e, DT, others, () => s.step(p, e, DT, others)); if (p.had.at(-1) !== e.does) p.had.push(e.does); each(p, i * DT); if (e.out) { s.leave(e); p.e = null; out++; } } } return out; }
const AWAY = V(0, 1.6, 12); /* Outside, looking away from it. */

test("they come in, take a basket, look, pay and go out with a bag; never through a shelf, and in the queue in the order they came", () => {
  const s = new Shoppers(town, [SHOP]), all = people(12), whole = new Set<P>(); let least = 9, order: Shopping[] = [], served = 0; s.door = () => 1;
  const out = run(s, all, 240, AWAY, LOOK, false, (p) => { for (const q of SHELF) least = Math.min(least, Math.hypot(Math.max(0, Math.abs(p.at.x - q.x) - q.hx), Math.max(0, Math.abs(p.at.z - q.z) - q.hz))); const line = s.shops[0]!.queues.get(SHOP.tills[0]!)!.line; if (line[0] !== order[0] && order[0]) { served++; if (order[1]) assert.equal(line[0], order[1], "somebody was passed in the queue"); } order = [...line]; assert.ok(line.length <= 4); if (p.e!.out && p.e!.carry === "bag" && p.had.includes("pay")) whole.add(p); });
  console.log("   ", out, "went out,", served, "served, nearest to a shelf", least.toFixed(2)); assert.ok(out >= 8 && served >= out); assert.ok(whole.size >= 6); assert.ok(least > 0.2);
});
test("as one comes there it is full already, with somebody at the till; no more than it holds", () => {
  const s = new Shoppers(town, [SHOP]), all = people(12); s.door = () => 1; run(s, all, DT * 3, AWAY, LOOK, true); const does = all.filter((p) => p.e).map((p) => p.e!.does); console.log("   ", does.join()); assert.ok(does.includes("pay") && does.includes("stand")); assert.ok(does.length >= 4 && does.length <= SHOP.most);
});
test("a shut door is waited at, clear of its leaves, and gone through once it is open", () => {
  const s = new Shoppers(town, [SHOP]), all = people(6); let open = 0; s.door = () => open; let near = 9; assert.equal(run(s, all, 90, AWAY, LOOK, true, (p) => { near = Math.min(near, Math.abs(p.at.z)); }), 0); console.log("    nearest to the shut door", near.toFixed(2)); assert.ok(near > 0.5); assert.ok(all.some((p) => p.e?.does === "door" && p.at.z < -1.2), "nobody waits inside"); open = 1; assert.ok(run(s, all, 30, AWAY, LOOK, false) > 0);
});
test("nobody appears where one looks once it has been come to, and who serves has one seat", () => {
  const s = new Shoppers(town, [SHOP]), all = people(12), eye = V(0, 1.6, -4), out = V(0, 0, 1); s.door = () => 1; run(s, [], 3, eye, out, false); let put = 0; for (let i = 0; i < 900; i++) { s.tick(DT, eye); for (const p of all) if (!p.e && (p.e = s.enter(p, eye, out, false, Math.random))) { put++; assert.ok(p.at.z < eye.z + 1, `put at ${p.at.z.toFixed(1)}, before the eye`); } } assert.equal(put, 0); const a = {}, b = {}; assert.equal(s.seat(eye, V(-1, 0, 0), false, a), SHOP.tills[0]!.seat); assert.equal(s.seat(eye, V(-1, 0, 0), false, b), null); s.rose(a); assert.ok(s.seat(eye, V(-1, 0, 0), false, b));
});
