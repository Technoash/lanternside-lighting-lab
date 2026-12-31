// The words of the lab command, turned into what a game is asked (src/dev/bridge.ts). The menu's command box reads the same words.
export const split = (line) => { const o = []; let w = "", q = "", any = false; for (const c of line) { if (q) { if (c === q) q = ""; else w += c; } else if (c === '"' || c === "'") { q = c; any = true; } else if (/\s/.test(c)) { if (w || any) o.push(w); w = ""; any = false; } else w += c; } if (w || any) o.push(w); return o; };
export class Wrong extends Error { constructor(says, near = []) { super(says); this.code = "wrong_words"; this.near = near; } }
const FLAGS = new Set(["once", "quick", "run", "off", "clear", "no-wait", "anew", "json", "error", "live", "shut"]);
const options = (words) => { const pos = [], o = {}; for (let i = 0; i < words.length; i++) { const w = words[i]; if (w.startsWith("--") && w.length > 2) { const [k, ...v] = w.slice(2).split("="); if (v.length) o[k] = v.join("="); else if (FLAGS.has(k) || i + 1 >= words.length || words[i + 1].startsWith("--")) o[k] = true; else o[k] = words[++i]; } else pos.push(w); } return { pos, o }; };
/** 30s, 2m, 1.5h of game time, or a plain number of seconds. */
export const time = (w) => { const m = /^(\d+(?:\.\d+)?)(ms|s|m|h)?$/.exec(String(w)); if (!m) throw new Wrong(`${w} isn't a time: say 30s, 2m or 1h`); return Number(m[1]) * { ms: 0.001, s: 1, m: 60, h: 3600 }[m[2] ?? "s"]; };
const value = (w) => (w === "true" || w === "on" ? true : w === "false" || w === "off" ? false : w !== "" && !Number.isNaN(Number(w)) ? Number(w) : w), list = (w) => (w === undefined ? undefined : String(w).split(",").map((x) => x.trim()).filter(Boolean));
const KEEP = ["find", "get", "list", "help", "status", "about", "where", "look", "touching", "near", "watch", "log", "timings", "keep", "set", "freeze", "thaw", "reset", "do", "go", "hour", "weather", "dress", "as", "walk", "goto", "jump", "keys", "press", "put", "camera", "pause", "play", "step", "until", "wait", "continue", "break", "breaks", "unbreak", "record", "replay", "mark", "marks", "print", "stop-script", "run", "check-script", "format", "scripts", "runs", "star", "types", "cost", "fly", "measure", "plots", "rebuild", "reroll", "rolls", "swap"];
export const VERBS = KEEP;
/** What each command is, for `help` with no name. */
export const HELP = {
  Look: { "find <words>": "search every value, action and event", "get <name …>": "read values: people.her.speed, sky, lifts.*.door", "list [kind]": "a table: --near people.her --within 5 --sort -speed --columns at,mode --most 20", "help <name>": "what something is, takes and says", "watch <name …> --for 5s --every 0.1": "read values as time goes on", "where [place or thing]": "which plot, floor and room", "look [--from place --to place]": "what is in the middle of the view", "touching <thing>": "what it touches", "near <thing> [metres]": "what is around it", "timings": "the game's work by part", "cost [plot|floor|room|item] [--in here] [--sort unseen] [--seen no]": "what costs performance, by place", "measure <place or prop>": "leave it out for a moment, and say what that saves", "fly <place>": "look at a plot, a floor or a room", "log --on lifts.*,people.her.fall": "keep a list of events; log alone reads it", status: "the game in a few lines" },
  Change: { "set <name> <value>": "change a value", "freeze <name> [value]": "hold it there", "thaw <name>": "let go", "reset [name]": "back as it was", "do <action> [word=value …]": "do something: do lifts.th_a.go floor=3" },
  Places: { "go \"<place>\"": "one of the lab's places, with the camera free: then say as her to play her", "hour <0-24>": "time of day", "weather <dry|light|heavy|wet>": "the weather", "put <x,y,z> [--who him]": "stand somebody somewhere" },
  Characters: { "as <her|him|drive|walk|fly>": "whose part to take", "walk <x,y,z …> [--run] [--who him]": "go through places on foot", "goto <x,y,z or thing> [--run]": "find a way there on foot and take it", "jump [--who him]": "jump once", "keys <KeyW …> --for 2s": "hold keys", "press <group> \"<button>\"": "a button of the lab's panel", "dress <her|him> --clothes … --hair … --shoes …": "change clothes" },
  Time: { pause: "hold the world", "play [30s] [--speed 8]": "let it go on: for so long, or by itself", "step [n]": "so many steps", "until \"<condition>\" [--within 60s]": "go on until it is true", "wait [event] [--within 60s]": "go on until it happens, or something stops it", continue: "go on to the next stop" },
  Breakpoints: { "break --on lifts.arrive [--if \"e.floor === '3'\"]": "stop at an event", "break --flips people.her.grounded": "stop when it changes", "break --above rays.left 0 [--for 2s]": "stop past a number; --below too", "break --when \"<condition>\"": "stop when it is true", "… --once --after 5 --keep a,b --then note": "what else to do", breaks: "all of them, and what they caught", "unbreak [id]": "take one away, or all" },
  Plots: { plots: "those there are", "rebuild <plot>": "make it again after its generator's code changed, and take it into the running game", "reroll <plot> [--seed 11]": "the same with another number behind it: a roll of the dice, or one you had", "rolls [plot]": "every number tried, and what came of it", swap: "take in whatever was made anew outside" },
  Camera: { "camera at <x,y,z> [--look x,y,z]": "hold it there", "camera follow <thing>": "keep looking at it", "camera path <x,y,z …> --over 4s [--at thing]": "along a line", "camera free": "back to the player" },
  Repeat: { record: "keep what is done to the controls; record --end name stops and saves it", "replay [name] [--anew]": "play one again and say if it went the same way; --anew starts the game again first, at the same moment", "mark <name>": "name this moment", "back <name>": "start the game again and go to that moment", print: "the world in a few letters: the same letters, the same world" },
  Scripts: { "run <script> [--word value …] [--pace 1] [--no-wait]": "check a script's types and run it; its questions are options", "check-script <file>": "only check it", "format <file>": "tidy it", scripts: "those there are, and those running", "stop-script [id]": "stop one, or all", runs: "the newest runs, with where their files are", "star <run>": "keep a run for good", types: "the types scripts are checked against" },
  Games: { "start [name] [--world v3] [--seed 1] [--crowd no]": "another game", games: "those running", "stop [name]": "end one", worlds: "what this computer has" },
};
/** Words after the game's name, into something to ask. */
export function ask(words) {
  const [verb, ...rest] = words, { pos, o } = options(rest), need = (i, what) => { if (pos[i] === undefined) throw new Wrong(`${verb} needs ${what}`); return pos[i]; }, who = o.who ? `people.${o.who}` : "people.me", wait = o["no-wait"] ? { wait: false } : {}, run = { ...(o.within && { within: time(o.within) }), ...(o.pace && { pace: Number(o.pace) }) };
  const how = (from) => { const h = {}, loose = []; for (const w of pos.slice(from)) { const m = /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(w); if (m) h[m[1]] = value(m[2]); else loose.push(value(w)); } for (const [k, v] of Object.entries(o)) if (!["no-wait", "json"].includes(k)) h[k] = value(v); if (loose.length) h._ = loose; return h; };
  switch (verb) {
    case "about": case "status": return { do: "about" };
    case "find": return { do: "find", words: rest.filter((w) => !w.startsWith("--")).join(" "), ...(o.most && { most: Number(o.most) }) };
    case "get": need(0, "a name"); return { do: "get", path: pos };
    case "list": return { do: "list", kind: pos[0], near: o.near, within: o.within && Number(o.within), sort: o.sort, columns: list(o.columns), if: o.if, most: o.most && Number(o.most) };
    case "help": return { do: "help", path: need(0, "a name") };
    case "where": return { do: "where", ...(pos[0] && { at: pos[0] }) };
    case "look": return { do: "look", from: o.from, to: o.to };
    case "touching": return { do: "touching", thing: need(0, "a thing") };
    case "near": return { do: "near", thing: need(0, "a thing or a place"), within: Number(pos[1] ?? o.within ?? 5) };
    case "watch": need(0, "a name"); return { do: "run", watch: pos, every: time(o.every ?? "0.1s"), seconds: time(o.for ?? "5s"), ...run };
    case "log": return { do: "log", on: o.on === true ? pos.join(",") : o.on, off: o.off, clear: o.clear, most: o.most && Number(o.most) };
    case "timings": return { do: "timings", ...(o.steps && { steps: Number(o.steps) }) };
    case "keep": return { do: "keep", path: pos, ...(o.seconds && { seconds: Number(o.seconds) }) };
    case "set": { const m = /^([\w.~*]+)=([\s\S]*)$/.exec(pos[0] ?? ""); if (m) return { do: "set", path: m[1], to: m[2] }; return { do: "set", path: need(0, "a name"), to: need(1, "a value") }; }
    case "freeze": return { do: "freeze", path: need(0, "a name"), ...(pos[1] !== undefined && { to: pos[1] }) };
    case "thaw": return { do: "thaw", path: need(0, "a name") };
    case "reset": return { do: "reset", path: pos[0] };
    case "do": return { do: "act", path: need(0, "an action"), how: how(1), ...wait };
    case "go": return { do: "act", path: "world.go", how: { place: need(0, "a place") } };
    case "hour": return { do: "set", path: "sky.hour", to: need(0, "an hour") };
    case "weather": return { do: "set", path: "sky.weather", to: need(0, "a weather") };
    case "put": return { do: "act", path: `${who}.put`, how: { at: need(0, "a place"), ...(o.facing && { facing: Number(o.facing) }) } };
    case "as": return ["her", "him"].includes(need(0, "somebody")) ? { do: "act", path: `people.${pos[0]}.play` } : { do: "set", path: "camera.mode", to: pos[0] };
    case "walk": need(0, "a place"); return { do: "act", path: `${who}.walk`, how: { path: pos.join(" "), ...(o.run && { run: true }), ...(o.speed && { speed: Number(o.speed) }) }, ...wait };
    case "goto": return { do: "act", path: `${who}.goTo`, how: { to: need(0, "a place"), ...(o.run && { run: true }) }, ...wait };
    case "jump": return { do: "act", path: `${who}.jump`, ...wait };
    case "keys": need(0, "a key, such as KeyW"); return { do: "keys", keys: pos, for: time(o.for ?? "0.05s") };
    case "press": return { do: "act", path: `controls.${need(0, "a group of the panel")}.press`, how: pos[1] === undefined ? {} : { choice: pos[1] } };
    case "dress": return { do: "act", path: `people.${need(0, "somebody")}.wear`, how: Object.fromEntries(["clothes", "hair", "shoes"].filter((k) => o[k]).map((k) => [k, o[k]])) };
    case "camera": { const a = need(0, "at, follow, path or free"); if (a === "at") return { do: "act", path: "camera.put", how: { at: need(1, "a place"), ...(o.look && { look: o.look }), ...(o.lens && { lens: Number(o.lens) }) } }; if (a === "follow") return { do: "act", path: "camera.follow", how: { what: need(1, "a thing"), ...(o.back && { back: Number(o.back) }), ...(o.up && { up: Number(o.up) }) } }; if (a === "path") return { do: "act", path: "camera.travel", how: { path: pos.slice(1).join(" "), over: time(o.over ?? "4s"), ...(o.look && { look: o.look }), ...(o.at && { at: o.at }) }, ...wait }; if (a === "free") return { do: "act", path: "camera.release" }; throw new Wrong(`camera takes at, follow, path or free, not ${a}`); }
    case "pause": return { do: "pause" };
    case "play": return pos[0] || o.speed === undefined ? { do: "run", seconds: time(pos[0] ?? "1s"), ...(o.speed && { pace: Number(o.speed) }) } : { do: "go_on", speed: Number(o.speed) };
    case "step": return { do: "run", steps: Number(pos[0] ?? 1) };
    case "until": return { do: "run", until: need(0, "a condition"), ...run };
    case "wait": return pos[0] ? { do: "run", on: pos[0], if: o.if, ...run } : { do: "wait", ...run };
    case "continue": return { do: "run", seconds: o.within ? time(o.within) : 3600 };
    case "break": { const a = { do: "break", once: o.once, ...(o.for && { for: time(o.for) }), ...(o.after && { after: Number(o.after) }), keep: list(o.keep), then: o.then }; if (o.error || o.on === "error") return { ...a, on: "error" }; for (const k of ["above", "below"]) if (o[k]) { const [p, n = pos[0]] = String(o[k]).split(/[\s,]+/); if (n === undefined || Number.isNaN(Number(n))) throw new Wrong(`--${k} needs a name and a number: --${k} rays.left 0`); return { ...a, [k]: [p, Number(n)], ...(o.if && { if: o.if }) }; } if (o.on) return { ...a, on: o.on, if: o.if }; if (o.flips) return { ...a, flips: o.flips }; if (o.when) return { ...a, when: o.when }; throw new Wrong("break needs --on, --flips, --above, --below or --when"); }
    case "breaks": return { do: "breaks" }; case "unbreak": return { do: "unbreak", id: pos[0] };
    case "record": return { do: "record", end: Boolean(o.end) }; case "replay": return { do: "replay" };
    case "mark": return { do: "mark", name: pos[0] }; case "marks": return { do: "marks" }; case "print": return { do: "print" };
    case "types": return { do: "types" }; case "scripts": return { do: "scripts" }; case "stop-script": return { do: "stop_script", id: pos[0] };
    case "cost": return { do: "cost", by: pos[0], sort: o.sort, most: o.most && Number(o.most), in: o.in, seen: o.seen, words: o.words }; case "plots": return { do: "plots" }; case "swap": return { do: "swap" }; case "rebuild": return { do: "rebuild", plot: pos.join(" ") || "here" }; case "reroll": return { do: "rebuild", plot: pos.join(" ") || "here", seed: o.seed === undefined ? "new" : Number(o.seed) }; case "rolls": return { do: "rolls", ...(pos[0] && { plot: pos.join(" ") }) }; case "measure": return { do: "measure", what: need(0, "a place or a prop") }; case "fly": return { do: "fly", to: need(0, "a place") };
    default: throw new Wrong(`there is no command called ${verb}`, KEEP.filter((k) => k.startsWith(verb.slice(0, 2))).slice(0, 5));
  }
}
/** An answer as somebody reads it in a terminal. */
export function plain(a) {
  if (!a.ok) return `${a.says}${a.faults ? a.faults.slice(0, 20).map((f) => `\n  ${f.file ? `${f.file}:` : ""}${f.line}:${f.column} ${f.says}`).join("") : ""}${a.near?.length ? `\n  did you mean ${a.near.join(", ")}?` : ""}${a.errors ? `\n  the game reported: ${a.errors.join(" | ")}` : ""}`;
  const { ok, step, time: t, paused, errors, ...r } = a, short = (x) => (x === null || x === undefined ? "-" : typeof x !== "object" ? String(x) : "x" in x && "z" in x ? `${[x.x, x.y, x.z].map((n) => Number(n).toFixed(2)).join(",")}` : JSON.stringify(x)), out = [], table = (cols, rows) => { const w = cols.map((c, i) => Math.min(44, Math.max(c.length, ...rows.map((q) => short(q[i]).length)))); return [cols, ...rows].map((q, n) => q.map((x, i) => (n ? short(x) : x).slice(0, 44).padEnd(w[i])).join("  ").trimEnd()).map((l) => `  ${l}`).join("\n"); };
  for (const [k, v] of Object.entries(r)) { if (v === undefined) continue; if (k === "rows") { out.push(table(["name", ...r.columns], v.map((q) => [q.name, ...r.columns.map((c) => q[c])]))); if (r.of > v.length) out.push(`  … ${v.length} of ${r.of}`); } else if (k === "columns" || k === "of") continue; else if (k === "watched") out.push(table(v.columns, v.rows)); else if (Array.isArray(v) && v.length && typeof v[0] === "object") { const c = [...new Set(v.flatMap((q) => Object.keys(q)))]; out.push(`${k}\n${table(c, v.map((q) => c.map((x) => q[x])))}`); } else if (k === "values" || (v && typeof v === "object" && !Array.isArray(v) && !("x" in v))) out.push(`${k === "values" ? "" : `${k}\n`}${Object.entries(v).map(([n, x]) => `  ${n}  ${short(x)}`).join("\n")}`); else out.push(`${k}: ${Array.isArray(v) ? v.join(", ") : short(v)}`); }
  void ok; out.push(`[step ${step}, ${t} s${paused ? ", held" : ""}]`); if (errors) out.push(`the game reported: ${errors.join(" | ")}`); return out.join("\n");
}
