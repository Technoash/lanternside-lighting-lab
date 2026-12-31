import { ask, script } from "lab";

export default script({
  name: "What each effect costs, indoors and out",
  about: "Switches each effect off in turn at a few places, and says how many milliseconds come back",
  asks: {
    places: ask.text("Places to try, with a semicolon between. Empty is the lab's first three"),
    seconds: ask.number("How long to time each, in seconds", { start: 1.5, min: 0.2, max: 60 }),
  },
  async run({ world, picture, frame, asked, act, seconds, step, clock, log, save }) {
    if (!picture.drawn)
      throw new Error("this times the picture, and nothing is drawn in this game: start it with --draws");
    const all = asked.places
      ? asked.places.split(";").map((p) => p.trim())
      : (world.places as readonly string[]).slice(0, 3);
    const p = picture;
    const was = { bounce: p.bounce, denoise: p.denoise, light: p.light };
    const effects: [string, off: () => void, on: () => void][] = [
      ["reflections", () => (p.mirrors = false), () => (p.mirrors = true)],
      ["bounced light", () => (p.bounce = 0), () => (p.bounce = was.bounce)],
      ["smoothing of light", () => (p.denoise = 0), () => (p.denoise = was.denoise)],
      ["light for every pixel", () => (p.light = "4"), () => (p.light = was.light)],
      ["haze", () => (p.haze = false), () => (p.haze = true)],
      ["glow", () => (p.glow = false), () => (p.glow = true)],
      ["grass", () => (p.grass = false), () => (p.grass = true)],
      ["the camera's finish", () => (p.finish = false), () => (p.finish = true)],
      ["her and him", () => (p.people = false), () => (p.people = true)],
      ["the crowd", () => (p.crowd = false), () => (p.crowd = true)],
    ];
    const time = async (): Promise<number> => {
      await step(20);
      let sum = 0;
      let n = 0;
      const end = clock.time + asked.seconds;
      while (clock.time < end) {
        await step();
        sum += frame.ms;
        n++;
      }
      return sum / n;
    };
    const rows = ["place,effect,with_ms,without_ms,saved_ms"];
    for (const place of all) {
      await act("world.go", { place });
      await seconds(2);
      const saved: [string, number][] = [];
      for (const [name, off, on] of effects) {
        const a = await time();
        off();
        const b = await time().finally(on);
        const c = await time();
        const full = (a + c) / 2;
        saved.push([name, full - b]);
        rows.push(
          [place.replace(/,/g, " "), name, full.toFixed(2), b.toFixed(2), (full - b).toFixed(2)].join(","),
        );
      }
      saved.sort((a, b) => b[1] - a[1]);
      log(
        `${place}: ${saved
          .slice(0, 5)
          .map(([n, ms]) => `${n} ${ms.toFixed(1)} ms`)
          .join(", ")}`,
      );
    }
    await save("effects.csv", rows.join("\n"));
  },
});
