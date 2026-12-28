// Everything a ray can hit. Static structures live in an atlas and come and go by
// tile; what moves is a small second tree, rewritten every frame. Both hang off
// node 0, so the shader never knows which is which.
import * as THREE from "three";
import { ATLAS_WIDTH, buildTop, relocate, type Box, type Quant, type Structure } from "./format.js";
import { RawTexture, RowAllocator } from "./raw.js";

const WIDTH = ATLAS_WIDTH;
/** Node rows: 0 holds the root and the movers' tree, the next few the static tree, then the atlas. */
const TOP_ROWS = 14;
const NODES_PER_ROW = WIDTH / 2;
const INSTANCES_PER_ROW = 256;
const MAX_MOVERS = INSTANCES_PER_ROW;
const TRI_ROWS = 2688;
const NODE_ROWS = 640;
export interface Placed { root: number; quant: Quant; nodeRow: number; nodeRows: number; triRow: number; triRows: number; triangles: number }
export interface Instance { structure: Placed; matrix: THREE.Matrix4; colour?: number; /** Whose skirt, or leg inside one, this is: 1 for the first person. That cloth's own rays pass it by (`leave` in gpu/light.wgsl.ts). */ within?: number }

export class RayScene {
  readonly nodes: RawTexture; readonly tris: RawTexture; readonly instances: RawTexture;
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly nodeRows = new RowAllocator(1 + TOP_ROWS, NODE_ROWS - 1 - TOP_ROWS);
  private readonly triRows = new RowAllocator(0, TRI_ROWS);
  private readonly groups = new Map<string, Instance[]>();
  private staticBox: Box = { min: [0, 0, 0], max: [0, 0, 0] };
  private dirty = true;
  private readonly world: Quant;
  /** Bumped when static geometry changes: what the light cache watches. */
  revision = 0;
  triangles = 0; nodeCount = 0; staticInstances = 0;

  constructor(renderer: THREE.WebGLRenderer, world: Box) {
    this.world = { min: world.min, size: world.max.map((v, k) => v - world.min[k]!) };
    this.nodes = new RawTexture(renderer, "rgba32ui", WIDTH, NODE_ROWS);
    this.tris = new RawTexture(renderer, "rgba16ui", WIDTH, TRI_ROWS);
    this.instances = new RawTexture(renderer, "rgba32f", INSTANCES_PER_ROW * 4, 64);
    const s = this.world.size.map((v) => 65535 / v);
    this.uniforms = {
      bvhNodes: { value: this.nodes.texture }, bvhTris: { value: this.tris.texture }, bvhInstances: { value: this.instances.texture },
      topScale: { value: new THREE.Vector3(...s) }, topOffset: { value: new THREE.Vector3(...this.world.min.map((m, k) => -m * s[k]!)) },
    };
    this.nodes.write(0, new Uint32Array(WIDTH * 4));
    this.updateMovers([]);
  }
  get gpuBytes(): number { return this.nodes.bytes + this.tris.bytes + this.instances.bytes; }

  /** One structure in rows of its own, so it can be given back alone: a tile. */
  place(s: Structure, quant: Quant): Placed | null { return this.placeAll([{ structure: s, quant }])?.[0] ?? null; }
  /** Many small structures end to end in one run of rows: prop prototypes and car parts, which stay for good. */
  placeAll(list: { structure: Structure; quant: Quant }[]): Placed[] | null {
    const nodeCount = list.reduce((n, l) => n + l.structure.nodeCount, 0), triCount = list.reduce((n, l) => n + l.structure.triCount, 0);
    const nodeRows = Math.ceil(nodeCount / NODES_PER_ROW), triRows = Math.ceil((triCount * 3) / WIDTH);
    const nodeRow = this.nodeRows.take(nodeRows), triRow = this.triRows.take(triRows);
    if (nodeRow < 0 || triRow < 0) { if (nodeRow >= 0) this.nodeRows.give(nodeRow, nodeRows); if (triRow >= 0) this.triRows.give(triRow, triRows); console.warn(`[rays] the atlas is full (${nodeRows} node rows, ${triRows} triangle rows wanted)`); return null; }
    // A triangle's three texels may wrap across rows; the shader addresses texels, not triangles.
    const n = new Uint32Array(nodeRows * WIDTH * 4), t = new Uint16Array(triRows * WIDTH * 4), out: Placed[] = [];
    let nodeAt = 0, triAt = 0;
    for (const { structure: s, quant } of list) {
      const root = nodeRow * NODES_PER_ROW + nodeAt, nodes = relocate(s.nodes, root, 0);
      offsetTriangles(nodes, s.nodeCount, triRow * WIDTH + triAt * 3);
      n.set(nodes, nodeAt * 8); t.set(s.tris, triAt * 12); nodeAt += s.nodeCount; triAt += s.triCount;
      out.push({ root, quant, nodeRow, nodeRows, triRow, triRows, triangles: s.triCount });
    }
    this.nodes.write(nodeRow, n); this.tris.write(triRow, t); this.triangles += triCount; this.nodeCount += nodeCount;
    return out;
  }
  release(p: Placed): void { this.nodeRows.give(p.nodeRow, p.nodeRows); this.triRows.give(p.triRow, p.triRows); this.triangles -= p.triangles; }

  setStatic(group: string, list: Instance[] | null): void { if (list) this.groups.set(group, list); else this.groups.delete(group); this.dirty = true; }

  /** Rebuild the static top tree if a tile came, went or changed. */
  update(): void {
    if (!this.dirty) return;
    this.dirty = false; this.revision++;
    const list = [...this.groups.values()].flat();
    this.staticInstances = list.length;
    const boxes: Box[] = [], rows = Math.max(1, Math.ceil(list.length / INSTANCES_PER_ROW)), data = new Float32Array(rows * INSTANCES_PER_ROW * 16);
    list.forEach((it, i) => { boxes.push(writeInstance(data, i, it)); });
    // Ids start after the movers' row.
    const shifted: Box[] = []; boxes.forEach((b, i) => { shifted[i + MAX_MOVERS] = b; });
    const top = buildTop(shifted, boxes.map((_, i) => i + MAX_MOVERS), this.world, NODES_PER_ROW);
    const n = new Uint32Array(TOP_ROWS * WIDTH * 4);
    if (top.length > n.length) throw new Error("top tree outgrew its rows: raise TOP_ROWS");
    n.set(top); this.nodes.write(1, n); this.instances.write(1, data);
    this.staticBox = boxes.reduce<Box>((a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k]!)), max: a.max.map((v, k) => Math.max(v, b.max[k]!)) }), { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
    if (!boxes.length) this.staticBox = { min: [...this.world.min], max: [...this.world.min] };
  }
  private readonly moverRow = new Float32Array(INSTANCES_PER_ROW * 16);
  private readonly rootRow = new Uint32Array(WIDTH * 4);
  /** What moves, whole, every frame. */
  updateMovers(list: Instance[]): void {
    const boxes = list.slice(0, MAX_MOVERS).map((it, i) => writeInstance(this.moverRow, i, it));
    const all = boxes.reduce<Box>((a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k]!)), max: a.max.map((v, k) => Math.max(v, b.max[k]!)) }), { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
    // The root's two children are the static tree and the movers'.
    const pair = buildTop([this.staticBox, boxes.length ? all : { min: [...this.world.min], max: [...this.world.min] }], [0, 1], this.world, 0);
    const movers = buildTop(boxes, boxes.map((_, i) => i), this.world, 1);
    const row = this.rootRow; row.fill(0); row.set(pair.subarray(0, 8)); 
    // buildTop sorts by axis: put each child's box with its own tree again.
    for (let c = 0; c < 2; c++) { const which = row[c * 4 + 3]! & 0x03ffffff; row[c * 4 + 3] = which === 0 ? NODES_PER_ROW : 1; }
    row.set(movers, 8);
    if (boxes.length) this.instances.write(0, this.moverRow);
    this.nodes.write(0, row);
  }
}
/** A leaf's link becomes the first texel of its first triangle. */
export function offsetTriangles(n: Uint32Array, count: number, base: number): void {
  for (let i = 3; i < count * 8; i += 4) { const l = n[i]!; if (l & 0x80000000 && (l >>> 26) & 31) n[i] = ((l & 0xfc000000) | ((l & 0x03ffffff) * 3 + base)) >>> 0; }
}
const M = new THREE.Matrix4(), C = new THREE.Vector3();
export function writeInstance(out: Float32Array, i: number, it: Instance): Box {
  const { min, size } = it.structure.quant, e = M.copy(it.matrix).invert().elements, o = i * 16;
  for (let r = 0; r < 3; r++) { const s = 65535 / size[r]!; out[o + r * 4] = e[r]! * s; out[o + r * 4 + 1] = e[4 + r]! * s; out[o + r * 4 + 2] = e[8 + r]! * s; out[o + r * 4 + 3] = (e[12 + r]! - min[r]!) * s; }
  out[o + 12] = it.structure.root; out[o + 13] = it.colour ?? 0; out[o + 14] = it.within ?? 0;
  const b: Box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
  for (let c = 0; c < 8; c++) {
    C.set(min[0]! + (c & 1 ? size[0]! : 0), min[1]! + (c & 2 ? size[1]! : 0), min[2]! + (c & 4 ? size[2]! : 0)).applyMatrix4(it.matrix);
    C.toArray().forEach((v, k) => { b.min[k] = Math.min(b.min[k]!, v); b.max[k] = Math.max(b.max[k]!, v); });
  }
  return b;
}
