// A kind of animal made off the main thread, once, when the first of them comes near: its skin, its feathers, and the plain shape that rays know it by.
import { MeshoptSimplifier } from "meshoptimizer"; import { kindOf } from "./kinds.js"; import { standIn, type Stand } from "./stand.js"; import { build, type Shape } from "./shape.js"; import { THINGS } from "./tack.js"; import { FLIGHT, packQuills } from "./wings.js";
export interface Made { name: string; shape: Shape; quills: ArrayBuffer; /** How many feathers a coat has, and how many of those are flight feathers. */ each: number; flight: number; stand: Stand }
self.onmessage = async (e: MessageEvent<string>) => {
  try {
    const kind = THINGS[e.data] ?? kindOf(e.data), shape = await build(kind.model()); await MeshoptSimplifier.ready; const sets = Array.from({ length: kind.coats }, (_, i) => kind.quills(i)), each = sets[0]!.length, quills = new Uint8Array(Math.max(64, each * 64 * kind.coats)); if (each) sets.forEach((q, i) => quills.set(new Uint8Array(packQuills(q)), i * each * 64));
    (self as unknown as Worker).postMessage({ name: kind.name, shape, quills: quills.buffer, each, flight: each ? FLIGHT(sets[0]!) : 0, stand: standIn(shape, sets, MeshoptSimplifier) } satisfies Made, [shape.skin, shape.index.buffer, shape.tufts, quills.buffer] as Transferable[]);
  } catch (x) { (self as unknown as Worker).postMessage({ name: e.data, error: String((x as Error).stack ?? x) }); }
};
