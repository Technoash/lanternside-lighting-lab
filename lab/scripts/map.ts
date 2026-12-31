import { ask, script } from "lab";
import type { Point } from "lab";

export default script({
  name: "Check the whole map",
  about:
    "Runs every map check and gives one list of faults, the worst of each first, with pictures where they are drawn",
  asks: {
    each: ask.number("How many to list from each check", { start: 5, min: 1, max: 1000 }),
    pictures: ask.number("How many of those to take a picture of", { start: 1, min: 0, max: 20 }),
  },
  async run({ checks, findings, picture, asked, shot, log, fault, save }) {
    const rows = ["check,size,unit,where,like,x,y,z,says"];
    // Some faults are of a name or a material, and have no place.
    const place = (f: { readonly at: Point }): Point | null => f.at;
    for (const c of checks.all()) {
      await c.run().catch((e: Error) => log(`${c.name} could not run: ${e.message}`));
      const all = findings.all((f) => f.check === c.name);
      log(
        `${c.name}: ${c.state === "done" ? c.found : c.state}${c.found ? `, worst ${Number(c.worst.toPrecision(3))} ${c.unit}` : ""}`,
      );
      for (const f of all)
        rows.push(
          [
            c.name,
            f.size,
            c.unit,
            `"${f.where}"`,
            f.like,
            place(f)?.x.toFixed(2) ?? "",
            place(f)?.y.toFixed(2) ?? "",
            place(f)?.z.toFixed(2) ?? "",
            `"${f.says.replace(/"/g, "'")}"`,
          ].join(","),
        );
      for (const [i, f] of all.slice(0, asked.each).entries()) {
        fault(`${c.name}, ${f.where}: ${f.says}`, place(f) ? f : undefined, f.size);
        if (!picture.drawn || i >= asked.pictures || !place(f)) continue;
        await f.look();
        await shot(f.name);
      }
    }
    await save("faults.csv", rows.join("\n"));
  },
});
