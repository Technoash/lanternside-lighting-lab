// How geometry is laid out for the rays: ONE node and triangle format for map
// tiles, prop prototypes and cars, so the shader has one traversal.
//
// A structure (BLAS) stores its triangles and boxes as 16-bit integers in its own
// box. An instance carries the matrix from world space into those integers, so a
// ray is moved once per instance and nothing is decoded per node: ray distance
// survives an affine transform, so `t` stays in metres.
//
//   node      2 texels RGBA32UI, one per child: (x range, y range, z range, link)
//   triangle  3 texels RGBA16UI: a|albedo565, b|class, c|data
//   instance  4 texels RGBA32F: three matrix rows, then (root node, colour565, 0, 0)
//   link      LEAF | count<<26 | first triangle, or a node index.
//             In the top tree a leaf's "first triangle" is an instance index.
import { MeshBVH, SAH } from "three-mesh-bvh";
import * as THREE from "three";

export const LEAF = 0x80000000;
/** How many triangles one leaf's link can count, and how many of the atlas's texels it can tell apart. */
export const LEAF_MOST = 31, LINK_TEXELS = 2 ** 26;
export const ATLAS_WIDTH = 4096;
export interface Quant { min: number[]; size: number[] }
export interface Structure { nodes: Uint32Array; tris: Uint16Array; nodeCount: number; triCount: number }
export interface TriangleSource {
  /** 16-bit positions in `quant`, `stride` values a vertex. */
  positions: Uint16Array; stride: number; index: Uint32Array;
  /** Per triangle: albedo565, class, data. */
  attributes: Uint16Array;
}
export const pack565 = (r: number, g: number, b: number): number => (Math.round(Math.sqrt(Math.min(1, Math.max(0, r))) * 31) << 11) | (Math.round(Math.sqrt(Math.min(1, Math.max(0, g))) * 63) << 5) | Math.round(Math.sqrt(Math.min(1, Math.max(0, b))) * 31);

/** Build with three-mesh-bvh (the game's own collision library) and repack for the GPU. */
export function buildStructure(src: TriangleSource, quant: Quant): { structure: Structure; bvh: MeshBVH } {
  const n = src.positions.length / src.stride;
  const pos = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) pos[v * 3 + k] = quant.min[k]! + (src.positions[v * src.stride + k]! / 65535) * quant.size[k]!;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geometry.setIndex(new THREE.BufferAttribute(src.index.slice(), 1));
  const bvh = new MeshBVH(geometry, { strategy: SAH, maxLeafTris: 4, indirect: true, maxDepth: 40 } as never);
  const order = (bvh as unknown as { _indirectBuffer: Uint32Array | Uint16Array })._indirectBuffer;
  const triCount = src.index.length / 3;
  const tris = new Uint16Array(triCount * 12);
  for (let t = 0; t < triCount; t++) {
    const from = order[t]!;
    for (let c = 0; c < 3; c++) {
      const v = src.index[from * 3 + c]! * src.stride;
      for (let k = 0; k < 3; k++) tris[t * 12 + c * 4 + k] = src.positions[v + k]!;
      tris[t * 12 + c * 4 + 3] = src.attributes[from * 3 + c]!;
    }
  }
  return { structure: { ...packTree((bvh as unknown as { _roots: ArrayBuffer[] })._roots, quant), tris, triCount }, bvh };
}

/** three-mesh-bvh's 32-byte nodes (box, then split or leaf) as one node per inner node, holding both children's boxes. */
function packTree(roots: ArrayBuffer[], quant: Quant): { nodes: Uint32Array; nodeCount: number } {
  const f = new Float32Array(roots[0]!), u32 = new Uint32Array(roots[0]!), u16 = new Uint16Array(roots[0]!);
  const isLeaf = (o: number): boolean => u16[o * 2 + 15] === 0xffff;
  const out: number[] = [];
  let count = 0;
  const box = (o: number): number[] => [0, 1, 2].map((k) => {
    const s = 65535 / quant.size[k]!;
    const lo = Math.max(0, Math.floor((f[o + k]! - quant.min[k]!) * s - 0.5)), hi = Math.min(65535, Math.ceil((f[o + 3 + k]! - quant.min[k]!) * s + 0.5));
    return (lo | (hi << 16)) >>> 0;
  });
  // A subtree this small is one leaf: SAH splits down to single triangles, which would cost a node each.
  const TOGETHER = 3;
  const span = (o: number): [number, number] => { if (isLeaf(o)) return [u32[o + 6]!, u16[o * 2 + 14]!]; const a = span(o + 8), b = span(u32[o + 6]!); return [Math.min(a[0], b[0]), a[1] + b[1]]; };
  const size = new Map<number, number>();
  const measure = (o: number): number => { const n = isLeaf(o) ? u16[o * 2 + 14]! : measure(o + 8) + measure(u32[o + 6]!); size.set(o, n); return n; };
  measure(0);
  const small = (o: number): boolean => isLeaf(o) || size.get(o)! <= TOGETHER;
  /** A leaf of more than a link can count: many triangles in one place, which nothing tells apart. Halved until each part can be. */
  const crowded = (at: number, n: number, b: number[]): number => {
    if (n <= LEAF_MOST) return (LEAF | (n << 26) | at) >>> 0;
    const me = count++, half = n >> 1; out.length = Math.max(out.length, count * 8);
    [[at, half], [at + half, n - half]].forEach(([from, some], i) => { const link = crowded(from!, some!, b); for (let k = 0; k < 3; k++) out[me * 8 + i * 4 + k] = b[k]!; out[me * 8 + i * 4 + 3] = link; });
    return me;
  };
  const visit = (o: number): number => {
    const me = count++;
    out.length = Math.max(out.length, count * 8);
    const kids = [o + 8, u32[o + 6]!];
    kids.forEach((c, i) => {
      const b = box(c), link = small(c) ? crowded(...span(c), b) : visit(c);
      out[me * 8 + i * 4] = b[0]!; out[me * 8 + i * 4 + 1] = b[1]!; out[me * 8 + i * 4 + 2] = b[2]!; out[me * 8 + i * 4 + 3] = link;
    });
    return me;
  };
  if (small(0)) { count = 1; const b = box(0), link = crowded(...span(0), b); out.splice(0, 8, ...b, link, 65535, 65535, 65535, LEAF); } else visit(0);
  return { nodes: Uint32Array.from(out), nodeCount: count };
}

/** Move a structure's links to where the atlas put it. */
export function relocate(nodes: Uint32Array, nodeBase: number, triBase: number): Uint32Array {
  const out = nodes.slice();
  for (let i = 3; i < out.length; i += 4) {
    const link = out[i]!;
    out[i] = link & LEAF ? (link >>> 26) & 31 ? link + triBase : link : link + nodeBase;
  }
  return out;
}

export interface Box { min: number[]; max: number[] }
/** The top tree over instances' world boxes: a median split on the widest axis. Cheap enough to rebuild when tiles come and go. */
/** Room to build one in, used again: what moves is put in a new one every frame. A part of the list is a stretch of `order`, and is put in order where it stands. */
let order = new Int32Array(1024), spare = new Int32Array(1024), keyed = new Float64Array(1024); const lo = [0, 0, 0], hi = [0, 0, 0];
export function buildTop(boxes: Box[], ids: number[], quant: Quant, nodeBase: number): Uint32Array {
  const put = (to: Uint32Array, o: number): void => { for (let k = 0; k < 3; k++) { const s = 65535 / quant.size[k]!, a = Math.min(65535, Math.max(0, Math.floor((lo[k]! - quant.min[k]!) * s - 0.5))), b = Math.min(65535, Math.max(0, Math.ceil((hi[k]! - quant.min[k]!) * s + 0.5))); to[o + k] = (a | (b << 16)) >>> 0; } };
  const union = (from: number, to: number): void => { for (let k = 0; k < 3; k++) { let a = 1e9, b = -1e9; for (let i = from; i < to; i++) { const x = boxes[order[i]!]!; a = Math.min(a, x.min[k]!); b = Math.max(b, x.max[k]!); } lo[k] = a; hi[k] = b; } };
  const n = ids.length; if (n === 0) return new Uint32Array([65535, 65535, 65535, LEAF, 65535, 65535, 65535, LEAF]);
  if (order.length < n) { order = new Int32Array(n * 2); spare = new Int32Array(n * 2); } if (keyed.length < boxes.length) keyed = new Float64Array(boxes.length * 2); for (let i = 0; i < n; i++) order[i] = ids[i]!;
  if (n === 1) { union(0, 1); const one = new Uint32Array(8); put(one, 0); one[3] = (LEAF | (1 << 26) | ids[0]!) >>> 0; one[4] = one[5] = one[6] = 65535; one[7] = LEAF; return one; }
  const out = new Uint32Array((n - 1) * 8); let count = 0;
  const visit = (from: number, to: number): number => {
    const me = count++; union(from, to); const x = hi[0]! - lo[0]!, y = hi[1]! - lo[1]!, z = hi[2]! - lo[2]!, a = x >= y && x >= z ? 0 : y >= z ? 1 : 2;
    // Tiles are far bigger than props: peel the big boxes off first, so a prop never widens under one.
    let big = 0, small = 0; for (let i = from; i < to; i++) { const b = boxes[order[i]!]!; if (Math.max(b.max[0]! - b.min[0]!, b.max[2]! - b.min[2]!) > 60) { order[from + big] = order[i]!; big++; } else spare[small++] = order[i]!; } for (let i = 0; i < small; i++) order[from + big + i] = spare[i]!;
    let half = from + big; if (!big || !small) {
      half = from + ((to - from) >> 1); for (let i = from; i < to; i++) { const b = boxes[order[i]!]!; keyed[order[i]!] = b.min[a]! + b.max[a]!; }
      // Merged from pairs up: equals stay in the order they came in.
      for (let w = 1; w < to - from; w *= 2) { for (let l = from; l < to; l += 2 * w) { const m = Math.min(to, l + w), r = Math.min(to, l + 2 * w); let i = l, j = m; for (let k = l; k < r; k++) spare[k] = i < m && (j >= r || keyed[order[i]!]! <= keyed[order[j]!]!) ? order[i++]! : order[j++]!; } for (let i = from; i < to; i++) order[i] = spare[i]!; }
    }
    for (let c = 0; c < 2; c++) { const f = c ? half : from, t = c ? to : half, o = me * 8 + c * 4; union(f, t); put(out, o); out[o + 3] = t - f === 1 ? (LEAF | (1 << 26) | order[f]!) >>> 0 : visit(f, t) + nodeBase; }
    return me;
  };
  visit(0, n); return out;
}
