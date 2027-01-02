// A check of a town's surface colours, in words: `npm run surfaces:colour [-- public/town]`. What a surface gives back is its material's colour times
// its corners' own, squared (tile.worker.ts); here that is summed by area, and what is too white, too black or grey is counted. Nothing is changed.
import fs from "node:fs";
import { MeshoptDecoder } from "meshoptimizer";
import { CLASS, specOf } from "../src/town/materials.js";
import type { Manifest, PackSpec } from "../src/town/types.js";
const folder = process.argv[2] ?? "public/town", town = JSON.parse(fs.readFileSync(`${folder}/town.json`, "utf8")) as Manifest, STRIDE = 16;
/** Past these a surface is suspect: white paint gives back about 0.75 of the light and charcoal about 0.03. */
const WHITE = 0.75, BLACK = 0.02, GREY = 0.12;
const sums = new Map<string, { area: number; r: number; g: number; b: number; white: number; black: number; grey: number }>();
function add(bytes: Uint8Array, spec: PackSpec, times: number): void {
  for (const m of spec.meshes) {
    const s = specOf(m.mat); if (s.class === CLASS.glow || s.class === CLASS.window || s.class === CLASS.leaf || /glass|water/.test(m.mat)) continue;
    const v = new Uint8Array(m.v[2] * STRIDE), i = new Uint32Array(m.i[2]); MeshoptDecoder.decodeVertexBuffer(v, m.v[2], STRIDE, bytes.subarray(m.v[0], m.v[0] + m.v[1])); MeshoptDecoder.decodeIndexBuffer(new Uint8Array(i.buffer), m.i[2], 4, bytes.subarray(m.i[0], m.i[0] + m.i[1]));
    const u = new Uint16Array(v.buffer), at = (p: number, k: number): number => (u[p * 8 + k]! / 65535) * spec.size[k]!;
    let t = sums.get(m.mat); if (!t) sums.set(m.mat, (t = { area: 0, r: 0, g: 0, b: 0, white: 0, black: 0, grey: 0 }));
    for (let n = 0; n < i.length; n += 3) {
      const a = i[n]!, [p, q] = [i[n + 1]!, i[n + 2]!].map((o) => [0, 1, 2].map((k) => at(o, k) - at(a, k))) as [number[], number[]];
      const area = (Math.hypot(p[1]! * q[2]! - p[2]! * q[1]!, p[2]! * q[0]! - p[0]! * q[2]!, p[0]! * q[1]! - p[1]! * q[0]!) / 2) * times;
      const [r, g, b] = [0, 1, 2].map((k) => s.colour[k]! * (v[a * STRIDE + 8 + k]! / 255) ** 2) as [number, number, number], light = 0.2126 * r + 0.7152 * g + 0.0722 * b, high = Math.max(r, g, b);
      t.area += area; t.r += r * area; t.g += g * area; t.b += b * area; if (light > WHITE) t.white += area; if (light < BLACK) t.black += area; else if (high - Math.min(r, g, b) < GREY * high) t.grey += area;
    }
  }
}
await MeshoptDecoder.ready;
const read = (f: string): Uint8Array => new Uint8Array(fs.readFileSync(`${folder}/${f}`));
for (const t of town.tiles) add(read(t.file), t, 1);
const props = read(town.props.file); for (const p of town.protos) add(props, p.near, p.at.length);
const rows = [...sums].sort((a, b) => b[1].area - a[1].area), all = rows.reduce((n, [, t]) => n + t.area, 0), pc = (v: number, of: number): string => `${Math.round((100 * v) / of)}%`;
console.log("material                 share  mean r g b        too white  too black  grey");
for (const [name, t] of rows.filter(([, t]) => t.area > all * 0.005)) console.log(`${name.padEnd(24)} ${pc(t.area, all).padStart(5)}  ${[t.r, t.g, t.b].map((c) => (c / t.area).toFixed(2)).join(" ")}  ${pc(t.white, t.area).padStart(9)}  ${pc(t.black, t.area).padStart(9)}  ${pc(t.grey, t.area).padStart(4)}`);
const total = (k: "white" | "black" | "grey"): string => pc(rows.reduce((n, [, t]) => n + t[k], 0), all);
console.log(`\nall ${rows.length} materials: ${total("white")} too white, ${total("black")} too black, ${total("grey")} grey, by area`);
