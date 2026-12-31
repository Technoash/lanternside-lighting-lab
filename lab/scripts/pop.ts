import { ask, script } from "lab";
import { watcher } from "./lib/sight";

export default script({
  name: "Nothing pops in",
  about: "Turns and runs quickly at each place, and lists anything that comes, goes or jumps in plain view",
  asks: {
    places: ask.text("Places to try, with a semicolon between. Empty is every one of the lab's places"),
    turn: ask.number("Seconds for one turn all the way round", { start: 1.5, min: 0.2, max: 60 }),
    within: ask.number("How far away still counts, in metres", { start: 200, min: 1, max: 5000 }),
  },
  async run(lab) {
    const { people, tiles, camera, world, asked, act, keys, step, clock, log, fault } = lab;
    const all = asked.places
      ? asked.places.split(";").map((p) => p.trim())
      : (world.places as readonly string[]).slice();
    const n: Record<string, number> = {};
    for (const place of all) {
      await act("world.go", { place });
      await people.her.play();
      await people.her.put({ at: people.her.at });
      await step(30);
      const look = watcher(lab, { within: asked.within });
      const rooms = new Map(tiles.all((t) => t.loaded).map((t) => [t.name, t.roomsDrawn]));
      let found = 0;
      const steps = Math.round(asked.turn / (1 / 60));
      keys.down("ShiftLeft");
      keys.down("KeyW");
      const from = camera.heading;
      for (let i = 0; i < steps * 2; i++) {
        camera.heading = (from + (i * 360) / steps) % 360;
        await step();
        for (const c of look()) {
          found++;
          n[c.kind] = (n[c.kind] ?? 0) + 1;
          fault(
            `${place}: ${c.kind} ${c.who} ${c.what} in plain view, ${c.far.toFixed(0)} m away`,
            c.at,
            c.far,
          );
        }
        for (const t of tiles.all((q) => q.loaded)) {
          const had = rooms.get(t.name);
          rooms.set(t.name, t.roomsDrawn);
          if (had === undefined || had === t.roomsDrawn || t.far > asked.within) continue;
          found++;
          n.rooms = (n.rooms ?? 0) + 1;
          fault(
            `${place}: the rooms of ${t.name} ${had ? "went" : "came"}, ${t.far.toFixed(0)} m away`,
            t,
            t.far,
          );
        }
      }
      keys.up("KeyW");
      keys.up("ShiftLeft");
      await camera.release();
      log(`${place}: ${found || "nothing"} at ${clock.time.toFixed(0)} s`);
    }
    log(
      Object.entries(n)
        .map(([k, v]) => `${v} ${k}`)
        .join(", ") || "nothing popped in anywhere",
    );
  },
});
