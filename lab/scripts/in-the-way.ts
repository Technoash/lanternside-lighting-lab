import { ask, script } from "lab";
import { flat, here } from "./lib/route";

export default script({
  name: "Who is in the way",
  about:
    "Lets the crowd live for a while and lists who gets stuck, on what, and who stands where others pass",
  asks: {
    minutes: ask.number("How many minutes of the game", { start: 60, min: 1, max: 1440 }),
    stuck: ask.number("Held up for longer than this is stuck, in seconds", { start: 5, min: 1, max: 600 }),
    still: ask.number("Standing in a way through for longer than this blocks it, in seconds", {
      start: 20,
      min: 1,
      max: 600,
    }),
  },
  async run({ people, doors, escalators, lifts, near, clock, asked, seconds, log, fault, save }) {
    const ways = [
      ...doors.all().map((d) => ({ name: `the door ${d.name}`, at: here(d.at) })),
      ...escalators.all().flatMap((e) => [
        { name: `the foot of ${e.title}`, at: here(e.at) },
        { name: `the head of ${e.title}`, at: here(e.top) },
      ]),
    ];
    const held = new Set<string>();
    const since = new Map<string, { at: { x: number; y: number; z: number }; time: number; told: boolean }>();
    const count = new Map<string, number>();
    const rows = ["seconds,who,what,seconds_held,on,room,x,y,z"];
    const from = clock.time;
    let most = 0;
    while (clock.time - from < asked.minutes * 60) {
      await seconds(1);
      const all = people.all();
      most = Math.max(most, all.length);
      for (const p of all) {
        const put = (what: string, long: number, on: string): void => {
          rows.push(
            [
              (clock.time - from).toFixed(0),
              p.name,
              what,
              long.toFixed(0),
              on,
              p.room.replace(/,/g, " "),
              p.at.x.toFixed(2),
              p.at.y.toFixed(2),
              p.at.z.toFixed(2),
            ].join(","),
          );
          const k = `${what} ${on}`;
          count.set(k, (count.get(k) ?? 0) + 1);
        };
        if (p.stuckFor < 0.5) held.delete(p.name);
        else if (p.stuckFor > asked.stuck && !held.has(p.name)) {
          held.add(p.name);
          const by = p.touching().find((t) => t.side === "side")?.other ?? near(p, 1.2)[0];
          const on = by ? `${by.kind}.${by.name}` : "nothing near";
          put("stuck", p.stuckFor, on);
          fault(`${p.name} has been stuck for ${p.stuckFor.toFixed(0)} s on ${on}`, p, p.stuckFor);
        }
        const s = since.get(p.name);
        if (!s || flat(s.at, p.at) > 0.4) {
          since.set(p.name, { at: here(p.at), time: clock.time, told: false });
          continue;
        }
        const long = clock.time - s.time;
        if (s.told || long < asked.still || p.mode === "sit") continue;
        const way = ways.find((w) => Math.abs(w.at.y - p.at.y) < 1.5 && flat(w.at, p.at) < 0.9);
        if (!way) continue;
        s.told = true;
        put("blocks", long, way.name);
        fault(`${p.name} has stood in ${way.name} for ${long.toFixed(0)} s`, p, long);
      }
    }
    await save("in-the-way.csv", rows.join("\n"));
    log(
      `${most} people at most, ${lifts.all().length} lifts, ${ways.length} ways through. ${rows.length - 1} times somebody was stuck or in the way`,
    );
    for (const [k, n] of [...count].sort((a, b) => b[1] - a[1]).slice(0, 12)) log(`${n} times: ${k}`);
  },
});
