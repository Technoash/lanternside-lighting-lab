import { ask, script } from "lab";
import { flat, here } from "./lib/route";

export default script({
  name: "Lifts, all of them",
  about:
    "Rides each lift to every floor, and checks that it comes when called, that the floor is there before the doors open, and that she can walk out",
  asks: {
    which: ask.text("Only lifts with this in their name. Empty is all of them"),
    near: ask.number("How near the pieces of town have to be loaded, in metres", {
      start: 40,
      min: 0,
      max: 500,
    }),
  },
  async run({ people: { her }, lifts, tiles, asked, ray, seconds, until, log, fault }) {
    const list = lifts.all(
      (l) => !asked.which || l.name.includes(asked.which) || l.title.includes(asked.which),
    );
    if (!list.length) throw new Error("there is no such lift in this world");
    for (const lift of list) {
      const floors = lift.floors.split(",").map((f) => f.trim());
      let fine = 0;
      await her.put({ at: here(lift.at) });
      for (const floor of floors) {
        const missed = her.floorsMissed;
        const went = await lift.go({ floor }).then(
          () => "",
          (e: Error) => e.message,
        );
        if (went) {
          fault(`${lift.title} doesn't go to ${floor}: ${went}`, lift);
          continue;
        }
        const late = tiles.all((t) => t.far < asked.near && !t.loaded);
        if (late.length)
          fault(
            `${lift.title} at ${floor}: ${late.length} pieces of town near by have not loaded`,
            lift,
            late.length,
          );
        await until(() => lift.door > 0.95, { within: 20 }).catch(() =>
          fault(`${lift.title} doesn't open at ${floor}`, lift),
        );
        // Is there a floor to step out onto? Looked for on every side, for the doors may be on either.
        const out = Array.from({ length: 16 }, (_, i) => {
          const a = (i / 16) * Math.PI * 2;
          const p = { x: lift.at.x + Math.sin(a) * 1.9, y: lift.at.y, z: lift.at.z + Math.cos(a) * 1.9 };
          const wall = ray({ x: lift.at.x, y: p.y + 1, z: lift.at.z }, { x: p.x, y: p.y + 1, z: p.z });
          const hit = wall ? null : ray({ x: p.x, y: p.y + 0.5, z: p.z }, { x: p.x, y: p.y - 0.5, z: p.z });
          return hit ? { x: hit.at.x, y: hit.at.y, z: hit.at.z } : null;
        }).filter((p) => p !== null);
        if (!out.length) fault(`${lift.title} at ${floor}: no floor outside its doors`, lift);
        else if (Math.abs(out[0]!.y - lift.at.y) > 0.03)
          fault(`${lift.title} at ${floor}: a step of ${Math.abs(out[0]!.y - lift.at.y).toFixed(2)} m`, lift);
        else fine++;
        if (her.floorsMissed > missed)
          fault(`${lift.title}: she went through its floor on the way to ${floor}`, lift);
        if (flat(here(her.at), lift.at) > 1.6 || Math.abs(her.at.y - lift.at.y) > 0.4) {
          fault(`${lift.title}: she isn't in it any more at ${floor}`, her);
          await her.put({ at: here(lift.at) });
        }
        await seconds(0.5);
      }
      log(lift.title, `${fine} of ${floors.length} floors fine`);
    }
  },
});
