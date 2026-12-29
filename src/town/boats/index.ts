// The fleet: one of each kind is built the first time it is asked for, and shared by every craft of that kind.
import type { Craft, Kind } from "./craft.js";
import { canoe } from "./canoe.js";
import { launch } from "./launch.js";
import { ski } from "./ski.js";
const MAKE: Partial<Record<Kind, () => Craft>> = { launch, ski, canoe };
export const KINDS = Object.keys(MAKE) as Kind[]; const made = new Map<Kind, Craft>();
export const makeCraft = (k: Kind): Craft => { let c = made.get(k); if (!c) made.set(k, (c = MAKE[k]!())); return c; };
