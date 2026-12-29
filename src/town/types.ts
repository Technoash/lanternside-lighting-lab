import type { Quant, Structure } from "../engine/rays/format.js";
export interface PartSpec { mat: string; layer: string; v: [number, number, number]; i: [number, number, number] }
export interface PackSpec extends Quant { meshes: PartSpec[] }
export interface TileSpec extends PackSpec { name: string; file: string; bytes: number; hash: string }
export interface LampSpec { at: number[]; n: number[]; area: number; c: number[]; inside: boolean; /** As bright as this many of its kind. */ k?: number }
export interface Manifest { /** How this world is cut into tiles, if not as Lanternside is. */ grid?: { x0: number; z0: number; size: number; nx: number; nz: number };
  tile: number; tiles: TileSpec[]; far: TileSpec; props: { file: string; bytes: number; hash: string };
  protos: { name: string; near: PackSpec; far?: PackSpec; at: number[][] }[];
  lamps: LampSpec[]; roads: { id: string; name: string; line: number[][]; /** For people on foot: no cars come this way. */ foot?: boolean }[]; /** Where somebody stands and stays: x, y, z, and the way they face. */ stood?: number[][]; /** Seats that are not benches: x, y, z of the floor under each, how high it is, and the way whoever sits there looks. */ seats?: number[][]; /** Pans and pots that steam: x, y, z, and how much. */ steam?: number[][];
  buildings: { name: string; type: string; rect?: number[]; baseY: number; storeys?: number }[];
  water: { at: number[]; pts: number[]; /** How much mud it carries, 0 to 1. */ silt?: number; /** Built, not dug: sheltered and still, over a bed of tiles that is seen as it is. */ basin?: boolean }[]; start: { at: number[]; look: number[] };
}
/** A block someone drops into a tile: the "generated map changed" case. */
export interface ExtraBox { min: number[]; max: number[] }
export interface Part { mat: string; layer: string; vertices: Uint8Array; index: Uint32Array; /** Leaves for rays only (leaves.ts): some of what is drawn, and bigger. */ thin?: boolean; /** Unpacked for the card, by the worker. */ shown?: { normal: Int8Array; tint: Uint8Array; leafUv: Float32Array | null; min: number[]; max: number[] } }
/** What the worker hands back for one pack: what to draw, what to trace, and three-mesh-bvh's own tree for collision. */
export interface Built { quant: Quant; parts: Part[]; structure: Structure | null; collision: { roots: ArrayBuffer[]; order: Uint32Array; positions: Float32Array; index: Uint32Array; /** What each run of triangles is made of, and where it ends. */ made: { mat: string; end: number }[] } | null; cached: boolean; ms: number }
export interface Request { id: number; url: string; key: string; packs: { spec: PackSpec; rays: boolean; /** Its lumps are given leaves (leaves.ts); `far`, for a shape only seen from afar. */ leafy?: "near" | "far" }[]; extra?: ExtraBox[]; collide: boolean; /** Where the town ends: west, north, east, south. */ ends?: number[]; /** The square this tile fills, in the same order. */ cell?: number[] }
