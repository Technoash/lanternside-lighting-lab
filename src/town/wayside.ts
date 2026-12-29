// What stands up out of the country near an aircraft: hedges, the trees in them, the trees of a wood and the houses of its
// villages. They stand just where gpu/country.wgsl.ts paints them, so as they shrink away with distance the paint carries on.
import * as THREE from "three";
import { WAYSIDE } from "./materials.js";
import { die, fieldAt, hedged, lie, woodAt, type Country } from "./country.js";
const CHUNK = 256, REACH = WAYSIDE, KINDS = 5, CROWN = 8.5; type Kind = 0 | 1 | 2 | 3 | 4;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** A lump of leaves: a ball pushed about, flat below. */
function crown(seed: number): THREE.BufferGeometry { const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute("position"), n = new Float32Array(p.count * 3), v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 0.70 + 0.52 * die(Math.round(v.x * 50), Math.round(v.y * 50) + Math.round(v.z * 50) * 131, seed); n.set([v.x, v.y + 0.15, v.z], i * 3); p.setXYZ(i, v.x * k, Math.max(-0.75, v.y * k), v.z * k); } g.setAttribute("normal", new THREE.BufferAttribute(n, 3)); return bare(g); }
/** Flat faces, each corner its own. */
function faces(quads: number[][][]): THREE.BufferGeometry { const at: number[] = [], n: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const q of quads) for (const [i, j, k] of q.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) { a.fromArray(q[i!]!); b.fromArray(q[j!]!); c.fromArray(q[k!]!); at.push(...q[i!]!, ...q[j!]!, ...q[k!]!); b.sub(a); c.sub(a); b.cross(c).normalize(); for (let m = 0; m < 3; m++) n.push(b.x, b.y, b.z); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n), 3)); return bare(g); }
function bare(g: THREE.BufferGeometry): THREE.BufferGeometry { g.deleteAttribute("uv"); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(g.getAttribute("position").count * 4).fill(255), 4, true)); g.computeBoundingSphere(); return g; }
const box = (w: number, h: number, l: number, top = 1): number[][][] => { const a = w / 2, b = l / 2, t = a * top, u = b * (top < 1 ? 0.97 : 1); return [[[-a, 0, b], [a, 0, b], [t, h, u], [-t, h, u]], [[a, 0, -b], [-a, 0, -b], [-t, h, -u], [t, h, -u]], [[a, 0, b], [a, 0, -b], [t, h, -u], [t, h, u]], [[-a, 0, -b], [-a, 0, b], [-t, h, u], [-t, h, -u]], [[-t, h, u], [t, h, u], [t, h, -u], [-t, h, -u]]]; };
const gable = (w: number, y: number, h: number, l: number): number[][][] => { const a = w / 2 + 0.3, b = l / 2 + 0.3; return [[[a, y - 0.2, b], [a, y - 0.2, -b], [0, y + h, -b], [0, y + h, b]], [[-a, y - 0.2, -b], [-a, y - 0.2, b], [0, y + h, b], [0, y + h, -b]]]; };
const ends = (w: number, y: number, h: number, l: number): number[][][] => [[[-w / 2, y, l / 2], [w / 2, y, l / 2], [0, y + h, l / 2]], [[w / 2, y, -l / 2], [-w / 2, y, -l / 2], [0, y + h, -l / 2]]];

export class Wayside {
  readonly meshes: THREE.InstancedMesh[]; private readonly chunks = new Map<string, Float32Array[]>(); private at = ""; private shown = "";
  /** Milliseconds the last chunk took. */ took = 0;
  constructor(private readonly land: Country, private readonly material: (m: string) => { rays: THREE.Material; maps: THREE.Material }) {
    const shapes: [THREE.BufferGeometry, string, number][] = [[crown(1), "wayside", 26000], [crown(2), "wayside", 26000], [faces(box(2.4, 2.1, 11, 0.62)), "wayside", 14000], [faces([...box(7, 5, 11), ...ends(7, 5, 3, 11)]), "plaster", 3000], [faces(gable(7, 5, 3, 11)), "homes.tiles", 3000]];
    this.meshes = shapes.map(([g, m, room]) => { const pair = this.material(m), mesh = new THREE.InstancedMesh(g, pair.rays, room); mesh.userData.pair = pair; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return mesh; });
  }
  /** Stand up what is near, a piece at a time. */
  step(eye: THREE.Vector3): void {
    if (eye.y > REACH) { if (this.shown !== "none") { this.shown = "none"; for (const m of this.meshes) m.visible = false; } return; }
    const up = clamp((eye.y - 15) / 75, 0, 1), reach = REACH * (0.45 + 0.55 * up * up * (3 - 2 * up)), ci = Math.floor(eye.x / CHUNK), cj = Math.floor(eye.z / CHUNK), R = Math.ceil(REACH / CHUNK); let best = 1e9, next: [number, number] | null = null; const have: string[] = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(clamp(eye.x, (ci + i) * CHUNK, (ci + i + 1) * CHUNK) - eye.x, clamp(eye.z, (cj + j) * CHUNK, (cj + j + 1) * CHUNK) - eye.z); if (d > reach) continue; const k = `${ci + i},${cj + j}`; if (this.chunks.has(k)) have.push(k); else if (d < best) { best = d; next = [ci + i, cj + j]; } }
    if (next) { const t = performance.now(), k = next.join(); this.chunks.set(k, this.grow(...next)); have.push(k); this.took = performance.now() - t; if (this.chunks.size > 260) for (const x of this.chunks.keys()) { if (!have.includes(x)) { this.chunks.delete(x); break; } } }
    // Filled again only when what is near has changed, and while it is still growing not at every step.
    const now = `${ci},${cj},${have.length}`; if (now === this.shown || (next && best > 300 && have.length % 6 && `${ci},${cj}` === this.at)) return; this.shown = now; this.at = `${ci},${cj}`;
    for (let m = 0; m < KINDS; m++) { const mesh = this.meshes[m]!, to = mesh.instanceMatrix.array as Float32Array; let o = 0; for (const k of have) { const a = this.chunks.get(k)![m]!; if (o + a.length > to.length) break; to.set(a, o); o += a.length; } mesh.count = o / 16; mesh.visible = o > 0; mesh.instanceMatrix.needsUpdate = true; }
  }
  private grow(ci: number, cj: number): Float32Array[] {
    const out: number[][] = Array.from({ length: KINDS }, () => []), L = this.land, x0 = ci * CHUNK, z0 = cj * CHUNK;
    const put = (k: Kind, x: number, z: number, yaw: number, sx: number, sy: number, sz: number, sink: number): void => { const c = Math.cos(yaw), s = Math.sin(yaw); out[k]!.push(c * sx, 0, -s * sx, 0, 0, sy, 0, 0, s * sz, 0, c * sz, 0, x, L.height(x, z) - sink, z, 1); };
    const mid = L.height(x0 + CHUNK / 2, z0 + CHUNK / 2); if (mid > -20) {
      // Hedges, met by walking over the ground; from one side only, or there would be two.
      for (let z = z0; z < z0 + CHUNK; z += 6.4) for (let x = x0; x < x0 + CHUNK; x += 6.4) { const f = fieldAt(x, z); if (f.edge > 5.2 || !hedged(f)) continue; const same = f.id[0] === f.other[0] && f.id[1] === f.other[1]; if (same ? f.half !== 1 : f.id[0] > f.other[0] || (f.id[0] === f.other[0] && f.id[1] > f.other[1])) continue;
        const X = x + f.way[0] * f.edge, Z = z + f.way[1] * f.edge; if (L.open(X, Z) < 0.35 || woodAt(X, Z) > 0) continue; const i = Math.round(x * 10), j = Math.round(z * 10), r = die(i, j, 60), lump = lie(X / 13, Z / 13, 20), yaw = Math.atan2(-f.way[1], f.way[0]); put(2, X, Z, yaw, 0.8 + 0.5 * r, 0.75 + 0.5 * lie(X / 8, Z / 8, 25), 1, 0.4);
        if (lump > 0.62 && die(i, j, 61) < 0.55) { const s = 2.6 + 2.6 * die(i, j, 62); put(r < 0.5 ? 0 : 1, X, Z, r * 40, s, s * (0.95 + 0.4 * die(i, j, 63)), s, -s * 0.62 - 1); } }
      // A wood: a crown on each that is painted.
      const a0 = Math.floor(x0 / CROWN), b0 = Math.floor(z0 / CROWN), n = Math.ceil(CHUNK / CROWN); for (let b = b0; b < b0 + n; b++) for (let a = a0; a < a0 + n; a++) { const x = (a + 0.5 + (die(a, b, 21) - 0.5) * 0.8) * CROWN, z = (b + 0.5 + (die(a, b, 22) - 0.5) * 0.8) * CROWN, w = woodAt(x, z); if (w < 0.004 || L.open(x, z) < 0.5) continue; const s = CROWN * (0.5 + 0.22 * die(a, b, 23)), own = die(a, b, 24); put(own < 0.5 ? 0 : 1, x, z, own * 40, s, s * (1 + 0.5 * die(a, b, 64)), s, -s * (0.75 + 0.4 * Math.min(1, w * 12))); }
    }
    for (const h of L.homes) if (h.x >= x0 && h.x < x0 + CHUNK && h.z >= z0 && h.z < z0 + CHUNK) { put(3, h.x, h.z, h.yaw, h.size, h.tall, h.long, 0.5); put(4, h.x, h.z, h.yaw, h.size, h.tall, h.long, 0.5); }
    return out.map((a) => new Float32Array(a));
  }
}
