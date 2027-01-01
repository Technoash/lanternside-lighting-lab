// Checks scripts' types and turns them into plain JavaScript. Given the TypeScript that comes inside the editor (Monaco), so that the terminal and the menu always agree: the terminal hands it over from check.mjs, and the page from a worker. Nothing is run here.
const OPTIONS = (T) => ({ target: T.ScriptTarget.ES2022, module: T.ModuleKind.CommonJS, strict: true, lib: ["lib.es2022.d.ts"], types: [], noImplicitReturns: false, sourceMap: true });
/** Two rules of our own on top: a script can't switch the check off, and a wait may not be forgotten. */
export const rules = (T, program, file) => {
  const s = program.getSourceFile(file), c = program.getTypeChecker(), o = [], say = (n, says) => { const start = typeof n === "number" ? n : n.getStart(s), q = s.getLineAndCharacterOfPosition(start); o.push({ line: q.line + 1, column: q.character + 1, says }); };
  const m = /@ts-(nocheck|ignore|expect-error)/.exec(s.text); if (m) say(m.index, "the check can't be switched off");
  (function go(n) { if (n.kind === T.SyntaxKind.AnyKeyword) say(n, "say what type this is"); if (T.isExpressionStatement(n) && T.isCallExpression(n.expression)) { const t = c.getTypeAtLocation(n.expression); if (t.symbol?.name === "Promise") say(n, "put await in front, or void to let it run on"); } T.forEachChild(n, go); })(s); return o;
};
export class Core {
  constructor(T, libs, core) {
    this.T = T; this.files = { "/core.d.ts": core, "/lab.d.ts": "" }; this.version = {}; const read = (f) => this.files[f] ?? libs[f.replace(/^.*\//, "")], opt = OPTIONS(T);
    this.service = T.createLanguageService({ getCompilationSettings: () => opt, getScriptFileNames: () => Object.keys(this.files), getScriptVersion: (f) => String(this.version[f] ?? 1), getScriptSnapshot: (f) => { const t = read(f); return t === undefined ? undefined : T.ScriptSnapshot.fromString(t); }, getCurrentDirectory: () => "/", getDefaultLibFileName: () => "/lib/lib.es2022.full.d.ts", fileExists: (f) => read(f) !== undefined, readFile: read });
  }
  put(f, text) { if (this.files[f] === text) return; this.files[f] = text; this.version[f] = (this.version[f] ?? 0) + 1; }
  /** What the running game offers. */ types(text) { this.put("/lab.d.ts", text); }
  faults(f) { const T = this.T, of = (d) => { const p = d.file?.getLineAndCharacterOfPosition(d.start) ?? { line: 0, character: 0 }; return { line: p.line + 1, column: p.character + 1, says: T.flattenDiagnosticMessageText(d.messageText, " ").replace(/\s+/g, " ").slice(0, 300) }; }; return [...[...this.service.getSyntacticDiagnostics(f), ...this.service.getSemanticDiagnostics(f)].map(of), ...(f.startsWith("/scripts/") ? rules(T, this.service.getProgram(), f) : [])]; }
  /** The same from words that were sent: `main` is which one to run. */
  sources(main, texts) {
    for (const f of Object.keys(this.files)) if (f.startsWith("/scripts/")) delete this.files[f]; for (const [id, text] of texts) this.put(`/scripts/${id}.ts`, text.replace(/(\bfrom\s+["'])\.\.?\/(?:[^"']*\/)?([^"'/]+?)(?:\.(?:ts|js))?(["'])/g, "$1./$2$3")); const faults = []; for (const id of texts.keys()) for (const f of this.faults(`/scripts/${id}.ts`)) faults.push({ file: `${id}.ts`, ...f }); if (faults.length) return { ok: false, faults };
    const out = (id, end) => this.service.getEmitOutput(`/scripts/${id}.ts`).outputFiles.find((o) => o.name.endsWith(end)).text, js = (id) => out(id, ".js").replace(/\n?\/\/# sourceMappingURL=.*\s*$/, ""), maps = Object.fromEntries([...texts.keys()].map((k) => [k === main ? "main" : k, { file: `${k}.ts`, mappings: JSON.parse(out(k, ".js.map")).mappings }])); return { ok: true, js: js(main), others: Object.fromEntries([...texts.keys()].filter((k) => k !== main).map((k) => [k, js(k)])), text: texts.get(main), maps };
  }
  /** What our own two rules say of one script, for the editor, which finds everything else itself. */
  own(name, texts) { for (const f of Object.keys(this.files)) if (f.startsWith("/scripts/")) delete this.files[f]; for (const [id, text] of texts) this.put(`/scripts/${id}.ts`, text); const f = `/scripts/${name}.ts`; return rules(this.T, this.service.getProgram(), f); }
  /** One condition, as a breakpoint has it. `event`: which it is about, such as `lifts.arrive`: its own words are then in `e`, and who it is about in `who`. */
  condition(src, event) {
    const roots = [...new Set([...this.files["/lab.d.ts"].matchAll(/^ {4}readonly (\w+): (?:Many<|\{|[A-Z])/gm)].map((m) => m[1]))], [kind, name] = event ? [event.split(".")[0], event.split(".").at(-1)] : [], cap = (s) => s[0].toUpperCase() + s.slice(1), f = "/scripts/_condition.ts", names = [...new Set(roots.concat(["near", "ray", "get"]))].filter((r) => new RegExp(`\\b${r}\\b`).test(src));
    this.put(f, `import type * as L from "lab";\nexport default ({ ${names.join(", ")} }: L.Lab, e: ${event ? `L.${cap(kind)}Events["${name}"]` : "undefined"}, who: ${event ? `L.${cap(kind)}` : "undefined"}): boolean => Boolean(\n${src}\n);`); const bad = this.faults(f).map((d) => ({ ...d, line: Math.max(1, d.line - 2) })); delete this.files[f]; return bad;
  }
}
/** Whatever a script imports, by name: for whoever has to fetch those as well. */
export const asks = (text) => [...text.matchAll(/\bfrom\s+["'](\.\.?\/[^"']+)["']/g)].map((m) => m[1].split("/").at(-1).replace(/\.(ts|js)$/, ""));
/** Where in the script a fault was: from `main:33:23`, as the game says it of the JavaScript it ran, to the file and line somebody wrote. */
export const trace = (at, maps) => {
  const m = /^([\w-]+):(\d+):(\d+)$/.exec(at ?? ""), map = m && maps?.[m[1]]; if (!map) return null; /* The function it was wrapped in adds two lines, and a few letters to the first. */ const line = Number(m[2]) - 3, col = Number(m[3]) - 1 - (line === 0 ? 13 : 0), A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"; let l = 0, c = 0, best = null;
  map.mappings.split(";").forEach((row, n) => { let j = 0; for (const seg of row.split(",")) { if (!seg) continue; const v = []; let x = 0, s = 0; for (const ch of seg) { const d = A.indexOf(ch); x |= (d & 31) << s; if (d & 32) s += 5; else { v.push(x & 1 ? -(x >> 1) : x >> 1); x = s = 0; } } j += v[0]; if (v.length >= 4) { l += v[2]; c += v[3]; if (n < line || (n === line && j <= col)) best = { line: l + 1, column: c + 1 }; } } }); return best && { file: map.file, ...best };
};
