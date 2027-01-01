// Room to drive or to run: the longest straight way with nothing in it.
import type { Lab, Point } from "lab";

export interface Straight {
  readonly at: Point;
  /** Which way it goes, in degrees. */
  readonly heading: number;
  /** How far before something is in the way, in metres. */
  readonly long: number;
  /** The least room to either side at its start and its middle. */
  readonly side: number;
}

/** Looks from many places round one, along the ground they stand on. It is flat enough if its height changes by under a metre in ten. */
export const straight = (
  ray: Lab["ray"],
  round: Point,
  { within = 200, most = 120, every = 12, side = 6 } = {},
): Straight | null => {
  const ground = (x: number, z: number, y: number): Point | null =>
    ray({ x, y: y + 6, z }, { x, y: y - 12, z })?.at ?? null;
  const free = (p: Point, a: number, metres: number): number => {
    const from = { x: p.x, y: p.y + 0.6, z: p.z };
    const to = { x: p.x + Math.sin(a) * metres, y: p.y + 0.6, z: p.z + Math.cos(a) * metres };
    return ray(from, to)?.distance ?? metres;
  };
  let best = null as Straight | null;
  for (let dx = -within; dx <= within; dx += every)
    for (let dz = -within; dz <= within; dz += every) {
      const p = ground(round.x + dx, round.z + dz, round.y);
      if (!p || Math.abs(p.y - round.y) > 3 || ray({ ...p, y: p.y + 0.5 }, { ...p, y: p.y + 5 })) continue;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        // One look first: most ways are shorter than the best so far.
        if (free(p, a, most) <= (best?.long ?? 10)) continue;
        let long = Math.min(
          ...[-1.2, 0, 1.2].map((s) =>
            free({ x: p.x + Math.cos(a) * s, y: p.y, z: p.z - Math.sin(a) * s }, a, most),
          ),
        );
        for (let m = 5; m < long; m += 5) {
          const q = ground(p.x + Math.sin(a) * m, p.z + Math.cos(a) * m, p.y);
          if (!q || Math.abs(q.y - p.y) > 0.4 + m * 0.03) long = m - 5;
        }
        if (long < 10 || (best && long <= best.long)) continue;
        const room = [0, 0.5].flatMap((k) => {
          const q = { x: p.x + Math.sin(a) * long * k, y: p.y, z: p.z + Math.cos(a) * long * k };
          return [free(q, a + Math.PI / 2, side), free(q, a - Math.PI / 2, side)];
        });
        if (Math.min(...room) < 1.6) continue;
        best = { at: p, heading: (a * 180) / Math.PI, long, side: Math.min(...room) };
      }
    }
  return best;
};
