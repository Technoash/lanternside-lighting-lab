import { CRAFT, type CraftKind } from "./craft.js";
import type { Flight } from "./flight.js";
import { HeliFlight } from "./heli.js";
import { PlaneFlight } from "./plane.js";
import { QuadFlight } from "./quad.js";
export function flightOf(kind: CraftKind): Flight { const s = CRAFT[kind](); return s.type === "plane" ? new PlaneFlight(kind, s) : s.type === "heli" ? new HeliFlight(kind, s) : new QuadFlight(kind, s); }
export { HeliFlight, PlaneFlight, QuadFlight };
export { KINDS, CRAFT, type CraftKind } from "./craft.js"; export { type Around, Flight, type Hands, type Help, HELPS, still } from "./flight.js"; export type { Ground } from "./wheels.js";
