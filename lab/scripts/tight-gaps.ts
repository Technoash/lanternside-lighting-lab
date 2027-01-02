import { ask, script } from "lab";
import { floorOf } from "./lib/grid";
import { far, here, long } from "./lib/route";

export default script({
  name: "Walk between the furniture",
  about: "Walks from one side of each living room to the other and lists where she is held up",
  asks: {
    rooms: ask.text("Rooms with this in their name or use", { start: "living" }),
    most: ask.number("How many rooms", { start: 12, min: 1, max: 1000 }),
    ways: ask.number("How many places in each", { start: 5, min: 2, max: 40 }),
  },
  async run({ people: { her }, areas, checks, asked, route, ray, log, fault }) {
    await checks.named("tight-gaps").run();
    const word = asked.rooms.toLowerCase();
    const rooms = areas
      .all((a) => a.level === "room" && `${a.title} ${a.use}`.toLowerCase().includes(word))
      .slice(0, asked.most);
    if (!rooms.length)
      log(`No room here has "${asked.rooms}" in its name. The check for gaps has looked at all of them`);
    for (const room of rooms) {
      const spots = floorOf(room.at, 5, 5, 3).filter((p) => {
        const hit = ray({ x: p.x, y: p.y + 1.2, z: p.z }, { x: p.x, y: p.y - 0.6, z: p.z });
        return hit && Math.abs(hit.at.y - room.at.y) < 0.35;
      });
      let went = 0;
      let held = 0;
      for (let i = 0; i + 1 < Math.min(spots.length, asked.ways + 1); i++) {
        const a = spots[i]!;
        const b = spots[(i * 4 + 5) % spots.length]!;
        const way = far(a, b) > 1 ? route(a, b) : null;
        if (!way || long(way) > 25) continue;
        await her.put({ at: a });
        const start = here(her.at);
        await her.goTo({ to: b }).then(
          () => went++,
          (e: Error) => {
            held++;
            fault(`${room.title}: ${e.message}`, her, far(start, here(her.at)));
          },
        );
      }
      log(room.title, `${went} ways walked, held up on ${held}`);
    }
  },
});
