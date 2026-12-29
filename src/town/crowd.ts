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
import { Solids } from "./solids.js";
import type { Block, Body, Town } from "./town.js";
import { Walker, type Ground } from "./walker.js";
const FRAMES = 28, SHADES = 7, KINDS = ["skin", "top", "legs", "shoes", "hair"] as const;
type Kind = (typeof KINDS)[number];
interface Reel { frames: Record<Kind, THREE.BufferGeometry>[]; rays: Placed[]; /** Where the left hand is in each frame. */ hand: THREE.Vector3[]; seconds: number; speed: number; /** When in it the feet pass each other: a walk can stop or start there. */ close: number[] }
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
    const long = b0 - a0, frames: Reel["frames"] = [], hand: Reel["hand"] = [], [elbow, wrist] = [7, 8].map((i) => new THREE.Vector3(...h.skeleton[i]!.at)) as [THREE.Vector3, THREE.Vector3], palm = wrist.clone().lerp(elbow, -0.3), solids: ReturnType<typeof solid>[] = [];
    for (let n = 0; n < FRAMES; n++) {
      // Standing goes there and back again; walking goes round, its last steps melting into its first.
      const u = speed ? n / FRAMES : 1 - Math.abs(1 - (2 * n) / FRAMES), t = a0 + u * long, i = Math.floor(t), q = t - i, melt = speed ? Math.max(0, (u - 0.75) / 0.25) : 0, mix = (k: number, e: number): number => { const s = (z: number): number => shots[Math.min(shots.length - 1, Math.max(0, z))]![k]!.elements[e]!; const here = s(i) * (1 - q) + s(i + 1) * q; if (!melt || i - long < 0) return here; return here * (1 - melt) + (s(i - long) * (1 - q) + s(i - long + 1) * q) * melt; };
      const B = shots[0]!.map((_, k) => Float32Array.from({ length: 16 }, (__, e) => mix(k, e))), _h = hand.push(palm.clone().applyMatrix4(M.fromArray(B[8]!))), frame = {} as Reel["frames"][number], all: number[] = [], allI: number[] = [], whose: number[] = [];
      const put = (kind: Kind, count: number, point: (i: number) => [number[], number, number, number, number, number, number], tint: THREE.BufferAttribute, index: THREE.BufferAttribute): void => {
        const pos = new Float32Array(count * 3), nor = new Int8Array(count * 4), v0 = all.length / 3; for (let j = 0; j < count; j++) { const [bw, x, y, z, nx, ny, nz] = point(j); let X = 0, Y = 0, Z = 0, NX = 0, NY = 0, NZ = 0; for (let k = 0; k < 8; k += 2) { const w_ = bw[k + 1]!; if (!w_) continue; const m = B[bw[k]!]!; X += w_ * (m[0]! * x + m[4]! * y + m[8]! * z + m[12]!); Y += w_ * (m[1]! * x + m[5]! * y + m[9]! * z + m[13]!); Z += w_ * (m[2]! * x + m[6]! * y + m[10]! * z + m[14]!); NX += w_ * (m[0]! * nx + m[4]! * ny + m[8]! * nz); NY += w_ * (m[1]! * nx + m[5]! * ny + m[9]! * nz); NZ += w_ * (m[2]! * nx + m[6]! * ny + m[10]! * nz); } const l = Math.hypot(NX, NY, NZ) || 1; pos.set([X, Y, Z], j * 3); nor.set([(NX / l) * 127, (NY / l) * 127, (NZ / l) * 127, 0], j * 4); all.push(X, Y, Z); }
        const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); geo.setAttribute("tint", tint); geo.setIndex(index); geo.boundingSphere = ball; frame[kind] = geo; for (const j of index.array) allI.push(j + v0); for (let j = 0; j < index.count / 3; j++) whose.push(KINDS.indexOf(kind));
      };
      pieces.forEach((p, k) => put(p.kind, p.from.length, (j) => { const o = p.from[j]!; let sum = 0; for (let b = 0; b < 4; b++) sum += share[o * 4 + b]!; return [[0, 1, 2, 3].flatMap((b) => [bones[o * 4 + b]!, share[o * 4 + b]! / (sum || 1)]), rest[o * 3]!, rest[o * 3 + 1]!, rest[o * 3 + 2]!, nrm[o * 4]!, nrm[o * 4 + 1]!, nrm[o * 4 + 2]!]; }, tints[k]!, indexes[k]!));
      put("hair", hp.length / 3, (j) => [[4, 1, 0, 0, 0, 0, 0, 0], hp[j * 3]!, hp[j * 3 + 1]!, hp[j * 3 + 2]!, hn[j * 3]!, hn[j * 3 + 1]!, hn[j * 3 + 2]!], hairT, hairI); frames.push(frame);
      if (n % (FRAMES / SHADES) === 0 && (speed || n === 0)) { const c: [number, number, number][] = [[0.45, 0.27, 0.19], [0.25, 0.25, 0.27], [0.10, 0.12, 0.17], [0.2, 0.2, 0.2], [0.07, 0.045, 0.03]]; solids.push(solid(new Float32Array(all), new Uint32Array(allI), (t3) => c[whose[t3 / 3]!]!, 0)); } if (n % 3 === 2) await nap();
    }
    const apartFeet = (n: number): number => { const s = shots[Math.min(shots.length - 1, Math.round(a0 + (n / FRAMES) * long))]!; return Math.hypot(s[15]!.elements[12]! - s[18]!.elements[12]!, s[15]!.elements[14]! - s[18]!.elements[14]!); }, close = [0, FRAMES / 2].map((n0) => { let at = n0; for (let n = n0; n < n0 + FRAMES / 2; n++) if (apartFeet(n) < apartFeet(at)) at = n; return at / FRAMES; });
    return { close, frames, hand, rays: v.rays.placeAll(solids) ?? [], seconds: speed ? long / 30 : 9, speed: speed ? where[b0]!.distanceTo(where[a0]!) / (long / 30) : 0 };
  };
  return { sex, walk: await reel(sex === "f" ? 1.25 : 1.35), stand: await reel(0) };
}
/** Where people can walk: along each side of each street, how far out from the middle of the road the pavement is clear,
 *  two metres at a time, felt out when the street has come. Walls, windows and furniture have been taken off already, with
 *  room for a pair of shoulders, so whoever keeps inside it is in nothing. */
interface Spot { x: number; z: number; /** Out from the road. */ ox: number; oz: number; tries: number; done: boolean; kerb: number; /** Heights, every ROW out from `from`. */ from: number; y: Float32Array | null; wall: number }
interface Span { lo: number; hi: number }
interface Street { spots: Spot[]; /** Between one spot and the next; undefined is not looked at yet, null is no way through. */ spans: (Span | null | undefined)[]; /** Which way along it has the wall on the left. */ left: 1 | -1 }
const ROW = 0.2, BODY = 0.3, GAP = 2;
class Ways {
  readonly lines: Street[] = []; private i = 0; private j = 0;
  constructor(roads: number[][][]) {
    for (const l of roads) { const pts: [number, number, number][] = []; let left = 0; for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (d < 0.01) continue; for (; left < d; left += GAP) pts.push([a[0]! + ((b[0]! - a[0]!) * left) / d, a[1]! + ((b[1]! - a[1]!) * left) / d, Math.atan2(-(b[0]! - a[0]!), -(b[1]! - a[1]!))]); left -= d; }
      if (pts.length > 7) for (const s of [1, -1] as const) this.lines.push({ left: s, spans: [], spots: pts.map(([x, z], i) => { /* Square to the bend, not to either side of it. */ const p = pts[Math.max(0, i - 1)]!, n = pts[Math.min(pts.length - 1, i + 1)]!, q = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1; return { x, z, ox: (s * (n[1] - p[1])) / q, oz: (-s * (n[0] - p[0])) / q, tries: 0, done: false, kerb: 0, from: 0, y: null, wall: 0 }; }) }); }
  }
  static height(s: Spot, b: number): number { const y = s.y!, k = Math.max(0, Math.min(y.length - 1.001, (b - s.from) / ROW)), i = Math.floor(k); return y[i]! + (y[i + 1]! - y[i]!) * (k - i); }
  /** The kerb, the ground past it, and the first wall. */
  private feel(town: Town, s: Spot, hint: number): void {
    const down = (b: number, from: number): number | null => { const h = town.cast(V.set(s.x + s.ox * b, from, s.z + s.oz * b), DOWN, 90); return h ? from - h.distance : null; }, mid = down(0.4, 60); if (mid === null) { s.done = ++s.tries > 3; return; } s.done = true;
    // The road falls to its gutter; past that, wherever the ground has come up by a kerb's height, stepped or sloped, is pavement. Next door's kerb says where to begin.
    let kerb = 0, last = mid; const scan = (start: number, end: number): void => { let low = mid; for (let b = start; b < end; b += 0.15) { const y = down(b, mid + 1.6); if (y === null) return; if (Math.abs(y - last) > 0.3) { if (b < 3) return; continue; } low = Math.min(low, y); last = y; if (y - low > 0.055) { kerb = b; return; } } };
    if (hint) scan(hint - 0.75, hint + 0.8); if (!kerb) { last = mid; scan(1.6, 9.5); } if (!kerb) return; s.kerb = kerb;
    let wall = 4; for (const up of [0.45, 1.25]) wall = Math.min(wall, town.wall(V.set(s.x + s.ox * (kerb + 0.1), last + up, s.z + s.oz * (kerb + 0.1)), SIDE.set(s.ox, 0, s.oz), 4) ?? 4); s.wall = kerb + 0.1 + wall; s.from = Math.floor(kerb / ROW) * ROW; const n = Math.min(20, Math.ceil((s.wall - s.from) / ROW) + 1), y = new Float32Array(n + 1).fill(NaN); let was = last;
    for (let k = 0; k <= n; k += 2) { const b = Math.max(kerb + 0.05, s.from + k * ROW), g = b > s.wall - 0.05 ? null : down(b, was + 1.7); if (g !== null && Math.abs(g - was) < 0.24) y[k] = was = g; } for (let k = 1; k < n; k += 2) y[k] = (y[k - 1]! + y[k + 1]!) / 2; for (let k = n; k >= 0 && Number.isNaN(y[k]!); k--) y[k] = was; s.y = y;
  }
  /** Which part of the pavement is clear from one spot to the next. */
  private between(town: Town, a: Spot, b: Spot, before: Span | null | undefined): Span | null {
    if (!a.y || !b.y || Math.abs(a.kerb - b.kerb) > 1.2) return null; const lo = Math.max(a.kerb, b.kerb) + 0.35, hi = Math.min(a.wall - BODY - 0.04, b.wall - BODY - 0.04, lo + 3.2); if (hi < lo) return null; const n = Math.floor((hi - lo) / ROW) + 1, hit: boolean[] = [], shut: boolean[] = [];
    const things = town.solids.near((a.x + b.x) / 2 + a.ox * (lo + 1.5), (a.z + b.z) / 2 + a.oz * (lo + 1.5), 3.4).slice();
    // One row past the last as well: something that begins there still has elbows in it.
    for (let k = 0; k <= n + 1; k++) { const o = lo + k * ROW, x = a.x + a.ox * o, z = a.z + a.oz * o, y = Ways.height(a, o), dx = b.x + b.ox * o - x, dz = b.z + b.oz * o - z, y2 = Ways.height(b, o), l = Math.hypot(dx, dz); let bad = !(Math.abs(y2 - y) < 0.4) || l < 0.3; const rise = (y2 - y) / l; if (!bad) { /* Is there anything at all in this row, from the shins to the head, and a little past both its ends? */ E1.set(dx / l, rise, dz / l).normalize(); E3.set(-dz / l, 0, dx / l); E2.crossVectors(E3, E1); bad = town.filled(M.makeBasis(E1, E2, E3).setPosition(x + dx / 2 + E2.x * 0.95, (y + y2) / 2 + 0.95, z + dz / 2 + E2.z * 0.95), HALF.set(l / 2 + 0.25, 0.62, ROW / 2)); } hit.push(bad); let close = bad; for (const q of things) { if (close) break; if (q.top < y + 0.15 || q.y > y + 1.6) continue; for (let t = 0; t <= 1.001 && !close; t += 0.1) close = Solids.gap(q, x + dx * t, z + dz * t) < BODY; } shut.push(close); }
    { let best: Span | null = null, most = 0.05; for (let k = 0; k < n; k++) { const open = (j: number): boolean => { if (j < 0 || j >= n || shut[j]) return false; return !hit[j] && !hit[j - 1] && !hit[j + 1]; }; if (!open(k)) continue; let e = k; while (open(e + 1)) e++; const s = { lo: lo + k * ROW, hi: lo + e * ROW }, score = Math.min(1.6, s.hi - s.lo) + 0.2 - (s.lo - lo) * 0.25 + (before && Math.min(before.hi, s.hi) >= Math.max(before.lo, s.lo) ? 0.8 : 0); if (score > most) { most = score; best = s; } k = e; } return best; }
  }
  /** Can you get from one stretch into the next? */
  joined(l: Street, i: number, j: number): boolean { const a = l.spans[i], b = l.spans[j]; return Boolean(a && b && Math.min(a.hi, b.hi) - Math.max(a.lo, b.lo) >= -1e-6); }
  /** The same place on another street's pavement, with a walk in it: how people get round a corner. */
  corner(from: Street, x: number, z: number, pick: () => number): { line: Street; along: number; out: number; way: 1 | -1 } | null {
    let best: ReturnType<Ways["corner"]> = null, most = 3; for (const l of this.lines) { if (l === from) continue; for (let i = 0; i < l.spans.length; i++) {
      const span = l.spans[i], a = l.spots[i]!; if (!span || Math.abs(a.x - x) + Math.abs(a.z - z) > 14) continue; const b = l.spots[i + 1]!; let u = 0.5, o = span.lo; for (let n = 0; n < 5; n++) { const ox = a.ox + (b.ox - a.ox) * u, oz = a.oz + (b.oz - a.oz) * u; o = ((x - a.x - (b.x - a.x) * u) * ox + (z - a.z - (b.z - a.z) * u) * oz) / (ox * ox + oz * oz); const px = a.x + a.ox * o, pz = a.z + a.oz * o, dx = b.x + b.ox * o - px, dz = b.z + b.oz * o - pz; u = ((x - px) * dx + (z - pz) * dz) / (dx * dx + dz * dz || 1); }
      if (u < 0 || u >= 1 || o < span.lo || o > span.hi) continue; for (const way of [1, -1] as const) { let long = 0; for (let j = i; long < 12 && this.joined(l, j, j + way); j += way) long++; const s = long + pick() * 6; if (long > 3 && s > most) { most = s; best = { line: l, along: i + u, out: o, way }; } } } } return best;
  }
  /** Look at one spot, and at the ways from it to its neighbours. Says whether there was anything to do. */
  private look(town: Town, l: Street, j: number): boolean {
    const s = l.spots[j]!; let did = false; if (!s.done) { if (!town.here(s.x, s.z) || !town.here(s.x + s.ox * 7, s.z + s.oz * 7)) return false; this.feel(town, s, l.spots[j - 1]?.kerb || l.spots[j + 1]?.kerb || 0); did = true; }
    for (const k of [j - 1, j]) if (s.done && l.spots[k]?.done && l.spots[k + 1]?.done && l.spans[k] === undefined) { l.spans[k] = this.between(town, l.spots[k]!, l.spots[k + 1]!, l.spans[k - 1] ?? l.spans[k + 1]); did ||= l.spans[k] !== null; } return did;
  }
  private readonly from = new THREE.Vector3(1e9, 0, 0); private queue: [Street, number, number][] = []; private since = 0;
  /** Enough is known round here for people to be put out on every side of it, and not all on the first pavement found. */ ready = false;
  /** Somewhere new, the nearest first and a good few each frame; after that one now and then, as the eye moves on. */
  step(eye: THREE.Vector3, town: Town): void {
    if (this.from.distanceTo(eye) > 60) { this.ready = false; this.since = 0; this.queue = this.lines.flatMap((l) => l.spots.flatMap((s, j): [Street, number, number][] => { const d = Math.hypot(s.x - eye.x, s.z - eye.z); return d < 80 ? [[l, j, d]] : []; })).sort((a, b) => a[2] - b[2]); this.from.copy(eye); }
    if (!this.ready) { this.since++; let n = 0; for (const q of this.queue) if (n < 4 && this.look(town, q[0], q[1])) n++; if (!n && (this.since > 400 || this.queue.every((q) => q[0].spots[q[1]]!.done))) { this.ready = true; this.queue = []; } return; }
    if (this.from.distanceTo(eye) > 20) this.from.copy(eye); for (let k = 0; k < 200; k++) { const l = this.lines[this.i]; if (!l) return; const j = this.j, s = l.spots[j]!; if (++this.j >= l.spots.length) { this.j = 0; this.i = (this.i + 1) % this.lines.length; } if (Math.hypot(s.x - eye.x, s.z - eye.z) < 125 && this.look(town, l, j)) return; }
  }
}
const TIP = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0), SIDE = new THREE.Vector3(), E1 = new THREE.Vector3(), E2 = new THREE.Vector3(), E3 = new THREE.Vector3(), HALF = new THREE.Vector3(), wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), clamp = THREE.MathUtils.clamp;
/** Somebody to be stepped round, whoever they are. */
export interface Folk { at: THREE.Vector3; vel: THREE.Vector3 }
interface Passer extends Folk {
  root: THREE.Group; prev: THREE.IUniform<THREE.Matrix4>; meshes: Record<Kind, THREE.Mesh>; cast: Cast; line: Street; /** Along the street in spots, out from its middle in metres, and where they mean to be. */ along: number; out: number; goal: number; way: 1 | -1; t: number; pace: number; yaw: number; turn: number; v: number; /** Which part of the pavement they like. */ lane: number; wait: number; /** Making for the wall to stop at, for so long. */ halt: number; still: boolean; think: number; stuck: number; live: boolean; body: Body; /** Hurrying away from something, for so many seconds more. */ scare: number; /** Knocked over this far, radians toward x and z, and how fast. */ tip: [number, number, number, number];
}
const CLOTH = [[0.62, 0.60, 0.56], [0.55, 0.56, 0.58], [0.20, 0.20, 0.21], [0.03, 0.03, 0.035], [0.08, 0.12, 0.22], [0.32, 0.06, 0.05], [0.10, 0.18, 0.13], [0.42, 0.33, 0.20], [0.24, 0.26, 0.28], [0.50, 0.36, 0.38], [0.16, 0.30, 0.40], [0.40, 0.30, 0.09]], LEGS = [[0.05, 0.08, 0.15], [0.10, 0.15, 0.25], [0.03, 0.03, 0.035], [0.28, 0.24, 0.17], [0.17, 0.18, 0.19], [0.21, 0.28, 0.38]], HAIR = [[0.05, 0.03, 0.02], [0.012, 0.010, 0.010], [0.16, 0.085, 0.04], [0.33, 0.21, 0.10], [0.25, 0.24, 0.23]], TONE = [[1, 1, 1], [0.80, 0.72, 0.66], [0.52, 0.42, 0.36], [0.33, 0.25, 0.21], [0.92, 0.84, 0.74]], SHOES = [[0.6, 0.6, 0.58], [0.03, 0.03, 0.03], [0.15, 0.08, 0.05]];
export class Crowd {
  readonly root = new THREE.Group(); private readonly people: Passer[] = []; private casts: Cast[] = []; private readonly ways: Ways; private seed = 11; on = true; /** Those who are out, for others to bump into. */ bodies: Body[] = [];
  constructor(private readonly v: Viewer, private readonly town: Town, roads: number[][][]) { this.root.matrixAutoUpdate = false; this.ways = new Ways(roads); }
  private random(): number { return (this.seed = (this.seed * 48271) % 2147483647) / 2147483647; }
  /** Film the bodies, then cast the street from them. Takes a few seconds, between frames. */
  async fill(lib: Library, count: number): Promise<void> {
    for (const [sex, fit, groom] of [["m", "tee", "crop"], ["f", "tank", "bun"], ["m", "shirt", "sidepart"], ["f", "shorts", "bob"]] as const) { this.casts.push(await film(this.v, this.town, lib, sex, fit, groom)); while (this.people.length < (count * this.casts.length) / 4) this.add(this.casts[this.casts.length - 1]!); }
  }
  private add(cast: Cast): void {
    const root = new THREE.Group(), prev = { value: new THREE.Matrix4() }, pick = (l: number[][]): number[] => l[Math.floor(this.random() * l.length)]!, colours: Record<Kind, number[]> = { skin: pick(TONE), top: pick(CLOTH), legs: pick(LEGS), shoes: pick(SHOES), hair: pick(HAIR) }, mats = { skin: "person.skin", top: "crowd.cloth", legs: "crowd.cloth", shoes: "crowd.shoe", hair: "crowd.hair" } as const, meshes = {} as Passer["meshes"]; root.matrixAutoUpdate = false; root.visible = false;
    for (const k of KINDS) { const s = specOf(mats[k]), m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...(colours[k] as [number, number, number])), roughness: s.roughness, side: s.both ? THREE.DoubleSide : THREE.FrontSide }); patchSurface(m, s, null, this.v.surface); patchGbuffer(m, this.v.surface, prev); const mesh = (meshes[k] = new THREE.Mesh(cast.walk.frames[0]![k], m)); mesh.matrixAutoUpdate = false; root.add(mesh); }
    const size = 0.95 + this.random() * 0.09, at = root.position; root.scale.setScalar(size); this.root.add(root); const p: Passer = { root, prev, meshes, cast, at, vel: new THREE.Vector3(), line: this.ways.lines[0]!, along: 0, out: 0, goal: 0, way: 1, t: this.random() * 9, pace: (0.9 + this.random() * 0.22) * size * cast.walk.speed, yaw: 0, turn: 0, v: 0, lane: this.random(), wait: 0, halt: 0, still: false, think: this.random() * 0.25, stuck: 0, live: false, scare: 0, tip: [0, 0, 0, 0], body: { at, r: 0.22, who: null, hand: new THREE.Vector3() } }; p.body.who = p; p.body.hear = (from, far) => this.hear(p, from, far); p.body.struck = (m) => { const l = Math.hypot(m.way.x, m.way.z) || 1, k = Math.min(4.5, 2.4 + m.gave / 700); p.tip[2] += (m.way.x / l) * k; p.tip[3] += (m.way.z / l) * k; p.v *= 0.2; this.hear(p, E1.copy(p.at).sub(m.way), 9); return "hit"; }; this.people.push(p);
  }
  /** A shot or a blast: whoever is near enough stops standing about, turns from it and walks as fast as they can. */
  private hear(p: Passer, from: THREE.Vector3, far: number): void {
    if (!p.live || p.at.distanceToSquared(from) > far * far) return; const calm = p.scare <= 0; p.scare = 6 + 4 * p.lane; if (!calm) return; p.halt = 0; p.think = 0; if (p.still) { p.still = false; p.wait = -1; p.t = p.cast.walk.close[0]! * p.cast.walk.seconds; }
    const [dx, dz] = this.ahead(p), i = Math.floor(p.along); if ((dx * (p.at.x - from.x) + dz * (p.at.z - from.z)) * p.way < 0 && this.ways.joined(p.line, i, i - p.way)) p.way = p.way > 0 ? -1 : 1;
  }
  /** Set somebody down somewhere out of the way of the camera's eye, or anywhere at the start. */
  private enter(p: Passer, eye: THREE.Vector3, look: THREE.Vector3, any: boolean, folk: Folk[]): void {
    // Of a few places they might come from, one near where you are looking, and not all in a bunch.
    const w = this.ways; let best = 1e9, line: Street | null = null, at = 0, out = 0; for (let tries = 0, n = 0; tries < 60 && n < 5; tries++) {
      const l = w.lines[Math.floor(this.random() * w.lines.length)]; if (!l) return; const i = Math.floor(this.random() * (l.spots.length - 1)), s = l.spots[i]!, span = l.spans[i]; if (!span) continue; const dx = s.x + s.ox * span.lo - eye.x, dz = s.z + s.oz * span.lo - eye.z, d = Math.hypot(dx, dz); if (d < 5 || d > 105) continue; if (!any && d < 55 && (dx * look.x + dz * look.z) / d > 0.4) continue;
      // Somewhere with a walk in it, and nobody and nothing there already.
      let long = 1; for (const k of [1, -1]) for (let j = i; long < 6 && w.joined(l, j, j + k); j += k) long++; if (long < 5) continue; const b = span.lo + this.random() * (span.hi - span.lo), n2 = l.spots[i + 1]!, x = (s.x + s.ox * b + n2.x + n2.ox * b) / 2, z = (s.z + s.oz * b + n2.z + n2.oz * b) / 2, near = (q: THREE.Vector3): boolean => Math.hypot(q.x - x, q.z - z) < 1.5; if (folk.some((o) => near(o.at)) || this.people.some((o) => o !== p && o.live && near(o.at)) || this.town.blocks.some((c) => c.root.visible && this.car(c, x, z) < 0.5)) continue;
      n++; let far = Math.max(30, Math.hypot(dx - look.x * 28, dz - look.z * 28)); for (const o of this.people) if (o !== p && o.live) { const q = Math.hypot(o.at.x - x, o.at.z - z); if (q < 12) far += 12 - q; } if (far < best) { best = far; line = l; at = i + 0.5; out = b; } }
    if (!line) return; p.line = line; p.along = at; p.out = p.goal = out; p.way = this.random() < 0.5 ? 1 : -1; p.live = true; p.scare = 0; p.tip.fill(0); p.halt = 0; p.stuck = 0; p.turn = 0; p.still = this.random() < 0.16; p.wait = p.still ? 6 + this.random() * 20 : 0; p.v = p.still ? 0 : p.pace; const [x, z] = this.ahead(p); p.yaw = Math.atan2(x * p.way, z * p.way) + (p.still ? 0.9 * (this.random() - 0.5) : 0); this.pose(p, 0); p.prev.value.copy(p.root.matrixWorld);
  }
  /** How far a place is outside a car. */
  private car(c: Block, x: number, z: number): number { const dx = x - c.root.position.x, dz = z - c.root.position.z; if (Math.abs(dx) + Math.abs(dz) > 9) return 9; const s = Math.sin(c.heading), k = Math.cos(c.heading), [lo, hi] = c.boxes[0]!, X = dx * k - dz * s, Z = dx * s + dz * k, a = Math.max(lo[0]! - X, X - hi[0]!), b = Math.max(lo[2]! - Z, Z - hi[2]!); return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); }
  /** Which way the street goes from where they are, and how long this stretch of it is out there. */
  private readonly dir: [number, number, number] = [0, 0, 0];
  private ahead(p: Passer): [number, number, number] { const i = Math.floor(p.along), a = p.line.spots[i]!, b = p.line.spots[i + 1]!, x = b.x + b.ox * p.out - a.x - a.ox * p.out, z = b.z + b.oz * p.out - a.z - a.oz * p.out, l = Math.max(0.3, Math.hypot(x, z)), d = this.dir; d[0] = x / l; d[1] = z / l; d[2] = l; return d; }
  private pose(p: Passer, dt: number): void {
    const i = Math.floor(p.along), u = p.along - i, a = p.line.spots[i]!, b = p.line.spots[i + 1]!, k = p.still ? p.cast.stand : p.cast.walk, x = p.at.x, y = p.at.y, z = p.at.z; const now = Math.floor((((p.t / k.seconds) % 1) + 1) % 1 * FRAMES), frame = k.frames[now]!; for (const n of KINDS) p.meshes[n].geometry = frame[n];
    const ya = Ways.height(a, p.out), yb = Ways.height(b, p.out); p.at.set(a.x + a.ox * p.out + (b.x + b.ox * p.out - a.x - a.ox * p.out) * u, dt > 0 ? y + (ya + (yb - ya) * u - y) * (1 - Math.exp(-14 * dt)) : ya + (yb - ya) * u, a.z + a.oz * p.out + (b.z + b.oz * p.out - a.z - a.oz * p.out) * u); if (dt > 0) p.vel.set((p.at.x - x) / dt, 0, (p.at.z - z) / dt); else p.vel.set(0, 0, 0);
    p.root.rotation.set(0, p.yaw, 0); const t = p.tip; if (t[0] || t[1] || t[2] || t[3]) { for (let left = Math.min(dt, 0.1); left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); for (const q of [0, 1] as const) { t[q + 2] = t[q + 2]! + (-85 * t[q]! - 13 * t[q + 2]!) * h; t[q] = t[q]! + t[q + 2]! * h; } } const a = Math.hypot(t[0], t[1]); if (a > 1e-5) p.root.quaternion.premultiply(TIP.setFromAxisAngle(E2.set(t[1] / a, 0, -t[0] / a), a)); if (a + Math.abs(t[2]) + Math.abs(t[3]) < 2e-4) t.fill(0); } p.root.updateMatrix(); p.root.matrixWorld.copy(p.root.matrix); p.body.hand!.copy(k.hand[now]!).applyMatrix4(p.root.matrixWorld); for (const m of p.root.children) m.matrixWorld.copy(p.root.matrix);
  }
  /** Which part of the pavement to make for: their own, unless that is shut further on or there is somebody coming along it. */
  private choose(p: Passer, others: Folk[]): void {
    const l = p.line, i = Math.floor(p.along), here = l.spans[i]!, w = this.ways, k = p.way, next = w.joined(l, i, i + k) ? l.spans[i + k]! : here, later = [2, 3].map((n) => (w.joined(l, i + k * (n - 1), i + k * n) ? l.spans[i + k * n]! : null)), [dx, dz, long] = this.ahead(p), fx = dx * k, fz = dz * k, s = l.spots[i]!, lo = Math.max(here.lo, next.lo), hi = Math.min(here.hi, next.hi), off = (o: Span | null, b: number): number => (o ? Math.max(0, o.lo - b, b - o.hi) : 0), x0 = p.at.x, z0 = p.at.z;
    // To the left of whoever is met, as cars are.
    const like = k === l.left ? 0.5 + 0.5 * p.lane : 0.5 * p.lane, want = p.halt > 0 ? next.hi : next.lo + (next.hi - next.lo) * like, met: { out: number; when: number }[] = [];
    for (const o of others) { const x = o.at.x - x0, z = o.at.z - z0; if (o === p || x * x + z * z > 49) continue; const on = x * fx + z * fz; if (on < -0.2) continue; const goes = o.vel.x * fx + o.vel.z * fz, close = Math.max(0.25, p.pace - goes), when = Math.max(0, on - 0.5) / close; if (when > 4.5 || (goes > p.pace * 0.93 && on > 1.2)) continue; const q = o as Passer, side = x * s.ox + z * s.oz + p.out; met.push({ out: q.line === l && !q.still ? q.goal : side + (o.vel.x * s.ox + o.vel.z * s.oz) * Math.min(1, when), when }); if (q.line === l) met.push({ out: side, when: when + 1 }); }
    const cars = this.town.blocks.filter((c) => c.root.visible && Math.abs(c.root.position.x - x0) + Math.abs(c.root.position.z - z0) < 10);
    let best = p.goal, least = 1e9; const n = Math.max(0, Math.ceil((hi - lo) / 0.2)); for (let j = 0; j <= n; j++) { const b = n ? lo + ((hi - lo) * j) / n : (lo + hi) / 2; let c = Math.abs(b - want) * 0.5 + Math.abs(b - p.out) * 0.25 + Math.abs(b - p.goal) * 0.25 + off(later[0]!, b) * 1.2 + off(later[1]!, b) * 0.7; for (const m of met) { const d = Math.abs(m.out - b); if (d < 0.75) c += (0.75 - d) * 5 * (1 - m.when / 5.5); } for (const q of cars) for (const a of [0.6, 1.6, 3]) if (this.car(q, x0 + fx * a + s.ox * (b - p.out), z0 + fz * a + s.oz * (b - p.out)) < 0.35) c += 3; if (c < least) { least = c; best = b; } }
    p.goal = best;
  }
  private readonly others: Folk[] = [];
  /** `folk`: the people who are played, to be stepped round like anybody else. */
  step(dt: number, eye: THREE.Vector3, look: THREE.Vector3, folk: Folk[], first: boolean): void {
    this.root.visible = this.on; this.bodies.length = 0; if (!this.on) return; const w = this.ways; w.step(eye, this.town); if (!this.casts.length) return; const others = this.others; others.length = 0; for (const p of this.people) if (p.live) others.push(p); others.push(...folk);
    for (const p of this.people) {
      const was = p.live; if (p.live && p.at.distanceTo(eye) > 125) p.live = false; if (!p.live) { if (w.ready) this.enter(p, eye, look, first || !was, folk); p.root.visible = p.live; if (!p.live) continue; } p.root.visible = true; this.bodies.push(p.body); p.prev.value.copy(p.root.matrixWorld); if (dt <= 0) continue;
      let l = p.line; const reel = p.cast.walk; p.wait -= dt; p.scare = Math.max(0, p.scare - dt); if (p.still) { p.t += dt; if (p.wait < 0) { p.still = false; p.think = 0; p.t = reel.close[0]! * reel.seconds; } this.pose(p, dt); continue; }
      if (p.wait < -40 && !p.halt && !p.scare && this.random() < dt * 0.02) p.halt = 2.5; let i = Math.floor(p.along); if ((p.think -= dt) < 0) { p.think = 0.22 + this.random() * 0.06; this.choose(p, others); }
      // Round the corner where the pavement ends, or back the way they came.
      let [dx, dz, long] = this.ahead(p), u = p.along - i, left = (p.way > 0 ? 1 - u : u) * long, on = w.joined(l, i, i + p.way); if (!on && left < 0.7) { const c = this.random() < 0.85 ? w.corner(l, p.at.x, p.at.z, () => this.random()) : null; if (c) { p.line = l = c.line; p.along = c.along; p.out = p.goal = c.out; p.way = c.way; i = Math.floor(c.along); [dx, dz, long] = this.ahead(p); u = p.along - i; left = (p.way > 0 ? 1 - u : u) * long; on = w.joined(l, i, i + p.way); } else p.way = p.way > 0 ? -1 : 1; p.think = 0; }
      // Toward a point a little way on. If the way on is narrower than where they are, they get over before it.
      const s = l.spots[i]!, next = on ? l.spans[i + p.way]! : null, shut = next !== null && (p.out < next.lo - 1e-3 || p.out > next.hi + 1e-3), over = p.goal - p.out, reach = shut ? Math.min(1.2, Math.max(0.05, left - 0.25)) : 1.3, side = shut ? over : clamp(over, -0.62, 0.62); let e = wrap(Math.atan2(dx * p.way * reach + s.ox * side, dz * p.way * reach + s.oz * side) - p.yaw); if (Math.abs(e) > 2.4) { /* Turning right about: toward the roomier side, and not one way and then the other. */ const r = l.spans[i]!, to = Math.sign(Math.cos(p.yaw) * s.ox - Math.sin(p.yaw) * s.oz) * (r.hi - p.out > p.out - r.lo ? 1 : -1); e = Math.abs(e) * (Math.abs(p.turn) > 0.3 ? Math.sign(p.turn) : to || 1); }
      let v = p.pace * (p.scare > 0 ? 1.65 : 1) * clamp(1.3 - Math.abs(e) * 0.8, 0.3, 1); const sx = Math.sin(p.yaw), cz = Math.cos(p.yaw); let held = false;
      for (const o of others) { if (o === p) continue; const x = o.at.x - p.at.x, z = o.at.z - p.at.z; if (x * x + z * z > 6) continue; const a = x * sx + z * cz, b = Math.abs(x * cz - z * sx); if (a < 0.05 || b > 0.46) continue; const go = Math.max(0, Math.max(0, o.vel.x * sx + o.vel.z * cz) + (a - 0.68) * 1.3); if (go < v) { v = go; held = true; } }
      for (const c of this.town.blocks) { if (!c.root.visible || Math.abs(c.root.position.x - p.at.x) + Math.abs(c.root.position.z - p.at.z) > 8) continue; for (const a of [0.35, 0.8]) if (this.car(c, p.at.x + sx * a, p.at.z + cz * a) < 0.26 && this.car(c, p.at.x + sx * a, p.at.z + cz * a) < this.car(c, p.at.x, p.at.z)) { v = Math.min(v, a > 0.5 ? 0.4 : 0); held = true; } }
      if (p.halt > 0) { p.halt = Math.max(0.01, p.halt - dt); if (p.halt <= 0.8) v = 0; }
      p.v += clamp(v - p.v, -3.2 * dt, (p.scare > 0 ? 3.5 : 1.5) * dt); const quick = p.v > 0.25 ? 2.3 : 1.7; p.turn += (clamp(e * 3.2, -quick, quick) - p.turn) * (1 - Math.exp(-9 * dt)); p.yaw += p.turn * dt;
      // Along the street and across it, never out of what is clear, and never closer to somebody they already touch.
      let go = p.v * dt; const mx = Math.sin(p.yaw), mz = Math.cos(p.yaw); for (const o of others) if (o !== p) { const x = o.at.x - p.at.x, z = o.at.z - p.at.z; if (x * x + z * z < 0.24 && x * mx + z * mz > 0) go = 0; } if (!go) p.v = 0;
      let along = p.along + (go * (mx * dx + mz * dz)) / long, out = p.out + go * (mx * s.ox + mz * s.oz); const j = Math.floor(along); if (j !== i) { const to = l.spans[j]; if (!w.joined(l, i, j) || !to || out < to.lo - 0.02 || out > to.hi + 0.02) along = clamp(along, i + 1e-4, i + 1 - 1e-4); else i = j; } const span = l.spans[i]!; out = Math.abs(out - clamp(out, span.lo, span.hi)) < 0.03 ? clamp(out, span.lo, span.hi) : clamp(out, Math.min(p.out, span.lo), Math.max(p.out, span.hi)); p.along = along; p.out = out;
      // Held up for long, they turn back, some sooner than others, so that one of two who meet at a narrow place gives way. Stopped, their feet come together and then they stand.
      p.stuck = held && p.v < 0.2 ? p.stuck + dt : Math.max(0, p.stuck - dt * 2); if (p.stuck > 1.6 + 2.4 * p.lane) { p.stuck = 0; if (w.joined(l, i, i - p.way)) { p.way = p.way > 0 ? -1 : 1; p.think = 0; } }
      const stop = p.v < 0.08 && ((p.halt > 0 && p.halt <= 0.8) || (p.stuck > 0.5 && Math.abs(e) < 0.5)), was2 = (p.t / reel.seconds) % 1; p.t += dt * Math.max(p.v / (reel.speed * p.root.scale.x), stop ? 0.7 : Math.min(0.5, Math.abs(p.turn) * 0.4)); if (stop) { const is = (p.t / reel.seconds) % 1; if (reel.close.some((c) => (was2 <= is ? was2 < c && c <= is : c > was2 || c <= is))) { p.still = true; p.t = this.random() * 4; p.wait = p.halt ? 5 + this.random() * 14 : 0.9; if (!p.halt) p.stuck += 0.9; p.halt = 0; p.turn = 0; } }
      this.pose(p, dt);
    }
  }
  /** What the rays should know of them: the nearest, in the shape of this moment. */
  instances(eye: THREE.Vector3, most: number): Instance[] { if (!this.on) return []; return this.people.filter((p) => p.live && p.at.distanceTo(eye) < 70).sort((a, b) => a.at.distanceTo(eye) - b.at.distanceTo(eye)).slice(0, most).flatMap((p) => { const k = p.still ? p.cast.stand : p.cast.walk, r = k.rays[Math.floor(((p.t / k.seconds) % 1) * k.rays.length)]; return r ? [{ structure: r, matrix: p.root.matrixWorld }] : []; }); }
  get live(): number { return this.people.filter((p) => p.live).length; }
}
