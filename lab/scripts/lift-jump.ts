import { ask, script } from "lab";

export default script({
  name: "Jump in a moving lift",
  about: "Jumps in a lift at many moments of its ride and at many places in the car, and lists every fall",
  asks: {
    place: ask.text("One of the lab's places to go to first. Empty stays here"),
    lift: ask.text("Which lift, by its name. Empty is the nearest"),
    jumps: ask.number("How many jumps", { start: 20, min: 1, max: 2000 }),
    edge: ask.number("How far from the middle of the car to go, in metres", { start: 0.75, min: 0, max: 2 }),
  },
  async run({ people, lifts, asked, act, seconds, until, log, fault, keep }) {
    const { her } = people;
    if (asked.place) await act("world.go", { place: asked.place });
    const nearest = lifts.all().sort((a, b) => far(a.at, her.at) - far(b.at, her.at))[0];
    const lift = asked.lift ? lifts.named(asked.lift) : nearest;
    if (!lift) throw new Error("there is no lift in this world");
    const floors = lift.floors.split(",").map((f) => f.trim());
    keep(() => ({ height: her.at.y - lift.at.y, speed: lift.speed }));
    let falls = 0;
    let through = 0;
    let waited = 0;
    for (let i = 0; i < asked.jumps; i++) {
      // Round the car, from the middle out to the edge and back, each at a later moment of the ride.
      const turn = i * 2.4;
      const out = (asked.edge * (i % 4)) / 3;
      const moment = (i * 0.137) % 1.6;
      const from = floors[i % 2 === 0 ? 0 : floors.length - 1]!;
      const to = floors[i % 2 === 0 ? floors.length - 1 : 0]!;
      if (lift.floor !== from || lift.speed !== 0) await lift.go({ floor: from });
      const spot = { x: lift.at.x + Math.cos(turn) * out, y: lift.at.y, z: lift.at.z + Math.sin(turn) * out };
      await her.put({ at: { x: lift.at.x, y: lift.at.y, z: lift.at.z } });
      await her.walk({ path: [spot] }).catch(() => log("as near the wall as she gets"));
      await seconds(0.3);
      const missed = her.floorsMissed;
      void lift.go({ floor: to }).catch((e: Error) => log("the lift:", e.message));
      // Close to the doors she keeps them open, as anybody would, and the lift waits.
      const off = await until(() => Math.abs(lift.speed) > 0.05, { within: 30 }).then(
        () => true,
        () => false,
      );
      if (!off) {
        waited++;
        await her.put({ at: { x: lift.at.x, y: lift.at.y, z: lift.at.z } });
        await until(() => Math.abs(lift.speed) > 0.05, { within: 60 });
        await until(() => lift.speed === 0, { within: 120 });
        continue;
      }
      await seconds(moment);
      await her.jump();
      await seconds(1);
      const gap = Math.abs(her.at.y - lift.at.y);
      if (gap > 0.5) {
        falls++;
        fault(`left behind by the lift, ${moment.toFixed(2)} s into the ride`, spot, gap);
      } else if (her.floorsMissed > missed) through++;
      await until(() => lift.speed === 0, { within: 120 });
    }
    log(
      `${asked.jumps - waited} jumps in ${lift.title}, ${falls} falls, and ${through} times the floor went through her and she stayed on it`,
    );
  },
});

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
