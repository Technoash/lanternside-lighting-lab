// What lies about the listener that makes a sound of its own: what rain is landing on, where the leaves are, where the sea is.
import { clamp, towards, type Vec3 } from "../model/math.js";
import { quarterOf, type Hit, type RayAcoustics } from "./rays.js";

export interface Tree { x: number; y: number; z: number; /** How far it spreads, and how tall it is. */ wide: number; tall: number }
type Cast = (o: Vec3, d: Vec3, far: number) => Hit | null;
const DOWN: Vec3 = { x: 0, y: -1, z: 0 }, CELL = 24, SPOTS = 12, WAYS = 8, OUT_TO = [5, 12, 24, 45, 80, 130, 200], STEPS = OUT_TO.length;
/** Any soft ground is a beach by the time it meets the sea: the picture turns grass to sand there (engine/gpu/world.wgsl.ts). */ const BEACH = new Set(["sand", "gravel", "grass", "dirt", "mud"]);
const SOFT = new Set(["grass", "foliage", "bark", "dirt", "mud", "carpet", "cloth", "sand", "snow"]);

export class Around {
  /** By quarter, 0 to 1. */ readonly hard = [1, 1, 1, 1]; readonly soft = [0, 0, 0, 0]; readonly leaves = [0, 0, 0, 0]; readonly sea = [0, 0, 0, 0];
  /** The edge of the water each way that was looked: a direction, and metres to it, 999 for none. */ readonly edges = Array.from({ length: WAYS }, (_, i) => { const a = ((i + 0.5) / WAYS) * Math.PI * 2, x = Math.sin(a), z = -Math.cos(a); return { x, z, quarter: quarterOf(x, z), far: 999 }; });
  /** Metres to the water, and how much of a beach there is before it. */ shore = 999; beach = 0;
  private readonly cells = new Map<string, Tree[]>(); private spot = 0; private readonly spots: { hard: number; soft: number }[] = Array.from({ length: SPOTS }, () => ({ hard: 1, soft: 0 })); private way = 0; private far = 0; private halves = 0; private dry = 0; private deep = 999; private found: number[] = new Array(WAYS).fill(999); private sandy: number[] = new Array(WAYS).fill(0); private last = ""; private wait = 0; private turn = 0; private near: Tree[] = [];
  private readonly from: Vec3 = { x: 0, y: 0, z: 0 }; private readonly eye: Vec3 = { x: 0, y: 0, z: 0 }; private trees4 = [0, 0, 0, 0];
  private readonly made: (mat: string) => string; /** Has the ground there come yet? */ private readonly here: (x: number, z: number) => boolean;
  constructor(trees: Tree[], made: (mat: string) => string, here: (x: number, z: number) => boolean) { this.made = made; this.here = here; for (const t of trees) { const k = this.key(t.x, t.z), c = this.cells.get(k); if (c) c.push(t); else this.cells.set(k, [t]); } }
  private key(x: number, z: number): string { return `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`; }
  /** Trees worth hearing, the nearest streets of them. */ get trees(): readonly Tree[] { return this.near; }
  step(eye: Vec3, dt: number): void {
    this.eye.x = eye.x; this.eye.y = eye.y; this.eye.z = eye.z;
    if ((this.wait -= dt) < 0) { this.wait = 0.3; this.near = []; const w = this.trees4; w.fill(0); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const t of this.cells.get(this.key(eye.x + i * CELL, eye.z + j * CELL)) ?? []) { const dx = t.x - eye.x, dz = t.z - eye.z, d2 = dx * dx + dz * dz; if (d2 > 3600) continue; if (t.tall > 2.5) this.near.push(t); const much = (t.wide * t.wide * Math.min(1, t.tall / 5)) / (d2 + t.wide * t.wide); /* Under it, it is all round. */ const mine = quarterOf(dx, dz), all = clamp(1 - Math.sqrt(d2) / (t.wide * 1.2), 0, 1); for (let q = 0; q < 4; q++) w[q] += much * (q === mine ? 1 : all); } }
    const k = towards(dt, 0.5); for (let q = 0; q < 4; q++) { let hard = 0, soft = 0; for (let s = q; s < SPOTS; s += 4) { hard += this.spots[s].hard; soft += this.spots[s].soft; } this.hard[q] += ((hard * 4) / SPOTS - this.hard[q]) * k; this.soft[q] += ((soft * 4) / SPOTS - this.soft[q]) * k; this.leaves[q] += (Math.min(1, Math.sqrt(this.trees4[q] * 1.4)) - this.leaves[q]) * k; }
    let near = 999, sand = 0; const sea = [0, 0, 0, 0]; for (let i = 0; i < WAYS; i++) { const d = this.found[i]; if (d > 900) continue; const a = ((i + 0.5) / WAYS) * Math.PI * 2, q = quarterOf(Math.sin(a), -Math.cos(a)); sea[q] = Math.max(sea[q], Math.min(1, 12 / (d + 4)) ** 0.5); if (d < near) { near = d; sand = this.sandy[i]; } } const most = Math.max(...sea, 1e-6); for (let q = 0; q < 4; q++) this.sea[q] += (sea[q] / most - this.sea[q]) * k; this.shore = near > 900 || this.shore > 900 ? near : this.shore + (near - this.shore) * towards(dt, 1.5); this.beach += (sand - this.beach) * k;
  }
  /** One ray, straight down somewhere: by turns close by, and out toward the sea. */
  feel(cast: Cast): number {
    const { from, eye } = this; if (this.turn++ % 2) {
      const i = this.spot; this.spot = (i + 1) % SPOTS; const q = i % 4, out = [3, 8, 17][Math.floor(i / 4)], a = [-0.75, -0.25, 0.25, 0.75][q] * Math.PI + (Math.floor(i / 4) - 1) * 0.35; from.x = eye.x + Math.sin(a) * out; from.z = eye.z - Math.cos(a) * out; from.y = eye.y + 45; const h = cast(from, DOWN, 120), s = this.spots[i]; if (!h) { s.hard = s.soft = 0; return 1; } const y = from.y - h.distance, made = this.made(h.mat);
      // On a roof it is over there and up there: some of it, not all.
      const much = y > eye.y + 1.5 ? 0.35 : 1; s.soft = SOFT.has(made) ? much : 0; s.hard = SOFT.has(made) ? 0.12 * much : much; return 1;
    }
    // Farther and farther out one way until the ground goes under nought, which is the sea; then the last stretch is halved until the edge is found.
    const a = ((this.way + 0.5) / WAYS) * Math.PI * 2, d = this.halves ? (this.dry + this.deep) / 2 : OUT_TO[this.far]; from.x = eye.x + Math.sin(a) * d; from.z = eye.z - Math.cos(a) * d; from.y = 90; let hit = false, n = 0;
    if (this.here(from.x, from.z)) { const h = cast(from, DOWN, 140); n = 1; hit = !h || 90 - h.distance < -0.02; if (!hit) this.last = this.made(h!.mat); }
    if (hit) this.deep = d; else this.dry = d; const done = this.halves ? --this.halves === 0 : hit ? ((this.halves = 4), false) : ++this.far >= STEPS; if (!done) return n || 1;
    const wet = this.deep < 900; this.edges[this.way].far = this.found[this.way] = wet ? (this.dry + this.deep) / 2 : 999; if (!wet || this.last) this.sandy[this.way] = wet && BEACH.has(this.last) ? 1 : 0; /* With water all the way there is nothing to say: it stays what it was. */ this.far = this.halves = this.dry = 0; this.deep = 999; this.last = ""; this.way = (this.way + 1) % WAYS; return n || 1;
  }
}
/** Everything with leaves on it, from the town's own list of what stands where. */
export const treesOf = (protos: { name: string; near: { min: number[]; size: number[]; meshes: { mat: string }[] }; at: number[][] }[]): Tree[] => protos.flatMap((p) => { const leafy = p.near.meshes.some((m) => /leaves|foliage|frond/.test(m.mat)), wide = Math.max(p.near.size[0], p.near.size[2]) / 2, tall = p.near.size[1]; return leafy && tall > 0.6 ? p.at.map((a) => ({ x: a[0], y: a[1], z: a[2], wide: wide * (a[4] ?? 1), tall: tall * (a[4] ?? 1) })) : []; });
