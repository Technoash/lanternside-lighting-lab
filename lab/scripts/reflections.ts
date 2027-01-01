import { ask, script } from "lab";

interface Row {
  readonly kind: string;
  readonly asked: number;
  readonly kept: number;
}

export default script({
  name: "What reflections leave out",
  about:
    "Counts the moving parts that light and reflections are asked to hold, by kind, and how many don't fit",
  asks: {
    places: ask.text("Places to look from, with a semicolon between. Empty is every one of the lab's places"),
    seconds: ask.number("How long at each, in seconds", { start: 3, min: 0.1, max: 600 }),
    order: ask.text("Hand them over in another order, by kind and comma. Empty is the lab's own"),
  },
  async run({ rays, world, asked, act, seconds, log, fault, save }) {
    const all = asked.places
      ? asked.places.split(";").map((p) => p.trim())
      : (world.places as readonly string[]).slice();
    const was = rays.order;
    const rows = ["place,kind,asked,kept,left"];
    const worst = new Map<string, number>();
    if (asked.order) rays.order = asked.order;
    try {
      for (const place of all) {
        await act("world.go", { place });
        let most = -1;
        let then: readonly Row[] = [];
        for (let t = 0; t < asked.seconds; t += 0.5) {
          await seconds(0.5);
          if (rays.left <= most) continue;
          most = rays.left;
          then = rays.byKind as unknown as readonly Row[];
        }
        for (const r of then) {
          rows.push([place, r.kind, r.asked, r.kept, r.asked - r.kept].join(","));
          if (r.asked > r.kept) worst.set(r.kind, Math.max(worst.get(r.kind) ?? 0, r.asked - r.kept));
        }
        const out = then.filter((r) => r.asked > r.kept).map((r) => `${r.asked - r.kept} of ${r.kind}`);
        if (most > 0) fault(`${place}: no room for ${out.join(", ")}`, undefined, most);
      }
    } finally {
      rays.order = was;
    }
    log(`room for ${rays.most} moving parts. ${all.length} places looked at`);
    for (const [k, n] of [...worst].sort((a, b) => b[1] - a[1])) log(`${k}: ${n} left out at worst`);
    if (!worst.size) log("everything fitted, everywhere");
    await save("reflections.csv", rows.join("\n"));
  },
});
