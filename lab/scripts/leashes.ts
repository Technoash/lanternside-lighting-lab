import { ask, script } from "lab";

export default script({
  name: "Dogs on their leads",
  about: "Watches every animal that somebody holds, and lists the longest lead and any that is left behind",
  asks: {
    minutes: ask.number("How many minutes of the game", { start: 5, min: 0.1, max: 600 }),
    most: ask.number("The longest a lead should be, in metres", { start: 2.5, min: 0.5, max: 50 }),
    left: ask.number("Too far for longer than this is left behind, in seconds", {
      start: 3,
      min: 0,
      max: 60,
    }),
  },
  async run({ animals, clock, asked, seconds, log, fault, save }) {
    const longest = new Map<string, { sort: string; most: number; late: number; told: boolean }>();
    const from = clock.time;
    const rows = ["seconds,animal,sort,lead,speed,doing"];
    while (clock.time - from < asked.minutes * 60) {
      await seconds(0.25);
      for (const a of animals.all((q) => q.owner)) {
        const l = longest.get(a.name) ?? { sort: a.sort, most: 0, late: 0, told: false };
        longest.set(a.name, l);
        l.most = Math.max(l.most, a.leash);
        if (a.leash <= asked.most) {
          l.late = 0;
          l.told = false;
          continue;
        }
        rows.push(
          [
            (clock.time - from).toFixed(2),
            a.name,
            a.sort,
            a.leash.toFixed(2),
            a.speed.toFixed(2),
            a.doing,
          ].join(","),
        );
        l.late += 0.25;
        if (l.late > asked.left && !l.told) {
          l.told = true;
          fault(
            `${a.name} (${a.sort}) is ${a.leash.toFixed(1)} m from who holds it${a.stuck ? ", stuck" : ""}`,
            a,
            a.leash,
          );
        }
      }
    }
    await save("leads.csv", rows.join("\n"));
    if (!longest.size) return log("nobody had an animal with them in that time");
    for (const [name, l] of [...longest].sort((a, b) => b[1].most - a[1].most).slice(0, 10))
      log(`${name} (${l.sort}): ${l.most.toFixed(2)} m at most`);
  },
});
