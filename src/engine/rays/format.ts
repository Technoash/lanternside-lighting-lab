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
  const leafLink = (o: number): number => { const [at, n] = span(o); return (LEAF | (n << 26) | at) >>> 0; };
  if (small(0)) return { nodes: new Uint32Array([...box(0), leafLink(0), 65535, 65535, 65535, LEAF]), nodeCount: 1 };
  const visit = (o: number): number => {
    const me = count++;
    out.length = Math.max(out.length, count * 8);
    const kids = [o + 8, u32[o + 6]!];
    kids.forEach((c, i) => {
      const b = box(c), link = small(c) ? leafLink(c) : visit(c);
      out[me * 8 + i * 4] = b[0]!; out[me * 8 + i * 4 + 1] = b[1]!; out[me * 8 + i * 4 + 2] = b[2]!; out[me * 8 + i * 4 + 3] = link;
    });
    return me;
  };
  visit(0);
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
export function buildTop(boxes: Box[], ids: number[], quant: Quant, nodeBase: number): Uint32Array {
  const out: number[] = [];
  let count = 0;
  const q = (b: Box): number[] => [0, 1, 2].map((k) => {
    const s = 65535 / quant.size[k]!;
    const lo = Math.min(65535, Math.max(0, Math.floor((b.min[k]! - quant.min[k]!) * s - 0.5))), hi = Math.min(65535, Math.max(0, Math.ceil((b.max[k]! - quant.min[k]!) * s + 0.5)));
    return (lo | (hi << 16)) >>> 0;
  });
  const union = (list: number[]): Box => {
    const r = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    for (const i of list) for (let k = 0; k < 3; k++) { r.min[k] = Math.min(r.min[k]!, boxes[i]!.min[k]!); r.max[k] = Math.max(r.max[k]!, boxes[i]!.max[k]!); }
    return r;
  };
  const link = (list: number[]): number => (list.length === 1 ? (LEAF | (1 << 26) | list[0]!) >>> 0 : visit(list));
  const visit = (list: number[]): number => {
    const me = count++;
    // Tiles are far bigger than props: peel the big boxes off first, so a prop never widens under one.
    const b = union(list), ext = [0, 1, 2].map((k) => b.max[k]! - b.min[k]!), a = ext.indexOf(Math.max(...ext));
    const mid = (i: number): number => boxes[i]!.min[a]! + boxes[i]!.max[a]!;
    const width = (i: number): number => Math.max(boxes[i]!.max[0]! - boxes[i]!.min[0]!, boxes[i]!.max[2]! - boxes[i]!.min[2]!);
    const big = list.filter((i) => width(i) > 60), small = list.filter((i) => width(i) <= 60);
    let L: number[], R: number[];
    if (big.length && small.length) [L, R] = [big, small];
    else { const s = [...list].sort((i, j) => mid(i) - mid(j)); const h = s.length >> 1; L = s.slice(0, h); R = s.slice(h); }
    out.length = Math.max(out.length, count * 8);
    [L, R].forEach((l, i) => { const bx = q(union(l)), k = link(l); out[me * 8 + i * 4] = bx[0]!; out[me * 8 + i * 4 + 1] = bx[1]!; out[me * 8 + i * 4 + 2] = bx[2]!; out[me * 8 + i * 4 + 3] = k & LEAF ? k : k + nodeBase; });
    return me;
  };
  if (ids.length === 0) return new Uint32Array([65535, 65535, 65535, LEAF, 65535, 65535, 65535, LEAF]);
  if (ids.length === 1) return new Uint32Array([...q(boxes[ids[0]!]!), (LEAF | (1 << 26) | ids[0]!) >>> 0, 65535, 65535, 65535, LEAF]);
  visit(ids);
  return Uint32Array.from(out);
}
