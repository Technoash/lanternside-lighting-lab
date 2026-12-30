// Where to go for a swim: the open beach nearest to where people are, and the water off it.
import type { Sea } from "../town/sea.js";
export interface Beach { /** Dry sand, a few steps from the water. */ x: number; z: number; /** Facing out to sea. */ out: number; /** Out of one's depth, off that sand. */ deep: [number, number] }
/** Beaches from the nearest on: dry sand, and from there a slope that only goes down until nobody could stand, open to the waves. */
export function beaches(sea: Sea, [px, pz]: readonly [number, number]): Beach[] {
  const B = sea.bed, at = (x: number, z: number): number => { const i = Math.round((x - B.x0) / B.cell), j = Math.round((z - B.z0) / B.cell); return i < 0 || j < 0 || i >= B.nx || j >= B.nz ? -1 : (j * B.nx + i) * 3; }, found: [number, Beach][] = [], out = Math.atan2(-B.way[0]!, -B.way[1]!);
  for (let j = 4; j < B.nz - 4; j += 2) for (let i = 4; i < B.nx - 4; i += 2) {
    const x = B.x0 + i * B.cell, z = B.z0 + j * B.cell, h = B.data[at(x, z)]! / 100; if (h < 0.6 || h > 1.1) continue; let last = h, deep = 0, open = 0, ok = true;
    for (let d = 4; d <= 130 && ok; d += 4) { const o = at(x - B.way[0]! * d, z - B.way[1]! * d); if (o < 0) { ok = false; break; } const y = B.data[o]! / 100; if (y > last + 0.15 || (d >= 32 && y > -0.05)) ok = false; if (d === 80) open = B.data[o + 2]! / 1000; last = y; if (y < -3 && !deep) deep = d + 6; }
    if (ok && deep && open > 0.6) found.push([Math.hypot(x - px, z - pz), { x, z, out, deep: [x - B.way[0]! * deep, z - B.way[1]! * deep] }]);
  }
  return found.sort((a, b) => a[0] - b[0]).map((f) => f[1]);
}
