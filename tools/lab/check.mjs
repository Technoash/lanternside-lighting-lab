// The type check for the lab command: the parts of core.mjs, with the TypeScript inside Monaco and the files on this computer.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { pathToFileURL } from "node:url"; import { asks, Core } from "./core.mjs";
export { trace } from "./core.mjs";
export class Checker extends Core {
  static async open(root) { const dir = path.join(root, "node_modules/monaco-editor/esm/vs/languages/features/typescript/lib"), [a, b] = await Promise.all(["typescriptServices.js", "lib.js"].map((f) => import(pathToFileURL(path.join(dir, f))))), c = new Checker(a.typescript, b.libFileMap, fs.readFileSync(path.join(root, "lab/core.d.ts"), "utf8")); c.root = root; return c; }
  /** A script from a file, with whatever it imports from beside it or from lab/scripts/lib. */
  script(file) {
    const seen = new Map(), dirs = [path.join(this.root, "lab/scripts/lib"), path.join(this.root, "lab/scripts")], load = (at) => { const id = path.basename(at).replace(/\.ts$/, ""); if (seen.has(id)) return; const text = fs.readFileSync(at, "utf8"); seen.set(id, text); for (const n of asks(text)) { const hit = [path.dirname(at), ...dirs].map((d) => path.join(d, `${n}.ts`)).find((p) => fs.existsSync(p)); if (hit) load(hit); } }; load(path.resolve(file));
    return this.sources(path.basename(file).replace(/\.ts$/, ""), seen);
  }
}
/** Tidies a script, by the small settings beside it. */
export const format = async (root, text) => { const { format: f } = createRequire(path.join(root, "package.json"))("prettier"); let own = {}; try { own = JSON.parse(fs.readFileSync(path.join(root, "lab/.prettierrc.json"), "utf8")); } catch { /* As it comes. */ } return f(text, { ...own, parser: "typescript" }); };
