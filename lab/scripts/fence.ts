import { ask, script } from "lab";
import { around, steps } from "./lib/grid";
import { here, placeOf, toward } from "./lib/route";

export default script({
  name: "Jump at a fence from every side",
  about:
    "Runs and jumps at something from many angles and distances, and looks for a leg or an arm inside it",
  asks: {
    at: ask.text("What to jump at: x,y,z, or a thing by its name. Empty is what is nearest in front of her"),
    angles: ask.number("From how many sides", { start: 8, min: 1, max: 72 }),
    offs: ask.number("At how many distances from it", { start: 4, min: 1, max: 20 }),
    deep: ask.number("How far a limb may be inside, in metres", { start: 0.06, min: 0, max: 1 }),
  },
  async run({ people: { her }, asked, get, ray, keys, seconds, until, log, fault }) {
    await her.play();
    let middle = here(her.at);
    if (asked.at) middle = placeOf(get, asked.at);
    else {
      const a = (her.facing * Math.PI) / 180;
      const eye = { x: middle.x, y: middle.y + 0.7, z: middle.z };
      const hit = ray(eye, { x: eye.x + Math.sin(a) * 12, y: eye.y, z: eye.z + Math.cos(a) * 12 });
      if (!hit) throw new Error("there is nothing in front of her within 12 m: say --at");
      middle = { x: hit.at.x, y: middle.y, z: hit.at.z };
    }
    let worst = 0;
    let tries = 0;
    let over = 0;
    for (const from of around(middle, 4, asked.angles)) {
      for (const off of steps(0.7, 1.6, asked.offs)) {
        await her.put({ at: from });
        if (Math.abs(her.at.y - middle.y) > 1.2) continue;
        await seconds(0.3);
        tries++;
        let deep = 0;
        let limb = "";
        const beyond = toward(middle, from, -2.5);
        void her.walk({ path: [beyond], run: true }).catch(() => undefined);
        await until(() => Math.hypot(her.at.x - middle.x, her.at.z - middle.z) < off || her.speed < 0.05, {
          within: 6,
        }).catch(() => undefined);
        await keys.press("Space", { for: 0.1 });
        for (let i = 0; i < 75; i++) {
          await seconds(0.02);
          if (her.limbThrough > deep) {
            deep = her.limbThrough;
            limb = her.limb;
          }
        }
        await seconds(1);
        if (her.limbThrough > asked.deep)
          fault(`left standing with a limb inside: ${her.limb}`, her, her.limbThrough);
        else if (deep > asked.deep) fault(`${limb} went ${deep.toFixed(2)} m in, on the way over`, her, deep);
        worst = Math.max(worst, deep);
        const passed =
          (her.at.x - middle.x) * (from.x - middle.x) + (her.at.z - middle.z) * (from.z - middle.z) < 0;
        if (passed) over++;
        await her.stop();
      }
    }
    log(`${tries} jumps, ${over} got over, the deepest limb ${worst.toFixed(2)} m in`);
  },
});
