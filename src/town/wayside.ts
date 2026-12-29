// What stands up out of the country near an aircraft: hedges, the trees in them, the trees of a wood and the houses of its
// villages. They stand just where gpu/country.wgsl.ts paints them, so as they shrink away with distance the paint carries on.
import * as THREE from "three";
import { traced } from "../craft/build.js";
import type { Instance, Placed, RayScene } from "../engine/rays/rayScene.js";
import type { Proto } from "./town.js";
import { WAYSIDE } from "./materials.js";
import { die, fieldAt, hedged, lie, woodAt, type Country } from "./country.js";
const CHUNK = 256, REACH = WAYSIDE, KINDS = 5, CROWN = 8.5, /** Metres to where a crown is given its trunk and all its leaves, and stands in the way of the light. */ NEAR = 130, NEARS = 1500; type Kind = 0 | 1 | 2 | 3 | 4;
const clamp = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
/** A crown: a dozen balls of leaves run together about a middle, flat below. `fine` is how many faces it is given, and near by it stands on a trunk. Tint: red how open to the sky a place is, green nought for bark. */
function crown(seed: number, fine: number, trunk: boolean): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, fine), p = g.getAttribute("position"), v = new THREE.Vector3(), m = new THREE.Vector3(), at: number[] = [], n: number[] = [], tint: number[] = [], balls = Array.from({ length: 13 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 13, a = i * 2.39996 + seed, r = Math.sqrt(1 - y * y); return { c: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(0.46 + 0.16 * die(i, 1, seed)), r: 0.40 + 0.20 * die(i, 2, seed) }; });
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize(); let far = 0.55, own = m.set(0, 0, 0); for (const b of balls) { const k = v.dot(b.c), q = b.r * b.r - b.c.lengthSq() + k * k; if (q > 0 && k + Math.sqrt(q) > far) { far = k + Math.sqrt(q); own = b.c; } }
    const x = v.x * far, y = Math.max(-0.72, v.y * far), z = v.z * far, out = new THREE.Vector3(x, y, z).sub(own).normalize().multiplyScalar(0.7).addScaledVector(v, 0.5).normalize(); at.push(x, y, z); n.push(out.x, y <= -0.72 ? -1 : out.y, out.z); const open = clamp((far - 0.62) / 0.38, 0, 1) * 0.6 + clamp(y * 0.55 + 0.5, 0, 1) * 0.4; tint.push(Math.round(255 * (0.25 + 0.75 * open)), 255, 255, 255);
  }
  if (trunk) for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.2832, b = ((i + 1) / 7) * 6.2832, P = [[Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)]] as const, c = (k: 0 | 1, r: number, y: number): void => { at.push(P[k][0] * r, y, P[k][1] * r); n.push(P[k][0], 0, P[k][1]); tint.push(150, 0, 255, 255); }; c(0, 0.09, -1.7); c(0, 0.055, -0.4); c(1, 0.055, -0.4); c(0, 0.09, -1.7); c(1, 0.055, -0.4); c(1, 0.09, -1.7); }
  const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)); o.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n), 3)); o.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(tint), 4, true)); o.computeBoundingSphere(); return o;
}
/** Flat faces, each corner its own. */
function faces(quads: number[][][]): THREE.BufferGeometry { const at: number[] = [], n: number[] = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const q of quads) for (const [i, j, k] of q.length === 4 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 2]]) { a.fromArray(q[i!]!); b.fromArray(q[j!]!); c.fromArray(q[k!]!); at.push(...q[i!]!, ...q[j!]!, ...q[k!]!); b.sub(a); c.sub(a); b.cross(c).normalize(); for (let m = 0; m < 3; m++) n.push(b.x, b.y, b.z); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(n), 3)); return bare(g); }
function bare(g: THREE.BufferGeometry): THREE.BufferGeometry { g.deleteAttribute("uv"); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(g.getAttribute("position").count * 4).fill(255), 4, true)); g.computeBoundingSphere(); return g; }
const box = (w: number, h: number, l: number, top = 1): number[][][] => { const a = w / 2, b = l / 2, t = a * top, u = b * (top < 1 ? 0.97 : 1); return [[[-a, 0, b], [a, 0, b], [t, h, u], [-t, h, u]], [[a, 0, -b], [-a, 0, -b], [-t, h, -u], [t, h, -u]], [[a, 0, b], [a, 0, -b], [t, h, -u], [t, h, u]], [[-a, 0, -b], [-a, 0, b], [-t, h, u], [-t, h, -u]], [[-t, h, u], [t, h, u], [t, h, -u], [-t, h, -u]]]; };
const gable = (w: number, y: number, h: number, l: number): number[][][] => { const a = w / 2 + 0.3, b = l / 2 + 0.3; return [[[a, y - 0.2, b], [a, y - 0.2, -b], [0, y + h, -b], [0, y + h, b]], [[-a, y - 0.2, -b], [-a, y - 0.2, b], [0, y + h, b], [0, y + h, -b]]]; };
const ends = (w: number, y: number, h: number, l: number): number[][][] => [[[-w / 2, y, l / 2], [w / 2, y, l / 2], [0, y + h, l / 2]], [[w / 2, y, -l / 2], [-w / 2, y, -l / 2], [0, y + h, -l / 2]]];

export class Wayside {
  readonly meshes: THREE.InstancedMesh[]; private readonly chunks = new Map<string, Float32Array[]>(); private at = ""; private shown = "";
  /** Milliseconds the last chunk took. */ took = 0;
  private readonly traced: (Placed | null)[] = []; private inRays = false;
  constructor(private readonly land: Country, private readonly material: (m: string) => { rays: THREE.Material; maps: THREE.Material }, private readonly rays: RayScene,
    /** The town's own trees and its hedges, as many of each as it has, to stand here too when near; and what to do when others stand near. */ private readonly town: () => [Proto[], Proto[]], private readonly changed: () => void) {
    const shapes: [THREE.BufferGeometry, string, number][] = [[crown(1, 1, false), "wayside", 26000], [crown(2, 1, false), "wayside", 26000], [faces(box(2.4, 2.1, 11, 0.62)), "wayside", 14000], [faces([...box(7, 5, 11), ...ends(7, 5, 3, 11)]), "plaster", 3000], [faces(gable(7, 5, 3, 11)), "homes.tiles", 3000], [crown(1, 4, true), "wayside", NEARS], [crown(2, 4, true), "wayside", NEARS]];
    for (const k of [5, 6, 2]) { const t = traced([{ mat: "leaf", geometry: shapes[k]![0].index ? shapes[k]![0].toNonIndexed() : shapes[k]![0] }], (_, _at, tint) => (tint[1] < 0.5 ? [0.09, 0.07, 0.05] : [0.045 * tint[0], 0.068 * tint[0], 0.02 * tint[0]])); this.traced.push(t && rays.place(t.structure, t.quant)); }
    this.meshes = shapes.map(([g, m, room]) => { const pair = this.material(m), mesh = new THREE.InstancedMesh(g, pair.rays, room); mesh.userData.pair = pair; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.count = 0; mesh.visible = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return mesh; });
  }
  /** Stand up what is near, a piece at a time. */
  step(eye: THREE.Vector3): void {
    if (eye.y > REACH) { if (this.shown !== "none") { this.shown = "none"; for (const m of this.meshes) m.visible = false; this.shade([]); } return; }
    const up = clamp((eye.y - 15) / 75, 0, 1), reach = REACH * (0.45 + 0.55 * up * up * (3 - 2 * up)), ci = Math.floor(eye.x / CHUNK), cj = Math.floor(eye.z / CHUNK), R = Math.ceil(REACH / CHUNK); let best = 1e9, next: [number, number] | null = null; const have: string[] = [];
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(clamp(eye.x, (ci + i) * CHUNK, (ci + i + 1) * CHUNK) - eye.x, clamp(eye.z, (cj + j) * CHUNK, (cj + j + 1) * CHUNK) - eye.z); if (d > reach) continue; const k = `${ci + i},${cj + j}`; if (this.chunks.has(k)) have.push(k); else if (d < best) { best = d; next = [ci + i, cj + j]; } }
    if (next) { const t = performance.now(), k = next.join(); this.chunks.set(k, this.grow(...next)); have.push(k); this.took = performance.now() - t; if (this.chunks.size > 260) for (const x of this.chunks.keys()) { if (!have.includes(x)) { this.chunks.delete(x); break; } } }
    // Filled again only when what is near has changed, and while it is still growing not at every step.
    const low = eye.y - Math.max(0, this.land.height(eye.x, eye.z)) < NEAR, now = `${ci},${cj},${have.length}${low ? `,${Math.round(eye.x / 24)},${Math.round(eye.z / 24)}` : ""}`; if (now === this.shown || (next && best > 300 && have.length % 6 && `${ci},${cj}` === this.at)) return; this.shown = now; this.at = `${ci},${cj}`;
    const close: number[][] = [[], []], casts: Instance[] = [], x0 = eye.x, z0 = eye.z, [trees, hedges] = this.town(); for (const p of [...trees, ...hedges]) p.wild = [];
    for (let m = 0; m < KINDS; m++) {
      const mesh = this.meshes[m]!, to = mesh.instanceMatrix.array as Float32Array; let o = 0; for (const k of have) {
        const a = this.chunks.get(k)![m]!; if (o + a.length > to.length) break; const [i, j] = k.split(",").map(Number) as [number, number], by = low && m < 3 && Math.hypot(clamp(x0, i * CHUNK, (i + 1) * CHUNK) - x0, clamp(z0, j * CHUNK, (j + 1) * CHUNK) - z0) < NEAR; if (!by) { to.set(a, o); o += a.length; continue; }
        for (let q = 0; q < a.length; q += 16) { const one = a.subarray(q, q + 16), here = Math.hypot(one[12]! - x0, one[14]! - z0) < NEAR && (m > 1 || close[m]!.length < NEARS * 16); if (here && this.stand(one, m, trees, hedges, casts)) continue; if (here && casts.length < 2000 && Math.max(Math.abs(one[12]!), Math.abs(one[14]!)) < 2030 && this.traced[m]) casts.push({ structure: this.traced[m]!, matrix: new THREE.Matrix4().fromArray(one) }); if (here && m < 2) close[m]!.push(...one); else { to.set(one, o); o += 16; } }
      } mesh.count = o / 16; mesh.visible = o > 0; mesh.instanceMatrix.needsUpdate = true;
    }
    for (const m of [0, 1]) { const mesh = this.meshes[KINDS + m]!; (mesh.instanceMatrix.array as Float32Array).set(close[m]!); mesh.count = close[m]!.length / 16; mesh.visible = mesh.count > 0; mesh.instanceMatrix.needsUpdate = true; } this.shade(casts); if (trees.length + hedges.length) this.changed();
  }
  /** One of the town's trees in the place of a crown, or a row of its hedges in the place of a bank of green. False if the town has none, or enough. */
  private stand(one: Float32Array, m: number, trees: Proto[], hedges: Proto[], casts: Instance[]): boolean {
    const from = m < 2 ? trees : hedges, own = die(Math.round(one[12]!), Math.round(one[14]!), 70), p = from[Math.floor(own * from.length)]; if (!p || p.wild.length > 640) return false; const q = p.quant, y = this.land.height(one[12]!, one[14]!), casting = Math.max(Math.abs(one[12]!), Math.abs(one[14]!)) < 2030 && casts.length < 2000;
    const put = (x: number, z: number, h: number, yaw: number, sx: number, sy: number, sz: number): void => { const at = new THREE.Vector3(x, h, z), M = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz)); p.wild.push({ m: M, p: at }); if (casting && p.placed) casts.push({ structure: p.placed, matrix: M }); };
    if (m < 2) { const s = Math.hypot(one[0]!, one[2]!), k = (s * 2.05) / Math.max(q.size[0]!, q.size[2]!), tall = one[5]! / s; put(one[12]!, one[14]!, y - 0.15, own * 40, k, k * tall, k); return true; }
    const sx = Math.hypot(one[0]!, one[2]!), sz = Math.hypot(one[8]!, one[10]!), yaw = Math.atan2(-one[2]!, one[0]!) + Math.PI / 2, n = 4, each = (11 * sz) / n, ax = one[8]! / sz, az = one[10]! / sz; for (let i = 0; i < n; i++) { const d = (i + 0.5 - n / 2) * each, x = one[12]! + ax * d, z = one[14]! + az * d; put(x, z, this.land.height(x, z) - 0.1, yaw + (i % 2 ? Math.PI : 0), (each * 1.12) / q.size[0]!, (one[5]! * 2.0 * (0.9 + 0.2 * die(Math.round(x), Math.round(z), 71))) / q.size[1]!, (2.3 * sx) / q.size[2]!); } return true;
  }
  /** What is near stands in the way of rays too, so that it throws a real shade. */
  private shade(list: Instance[]): void { if (!list.length && !this.inRays) return; this.inRays = list.length > 0; this.rays.setStatic("wayside", list.length ? list : null); }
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
