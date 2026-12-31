// Places, how far apart they are, and what somebody means by one.
import type { Lab, Point } from "lab";

export const flat = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
export const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** The same place, kept: what a thing says about where it is moves with it. */
export const here = (p: Point): Point => ({ x: p.x, y: p.y, z: p.z });

/** How long a way is, corner by corner. */
export const long = (way: readonly Point[]): number =>
  way.reduce((n, p, i) => (i ? n + far(p, way[i - 1]!) : 0), 0);

/** So far from one place toward another, along the ground. */
export const toward = (from: Point, to: Point, metres: number): Point => {
  const l = flat(from, to) || 1;
  return {
    x: from.x + ((to.x - from.x) * metres) / l,
    y: from.y,
    z: from.z + ((to.z - from.z) * metres) / l,
  };
};

/** A place in words: `x,y,z`, or a thing by its name, such as `lifts.a`. */
export const placeOf = (get: Lab["get"], words: string): Point => {
  const n = words.split(",").map(Number);
  if (n.length === 3 && n.every((v) => Number.isFinite(v))) return { x: n[0]!, y: n[1]!, z: n[2]! };
  const p = get(`${words}.at`) as { x: number; y: number; z: number };
  return here(p);
};
