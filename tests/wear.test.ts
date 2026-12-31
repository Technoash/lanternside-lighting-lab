// Wear (gpu/wear.wgsl.ts) is a finish of its own: no other finish, and no world made before it, comes to its code, and its strength is read from a byte that nobody else claims.
//   esbuild tests/wear.test.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/wear.test.mjs && node node_modules/.cache/wear.test.mjs [<folder of made worlds> ...]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { MeshoptDecoder } from "meshoptimizer";
import { isWear, WEAR, WEAR_SHINE, wearRough } from "../src/engine/gpu/wear.wgsl.js";
import { isDecal, isWorn, specOf } from "../src/town/materials.js";

assert.equal(specOf("wear").more, WEAR); assert.equal(specOf("wear.shine").more, WEAR_SHINE); assert.ok(isWorn("wear") && isWorn("wear.shine") && !isWorn("lines") && !isWorn("paint") && isDecal("marking"));
assert.ok(wearRough(1) < 0.5 && wearRough(9) < 0.5, "above a half means that it glows");
type Mesh = { mat: string; layer: string; v: [number, number, number] }; type Pack = { file: string; meshes: Mesh[] };
await MeshoptDecoder.ready; const mats = new Set<string>(); let worlds = 0, claimed = 0, corners = 0, worn = 0;
for (const root of process.argv.slice(2)) for (const dir of [root, ...fs.readdirSync(root).map((d) => path.join(root, d))]) {
  const at = path.join(dir, "town.json"); if (!fs.existsSync(at)) continue; worlds++; const t = JSON.parse(fs.readFileSync(at, "utf8")), props = t.props?.file, packs: Pack[] = [...t.tiles, ...(t.far ? [t.far] : []), ...t.protos.flatMap((p: { near: Pack; far?: Pack }) => [p.near, ...(p.far ? [p.far] : [])].map((q) => ({ file: props, meshes: q.meshes })))];
  const read = new Map<string, Uint8Array>(); for (const p of packs) { let b = read.get(p.file); if (!b) read.set(p.file, (b = new Uint8Array(fs.readFileSync(path.join(dir, p.file))))); for (const m of p.meshes) { if (isWorn(m.mat)) { worn++; continue; } mats.add(m.mat); const v = new Uint8Array(m.v[2] * 16); MeshoptDecoder.decodeVertexBuffer(v, m.v[2], 16, b.subarray(m.v[0], m.v[0] + m.v[1])); for (let i = 11; i < v.length; i += 16) { corners++; if (v[i]) claimed++; } } }
}
for (const m of mats) assert.ok(!isWear(specOf(m).more ?? 0), `${m} would be drawn as wear`);
console.log(`ok   ${worlds} worlds, ${mats.size} finishes, none of them wear (${worn} parts of wear left out); the twelfth byte is used at ${claimed} of ${corners} corners`);
