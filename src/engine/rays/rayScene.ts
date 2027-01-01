// Everything a ray can hit. Static structures live in an atlas and come and go by
// tile; what moves is a small second tree, rewritten every frame. Both hang off
// node 0, so the shader never knows which is which.
import * as THREE from "three";
import { ATLAS_WIDTH, buildTop, relocate, type Box, type Quant, type Structure } from "./format.js";
import { fit, INSTANCES_PER_ROW, NODES_PER_ROW, type Card, type Need } from "./fit.js";
import { RawTexture, RowAllocator } from "./raw.js";

const WIDTH = ATLAS_WIDTH;
/** Node rows: 0 holds the root and the movers' tree, the next few the static tree, then the atlas. How many of each there are is worked out for the town (fit.ts); these are for as long as there is none. */
const START = { tri: 3784, node: 904, top: 14, instance: 66 };
/** Four rows of them: a street with lifts, moving stairs, cars and a crowd in it comes to some 700. Their tree has the first row of nodes, which would hold twice as many. */ export const MAX_MOVERS = INSTANCES_PER_ROW * 4;
export interface Placed { root: number; quant: Quant; nodeRow: number; nodeRows: number; triRow: number; triRows: number; triangles: number }
export interface Instance { structure: Placed; matrix: THREE.Matrix4; colour?: number; /** Whose skirt, or leg inside one, this is: 1 for the first person. That cloth's own rays pass it by (`leave` in gpu/light.wgsl.ts). */ within?: number }

export class RayScene {
  nodes!: RawTexture; tris!: RawTexture; instances!: RawTexture;
  readonly uniforms: Record<string, THREE.IUniform>;
  private nodeRows!: RowAllocator; private triRows!: RowAllocator; private topRows = 0;
  /** What found no room, in words, each once: it is drawn, and no light or reflection knows of it. */ readonly lost: string[] = [];
  /** Who is told of it. */ tell: (m: string) => void = (m) => console.warn(m);
  private lose(m: string): void { if (!this.lost.includes(m)) { this.lost.push(m); this.tell(`[rays] ${m}`); } }
  /** How many triangles there is room for. */ get room(): number { return Math.floor((this.tris.height * WIDTH) / 3); }
  private readonly groups = new Map<string, { count: number; data: Float32Array; box: Box; tree: Uint32Array }>();
  private staticBox: Box = { min: [0, 0, 0], max: [0, 0, 0] };
  private dirty = true;
  private readonly world: Quant;
  /** Bumped when static geometry changes: what the light cache watches. */
  revision = 0;
  triangles = 0; nodeCount = 0; staticInstances = 0;

  constructor(private readonly renderer: THREE.WebGLRenderer, world: Box) {
    this.world = { min: world.min, size: world.max.map((v, k) => v - world.min[k]!) };
    this.make(START);
    const s = this.world.size.map((v) => 65535 / v);
    this.uniforms = {
      bvhNodes: { value: this.nodes.texture }, bvhTris: { value: this.tris.texture }, bvhInstances: { value: this.instances.texture },
      topScale: { value: new THREE.Vector3(...s) }, topOffset: { value: new THREE.Vector3(...this.world.min.map((m, k) => -m * s[k]!)) },
    };
    this.empty();
  }
  private make(f: typeof START): void {
    const r = this.renderer; this.topRows = f.top; this.nodeRows = new RowAllocator(1 + f.top, f.node - 1 - f.top); this.triRows = new RowAllocator(0, f.tri);
    this.nodes = new RawTexture(r, "rgba32ui", WIDTH, f.node); this.tris = new RawTexture(r, "rgba16ui", WIDTH, f.tri); this.instances = new RawTexture(r, "rgba32f", INSTANCES_PER_ROW * 4, f.instance);
  }
  private empty(): void { this.nodes.write(0, new Uint32Array(WIDTH * 4)); this.updateMovers([]); }
  /** What this card can take. A real one has textures of 2,048 at the least: less is no answer, and there is no card. */
  private card(): Card { const gl = this.renderer.getContext(), side = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)), l = RawTexture.device?.limits; return { side: side >= 2048 ? side : 16384, bytes: l ? Math.min(l.maxStorageBufferBindingSize, l.maxBufferSize) : Infinity }; }
  /** Tables as large as this town needs. Asked for before anything is placed: what is in them already would be lost. */
  reserve(need: Need): void {
    if (this.nodeCount || this.groups.size) throw new Error("the rays' tables already have something in them");
    const f = fit(need, this.card(), MAX_MOVERS); for (const s of f.short) this.lose(s);
    for (const t of [this.nodes, this.tris, this.instances]) t.free(); this.make(f); this.empty();
    this.uniforms.bvhNodes!.value = this.nodes.texture; this.uniforms.bvhTris!.value = this.tris.texture; this.uniforms.bvhInstances!.value = this.instances.texture;
  }
  get gpuBytes(): number { return this.nodes.bytes + this.tris.bytes + this.instances.bytes; }

  /** One structure in rows of its own, so it can be given back alone: a tile. */
  place(s: Structure, quant: Quant, what?: string): Placed | null { return this.placeAll([{ structure: s, quant }], what)?.[0] ?? null; }
  /** Many small structures end to end in one run of rows: prop prototypes and car parts, which stay for good. */
  placeAll(list: { structure: Structure; quant: Quant }[], what = "something"): Placed[] | null {
    const nodeCount = list.reduce((n, l) => n + l.structure.nodeCount, 0), triCount = list.reduce((n, l) => n + l.structure.triCount, 0);
    const nodeRows = Math.ceil(nodeCount / NODES_PER_ROW), triRows = Math.ceil((triCount * 3) / WIDTH);
    const nodeRow = this.nodeRows.take(nodeRows), triRow = this.triRows.take(triRows);
    if (nodeRow < 0 || triRow < 0) { if (nodeRow >= 0) this.nodeRows.give(nodeRow, nodeRows); if (triRow >= 0) this.triRows.give(triRow, triRows); this.lose(`no room for ${what} (${triCount.toLocaleString("en")} triangles): it has no shadows, bounced light or reflections`); return null; }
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

  setStatic(group: string, list: Instance[] | null): void {
    if (!list?.length) this.groups.delete(group); else { const data = new Float32Array(list.length * 16), boxes = list.map((it, i) => writeInstance(data, i, it)); this.groups.set(group, { count: list.length, data, box: around(boxes), tree: buildTop(boxes, boxes.map((_, i) => i), this.world, 0) }); }
    this.dirty = true;
  }

  /**
   * Put the static top tree together again if a tile came, went or changed. Each tile's own part of it was built when the tile
   * came, and is only moved into place: to build ten thousand things anew for every tile would hold up a frame each time.
   */
  update(): void {
    if (!this.dirty) return;
    this.dirty = false; this.revision++;
    // Groups are taken whole while there is room for their things and their part of the tree.
    const list: { count: number; data: Float32Array; box: Box; tree: Uint32Array }[] = [], most = this.instances.height * INSTANCES_PER_ROW - MAX_MOVERS, nodes = this.topRows * NODES_PER_ROW; let total = 0, used = 0;
    for (const [name, g] of this.groups) { const t = g.tree.length / 8; if (total + g.count > most || used + t + list.length + 1 > nodes) { this.lose(`no room for the ${g.count.toLocaleString("en")} things of ${name}: they have no shadows, bounced light or reflections`); continue; } list.push(g); total += g.count; used += t; } this.staticInstances = total;
    const data = new Float32Array(Math.max(1, Math.ceil(total / INSTANCES_PER_ROW)) * INSTANCES_PER_ROW * 16), n = new Uint32Array(this.topRows * WIDTH * 4);
    const top = buildTop(list.map((g) => g.box), list.map((_, i) => i), this.world, NODES_PER_ROW), at: number[] = []; let node = top.length / 8, first = 0;
    for (const g of list) { at.push(NODES_PER_ROW + node); const o = node * 8; n.set(g.tree, o); for (let i = 3; i < g.tree.length; i += 4) { const l = g.tree[i]!; n[o + i] = (l & 0x80000000 ? ((l >>> 26) & 31 ? l + MAX_MOVERS + first : l) /* ids start after the movers' rows */ : l + NODES_PER_ROW + node) >>> 0; } data.set(g.data, first * 16); node += g.tree.length / 8; first += g.count; }
    for (let i = 3; i < top.length; i += 4) { const l = top[i]!; if (l & 0x80000000 && (l >>> 26) & 31) top[i] = at[l & 0x03ffffff]!; } n.set(top);
    this.nodes.write(1, n); this.instances.write(MAX_MOVERS / INSTANCES_PER_ROW, data); this.staticBox = list.length ? around(list.map((g) => g.box)) : { min: [...this.world.min], max: [...this.world.min] };
  }
  private readonly moverRow = new Float32Array(MAX_MOVERS * 16);
  /** Used again every frame, and by nobody outside updateMovers. */ private readonly boxes: Box[] = []; private readonly moverBoxes: Box[] = []; private readonly moverIds: number[] = []; private readonly all: Box = { min: [0, 0, 0], max: [0, 0, 0] };
  private readonly rootRow = new Uint32Array(WIDTH * 4);
  /** What moves, whole, every frame. */
  updateMovers(list: Instance[]): void {
    const n = Math.min(list.length, MAX_MOVERS), boxes = this.moverBoxes; boxes.length = this.moverIds.length = n; const all = emptied(this.all);
    for (let i = 0; i < n; i++) { const b = (boxes[i] = writeInstance(this.moverRow, i, list[i]!, (this.boxes[i] ??= { min: [0, 0, 0], max: [0, 0, 0] }))); this.moverIds[i] = i; for (let k = 0; k < 3; k++) { all.min[k] = Math.min(all.min[k]!, b.min[k]!); all.max[k] = Math.max(all.max[k]!, b.max[k]!); } }
    // The root's two children are the static tree and the movers'.
    const pair = buildTop([this.staticBox, boxes.length ? all : { min: [...this.world.min], max: [...this.world.min] }], [0, 1], this.world, 0);
    const movers = buildTop(boxes, this.moverIds, this.world, 1);
    const row = this.rootRow; row.fill(0); row.set(pair.subarray(0, 8)); 
    // buildTop sorts by axis: put each child's box with its own tree again.
    for (let c = 0; c < 2; c++) { const which = row[c * 4 + 3]! & 0x03ffffff; row[c * 4 + 3] = which === 0 ? NODES_PER_ROW : 1; }
    row.set(movers, 8);
    if (boxes.length) this.instances.write(0, this.moverRow);
    this.nodes.write(0, row);
  }
}
const around = (list: Box[]): Box => list.reduce<Box>((a, b) => ({ min: a.min.map((v, k) => Math.min(v, b.min[k]!)), max: a.max.map((v, k) => Math.max(v, b.max[k]!)) }), { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] });
/** A leaf's link becomes the first texel of its first triangle. */
export function offsetTriangles(n: Uint32Array, count: number, base: number): void {
  for (let i = 3; i < count * 8; i += 4) { const l = n[i]!; if (l & 0x80000000 && (l >>> 26) & 31) n[i] = ((l & 0xfc000000) | ((l & 0x03ffffff) * 3 + base)) >>> 0; }
}
const M = new THREE.Matrix4(), C = new THREE.Vector3();
function emptied(b: Box): Box { for (let k = 0; k < 3; k++) { b.min[k] = 1e9; b.max[k] = -1e9; } return b; }
/** `into`: a box to use again for the answer. */
export function writeInstance(out: Float32Array, i: number, it: Instance, into: Box = { min: [0, 0, 0], max: [0, 0, 0] }): Box {
  const { min, size } = it.structure.quant, e = M.copy(it.matrix).invert().elements, o = i * 16;
  for (let r = 0; r < 3; r++) { const s = 65535 / size[r]!; out[o + r * 4] = e[r]! * s; out[o + r * 4 + 1] = e[4 + r]! * s; out[o + r * 4 + 2] = e[8 + r]! * s; out[o + r * 4 + 3] = (e[12 + r]! - min[r]!) * s; }
  out[o + 12] = it.structure.root; out[o + 13] = it.colour ?? 0; out[o + 14] = it.within ?? 0;
  const b = emptied(into);
  for (let c = 0; c < 8; c++) {
    C.set(min[0]! + (c & 1 ? size[0]! : 0), min[1]! + (c & 2 ? size[1]! : 0), min[2]! + (c & 4 ? size[2]! : 0)).applyMatrix4(it.matrix);
    for (let k = 0; k < 3; k++) { const v = C.getComponent(k); b.min[k] = Math.min(b.min[k]!, v); b.max[k] = Math.max(b.max[k]!, v); }
  }
  return b;
}
