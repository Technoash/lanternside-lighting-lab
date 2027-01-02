import { ask, script } from "lab";
import { far, here } from "./lib/route";

export default script({
  name: "Same keys, slower pictures",
  about: "Plays the same keys as if the game drew 60, 30, 20 pictures a second, and compares where they lead",
  asks: {
    place: ask.text("One of the lab's places to go to first. Empty stays here"),
    keys: ask.text("Keys and for how long, in order. A plus holds several at once", {
      start: "KeyW 1.5, KeyW+ShiftLeft 2, KeyW+Space 0.2, KeyW 1, KeyA 0.8, KeyW+Space 0.2, KeyD 1.5",
    }),
    rates: ask.text("Pictures a second, the first to compare the rest with", { start: "60, 30, 20, 10" }),
    uneven: ask.number("How odd the lengths of the frames are, 0 to 0.9", { start: 0, min: 0, max: 0.9 }),
    off: ask.number("How far apart they may end, in metres", { start: 0.5, min: 0, max: 100 }),
  },
  async run({ people: { her }, clock, asked, act, keys, seconds, when, fault, log, save }) {
    if (asked.place) await act("world.go", { place: asked.place });
    await her.play();
    const from = here(her.at);
    const facing = her.facing;
    const plan = asked.keys.split(",").map((w) => {
      const [held = "", long = "1"] = w.trim().split(/\s+/);
      return { held: held.split("+"), long: Number(long) };
    });
    const rows: string[] = ["rate,seconds,x,y,z,speed"];
    let first: { x: number; y: number; z: number }[] = [];
    const was = { fps: clock.fps, uneven: clock.uneven };
    let rate = 0;
    let start = 0;
    when(
      () => rate > 0 && her.floorsMissed > start,
      () => {
        start = her.floorsMissed;
        fault(`went through a floor at ${rate} pictures a second`, her);
      },
    );
    try {
      for (const r of asked.rates.split(",").map(Number)) {
        clock.fps = 60;
        clock.uneven = 0;
        await her.put({ at: from, facing });
        await her.play();
        await seconds(1.5);
        rate = r;
        start = her.floorsMissed;
        clock.fps = r;
        clock.uneven = asked.uneven;
        const path: { x: number; y: number; z: number }[] = [];
        for (const { held, long } of plan) {
          for (const k of held) keys.down(k);
          for (let t = 0; t < long - 1e-6; t += 0.1) {
            await seconds(0.1);
            path.push(here(her.at));
            rows.push([r, clock.time.toFixed(3), her.at.x, her.at.y, her.at.z, her.speed].join(","));
          }
          for (const k of held) keys.up(k);
        }
        await seconds(1);
        path.push(here(her.at));
        if (!first.length) {
          first = path;
          log(`${r}: went ${far(from, here(her.at)).toFixed(2)} m`);
          continue;
        }
        const apart = path.map((p, i) => far(p, first[i] ?? p));
        const end = apart.at(-1) ?? 0;
        log(
          `${r}: ends ${end.toFixed(2)} m from the first, and is ${Math.max(...apart).toFixed(2)} m off at most`,
        );
        if (end > asked.off)
          fault(`the same keys end ${end.toFixed(2)} m apart at ${r} pictures a second`, her, end);
      }
    } finally {
      clock.fps = was.fps;
      clock.uneven = was.uneven;
    }
    await save("paths.csv", rows.join("\n"));
  },
});
