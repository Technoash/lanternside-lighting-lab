// What hands and feet meet, as it is drawn: the town's own triangles, the street furniture's and the cars'. solids.ts makes
// posts and boxes of the furniture and the cars, which is right for walking into them and wrong for taking hold of them.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { CarPart } from "./car.js";
import type { Built, Part } from "./types.js";
import type { Block } from "./town.js";
import type { Frames } from "./frames.js";
export interface Hit { distance: number; normal: THREE.Vector3; mat: string; /** What it belongs to, if that can drive away. */ on: Block | null; /** Leaves: it gives. */ soft: boolean; glass: boolean }
type Plain = { distance: number; normal: THREE.Vector3; mat: string };
/** What there is to feel for: a town, or a few boxes in a test. */
export interface Things {
  cast(o: THREE.Vector3, d: THREE.Vector3, far: number): Plain | null; pane?(o: THREE.Vector3, d: THREE.Vector3, far: number): { distance: number; normal: THREE.Vector3 } | null; readonly blocks: Block[]; /** Floors that move, where there are any (frames.ts). */ readonly frames?: Frames | null;
  readonly props?: { name: string; near: Part[]; quant: Built["quant"]; radius: number; at: { m: THREE.Matrix4; p: THREE.Vector3 }[] }[];
}
interface Mesh { bvh: MeshBVH; made: { mat: string; end: number }[] }
interface Prop { mesh: Mesh; m: THREE.Matrix4; back: THREE.Matrix4; scale: number; x: number; z: number; r: number }
const SOFT = /foliage|leaves|frond|hedge/, AROUND = 5;
export class Touch {
  private readonly kinds = new Map<object, Mesh | null>(); private readonly close: Prop[] = []; private readonly seen = new THREE.Vector3(1e9, 0, 0); private had = 0;
  private readonly ray = new THREE.Ray(); private readonly back = new THREE.Matrix4(); private readonly n = new THREE.Matrix3();
  /** Decks that ride on the water and are in no tile: where each is, half its size, and how high its middle is over that. */ decks: { m: THREE.Matrix4; half: THREE.Vector3; up: number }[] = [];
  constructor(readonly things: Things) {}
  /** The nearest thing along a line, whatever it is part of. `skip` is somebody's own bicycle, say. */
  along(o: THREE.Vector3, d: THREE.Vector3, far: number, skip: unknown = null): Hit | null {
    const t = this.things; let best: Hit | null = null; const h = t.cast(o, d, far); if (h && h.distance <= far) best = { ...h, on: null, soft: SOFT.test(h.mat), glass: /glass|window/.test(h.mat) };
    const p = t.pane?.(o, d, best ? best.distance : far); if (p) best = { ...p, mat: "glass", on: null, soft: false, glass: true };
    for (const q of this.props(o)) { const reach = best ? best.distance : far; if (!passes(o, d, reach, q.x, q.z, q.r)) continue; const k = this.into(q.mesh, q.back, q.m, o, d, reach, q.scale); if (k) best = { ...k, on: null, soft: SOFT.test(k.mat), glass: false }; }
    for (const k of this.decks) { const e = k.m.elements; if (!passes(o, d, best ? best.distance : far, e[12]!, e[14]!, k.half.x + k.half.z)) continue; this.ray.origin.copy(o).applyMatrix4(this.back.copy(k.m).invert()); this.ray.origin.y -= k.up; this.ray.direction.copy(d).transformDirection(this.back); BOX.max.copy(k.half); BOX.min.copy(k.half).negate(); if (BOX.containsPoint(this.ray.origin) || !this.ray.intersectBox(BOX, P)) continue; const l = P.distanceTo(this.ray.origin); if (l > (best ? best.distance : far)) continue; const q = P.clone().divide(k.half), x = Math.abs(q.x), y = Math.abs(q.y), z = Math.abs(q.z); best = { distance: l, normal: (y >= x && y >= z ? new THREE.Vector3(0, Math.sign(q.y), 0) : x >= z ? new THREE.Vector3(Math.sign(q.x), 0, 0) : new THREE.Vector3(0, 0, Math.sign(q.z))).transformDirection(k.m), mat: "planks", on: null, soft: false, glass: false }; }
    return this.cars(o, d, best ? best.distance : far, skip) ?? best;
  }
  /** Only what is on wheels. */
  cars(o: THREE.Vector3, d: THREE.Vector3, far: number, skip: unknown = null, among: readonly Block[] | null = null): Hit | null {
    let best: Hit | null = null; for (const b of among ?? this.things.blocks) { if (!b.root.visible || !b.shell || (skip && b.own === skip)) continue; const at = b.root.position, reach: number = best ? (best as Hit).distance : far; if (Math.abs(o.y - at.y) > far + 3 || !passes(o, d, reach, at.x, at.z, 2.5)) continue;
      const mesh = this.mesh(b.shell.body, () => carMesh(b.shell!.body)); b.root.updateMatrix(); this.back.copy(b.root.matrix).invert(); let k: Plain | null = mesh && this.into(mesh, this.back, b.root.matrix, o, d, reach, 1);
      /* A door that opens is a piece of its own; shut, it is where the rest of the side is, and without it hands go for the seats. */ for (const l of b.shell.leaves ?? []) { if (l.on.position.lengthSq() + l.on.rotation.x ** 2 + l.on.rotation.y ** 2 > 1e-4) continue; const m = this.mesh(l.body, () => carMesh(l.body)); k = (m && this.into(m, this.back, b.root.matrix, o, d, k ? k.distance : reach, 1)) ?? k; } if (!k) continue; const z = P.copy(o).addScaledVector(d, k.distance).applyMatrix4(this.back).z, g = b.shell.glass; best = { ...k, on: b, soft: false, glass: k.mat === "car.side" ? /* above a window the side turns over into the roof, and that is metal */ Math.abs(k.normal.y) < 0.5 && P.y > 0.9 && z > g[0] + 0.25 && z < g[3] - 0.3 : k.mat === "car.top" ? (z > g[0] && z < g[1]) || (z > g[2] && z < g[3]) : false }; } return best;
  }
  /** What of the furniture stands close by: looked up again when whoever asks has gone a little way. */
  private props(o: THREE.Vector3): Prop[] {
    const { props } = this.things; if (!props || (Math.abs(o.x - this.seen.x) < 1.5 && Math.abs(o.z - this.seen.z) < 1.5 && this.had === props.length)) return this.close; this.seen.copy(o); this.had = props.length; this.close.length = 0;
    for (const p of props) for (const a of p.at) { const far = AROUND + p.radius; if (Math.abs(a.p.x - o.x) > far || Math.abs(a.p.z - o.z) > far) continue; const mesh = this.mesh(p, () => propMesh(p)); if (mesh) this.close.push({ mesh, m: a.m, back: a.m.clone().invert(), scale: new THREE.Vector3().setFromMatrixColumn(a.m, 0).length(), x: a.p.x, z: a.p.z, r: p.radius + 0.1 }); } return this.close;
  }
  /** Each kind of furniture and vehicle is made into a tree when it is first come near, 5 to 40 ms a kind: whoever looks at the town at every step (learned.ts) has them made beforehand, one call a kind. */
  warm(): (() => void)[] { const out: (() => void)[] = []; for (const p of this.things.props ?? []) out.push(() => void this.mesh(p, () => propMesh(p))); for (const b of this.things.blocks) { for (const body of b.shell ? [b.shell.body, ...(b.shell.leaves ?? []).map((l) => l.body)] : []) out.push(() => void this.mesh(body, () => carMesh(body))); } return out; }
  private mesh(key: object, make: () => Mesh | null): Mesh | null { let m = this.kinds.get(key); if (m === undefined) this.kinds.set(key, (m = make())); return m; }
  private into(q: Mesh, back: THREE.Matrix4, m: THREE.Matrix4, o: THREE.Vector3, d: THREE.Vector3, far: number, scale: number): Plain | null {
    this.ray.origin.copy(o).applyMatrix4(back); this.ray.direction.copy(d).transformDirection(back); const h = q.bvh.raycastFirst(this.ray, THREE.DoubleSide); if (!h || h.distance * scale > far) return null;
    return { distance: h.distance * scale, normal: h.face!.normal.clone().applyMatrix3(this.n.getNormalMatrix(m)).normalize(), mat: q.made.find((x) => h.faceIndex! < x.end)?.mat ?? "" };
  }
}
const P = new THREE.Vector3(), BOX = new THREE.Box3();
/** Whether a line comes within `r` of an upright one. */
function passes(o: THREE.Vector3, d: THREE.Vector3, far: number, x: number, z: number, r: number): boolean { const dx = x - o.x, dz = z - o.z, l = Math.hypot(d.x, d.z), t = l > 1e-4 ? Math.max(0, Math.min(far * l, (dx * d.x + dz * d.z) / l)) : 0, ex = l > 1e-4 ? dx - (d.x / l) * t : dx, ez = l > 1e-4 ? dz - (d.z / l) * t : dz; return ex * ex + ez * ez < r * r; }
/** `indirect`: the triangles keep their order, which says what each is made of. */
const tree = (at: Float32Array, made: Mesh["made"]): Mesh | null => { if (!at.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3)); return { bvh: new MeshBVH(g, { indirect: true } as never), made }; };
function propMesh(p: NonNullable<Things["props"]>[number]): Mesh | null {
  const hedge = /hedge/.test(p.name), at: number[] = [], made: Mesh["made"] = []; for (const q of p.near) { if (SOFT.test(q.mat) && !hedge) continue; const u = new Uint16Array(q.vertices.buffer, q.vertices.byteOffset, q.vertices.length >> 1); for (const v of q.index) for (let k = 0; k < 3; k++) at.push(p.quant.min[k]! + (u[v * 8 + k]! / 65535) * p.quant.size[k]!); made.push({ mat: q.mat, end: at.length / 9 }); }
  return tree(Float32Array.from(at), made);
}
/** Mirrors are left out: nobody takes hold of one twice. */
function carMesh(body: CarPart[]): Mesh | null { const at: number[] = [], made: Mesh["made"] = []; for (const q of body) { if (q.mat === "car.trim") continue; for (const x of q.geometry.getAttribute("position").array) at.push(x); made.push({ mat: q.mat, end: at.length / 9 }); } return tree(Float32Array.from(at), made); }
