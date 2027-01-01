import { ask, script } from "lab";
import { landing } from "./lib/lift";
import { here } from "./lib/route";

export default script({
  name: "A ride in a lift, filmed",
  about: "She calls a lift, gets in, rides to the top and walks out, with the camera set for each part",
  film: { size: "1280x720", fps: 30 },
  asks: {
    lift: ask.text("Which lift, by its name. Empty is the first"),
    floor: ask.text("Which floor to go to. Empty is the top one"),
  },
  async run({ people: { her }, lifts, camera, asked, ray, together, until, seconds, log }) {
    const lift = asked.lift ? lifts.named(asked.lift) : lifts.all().find((l) => !l.outOfService);
    if (!lift) throw new Error("there is no lift here");
    const floors = lift.floors.split(", ");
    const to = asked.floor || (floors.at(-1) ?? "");
    await her.play();
    await lift.call({ floor: lift.floor });
    const car = here(lift.at);
    const out = landing(ray, lift, 3) ?? landing(ray, lift, 1.8);
    if (!out) throw new Error(`there is no floor before ${lift.title}`);
    await until(() => lift.door < 0.05, { within: 30 });
    const side = { x: (out.z - car.z) * 0.5, z: (car.x - out.x) * 0.5 };
    await her.put({ at: out, facing: (Math.atan2(car.x - out.x, car.z - out.z) * 180) / Math.PI });
    await camera.put({
      at: {
        x: out.x + side.x + (out.x - car.x) * 0.5,
        y: out.y + 1.6,
        z: out.z + side.z + (out.z - car.z) * 0.5,
      },
      look: { ...car, y: car.y + 1.2 },
      lens: 28,
    });
    await seconds(1);
    log("calls it");
    await lift.call({ floor: lift.floor });
    await her.walk({ path: [car] });
    log("rides");
    await together(
      () => lift.go({ floor: to }),
      () => camera.follow({ what: her, back: 0.8, up: 1.7, side: 0.7 }).then(() => seconds(3)),
    );
    log(`is at ${lift.floor}, ${lift.height.toFixed(1)} m up`);
    await camera.release();
    const top = lift.at;
    await her.walk({ path: [{ x: out.x, y: top.y, z: out.z }] });
    await seconds(1);
    log("walks out");
  },
});
