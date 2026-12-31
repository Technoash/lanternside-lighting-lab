// What is solid of a thing ends where the thing does: a town has floors over floors, and a cupboard on one is no post through the rooms above it. Built and run as tests/riders.test.ts is.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three"; import { shapesOf, Solids } from "../src/town/solids.js";
/** A box of a thing, w by h by d, as the tiles bring it. */
const box = (w: number, h: number, d: number, mat = "furnish.wood"): Parameters<typeof shapesOf> extends [string, infer P, infer Q, ...unknown[]] ? { parts: P; quant: Q } : never => { const g = new THREE.BoxGeometry(w, h, d), at = g.getAttribute("position"), u = new Uint16Array(at.count * 8); for (let i = 0; i < at.count; i++) for (let k = 0; k < 3; k++) u[i * 8 + k] = at.getComponent(i, k) > 0 ? 65535 : 0; return { parts: [{ mat, vertices: new Uint8Array(u.buffer), index: new Uint32Array(g.index!.array) }], quant: { min: [-w / 2, 0, -d / 2], size: [w, h, d] } } as never; };
const V = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
for (const [name, w, h, d] of [["thing:wardrobe", 1.2, 2.1, 0.6], ["stall:counter", 3, 2.6, 2.2], ["lamp.post", 0.12, 5, 0.12], ["hedge.high", 2, 2.2, 0.6], ["thing:table", 1.6, 0.74, 0.8]] as const) test(`${name} is solid to its own top and no higher`, () => {
  const { parts, quant } = box(w, h, d), shapes = shapesOf(name, parts, quant); assert.ok(shapes.length); for (const s of shapes) assert.ok(s.top <= h + 0.02 && s.top > h * 0.9, `its top is at ${s.top}`);
  const all = new Solids(); all.add(shapes, "furnish.wood", 10, 4.8, 5, 0.4, 1); const out = V(1, 0, 0), from = (y: number): THREE.Vector3 => V(7, y, 5);
  assert.ok(all.ray(from(4.8 + Math.min(0.5, h / 2)), out, 5, false), "it is in the way on its own floor"); assert.equal(all.ray(from(4.8 + h + 0.3), out, 5, false), null, "and not over its top"); assert.equal(all.ray(from(9.6 + 0.6), out, 5, false), null, "nor on the floor above");
});
