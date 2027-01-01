import { ask, script } from "lab";

export default script({
  name: "Press every button",
  about: "Presses each button of the lab's panel, and lists any that fail or that light no differently",
  asks: {
    skip: ask.text("Groups to leave alone, with commas between", {
      start: "worlds, graphics, bench, copy, copy2, fine, pages, gear",
    }),
    only: ask.text("Only groups with this in their name. Empty is all of them"),
    wait: ask.number("Seconds between them", { start: 0.1, min: 0, max: 10 }),
  },
  async run({ controls, clock, asked, seconds, log, fault }) {
    const skip = new Set(asked.skip.split(",").map((s) => s.trim()));
    let n = 0;
    let bad = 0;
    for (const c of controls.all((q) => !skip.has(q.name) && q.name.includes(asked.only))) {
      const was = c.shows;
      const slider = /^(-?[\d.]+) to (-?[\d.]+)$/.exec(c.choices);
      const choices = slider ? [slider[1]!, slider[2]!] : c.choices.split(" | ").filter(Boolean);
      for (const choice of choices) {
        n++;
        const step = clock.step;
        try {
          await c.press({ choice });
          await seconds(asked.wait);
          if (choices.length > 1 && !c.shows.includes(choice) && c.shows === was && choice !== was) {
            bad++;
            fault(`${c.name}: "${choice}" was pressed and "${c.shows}" is still lit`, c);
          }
        } catch (e) {
          bad++;
          fault(`${c.name}: "${choice}" failed after ${clock.step - step} steps: ${(e as Error).message}`, c);
        }
      }
      if (was) await c.press({ choice: was }).catch(() => undefined);
    }
    log(`${n} buttons pressed, ${bad} to look at`);
  },
});
