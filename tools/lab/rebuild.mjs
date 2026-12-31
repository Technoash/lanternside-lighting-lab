// Making one plot of a world again after its generator's code was changed, or with another number behind it. Which command does that is in lab/rebuild.json on this computer, and nowhere else: whoever asks says only which world, which plot and which number.
//   { "<world>": { "in": "../my-town", "run": ["node", "build.mjs", "--lab", "{lab}", "--plot", "{plot}"], "roll": { "file": "lots.json", "at": "lots.{plot}.seed" }, "more": { "show": ["node", "by-hand.mjs", "show"], "check": ["node", "by-hand.mjs", "check"] } } }
// `in`: the folder it is run in, from the lab's own. `run`: the command and its words, one by one; {plot}, {seed}, {world} and {lab} are filled in. `roll`: where the number behind a plot is written, for a generator that reads it from a file; one that has {seed} among its words needs none. `more`: other commands of the same generator, by the word they are asked with; what is said after that word is put after theirs.
import { spawn } from "node:child_process"; import fs from "node:fs"; import path from "node:path"; import { randomInt } from "node:crypto"; import { Refused } from "./files.mjs";
export const SETTINGS = "lab/rebuild.json", ROLLS = "lab/rolls.json"; const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$/, WORLD = /^[a-z0-9][a-z0-9_-]{0,40}$/i, KEEP = 40;
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8")), whole = (f, text) => { fs.writeFileSync(`${f}.part`, text); fs.renameSync(`${f}.part`, f); };
/** Where in a JSON text a value stands, so that one number can be changed and every other letter stays. In a list, a step may be the id or the name of one of its things. */
export function place(text, steps) {
  let i = 0; const blank = () => { while (/\s/.test(text[i] ?? "")) i++; }, bad = (s) => { throw new Refused(s); };
  const string = () => { const from = i++; while (text[i] !== '"') { if (i >= text.length) bad("the file breaks off"); i += text[i] === "\\" ? 2 : 1; } i++; return JSON.parse(text.slice(from, i)); };
  const skip = () => { blank(); if (text[i] === '"') return void string(); if (text[i] === "{" || text[i] === "[") { let deep = 0; do { if (text[i] === '"') { string(); continue; } if (text[i] === "{" || text[i] === "[") deep++; else if (text[i] === "}" || text[i] === "]") deep--; i++; if (i > text.length) bad("the file breaks off"); } while (deep); return; } while (i < text.length && !/[,}\]\s]/.test(text[i])) i++; };
  const into = (left) => {
    blank(); if (!left.length) { const from = i; skip(); return { from, to: i }; } const [step, ...rest] = left;
    if (text[i] === "{") { i++; for (;;) { blank(); if (text[i] === "}") return null; const k = string(); blank(); i++; if (k === step) return into(rest); skip(); blank(); if (text[i] === ",") i++; } }
    if (text[i] === "[") { i++; for (let n = 0; ; n++) { blank(); if (text[i] === "]") return null; const from = i; skip(); const to = i; let x = null; if (text[from] === "{") x = JSON.parse(text.slice(from, to)); if (String(n) === step || (x && [x.id, x.name, x.key].includes(step))) { i = from; return into(rest); } blank(); if (text[i] === ",") i++; } }
    return null;
  }; return into(steps);
}
export class Rebuild {
  /** What is being made now, for whoever looks. */ now = null; child = null; stopped = false;
  constructor(root) { this.root = root; }
  /** This computer's own settings for a world, or why there are none. */
  settings(world) {
    if (!WORLD.test(world)) throw new Refused("there is no world of that name"); let all; try { all = read(path.join(this.root, SETTINGS)); } catch (e) { if (e.code === "ENOENT") throw new Refused(`This computer has no ${SETTINGS} yet: it says which command makes a plot again. lab/rebuild.example.json shows how it is written`); throw new Refused(`${SETTINGS} can't be read: ${e.message}`); }
    const s = Object.hasOwn(all, world) ? all[world] : null; if (!s) throw new Refused(`${SETTINGS} says nothing of ${world}`); if (!Array.isArray(s.run) || !s.run.length || !s.run.every((w) => typeof w === "string")) throw new Refused(`${SETTINGS}: "run" for ${world} has to be a list of words`); if (s.roll && (typeof s.roll.file !== "string" || typeof s.roll.at !== "string")) throw new Refused(`${SETTINGS}: "roll" for ${world} needs "file" and "at"`);
    return { ...s, in: path.resolve(this.root, s.in ?? ".") };
  }
  folder(world) { const f = path.join(this.root, "public", world === "lanternside" ? "town" : world); if (!fs.existsSync(path.join(f, "town.json"))) throw new Refused(`${world} isn't on this computer`); return f; }
  tiles(world) { return new Map(read(path.join(this.folder(world), "town.json")).tiles.map((t) => [t.name, t.hash])); }
  /** Whether plots of a world can be made again here, and with other numbers. */
  can(world) { try { const s = this.settings(world); this.folder(world); return { rebuild: true, reroll: Boolean(s.roll) || s.run.some((w) => w.includes("{seed}")), says: "" }; } catch (e) { return { rebuild: false, reroll: false, says: e.message }; } }
  file(s) { return path.resolve(s.in, s.roll.file); }
  spot(s, plot) { const text = fs.readFileSync(this.file(s), "utf8"), at = place(text, s.roll.at.split(".").map((w) => w.replaceAll("{plot}", plot))); if (!at) throw new Refused(`${s.roll.file} has no ${s.roll.at.replaceAll("{plot}", plot)}`); return { text, ...at, seed: JSON.parse(text.slice(at.from, at.to)) }; }
  /** The number behind a plot now. */
  seed(world, plot) { try { const s = this.settings(world); if (s.roll) return this.spot(s, plot).seed; return this.rolls(world, plot).find((r) => r.ok)?.seed ?? null; } catch { return null; } }
  all() { try { return read(path.join(this.root, ROLLS)); } catch { return []; } }
  /** What was made of a plot before, the newest first: with its numbers, so that an earlier one can be had back. */
  rolls(world, plot) { return this.all().filter((r) => r.world === world && (!plot || r.plot === plot)).reverse(); }
  keep(r) { const l = [...this.all(), r], mine = l.filter((x) => x.world === r.world && x.plot === r.plot); for (const old of mine.slice(0, Math.max(0, mine.length - KEEP))) l.splice(l.indexOf(old), 1); fs.mkdirSync(path.join(this.root, "lab"), { recursive: true }); whole(path.join(this.root, ROLLS), JSON.stringify(l, null, 1)); }
  /** How long it took before: for a bar. */
  usual(world, plot) { const of = (l) => { const t = l.filter((r) => r.ok).slice(0, 5).map((r) => r.took).sort((a, b) => a - b); return t.length ? t[t.length >> 1] : null; }; return of(this.rolls(world, plot)) ?? of(this.rolls(world)); }
  state() { const n = this.now; return n && { ...n, so_far: +(((n.ended ?? Date.now()) - n.began) / 1000).toFixed(1) }; }
  stop() { if (!this.child) throw new Refused("nothing is being made"); this.stopped = true; this.child.kill(); }
  /** Another of the generator's own commands, by its word. What it is, only this computer's settings say; what follows it may be names and nothing that looks like an option or a path upwards. */
  async tool({ world, verb, words = [], hint = () => {} }) {
    const s = this.settings(world), all = s.more ?? {}; if (!verb || !Object.hasOwn(all, verb)) throw new Refused(Object.keys(all).length ? `the generator of ${world} has ${Object.keys(all).join(", ")}${verb ? `, not ${verb}` : ""}` : `${SETTINGS} names no other commands for ${world}: "more" is where they go`); const run = all[verb]; if (!Array.isArray(run) || !run.length || !run.every((x) => typeof x === "string")) throw new Refused(`${SETTINGS}: "${verb}" has to be a list of words`); const odd = words.find((x) => !/^[A-Za-z0-9_][A-Za-z0-9_.:-]{0,79}$/.test(x) || x.includes("..")); if (odd !== undefined) throw new Refused(`${odd} isn't a name`);
    const [to, ...more] = run.map((x) => x.replace(/\{(world|lab)\}/g, (k) => (k === "{lab}" ? this.root : world))), lines = []; const code = await new Promise((done, fail) => { let c; try { c = spawn(to, [...more, ...words], { cwd: s.in, stdio: ["ignore", "pipe", "pipe"], shell: false, windowsHide: true }); } catch (e) { fail(e); return; } const hear = (b) => { for (const l of String(b).split(/\r?\n/)) { const t = l.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "").trimEnd().slice(0, 400); if (t.trim()) lines.push(t); if (lines.length > 2000) lines.shift(); } }; c.stdout.on("data", hear); c.stderr.on("data", hear); c.on("error", (e) => fail(new Refused(`${to} didn't start: ${e.message}`))); c.on("close", done); const stop = setTimeout(() => c.kill(), 120000); c.on("close", () => clearTimeout(stop)); void hint; });
    return { ok: code === 0, lines, says: code === 0 ? "" : (lines.findLast((l) => /error|can't|cannot|no |not /i.test(l)) ?? lines.at(-1) ?? `it ended with ${code}`).trim() };
  }
  /** Make a plot again. `seed`: a number, or "new" for a roll of the dice; without it, the one it has. Over when the answer comes; `state` tells of it meanwhile. */
  async make({ world, plot, seed }) {
    if (this.child || (this.now && !this.now.ended)) throw new Refused(`${this.now.plot} is being made: one at a time`); if (typeof plot !== "string" || !NAME.test(plot)) throw new Refused("there is no plot of that name"); const s = this.settings(world), dir = this.folder(world), before = this.tiles(world); if (!before.has(plot)) throw new Refused(`${world} has no plot called ${plot}`);
    const mine = s.run.some((w) => w.includes("{seed}")); if (seed !== undefined && !s.roll && !mine) throw new Refused(`${SETTINGS} doesn't say where the number behind a plot of ${world} goes`); let number = seed === "new" ? randomInt(1, 1e6) : seed; if (number !== undefined && !(Number.isSafeInteger(number) && number >= 0)) throw new Refused("the number behind a plot is a whole one"); if (number === undefined && mine) number = this.seed(world, plot) ?? 1;
    this.stopped = false; const now = (this.now = { world, plot, seed: null, was: null, began: Date.now(), ended: null, usual: this.usual(world, plot), line: "", ok: null, says: "" }), kept = new Map(["town.json", "places.json"].map((n) => { const f = path.join(dir, n); return [f, fs.existsSync(f) ? fs.readFileSync(f, "utf8") : null]; })); let wrote = null; const lines = [];
    try {
      if (s.roll) { const at = this.spot(s, plot); now.was = at.seed; now.seed = number ?? at.seed; if (number !== undefined && number !== at.seed) { const text = at.text.slice(0, at.from) + String(number) + at.text.slice(at.to); wrote = { file: this.file(s), was: at.text, text }; whole(wrote.file, text); } } else if (mine) { now.was = this.seed(world, plot); now.seed = number; }
      const say = { "{plot}": plot, "{seed}": String(now.seed ?? ""), "{world}": world, "{lab}": this.root }, [to, ...words] = s.run.map((w) => w.replace(/\{(plot|seed|world|lab)\}/g, (k) => say[k]));
      const code = await new Promise((done, fail) => { let c; try { c = this.child = spawn(to, words, { cwd: s.in, stdio: ["ignore", "pipe", "pipe"], shell: false, windowsHide: true }); } catch (e) { fail(e); return; } const hear = (b) => { for (const l of String(b).split(/[\r\n]+/)) { const t = l.replace(/\u001b\[[0-9;]*[A-Za-z]/g, "").trim().slice(0, 300); if (!t) continue; lines.push(t); if (lines.length > 200) lines.shift(); now.line = t; } }; c.stdout.on("data", hear); c.stderr.on("data", hear); c.once("error", (e) => fail(e.code === "ENOENT" ? new Refused(`${to} isn't there, or its folder ${s.in} isn't`) : e)); c.once("close", (k) => done(k)); });
      if (this.stopped) throw new Refused("it was stopped"); if (code !== 0) { const why = lines.filter((l) => !/^at |^node:|^Node\.js v|^\^+$|^\{$|^\}$/.test(l)); throw new Refused((why.findLast((l) => /error|refus|can't|cannot|fail|too |must/i.test(l)) ?? why.at(-1) ?? `it ended with ${code}`).replace(/^\w*Error: /, "")); }
      const after = this.tiles(world); if (!after.has(plot)) throw new Refused(`the new town has no ${plot}`); now.changed = [...after].filter(([n, h]) => before.get(n) !== h).map(([n]) => n); now.mended = this.mend(dir, plot, kept.get(path.join(dir, "places.json"))); now.ok = true; now.says = now.changed.includes(plot) ? "made" : now.changed.length ? "made, though this plot's own walls are the same" : "made, and its walls came out the same";
    } catch (e) {
      // What was refused leaves everything as it was: the number, and the lists the game reads.
      now.ok = false; now.says = e.message; if (wrote) { if (fs.readFileSync(wrote.file, "utf8") === wrote.text) { whole(wrote.file, wrote.was); now.seed = now.was; } else now.says += `. ${s.roll.file} was changed by somebody else meanwhile, so the number in it is still ${now.seed}`; now.tried = number; } for (const [f, text] of kept) if (text !== null && (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== text)) whole(f, text);
    } finally { this.child = null; now.ended = Date.now(); this.keep({ world, plot, seed: now.ok ? now.seed : (now.tried ?? now.seed), was: now.was, when: new Date(now.began).toISOString(), took: +((now.ended - now.began) / 1000).toFixed(1), ok: now.ok, ...(!now.ok && { says: now.says }) }); }
    return this.state();
  }
  /** A generator that makes one plot may leave gaps in what it says of the others' rooms, such as how high they are. What was known of those before still holds, as they were not made again. How many rooms that was. */
  mend(dir, plot, was) {
    if (!was) return 0; const f = path.join(dir, "places.json"); let old, now; try { old = JSON.parse(was); now = read(f); } catch { return 0; } if (!Array.isArray(old.lots) || !Array.isArray(now.lots)) return 0; let n = 0;
    for (const l of now.lots) { if (l.id === plot) continue; const b = old.lots.find((x) => x.id === l.id); if (!b || !Array.isArray(l.spaces) || b.spaces?.length !== l.spaces.length) continue; l.spaces.forEach((r, i) => { const q = r.id === undefined ? b.spaces[i] : b.spaces.find((x) => x.id === r.id); if (!q) return; let any = false; for (const k of ["y0", "y1"]) if (!Number.isFinite(r[k]) && Number.isFinite(q[k])) { r[k] = q[k]; any = true; } if (any) n++; }); } if (n) whole(f, JSON.stringify(now)); return n;
  }
}
