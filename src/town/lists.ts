// The lists of what can be seen from each place in a town, as they lie on the disk and as the game reads them. They are made
// once, when the town is (scripts/sight.ts), a file for each square of ground, squeezed: public/<town>/sight/.
//
// A file names each thing it speaks of once: blocks of tiles (blocks.ts) and props by their place in the town's list. Then come
// the places, each a box of a few metres somebody's eye can be in, and for each the things whose state differs from the place before.
import { BLOCK } from "./blocks.js";
import type { Manifest } from "./types.js";
/** What a town's lists are of. If any of it differs from the town that is loaded, they are of another. */
export interface Index { version: number; /** Metres: the box of a place, and a side of a square. */ cell: number[]; block: readonly number[]; square: number; /** Each tile's hash when they were made, in the order the files count them. */ tiles: [string, string][]; props: string; files: Record<string, string> }
export const VERSION = 1;
export interface Listed { /** Each block's tile (its place in Index.tiles) and number. */ tile: Uint16Array; block: Float64Array; /** Props, counted through the town's whole list; in the file's own numbers they come after the blocks. */ prop: Uint32Array; /** i, j, k of each place, and where its things are in `things`. */ cells: Int32Array; start: Uint32Array; things: Uint32Array }
const zig = (v: number): number => (v < 0 ? -v * 2 - 1 : v * 2), zag = (v: number): number => (v % 2 ? -(v + 1) / 2 : v / 2);
export function write(l: Listed): Uint8Array {
  const out: number[] = [], put = (v: number): void => { while (v > 127) { out.push((v % 128) | 128); v = Math.floor(v / 128); } out.push(v); }; let was = 0;
  put(l.block.length); for (let i = 0; i < l.block.length; i++) { put(l.tile[i]!); put(zig(l.block[i]! - was)); was = l.block[i]!; } was = 0;
  put(l.prop.length); for (const p of l.prop) { put(zig(p - was)); was = p; }
  const n = l.start.length - 1; put(n); let had = new Set<number>(); for (let c = 0; c < n; c++) {
    for (let k = 0; k < 3; k++) put(zig(l.cells[c * 3 + k]! - (c ? l.cells[c * 3 - 3 + k]! : 0))); const now = new Set(l.things.subarray(l.start[c]!, l.start[c + 1]!)), turned = [...[...now].filter((x) => !had.has(x)), ...[...had].filter((x) => !now.has(x))].sort((a, b) => a - b); put(turned.length); let w = 0; for (const x of turned) { put(x - w); w = x; } had = now;
  }
  return Uint8Array.from(out);
}
export function read(b: Uint8Array): Listed {
  let o = 0; const get = (): number => { let v = 0, m = 1; for (;;) { const c = b[o++]!; v += (c & 127) * m; if (c < 128) return v; m *= 128; } };
  const nb = get(), tile = new Uint16Array(nb), block = new Float64Array(nb); let was = 0; for (let i = 0; i < nb; i++) { tile[i] = get(); was = block[i] = was + zag(get()); } const prop = new Uint32Array(get()); was = 0; for (let i = 0; i < prop.length; i++) was = prop[i] = was + zag(get());
  const n = get(), cells = new Int32Array(n * 3), start = new Uint32Array(n + 1), on = new Uint8Array(nb + prop.length); let things = new Uint32Array(Math.max(1024, n * 256)), t = 0;
  for (let c = 0; c < n; c++) { for (let k = 0; k < 3; k++) cells[c * 3 + k] = (c ? cells[c * 3 - 3 + k]! : 0) + zag(get()); let x = 0; for (let i = get(); i > 0; i--) { x += get(); on[x]! ^= 1; } if (t + on.length > things.length) { const more = new Uint32Array((t + on.length) * 2); more.set(things); things = more; } for (let i = 0; i < on.length; i++) if (on[i]) things[t++] = i; start[c + 1] = t; }
  return { tile, block, prop, cells, start, things: things.slice(0, t) };
}
/** Where every prop stands and what kind it is, in a few letters. */
export function propsOf(m: Pick<Manifest, "protos">): string { let h = 2166136261, n = 0; const mix = (v: number): void => { h = Math.imul(h ^ v, 16777619); }; for (const p of m.protos) { for (let i = 0; i < p.name.length; i++) mix(p.name.charCodeAt(i)); for (const a of p.at) { n++; for (const v of a) mix(Math.round(v * 1000)); } } return `${n}-${(h >>> 0).toString(36)}`; }
/** Of this town, and cut as the game cuts it now? A tile that was made again since is not in here: what its lists would say is no longer so. */
export const suits = (x: Index, m: Pick<Manifest, "protos">): boolean => x.version === VERSION && x.block.every((v, k) => v === BLOCK[k]) && x.props === propsOf(m);
export const squeeze = async (b: Uint8Array): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
export const unsqueeze = async (b: Uint8Array): Promise<Uint8Array> => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
