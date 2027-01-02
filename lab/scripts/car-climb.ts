import { ask, script } from "lab";
import { far, here } from "./lib/route";

export default script({
  name: "Climb each car",
  about:
    "Runs up to every sort of car from the front, the back and both sides, and says where she gets on and where she doesn't",
  asks: {
    most: ask.number("How many cars", { start: 6, min: 1, max: 100 }),
    within: ask.number("How far from her to look for them, in metres", { start: 400, min: 1, max: 5000 }),
    deep: ask.number("How far a limb may be inside, in metres", { start: 0.08, min: 0, max: 1 }),
  },
  async run({ people: { her }, vehicles, asked, keys, seconds, until, log, fault }) {
    await her.play();
    const cars = vehicles
      .near(her, asked.within)
      .filter((v) => v.type === "car" && Math.abs(v.speed) < 0.1 && !v.driver);
    if (!cars.length) throw new Error("no car stands still near her");
    for (const car of cars.slice(0, asked.most)) {
      const said: string[] = [];
      for (const [side, turn] of [
        ["front", 0],
        ["left", 90],
        ["back", 180],
        ["right", 270],
      ] as const) {
        const a = ((car.heading + turn) * Math.PI) / 180;
        const at = (m: number) => ({
          x: car.at.x + Math.sin(a) * m,
          y: car.at.y,
          z: car.at.z + Math.cos(a) * m,
        });
        await her.put({ at: at(4.5) });
        if (far(here(her.at), at(4.5)) > 1.5) {
          said.push(`${side}: no room`);
          continue;
        }
        await seconds(0.3);
        const floor = her.at.y;
        let high = 0;
        let deep = 0;
        let limb = "";
        void her.walk({ path: [at(0)], run: true }).catch(() => undefined);
        await until(() => her.speed < 0.1 || far(here(her.at), car.at) < 1.6, { within: 6 }).catch(
          () => undefined,
        );
        for (let go = 0; go < 3; go++) {
          await keys.press("Space", { for: 0.1 });
          for (let i = 0; i < 50; i++) {
            await seconds(0.02);
            high = Math.max(high, her.at.y - floor);
            if (her.limbThrough > deep) {
              deep = her.limbThrough;
              limb = her.limb;
            }
          }
        }
        await seconds(0.7);
        const on = her.standingOn?.name === car.name;
        said.push(
          `${side}: ${on ? `up, ${(her.at.y - floor).toFixed(2)} m` : high > 0.7 ? "up and off again" : "not up"}`,
        );
        if (deep > asked.deep)
          fault(
            `${car.name} from the ${side}: ${deep.toFixed(2)} m of a limb went through something: ${limb}`,
            car,
            deep,
          );
        await her.stop();
      }
      log(car.name, said.join(", "));
      if (!said.some((s) => s.includes("up,"))) fault(`nobody gets onto ${car.name}`, car);
    }
  },
});
