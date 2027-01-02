import { existsSync, readdirSync, readFileSync } from "node:fs";
import { defineConfig } from "vite"; import { labServer, noEditor } from "./tools/lab/server.mjs";
// Bundling drops comments, and AMD's notice has to travel with the built code.
const banner = readFileSync(new URL("./amd-notice.txt", import.meta.url), "utf8");
// The dev menu's own parts, named here so that Vite has them ready: found late, they would make it load the page again the first time the menu opens.
const MENU = ["react", "react/jsx-runtime", "react/jsx-dev-runtime", "react-dom", "react-dom/client", "react-rnd", "cmdk", "uplot", "monaco-editor", "monaco-editor/languages/features/typescript/lib/typescriptServices.js", "monaco-editor/languages/features/typescript/lib/lib.js", "prettier/standalone", "prettier/plugins/estree", "prettier/plugins/typescript"];
// Towns whose files are on this machine only (src/app/defaults.ts). The lab's own two are listed in worlds.ts.
const PUBLIC = new URL("./public/", import.meta.url), made = readdirSync(PUBLIC).filter((n) => !["town", "scenes"].includes(n) && existsSync(new URL(`${n}/town.json`, PUBLIC))).sort();
export default defineConfig({ define: { MADE_TOWNS: JSON.stringify(made) }, plugins: [labServer(new URL(".", import.meta.url).pathname), noEditor()], base: "./", optimizeDeps: { include: MENU }, server: { watch: { ignored: ["runs", "lab/mine"].map((d) => `${new URL(`./${d}`, import.meta.url).pathname}/**`) } }, build: { target: "es2022", minify: false, modulePreload: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { banner, entryFileNames: "app.js", chunkFileNames: "[name].js", assetFileNames: "[name][extname]" } } }, worker: { format: "es", rollupOptions: { output: { entryFileNames: "[name].js" } } } });
