import { Chooser, LEAVES, runsOf } from "./loading.js";
import { Sight } from "./sight.js";
// The streamed town: tiles arrive nearest first, are drawn, traced and collided
// with, and are given back when they fall out of range.
import type { Waters } from "./water.js";
import { Wayside } from "./wayside.js";
import { Country } from "./country.js";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { needOf } from "../engine/rays/fit.js";
import type { Placed, RayScene } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface, type SurfaceUniforms } from "../engine/render/surface.js";
import { detailTexture } from "./details.js";
import { lampOf } from "../engine/lighting/lamps.js";
import { boardsIn, Signs } from "./signs.js";
import { type Place, placesOf, seatOf } from "./seats.js";
import { KNEES, shapesOf, Solids } from "./solids.js";
import { isClearGlass, isDecal, isWorn, specOf } from "./materials.js";
import type { CarPart } from "./car.js";
import { Touch } from "./touch.js";
import { cellOf } from "./hems.js";
import type { Frames } from "./frames.js";
import type { Built, ExtraBox, Manifest, Part, Request, TileSpec } from "./types.js";

export type Mode = "rays" | "maps";
interface Loaded { spec: TileSpec; group: THREE.Group; placed: Placed | null; collision: { bvh: MeshBVH; box: THREE.Box3; made: { mat: string; end: number }[]; /** Its clear glass, which light goes through and people do not. */ panes: MeshBVH | null } | null; interiors: THREE.Mesh[]; triangles: number }
/** What of the town's grows wild out in the country too, near by: trees, then hedges (wayside.ts). */
const WILD = [/^tree_broadleaf/, /^hedge_.*_length_2_?$/];
export interface Proto { name: string; /** Where wayside.ts has put more of them. */ wild: { m: THREE.Matrix4; p: THREE.Vector3 }[]; near: Part[]; quant: Built["quant"]; placed: Placed | null; /** Its first place in the count of all props, as the lists have them. */ first: number; radius: number; sets: { meshes: THREE.InstancedMesh[]; from: number; to: number }[]; at: { m: THREE.Matrix4; p: THREE.Vector3; tile: string }[] }
/** Lanternside's tiles, 100 m, lettered from its west edge; another world says its own in its manifest. */
const GRID = { x0: -400, z0: -400, size: 100, nx: 8, nz: 8 };

/** Tiles held at once: more than any of these towns has. The rays' tables are made to hold the largest so many. */
const KEPT = 72;
/** What stands in for a prop that is not in sight: its box, in a few colours. Steps each way. */ const SHADES = 3;
/** A place on the side of a wall or a railing, and which way it faces. */
export interface Side { x: number; z: number; nx: number; nz: number }
export class Town {
  private readonly grid: typeof GRID;
  /** The tile a place is in. */
  nameAt(x: number, z: number): string { const g = this.grid, i = Math.min(g.nx - 1, Math.max(0, Math.floor((x - g.x0) / g.size))), j = Math.min(g.nz - 1, Math.max(0, Math.floor((z - g.z0) / g.size))); return this.manifest.grid ? `${i}_${j}` : `${String.fromCharCode(65 + i)}${j + 1}`; }
  /** What is written on the signs. Only WebGPU can set it. */ readonly signs = new Signs(); readonly lettering = new THREE.Group();
  readonly root = new THREE.Group(); readonly glass = new THREE.Group();
  readonly tiles = new Map<string, Loaded>(); /** Those with something to walk into, in the same order: every ray on the processor goes through them. */ private solid: { c: NonNullable<Loaded["collision"]>; panes: MeshBVH | null }[] = [];
  private counted(): void { this.solid = []; for (const t of this.tiles.values()) if (t.collision) this.solid.push({ c: t.collision, panes: t.collision.panes }); }
  /** Whether a box is further off along one side than a ray is long. */ private static beyond(b: THREE.Box3, o: THREE.Vector3, far: number): boolean { const f = far + 0.01; return b.min.x - o.x > f || o.x - b.max.x > f || b.min.z - o.z > f || o.z - b.max.z > f || b.min.y - o.y > f || o.y - b.max.y > f; }
  private readonly pending = new Set<string>(); private readonly workers: Worker[]; private readonly waiting = new Map<number, { done: (b: Built[]) => void; fail: (e: Error) => void; worker: number }>(); private busy = 0; /** What each loader has in hand. */ private readonly load_: number[] = []; private ids = 0;
  /** What is in sight (sight.ts, loading.ts): the lists, what of them is drawn now, and where the eye is going. */ private sight: Sight | null = null; private readonly chosen = new Chooser(); private lists = false; private shown = ""; private readonly was = new THREE.Vector3(1e9); private readonly going = new THREE.Vector3(); private seen = 0;
  private readonly boxes: THREE.InstancedMesh[] = []; private readonly boxOf = new Map<Proto, number>(); private readonly boxFit = new Map<Proto, THREE.Matrix4>();
  private readonly materials = new Map<string, { rays: THREE.Material; maps: THREE.Material }>(); readonly drawn = new Set<THREE.Mesh>();
  /** Where people can sit. */ readonly places: Place[] = []; protos: Proto[] = []; private readonly extras = new Map<string, ExtraBox[]>();
  mode: Mode = "rays"; rayRadius = 420; drawnTriangles = 0;
  readonly built = { ms: 0, tiles: 0, cached: 0 };
  onChange: (min: number[], max: number[]) => void = () => {};
  constructor(readonly manifest: Manifest, private readonly rays: RayScene, private readonly u: SurfaceUniforms, private readonly glassMaterial: THREE.Material, private readonly anisotropy: number, makeWorker: () => Worker, private readonly folder = "town") {
    this.grid = manifest.grid ?? GRID; for (const [x, y, z, high, face] of manifest.seats ?? []) this.places.push({ x: x!, y: y!, z: z!, high: high!, face: face!, back: true, taken: false, mate: null });
    this.workers = Array.from({ length: Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 2)) }, () => { const w = makeWorker(); w.onmessage = (e) => { const j = this.waiting.get(e.data.id)!; this.waiting.delete(e.data.id); this.busy--; this.load_[j.worker]!--; if (e.data.error) j.fail(new Error(e.data.error)); else j.done(e.data.built); }; w.onerror = (e) => { for (const j of this.waiting.values()) j.fail(new Error(e.message || "a loader script could not start")); this.waiting.clear(); this.load_.fill(0); }; return w; });
    this.load_ = this.workers.map(() => 0); this.sight = new Sight(manifest, (p) => this.url(p));
    this.root.matrixAutoUpdate = false; this.root.add(this.lettering); rays.reserve(needOf(manifest, KEPT + 5 /* and those on their way */));
  }
  private words(g: THREE.BufferGeometry, name: string): void { const pair = this.material("letters"), m = new THREE.Mesh(g, pair[this.mode]); m.userData.pair = pair; m.userData.tile = name; m.matrixAutoUpdate = false; this.drawn.add(m); this.lettering.add(m); }
  /** Street names on their plates: the road each stands nearest. */
  private plates(): void {
    const out: Parameters<Signs["letter"]>[0] = []; for (const p of this.manifest.protos) if (/^name-plate|^street_name/.test(p.name)) { const q = p.near, top = q.min[1]! + q.size[1]!, high = 0.27; for (const [x, y, z, yaw, s] of p.at) { let best = 1e9, name = ""; for (const r of this.manifest.roads) for (const [a, b] of r.line) { const d = Math.hypot(a! - x!, b! - z!); if (r.name && d < best) { best = d; name = r.name; } } for (const side of [1, -1]) { const n = new THREE.Vector3(Math.sin(yaw!) * side, 0, Math.cos(yaw!) * side); const deep = side > 0 ? q.min[2]! + q.size[2]! : -q.min[2]!; out.push({ board: { at: new THREE.Vector3(x!, y! + (top - high / 2 - 0.02) * s!, z!).addScaledVector(n, deep), n, w: q.size[0]! * 0.98, h: high * 0.86, dark: false }, words: name.toUpperCase(), face: 1 }); } } }
    if (out.length) this.words(this.signs.letter(out), "");
  }
  private url(p: string): string { return new URL(`${this.folder}/${p}`, document.baseURI).href; }
  private ask(r: Omit<Request, "id">): Promise<Built[]> { const id = this.ids++, worker = this.load_.indexOf(Math.min(...this.load_)); this.busy++; this.load_[worker]!++; return new Promise((done, fail) => { this.waiting.set(id, { done, fail, worker }); this.workers[worker]!.postMessage({ ...r, id }); }); }

  material(mat: string): { rays: THREE.Material; maps: THREE.Material } {
    let m = this.materials.get(mat); if (m) return m; const s = specOf(mat), detail = detailTexture(s.detail, this.anisotropy);
    const make = (): THREE.MeshStandardMaterial => { const x = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness, side: s.class === 1 || s.both ? THREE.DoubleSide : THREE.FrontSide }); if (s.class === 2 || s.class === 3) x.emissive.set(0xffffff); patchSurface(x, s, detail, this.u); return x; };
    m = { rays: make(), maps: make() }; patchGbuffer(m.rays as THREE.MeshStandardMaterial, this.u); this.materials.set(mat, m); return m;
  }
  decal(mat = "lines"): { rays: THREE.Material; maps: THREE.Material } {
    const by = isWorn(mat) ? mat : "lines"; let m = this.materials.get(`~decal ${by}`); if (m) return m; m = { ...this.material(by) }; const c = [m.rays, m.maps].map((x) => { const y = x.clone() as THREE.MeshStandardMaterial; const s = specOf(by); patchSurface(y, s, detailTexture(s.detail, this.anisotropy), this.u); if (x === m!.rays) patchGbuffer(y, this.u); y.polygonOffset = true; y.polygonOffsetFactor = -1; y.polygonOffsetUnits = -4; return y; });
    m = { rays: c[0]!, maps: c[1]! }; this.materials.set(`~decal ${by}`, m); return m;
  }
  private geometry(p: Part, q: Built["quant"]): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), u16 = new THREE.InterleavedBuffer(new Uint16Array(p.vertices.buffer), 8);
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(u16, 3, 0, true)); const n = p.vertices.length / 16, w = p.shown!;
    g.setAttribute("normal", new THREE.BufferAttribute(w.normal, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(w.tint, 4, true)); if (w.leafUv) g.setAttribute("leafUv", new THREE.BufferAttribute(w.leafUv, 2));
    g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(p.index) : p.index, 1));
    g.boundingBox = new THREE.Box3(new THREE.Vector3(...w.min), new THREE.Vector3(...w.max)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); void q; if (p.cut) g.userData.cut = p.cut; return g;
  }
  /** Quantised positions reach world space through the mesh's own matrix; normals must not be stretched by it, so they are pre-scaled there. */
  private mesh(p: Part, q: Built["quant"], pair: { rays: THREE.Material; maps: THREE.Material }): THREE.Mesh {
    const g = this.geometry(p, q); const m = new THREE.Mesh(g, pair[this.mode]); m.userData.pair = pair; m.matrixAutoUpdate = false; m.matrix.makeScale(q.size[0]!, q.size[1]!, q.size[2]!).setPosition(q.min[0]!, q.min[1]!, q.min[2]!); m.matrixWorld.copy(m.matrix); m.castShadow = m.receiveShadow = true; const dm = this.depthFor(p.mat); if (dm) m.customDepthMaterial = dm; this.drawn.add(m); return m;
  }
  private leafDepth: THREE.MeshDepthMaterial | undefined;
  /** Shadow maps need the leaves' holes too. */
  private depthFor(mat: string): THREE.Material | undefined {
    if (specOf(mat).class !== 1) return undefined; if (this.leafDepth) return this.leafDepth;
    const d = (this.leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide })), u = this.u;
    d.onBeforeCompile = (s) => { s.uniforms.leafMap = u.leafMap; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 leafUv; varying vec2 vLeafUv;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLeafUv = leafUv;"); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D leafMap; varying vec2 vLeafUv;").replace("#include <map_fragment>", "if (texture2D(leafMap, vLeafUv).a < 0.45) discard;"); }; return d;
  }
  setMode(mode: Mode): void { this.mode = mode; for (const m of this.drawn) m.material = (m.userData.pair as Record<Mode, THREE.Material>)[mode]; }

  async loadProps(): Promise<void> {
    this.plates();
    const list = this.manifest.protos, leafy = (p: { name: string }, l: "near" | "far"): { leafy?: "near" | "far" } => (/hedge/.test(p.name) ? {} : { leafy: l }) /* a clipped hedge keeps its flat sides */, reds = this.manifest.relit?.props, own = (i: number): { red?: number } => (reds?.has(i) ? { red: reds.get(i)! } : {}), near = list.map((p, i) => ({ spec: p.near, rays: true, ...leafy(p, "near"), ...own(i) })), far = list.flatMap((p, i) => (p.far ? [{ spec: p.far, rays: false, ...leafy(p, "far"), ...own(i) }] : []));
    const built = await this.ask({ url: this.url(this.manifest.props.file), key: this.manifest.props.hash, packs: [...near, ...far], collide: false }); let f = near.length;
    const traced = built.slice(0, near.length).filter((b) => b.structure), slots = this.rays.placeAll(traced.map((b) => ({ structure: b.structure!, quant: b.quant })), "the town's trees and furniture");
    let propsBefore = 0;
    list.forEach((spec, i) => {
      { const k = spec.at[0]?.[4] ?? 1, shapes = shapesOf(spec.name, built[i]!.parts, built[i]!.quant, k); for (const [x, y, z, yaw, s] of spec.at) this.solids.add(shapes, spec.near.meshes[0]!.mat, x!, y!, z!, yaw!, s ?? 1); if (/bench/.test(spec.name)) { const seat = seatOf(built[i]!.parts, built[i]!.quant, 1); if (seat) for (const [x, y, z, yaw, s] of spec.at) this.places.push(...placesOf(seat, x!, y!, z!, yaw!, s ?? 1)); } }
      const b = built[i]!, back = spec.far ? built[f++]! : null, at = spec.at.map(([x, y, z, yaw, s]) => ({ m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw!), new THREE.Vector3(s, s, s)), p: new THREE.Vector3(x, y, z), tile: this.nameAt(x!, z!) }));
      const radius = Math.hypot(...b.quant.size) * 0.5 * (spec.at[0]?.[4] ?? 1), swap = back ? (spec.swap ?? 55) : 1e9, reach = Math.min(900, 60 + radius * 170); this.stride = Math.min(this.stride, Math.max(1, swap / 4));
      for (const p of b.parts) if (isClearGlass(p.mat)) for (const a of at) { const m = this.mesh(p, b.quant, { rays: this.glassMaterial, maps: this.glassMaterial }); this.drawn.delete(m); m.matrix.premultiply(a.m); m.matrixWorld.copy(m.matrix); this.glass.add(m); }
      const instanced = (q: Built): THREE.InstancedMesh[] => (at.length || WILD.some((w) => w.test(spec.name)) ? q.parts : []).filter((p) => !isClearGlass(p.mat)).map((p) => { const pair = this.material(p.mat), g = this.geometry(p, q.quant), m = new THREE.InstancedMesh(g, pair[this.mode], at.length + (WILD.some((w) => w.test(spec.name)) ? 700 : 0)); m.userData.pair = pair; m.userData.fit = new THREE.Matrix4().makeScale(q.quant.size[0]!, q.quant.size[1]!, q.quant.size[2]!).setPosition(q.quant.min[0]!, q.quant.min[1]!, q.quant.min[2]!); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; const dm = this.depthFor(p.mat); if (dm) m.customDepthMaterial = dm; m.matrixAutoUpdate = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.drawn.add(m); this.root.add(m); return m; });
      this.protos.push({ name: spec.name, first: (propsBefore += spec.at.length) - spec.at.length, wild: [], near: b.parts, quant: b.quant, placed: b.structure ? (slots?.[traced.indexOf(b)] ?? null) : null, radius, at, sets: [{ meshes: instanced(b), from: 0, to: Math.min(swap, reach) }, ...(back ? [{ meshes: instanced(back), from: swap, to: reach }] : [])] });
    });
    this.makeBoxes(); this.shown = "";
  }
  /** The land beyond the tiles, to the horizon. */ country: Country | null = null;
  wayside: Wayside | null = null;
  async loadFar(inland: [number, number] | null = null, bed?: (x: number, z: number) => number | null): Promise<void> {
    const s = this.manifest.far, [b] = await this.ask({ url: this.url(s.file), key: s.hash, packs: [{ spec: s, rays: false }], collide: false }), g = this.grid, c = (this.country = new Country({ parts: b!.parts, quant: b!.quant, town: [g.x0, g.z0, g.x0 + g.nx * g.size, g.z0 + g.nz * g.size], inland, ...(bed && { bed }) }));
    for (const p of b!.parts) if (!/^(grass|land|sand|water)$/.test(p.mat)) /* its water is in the town's own list, and would lie flat through every trough of the sea */ this.root.add(this.mesh(p, b!.quant, this.material(p.mat)));
    Object.assign(specOf("country"), { colour: c.sand, car: [...c.map.at, 0] }); const pair = this.material("country"); for (const shape of c.geometry) { const m = new THREE.Mesh(shape, pair[this.mode]); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = 1; /* last: its colour is dear to work out, and from a street nearly all of it is hidden */ this.drawn.add(m); this.root.add(m); }
    this.wayside = new Wayside(c, (m) => this.material(m), this.rays, () => WILD.map((w) => this.protos.filter((p) => w.test(p.name) && p.placed)) as [Proto[], Proto[]], () => this.at.set(1e9, 1e9, 1e9)); for (const m of this.wayside.meshes) { this.drawn.add(m); this.root.add(m); }
  }

  /** Those of a tile whose number its rooms decide. */ private lampsIn(s: TileSpec): { lamps?: [number, number, number, number, number][] } { const l = this.manifest.relit?.moved.filter((q) => [0, 1, 2].every((k) => q[k as 0]! > s.min[k]! - 2 && q[k as 0]! < s.min[k]! + s.size[k]! + 2)); return l?.length ? { lamps: l } : {}; }
  private async load(spec: TileSpec): Promise<void> {
    this.pending.add(spec.name); const extra = this.extras.get(spec.name);
    try {
      const [b] = await this.ask({ url: this.url(spec.file), key: spec.hash, packs: [{ spec, rays: true, leafy: "near" }], collide: true, ...(this.manifest.closed ? { closed: true } : { cell: cellOf(spec, this.grid), ends: [this.grid.x0, this.grid.z0, this.grid.x0 + this.grid.nx * this.grid.size, this.grid.z0 + this.grid.nz * this.grid.size] }), ...(extra && { extra }), ...this.lampsIn(spec) });
      const group = new THREE.Group(); group.matrixAutoUpdate = false; const interiors: THREE.Mesh[] = []; let triangles = 0;
      for (const p of b!.parts) { triangles += p.index.length / 3; if (isClearGlass(p.mat)) { const m = this.mesh(p, b!.quant, { rays: this.glassMaterial, maps: this.glassMaterial }); this.drawn.delete(m); this.glass.add(m); m.userData.tile = spec.name; continue; } const m = this.mesh(p, b!.quant, isDecal(p.layer) ? this.decal(p.mat) : this.material(p.mat)); if (isDecal(p.layer)) { m.castShadow = false; m.renderOrder = 1; } if (p.layer === "interior") interiors.push(m); group.add(m); }
      const old = this.tiles.get(spec.name); if (old) this.drop(spec.name);
      const boards = b!.parts.filter((p) => p.mat === "signage.face" || p.mat === "glow").flatMap((p) => boardsIn(p.vertices, p.mat === "glow" ? p.index.filter((_, i) => lampOf(p.vertices[p.index[i - (i % 3)]! * 16 + 10]! / 255) === "board") : p.index, b!.quant.min, b!.quant.size)).filter((x) => x.w > 0.9); const set = boards.map((board) => { const words = Signs.shop(board.at, this.manifest.buildings); return { board, words, face: Signs.face(words) }; }).sort((a, c) => c.board.w * c.board.h - a.board.w * a.board.h), kept: typeof set = []; for (const s of set) if (!kept.some((k) => k.words === s.words && k.board.n.dot(s.board.n) > 0.5 && k.board.at.distanceTo(s.board.at) < 14)) kept.push(s); if (kept.length) this.words(this.signs.letter(kept), spec.name);
      const placed = b!.structure ? this.rays.place(b!.structure, b!.quant, spec.name) : null; this.built.ms += b!.ms; this.built.tiles++; if (b!.cached) this.built.cached++;
      let collision: Loaded["collision"] = null;
      if (b!.collision) { const c = b!.collision, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(c.positions, 3)); g.setIndex(new THREE.BufferAttribute(c.index, 1)); const bvh = MeshBVH.deserialize({ roots: c.roots, index: c.index, indirectBuffer: c.order } as never, g, { setIndex: false } as never); const glass = b!.parts.filter((p) => isClearGlass(p.mat) && p.index.length); let panes: MeshBVH | null = null;
        if (glass.length) { const at = new Float32Array(glass.reduce((n, p) => n + p.index.length, 0) * 3); let i = 0; for (const p of glass) { const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset); for (const v of p.index) for (let k = 0; k < 3; k++) at[i++] = b!.quant.min[k]! + (u[v * 8 + k]! / 65535) * b!.quant.size[k]!; } const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(at, 3)); panes = new MeshBVH(pg); }
        collision = { bvh, panes, made: c.made, box: new THREE.Box3(new THREE.Vector3(...b!.quant.min), new THREE.Vector3(...b!.quant.min.map((v, k) => v + b!.quant.size[k]!))) }; }
      if (extra) this.sight?.spoil(spec.name); this.tiles.set(spec.name, { spec, group, placed, collision, interiors, triangles }); this.shown = ""; this.counted(); this.root.add(group);
      this.rays.setStatic(spec.name, [...(placed ? [{ structure: placed, matrix: new THREE.Matrix4() }] : []), ...this.protos.flatMap((p) => (p.placed ? p.at.filter((a) => a.tile === spec.name).map((a) => ({ structure: p.placed!, matrix: a.m })) : []))]);
      this.onChange(b!.quant.min, b!.quant.min.map((v, k) => v + b!.quant.size[k]!));
    } finally { this.pending.delete(spec.name); }
  }
  private drop(name: string): void {
    this.shown = "";
    const t = this.tiles.get(name); if (!t) return; this.root.remove(t.group); t.group.traverse((o) => { if (o instanceof THREE.Mesh) { this.drawn.delete(o); o.geometry.dispose(); } });
    for (const g of [...this.glass.children]) if (g.userData.tile === name) { this.glass.remove(g); (g as THREE.Mesh).geometry.dispose(); }
    for (const m of this.lettering.children.filter((c) => c.userData.tile === name)) { this.lettering.remove(m); this.drawn.delete(m as THREE.Mesh); (m as THREE.Mesh).geometry.dispose(); } if (t.placed) this.rays.release(t.placed); this.rays.setStatic(name, null); this.tiles.delete(name); this.counted();
  }
  private distance(s: TileSpec, p: THREE.Vector3): number { const dx = Math.max(s.min[0]! - p.x, 0, p.x - s.min[0]! - s.size[0]!), dz = Math.max(s.min[2]! - p.z, 0, p.z - s.min[2]! - s.size[2]!); return Math.hypot(dx, dz); }
  /** Is every tile so near there? */ near_(p: THREE.Vector3, far: number): boolean { return this.manifest.tiles.every((t) => this.distance(t, p) > far || this.tiles.has(t.name)); }
  /** The one call, every frame: ask for what is near or will be, let go of what is far, and choose what is drawn (loading.ts). */
  stream(eye: THREE.Vector3, seconds = performance.now() / 1000): void {
    // Which way the eye is going, smoothed over a few frames. A jump is not a way.
    const dt = seconds - this.seen; this.seen = seconds; if (eye.distanceTo(this.was) > LEAVES) this.going.set(0, 0, 0); else if (dt > 1e-3) this.going.lerp(this.step_.subVectors(eye, this.was).divideScalar(dt), Math.min(1, dt * 4)); this.was.copy(eye);
    // Seen from the air every tile counts, so what has been loaded stays, up to a number; then the furthest goes.
    if (this.tiles.size > KEPT) { let worst = "", most = this.rayRadius + 80; for (const [name, t] of this.tiles) { const d = this.distance(t.spec, eye); if (d > most && !this.pending.has(name)) { most = d; worst = name; } } if (worst) this.drop(worst); }
    // Tiles by where the eye will be, one to each loader that is free: nothing queues up behind places already passed.
    const ahead = this.step_.copy(eye).addScaledVector(this.going, 3);
    while (this.busy < this.workers.length) {
      let want: TileSpec | null = null, best = 1e9; for (const t of this.manifest.tiles) { const d = Math.min(this.distance(t, eye), this.distance(t, ahead) + 20 /* what is here comes before what will be */); if (d < best && !this.tiles.has(t.name) && !this.pending.has(t.name)) { best = d; want = t; } }
      if (!want || !(best < this.rayRadius || (this.busy === 0 && this.tiles.size < KEPT))) break; void this.load(want).catch((e: Error) => console.error(e));
    }
    this.choose(eye, seconds);
  }
  /** What of the loaded tiles' small things and of the props is drawn, for where the eye is. */
  private choose(eye: THREE.Vector3, seconds: number): void {
    this.wayside?.step(eye);
    const seen = this.mode === "rays" ? (this.sight?.from(eye.x, eye.y, eye.z, this.going.x, this.going.y, this.going.z) ?? null) : null; this.lists = !!seen; if (seen) this.chosen.update(seconds, eye.x, eye.y, eye.z, seen.now, seen.soon);
    // Where there is no list, everything is drawn, as by distance.
    const now = seen ? `${this.chosen.version}:${this.sight!.version}` : "all";
    if (now !== this.shown) { this.shown = now; for (const [name, t] of this.tiles) for (const o of t.group.children) { const g = (o as THREE.Mesh).geometry, c = g.userData.cut as Part["cut"]; if (!c) continue; if (!seen) { g.userData.runs = undefined; continue; } /* The blocks' numbers in the lists, looked up once for each state of them. */ const key = `${this.sight!.version}:${this.sight!.spoilt}`; if (g.userData.ids?.key !== key) g.userData.ids = { key, ids: Array.from(c.blocks, (b) => this.sight!.block(name, b)) }; const ids = (g.userData.ids as { ids: (number | undefined)[] }).ids; g.userData.runs = runsOf(c, (i) => ids[i] === undefined || this.chosen.has(ids[i]!)); } this.at.set(1e9, 1e9, 1e9); }
    this.cullProps(eye);
  }
  get progress(): [number, number] { return [this.tiles.size, this.manifest.tiles.length]; }
  get idle(): boolean { return this.busy === 0; }
  /** Put a block down in a tile: its content changed, so its structure is rebuilt once and the light round it re-gathered. */
  async addBlock(box: ExtraBox): Promise<string | null> {
    const x = (box.min[0]! + box.max[0]!) / 2, z = (box.min[2]! + box.max[2]!) / 2, name = this.nameAt(x, z), t = this.tiles.get(name); if (!t || this.pending.has(name)) return null;
    this.extras.set(name, [...(this.extras.get(name) ?? []), box]); await this.load(t.spec); return name;
  }
  async clearBlocks(): Promise<void> { const names = [...this.extras.keys()]; this.extras.clear(); await Promise.all(names.map((n) => this.tiles.get(n) && this.load(this.tiles.get(n)!.spec))); }

  /** How far the eye may go before forms are chosen again: a quarter of the shortest swap, so a far form is never looked at from beside it. */
  private stride = 4;
  private readonly at = new THREE.Vector3(1e9); private readonly step_ = new THREE.Vector3(); private readonly m = new THREE.Matrix4();
  /** Which props to draw, at which detail, and which only as their boxes. */
  private cullProps(eye: THREE.Vector3): void {
    if (eye.distanceTo(this.at) < Math.max(this.stride, eye.y * 0.04)) return; this.at.copy(eye); /* From the air a tree is seen from further off: no wall hides it. */ const up = Math.min(1, Math.max(0, (eye.y - 40) / 260)), more = 1 + 3 * up * up * (3 - 2 * up);
    for (const m of this.boxes) m.count = 0;
    for (const p of this.protos) for (const s of p.sets) { if (!s.meshes.length) continue; /* a thing all of clear glass is drawn with the glass, not here */ let n = 0, i = -1; const to = s.to > 55 && p.radius > 0.9 ? s.to * more : s.to, from2 = s.from * s.from, to2 = to * to; for (const a of p.wild.length && s.from === 0 ? [...p.at, ...p.wild] : p.at) { i++; if (n >= s.meshes[0]!.instanceMatrix.count) break; const d = a.p.distanceToSquared(eye); if (d < from2 || d >= ("tile" in a ? to2 : 4e4 /* one far off in the open shows that the plainer shape's crown floats over its trunk */)) continue;
      if (this.lists && i < p.at.length && !this.chosen.has(Sight.prop(p.first + i))) { this.box(p, a.m); continue; }
      for (const mesh of s.meshes) mesh.setMatrixAt(n, this.m.multiplyMatrices(a.m, mesh.userData.fit as THREE.Matrix4)); n++; } for (const mesh of s.meshes) { mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; } }
    for (const m of this.boxes) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  }
  /** A prop not in sight, as its box: never in sight where the prop was not (scripts/sight.ts). */
  private box(p: Proto, at: THREE.Matrix4): void { const m = this.boxes[this.boxOf.get(p) ?? -1]; if (!m || m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count++, this.m.multiplyMatrices(at, this.boxFit.get(p)!)); }
  /** One instanced box for each of a few colours, with room for every prop of that colour. */
  private makeBoxes(): void {
    const of = new Map<number, Proto[]>();
    for (const p of this.protos) { let r = 0, g = 0, b = 0, n = 0; for (const part of p.near) { const c = specOf(part.mat).colour; for (let v = 0; v < part.vertices.length; v += 16 * 7, n++) { r += c[0]! * (part.vertices[v + 8]! / 255) ** 2; g += c[1]! * (part.vertices[v + 9]! / 255) ** 2; b += c[2]! * (part.vertices[v + 10]! / 255) ** 2; } } if (!n) continue; const step = (x: number): number => Math.min(SHADES - 1, Math.floor(Math.sqrt(x / n) * SHADES)), key = step(r) * SHADES * SHADES + step(g) * SHADES + step(b); const l = of.get(key); if (l) l.push(p); else of.set(key, [p]);
      const q = p.quant; this.boxFit.set(p, new THREE.Matrix4().makeScale(q.size[0]!, q.size[1]!, q.size[2]!).setPosition(q.min[0]!, q.min[1]!, q.min[2]!)); }
    for (const [key, list] of of) { const colour = [Math.floor(key / SHADES / SHADES), Math.floor(key / SHADES) % SHADES, key % SHADES].map((v) => Math.round((255 * (v + 0.5)) / SHADES)), pair = this.material("paint"), mesh = new THREE.InstancedMesh(cube(colour), pair[this.mode], list.reduce((n, p) => n + p.at.length, 0)); mesh.userData.pair = pair; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (const p of list) this.boxOf.set(p, this.boxes.length); this.boxes.push(mesh); this.drawn.add(mesh); this.root.add(mesh); }
  }
  private readonly ray = new THREE.Ray(); private readonly met = new THREE.Vector3();
  /** The nearest thing along a ray, through three-mesh-bvh on the CPU, and the material it is made of (surfaces.ts says what that means underfoot). */
  cast(o: THREE.Vector3, d: THREE.Vector3, far: number): { distance: number; normal: THREE.Vector3; mat: string } | null {
    let best: { distance: number; normal: THREE.Vector3; mat: string } | null = null; const hit = this.met;
    for (const { c } of this.solid) { if (Town.beyond(c.box, o, far)) continue; this.ray.set(o, d); if (!c.box.containsPoint(o) && (!this.ray.intersectBox(c.box, hit) || hit.distanceTo(o) > far)) continue; const h = c.bvh.raycastFirst(this.ray, THREE.DoubleSide); if (h && h.distance < far && (!best || h.distance < best.distance)) best = { distance: h.distance, normal: h.face!.normal.clone(), mat: c.made.find((m) => h.faceIndex! < m.end)?.mat ?? "" }; }
    return this.frames?.cast(o, d, best ? best.distance : far) ?? best;
  }
  /** Floors that move (frames.ts): every ray here meets them where they are this tick. */ frames: Frames | null = null;
  /** A prop's own shape in metres about its middle, for something that moves it about itself, with what the rays have of it. A prop standing nowhere (`at` empty) is only this. */
  shape(name: string): { parts: { mat: string; decal: boolean; geometry: THREE.BufferGeometry }[]; placed: Placed | null; positions: Float32Array; index: Uint32Array } | null {
    const p = this.protos.find((x) => x.name === name); if (!p) return null; const q = p.quant, all = p.near.filter((x) => x.index.length), solid = all.filter((x) => !isDecal(x.layer)), n = solid.reduce((k, x) => k + x.vertices.length / 16, 0), positions = new Float32Array(n * 3), index = new Uint32Array(solid.reduce((k, x) => k + x.index.length, 0)); let v0 = 0, i0 = 0;
    const parts = all.map((x) => { const decal = isDecal(x.layer), u = new Uint16Array(x.vertices.buffer, x.vertices.byteOffset, x.vertices.length >> 1), k = u.length / 8, at = new Float32Array(k * 3); for (let v = 0; v < k; v++) for (let j = 0; j < 3; j++) at[v * 3 + j] = q.min[j]! + (u[v * 8 + j]! / 65535) * q.size[j]!; if (!decal) { positions.set(at, v0 * 3); for (let i = 0; i < x.index.length; i++) index[i0 + i] = x.index[i]! + v0; v0 += k; i0 += x.index.length; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.BufferAttribute(x.shown!.normal, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(x.shown!.tint, 4, true)); g.setIndex(new THREE.BufferAttribute(k < 65536 ? new Uint16Array(x.index) : x.index, 1)); g.computeBoundingSphere(); return { mat: x.mat, decal, geometry: g }; });
    return { parts, placed: p.placed, positions, index };
  }
  /** What there is to wade and swim in. */ waters: Waters | null = null;
  /** Everything on wheels (vehicles.ts), so that nobody walks through a car. */ blocks: Block[] = []; /** Street furniture and trees. */ readonly solids = new Solids(); /** Everybody afoot: nobody walks through them either, nor drives. */ bodies: Body[] = [];
  /** How high what is under a point is, furniture and all, and what it is made of. */
  floor(x: number, z: number, from: number, reach: number): { y: number; mat: string } | null { const h = this.cast(this.o.set(x, from, z), DOWN, reach), on = this.solids.under(x, z, from, reach); return on && (!h || on.top > from - h.distance) ? { y: on.top, mat: on.mat } : h ? { y: from - h.distance, mat: h.mat } : null; }
  private readonly o = new THREE.Vector3();
  get props(): Proto[] { return this.protos; } /** The same town for hands and feet: every surface as it is drawn. */ readonly touch = new Touch(this);
  pane(o: THREE.Vector3, d: THREE.Vector3, far: number): { distance: number; normal: THREE.Vector3 } | null { let best: { distance: number; normal: THREE.Vector3 } | null = null;
    for (const { c, panes: g } of this.solid) { if (!g || Town.beyond(c.box, o, far)) continue; this.ray.set(o, d); if (!c.box.containsPoint(o) && !this.ray.intersectsBox(c.box)) continue; const h = g.raycastFirst(this.ray, THREE.DoubleSide); if (h && h.distance < far && (!best || h.distance < best.distance)) best = { distance: h.distance, normal: h.face!.normal.clone() }; } return best;
  }
  /** Has the ground here come, if there is any? */
  here(x: number, z: number): boolean { const n = this.nameAt(x, z); return this.tiles.has(n) || !(this.names ??= new Set(this.manifest.tiles.map((t) => t.name))).has(n); } private names: Set<string> | undefined;
  private readonly bin = new THREE.Box3();
  /** Is any of the town in a box, however it is turned? */
  filled(m: THREE.Matrix4, half: THREE.Vector3): boolean { const r = half.length(), b = this.bin.setFromCenterAndSize(this.o.set(0, 0, 0), half.clone().multiplyScalar(2)), x = m.elements[12]!, y = m.elements[13]!, z = m.elements[14]!; for (const t of this.tiles.values()) { const c = t.collision; if (!c || x < c.box.min.x - r || x > c.box.max.x + r || y < c.box.min.y - r || y > c.box.max.y + r || z < c.box.min.z - r || z > c.box.max.z + r) continue; if (c.bvh.intersectsBox(b, m) || c.panes?.intersectsBox(b, m)) return true; } return false; }
  /** Keep a body its own width from the furniture and other people: it is moved out, no faster than it could walk, and what it was doing toward them is taken off its speed. What comes no higher than a step is stepped on. Gives back the side of what it stands against, for its feet. */
  apart(p: THREE.Vector3, v: THREE.Vector3, dt: number, me: unknown, /** In a jump the knees go first: what is straight ahead stops them that much sooner. */ jumps = false): Side | null {
    let side: Side | null = null;
    const most = (Math.hypot(v.x, v.z) + 1.5) * dt, off = (x: number, z: number, deep: number): void => { let k = Math.min(deep, most); const into = v.x * x + v.z * z; /* Not into a wall on the other side. */ for (const up of [0.5, 1.2]) k = Math.min(k, Math.max(0, (this.wall(OUT.set(p.x, p.y + up, p.z), WAY.set(x, 0, z), k + 0.22) ?? 9) - 0.22)); p.x += x * k; p.z += z * k; if (into < 0) { v.x -= x * into; v.z -= z * into; } };
    const short = (x: number, z: number, l: number): void => { const s = Math.hypot(v.x, v.z), into = -(v.x * x + v.z * z); if (jumps && l < KNEES && into > 0.8 * s && s > 0.1) off(x, z, Math.min(KNEES - l, (into + 0.8) * dt)); };
    for (const q of this.solids.near(p.x, p.z, jumps ? KNEES : REACH)) { if (q.top < p.y + 0.26 || q.y > p.y + 1.6) continue; const l = Solids.gap(q, p.x, p.z); let deep = REACH - l; if (deep <= 0) { if (jumps && l < KNEES) { const n = Solids.out(q, p.x, p.z, this.o); short(n.x, n.z, l); } continue; } const n = Solids.out(q, p.x, p.z, this.o); /* Past the side of what comes no higher than the thighs only the legs have to go: between a couch and its table there is no more room than that. */ if (q.top < p.y + LOW) { const l = Math.hypot(v.x, v.z), to = l > 0.1 ? Math.abs(v.x * n.x + v.z * n.z) / l : 0; deep -= (REACH - LEGS) * (1 - THREE.MathUtils.smoothstep(to, 0.5, 0.95)); if (deep <= 0) continue; } off(n.x, n.z, deep); }
    // Bars, which rays go between: as far off as from a wall. High enough that no step of a stair is in the way.
    for (const up of [0.72, 1.05]) { const q = this.near(OUT.set(p.x, p.y + up, p.z), jumps ? KNEES : 0.34, this.o); if (!q) continue; const x = p.x - q.x, z = p.z - q.z, l = Math.hypot(x, z); if (l > 0.02 && Math.abs(q.y - p.y - up) < l) { if (l < 0.34) side ??= { x: q.x, z: q.z, nx: x / l, nz: z / l }; if (l < 0.28) off(x / l, z / l, 0.28 - l); else short(x / l, z / l, l); } }
    for (const b of this.bodies) { if (b.who === me || Math.abs(b.at.y - p.y) > 1.6) continue; const x = p.x - b.at.x, z = p.z - b.at.z, l = Math.hypot(x, z), deep = b.r + 0.3 - l; if (deep > 0 && l > 1e-4) off(x / l, z / l, deep); }
    return side;
  }
  private readonly nearest = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  /** The nearest point of the town within `r` of a place, or null. A railing is mostly gaps: rays go between its bars, and this does not. */
  near(o: THREE.Vector3, r: number, out: THREE.Vector3): THREE.Vector3 | null { let far = r, met = false; for (const { c } of this.solid) { if (c.box.distanceToPoint(o) > far) continue; for (const g of [c.bvh, c.panes]) { const h = g?.closestPointToPoint(o, this.nearest, 0, far); if (h && h.distance < far) { far = h.distance; out.copy(h.point); met = true; } } } if (this.frames?.near(o, far, out) != null) met = true; return met ? out : null; }
  /** How far to a wall or a window, and nothing that could be moved. */
  wall(o: THREE.Vector3, d: THREE.Vector3, far: number): number | null { return (this.cast(o, d, far) ?? this.pane(o, d, far))?.distance ?? null; }
  /** The nearest thing a body can't pass: the town, its glass, street furniture, cars, and people other than `me`. For a camera, only what is standing still and is wider than a post, or each one going by would push it about. */
  block(o: THREE.Vector3, d: THREE.Vector3, far: number, still = false, me: unknown = null): { distance: number; normal: THREE.Vector3 } | null {
    let best: { distance: number; normal: THREE.Vector3 } | null = this.cast(o, d, far); best = this.pane(o, d, best ? best.distance : far) ?? best;
    { const h = this.solids.ray(o, d, best ? best.distance : far, still); if (h) best = h; }
    if (!still) for (const b of this.bodies) { if (b.who === me) continue; const x = o.x - b.at.x, z = o.z - b.at.z, c = x * x + z * z - b.r * b.r; if (c <= 0 || Math.abs(o.y - b.at.y - 0.9) > 0.95 || c > (far + b.r) ** 2) continue; const a = d.x * d.x + d.z * d.z, e = x * d.x + z * d.z, h = e * e - a * c; if (e >= 0 || h <= 0) continue; const t = (-e - Math.sqrt(h)) / a; if (t < far && (!best || t < best.distance)) best = { distance: t, normal: new THREE.Vector3((x + d.x * t) / b.r, 0, (z + d.z * t) / b.r) }; }
    for (const b of this.blocks) {
      if (!b.root.visible || (still && (b.thin || Math.abs(b.speed) > 0.5)) || (b.own && b.own === me)) continue; const x = o.x - b.root.position.x, z = o.z - b.root.position.z; if (x * x + z * z > (far + 3.2) ** 2) continue;
      // Into the car's own frame, where it is two boxes: the body, and the cabin on it. From inside one there is no way in, only out.
      const c = Math.cos(b.heading), s = Math.sin(b.heading), p = [x * c - z * s, o.y - b.root.position.y, x * s + z * c], v = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
      for (const [lo, hi] of b.boxes) { let a = -1e9, e = 1e9, axis = 0; for (let k = 0; k < 3; k++) { if (Math.abs(v[k]!) < 1e-7) { if (p[k]! < lo[k]! || p[k]! > hi[k]!) a = 1e9; continue; } const t0 = (lo[k]! - p[k]!) / v[k]!, t1 = (hi[k]! - p[k]!) / v[k]!; if (Math.min(t0, t1) > a) { a = Math.min(t0, t1); axis = k; } e = Math.min(e, Math.max(t0, t1)); } if (a < 0 || a > e || a >= far || (best && a >= best.distance)) continue; const n = [0, 0, 0]; n[axis] = -Math.sign(v[axis]!); best = { distance: a, normal: new THREE.Vector3(n[0]! * c + n[2]! * s, n[1]!, -n[0]! * s + n[2]! * c) }; }
    }
    return best;
  }
  private readonly bump = { x: 0, z: 0, deep: 0 };
  /** What a car stands in, and the shortest way out of it: furniture, trees, other cars and people. */
  knock(car: Block): { x: number; z: number; deep: number } | null {
    const p = car.root.position, [lo, hi] = car.boxes[0]!, hx = (hi[0]! - lo[0]!) / 2, hz = (hi[2]! - lo[2]!) / 2, c = Math.cos(car.heading), s = Math.sin(car.heading), mz = (hi[2]! + lo[2]!) / 2, cx = p.x + mz * s, cz = p.z + mz * c, out = this.bump; out.deep = 0;
    const take = (x: number, z: number, deep: number): void => { if (deep > out.deep) { out.x = x; out.z = z; out.deep = deep; } };
    const round = (x: number, z: number, r: number): void => { const dx = cx - x, dz = cz - z, lx = -(dx * c - dz * s), lz = -(dx * s + dz * c), qx = Math.max(-hx, Math.min(hx, lx)), qz = Math.max(-hz, Math.min(hz, lz)); let nx = qx - lx, nz = qz - lz; const l = Math.hypot(nx, nz); let deep = r - l; if (deep <= 0) return; if (l > 1e-6) { nx /= l; nz /= l; } else { const ex = hx - Math.abs(lx), ez = hz - Math.abs(lz); if (ex < ez) { nx = -Math.sign(lx) || 1; nz = 0; deep = r + ex; } else { nx = 0; nz = -Math.sign(lz) || 1; deep = r + ez; } } take(nx * c + nz * s, -nx * s + nz * c, deep); };
    // Two boxes on the ground: apart if there is any one of their four directions they are apart along.
    const square = (x: number, z: number, c2: number, s2: number, ax: number, az: number): void => { const dx = cx - x, dz = cz - z; let deep = 1e9, bx = 0, bz = 0; const co = Math.abs(c * c2 + s * s2), si = Math.abs(s * c2 - c * s2); for (const [ux, uz, mine, its] of [[c, -s, hx, ax * co + az * si], [s, c, hz, ax * si + az * co], [c2, -s2, hx * co + hz * si, ax], [s2, c2, hx * si + hz * co, az]] as const) { const on = dx * ux + dz * uz, d = mine + its - Math.abs(on); if (d <= 0) return; if (d < deep) { deep = d; const w = on < 0 ? -1 : 1; bx = ux * w; bz = uz * w; } } take(bx, bz, deep); };
    for (const q of this.solids.near(cx, cz, Math.hypot(hx, hz))) { if (q.top < p.y + 0.16 || q.y > p.y + 1.5) continue; if (q.r) round(q.x, q.z, q.r); else square(q.x, q.z, q.c, q.s, q.hx, q.hz); }
    for (const b of this.blocks) { if (b === car || b === car.self || !b.root.visible) continue; const q = b.root.position; if (Math.abs(q.x - cx) + Math.abs(q.z - cz) > 9 || Math.abs(q.y - p.y) > 1.8) continue; const [l2, h2] = b.boxes[0]!, m = (h2[2]! + l2[2]!) / 2, c2 = Math.cos(b.heading), s2 = Math.sin(b.heading); square(q.x + m * s2, q.z + m * c2, c2, s2, (h2[0]! - l2[0]!) / 2, (h2[2]! - l2[2]!) / 2); }
    for (const b of this.bodies) if (!(car.own && b.who === car.own) && Math.abs(b.at.x - cx) + Math.abs(b.at.z - cz) < 6 && Math.abs(b.at.y - p.y) < 1.8) round(b.at.x, b.at.z, b.r);
    return out.deep > 0 ? out : null;
  }
  /** How far back a camera may stay without its eye being in a post it has gone past. */
  past(o: THREE.Vector3, d: THREE.Vector3, far: number, room: number): number {
    const x = o.x + d.x * far, z = o.z + d.z * far, y = o.y + d.y * far, l = Math.hypot(d.x, d.z); let best = far; if (l < 0.2) return far; for (const q of this.solids.near(x, z, 1)) { if (!q.thin || y > q.top + room || y < q.y) continue; const r = (q.r || q.far) + room, px = o.x - q.x, pz = o.z - q.z, e = (px * d.x + pz * d.z) / l, c = px * px + pz * pz - r * r, h = e * e - c; if (c <= 0 || h <= 0 || e >= 0) continue; const s = Math.sqrt(h); if (far * l > -e - s && far * l < -e + s) best = Math.min(best, (-e - s) / l); }
    // Nor in the shoulder of whoever was left standing there: from that close it is a dark curve over a corner of the picture.
    for (const b of this.bodies) { if (!b.stays || y < b.at.y - 0.1 || y > b.at.y + 2.05) continue; const r = b.r + 0.30, px = o.x - b.at.x, pz = o.z - b.at.z, e = (px * d.x + pz * d.z) / l, c = px * px + pz * pz - r * r, h = e * e - c; if (c <= 0 || h <= 0 || e >= 0) continue; const s = Math.sqrt(h); if (far * l > -e - s && far * l < -e + s) best = Math.min(best, (-e - s) / l); } return best;
  }
}
/** A box from 0 to 1 each way, in the town's own form of a mesh, all of one colour (bytes, the square roots of the colour). */
function cube(colour: number[]): THREE.BufferGeometry {
  const at = new Uint16Array(24 * 4), normal = new Int8Array(24 * 4), tint = new Uint8Array(24 * 4), index: number[] = [];
  for (let f = 0; f < 6; f++) { const k = f >> 1, far = f & 1, a = (k + 1) % 3, b = (k + 2) % 3; for (let c = 0; c < 4; c++) { const v = f * 4 + c; at[v * 4 + k] = far * 65535; at[v * 4 + a] = (c === 1 || c === 2 ? 1 : 0) * 65535; at[v * 4 + b] = (c > 1 ? 1 : 0) * 65535; normal[v * 4 + k] = far ? 127 : -127; tint.set(colour, v * 4); } const o = f * 4; index.push(...(far ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2])); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(at, 4), 3, 0, true)); g.setAttribute("normal", new THREE.BufferAttribute(normal, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true)); g.setIndex(index); g.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3(1, 1, 1)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); return g;
}
/** From the middle of somebody walking to the side of a thing. */ const REACH = 0.28; /** The same for legs alone, past the side of a low thing; and how high over the floor that comes. */ const LEGS = 0.17, LOW = 0.7;
const DOWN = new THREE.Vector3(0, -1, 0), OUT = new THREE.Vector3(), WAY = new THREE.Vector3();
/** Somebody afoot, as a post as thick as they are. */
export interface Body { at: THREE.Vector3; r: number; who: unknown; /** Not one going by: somebody who stands where they were left, for a camera to keep out of. */ stays?: true; /** On a bench: nobody who could make way. */ sits?: boolean; /** On the way to a lift or a moving stair, on it, or in a shop. */ rides?: boolean; /** Metres their dog is behind, if they have one. */ dog?: number | null; /** The left hand, for whoever has something in it. */ hand?: THREE.Vector3; /** Something hit them, going this way. */ struck?: (m: { way: THREE.Vector3; gave: number }) => "hit"; /** A loud noise from there. */ hear?: (from: THREE.Vector3, far: number) => void }
/** Something that moves and is solid, as boxes in its own frame (its front is -z). */
export interface Block { root: THREE.Object3D; heading: number; speed: number; boxes: [number[], number[]][]; /** Too thin to keep a camera away. */ readonly thin?: boolean; /** Who has hold of it: they don't bump into each other. */ readonly own?: unknown; /** Its skin as it is drawn, for hands and feet (touch.ts), and where the glass in it is. */ readonly shell?: { body: CarPart[]; glass: readonly number[]; /** What of it opens: drawn on its own, and shut while it has not moved. */ leaves?: readonly { body: CarPart[]; on: THREE.Object3D }[] }; /** What this stands for, when it is only asking. */ self?: Block }
