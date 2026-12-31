// A thumb on a stick, as a person has it: it is a little late, it never points quite where it should, and it lets go. The same seed gives the same thumb.
import type { Lab, People, Point } from "lab";

export interface Thumb {
  /** Another seed is another person. */
  seed?: number;
  /** How far off it points, in degrees. */
  wobble?: number;
  /** How late it is, in seconds. */
  late?: number;
  /** How hard it is pushed: 1 is all the way. */
  push?: number;
}

/** Odd numbers from 0 to 1, always the same ones for a seed. */
export const chances = (seed: number): (() => number) => {
  let s = (seed * 48271) % 2147483647 || 1;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
};

/** Push somebody's stick toward a place until they are near it. The stick goes by the camera, so it has to know which way that looks. */
export const steer = async (
  lab: Pick<Lab, "camera" | "seconds" | "pad">,
  who: People,
  to: Point,
  { seed = 1, wobble = 6, late = 0.2, push = 1 }: Thumb = {},
): Promise<boolean> => {
  const next = chances(seed);
  const near = (): number => Math.hypot(to.x - who.at.x, to.z - who.at.z);
  let least = near();
  let since = 0;
  try {
    while (near() > 0.5) {
      const want = Math.atan2(to.x - who.at.x, to.z - who.at.z);
      const off = ((next() - 0.5) * 2 * wobble * Math.PI) / 180;
      const turn = (lab.camera.heading * Math.PI) / 180 - want + off;
      lab.pad.leftStick.set(Math.sin(turn) * push, Math.cos(turn) * push);
      await lab.seconds(late * (0.6 + 0.8 * next()));
      since = near() < least - 0.05 ? 0 : since + late;
      least = Math.min(least, near());
      if (since > 4) return false;
    }
    return true;
  } finally {
    lab.pad.leftStick.set(0, 0);
  }
};
