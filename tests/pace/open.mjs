// The whole game with nothing drawn, stepped as a browser at a given number of frames a second steps it: every frame is handed over whole, as long as it was, and the game makes of it what it does in ordinary play.
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { build } from "../../tools/lab/build.mjs"; import { openPage } from "../../tools/lab/nopage.mjs";
const root = path.resolve(process.env.LAB_ROOT ?? path.join(path.dirname(fileURLToPath(import.meta.url)), "../..")); export const has = (world) => world === "lanternside" || fs.existsSync(path.join(root, "public", world, "town.json"));
/** `moves`: "learned" for the new way of moving, as ?moves=learned in the page's address. */
export async function open(world, { moves = "", ...more } = {}) {
  const dir = await build(root); process.chdir(root); process.env.LAB_FILES = path.join(root, "public"); openPage({ html: path.join(root, "index.html"), files: path.join(root, "public"), threads: dir, world, search: moves ? `?moves=${moves}` : "" });
  globalThis.labHost = { draws: false, seed: 1, code: "test", worlds: fs.readdirSync(path.join(root, "public")).filter(has), crowd: false, ...more }; const warn = console.warn; console.warn = (...a) => { if (!String(a[0]).startsWith("[rays]")) warn(...a); };
  await import(path.join(dir, "main.mjs")); while (!window.lab) { const t = document.getElementById("load").textContent; if (t.startsWith("This couldn't")) throw new Error(t); await new Promise((r) => setTimeout(r, 20)); }
  const bridge = window.lab, lab = bridge.lab, { game: g, clock } = lab, Vec = g.v.camera.position.constructor;
  const ask = async (a) => { const r = await bridge.ask(a); if (!r.ok) throw Object.assign(new Error(`${JSON.stringify(a).slice(0, 200)}: ${r.says}`), r); return r; }, act = (p, how = {}, w = {}) => ask({ do: "act", path: p, how, ...w }), get = async (p) => (await ask({ do: "get", path: p })).values[p];
  /** So many frames a second from here on. A list of them is taken in turn, for frames that are not even. */
  let turn = 0, uneven = null; clock.before.push(() => { if (uneven) clock.dt = 1 / uneven[turn++ % uneven.length]; }); const frames = (fps) => { uneven = Array.isArray(fps) ? fps : null; turn = 0; clock.dt = 1 / (uneven ? uneven[0] : fps); };
  /** So many seconds of game time, a frame at a time; `each` after every one. Stops when it says true. */
  const play = async (seconds, each) => { const end = clock.time + seconds - 1e-6; while (clock.time < end) { const p = clock.step(); if (p) await p; if (each?.()) return true; if (clock.steps % 50 === 0) await new Promise((r) => setImmediate(r)); while (g.busy) await new Promise((r) => setTimeout(r, 5)); } return false; };
  return { ask, act, get, lab, g, clock, frames, play, vec: (x, y, z) => new Vec(x, y, z) };
}
/** Numbers that come out the same each time. */ export const dice = (seed) => { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); };
/** For going many ways through the town in little time: no animals, traffic or parked cars being minded, and nothing told to the rays. */ export const quiet = ({ g }) => { g.v.rays.updateMovers = () => {}; if (g.animals) { g.animals.step = () => []; g.animals.show = () => []; } for (const k of ["traffic", "police", "parking"]) if (g[k]?.step) g[k].step = () => {}; };
/** Played from here on: `her` or `him`, at one of the town's places. */ export const at = async ({ act, play }, place, who = "her") => { await act(`people.${who}.play`); await act("world.go", { place }); await act(`people.${who}.play`); await play(0.5); };
/** Somebody put down somewhere, facing a way, with nothing held. */ export const stand = ({ g }, p, to, yaw) => { g.controls.keys.clear(); g.mounts.leave(p); p.place(to, yaw); p.step(0, { x: 0, y: 0 }); for (const r of g.riders) if (r) r.frame = null; g.controls.yaw = yaw + Math.PI; g.controls.follow.yaw = g.controls.yaw; };
/** Made worlds on this machine that have some of a thing: `lifts`, `escalators`. */ export const made = (what) => fs.readdirSync(path.join(root, "public")).filter((w) => { try { return (JSON.parse(fs.readFileSync(path.join(root, "public", w, "town.json"), "utf8"))[what] ?? []).length > 0; } catch { return false; } });
export const file = (world) => JSON.parse(fs.readFileSync(path.join(root, "public", world, "town.json"), "utf8"));
/** Which way of moving a file is run with: MOVES=learned for the new one. */ export const moves = process.env.MOVES ?? "";
