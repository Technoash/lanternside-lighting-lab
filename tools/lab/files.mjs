// Where the lab's tools keep things on this computer, and what may be written there. Runs go in runs/, one folder each; a person's own scripts in lab/mine/. Nothing else is ever written.
import fs from "node:fs"; import path from "node:path"; import { pipeline } from "node:stream/promises"; import { Readable } from "node:stream";
export const RUN = /^\d{4}-\d\d-\d\d_\d{6}(-\d)?_[a-z0-9-]{1,40}$/, INSIDE = /^(log\.txt|run\.json|script\.ts|(shots|films|data)\/[a-z0-9][a-z0-9._-]{0,80}\.(png|jpg|mp4|json|csv|txt))$/i, SCRIPT = /^[a-z0-9][a-z0-9_-]{0,60}\.ts$/i, MOST = 4e9, KEPT = 50;
export const slug = (s) => String(s).toLowerCase().replace(/\.ts$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "run";
const two = (n) => String(n).padStart(2, "0");
export class Refused extends Error { constructor(says) { super(says); this.code = "refused"; } }
/** Makes a folder, and makes sure it really lies where it should: a link can point anywhere. */
const within = (root, dir) => { fs.mkdirSync(dir, { recursive: true }); const r = fs.realpathSync(root), d = fs.realpathSync(dir); if (d !== r && !d.startsWith(r + path.sep)) throw new Refused("that would be outside the lab's own folders"); };
export class Files {
  constructor(root) { this.root = root; this.runs = path.join(root, "runs"); this.mine = path.join(root, "lab/mine"); this.built = path.join(root, "lab/scripts"); }
  /** A folder for a run, named by when it began. */
  begin(name, about = {}) { fs.mkdirSync(this.runs, { recursive: true }); const d = new Date(), at = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}`; let id = `${at}_${slug(name)}`; for (let n = 2; ; n++) { try { fs.mkdirSync(path.join(this.runs, id)); break; } catch (e) { if (e.code !== "EEXIST" || n > 9) throw e; id = `${at}-${n}_${slug(name)}`; } } this.note(id, { name, began: d.toISOString(), state: "running", ...about }); this.tidy(); return id; }
  at(run, file) { if (!RUN.test(run)) throw new Refused("there is no run of that name"); if (!INSIDE.test(file)) throw new Refused(`a run can't hold a file called ${file}`); const to = path.join(this.runs, run, file); within(this.runs, path.dirname(to)); return to; }
  /** What a run is, kept beside it: only what is given is changed. */
  note(run, more) { const to = this.at(run, "run.json"); let was = {}; try { was = JSON.parse(fs.readFileSync(to, "utf8")); } catch { /* A new one. */ } const now = { ...was, ...more }; fs.writeFileSync(`${to}.part`, JSON.stringify(now, null, 1)); fs.renameSync(`${to}.part`, to); return now; }
  line(run, text) { fs.appendFileSync(this.at(run, "log.txt"), `${text}\n`); }
  /** Whole, or not at all: a file has its name only once all of it is there. */
  async save(run, file, body) { const to = this.at(run, file), part = `${to}.part`; let n = 0; try { await pipeline(body instanceof Readable ? body : Readable.from([body]), async function* (s) { for await (const c of s) { n += c.length; if (n > MOST) throw new Refused("a file can't be larger than 4 GB"); yield c; } }, fs.createWriteStream(part)); fs.renameSync(part, to); return { file: path.relative(this.root, to), bytes: n }; } catch (e) { fs.rmSync(part, { force: true }); throw e; } }
  list() { let all = []; try { all = fs.readdirSync(this.runs).filter((n) => RUN.test(n)); } catch { return []; } return all.sort().reverse().map((id) => { const dir = path.join(this.runs, id); let about = {}; try { about = JSON.parse(fs.readFileSync(path.join(dir, "run.json"), "utf8")); } catch { /* It broke off early. */ } const files = []; let bytes = 0; for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) if (e.isFile()) { const p = path.join(e.parentPath ?? e.path, e.name), n = fs.statSync(p).size; bytes += n; files.push({ file: path.relative(dir, p).split(path.sep).join("/"), bytes: n }); } return { id, ...about, files, bytes }; }); }
  star(run, on) { return this.note(run, { star: Boolean(on) }); }
  /** The newest fifty stay, with every one that has a star and every one still going. Only folders this tool made are looked at. */
  tidy() { const old = this.list().filter((r) => !r.star && r.state !== "running").slice(KEPT); for (const r of old) if (RUN.test(r.id) && fs.lstatSync(path.join(this.runs, r.id)).isDirectory()) fs.rmSync(path.join(this.runs, r.id), { recursive: true, force: true }); }
  read(run, file) { return fs.readFileSync(this.at(run, file)); }

  // Scripts.
  scripts() { const of = (dir, whose) => { try { return fs.readdirSync(dir).filter((n) => SCRIPT.test(n)).map((n) => ({ name: n, whose, text: fs.readFileSync(path.join(dir, n), "utf8"), changed: fs.statSync(path.join(dir, n)).mtimeMs })); } catch { return []; } }; return [...of(this.built, "built-in"), ...of(path.join(this.built, "lib"), "shared"), ...of(this.mine, "yours")]; }
  /** Where a script of that name is: one's own first, then the lab's. */
  find(name) { const n = /\.ts$/.test(name) ? name : `${name}.ts`; for (const p of [path.resolve(n), ...(SCRIPT.test(n) ? [path.join(this.mine, n), path.join(this.built, n)] : [])]) if (fs.existsSync(p)) return p; return null; }
  /** Keep a script of one's own. `seen`: when the version it was made from was written, so that nobody's newer one is lost. */
  keep(name, text, seen) { if (!SCRIPT.test(name)) throw new Refused(`a script can't be called ${name}`); if (Buffer.byteLength(text) > 1e6) throw new Refused("a script can't be larger than 1 MB"); within(path.join(this.root, "lab"), this.mine); const to = path.join(this.mine, name); let had = null; try { had = fs.lstatSync(to); } catch { /* New. */ } if (had && !had.isFile()) throw new Refused("that name is taken by something that isn't a script"); if (had && seen !== undefined && Math.abs(had.mtimeMs - seen) > 1) return { ok: false, newer: fs.readFileSync(to, "utf8"), changed: had.mtimeMs }; fs.writeFileSync(`${to}.part`, text); fs.renameSync(`${to}.part`, to); return { ok: true, changed: fs.statSync(to).mtimeMs }; }
  /** A recording by its name: the newest of that name. */
  recording(name) { const r = this.list().find((x) => x.recording === name || x.id === name), t = r ? null : this.test(name); if (t) return t; if (!r) throw new Refused(`there is no recording called ${name}`); return JSON.parse(this.read(r.id, "data/recording.json").toString()); }
  /** A bench kept under a name: the newest of it. */
  bench(name) { const r = this.list().find((x) => x.bench === name || x.id === name); if (!r || !r.files.some((f) => f.file === "data/bench.json")) throw new Refused(`no bench is kept as ${name}`); return JSON.parse(this.read(r.id, "data/bench.json").toString()); }
  /** A survey of a plot, kept under a name. */
  survey(name) { const r = this.list().find((x) => x.survey === name || x.id === name); return r ? JSON.parse(this.read(r.id, "data/survey.json").toString()) : null; }
  /** Frame times kept under a name: the newest of it. */
  frames(name) { const r = this.list().find((x) => x.frames === name || x.id === name); if (!r) throw new Refused(`no frame times are kept as ${name}`); return JSON.parse(this.read(r.id, "data/frames.json").toString()); }
  /** What was reported from play, newest first. */
  reports() { return this.list().filter((r) => r.report); }
  /** Keep a report, with a name of its own. */
  async report(rec, about = {}) { const n = 1 + Math.max(0, ...this.reports().map((r) => Number(/^report(\d+)$/.exec(r.recording)?.[1] ?? 0))), name = `report${n}`, id = this.begin(rec.note ? `${name}-${rec.note}` : name, { recording: name, report: { note: rec.note, place: rec.place, ...(rec.fault && { fault: rec.fault.says }) }, world: rec.world, code: rec.code, star: true, ...about }); await this.save(id, "data/recording.json", JSON.stringify(rec)); this.note(id, { state: "done" }); return { name, id }; }
  // Reports kept as tests: played again whenever somebody asks, and the fault must not come. Those of a world that stays out of the repository stay out of it too.
  get kept() { return path.join(this.root, "lab/tests"); }
  tests() { const of = (dir) => { try { return fs.readdirSync(dir).filter((n) => /^[a-z0-9-]+\.json$/.test(n)).map((n) => ({ name: n.slice(0, -5), file: path.join(dir, n) })); } catch { return []; } }; return [...of(this.kept), ...of(path.join(this.kept, "private"))]; }
  test(name) { const t = this.tests().find((x) => x.name === name); return t ? JSON.parse(fs.readFileSync(t.file, "utf8")) : null; }
  own(world) { /* Whatever is not one of the lab's own towns is somebody's. */ if (world && !["lanternside", "scenes"].includes(world)) return true; try { return new RegExp(`id:\\s*["'\`]${world}["'\`]`).test(fs.readFileSync(path.join(this.root, "src/app/worlds.private.ts"), "utf8")); } catch { return false; } }
  keepTest(name, rec) { const n = slug(name), dir = this.own(rec.world) ? path.join(this.kept, "private") : this.kept, to = path.join(dir, `${n}.json`); within(path.join(this.root, "lab"), dir); fs.writeFileSync(`${to}.part`, JSON.stringify(rec)); fs.renameSync(`${to}.part`, to); return { name: n, file: path.relative(this.root, to) }; }
  /** The town a game is in when none is asked for, as in the browser (src/app/defaults.ts). */ first() { return this.worlds().includes("v3") ? "v3" : "lanternside"; }
  /** The folders under public/ that hold a world. */
  worlds() { const dir = path.join(this.root, "public"); return fs.readdirSync(dir).filter((n) => fs.existsSync(path.join(dir, n, "town.json"))).sort(); }
}
