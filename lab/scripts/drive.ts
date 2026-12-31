import { ask, script } from "lab";
import { straight } from "./lib/open";
import { far, here } from "./lib/route";

export default script({
  name: "Drive a set loop",
  about:
    "Speeds up, brakes, and goes round to the left and to the right, with speed, revs, gear and pushes charted",
  asks: {
    place: ask.text("One of the lab's places to drive near. Empty is where the car stands"),
    look: ask.number("How far round to look for a clear straight, in metres. 0 drives from where it stands", {
      start: 150,
      min: 0,
      max: 1000,
    }),
    run: ask.number("How long to speed up for, in seconds", { start: 8, min: 1, max: 60 }),
    round: ask.number("How far to go round each way, in degrees", { start: 360, min: 0, max: 3600 }),
    turn: ask.number("How far the stick goes over in the turns, 0 to 1", { start: 0.45, min: 0.05, max: 1 }),
  },
  async run({
    vehicles,
    pad,
    clock,
    ray,
    asked,
    act,
    keep,
    seconds,
    until,
    step,
    together,
    log,
    fault,
    save,
  }) {
    if (asked.place) await act("world.go", { place: asked.place });
    const car = vehicles.mine;
    await car.drive();
    const clear = asked.look ? straight(ray, here(car.at), { within: asked.look }) : null;
    if (clear) {
      car.at = clear.at;
      car.heading = clear.heading;
      log(
        `from ${clear.at.x.toFixed(0)}, ${clear.at.z.toFixed(0)}, with ${clear.long.toFixed(0)} m clear ahead`,
      );
    }
    await seconds(0.5);
    keep(() => ({
      speed: car.speed,
      rpm: car.rpm,
      gear: car.gear,
      forward: car.gForward,
      side: car.gSide,
      grip: car.grip,
    }));
    const rows = ["seconds,part,speed,rpm,gear,forward_g,side_g,grip,x,z"];
    const best = { speed: 0, forward: 0, side: 0, stop: 0, grip: 0 };
    const from = clock.time;
    let part = "speeding up";
    let over = false;
    let shifts = 0;
    car.on("shift", (s) => {
      shifts++;
      log(`${(clock.time - from).toFixed(2)} s: gear ${s.from} to ${s.to} at ${car.speed.toFixed(0)} km/h`);
    });
    car.on("touch", (t) => {
      if (t.side === "side" && t.speed > 1)
        fault(`hit ${t.other.name} (${t.material}) while ${part}`, car, t.speed);
    });
    const watch = async (): Promise<void> => {
      while (!over) {
        best.speed = Math.max(best.speed, car.speed);
        best.forward = Math.max(best.forward, car.gForward);
        best.stop = Math.min(best.stop, car.gForward);
        best.side = Math.max(best.side, Math.abs(car.gSide));
        best.grip = Math.max(best.grip, car.grip);
        rows.push(
          [
            clock.time - from,
            part,
            car.speed,
            car.rpm,
            car.gear,
            car.gForward,
            car.gSide,
            car.grip,
            car.at.x,
            car.at.z,
          ]
            .map((v) => (typeof v === "number" ? v.toFixed(3) : v))
            .join(","),
        );
        await step(3);
      }
    };
    const halt = async (): Promise<void> => {
      pad.rightTrigger = 0;
      pad.leftTrigger = 1;
      const v = car.speed;
      const t = clock.time;
      await until(() => car.speed < 1, { within: 30 });
      pad.leftTrigger = 0;
      if (v > 5) log(`from ${v.toFixed(0)} km/h to a stand in ${(clock.time - t).toFixed(1)} s`);
      await seconds(0.6);
    };
    const drive = async (): Promise<void> => {
      let fifty = 0;
      pad.rightTrigger = 1;
      const t = clock.time;
      while (clock.time - t < asked.run) {
        // Room is kept to brake in: at 7 m/s² from the speed it has.
        const v = car.speed / 3.6;
        if (clear && far(here(car.at), clear.at) + (v * v) / 14 + 6 > clear.long) break;
        await step();
        if (!fifty && car.speed >= 50) fifty = clock.time - t;
      }
      if (fifty) log(`0 to 50 km/h in ${fifty.toFixed(1)} s`);
      part = "braking";
      await halt();
      for (const [name, way] of [
        ["left", -1],
        ["right", 1],
      ] as const) {
        part = `going round to the ${name}`;
        let turned = 0;
        let was = car.heading;
        pad.leftStick.set(way * asked.turn, 0);
        const t = clock.time;
        while (turned < asked.round && clock.time - t < 40) {
          pad.rightTrigger = car.speed < 22 ? 0.5 : 0.1;
          await step();
          turned += Math.abs(((car.heading - was + 540) % 360) - 180);
          was = car.heading;
        }
        pad.leftStick.set(0, 0);
        if (turned < asked.round)
          fault(`it turned only ${turned.toFixed(0)}° to the ${name} in 40 s`, car, turned);
        await halt();
      }
      over = true;
    };
    await together(watch, drive);
    log(
      `at most ${best.speed.toFixed(0)} km/h, ${best.forward.toFixed(2)} g speeding up, ${(-best.stop).toFixed(2)} g braking, ${best.side.toFixed(2)} g to the side, ${Math.round(best.grip * 100)}% of the grip, ${shifts} shifts`,
    );
    await save("drive.csv", rows.join("\n"));
  },
});
