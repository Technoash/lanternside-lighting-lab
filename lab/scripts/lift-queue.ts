import { ask, script } from "lab";

export default script({
  name: "How fast people get in and out of lifts",
  about:
    "Watches every lift for a while: how many get in and out at each stop, how long that takes, and who is left waiting",
  asks: {
    minutes: ask.number("How many minutes of the game", { start: 10, min: 1, max: 600 }),
    slow: ask.number("More seconds a person than this is slow", { start: 3, min: 0.5, max: 60 }),
  },
  async run({ lifts, clock, asked, seconds, log, fault, save }) {
    const open = new Map<
      string,
      { at: number; people: number; waiting: number; most: number; least: number }
    >();
    const rows = ["lift,floor,opened,seconds,before,after,waiting_before,waiting_after"];
    let stops = 0;
    let moved = 0;
    let spent = 0;
    lifts.on("open", (_, l) =>
      open.set(l.name, {
        at: clock.time,
        people: l.people,
        waiting: l.waiting,
        most: l.people,
        least: l.people,
      }),
    );
    lifts.on("shut", (_, l) => {
      const o = open.get(l.name);
      if (!o) return;
      open.delete(l.name);
      const took = clock.time - o.at;
      const went = o.most - o.least + Math.abs(l.people - o.people) / 2;
      rows.push(
        [l.title, l.floor, o.at.toFixed(1), took.toFixed(1), o.people, l.people, o.waiting, l.waiting].join(
          ",",
        ),
      );
      stops++;
      if (went < 1) return;
      moved += went;
      spent += took;
      if (took / went > asked.slow && took > 8)
        fault(`${l.title} stood ${took.toFixed(0)} s at ${l.floor} for ${Math.ceil(went)} of them`, l, took);
      if (l.waiting > 0 && l.people < o.most)
        fault(`${l.title} left ${l.waiting} waiting at ${l.floor} with room in it`, l, l.waiting);
    });
    for (let t = 0; t < asked.minutes * 60; t++) {
      await seconds(1);
      for (const l of lifts.all()) {
        const o = open.get(l.name);
        if (o) {
          o.most = Math.max(o.most, l.people);
          o.least = Math.min(o.least, l.people);
        }
      }
    }
    await save("stops.csv", rows.join("\n"));
    log(
      `${stops} stops, ${Math.round(moved)} got in or out, ${moved ? (spent / moved).toFixed(1) : "no"} seconds each`,
    );
  },
});
