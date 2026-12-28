// How the people move: recordings of a real walker (Carnegie Mellon, mocap.cs.cmu.edu), matched to where the player
// wants to go. A few times a second every recorded moment is compared with the present one (where the feet are, how
// fast, and where the next second should lead) and the best carries on from there; the seam is melted away.
import * as THREE from "three";
type V3 = [number, number, number];
interface Clip { name: string; /** Whose way of moving: hers, his, or either's. */ who: "f" | "m" | "b"; kind: string; first: number; count: number; hip: number; foot: number[]; dirs: Record<string, V3>; air?: [number, number] }
interface Head { frames: number; rate: number; bones: string[]; turns: number; root: number; contact: number; clips: Clip[]; credit: string }
export interface Joint { name: string; parent: number; at: V3 }
const N = 19, FPS = 30, FEATURES = 27, clamp = THREE.MathUtils.clamp;
const MIRROR = [0, 1, 2, 3, 4, 9, 10, 11, 12, 5, 6, 7, 8, 16, 17, 18, 13, 14, 15];
export interface Library { head: Head; turns: Int16Array; root: Float32Array; contact: Uint8Array }
let shared: Promise<Library> | null = null;
export const library = (): Promise<Library> => (shared ??= fetch(new URL("town/motion.bin", document.baseURI).href).then(async (r) => { if (!r.ok) throw new Error(`the recordings did not load (${r.status})`); const b = await r.arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) as Head, o = 4 + n; return { head, turns: new Int16Array(b.slice(o + head.turns, o + head.turns + head.frames * N * 8)), root: new Float32Array(b.slice(o + head.root, o + head.root + head.frames * 16)), contact: new Uint8Array(b, o + head.contact, head.frames) }; }));

/** A pose: each bone's turn against its parent, the hips' height, and how the walker is moving over the ground. */
export interface Pose { local: Float32Array; hip: number; vx: number; vz: number; spin: number; feet: number; /** Standing, how far the hips have swayed from over the feet. */ px: number; pz: number }
const newPose = (): Pose => ({ local: new Float32Array(N * 4), hip: 0, vx: 0, vz: 0, spin: 0, feet: 3, px: 0, pz: 0 });
type Q4 = [number, number, number, number];
const mul = (a: ArrayLike<number>, i: number, b: ArrayLike<number>, j: number, o: Float32Array | Q4, k: number): void => { const ax = a[i]!, ay = a[i + 1]!, az = a[i + 2]!, aw = a[i + 3]!, bx = b[j]!, by = b[j + 1]!, bz = b[j + 2]!, bw = b[j + 3]!; o[k] = aw * bx + ax * bw + ay * bz - az * by; o[k + 1] = aw * by - ax * bz + ay * bw + az * bx; o[k + 2] = aw * bz + ax * by - ay * bx + az * bw; o[k + 3] = aw * bw - ax * bx - ay * by - az * bz; };

/** One body's view of the recordings: its own proportions, and the table that is searched. */
export class Moves {
  private readonly high = new Map<Clip, Float32Array>(); private readonly rest: number; private readonly fit = new Map<Clip, Float32Array>(); readonly leg: number; private readonly table: Float32Array; private readonly from: Int32Array; private readonly scale = new Float32Array(FEATURES); private readonly mean = new Float32Array(FEATURES); private readonly clipOf: Clip[] = [];
  constructor(readonly lib: Library, private readonly joints: Joint[], private readonly toes: [V3, V3], sex: "f" | "m") {
    const at = (i: number): THREE.Vector3 => new THREE.Vector3(...joints[i]!.at), long: [number, number, string][] = [[6, 7, "armL"], [7, 8, "foreL"], [10, 11, "armR"], [11, 12, "foreR"], [13, 14, "thighL"], [14, 15, "shinL"], [16, 17, "thighR"], [17, 18, "shinR"]]; this.rest = joints[0]!.at[1]; this.leg = at(13).distanceTo(at(14)) + at(14).distanceTo(at(15));
    for (const c of lib.head.clips) { // From this body at rest to the recorded walker's T-pose, limb by limb.
      const f = new Float32Array(N * 4); for (let i = 0; i < N; i++) f[i * 4 + 3] = 1; for (const [a, b, n] of long) new THREE.Quaternion().setFromUnitVectors(at(b).sub(at(a)).normalize(), new THREE.Vector3(...c.dirs[n]!).normalize()).toArray(f as unknown as number[], a * 4); for (const [hand, fore] of [[8, 7], [12, 11]] as const) f.copyWithin(hand * 4, fore * 4, fore * 4 + 4); [15, 18].forEach((b, s) => new THREE.Quaternion().setFromEuler(new THREE.Euler(c.foot[s * 2]!, 0, -c.foot[s * 2 + 1]!)).toArray(f as unknown as number[], b * 4)); this.fit.set(c, f); for (let i = 0; i < c.count; i++) this.clipOf.push(c); }
    // Legs of other lengths and a straighter knee: hips go where they put the lowest foot on the ground, and in the air keep the last correction.
    const q = newPose(), low = new Float32Array(6); for (const c of lib.head.clips) { const fix = new Float32Array(c.count).fill(NaN); this.high.set(c, new Float32Array(c.count)); for (let i = 0; i < c.count; i++) if (lib.contact[c.first + i]) { this.sample(c, i, 0, q); this.feet(q, low); const y = Math.min(low[1]!, low[4]!); fix[i] = -y - this.rest; } let last = 0; for (let i = 0; i < c.count; i++) if (!Number.isNaN(fix[i]!)) { last = fix[i]!; break; } for (let i = 0; i < c.count; i++) if (Number.isNaN(fix[i]!)) { let j = i; while (j < c.count && Number.isNaN(fix[j]!)) j++; const to = j < c.count ? fix[j]! : last, from = last; for (let k = i; k < j; k++) fix[k] = from + ((to - from) * (k - i + 1)) / (j - i + 1); i = j - 1; } else last = fix[i]!; const out = this.high.get(c)!; for (let i = 0; i < c.count; i++) { let a = 0, w = 0; for (let k = -5; k <= 5; k++) { const v = fix[clamp(i + k, 0, c.count - 1)]!, g = Math.exp(-(k * k) / 8); a += v * g; w += g; } out[i] = a / w; } }
    const rows: number[] = [], from: number[] = [], shut: number[] = [], pace = (c: Clip): number => { let l = 0; for (let i = 1; i < c.count; i++) { const o = (c.first + i) * 4; l += Math.hypot(lib.root[o]! - lib.root[o - 4]!, lib.root[o + 2]! - lib.root[o - 2]!); } return ((l * this.leg) / c.count) * FPS; },
      /* His own runs were recorded leaning back with the elbows held forward: he walks as himself and runs as the runners do. */
      move = lib.head.clips.filter((c) => c.kind === "move" && (c.who === "b" || (c.who === sex && !(c.name.startsWith("104") && pace(c) > 2.1)))), p = newPose(), feet = new Float32Array(6);
    for (const side of [0, 1]) for (const c of move) {
      const places: number[][] = []; for (let i = 0; i < c.count; i++) { this.sample(c, i, side, p); this.feet(p, feet); places.push([...feet]); }
      for (let i = 0; i < c.count - 11; i++) {
        const a = places[i]!, b = places[i + 1]!, r0 = this.rootAt(c, i, side), row: number[] = [...a], cos = Math.cos(r0[3]), sin = Math.sin(r0[3]), into = (x: number, z: number): [number, number] => [x * cos - z * sin, x * sin + z * cos], r1 = this.rootAt(c, i + 1, side), [vx, vz] = into((r1[0] - r0[0]) * FPS, (r1[2] - r0[2]) * FPS);
        for (let k = 0; k < 6; k++) row.push((b[k]! - a[k]!) * FPS); row.push(vx, (r1[1] - r0[1]) * FPS, vz); const dirs: number[] = []; for (const t of [10, 20, 30]) { const j = Math.min(c.count - 1, i + t), r = this.rootAt(c, j, side), over = Math.max(0, i + t - (c.count - 1)), q = this.rootAt(c, Math.max(0, c.count - 6), side), l = this.rootAt(c, c.count - 1, side); // Past the end of a recording: as it was going.
          const [x, z] = into(r[0] - r0[0] + ((l[0] - q[0]) / 5) * over, r[2] - r0[2] + ((l[2] - q[2]) / 5) * over); row.push(x, z); const d = r[3] - r0[3]; dirs.push(Math.sin(d), Math.cos(d)); } row.push(...dirs); rows.push(...row); if (c.name.startsWith("104") && row[14]! > 2.6 && Math.hypot(row[17]! - row[15]!, row[18]! - row[16]!) * 3 > 2.6) shut.push(from.length); from.push((c.first + i) * 2 + side);
      }
    }
    const n = from.length; this.from = new Int32Array(from); const group = [[0, 6, 0.8], [6, 12, 0.9], [12, 15, 1], [15, 21, 1.25], [21, 27, 1.5]] as const; for (const [a, b, w] of group) { let v = 0; for (let k = a; k < b; k++) { let m = 0; for (let i = 0; i < n; i++) m += rows[i * FEATURES + k]!; this.mean[k] = m /= n; let s = 0; for (let i = 0; i < n; i++) s += (rows[i * FEATURES + k]! - m) ** 2; v += Math.sqrt(s / n); } for (let k = a; k < b; k++) this.scale[k] = w / Math.max(1e-3, v / (b - a)); }
    this.table = new Float32Array(n * FEATURES); for (let i = 0; i < n * FEATURES; i++) { const k = i % FEATURES; this.table[i] = (rows[i]! - this.mean[k]!) * this.scale[k]!; }
    for (const i of shut) this.table[i * FEATURES + 26] = 1e3; // The ends of his own starts are those same runs, a stride long: never picked, though a start may run on into one.
  }
  private readonly r4: Q4 = [0, 0, 0, 0];
  /** Where the walker is over the ground, in metres for this body, and heading. */
  private rootAt(c: Clip, i: number, side: number): Q4 { const o = (c.first + clamp(i, 0, c.count - 1)) * 4, r = this.lib.root, s = side ? -1 : 1; return [r[o]! * this.leg * s, (r[o + 1]! - c.hip) * this.leg + (this.high.get(c)?.[clamp(i, 0, c.count - 1)] ?? 0), r[o + 2]! * this.leg, r[o + 3]! * s]; }
  private readonly world = new Float32Array(N * 4); private readonly world2 = new Float32Array(N * 4);
  private turns(c: Clip, i: number, side: number, out: Float32Array): void { // A bone's turn from this body's rest, in the heading's frame.
    const t = this.lib.turns, base = (c.first + clamp(i, 0, c.count - 1)) * N * 4, f = this.fit.get(c)!; for (let b = 0; b < N; b++) { const o = base + (side ? MIRROR[b]! : b) * 4, q = this.r4, fb = (side ? MIRROR[b]! : b) * 4; const s = 1 / 32767; q[0] = t[o]! * s; q[1] = t[o + 1]! * s; q[2] = t[o + 2]! * s; q[3] = t[o + 3]! * s; mul(q, 0, f, fb, out, b * 4); if (side) { out[b * 4 + 1] = -out[b * 4 + 1]!; out[b * 4 + 2] = -out[b * 4 + 2]!; } }
  }
  /** The pose at a moment of a recording, between frames if need be. */
  sample(c: Clip, at: number, side: number, out: Pose): void {
    const i = Math.floor(clamp(at, 0, c.count - 1)), u = clamp(at - i, 0, 1), W = this.world, W2 = this.world2; this.turns(c, i, side, W);
    if (u > 0.001) { this.turns(c, i + 1, side, W2); for (let b = 0; b < N * 4; b += 4) { const d = W[b]! * W2[b]! + W[b + 1]! * W2[b + 1]! + W[b + 2]! * W2[b + 2]! + W[b + 3]! * W2[b + 3]! < 0 ? -u : u; let l = 0; for (let k = b; k < b + 4; k++) { W[k] = W[k]! * (1 - u) + W2[k]! * d; l += W[k]! ** 2; } l = 1 / Math.sqrt(l); for (let k = b; k < b + 4; k++) W[k] = W[k]! * l; } }
    const inv: Q4 = [0, 0, 0, 1]; for (let b = 0; b < N; b++) { const p = this.joints[b]!.parent; if (p < 0) { out.local.set(W.subarray(b * 4, b * 4 + 4), b * 4); continue; } inv[0] = -W[p * 4]!; inv[1] = -W[p * 4 + 1]!; inv[2] = -W[p * 4 + 2]!; inv[3] = W[p * 4 + 3]!; mul(inv, 0, W, b * 4, out.local, b * 4); }
    // Standing still, the body stays where it is and sways over its feet, instead of the feet sliding under it.
    out.px = out.pz = 0; if (c.kind !== "move" && !c.air) { const m = this.middle(c), a = this.rootAt(c, i, side), e = this.rootAt(c, i + 1, side), g = side ? -1 : 1, cs = Math.cos(m[2] * g), sn = Math.sin(m[2] * g), x = a[0] + (e[0] - a[0]) * u - m[0] * g, z = a[2] + (e[2] - a[2]) * u - m[1]; out.px = x * cs - z * sn; out.pz = x * sn + z * cs; const y = (a[3] + (e[3] - a[3]) * u - m[2] * g) / 2, q = this.r4; q[0] = 0; q[1] = Math.sin(y); q[2] = 0; q[3] = Math.cos(y); mul([...q], 0, out.local, 0, q, 0); out.local.set(q, 0); }
    const j = Math.min(i, c.count - 2), a = this.rootAt(c, j, side), e = this.rootAt(c, j + 1, side), dx = (e[0] - a[0]) * FPS, dz = (e[2] - a[2]) * FPS, cs = Math.cos(a[3]), sn = Math.sin(a[3]); out.vx = dx * cs - dz * sn; out.vz = dx * sn + dz * cs; out.spin = (e[3] - a[3]) * FPS; const h0 = this.rootAt(c, i, side)[1], h1 = this.rootAt(c, i + 1, side)[1]; out.hip = h0 + (h1 - h0) * u; const f = this.lib.contact[c.first + i]!; out.feet = side ? ((f & 1) << 1) | (f >> 1) : f;
  }
  private readonly mids = new Map<Clip, V3>(); /** Where a standing recording stands, on the whole, and which way. */ private middle(c: Clip): V3 { let m = this.mids.get(c); if (!m) { m = [0, 0, 0]; for (let i = 0; i < c.count; i++) { const r = this.rootAt(c, i, 0); m[0] += r[0] / c.count; m[1] += r[2] / c.count; m[2] += r[3] / c.count; } this.mids.set(c, m); } return m; }
  private readonly q = new THREE.Quaternion(); private readonly v = new THREE.Vector3(); private readonly at = new THREE.Vector3(); private readonly acc = new THREE.Quaternion();
  /** Both feet's places against the hips' own, in the heading's frame. */
  private feet(p: Pose, out: Float32Array): void { [[0, 13, 14, 15], [0, 16, 17, 18]].forEach((chain, s) => { this.at.set(0, p.hip, 0); this.acc.set(0, 0, 0, 1); chain.forEach((b, i) => { if (i) { const j = this.joints[b]!.at, k = this.joints[chain[i - 1]!]!.at; this.at.add(this.v.set(j[0] - k[0], j[1] - k[1], j[2] - k[2]).applyQuaternion(this.acc)); } this.acc.multiply(this.q.fromArray(p.local as unknown as number[], b * 4)); }); const t = this.toes[s]!, a = this.joints[chain[3]!]!.at; this.at.add(this.v.set(t[0] - a[0], t[1] - a[1], t[2] - a[2]).applyQuaternion(this.acc)); out.set([this.at.x, this.at.y, this.at.z], s * 3); }); }
  clip(kind: string, n = 0): Clip { const l = this.lib.head.clips.filter((c) => c.kind === kind); return l[n % l.length]!; }
  frame(id: number): { clip: Clip; at: number; side: number } { const f = id >> 1, clip = this.clipOf[f]!; return { clip, at: f - clip.first, side: id & 1 }; }
  private readonly now = new Float32Array(FEATURES); private readonly feetNow = new Float32Array(6); private readonly feetWas = new Float32Array(6);
  /** What the present looks like to the table: the last two poses, and the second to come (three points, three headings), in the heading's frame. */
  ask(pose: Pose, was: Pose, dt: number, path: number[]): Float32Array { this.feet(pose, this.feetNow); this.feet(was, this.feetWas); const r = this.now; for (let k = 0; k < 6; k++) { r[k] = this.feetNow[k]!; r[k + 6] = (this.feetNow[k]! - this.feetWas[k]!) / dt; } r[12] = pose.vx; r[13] = (pose.hip - was.hip) / dt; r[14] = pose.vz; r.set(path, 15); for (let k = 0; k < FEATURES; k++) r[k] = (r[k]! - this.mean[k]!) * this.scale[k]!; return r; }
  /** The recorded moment most like that, unless carrying on (`current`) is nearly as good. */
  find(ask: Float32Array, current: number): { id: number; cost: number } {
    const T = this.table, n = this.from.length; let best = Infinity, at = -1; for (let i = 0, o = 0; i < n; i++, o += FEATURES) { let c = 0; for (let k = 26; k >= 0; k--) { const d = T[o + k]! - ask[k]!; c += d * d; if (k % 9 === 0 && c > best) break; } if (this.from[i] === current) c *= 0.6; if (c < best) { best = c; at = i; } } return { id: this.from[at]!, cost: best };
  }
}

/** Melts one pose into the next: the difference at the seam fades out as a spring would let it, so nothing jumps and nothing is averaged. */
export class Seam {
  private readonly off = new Float32Array(N * 3); private readonly vel = new Float32Array(N * 3); private hip = 0; private hipV = 0; private px = 0; private pz = 0; half = 0.12;
  private log(q: Q4, out: number[]): void { const s = q[3] < 0 ? -1 : 1, l = Math.hypot(q[0], q[1], q[2]), a = l < 1e-6 ? 2 : (2 * Math.atan2(l, q[3] * s)) / l; out[0] = q[0] * a * s; out[1] = q[1] * a * s; out[2] = q[2] * a * s; }
  /** `shown` is what is on the screen now and just before; `to` is what the new recording has now and just before. */
  start(shown: Pose, shownWas: Pose, to: Pose, toWas: Pose, dt: number, half: number): void {
    this.half = half; const d = (a: Pose, b: Pose, i: number, o: number[]): void => { const inv: Q4 = [-b.local[i]!, -b.local[i + 1]!, -b.local[i + 2]!, b.local[i + 3]!], q: Q4 = [0, 0, 0, 1]; mul(a.local, i, inv, 0, q, 0); this.log(q, o); }, x = [0, 0, 0], y = [0, 0, 0]; for (let b = 0; b < N; b++) { d(shown, to, b * 4, x); d(shownWas, toWas, b * 4, y); for (let k = 0; k < 3; k++) { this.off[b * 3 + k] = x[k]!; this.vel[b * 3 + k] = clamp((x[k]! - y[k]!) / dt, -14, 14); } } this.px = shown.px - to.px; this.pz = shown.pz - to.pz; this.hip = shown.hip - to.hip; this.hipV = clamp((shown.hip - to.hip - (shownWas.hip - toWas.hip)) / dt, -3, 3);
  }
  apply(p: Pose, dt: number): void { const y = (4 * 0.6931) / this.half / 2, e = Math.exp(-y * dt), q: Q4 = [0, 0, 0, 1], o: Q4 = [0, 0, 0, 1], fade = (x: number, v: number): [number, number] => { const j = v + x * y; return [e * (x + j * dt), e * (v - j * y * dt)]; }; for (let b = 0; b < N; b++) { for (let k = b * 3; k < b * 3 + 3; k++) [this.off[k], this.vel[k]] = fade(this.off[k]!, this.vel[k]!) as [number, number]; const a = this.off[b * 3]!, c = this.off[b * 3 + 1]!, d = this.off[b * 3 + 2]!, l = Math.hypot(a, c, d); if (l > 1e-5) { const s = Math.sin(l / 2) / l; q[0] = a * s; q[1] = c * s; q[2] = d * s; q[3] = Math.cos(l / 2); mul(q, 0, p.local, b * 4, o, 0); p.local.set(o, b * 4); } } [this.hip, this.hipV] = fade(this.hip, this.hipV); p.hip += this.hip; const ease = Math.exp((-0.6931 / 0.16) * dt); this.px *= ease; this.pz *= ease; p.px += this.px; p.pz += this.pz; }
}
export const pose = newPose;
export const copyPose = (a: Pose, b: Pose): void => { b.local.set(a.local); b.hip = a.hip; b.vx = a.vx; b.vz = a.vz; b.spin = a.spin; b.feet = a.feet; b.px = a.px; b.pz = a.pz; };
/** Part of the way from one pose to another, for the bones given. */
export const blend = (a: Pose, b: Pose, u: number, from: number, to: number): void => { for (let i = from * 4; i < to * 4; i += 4) { let d = 0, l = 0; for (let k = i; k < i + 4; k++) d += a.local[k]! * b.local[k]!; const s = d < 0 ? -u : u; for (let k = i; k < i + 4; k++) { a.local[k] = a.local[k]! * (1 - u) + b.local[k]! * s; l += a.local[k]! ** 2; } l = 1 / Math.sqrt(l); for (let k = i; k < i + 4; k++) a.local[k] = a.local[k]! * l; } };
