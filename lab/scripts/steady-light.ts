import { ask, script } from "lab";

export default script({
  name: "Light stays as it is when things load",
  about:
    "Holds the world still, takes a picture, loads a piece of the town again, and says how far the next picture differs",
  asks: {
    tiles: ask.number("How many of the nearest tiles to load again, one after another", {
      start: 3,
      min: 1,
      max: 50,
    }),
    settle: ask.number("Seconds after loading before the second picture", { start: 0, min: 0, max: 30 }),
    off: ask.number("How far a picture may differ on the whole, from 0 to 255", {
      start: 0.6,
      min: 0,
      max: 255,
    }),
  },
  async run({ tiles, sky, picture, rays, asked, shot, compare, seconds, step, until, log, fault }) {
    if (!picture.drawn)
      throw new Error("this compares pictures, and nothing is drawn in this game: start it with --draws");
    const was = sky.passing;
    sky.passing = 0;
    try {
      const first = await shot("before");
      const same = await compare(first, await shot("again"));
      log(
        `two pictures of the same moment differ by ${same.mean.toFixed(2)}: what is over that is the loading`,
      );
      const near = tiles.all((t) => t.loaded).sort((a, b) => a.far - b.far);
      for (const tile of near.slice(0, asked.tiles)) {
        const had = rays.revision;
        void tile.reload().catch(() => undefined);
        await step(2);
        const without = await compare(first, await shot(`${tile.name}-loading`, { quick: true }));
        await until(() => tile.loaded, { within: 60 });
        if (asked.settle) await seconds(asked.settle);
        const d = await compare(first, await shot(`${tile.name}-back`));
        log(
          `${tile.name}, ${tile.far.toFixed(0)} m off: ${without.mean.toFixed(2)} while it was away, ${d.mean.toFixed(2)} once back, the rays changed ${rays.revision - had} times`,
        );
        if (d.mean - same.mean > asked.off)
          fault(
            `the picture isn't what it was after ${tile.name} loaded: ${d.mean.toFixed(2)} on the whole, ${(d.changed * 100).toFixed(1)}% of it changed`,
            tile,
            d.mean,
          );
      }
    } finally {
      sky.passing = was;
    }
  },
});
