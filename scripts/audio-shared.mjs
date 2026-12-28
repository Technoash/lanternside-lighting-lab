// A small server of its own and a headless Chrome, so nothing that is already running is disturbed.
import { createServer } from "vite"; import { chromium } from "playwright"; import os from "node:os"; import path from "node:path"; import fs from "node:fs"; import { fileURLToPath } from "node:url";
export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export async function open(o = {}) {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "audio-")), server = await createServer({ root: ROOT, configFile: false, cacheDir, logLevel: "error", server: { port: 5191, hmr: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] } }); await server.listen();
  const base = `http://localhost:${server.config.server.port}`, real = server.resolvedUrls?.local[0]?.replace(/\/$/, "") ?? base, browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--autoplay-policy=no-user-gesture-required", ...(o.args ?? [])] }), page = await browser.newPage(o.page ?? {}), trouble = [];
  page.on("console", (m) => { if (["error", "warning"].includes(m.type()) && !/favicon/.test(m.location().url)) trouble.push(m.text().slice(0, 300)); }); page.on("pageerror", (e) => trouble.push(e.message));
  return { page, base: real, trouble, version: browser.version(), close: async () => { await browser.close(); await server.close(); fs.rmSync(cacheDir, { recursive: true, force: true }); } };
}
