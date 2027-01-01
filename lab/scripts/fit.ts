import { ask, script } from "lab";

export default script({
  name: "Does this world fit",
  about: "Goes to every place and sets the tiles, the rays' room, lamps and memory against their limits",
  asks: {
    full: ask.number("How full the rays' room for the town may be, 0 to 1", { start: 0.9, min: 0, max: 1 }),
    memory: ask.number("The most memory the game may take, in MB", { start: 6000, min: 100, max: 100000 }),
    card: ask.number("The most the rays may take on the card, in MB", { start: 512, min: 1, max: 100000 }),
    lamps: ask.number("The most lamps", { start: 4096, min: 1, max: 1000000 }),
  },
  async run({ world, rays, memory, tiles, asked, act, seconds, until, log, fault, save }) {
    const most = { full: 0, missing: 0, left: 0, triangles: 0, rays: 0, page: 0, lamps: 0 };
    const at = { full: "", missing: "", left: "" };
    const rows = ["place,tiles,rays_full,tiles_missing,moving_left_out,ray_triangles,rays_mb,page_mb,lamps"];
    for (const place of world.places as readonly string[]) {
      await act("world.go", { place });
      await seconds(0.5);
      await until(() => world.idle, { within: 60 });
      for (const k of ["full", "missing", "left"] as const)
        if (rays[k] > most[k]) {
          most[k] = rays[k];
          at[k] = place;
        }
      most.triangles = Math.max(most.triangles, rays.triangles);
      most.rays = Math.max(most.rays, memory.rays);
      most.page = Math.max(most.page, memory.page);
      most.lamps = Math.max(most.lamps, rays.lamps);
      rows.push(
        [
          place.replace(/,/g, " "),
          world.tiles,
          rays.full.toFixed(3),
          rays.missing,
          rays.left,
          rays.triangles,
          memory.rays.toFixed(0),
          memory.page.toFixed(0),
          rays.lamps,
        ].join(","),
      );
    }
    log(
      `tiles: ${world.tiles} of ${world.tilesOf}, the biggest ${Math.max(...tiles.all().map((t) => t.triangles)).toLocaleString("en")} triangles`,
    );
    log(
      `rays: ${Math.round(most.full * 100)}% full, ${most.triangles.toLocaleString("en")} triangles, ${most.rays.toFixed(0)} MB`,
    );
    log(`moving parts: ${most.left} left out at worst, room for ${rays.most}`);
    log(`lamps: ${most.lamps}. The game itself: ${most.page.toFixed(0)} MB`);
    if (most.missing)
      fault(
        `${most.missing} tiles have no light or reflections at ${at.missing}: the rays are full`,
        undefined,
        most.missing,
      );
    if (most.full > asked.full)
      fault(`the rays' room is ${Math.round(most.full * 100)}% taken at ${at.full}`, undefined, most.full);
    if (most.left)
      fault(`${most.left} moving parts are missing from reflections at ${at.left}`, undefined, most.left);
    if (most.rays > asked.card)
      fault(`the rays take ${most.rays.toFixed(0)} MB on the card`, undefined, most.rays);
    if (most.page > asked.memory) fault(`the game takes ${most.page.toFixed(0)} MB`, undefined, most.page);
    if (most.lamps > asked.lamps) fault(`there are ${most.lamps} lamps`, undefined, most.lamps);
    await save("fit.csv", rows.join("\n"));
  },
});
