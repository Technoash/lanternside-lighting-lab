// Where one stands before a lift: out through the middle of its widest opening.
import type { Lab, Lifts, Point } from "lab";

/** A place on the landing, so far from the middle of the car, or null if no floor is there. Look with its doors open: they are in the way otherwise. */
export const landing = (ray: Lab["ray"], lift: Lifts, metres = 2.2, n = 48): Point | null => {
  const m = lift.at;
  const place = (i: number): Point => {
    const a = (i / n) * Math.PI * 2;
    return { x: m.x + Math.sin(a) * metres, y: m.y, z: m.z + Math.cos(a) * metres };
  };
  const free = Array.from({ length: n }, (_, i) => {
    const p = place(i);
    return (
      !ray({ x: m.x, y: m.y + 1, z: m.z }, { x: p.x, y: p.y + 1, z: p.z }) &&
      ray({ x: p.x, y: p.y + 0.5, z: p.z }, { x: p.x, y: p.y - 0.4, z: p.z }) !== null
    );
  });
  let best = { from: 0, long: 0 };
  for (let i = 0; i < n; i++) {
    let long = 0;
    while (long < n && free[(i + long) % n]) long++;
    if (long > best.long) best = { from: i, long };
  }
  return best.long ? place(best.from + (best.long - 1) / 2) : null;
};
