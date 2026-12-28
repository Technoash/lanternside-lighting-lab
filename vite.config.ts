import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
// Bundling drops comments, and AMD's notice has to travel with the built code.
const banner = readFileSync(new URL("./amd-notice.txt", import.meta.url), "utf8");
export default defineConfig({ base: "./", build: { target: "es2022", minify: false, modulePreload: false, chunkSizeWarningLimit: 4000, rollupOptions: { output: { banner, entryFileNames: "app.js", chunkFileNames: "[name].js", assetFileNames: "[name][extname]" } } }, worker: { format: "es", rollupOptions: { output: { entryFileNames: "[name].js" } } } });
