// Somebody who waits at a lift's button in a narrow way, and whoever is played, who asks to go by them: brought to a
// stop against them she still asks. They step aside, and wait where they did once she is past. Built and run as tests/riders.test.ts is.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three";
import { girth, giving, onErrand } from "../src/town/giveway.js"; import type { Town } from "../src/town/town.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), HALF = 0.6;
/** Flat floor between two walls. */ const town = { near: (o: THREE.Vector3, r: number, out: THREE.Vector3) => (HALF - Math.abs(o.x) < r ? out.set(Math.sign(o.x || 1) * HALF, o.y, o.z) : null), wall: (o: THREE.Vector3, d: THREE.Vector3, far: number) => { const t = Math.abs(d.x) < 1e-6 ? 99 : (Math.sign(d.x) * HALF - o.x) / d.x; return t >= 0 && t <= far ? t : null; }, solids: { near: () => [] }, cast: (o: THREE.Vector3) => ({ distance: o.y }), floor: () => ({ y: 0, mat: "x" }) } as unknown as Town;
for (const does of ["plate", "wait"]) for (const x of [-0.1, 0, 0.12]) test(`one who stands to a lift (${does}), ${x} m from the middle, lets her by and goes back`, () => {
  const p = { at: V(x, 0, 0), vel: V(), yaw: 0.4, turn: 0, v: 0, pace: 1.2, lane: 0.5 }, home = p.at.clone(), her = { at: V(0, 0, -2.5), vel: V(), wants: V(0, 0, 1.4) }, g = giving(), e = { does }, dt = 1 / 60; let t = 0;
  /* As the lift's own code has it: they go to where they are to wait. */ const back = (): boolean => { const d = home.clone().sub(p.at), far = d.length(); if (far > 0.02) p.at.addScaledVector(d, Math.min(1, (0.8 * dt) / far)); return true; };
  for (; t < 8 && her.at.z < 2.5; t += dt) { onErrand(town, p, g, e, dt, [p, her], back); const was = her.at.clone(); her.at.z += 1.4 * dt; const dx = her.at.x - p.at.x, dz = her.at.z - p.at.z, l = Math.hypot(dx, dz), deep = 0.3 + girth(g) - l; if (deep > 0) { her.at.x += (dx / l) * deep; her.at.z += (dz / l) * deep; } her.at.x = Math.max(-HALF + 0.22, Math.min(HALF - 0.22, her.at.x)); her.vel.copy(her.at).sub(was).divideScalar(dt); }
  console.log("   ", { t: +t.toFixed(2), her: +her.at.z.toFixed(2), aside: +(p.at.x - home.x).toFixed(2) }); assert.ok(her.at.z >= 2.5, `held at ${her.at.z.toFixed(2)}`); assert.ok(t < 5, `${t} s`);
  her.wants.set(0, 0, 0); her.at.z = 9; for (let i = 0; i < 240; i++) onErrand(town, p, g, e, dt, [p, her], back); assert.ok(p.at.distanceTo(home) < 0.05, `left ${p.at.distanceTo(home)} m from where they waited`);
});
