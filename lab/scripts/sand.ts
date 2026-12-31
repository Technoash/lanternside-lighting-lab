import { ask, script } from "lab";

export default script({
  name: "Sand where there is no beach",
  about:
    "Finds everything made of sand that isn't by the water, and any other material you name, wherever it is",
  asks: {
    word: ask.text("Another material to look for underfoot, by part of its name. Empty is only sand"),
    most: ask.number("How many places to list", { start: 20, min: 1, max: 1000 }),
  },
  async run({ checks, findings, areas, ray, asked, log, fault }) {
    const sand = checks.named("sand");
    await sand.run();
    log(`${sand.found} places have sand that isn't beach. ${sand.notes}`);
    for (const f of findings.all((q) => q.check === sand.name).slice(0, asked.most))
      fault(`${f.where}: ${f.says}`, f, f.size);
    const word = asked.word.trim().toLowerCase();
    if (!word) return;
    const rooms = areas.all((a) => a.level === "room");
    const found = rooms.filter((r) =>
      ray({ x: r.at.x, y: r.at.y + 1.4, z: r.at.z }, { x: r.at.x, y: r.at.y - 0.6, z: r.at.z })
        ?.material.toLowerCase()
        .includes(word),
    );
    log(`${found.length} of ${rooms.length} rooms have a floor with "${asked.word}" in its name`);
    for (const r of found.slice(0, asked.most))
      log(r.title, `${r.at.x.toFixed(1)}, ${r.at.y.toFixed(1)}, ${r.at.z.toFixed(1)}`);
  },
});
