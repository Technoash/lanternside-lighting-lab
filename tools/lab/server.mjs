// The lab's own server, beside Vite's while somebody works on the lab: it keeps what a run in the page leaves behind (its log, pictures, data) and a person's scripts, in the same folders as the lab command. Never part of a build.
// Who may use it: a page of this very server, on this computer, that was given this start's key. Where it writes: runs/ and lab/mine/, under plain names (files.mjs), and nowhere else.
import { randomBytes, timingSafeEqual } from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { Films } from "./film.mjs"; import { Files, Refused } from "./files.mjs"; import { Rebuild } from "./rebuild.mjs";
const HERE = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]), NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]), KINDS = { ".png": "image/png", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".json": "application/json", ".csv": "text/csv", ".txt": "text/plain; charset=utf-8", ".ts": "text/plain; charset=utf-8" }, WORDS = 2e6;
/** Why a request is turned away, or nothing. */
export const refuse = (q, key) => {
  if (!HERE.has(q.socket.remoteAddress)) return "only this computer may use this"; const host = q.headers.host ?? "", name = host.replace(/:\d+$/, ""); if (!NAMES.has(name)) return "that isn't this server's name";
  const from = q.headers.origin, site = q.headers["sec-fetch-site"]; if (from !== undefined && from !== `http://${host}` && from !== `https://${host}`) return "another page asked"; if (site !== undefined && site !== "same-origin") return "another page asked"; if (key === null) return site === "same-origin" ? null : "only the lab's page is given a key";
  const a = Buffer.from(String(q.headers["x-lab-key"] ?? "")), b = Buffer.from(key); return a.length === b.length && timingSafeEqual(a, b) ? null : "the key is wrong";
};
const words = async (q) => { let s = ""; for await (const c of q) { s += c; if (s.length > WORDS) throw new Refused("that is too much at once"); } return s ? JSON.parse(s) : {}; };
export const handler = (files, key, again = new Rebuild(files.root), films = new Films(files)) => async (q, r) => {
  const url = new URL(q.url, "http://lab/"), what = url.pathname.replace(/^\/__lab\/?/, "").replace(/^\/+/, ""), tell = (code, o) => { r.statusCode = code; r.setHeader("content-type", "application/json"); r.setHeader("cache-control", "no-store"); r.end(JSON.stringify(o)); }, no = refuse(q, what === "key" ? null : key); if (no) { q.resume(); tell(403, { ok: false, says: no }); return; }
  const text = (o, k) => { if (typeof o[k] !== "string") throw new Refused(`${k} is missing`); return o[k]; };
  try {
    switch (`${q.method} ${what}`) {
      case "GET key": return tell(200, { ok: true, key }); case "GET runs": return tell(200, { ok: true, runs: files.list().slice(0, 200) }); case "GET scripts": return tell(200, { ok: true, scripts: files.scripts() });
      case "GET file": { const f = files.at(url.searchParams.get("run") ?? "", url.searchParams.get("file") ?? ""); if (!fs.existsSync(f)) return tell(404, { ok: false, says: "it isn't there" }); r.setHeader("content-type", KINDS[path.extname(f).toLowerCase()] ?? "application/octet-stream"); r.setHeader("x-content-type-options", "nosniff"); r.setHeader("cache-control", "no-store"); fs.createReadStream(f).pipe(r); return; }
      case "PUT file": return tell(200, { ok: true, ...(await files.save(url.searchParams.get("run") ?? "", url.searchParams.get("file") ?? "", q)) });
      case "POST begin": { const o = await words(q); return tell(200, { ok: true, run: files.begin(text(o, "name"), { ...(o.about ?? {}), from: "the menu" }) }); }
      case "POST lines": { const o = await words(q); if (!Array.isArray(o.lines)) throw new Refused("lines are missing"); files.line(text(o, "run"), o.lines.map(String).join("\n")); return tell(200, { ok: true }); }
      case "POST note": { const o = await words(q); files.note(text(o, "run"), o.more ?? {}); return tell(200, { ok: true }); } case "POST star": { const o = await words(q); files.star(text(o, "run"), o.on !== false); return tell(200, { ok: true }); }
      case "POST keep": { const o = await words(q); return tell(200, files.keep(text(o, "name"), text(o, "text"), typeof o.seen === "number" ? o.seen : undefined)); }
      case "GET rebuild": return tell(200, { ok: true, now: again.state() }); case "POST rebuild-stop": await words(q); again.stop(); return tell(200, { ok: true });
      case "POST rebuild": { const o = await words(q), said = { world: text(o, "world"), plot: text(o, "plot"), ...(o.seed !== undefined && { seed: o.seed === "new" ? "new" : Number(o.seed) }) }, was = again.now; /* It takes a minute: the answer comes at once, and the page looks in now and then. */ const p = again.make(said); p.catch(() => {}); await Promise.race([p, new Promise((d) => setTimeout(d, 60))]); if (again.now === was) await p; return tell(200, { ok: true, now: again.state() }); }
      case "GET rolls": { const w = url.searchParams.get("world") ?? "", p = url.searchParams.get("plot") ?? undefined, can = again.can(w); let names = []; try { names = p ? [p] : [...again.tiles(w).keys()]; } catch { /* Said in `can`. */ } return tell(200, { ok: true, can, seeds: can.reroll ? Object.fromEntries(names.map((n) => [n, again.seed(w, n)])) : {}, rolls: again.rolls(w, p) }); }
      case "POST film-begin": { const o = await words(q); return tell(200, { ok: true, ...films.begin(text(o, "run"), o.how ?? {}) }); } case "POST film-end": return tell(200, { ok: true, ...(await films.end(text(await words(q), "run"))) }); case "POST film-drop": films.drop(text(await words(q), "run")); return tell(200, { ok: true });
      case "POST film-frame": { const parts = []; let n = 0; for await (const c of q) { n += c.length; if (n > 6e7) throw new Refused("that picture is too large"); parts.push(c); } return tell(200, { ok: true, frames: await films.frame(url.searchParams.get("run") ?? "", Buffer.concat(parts)) }); }
      case "GET recording": return tell(200, { ok: true, recording: files.recording(url.searchParams.get("name") ?? "") }); default: q.resume(); return tell(404, { ok: false, says: "there is nothing of that name" });
    }
  } catch (e) { q.resume(); if (!r.headersSent) tell(e instanceof Refused || e instanceof SyntaxError ? 400 : 500, { ok: false, says: e instanceof SyntaxError ? "that can't be read" : e.message }); }
};
/** A build that others can open has no script editor, no type check and none of what they need: the menu there shows, pins and charts. */
export const noEditor = () => ({ name: "no-editor", apply: "build", enforce: "pre", load(id) { return /[\\/]src[\\/]dev[\\/]menu[\\/](editor\.tsx|checker\.ts)$/.test(id) ? { code: "export default null; export class Checking {}", map: null } : null; } });
/** For Vite, while it serves the lab. */
export const labServer = (root) => ({ name: "lab-server", apply: "serve", configureServer(s) { s.middlewares.use("/__lab", ((h) => (q, r) => void h(q, r))(handler(new Files(root), randomBytes(24).toString("hex")))); } });
