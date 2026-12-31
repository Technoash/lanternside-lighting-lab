#!/usr/bin/env node
// The lab command: starts games with nothing drawn and no browser, and asks them things in short words.
//   --crowd no leaves the street empty, and the game is up in half the time
//   npm run lab -- --world v3                          words are read a line at a time, until `stop`
//   npm run lab -- --do "jump; get people.me"    those words, then it ends
// Answers are plain text in a terminal, and one line of JSON each when something else reads them (or with --json).
import { fork, execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import readline from "node:readline"; import { fileURLToPath } from "node:url";
import { build } from "./build.mjs"; import { Checker, format, trace } from "./check.mjs"; import { Files } from "./files.mjs"; import { ask, HELP, plain, split, VERBS, Wrong } from "./words.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../.."), args = {}; { const a = process.argv.slice(2); for (let i = 0; i < a.length; i++) { if (!a[i].startsWith("--")) { console.error(`lab doesn't take ${a[i]}: see the top of tools/lab/lab.mjs`); process.exit(64); } const [k, v] = a[i].slice(2).split("="); args[k] = v ?? (k === "json" || k === "help" ? true : a[++i]); } }
const json = args.json === true || !process.stdout.isTTY && args.plain !== "yes", print = (a) => process.stdout.write(`${json ? JSON.stringify(a) : plain(a)}\n`), hint = (s) => { if (!json) process.stderr.write(`${s}\n`); };
const files = new Files(root), worlds = () => files.worlds().map((n) => (n === "town" ? "lanternside" : n)).sort(), code = () => { try { const g = (...a) => execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); return g("rev-parse", "--short", "HEAD") + (g("status", "--porcelain") ? "+" : ""); } catch { return ""; } };
if (args.help) { for (const [g, l] of Object.entries(HELP)) { console.log(`\n${g}`); for (const [w, s] of Object.entries(l)) console.log(`  ${w.padEnd(52)} ${s}`); } process.exit(0); }
class Running {
  constructor(name, world, seed, crowd) { this.crowd = crowd; this.name = name; this.world = world; this.seed = seed; this.waiting = new Map(); this.next = 1; this.said = []; this.began = Date.now(); this.state = "starting"; }
  async start(dir, version) {
    if (!worlds().includes(this.world)) throw new Wrong(`${this.world} isn't on this machine`, worlds()); this.child = fork(path.join(root, "tools/lab/host-node.mjs"), [JSON.stringify({ root, dir, world: this.world, seed: this.seed, code: version, crowd: this.crowd, worlds: worlds().filter((w) => w !== "lanternside") })], { execArgv: ["--enable-source-maps", "--max-old-space-size=8192"], stdio: ["ignore", "ignore", "inherit", "ipc"] });
    return new Promise((ok, no) => { this.child.on("message", (m) => { if (m.loading) hint(`${this.name}: ${m.loading}`); else if (m.says) { this.said.push(m.says); if (this.said.length > 200) this.said.shift(); } else if (m.ready) { this.state = "ready"; this.memory = m.memory; ok({ ok: true, game: this.name, world: this.world, seed: this.seed, took: m.took, memory: `${m.memory} MB`, step: 0, time: 0, paused: true }); } else if (m.failed) no(new Error(m.failed)); else if (m.id) { this.waiting.get(m.id)?.(m.answer); this.waiting.delete(m.id); } }); this.child.on("exit", (c) => { const was = this.state; this.state = "ended"; for (const f of this.waiting.values()) f({ ok: false, code: "ended", says: `the game ended${c ? ` with an error (${c})` : ""}`, step: 0, time: 0 }); this.waiting.clear(); games.delete(this.name); if (was === "starting") no(new Error("the game ended before it was up")); }); });
  }
  ask(a) { const id = this.next++; return new Promise((r) => { this.waiting.set(id, r); this.child.send({ id, ask: a }); }); }
  stop() { this.child.kill(); }
}
const games = new Map(); let dir = null, current = null; const start = async (name, world, seed, crowd = args.crowd !== "no") => { if (games.has(name)) throw new Wrong(`there is already a game called ${name}`); dir ??= await build(root); const g = new Running(name, world, seed, crowd); games.set(name, g); try { const r = await g.start(dir, code()); current = name; return r; } catch (e) { games.delete(name); throw e; } };
/** One line of words: which game, and what of it. */
async function hear(line) {
  const w = split(line); if (!w.length || w[0].startsWith("#")) return; const opts = (from) => { const o = {}; for (let i = from; i < w.length; i++) if (w[i].startsWith("--")) o[w[i].slice(2)] = w[++i]; return o; };
  switch (w[0]) {
    case "start": { const n = w[1] && !w[1].startsWith("--") ? w[1] : `game${games.size + 1}`, o = opts(1); if (VERBS.includes(n)) throw new Wrong(`${n} is a command, so it can't name a game`); return start(n, o.world ?? args.world ?? "lanternside", Number(o.seed ?? args.seed ?? 1), (o.crowd ?? args.crowd) !== "no"); }
    case "games": return { ok: true, ...base, games: [...games.values()].map((g) => ({ name: g.name, world: g.world, seed: g.seed, state: g.state, memory: g.memory, now: g.name === current })) };
    case "worlds": return { ok: true, ...base, worlds: worlds() };
    case "stop": case "exit": case "quit": { if (w[1]) { const g = games.get(w[1]); if (!g) throw new Wrong(`there is no game called ${w[1]}`, [...games.keys()]); g.stop(); return { ok: true, ...base, stopped_game: w[1] }; } for (const g of games.values()) g.stop(); setTimeout(() => process.exit(0), 100); return { ok: true, ...base, stopped_game: [...games.keys()].join(", ") }; }
    case "help": if (w.length === 1) return { ok: true, ...base, help: Object.fromEntries(Object.values(HELP).flatMap((g) => Object.entries(g))) };
  }
  const named = games.has(w[0]) ? w.shift() : null; if (named && !w.length) { current = named; return { ok: true, ...base, now: named }; } const g = games.get(named ?? current); if (!g) throw new Wrong(VERBS.includes(w[0]) ? "no game is running: start one first" : `there is no command or game called ${w[0]}`, [...games.keys(), ...VERBS.filter((k) => k.startsWith(w[0].slice(0, 3)))].slice(0, 6));
  if (w[0] === "back") { const t = await g.ask({ do: "told", name: w[1] }); if (!t.ok) return t; const { name, world, seed, crowd } = g; g.stop(); await new Promise((r) => g.child.once("exit", r)); await start(name, world, seed, crowd); const again = games.get(name); let at = 0; for (const { step, ask: a } of t.told) { if (step > at) await again.ask({ do: "run", steps: step - at }); const r = await again.ask(a); at = r.step; } if (t.to > at) await again.ask({ do: "run", steps: t.to - at }); const p = await again.ask({ do: "print" }); return { ...p, back: w[1], same: p.print === t.print }; }
  return { ...(games.size > 1 && { game: g.name }), ...(await own(g, w)) };
}
let checker = null; const typed = async (g) => { checker ??= await Checker.open(root); g.types ??= (await g.ask({ do: "types" })).types; checker.types(g.types); return checker; }, base = { step: 0, time: 0 }, wrong = (faults, what) => ({ ok: false, code: "type_check", says: `${what} didn't pass its type check, so it didn't run`, faults, ...base });
/** What the command does itself, with what it knows of files and types; all else goes to the game as it is. */
async function own(g, w) {
  const file = (n) => { if (!n) throw new Wrong(`${w[0]} needs a script`, files.scripts().map((s) => s.name).slice(0, 8)); const p = files.find(n); if (!p) throw new Wrong(`there is no script called ${n}`, files.scripts().map((s) => s.name).slice(0, 8)); return p; };
  switch (w[0]) {
    case "run": case "check-script": {
      const p = file(w[1]), c = await typed(g), s = c.script(p); if (!s.ok) return wrong(s.faults, path.basename(p)); if (w[0] === "check-script") return { ok: true, ...base, checked: path.basename(p) };
      const asked = {}, more = {}; for (let i = 2; i < w.length; i++) { if (!w[i].startsWith("--")) throw new Wrong(`${w[i]}: a script's questions are answered with --word value`); const [k, v] = w[i].slice(2).split(/=(.*)/s); if (k === "no-wait") { more.wait = false; continue; } const val = v ?? (w[i + 1] && !w[i + 1].startsWith("--") ? w[++i] : true); if (k === "pace") more.pace = Number(val); else asked[k] = val; }
      const about = await g.ask({ do: "opened", js: s.js, others: s.others }); if (!about.ok) return about; const id = files.begin(path.basename(p), { script: path.basename(p), title: about.name, world: g.world, seed: g.seed, code: code(), asked }); await files.save(id, "script.ts", s.text); hint(`runs/${id}`); const r = await g.ask({ do: "script", js: s.js, others: s.others, asked, id, ...more }); if (!r.ok) files.note(id, { state: "failed", error: r.says }); { const t = trace(r.error?.at, s.maps); if (t) r.error = { says: r.error.says, at: `${t.file}:${t.line}:${t.column}` }; } return { ...r, folder: `runs/${id}` };
    }
    case "format": { const p = file(w[1]), was = fs.readFileSync(p, "utf8"), now = await format(root, was); if (now !== was) fs.writeFileSync(p, now); return { ok: true, ...base, tidied: path.basename(p), changed: now !== was }; }
    case "scripts": { const r = await g.ask({ do: "scripts" }); return { ...r, scripts: files.scripts().filter((s) => s.whose !== "shared").map((s) => ({ name: s.name.replace(/\.ts$/, ""), whose: s.whose, does: /about:\s*"([^"]+)"/.exec(s.text)?.[1] ?? "" })) }; }
    case "runs": return { ok: true, ...base, runs: files.list().slice(0, 20).map((r) => ({ run: r.id, state: r.state, world: r.world, faults: r.faults ?? 0, files: r.files.length, star: Boolean(r.star) })) };
    case "star": files.star(w[1] ?? "", true); return { ok: true, ...base, kept: w[1] };
    case "record": { const r = await g.ask(ask(w)); if (!r.ok || !r.recording) return r; const n = typeof (w.indexOf("--end") >= 0 && w[w.indexOf("--end") + 1]) === "string" ? w[w.indexOf("--end") + 1] : "recording", id = files.begin(n, { recording: n, world: g.world, seed: g.seed, code: code(), state: "done" }); files.note(id, { state: "done" }); await files.save(id, "data/recording.json", JSON.stringify(r.recording)); delete r.recording; return { ...r, folder: `runs/${id}` }; }
    case "replay": return g.ask({ do: "replay", ...(w[1] && { recording: files.recording(w[1]) }) });
  }
  const a = ask(w); for (const [k, src, event] of [["until", a.do === "run" && a.until], ["when", a.when], ["if", a.do !== "list" && a.if, a.on]]) if (src) { const bad = (await typed(g)).condition(String(src), event); if (bad.length) return wrong(bad, `the condition of --${k}`); void k; } return g.ask(a);
}
let bad = 0; const say = async (line) => { try { const a = await hear(line); if (a) { print(a); if (!a.ok) bad++; } } catch (e) { bad++; print({ ok: false, code: e.code ?? "failed", says: e.message, ...(e.near?.length && { near: e.near }), step: 0, time: 0 }); } };
process.on("SIGINT", () => { for (const g of games.values()) g.stop(); process.exit(130); });
await say(`start ${args.name ?? "lab"} --world ${args.world ?? "lanternside"} --seed ${args.seed ?? 1}`); if (!games.size) process.exit(1);
if (args.do) { let q = "", part = "", parts = []; for (const c of args.do) { if (q) { if (c === q) q = ""; part += c; } else if (c === "'" || c === '"') { q = c; part += c; } else if (c === ";") { parts.push(part); part = ""; } else part += c; } parts.push(part); for (const p of parts) await say(p.trim()); await hear("stop"); process.exitCode = bad ? 2 : 0; }
else { const rl = readline.createInterface({ input: process.stdin, output: json ? undefined : process.stdout, prompt: "lab> " }); if (!json) rl.prompt(); for await (const line of rl) { await say(line); if (!json) rl.prompt(); } await hear("stop"); }
