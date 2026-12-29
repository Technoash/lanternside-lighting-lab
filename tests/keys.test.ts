// Walking beside a bicycle once dropped W and S every frame: the bicycle kept saying it was near, and each time the
// buttons under a thumb were drawn again they let go of keys a keyboard was holding.
import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { Bikes, type Hands } from "../src/app/bike.js";
import { touch } from "../src/app/touch.js";
import type { Controls } from "../src/app/controls.js";

class El { value = ""; hidden = false; innerHTML = ""; className = ""; style = {}; kids: El[] = []; private on: Record<string, ((e: unknown) => void)[]> = {}; classList = { add: (): void => {}, remove: (): void => {}, toggle: (): void => {}, contains: (): boolean => false };
  addEventListener(t: string, f: (e: unknown) => void): void { (this.on[t] ??= []).push(f); } send(t: string): void { for (const f of this.on[t] ?? []) f({ preventDefault: () => {} }); }
  querySelector(): El { return new El(); } querySelectorAll(): El[] { this.kids = [...this.innerHTML.matchAll(/<button value="(\w+)"/g)].map((m) => Object.assign(new El(), { value: m[1]! })); return this.kids; } }
const stage = (): { acts: El; keys: Set<string>; thumbs: ReturnType<typeof touch> } => { const by: Record<string, El> = { stick: new El(), acts: new El() }; Object.assign(globalThis, { document: Object.assign(new El(), { getElementById: (id: string) => by[id] }), addEventListener: () => {} }); const keys = new Set<string>(); return { acts: by["acts"]!, keys, thumbs: touch({ keys, stick: { x: 0, y: 0 }, mode: "her" } as unknown as Controls, new El() as unknown as HTMLElement) }; };

test("drawing the buttons again never lets go of a key the keyboard holds", () => {
  const { keys, thumbs } = stage(); for (const k of ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyQ", "KeyE"]) keys.add(k); const n = keys.size;
  thumbs.show("her"); thumbs.show("her", "near"); thumbs.show("her", "ride"); thumbs.water(true); thumbs.water(false); assert.equal(keys.size, n);
});
test("a button held down when the buttons change is let go of", () => {
  const { keys, thumbs, acts } = stage(); thumbs.show("air"); const more = acts.kids.find((b) => b.value === "KeyW")!; more.send("pointerdown"); assert.ok(keys.has("KeyW")); thumbs.show("her"); assert.ok(!keys.has("KeyW"));
});
test("a bicycle says it is near once, not every frame, and again after somebody has been away", () => {
  const town = { waters: null } as never, bikes = Object.assign(Object.create(Bikes.prototype) as Bikes, { list: [{ root: { visible: true }, ride: { who: null, cycle: { at: new THREE.Vector3(0.5, 0, 0) }, flood() {}, step() {} }, pose() {}, commit() {} }], town, was: "", for: null, asked: null, acted: false, down: new Set(), told: new Set(), say() {} }) as Bikes; let said: string[] = []; bikes.onNear = (s) => said.push(s);
  const p = { at: new THREE.Vector3(), walker: { act: null } } as never, hands = { go: 1, side: 0, fast: false, yaw: 0, space: false, lt: 0, rt: 0, want: new THREE.Vector3(0, 0, 1), keys: new Set(["KeyW"]), held: new Set<string>() } as Hands;
  for (let i = 0; i < 60; i++) { bikes.act(1 / 30, p, hands, null as never, null as never); bikes.step(1 / 30, {} as never, false, false); } assert.deepEqual(said, ["near"]);
  said = []; bikes.step(1 / 30, {} as never, false, false); bikes.act(1 / 30, p, hands, null as never, null as never); assert.deepEqual(said, ["near"]);
});
