import { ask, script } from "lab";
import { watcher } from "./lib/sight";

export default script({
  name: "What appears after loading",
  about:
    "Watches from the first moment and lists every person, vehicle, animal and tile that comes, goes or jumps in plain view",
  asks: {
    seconds: ask.number("How long to watch, in seconds", { start: 60, min: 1, max: 3600 }),
    within: ask.number("How far away still counts, in metres", { start: 150, min: 1, max: 5000 }),
    place: ask.text("One of the lab's places to watch from. Empty stays here"),
  },
  async run(lab) {
    const { tiles, clock, world, asked, act, step, log, fault, save } = lab;
    if (asked.place) await act("world.go", { place: asked.place });
    const began = clock.time;
    const look = watcher(lab, { within: asked.within });
    const here = new Set(tiles.all((t) => t.loaded).map((t) => t.name));
    log(`${here.size} of ${world.tilesOf} tiles were there at the start`);
    const rows = ["seconds,what,kind,who,metres,x,y,z"];
    let n = 0;
    while (clock.time - began < asked.seconds) {
      const t = (clock.time - began).toFixed(1);
      for (const c of look()) {
        n++;
        rows.push(
          [t, c.what, c.kind, c.who, c.far.toFixed(1), c.at.x, c.at.y, c.at.z]
            .map((v) => (typeof v === "number" ? v.toFixed(2) : v))
            .join(","),
        );
        fault(
          `after ${t} s, ${c.kind} ${c.who} ${c.what} in plain view, ${c.far.toFixed(0)} m away`,
          c.at,
          c.far,
        );
      }
      for (const tile of tiles.all((q) => q.loaded && !here.has(q.name))) {
        here.add(tile.name);
        rows.push([t, "loaded", "tiles", tile.name, tile.far.toFixed(1), "", "", ""].join(","));
        log(`after ${t} s the tile ${tile.name} was there, ${tile.far.toFixed(0)} m away`);
      }
      await step(2);
    }
    await save("appeared.csv", rows.join("\n"));
    log(`${n} came, went or jumped in plain view in ${asked.seconds} s`);
  },
});
