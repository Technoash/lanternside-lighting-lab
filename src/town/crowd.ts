// Passers-by. The two people up close cost what they cost: hair, cloth and skin worked out every frame. The rest of the street
// borrows them: at the start each of a few bodies walks on the spot once, out of sight, and what it did is kept as a run of
// still shapes, light enough to play back on thirty people at once, each with their own colours, pace and errands.
import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer";
import type { Viewer } from "../engine/viewer.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import { specOf } from "./materials.js";
import type { Library } from "./motion.js";
import { Moves } from "./motion.js";
import { load, Person, solid, type BodyHead, type HairHead } from "./person.js";
import type { Town } from "./town.js";
import { Walker, type Ground } from "./walker.js";
const FRAMES = 28, SHADES = 7, KINDS = ["skin", "top", "legs", "shoes", "hair"] as const;
type Kind = (typeof KINDS)[number];
interface Reel { frames: Record<Kind, THREE.BufferGeometry>[]; rays: Placed[]; seconds: number; speed: number }
interface Cast { sex: "f" | "m"; walk: Reel; stand: Reel }
const V = new THREE.Vector3(), M = new THREE.Matrix4(), nap = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
const LEVEL: Ground = { under: () => 0, ahead: () => null };
/** One body, thinned to a few thousand triangles, and how it moves. */
async function film(v: Viewer, town: Town, lib: Library, sex: "f" | "m", fit: string, groom: string): Promise<Cast> {
  await MeshoptSimplifier.ready; const f = await load<BodyHead>(`body-${sex}-${fit}`), h = f.head, rest = f.at(Float32Array as never, h.rest, 4) as Float32Array, nrm = new Int8Array((f.at(Uint32Array as never, [h.normal[0], h.normal[1] / 4], 4) as Uint32Array).buffer), bones = f.at(Uint8Array as never, h.bones, 1) as Uint8Array, share = new Uint8Array((f.at(Uint32Array as never, [h.weights[0], h.weights[1] / 4], 4) as Uint32Array).buffer);
  // Each piece of the body that shows from across a street, with fewer triangles and only the points they use.
  const pieces: { kind: Kind; from: number[]; index: number[]; tint: number[] }[] = KINDS.slice(0, 4).map((kind) => ({ kind, from: [], index: [], tint: [] }));
  for (const m of h.meshes) {
    const kind = m.name === "face" || m.name === "skin" ? 0 : m.name === "top" ? 1 : m.name === "jeans" || m.name === "skirt" ? 2 : m.name === "shoes" || m.name === "eye" ? 3 : -1; if (kind < 0) continue; const p = pieces[kind]!, I = f.at(Uint32Array as never, m.index, 4) as Uint32Array, T = f.at(Uint8Array as never, m.tint, 1) as Uint8Array, want = { face: 1300, skin: 1500, top: 1100, jeans: 1100, skirt: 900, shoes: 420, eye: 60 }[m.name as "face"] * 3;
    const pos = rest.slice(m.first * 3, (m.first + m.count) * 3), [thin] = MeshoptSimplifier.simplify(new Uint32Array(I), pos, 3, Math.min(want, I.length), 0.02, []); const at = new Map<number, number>(); for (const i of thin) { let k = at.get(i); if (k === undefined) { at.set(i, (k = p.from.length)); p.from.push(i + m.first); if (kind === 0) p.tint.push(T[i * 4]!, T[i * 4 + 1]!, T[i * 4 + 2]!, 255); else if (m.name === "eye") p.tint.push(120, 112, 108, 255); else p.tint.push(238, 238, 238, 255); } p.index.push(k); } await nap();
  }
  // Hair as ribbons along its guides, a little proud of the head.
  const g = await load<HairHead>(`hair-${sex}-${groom}`), S = g.head.strands, P = g.at(Float32Array as never, S.points, 4) as Float32Array, O = g.at(Float32Array as never, S.out, 4) as Float32Array, hp: number[] = [], hn: number[] = [], hi: number[] = [], hs = 3, wide = S.short ? 0.009 : 0.011;
  for (let q = 0; q < S.guides; q++) { let base = -1; for (let i = 0; i < S.segments; i += hs) { const k = q * S.segments + i, a = k * 3, b = Math.min((q + 1) * S.segments - 1, k + 1) * 3, o = k * 4, n = new THREE.Vector3(O[o]!, O[o + 1]!, O[o + 2]!).normalize(), t = new THREE.Vector3(P[b]! - P[a]!, P[b + 1]! - P[a + 1]!, P[b + 2]! - P[a + 2]!), s = t.cross(n).normalize().multiplyScalar(wide * (1 - 0.55 * (i / S.segments))); const at = hp.length / 3; hp.push(P[a]! - s.x + n.x * 0.002, P[a + 1]! - s.y + n.y * 0.002, P[a + 2]! - s.z + n.z * 0.002, P[a]! + s.x + n.x * 0.002, P[a + 1]! + s.y + n.y * 0.002, P[a + 2]! + s.z + n.z * 0.002); hn.push(n.x, n.y, n.z, n.x, n.y, n.z); if (base >= 0) hi.push(base, at, base + 1, base + 1, at, at + 1); base = at; } }
  const hairTint = new Uint8Array((hp.length / 3) * 4); for (let i = 0; i < hairTint.length; i += 4) { const s = 150 + ((Math.floor(i / 56) * 7919) % 90); hairTint[i] = hairTint[i + 1] = hairTint[i + 2] = s; hairTint[i + 3] = 255; }
  const tints = pieces.map((p) => new THREE.BufferAttribute(new Uint8Array(p.tint), 4, true)), indexes = pieces.map((p) => new THREE.BufferAttribute(new Uint16Array(p.index), 1)), hairT = new THREE.BufferAttribute(hairTint, 4, true), hairI = new THREE.BufferAttribute(new Uint16Array(hi), 1), ball = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 1.25);
  const actor = new Person(sex === "m" ? 1 : 0, sex, town, v.rays, lib, LEVEL); actor.body = f; actor.walker = new Walker(new Moves(lib, h.skeleton, [h.sole[0]![1]!, h.sole[1]![1]!], sex), LEVEL, actor.who);
  const reel = async (speed: number): Promise<Reel> => {
    // Settle into it, then keep a run and find where it comes round to itself again.
    actor.place(new THREE.Vector3(), 0); const dt = 1 / 30, w = actor.walker, shots: THREE.Matrix4[][] = [], where: THREE.Vector3[] = [], turn: number[] = []; for (let i = 0; i < 290; i++) { w.want.set(0, 0, speed); actor.step(dt, { x: 0, y: 0 }); if (i < 130) continue; const home = M.makeRotationY(w.yaw).setPosition(w.at).clone().invert(); shots.push(actor.bones.map((b) => home.clone().multiply(b))); where.push(w.at.clone()); turn.push(w.yaw); }
    const apart = (a: number, b: number): number => { let d = 0; for (let k = 0; k < shots[0]!.length; k++) { const x = shots[a]![k]!.elements, y = shots[b]![k]!.elements; for (let e = 0; e < 11; e++) d += (x[e]! - y[e]!) ** 2; } return d; }; let best = 1e9, a0 = 0, b0 = 30; if (speed) for (let a = 0; a < 70; a++) for (let b = a + 24; b < Math.min(shots.length, a + 44); b++) { const d = apart(a, b) + (a + 1 < shots.length && b + 1 < shots.length ? apart(a + 1, b + 1) : 9); if (d < best) { best = d; a0 = a; b0 = b; } } else { a0 = 10; b0 = 150; }
    const long = b0 - a0, frames: Reel["frames"] = [], solids: ReturnType<typeof solid>[] = [];
    for (let n = 0; n < FRAMES; n++) {
      // Standing goes there and back again; walking goes round, its last steps melting into its first.
      const u = speed ? n / FRAMES : 1 - Math.abs(1 - (2 * n) / FRAMES), t = a0 + u * long, i = Math.floor(t), q = t - i, melt = speed ? Math.max(0, (u - 0.75) / 0.25) : 0, mix = (k: number, e: number): number => { const s = (z: number): number => shots[Math.min(shots.length - 1, Math.max(0, z))]![k]!.elements[e]!; const here = s(i) * (1 - q) + s(i + 1) * q; if (!melt || i - long < 0) return here; return here * (1 - melt) + (s(i - long) * (1 - q) + s(i - long + 1) * q) * melt; };
      const B = shots[0]!.map((_, k) => Float32Array.from({ length: 16 }, (__, e) => mix(k, e))), frame = {} as Reel["frames"][number], all: number[] = [], allI: number[] = [], whose: number[] = [];
      const put = (kind: Kind, count: number, point: (i: number) => [number[], number, number, number, number, number, number], tint: THREE.BufferAttribute, index: THREE.BufferAttribute): void => {
        const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), v0 = all.length / 3; for (let j = 0; j < count; j++) { const [bw, x, y, z, nx, ny, nz] = point(j); let X = 0, Y = 0, Z = 0, NX = 0, NY = 0, NZ = 0; for (let k = 0; k < 8; k += 2) { const w_ = bw[k + 1]!; if (!w_) continue; const m = B[bw[k]!]!; X += w_ * (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!); Y += w_ * (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!); Z += w_ * (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!); NX += w_ * (m[0]! * nx + m[4]! * ny + m[8]! * nz); NY += w_ * (m[1]! * nx + m[5]! * ny + m[9]! * nz); NZ += w_ * (m[2]! * nx + m[6]! * ny + m[10]! * nz); } const l = Math.hypot(NX, NY, NZ) || 1; pos.set([X, Y, Z], j * 3); nor.set([(NX / l) * 127, (NY / l) * 127, (NZ / l) * 127, 0], j * 4); all.push(X, Y, Z); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); geo.setAttribute("tint", tint); geo.setIndex(index); geo.boundingSphere = ball; frame[kind] = geo; for (const j of index.array) allI.push(j + v0); for (let j = 0; j < index.count / 3; j++) whose.push(KINDS.indexOf(kind));
      };
      pieces.forEach((p, k) => put(p.kind, p.from.length, (j) => { const o = p.from[j]!; let sum = 0; for (let b = 0; b < 4; b++) sum += share[o * 4 + b]!; return [[0, 1, 2, 3].flatMap((b) => [bones[o * 4 + b]!, share[o * 4 + b]! / (sum || 1)]), rest[o * 3]!, rest[o * 3 + 1]!, rest[o * 3 + 2]!, nrm[o * 4]!, nrm[o * 4 + 1]!, nrm[o * 4 + 2]!]; }, tints[k]!, indexes[k]!));
      put("hair", hp.length / 3, (j) => [[4, 1, 0, 0, 0, 0, 0, 0], hp[j * 3]!, hp[j * 3 + 1]!, hp[j * 3 + 2]!, hn[j * 3]!, hn[j * 3 + 1]!, hn[j * 3 + 2]!], hairT, hairI); frames.push(frame);
      if (n % (FRAMES / SHADES) === 0 && (speed || n === 0)) { const c: [number, number, number][] = [[0.45, 0.27, 0.19], [0.25, 0.25, 0.27], [0.10, 0.12, 0.17], [0.2, 0.2, 0.2], [0.07, 0.045, 0.03]]; solids.push(solid(new Float32Array(all), new Uint32Array(allI), (t3) => c[whose[t3 / 3]!]!, 0)); } if (n % 3 === 2) await nap();
    }
    return { frames, rays: v.rays.placeAll(solids) ?? [], seconds: speed ? long / 30 : 9, speed: speed ? where[b0]!.distanceTo(where[a0]!) / (long / 30) : 0 };
  };
  return { sex, walk: await reel(sex === "f" ? 1.25 : 1.35), stand: await reel(0) };
}
/** Where people walk: a line of places along each side of each street, felt out on the pavement when the street has come. */
interface Step { x: number; z: number; h: number; y: number; seen: boolean }
class Ways {
  readonly lines: Step[][] = []; private i = 0; private j = 0;
  constructor(roads: number[][][], private readonly props: Map<string, [number, number][]>) {
    for (const l of roads) { const pts: [number, number, number][] = []; let left = 0; for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (d < 0.01) continue; for (; left < d; left += 2.5) pts.push([a[0]! + ((b[0]! - a[0]!) * left) / d, a[1]! + ((b[1]! - a[1]!) * left) / d, Math.atan2(-(b[0]! - a[0]!), -(b[1]! - a[1]!))]); left -= d; } if (pts.length > 6) for (const s of [0, Math.PI]) this.lines.push(pts.map(([x, z, h]) => ({ x, z, h: h + s, y: NaN, seen: false }))); }
  }
  private near(x: number, z: number): number { let best = 9; for (const q of this.props.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) best = Math.min(best, Math.hypot(q[0] - x, q[1] - z)); return best; }
  private feel(town: Town, s: Step): void {
    const f = [-Math.sin(s.h), -Math.cos(s.h)] as const, ox = f[1], oz = -f[0], down = (b: number, from = 60): number | null => { const h = town.cast(V.set(s.x + ox * b, from, s.z + oz * b), DOWN, 90); return h ? from - h.distance : null; }; const mid = down(0.4); if (mid === null) return; s.seen = true; // The road falls to its gutter; past that, wherever the ground has come up by a kerb's height, stepped or sloped, is pavement.
    let last = mid, low = mid, kerb = 0; for (let b = 1.6; b < 9.5; b += 0.15) { const y = down(b, mid + 1.6); if (y === null) return; if (Math.abs(y - last) > 0.3) { if (b < 3) return; continue; } low = Math.min(low, y); last = y; if (y - low > 0.055) { kerb = b; break; } } if (!kerb) return;
    const wall = town.cast(V.set(s.x + ox * (kerb + 0.15), last + 1, s.z + oz * (kerb + 0.15)), SIDE.set(ox, 0, oz), 5)?.distance ?? 5; let best = -1, at = 0, y = 0; for (let b = kerb + 0.55; b < kerb + Math.min(3.2, wall - 0.35); b += 0.3) { const g = down(b, last + 1.7); if (g === null || Math.abs(g - last) > 0.22) continue; const c = Math.min(1.1, this.near(s.x + ox * b, s.z + oz * b)) - Math.abs(b - kerb - 1.35) * 0.12; if (c > best) { best = c; at = b; y = g; } } if (best < 0.45) return; s.x += ox * at; s.z += oz * at; s.y = y;
  }
  step(eye: THREE.Vector3, town: Town): void { for (let k = 0, n = 0; k < 220 && n < 5; k++) { const l = this.lines[this.i]; if (!l) return; const s = l[this.j]; if (s && !s.seen && Math.hypot(s.x - eye.x, s.z - eye.z) < 120) { this.feel(town, s); n++; } if (++this.j >= l.length) { this.j = 0; this.i = (this.i + 1) % this.lines.length; } } }
}
const DOWN = new THREE.Vector3(0, -1, 0), SIDE = new THREE.Vector3();
interface Passer { root: THREE.Group; prev: THREE.IUniform<THREE.Matrix4>; meshes: Record<Kind, THREE.Mesh>; cast: Cast; line: Step[]; at: number; way: 1 | -1; t: number; pace: number; yaw: number; side: number; wait: number; stood: number; live: boolean }
const CLOTH = [[0.62, 0.60, 0.56], [0.55, 0.56, 0.58], [0.20, 0.20, 0.21], [0.03, 0.03, 0.035], [0.08, 0.12, 0.22], [0.32, 0.06, 0.05], [0.10, 0.18, 0.13], [0.42, 0.33, 0.20], [0.24, 0.26, 0.28], [0.50, 0.36, 0.38], [0.16, 0.30, 0.40], [0.40, 0.30, 0.09]], LEGS = [[0.05, 0.08, 0.15], [0.10, 0.15, 0.25], [0.03, 0.03, 0.035], [0.28, 0.24, 0.17], [0.17, 0.18, 0.19], [0.21, 0.28, 0.38]], HAIR = [[0.05, 0.03, 0.02], [0.012, 0.010, 0.010], [0.16, 0.085, 0.04], [0.33, 0.21, 0.10], [0.25, 0.24, 0.23]], TONE = [[1, 1, 1], [0.80, 0.72, 0.66], [0.52, 0.42, 0.36], [0.33, 0.25, 0.21], [0.92, 0.84, 0.74]], SHOES = [[0.6, 0.6, 0.58], [0.03, 0.03, 0.03], [0.15, 0.08, 0.05]];
export class Crowd {
  readonly root = new THREE.Group(); private readonly people: Passer[] = []; private casts: Cast[] = []; private readonly ways: Ways; private seed = 11; on = true;
  constructor(private readonly v: Viewer, private readonly town: Town, roads: number[][][]) {
    this.root.matrixAutoUpdate = false; const props = new Map<string, [number, number][]>(); for (const p of town.manifest.protos) for (const [x, , z] of p.at) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = `${Math.floor(x! / 4) + i},${Math.floor(z! / 4) + j}`; (props.get(k) ?? props.set(k, []).get(k)!).push([x!, z!]); } this.ways = new Ways(roads, props);
  }
  private random(): number { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647; }
  /** Film the bodies, then cast the street from them. Takes a few seconds, between frames. */
  async fill(lib: Library, count: number): Promise<void> {
    for (const [sex, fit, groom] of [["m", "tee", "crop"], ["f", "tank", "bun"], ["m", "shirt", "sidepart"], ["f", "shorts", "bob"]] as const) { this.casts.push(await film(this.v, this.town, lib, sex, fit, groom)); while (this.people.length < (count * this.casts.length) / 4) this.add(this.casts[this.casts.length - 1]!); }
  }
  private add(cast: Cast): void {
    const root = new THREE.Group(), prev = { value: new THREE.Matrix4() }, pick = (l: number[][]): number[] => l[Math.floor(this.random() * l.length)]!, colours: Record<Kind, number[]> = { skin: pick(TONE), top: pick(CLOTH), legs: pick(LEGS), shoes: pick(SHOES), hair: pick(HAIR) }, mats = { skin: "person.skin", top: "crowd.cloth", legs: "crowd.cloth", shoes: "crowd.shoe", hair: "crowd.hair" } as const, meshes = {} as Passer["meshes"]; root.matrixAutoUpdate = false; root.visible = false;
    for (const k of KINDS) { const s = specOf(mats[k]), m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...(colours[k] as [number, number, number])), roughness: s.roughness, side: s.both ? THREE.DoubleSide : THREE.FrontSide }); patchSurface(m, s, null, this.v.surface); patchGbuffer(m, this.v.surface, prev); const mesh = (meshes[k] = new THREE.Mesh(cast.walk.frames[0]![k], m)); mesh.matrixAutoUpdate = false; root.add(mesh); }
    const size = 0.95 + this.random() * 0.09; root.scale.setScalar(size); this.root.add(root); this.people.push({ root, prev, meshes, cast, line: [], at: 0, way: 1, t: this.random() * 9, pace: 0.9 + this.random() * 0.22, yaw: 0, side: (this.random() - 0.5) * 0.7, wait: 0, stood: 0, live: false });
  }
  /** Set somebody down somewhere out of the way of the camera's eye, or anywhere at the start. */
  private enter(p: Passer, eye: THREE.Vector3, look: THREE.Vector3, any: boolean): void {
    // Of a few places they might come from, the one nearest where you are looking.
    let best = 1e9, line: Step[] | null = null, at = 0; for (let tries = 0, n = 0; tries < 60 && n < 5; tries++) { const l = this.ways.lines[Math.floor(this.random() * this.ways.lines.length)]; if (!l) return; const i = Math.floor(this.random() * (l.length - 2)) + 1, s = l[i]!; if (Number.isNaN(s.y) || Number.isNaN(l[i + 1]!.y)) continue; const dx = s.x - eye.x, dz = s.z - eye.z, d = Math.hypot(dx, dz); if (d < 5 || d > 105) continue; if (!any && d < 55 && (dx * look.x + dz * look.z) / d > 0.4) continue; n++; const far = Math.hypot(dx - look.x * 28, dz - look.z * 28); if (far < best) { best = far; line = l; at = i; } }
    if (!line) return; p.line = line; p.at = at; p.way = this.random() < 0.5 ? 1 : -1; p.live = true; p.wait = this.random() < 0.16 ? 6 + this.random() * 20 : 0; p.yaw = this.heading(p); this.pose(p, 0); p.prev.value.copy(p.root.matrixWorld);
  }
  private heading(p: Passer): number { const s = p.line[Math.floor(p.at)]!, n = p.line[Math.floor(p.at) + 1] ?? s; return Math.atan2((n.x - s.x) * p.way, (n.z - s.z) * p.way); }
  private pose(p: Passer, dt: number): void {
    const i = Math.floor(p.at), u = p.at - i, a = p.line[i]!, b = p.line[i + 1] ?? a, to = this.heading(p) + (p.stood > 0.5 ? 0.9 * Math.sign(p.side) : 0); let d = to - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); p.yaw += d * (dt ? 1 - Math.exp(-5 * dt) : 1); const ox = Math.cos(to) * p.side, oz = -Math.sin(to) * p.side, k = p.stood > 0.5 ? p.cast.stand : p.cast.walk; p.t += dt * (p.stood > 0.5 ? 1 : p.pace); const f = Math.floor(((p.t / k.seconds) % 1) * FRAMES), frame = k.frames[f]!; for (const n of KINDS) p.meshes[n].geometry = frame[n];
    p.root.position.set(a.x + (b.x - a.x) * u + ox, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u + oz); p.root.rotation.y = p.yaw; p.root.updateMatrix(); p.root.matrixWorld.copy(p.root.matrix); for (const m of p.root.children) m.matrixWorld.copy(p.root.matrix);
  }
  /** `near`: people and cars to step round or wait for. */
  step(dt: number, eye: THREE.Vector3, look: THREE.Vector3, near: THREE.Vector3[], first: boolean): void {
    this.root.visible = this.on; if (!this.on || !this.casts.length) return; this.ways.step(eye, this.town);
    for (const p of this.people) {
      const was = p.live; if (p.live && p.root.position.distanceTo(eye) > 125) p.live = false; if (!p.live) { this.enter(p, eye, look, first || !was); p.root.visible = p.live; if (!p.live) continue; } p.root.visible = true; p.prev.value.copy(p.root.matrixWorld); if (dt <= 0) continue;
      p.wait -= dt; p.stood += ((p.wait > 0 ? 1 : 0) - p.stood) * (1 - Math.exp(-6 * dt)); if (p.wait < -40 && this.random() < dt * 0.02) p.wait = 5 + this.random() * 14; if (p.stood > 0.5) { this.pose(p, dt); continue; }
      // Round whoever is in the way; the slower of two going the same way is passed.
      const h = this.heading(p), fx = Math.sin(h), fz = Math.cos(h), q = p.root.position; let push = 0; const see = (x: number, z: number, r: number): void => { const dx = x - q.x, dz = z - q.z, on = dx * fx + dz * fz, off = dx * fz - dz * fx; if (on > -0.3 && on < 2.6 && Math.abs(off) < r) push += (off > 0 ? -1 : 1) * (r - Math.abs(off)); }; for (const o of this.people) if (o !== p && o.live) see(o.root.position.x, o.root.position.z, 0.75); for (const o of near) see(o.x, o.z, 0.8); p.side += (THREE.MathUtils.clamp(p.side + push, -0.75, 0.75) - p.side) * (1 - Math.exp(-3 * dt));
      const i = Math.floor(p.at), a = p.line[i]!, b = p.line[i + 1] ?? a, long = Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z)); p.at += (p.way * p.cast.walk.speed * p.pace * p.root.scale.x * dt) / long; const j = Math.floor(p.at), s = p.line[j], n = p.line[j + 1], gap = !s || !n || Number.isNaN(s.y) || Number.isNaN(n.y) || Math.abs(s.y - n.y) > 0.5 || Math.hypot(s.x - n.x, s.z - n.z) > 4.5; if (gap) { p.way = p.way > 0 ? -1 : 1; p.at = i + (p.way > 0 ? 0.02 : 0.98); } this.pose(p, dt);
    }
  }
  /** What the rays should know of them: the nearest, in the shape of this moment. */
  instances(eye: THREE.Vector3, most: number): Instance[] { if (!this.on) return []; return this.people.filter((p) => p.live && p.root.position.distanceTo(eye) < 70).sort((a, b) => a.root.position.distanceTo(eye) - b.root.position.distanceTo(eye)).slice(0, most).flatMap((p) => { const k = p.stood > 0.5 ? p.cast.stand : p.cast.walk, r = k.rays[Math.floor(((p.t / k.seconds) % 1) * k.rays.length)]; return r ? [{ structure: r, matrix: p.root.matrixWorld }] : []; }); }
  get live(): number { return this.people.filter((p) => p.live).length; }
}
