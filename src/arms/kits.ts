// Every weapon there is: how it behaves, what it looks like, and what hands do with it. Made when first asked for.
import { BAT, BAT_CARRY, FIST_CARRY, FISTS, KNIFE, KNIFE_CARRY, bat, fists, knife } from "./blows.js";
import { carbine, marksman } from "./carbine.js";
import { HAND_CARRY, MODELS, THROWS } from "./grenade.js";
import { HAND_GUN, LONG_CARRY, RIFLE_CARRY } from "./handling.js";
import { emptyCase } from "./litter.js";
import { boxFed, PISTOL, PUMP, RIFLE, SNIPER } from "./moves.js";
import { pistol } from "./pistol.js";
import { rifle } from "./rifle.js";
import type { Kit } from "./rig.js";
import { HELD } from "../police/held.js";
import { shotgun } from "./shotgun.js";
import { smg } from "./smg.js";
import { sniper } from "./sniper.js";
import { SPECS } from "./spec.js";
const made = new Map<string, Kit>(), once = (id: string, f: () => Kit) => (): Kit => { let k = made.get(id); if (!k) made.set(id, (k = f())); return k; };
export const KITS: Record<string, () => Kit> = { rifle: once("rifle", () => ({ spec: SPECS.rifle!, model: rifle(), moves: RIFLE, carry: RIFLE_CARRY, brass: emptyCase("brass", 5.65, 4.3, 30, 33, 38.7) })),
  sniper: once("sniper", () => ({ spec: SPECS.sniper!, model: sniper(), moves: SNIPER, carry: LONG_CARRY, brass: emptyCase("brass", 6.7, 4.6, 50, 57, 64) })),
  carbine: once("carbine", () => ({ spec: SPECS.carbine!, model: carbine(), moves: boxFed(1), carry: RIFLE_CARRY, brass: emptyCase("brass", 4.75, 3.2, 28, 32, 39.6), open: true })),
  marksman: once("marksman", () => ({ spec: SPECS.marksman!, model: marksman(), moves: boxFed(1.18), carry: LONG_CARRY, brass: emptyCase("brass", 5.9, 4, 38, 43, 50.6), open: true })),
  smg: once("smg", () => ({ spec: SPECS.smg!, model: smg(), moves: boxFed(0.92), carry: RIFLE_CARRY, brass: emptyCase("brass", 4.95, 4.8, 15, 16, 20), open: true })),
  shotgun: once("shotgun", () => ({ spec: SPECS.shotgun!, model: shotgun(), moves: PUMP, carry: RIFLE_CARRY, brass: emptyCase("shell", 11, 9.6, 40, 50, 68, true) })),
  pistol: once("pistol", () => ({ spec: SPECS.pistol!, model: pistol(), moves: PISTOL, carry: HAND_GUN, brass: emptyCase("brass", 4.95, 4.8, 15, 16, 20), open: true })),
  knife: once("knife", () => ({ spec: SPECS.knife!, model: knife(), moves: KNIFE, carry: KNIFE_CARRY })), bat: once("bat", () => ({ spec: SPECS.bat!, model: bat(), moves: BAT, carry: BAT_CARRY })), fists: once("fists", () => ({ spec: SPECS.fists!, model: fists(), moves: FISTS, carry: FIST_CARRY })),
  ...Object.fromEntries((["frag", "flash", "smoke"] as const).map((l) => [l, once(l, () => ({ spec: SPECS[l]!, model: MODELS[l](), moves: THROWS[l], carry: HAND_CARRY }))])),
  ...Object.fromEntries(Object.entries(HELD).map(([id, f]) => [id, once(id, f)])) };
