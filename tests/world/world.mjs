// For the tests of this folder: which world to play (WORLD=v3), the game in it, and an end that does not wait for its workers.
import test from "node:test"; import { has, open } from "../dev/open.mjs";
export const world = process.env.WORLD ?? "lanternside";
export const away = () => { if (has(world)) return false; test(`${world} isn't on this machine`, { skip: true }, () => {}); return true; };
/** The game, begun once however many of these tests are run together (all.mjs). */ let begun = null; export const play = (more) => (begun ??= start(more));
async function start(more = {}) { const g = await open(world, more), G = g.lab.game, alive = setInterval(() => {}, 1000), V = G.v.camera.position.constructor; test.after(() => { clearInterval(alive); setTimeout(() => process.exit(process.exitCode ?? 0), 50); }); const run = (seconds) => g.ask({ do: "run", seconds }), act = (path, how) => g.ask({ do: "act", path, how }), loaded = async () => { const t = G.town; while (t.progress[0] < t.progress[1]) { t.stream(G.v.camera.position); await new Promise((r) => setTimeout(r, 20)); } }; return { ...g, G, V, run, act, loaded, town: G.town }; }
