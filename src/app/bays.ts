import type * as THREE from "three";
import type { Car } from "./vehicles.js";

/** Cars left in the bays of a car park: the world says which bays are taken (`bays` of its town.json), and the nearest of them have a car of the lab's own. */
export type Bay = readonly [x: number, y: number, z: number, h: number];
/** How far off one is still there, and how much nearer another has to be to have its car. */
const FAR = 60, KEEP = 8, STOREYS = 9;

/** Which bays have a car, of `most` there are: the nearest to `eye`, those that have one now a little sooner, so that no car comes and goes while somebody walks up and down. */
export function nearest(bays: readonly Bay[], eye: { x: number; y: number; z: number }, most: number, has: (i: number) => boolean): number[] {
  const all: [number, number][] = []; bays.forEach(([x, y, z], i) => { const d = Math.hypot(x - eye.x, z - eye.z) + Math.max(0, Math.abs(y + 1.6 - eye.y) - 1) * 10 /* another storey, seen down a ramp at most */ - (has(i) ? KEEP : 0); if (d < FAR && Math.abs(y - eye.y) < STOREYS) all.push([d, i]); });
  return all.sort((a, b) => a[0] - b[0]).slice(0, most).map((e) => e[1]);
}

export class Bays {
  private readonly at = new Map<number, Car>(); private last: THREE.Vector3 | null = null;
  /** How many cars it wants for these bays: never more than are worth their cost. */
  static cars = (bays: readonly Bay[] | undefined): number => Math.min(24, bays?.length ?? 0);
  constructor(private readonly bays: readonly Bay[], readonly cars: readonly Car[]) { for (const c of cars) c.root.visible = false; }
  step(eye: THREE.Vector3): void {
    if (!this.cars.length || (this.last && this.last.distanceToSquared(eye) < 4)) return; this.last = eye.clone(); const want = new Set(nearest(this.bays, eye, this.cars.length, (i) => this.at.has(i)));
    for (const [i, c] of this.at) if (!want.has(i)) { this.at.delete(i); c.root.visible = false; c.commit(true); }
    const taken = new Set(this.at.values()); for (const i of want) { if (this.at.has(i)) continue; /* A bay has the same car again when it can. */ const n = this.cars.length, own = this.cars[i % n]!, c = taken.has(own) ? this.cars.find((q) => !taken.has(q)) : own; if (!c) break; taken.add(c); this.at.set(i, c);
      const [x, y, z, h] = this.bays[i]!; c.root.visible = true; c.root.position.set(x, y, z); c.heading = h; c.speed = 0; c.up.set(0, 1, 0); c.pose(0); c.commit(true); }
  }
}
