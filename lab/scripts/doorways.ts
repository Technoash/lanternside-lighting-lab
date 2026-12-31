import { ask, script } from "lab";
import { across, before } from "./lib/doorway";
import { flat, here } from "./lib/route";

export default script({
  name: "Walk through every doorway",
  about: "Goes through each door both ways, times it, and notes which way it opens and where she is held up",
  asks: {
    which: ask.text("Only doors with this in their name or room. Empty is all of them"),
    most: ask.number("How many doors", { start: 100, min: 1, max: 5000 }),
    slow: ask.number("More seconds than this is held up", { start: 6, min: 1, max: 60 }),
  },
  async run({ people: { her }, doors, shapes, clock, asked, seconds, log, fault }) {
    const list = doors
      .all((d) => !asked.which || `${d.name} ${d.room}`.includes(asked.which))
      .slice(0, asked.most);
    if (!list.length) throw new Error("this world lists no such doors");
    let fine = 0;
    for (const door of list) {
      if (door.locked) {
        log(door.name, "is locked");
        continue;
      }
      const sheet = across({ shapes }, door);
      const times: string[] = [];
      for (const side of [1.6, -1.6]) {
        const to = before(door, -side);
        await her.put({ at: before(door, side) });
        if (flat(here(her.at), before(door, side)) > 1) {
          times.push("no room to stand");
          continue;
        }
        await seconds(0.3);
        const t = clock.time;
        const was = sheet.through;
        const ok = await her.walk({ path: [here(door.at), to] }).then(
          () => true,
          () => false,
        );
        const took = clock.time - t;
        times.push(`${took.toFixed(1)} s`);
        if (!ok || sheet.through === was)
          fault(`${door.name}: she didn't get through${her.limb ? `, ${her.limb} in the way` : ""}`, her);
        else if (took > asked.slow) fault(`${door.name}: it took ${took.toFixed(1)} s`, door, took);
        else fine++;
      }
      sheet.remove();
      log(
        door.name,
        door.room,
        door.swings ? `opens ${door.swings > 0 ? "the way it faces" : "against the way it faces"}` : "slides",
        `${door.width.toFixed(2)} m`,
        times.join(" and "),
      );
    }
    log(`${list.length} doors, ${fine} ways through without trouble`);
  },
});
