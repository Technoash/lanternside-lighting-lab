#!/usr/bin/env node
// The lab command: the whole game with nothing drawn and no browser, asked things in short words.
//   npm run lab -- keep --world <name>                     keeps a game ready in the background, and a spare: after that,
//   npm run lab -- "goto lifts.main; jump"                 asks it, and answers at once
//   npm run lab -- fresh                                   the same game from its first moment, with the newest code
//   npm run lab -- each "run stairs" "run drive"           each in a game of its own, side by side
//   npm run lab -- stop                                    ends them. They end by themselves after two hours of quiet (--idle <minutes>)
//   npm run lab -- --world <name>                          a game of its own: words are read a line at a time, until `stop`
//   npm run lab -- --do "jump; get people.me"              those words in a fresh game, then it ends
//   --crowd no leaves the street empty, and the game is up in half the time
//   --draws    in a hidden Chrome on this computer's graphics card, for pictures and films
//   Without --world it is in v3 if that is on this machine, or else in lanternside
//   --moves old  everybody moves as before what was learned, as ?moves=old does in the address
// Answers are plain text in a terminal, and one line of JSON each when something else reads them (or with --json).
import path from "node:path"; import readline from "node:readline"; import { fileURLToPath } from "node:url"; import { Games, lines } from "./games.mjs"; import { begin, reach } from "./keeper.mjs"; import { HELP, plain } from "./words.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), args = {}, a = process.argv.slice(2), BARE = new Set(["json", "help", "draws", "own"]), take = (l) => { for (let i = 0; i < l.length; i++) { if (!l[i].startsWith("--")) { console.error(`lab doesn't take ${l[i]} there: see the top of tools/lab/lab.mjs`); process.exit(64); } const [k, v] = l[i].slice(2).split("="); args[k] = v ?? (BARE.has(k) ? true : l[++i]); } };
/** Words come first, and then all of it is one command; or --json and --plain before them. */ let words = null; while (a[0] === "--json" || a[0]?.startsWith("--plain")) take([a.shift()].flatMap((x) => (x === "--plain" ? [x, a.shift()] : [x]))); if (a[0] === "keep") take(a.slice(1)); else if (a.length && !a[0].startsWith("--")) words = a; else take(a);
const json = args.json === true || !process.stdout.isTTY && args.plain !== "yes", print = (x) => process.stdout.write(`${json ? JSON.stringify(x) : plain(x)}\n`), hint = (s) => { if (!json) process.stderr.write(`${s}\n`); };
if (args.help) { for (const [g, l] of Object.entries(HELP)) { console.log(`\n${g}`); for (const [w, s] of Object.entries(l)) console.log(`  ${w.padEnd(52)} ${s}`); } process.exit(0); }
let bad = 0; const failed = (e) => { bad++; print({ ok: false, code: e.code ?? "failed", says: e.message, ...(e.near?.length && { near: e.near }), step: 0, time: 0 }); };
/** Lines from a prompt, until somebody ends it. */ const listen = async (say) => { const rl = readline.createInterface({ input: process.stdin, output: json ? undefined : process.stdout, prompt: "lab> " }); if (!json) rl.prompt(); for await (const line of rl) { if (await say(line)) break; if (!json) rl.prompt(); } rl.close(); };
if (a[0] === "keep") { try { print(await begin(root, args, hint)); hint("npm run lab -- <words> asks it now, and npm run lab -- stop ends it"); } catch (e) { failed(e); } process.exit(bad ? 1 : 0); }
const kept = words || !args.own ? await reach(root) : null;
if (words || (kept && !a.length)) {
  if (!kept) { failed(Object.assign(new Error("no game is kept: npm run lab -- keep starts one, or --do \"…\" uses one of its own"), { code: "not_kept" })); process.exit(1); }
  const say = async (line) => { if (["exit", "quit"].includes(line.trim())) return true; try { const r = await kept.say(line, hint); if (r) { print(r); if (!r.ok) bad++; } return Boolean(r?.stop); } catch (e) { failed(e); return true; } };
  if (words) for (const l of words.length === 1 ? lines(words[0]) : [words.map((w) => (/[\s;"']/.test(w) || w === "" ? (w.includes('"') ? `'${w}'` : `"${w}"`) : w)).join(" ")]) { if (await say(l)) break; } else { hint("in the kept games: exit leaves them as they are, stop ends them"); await listen(say); }
  kept.end(); process.exit(bad ? 2 : 0);
}
kept?.end(); const games = new Games(root, args, hint), to = { current: null, hint }; process.on("SIGINT", async () => { await games.end(); process.exit(130); });
const say = async (line) => { if (["exit", "quit"].includes(line.trim())) return true; try { const r = await games.hear(line, to); if (r) { print(r); if (!r.ok) bad++; } return Boolean(r?.stop); } catch (e) { failed(e); return false; } };
await say(`start ${args.name ?? "lab"}`); if (!games.games.size) process.exit(1);
if (args.do) { for (const l of lines(args.do)) if (await say(l)) break; } else await listen(say);
await games.end(); process.exit(args.do && bad ? 2 : 0);
