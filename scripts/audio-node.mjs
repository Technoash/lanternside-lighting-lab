// Lets Node run the audio engine's TypeScript as it stands: a ".js" import that is really a ".ts" file is found.
//   node --import ./scripts/audio-node.mjs --test "tests/audio/*.test.mjs"
import { registerHooks } from "node:module"; import { existsSync } from "node:fs"; import { fileURLToPath } from "node:url";
registerHooks({ resolve(name, context, next) {
  if (/^\.{1,2}\/.*\.js$/.test(name) && context.parentURL) { const real = new URL(name, context.parentURL), ts = new URL(real.href.replace(/\.js$/, ".ts")); if (!existsSync(fileURLToPath(real)) && existsSync(fileURLToPath(ts))) return next(ts.href, context); }
  return next(name, context);
}, load(url, context, next) { return url.endsWith("?url") ? { format: "module", source: `export default ${JSON.stringify(url)}`, shortCircuit: true } : next(url, context); } });
