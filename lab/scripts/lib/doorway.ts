// A flat sheet across a doorway, or across anything else with a place, a width and a way through: it says who goes through and which way.
import type { Lab, Point, Shapes } from "lab";

export interface Way {
  readonly at: Point;
  /** The way through it, in degrees: 0 is south, 90 is east. */
  readonly facing: number;
  readonly width: number;
}

/** It goes when the script ends. `way` is 1 for whoever goes the way it faces. */
export const across = (lab: Pick<Lab, "shapes">, door: Way, high = 2.2): Shapes =>
  lab.shapes.make({
    at: { x: door.at.x, y: door.at.y + high / 2, z: door.at.z },
    size: { x: door.width, y: high, z: 0 },
    turn: door.facing,
  });

/** A place so far out from a doorway: minus is the other side of it. */
export const before = (door: Way, metres: number): Point => {
  const a = (door.facing * Math.PI) / 180;
  return { x: door.at.x + Math.sin(a) * metres, y: door.at.y, z: door.at.z + Math.cos(a) * metres };
};
