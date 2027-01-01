import { ask, script } from "lab";

export default script({
  name: "Up and down the stairs",
  about: "Goes up and down between two places on foot, and lists every time a floor is missed",
  asks: {
    place: ask.text("One of the lab's places to go to first. Empty stays here"),
    from: ask.text("Where to begin: x,y,z, or a thing by name. Empty is where she stands"),
    to: ask.text("Where to go: x,y,z, or a thing by name", { must: true }),
    trips: ask.number("How many times up and down", { start: 3, min: 1, max: 1000 }),
    run: ask.yes("Run all the way", { start: true }),
  },
  async run({ people, asked, act, get, route, fault, log, keep }) {
    const { her } = people;
    if (asked.place) await act("world.go", { place: asked.place });
    const place = (words: string) => {
      const n = words.split(",").map(Number);
      if (n.length === 3 && n.every((v) => Number.isFinite(v))) return { x: n[0]!, y: n[1]!, z: n[2]! };
      const p = get(`${words}.at`) as { x: number; y: number; z: number };
      return { x: p.x, y: p.y, z: p.z };
    };
    const from = asked.from ? place(asked.from) : { x: her.at.x, y: her.at.y, z: her.at.z };
    const to = place(asked.to);
    if (!route(from, to)) throw new Error("there is no way on foot between them");
    await her.put({ at: from });
    keep(() => ({ height: her.at.y, speed: her.speed }));
    her.on("fall", (e) => fault(`fell ${e.height.toFixed(2)} m`, her, e.height));
    await her.goTo({ to: from, run: asked.run });
    const before = her.floorsMissed;
    for (let trip = 1; trip <= asked.trips; trip++) {
      await her.goTo({ to, run: asked.run });
      await her.goTo({ to: from, run: asked.run });
      log("trip", trip, "floors missed", her.floorsMissed - before);
    }
  },
});
