// A tile's meshes cut into blocks: boxes of a few metres, one floor high. What is large in them (walls, floors, ceilings)
// comes first in the mesh's list of corners and is always drawn, all of it at once. The small things follow, block by block,
// so that those of one block are one run of that list: to show them or leave them out, nothing is sent to the card.
// The maker of the lists of what is seen (scripts/sight.ts) and the tile's loader cut alike: a block is known by its place.
import type { Part } from "./types.js";
/** Metres: wide, high, deep. */ export const BLOCK = [6, 3, 6] as const;
/** What is large in a block: its largest triangles, until they make up so much of its area; and none smaller than this, in square metres. */ const LARGE = 0.8, LEAST = 0.1;
export interface Cut { /** Corners at the front of the list that are always drawn. */ plain: number; /** One number for each block (`blockAt`), and where its run ends; each starts where the last one ended. */ blocks: Float64Array; ends: Uint32Array }
const OFF = 4096, ROW = 8192;
/** The number of the block a point is in: a place, in whole blocks, as one number. Floor by floor, and those beside each other on one floor mostly near in number. */
export const blockAt = (x: number, y: number, z: number): number => blockOf(Math.floor(x / BLOCK[0]), Math.floor(y / BLOCK[1]), Math.floor(z / BLOCK[2]));
export const blockOf = (i: number, j: number, k: number): number => ((j + OFF) * ROW + (k + OFF)) * ROW + (i + OFF);
export const placeOf = (b: number): [number, number, number] => { const i = (b % ROW) - OFF, r = Math.floor(b / ROW); return [i, Math.floor(r / ROW) - OFF, (r % ROW) - OFF]; };
/** Puts a part's triangles in order, and says where each block's are. */
export function cut(p: Part, q: { min: number[]; size: number[] }, large = LARGE, least = LEAST): Cut {
  const n = p.index.length / 3, u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.byteLength >> 1), s = q.size.map((v) => v / 65535), area = new Float32Array(n), block = new Float64Array(n), order = new Uint32Array(n);
  const sum = new Map<number, number>();
  for (let t = 0; t < n; t++) {
    const a = p.index[t * 3]! * 8, b = p.index[t * 3 + 1]! * 8, c = p.index[t * 3 + 2]! * 8, at = (k: number): number => q.min[k]! + ((u[a + k]! + u[b + k]! + u[c + k]!) / 3) * s[k]!;
    const e = [0, 1, 2].map((k) => (u[b + k]! - u[a + k]!) * s[k]!), f = [0, 1, 2].map((k) => (u[c + k]! - u[a + k]!) * s[k]!);
    area[t] = Math.hypot(e[1]! * f[2]! - e[2]! * f[1]!, e[2]! * f[0]! - e[0]! * f[2]!, e[0]! * f[1]! - e[1]! * f[0]!) / 2; block[t] = blockAt(at(0), at(1), at(2)); order[t] = t; sum.set(block[t]!, (sum.get(block[t]!) ?? 0) + area[t]!);
  }
  // In each block the largest first, until what is left is a small share of all there is to see of it.
  order.sort((a, b) => block[a]! - block[b]! || area[b]! - area[a]! || a - b);
  const first: number[] = [], rest: number[] = []; let now = -1, left = 0; for (const t of order) { const b = block[t]!; if (b !== now) { now = b; left = sum.get(b)! * large; } if (left > 0 && area[t]! >= least) { first.push(t); left -= area[t]!; } else rest.push(t); }
  const index = new Uint32Array(p.index.length), blocks: number[] = [], ends: number[] = []; let o = 0; const put = (t: number): void => { for (let k = 0; k < 3; k++) index[o++] = p.index[t * 3 + k]!; };
  for (const t of first) put(t); const plain = o; now = -1; for (const t of rest) { if (block[t] !== now) { if (now >= 0) ends.push(o); blocks.push((now = block[t]!)); } put(t); } if (now >= 0) ends.push(o);
  p.index = index; return { plain, blocks: Float64Array.from(blocks), ends: Uint32Array.from(ends) };
}
