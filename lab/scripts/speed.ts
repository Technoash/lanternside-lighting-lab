import { ask, script } from "lab";

export default script({
  name: "How fast it is, place by place",
  about: "Times the same places in the same way each time, slowest first",
  asks: {
    places: ask.text("Places to time, with a semicolon between. Empty is every one of the lab's places"),
    seconds: ask.number("How long to time each, in seconds", { start: 3, min: 0.5, max: 120 }),
    settle: ask.number("How long to wait first, in seconds", { start: 2, min: 0, max: 60 }),
    most: ask.number("More milliseconds a picture than this is too slow", { start: 33, min: 0.1, max: 1000 }),
  },
  async run({
    world,
    frame,
    picture,
    areas,
    rays,
    camera,
    asked,
    act,
    step,
    seconds,
    clock,
    log,
    fault,
    save,
  }) {
    const all = asked.places
      ? asked.places.split(";").map((p) => p.trim())
      : (world.places as readonly string[]).slice();
    const drawn = picture.drawn;
    if (!drawn) log("nothing is drawn in this game, so this times only the working out of the game itself");
    const rows = ["place,picture_ms,worst_ms,card_ms,game_ms,triangles,moving_left_out,room"];
    const times: { place: string; ms: number; game: number }[] = [];
    void frame.game;
    for (const place of all) {
      await act("world.go", { place });
      await seconds(asked.settle);
      let ms = 0;
      let card = 0;
      let game = 0;
      let worst = 0;
      let n = 0;
      const end = clock.time + asked.seconds;
      while (clock.time < end) {
        await step(5);
        ms += frame.ms;
        card += frame.card;
        game += frame.game;
        worst = Math.max(worst, frame.ms);
        n++;
      }
      const mean = (drawn ? ms : game) / n;
      times.push({ place, ms: mean, game: game / n });
      const now = areas.here;
      rows.push(
        [
          place.replace(/,/g, " "),
          (ms / n).toFixed(2),
          worst.toFixed(2),
          (card / n).toFixed(2),
          (game / n).toFixed(2),
          picture.triangles,
          rays.left,
          (now?.title ?? camera.room).replace(/,/g, " "),
        ].join(","),
      );
      if (mean > asked.most) fault(`${place}: ${mean.toFixed(1)} ms a picture`, camera.at, mean);
    }
    times.sort((a, b) => b.ms - a.ms);
    for (const t of times.slice(0, 12))
      log(
        `${t.place}: ${t.ms.toFixed(1)} ms${drawn ? `, ${t.game.toFixed(1)} of it working out the game` : ""}`,
      );
    await save("speed.csv", rows.join("\n"));
  },
});
