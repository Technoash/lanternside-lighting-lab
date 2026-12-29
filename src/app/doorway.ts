// The ground a driver's door sweeps as it opens, in the car's own axes (metres, driver's side +x, bow -z), and who has to be off it first.
import { AJAR, HINGE } from "../town/car.js";
/** Where they stand to open it: right of the middle, and behind the door's edge. */ export const STAND = { x: 1.30, z: 0.52 } as const;
/** From the hinge to the edge that swings. */ export const LEAF = 1.1;
/** From the middle of somebody to the door, at the least: half their width and a little air. */ const ROOM = 0.34, /** And to the one who is getting in. */ APART = 0.70;
const { hypot, sin, cos, atan2, min, max } = Math;
/** How far a place is from the nearest the door comes to it, shut, open or between; 0 where it goes. */
export function swing(x: number, z: number): number {
  const dx = x - HINGE[0], dz = z - HINGE[2], r = hypot(dx, dz), a = atan2(dx, dz); if (a >= 0 && a <= AJAR) return max(0, r - LEAF);
  return min(...[0, AJAR].map((t) => { const on = max(0, min(LEAF, dx * sin(t) + dz * cos(t))); return hypot(dx - on * sin(t), dz - on * cos(t)); }));
}
/** Would the door, or whoever opens it, touch somebody here? `more`: how much further off is wanted. */
export const inTheWay = (x: number, z: number, more = 0): boolean => swing(x, z) < ROOM + more || hypot(x - STAND.x, z - STAND.z) < APART + more;
/** Clear of all of it: out from the car, behind the door, and ahead of it. */ const ASIDE = [[2.45, 0.30], [2.30, -1.05], [1.55, 1.75], [1.45, -1.75]] as const;
/** Where to step to from here: the nearest clear place that `shut` does not rule out, and not on the side (`from`: the sign of z) the other one comes round. */
export function aside(x: number, z: number, from: number, shut: (x: number, z: number) => boolean): readonly [number, number] | null {
  const cost = (p: readonly [number, number]): number => hypot(p[0] - x, p[1] - z) + (p[0] < 2 && p[1] * from > 0 ? 1.2 : 0);
  return [...ASIDE].sort((a, b) => cost(a) - cost(b)).find(([a, b]) => !shut(a, b)) ?? null;
}
