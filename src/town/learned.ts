// What was learned (learned-movement). It is how everybody moves, unless the page's address asks for another way.
//   ?moves=old       everything moves as it did before, as written
//   ?moves=learned   the same as asking for nothing: the whole scheme as chosen (SCHEME below): today the chosen numbers (tune.ts CHOSEN)
//   ?moves=evolved   the numbers evolution found for walking, jumping and climbing (tune.ts)
//   ?moves=clips     jumps as a body with weight did them (town/learned.bin), in place of the recordings of the same kind
//   ?moves=network   the small network walks and runs the two (gait.ts); jumps, climbs and standing stay with the recordings
//   ?moves=evolved,network   both
import { movesIn } from "../app/defaults.js";
import { Gait } from "./gait.js";
import { Moves, parseLibrary } from "./motion.js";
import type { Person } from "./person.js";
import { CHOSEN, EVOLVED, tune } from "./tune.js";
/** The jump key at an edge: a jump when going at it with the stick pushed, a climb down when slow or still (the evolved 30 cm reach is not used). */
const KEY = { edgeReach: 0.95, edgeSlow: 0.8 };
/** What `learned` turns on. */
const SCHEME = ["chosen"];
export async function learned(people: Person[], search: string): Promise<void> {
  const asked = movesIn(search).split(","); /* `learned` is the whole scheme as chosen; the others are its parts, for trying one at a time. */ if (asked.includes("learned")) asked.push(...SCHEME); if (asked.includes("chosen")) { tune(CHOSEN); /* For measuring one rule at a time from the page's console: __tune({ ledgeWalk: 0 }). */ (globalThis as unknown as { __tune: typeof tune }).__tune = tune; /* The scheme looks at the town as it is drawn while walking (ledges, thin tops), so what it meets is made ready now, a little at a time, and not in the step that first comes near it. */ const todo: (() => void)[] = [], some = (): void => { const t = performance.now(); while (todo.length && performance.now() - t < 6) todo.pop()!(); if (todo.length) setTimeout(some, 30); }, ready = (): void => { const idle = !todo.length; todo.push(...(people[0]?.walker.climber?.feel.touch.warm() ?? [])); if (idle) some(); }; ready(); /* And again for what the town brings in after the people. */ setTimeout(ready, 4000); setTimeout(ready, 12000); } else if (asked.includes("evolved")) tune({ ...EVOLVED, ...KEY });
  if (asked.includes("clips")) { const r = await fetch(new URL("town/learned.bin", document.baseURI).href); if (!r.ok) console.warn(`the made clips did not load (${r.status}): the recordings jump`); else { const lib = parseLibrary(await r.arrayBuffer()); for (const p of people) p.walker.jumps = new Moves(lib, p.walker.moves.joints, p.walker.moves.toes, p.walker.moves.sex); } }
  if (asked.includes("network")) for (const p of people) { const r = await fetch(new URL(`town/gait-${p.sex}.bin`, document.baseURI).href); if (!r.ok) { console.warn(`the network did not load (${r.status}): the recordings walk them`); return; } p.walker.gait = new Gait(await r.arrayBuffer()); p.walker.firm = 0.5; p.walker.settle = true; }
}
