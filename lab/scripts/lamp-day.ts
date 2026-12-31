import { ask, script } from "lab";

export default script({
  name: "A day of lamps",
  about:
    "Runs a whole day in a minute and writes down each lamp that switches, and how high the sun was then",
  asks: {
    seconds: ask.number("How long the day takes, in seconds", { start: 60, min: 24, max: 3600 }),
    often: ask.number("Switching more often than this in a day is flickering", {
      start: 2,
      min: 1,
      max: 100,
    }),
  },
  async run({ lamps, sky, asked, seconds, log, fault, save }) {
    const was = { hour: sky.hour, passing: sky.passing };
    const count = new Map<string, number>();
    const rows = ["hour,lamp,sort,room,now,sun,clouds"];
    const by = new Map<string, number>();
    try {
      sky.hour = 0;
      sky.passing = 0;
      await seconds(1);
      const note = (now: string) => (_: unknown, lamp: (typeof all)[number]) => {
        count.set(lamp.name, (count.get(lamp.name) ?? 0) + 1);
        const k = `${lamp.sort} ${now} at about ${Math.round(sky.hour)}`;
        by.set(k, (by.get(k) ?? 0) + 1);
        rows.push(
          [
            sky.hour.toFixed(2),
            lamp.name,
            lamp.sort,
            lamp.room.replace(/,/g, " "),
            now,
            sky.sun.toFixed(1),
            sky.clouds.toFixed(2),
          ].join(","),
        );
      };
      const all = lamps.all();
      lamps.on("lit", note("on"));
      lamps.on("unlit", note("off"));
      sky.passing = Math.min(60, (24 * 60) / asked.seconds);
      await seconds(asked.seconds);
      log(`${all.length} lamps, ${count.size} of them switched, ${rows.length - 1} times in all`);
    } finally {
      sky.passing = was.passing;
      sky.hour = was.hour;
    }
    for (const [k, n] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 12)) log(`${n}: ${k}`);
    const busy = [...count].filter(([, n]) => n > asked.often).sort((a, b) => b[1] - a[1]);
    for (const [name, n] of busy.slice(0, 50))
      fault(`${name} switched ${n} times in one day`, lamps.named(name), n);
    await save("lamps.csv", rows.join("\n"));
  },
});
