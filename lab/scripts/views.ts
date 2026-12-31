import { ask, script } from "lab";
import { around } from "./lib/grid";
import { landing } from "./lib/lift";
import { far, here } from "./lib/route";

export default script({
  name: "The camera behind her, at windows and lifts",
  about:
    "Stands her at every lift's landings and at windows, and says where the camera is pushed up against her or loses sight of her. With pictures where they are drawn",
  asks: {
    lifts: ask.number("How many lifts", { start: 6, min: 0, max: 200 }),
    windows: ask.number("How many windows", { start: 12, min: 0, max: 500 }),
    close: ask.number("Nearer than this is too close, in metres", { start: 0.9, min: 0, max: 10 }),
  },
  async run({ people: { her }, lifts, areas, camera, picture, asked, ray, seconds, shot, log, fault }) {
    await her.play();
    const spots: { name: string; at: { x: number; y: number; z: number }; facing: number }[] = [];
    for (const l of lifts.all().slice(0, asked.lifts)) {
      await l.call({ floor: l.floor }).catch(() => undefined);
      const free = landing(ray, l);
      if (free)
        spots.push({
          name: `lift ${l.title}`,
          at: free,
          facing: (Math.atan2(l.at.x - free.x, l.at.z - free.z) * 180) / Math.PI,
        });
    }
    let panes = 0;
    for (const room of areas.all((a) => a.level === "room")) {
      if (panes >= asked.windows) break;
      const eye = { ...here(room.at), y: room.at.y + 1.4 };
      for (const p of around(eye, 9, 16)) {
        // A window: low down there is a wall, above it one sees out, and past the wall is open sky.
        const wall = ray({ ...eye, y: room.at.y + 0.2 }, { ...p, y: room.at.y + 0.2 });
        if (!wall || wall.distance < 1.4) continue;
        const go = (m: number): { x: number; y: number; z: number } => ({
          x: eye.x + ((p.x - eye.x) * m) / 9,
          y: room.at.y,
          z: eye.z + ((p.z - eye.z) * m) / 9,
        });
        const out = { ...go(wall.distance + 1.2), y: eye.y };
        if (ray(eye, out) || ray(out, { ...out, y: out.y + 60 })) continue;
        spots.push({
          name: `window, ${room.title}`,
          at: go(wall.distance - 0.7),
          facing: (Math.atan2(p.x - eye.x, p.z - eye.z) * 180) / Math.PI,
        });
        panes++;
        break;
      }
    }
    let n = 0;
    for (const s of spots) {
      await her.put({ at: s.at, facing: (s.facing + 360) % 360 });
      camera.heading = (s.facing + 360) % 360;
      await camera.release();
      await seconds(1.2);
      const eye = here(camera.at);
      const head = { ...here(her.at), y: her.at.y + 1.5 };
      const hit = ray(eye, head);
      const away = far(eye, head);
      const hidden = hit !== null && hit.distance < away - 0.4;
      if (away < asked.close) fault(`${s.name}: the camera is ${away.toFixed(2)} m from her head`, her, away);
      if (hidden) fault(`${s.name}: ${hit.material} is between the camera and her`, her, away);
      if (away < asked.close || hidden) n++;
      if (picture.drawn) await shot(s.name);
    }
    log(`${spots.length} places, ${panes} of them windows. At ${n} the camera is too close or can't see her`);
  },
});
