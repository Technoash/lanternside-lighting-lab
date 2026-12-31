// Trying something at many places and angles: lists of them, always in the same order.
import type { Point } from "lab";

/** Numbers from one to another, both among them. */
export const steps = (from: number, to: number, n: number): number[] =>
  n < 2 ? [from] : Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));

/** Every pair of two lists. */
export const pairs = <A, B>(a: readonly A[], b: readonly B[]): [A, B][] =>
  a.flatMap((x) => b.map((y): [A, B] => [x, y]));

/** Places round a point, evenly, starting from the south. */
export const around = (middle: Point, radius: number, n: number): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: middle.x + Math.sin(a) * radius, y: middle.y, z: middle.z + Math.cos(a) * radius };
  });

/** Places on the floor of a box, so many each way. */
export const floorOf = (middle: Point, wide: number, deep: number, n: number): Point[] =>
  pairs(steps(-wide / 2, wide / 2, n), steps(-deep / 2, deep / 2, n)).map(([x, z]) => ({
    x: middle.x + x,
    y: middle.y,
    z: middle.z + z,
  }));
