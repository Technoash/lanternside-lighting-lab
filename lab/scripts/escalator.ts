import { ask, script } from "lab";
import { flat, here, toward } from "./lib/route";

export default script({
  name: "Ride every escalator",
  about:
    "Stands on each escalator and then walks on it, and checks her speed, her feet and what she does meanwhile",
  asks: {
    which: ask.text("Only those with this in their name. Empty is all of them"),
    walk: ask.yes("Walk on them too", { start: true }),
  },
  async run({ people: { her }, escalators, asked, act, seconds, until, first, log, fault }) {
    const list = escalators.all(
      (e) => !asked.which || e.name.includes(asked.which) || e.title.includes(asked.which),
    );
    if (!list.length) throw new Error("there is no such escalator in this world");
    void act;
    for (const e of list) {
      const up = e.way > 0;
      // `at` is its foot and `top` its head. She gets on where the steps come out.
      const on = here(up ? e.at : e.top);
      const off = here(up ? e.top : e.at);
      for (const walks of asked.walk ? [false, true] : [false]) {
        const how = `${e.title}, ${walks ? "walking" : "standing"}`;
        await her.put({ at: toward(on, off, -1.2) });
        await seconds(0.5);
        const missed = her.floorsMissed;
        const long = flat(on, off);
        let odd = 0;
        let steps = 0;
        let sunk = 0;
        await first(
          async () => {
            if (walks) return her.walk({ path: [toward(off, on, -1.5)] });
            await her.walk({ path: [toward(on, off, 1.6)] });
            await until(() => flat(here(her.at), off) < 1.2, {
              within: long / Math.max(0.2, Math.abs(e.speed)) + 25,
            });
          },
          async () => {
            for (;;) {
              await seconds(0.1);
              const part = flat(here(her.at), on) / long;
              if (part < 0.2 || part > 0.8 || flat(here(her.at), off) > long) continue;
              steps++;
              if (!walks && her.mode !== "stand") odd++;
              sunk = Math.max(sunk, Math.abs(her.floorGap));
            }
          },
        ).catch((x: Error) => fault(`${how}: ${x.message}`, her));
        if (her.floorsMissed > missed) fault(`${how}: went through a step`, her);
        if (odd > steps * 0.2 && steps > 5)
          fault(`${how}: "${her.mode}" for ${odd} of ${steps} looks, though nobody pressed anything`, e);
        if (sunk > 0.25) fault(`${how}: her feet are ${sunk.toFixed(2)} m from the step`, e, sunk);
        await seconds(1);
        const past = flat(here(her.at), off);
        if (past > 3 || Math.abs(her.at.y - off.y) > 0.5)
          fault(`${how}: she ended ${past.toFixed(1)} m from its end`, her, past);
        log(how, `${steps ? "rode it" : "never got on"}, feet within ${sunk.toFixed(2)} m`);
        await her.stop();
      }
    }
  },
});
