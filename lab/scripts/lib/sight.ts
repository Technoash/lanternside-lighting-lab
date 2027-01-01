// What the camera has in view, and what comes into it from nowhere.
import type { Lab, Point, Thing } from "lab";
import { far, here } from "./route";

type Eye = Pick<Lab, "camera" | "ray">;

/** Whether the camera sees a place: it is in the picture, and nothing solid is before it. `up` is how far over the place to look, for things that stand on it. */
export const sees = ({ camera, ray }: Eye, place: Point, up = 1, most = 200): boolean => {
  const from = here(camera.at);
  const to = { x: place.x, y: place.y + up, z: place.z };
  const d = far(from, to);
  if (d > most) return false;
  if (d < 0.5) return true;
  const turn = Math.atan2(to.x - from.x, to.z - from.z) - (camera.heading * Math.PI) / 180;
  const rise = Math.asin((to.y - from.y) / d) - (camera.pitch * Math.PI) / 180;
  const half = ((camera.fov || 55) * Math.PI) / 360;
  const wide = Math.atan(Math.tan(half) * (16 / 9));
  if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > wide || Math.abs(rise) > half) return false;
  const hit = ray(from, to);
  return !hit || hit.distance > d - 0.8;
};

export interface Coming {
  readonly what: "appeared" | "went" | "jumped";
  readonly who: string;
  readonly kind: string;
  readonly at: Point;
  /** How far from the camera. */
  readonly far: number;
  /** How far it jumped. */
  readonly by: number;
}

/** Look after every step, or every few: it answers with whatever came, went or jumped in plain view since the last look. */
export const watcher = (
  lab: Eye & Pick<Lab, "people" | "vehicles" | "animals">,
  { within = 200, jump = 3 }: { within?: number; jump?: number } = {},
): (() => Coming[]) => {
  let was: Map<string, Point> | null = null;
  const all = (): Thing[] => [...lab.people.all(), ...lab.vehicles.all(), ...lab.animals.all()];
  return () => {
    const now = new Map<string, Point>(all().map((t) => [`${t.kind}.${t.name}`, here(t.at)]));
    const had = was;
    was = now;
    if (!had) return [];
    const eye = here(lab.camera.at);
    const found: Coming[] = [];
    const tell = (what: Coming["what"], id: string, at: Point, by = 0): void => {
      const [kind = "", who = ""] = id.split(".");
      if (sees(lab, at, 1, within)) found.push({ what, who, kind, at, far: far(eye, at), by });
    };
    for (const [id, at] of now) {
      const before = had.get(id);
      if (!before) tell("appeared", id, at);
      else if (far(before, at) > jump) tell("jumped", id, at, far(before, at));
    }
    for (const [id, at] of had) if (!now.has(id)) tell("went", id, at);
    return found;
  };
};
