// The view behind an aircraft never jumps, whatever the aircraft does; and the drone goes where the keys point as it is looked at.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { flightOf, type Hands, KINDS, type QuadFlight, still } from "../src/air/index.js";
import { Chase, type Rides } from "../src/app/chase.js";
import { type Asked, droneAsks } from "../src/app/drone.js";
const DT = 1 / 60, DEG = 180 / Math.PI, world = { floor: () => null, sea: () => null, cloud: () => 0, wind: 0, time: 0 };
const START = { light: 65, jet: 230, airliner: 190, freighter: 190, heli: 55, drone: 0 } as Record<string, number>;
const MOVES: [string, (t: number) => Partial<Hands>][] = [["rolling right", () => ({ roll: 1, push: 1 })], ["rolling left", () => ({ roll: -1, push: 1 })], ["looping", () => ({ pitch: 1, push: 1 })], ["pushed under", () => ({ pitch: -1 })], ["everything", (t) => ({ pitch: Math.sin(t * 0.7), roll: Math.sin(t * 1.1 + 1), yaw: Math.sin(t * 0.4), push: 0.5 })]];
for (const kind of KINDS) test(`${kind}: the view behind it turns smoothly through rolls and loops`, () => {
  for (const [what, hands] of MOVES) {
    const f = flightOf(kind), body = new THREE.Quaternion(), was = new THREE.Quaternion(), c = new Chase(), o: Rides = { quick: f.type === "quad" ? 5 : f.spec.size > 20 ? 1.9 : 3.4, lean: f.type === "plane" ? 0.36 : 0.15, level: f.type !== "plane" }; if (f.type === "quad") (f as QuadFlight).acro = true;
    f.start([0, 3500, 0], 0.3, START[kind], true); c.cut(body.set(...f.body.q), o); let most = 0, over = 0, sum = 0, lost = 0, twist = 0; const n = new THREE.Vector3(), v = new THREE.Vector3();
    for (let t = 0; t < 45; t += DT) { f.step(DT, Object.assign(still(), hands(t)), world); if (f.over) break; const spins = Math.hypot(...f.body.w) * DEG; was.copy(c.at); c.step(DT, body.set(...f.body.q), f.body.w[0], o); const by = (was.angleTo(c.at) * DEG) / DT; most = Math.max(most, by); over = Math.max(over, by - spins); sum = Math.max(sum, Math.abs(by - twist)); twist = by; n.set(0, 0, -1).applyQuaternion(body); v.set(0, 0, -1).applyQuaternion(c.at); if (f.type === "plane") lost = Math.max(lost, v.angleTo(n) * DEG); }
    // Never much quicker than the aircraft itself turns and the slow roll upright, and never from one speed to another at once.
    assert.ok(over < 150, `${what}: the view turned at ${most.toFixed(0)} deg/s, ${over.toFixed(0)} more than the aircraft`); assert.ok(sum < 90, `${what}: a jerk of ${sum.toFixed(0)} deg/s in one frame`); assert.ok(lost < 75, `${what}: ${lost.toFixed(0)} deg behind the nose`); console.log(`  ${kind.padEnd(9)} ${what.padEnd(14)} at most ${most.toFixed(0)} deg/s, ${sum.toFixed(1)} deg/s from one frame to the next, ${lost.toFixed(0)} deg behind the nose`);
  }
});
const asked = (keys: string[], pad: Partial<Asked["pad"]> = {}): Asked => ({ keys: new Set(keys), stick: { x: 0, y: 0 }, pad: { move: { x: 0, y: 0 }, look: { x: 0, y: 0 }, lt: 0, rt: 0, held: new Set(), ...pad } });
const fly = (a: Asked, yaw: number, facing = -yaw, long = 2): THREE.Vector3 => { const f = flightOf("drone") as QuadFlight, h = still(); f.start([0, 50, 0], facing, 0, true); for (let t = 0; t < long; t += DT) { droneAsks(a, false, h); f.aim = -yaw; f.step(DT, h, world); } return new THREE.Vector3(...f.body.v); };
test("each key takes the drone that way as it is looked at, whichever way that is, and whichever way it faced", () => {
  for (const yaw of [0, 0.8, 1.57, 2.6, -2.2, -0.7, 7]) for (const facing of [-yaw, -yaw + 2.5]) { const ahead = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), right = new THREE.Vector3(-ahead.z, 0, ahead.x);
    for (const [k, to] of [["KeyW", ahead], ["KeyS", ahead.clone().negate()], ["KeyD", right], ["KeyA", right.clone().negate()]] as [string, THREE.Vector3][]) { const v = fly(asked([k]), yaw, facing); assert.ok(v.dot(to) > 5 && v.angleTo(to) < 0.2, `${k} looking ${yaw}: ${v.toArray().map((x) => x.toFixed(1))}`); } }
  assert.ok(fly(asked(["Space"]), 1).y > 5); assert.ok(fly(asked(["KeyQ"]), 1).y < -5); assert.ok(fly(asked(["KeyW", "ShiftLeft"]), 0, 0, 5).length() > fly(asked(["KeyW"]), 0, 0, 5).length() + 5);
});
test("a controller flies it the same way: left stick moves, the triggers go up and down", () => {
  assert.ok(fly(asked([], { move: { x: 0, y: 1 } }), 0).z < -5); assert.ok(fly(asked([], { move: { x: 1, y: 0 } }), 0).x > 5); assert.ok(fly(asked([], { rt: 1 }), 0).y > 5); assert.ok(fly(asked([], { lt: 1 }), 0).y < -5);
});
