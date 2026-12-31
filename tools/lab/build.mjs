// The lab's own code, put together for Node: main.ts and the workers it starts. The browser gets it from Vite; both come from the same files.
import { createHash } from "node:crypto"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
/** Vite's list of files by pattern, for the one place that asks for it. */
const globs = { name: "globs", setup(b) { b.onLoad({ filter: /app[\\/]worlds\.ts$/ }, (a) => { const src = fs.readFileSync(a.path, "utf8"), mine = path.join(path.dirname(a.path), "worlds.private.ts"); return { loader: "ts", contents: src.replace(/import\.meta\.glob<[^(]*>\([^)]*\)/, fs.existsSync(mine) ? "({ mine: MINE_FILE } as Record<string, { MINE: World[] }>)" : "({} as Record<string, { MINE: World[] }>)") + (fs.existsSync(mine) ? '\nimport * as MINE_FILE from "./worlds.private.js";' : "") }; }); } };
/** What Vite gives an address for: here a name nobody opens. */
const urls = { name: "urls", setup(b) { b.onResolve({ filter: /\?(url|worker)/ }, (a) => ({ path: a.path, namespace: "url" })); b.onLoad({ filter: /.*/, namespace: "url" }, (a) => ({ contents: `export default ${JSON.stringify(a.path)};` })); } };
/** Files taken in as words, and the editor, which only a browser can show. */
const extras = { name: "extras", setup(b) { b.onResolve({ filter: /\?raw$/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.slice(0, -4)), namespace: "raw" })); b.onLoad({ filter: /.*/, namespace: "raw" }, (a) => ({ contents: fs.readFileSync(a.path, "utf8"), loader: "text" })); b.onLoad({ filter: /menu[\\/]editor\.tsx$/ }, () => ({ contents: "export default () => null;" })); } };
const WORKERS = ["src/town/tile.worker.ts", "src/town/animals/shape.worker.ts", "src/dev/menu/check.worker.ts"];
const newest = (dir) => { let t = 0, n = 0; for (const e of fs.readdirSync(dir, { withFileTypes: true, recursive: true })) if (e.isFile() && /\.(ts|tsx|css|mjs|js|json)$/.test(e.name)) { const s = fs.statSync(path.join(e.parentPath ?? e.path, e.name)); t = Math.max(t, s.mtimeMs); n++; } return `${n}:${t}`; };
/** The state of the files that a game is made of, in one word. */ export const stamp = (root) => createHash("sha256").update(newest(path.join(root, "src"))).update(newest(path.join(root, "tools/lab"))).update(fs.readFileSync(path.join(root, "lab/core.d.ts"))).digest("hex").slice(0, 12);
/** Built once for each state of the files, and kept. */
export async function build(root) {
  const key = stamp(root), out = path.join(root, "node_modules/.cache/lab", key); if (fs.existsSync(path.join(out, "done"))) return out;
  const { build: make } = createRequire(path.join(root, "package.json"))("esbuild"), tmp = `${out}.${process.pid}`; const all = { bundle: true, platform: "node", format: "esm", outdir: tmp, outExtension: { ".js": ".mjs" }, sourcemap: "linked", logLevel: "error", absWorkingDir: root, target: "node22", mainFields: ["module", "main"], conditions: ["module", "import"], external: ["node:*"], plugins: [globs, extras, urls], define: { "import.meta.env.DEV": "true" }, loader: { ".css": "empty" }, banner: { js: "" } };
  await make({ ...all, entryPoints: [{ in: "src/app/main.ts", out: "main" }, ...WORKERS.map((w) => ({ in: w, out: path.basename(w, ".ts") }))] });
  fs.copyFileSync(path.join(root, "tools/lab/thread.mjs"), path.join(tmp, "thread.mjs")); fs.writeFileSync(path.join(tmp, "done"), ""); try { fs.renameSync(tmp, out); } catch { fs.rmSync(tmp, { recursive: true, force: true }); /* Another got there first. */ }
  const old = fs.readdirSync(path.dirname(out)).map((n) => path.join(path.dirname(out), n)).filter((p) => p !== out).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs); for (const p of old.slice(3)) fs.rmSync(p, { recursive: true, force: true }); return out;
}
