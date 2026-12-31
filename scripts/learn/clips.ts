// L0. Every clip of a motion file through the checks, as the game plays it: fitted to her body and to his by the same code
// (motion.ts), measured, mended where it can be, and measured again. No graphics card. Writes the table of faults and, for
// each body, the mended takes that training reads (data/clean/<name>-<f|m>.bin with a list beside it).
//   npx esbuild scripts/learn/clips.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/clips.mjs
//   node node_modules/.cache/clips.mjs <file.bin> [table.json] [clean-prefix]
//   SHEETS=<dir> draws each clip (moments from the side and from behind); AT=name:from:to:n only those frames of one, larger; MENDED=1 draws them mended
import fs from "node:fs"; import * as THREE from "three";
import { Moves, pose, type Library } from "../../src/town/motion.js";
import { Look, person, sheet, Skin, v3, Yard } from "../yard.js";

export const N = 19, FPS = 30; type V = THREE.Vector3; type Q = THREE.Quaternion;
export function readLibrary(file: string): Library {
  const b = fs.readFileSync(file), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), n = new DataView(ab).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))), o = 4 + n;
  return { head, turns: new Int16Array(ab.slice(o + head.turns, o + head.turns + head.frames * N * 8)), root: new Float32Array(ab.slice(o + head.root, o + head.root + head.frames * 16)), contact: new Uint8Array(ab, o + head.contact, head.frames) };
}
export type Clip = Library["head"]["clips"][number] & { what?: string };
interface Open { rootAt(c: Clip, i: number, side: number): [number, number, number, number]; rest: number; middle(c: Clip): [number, number, number] }
export interface Bone { parent: number; at: [number, number, number] }
/** A body's measures: its joints at rest, and under each foot the heel and the ball. */
export interface Body { sex: "f" | "m"; joints: Bone[]; heels: [number[], number[]]; toes: [number[], number[]] }
/** Kinds of clip whose ground is not flat. */ export const ROUGH = /^(stairs|uneven|climb|land)$/;

/** One clip on one body, frame by frame: each bone's turn against its parent (the hips' in the heading's frame), and where the hips are and which way they head. */
export interface Take { name: string; kind: string; made: boolean; beat?: number; air?: [number, number]; what?: string; n: number; local: Float32Array; root: Float32Array; feet: Uint8Array }
export function take(lib: Library, moves: Moves, body: Body, c: Clip): Take {
  const o = moves as unknown as Open, n = c.count, t: Take = { name: c.name, kind: c.kind, made: Boolean(c.made), beat: c.beat, air: c.air, what: c.what, n, local: new Float32Array(n * N * 4), root: new Float32Array(n * 4), feet: lib.contact.slice(c.first, c.first + n) }, p = pose();
  /* A recording that is neither a walk nor a jump is played by the game as something done on the spot: sample() turns the hips by how far the take has turned from its middle, and the game then leaves the body's own facing alone. Here the take's own facing is kept beside the joints, so that turn is taken out again, or it would be counted twice. */ const spot = c.kind !== "move" && !c.air, mid = spot ? o.middle(c)[2] : 0;
  for (let i = 0; i < n; i++) { moves.sample(c, i, 0, p); const r = o.rootAt(c, i, 0); if (spot) { const y = -(r[3] - mid) / 2, sy = Math.sin(y), cy = Math.cos(y), l = p.local, qx = l[0]!, qy = l[1]!, qz = l[2]!, qw = l[3]!; l[0] = cy * qx + sy * qz; l[1] = cy * qy + sy * qw; l[2] = cy * qz - sy * qx; l[3] = cy * qw - sy * qy; } t.local.set(p.local, i * N * 4); t.root.set([r[0], o.rest + r[1], r[2], r[3]], i * 4); }
  if (ROUGH.test(c.kind)) { // Stairs, rough ground, climbs: motion.ts puts every standing foot on one flat floor. Here the hips keep the height they were recorded at, the lowest foot of the clip on the ground.
    const F = new Frames(body); let low = 1e9; for (let i = 0; i < n; i++) { t.root[i * 4 + 1] = o.rest + (lib.root[(c.first + i) * 4 + 1]! - c.hip) * moves.leg; F.at(t, i); low = Math.min(low, F.heel[0]!.y, F.heel[1]!.y, F.toe[0]!.y, F.toe[1]!.y); } for (let i = 0; i < n; i++) t.root[i * 4 + 1]! -= low; }
  return t;
}
/** Where every joint, both balls of the feet and both heels are, at one frame of a take. */
export class Frames {
  readonly J: V[] = Array.from({ length: N }, () => v3()); readonly Q: Q[] = Array.from({ length: N }, () => new THREE.Quaternion()); readonly toe = [v3(), v3()]; readonly heel = [v3(), v3()]; readonly root = v3(); yaw = 0; private readonly l = new THREE.Quaternion();
  constructor(readonly body: Body) {}
  at(t: Take, i: number): this {
    const S = this.body.joints, o = i * N * 4, r = i * 4; this.yaw = t.root[r + 3]!; this.root.set(t.root[r]!, t.root[r + 1]!, t.root[r + 2]!);
    for (let b = 0; b < N; b++) { const par = S[b]!.parent, L = this.l.set(t.local[o + b * 4]!, t.local[o + b * 4 + 1]!, t.local[o + b * 4 + 2]!, t.local[o + b * 4 + 3]!); if (par < 0) { this.Q[b]!.setFromAxisAngle(UP, this.yaw).multiply(L); this.J[b]!.copy(this.root); continue; } this.Q[b]!.copy(this.Q[par]!).multiply(L); const a = S[b]!.at, k = S[par]!.at; this.J[b]!.set(a[0] - k[0], a[1] - k[1], a[2] - k[2]).applyQuaternion(this.Q[par]!).add(this.J[par]!); }
    [15, 18].forEach((b, s) => { const a = S[b]!.at; for (const [P, src] of [[this.toe, this.body.toes], [this.heel, this.body.heels]] as const) { const q = src[s]!; P[s]!.set(q[0]! - a[0], q[1]! - a[1], q[2]! - a[2]).applyQuaternion(this.Q[b]!).add(this.J[b]!); } });
    return this;
  }
  /** Write the bones' turns back from where the joints' own frames now are (`Q`), for the bones named. */
  keep(t: Take, i: number, bones: number[]): void { const S = this.body.joints, o = i * N * 4, q = new THREE.Quaternion(); for (const b of bones) { q.copy(this.Q[S[b]!.parent]!).invert().multiply(this.Q[b]!); t.local.set([q.x, q.y, q.z, q.w], o + b * 4); } }
}
const UP = v3(0, 1, 0);
const seg = (a: V, b: V, c: V, d: V): number => { // least distance between two limbs
  const u = b.clone().sub(a), v = d.clone().sub(c), w = a.clone().sub(c), A = u.dot(u), B = u.dot(v), C = v.dot(v), D = u.dot(w), E = v.dot(w), den = A * C - B * B; let s = den < 1e-9 ? 0 : THREE.MathUtils.clamp((B * E - C * D) / den, 0, 1); const t = THREE.MathUtils.clamp((B * s + E) / Math.max(C, 1e-9), 0, 1); s = THREE.MathUtils.clamp((B * t - D) / Math.max(A, 1e-9), 0, 1);
  return a.clone().addScaledVector(u, s).distanceTo(c.clone().addScaledVector(v, t));
};
/** A knee's bend in degrees, in the thigh's own frame, so that it reads the same lying down or turned over: 0 with thigh and shin in one line, less than nothing bent the wrong way. */
export function knee(F: Frames, thigh: number): number { const S = F.body.joints, inv = F.Q[thigh]!.clone().invert(), s = F.J[thigh + 2]!.clone().sub(F.J[thigh + 1]!).applyQuaternion(inv), a = S[thigh]!.at, b = S[thigh + 1]!.at; return THREE.MathUtils.radToDeg(Math.atan2(-s.z, -s.y) - Math.atan2(-(b[2] - a[2]), -(b[1] - a[1]))); }
const angle = (a: Q, b: Q): number => THREE.MathUtils.radToDeg(2 * Math.acos(Math.min(1, Math.abs(a.dot(b)))));

export interface Fault { clip: string; who: string; kind: string; secs: number; /** Furthest a foot marked as down gets from where it came down, cm. */ slide: number; /** Its speed while down, cm/s. */ slideRate: number; /** Furthest a foot marked down is above the lowest it gets, cm. */ float: number; /** Lowest a foot gets under the ground, cm. */ sink: number;
  /** A single frame that jumps: the worst bone, degrees more than the frames around it. */ pop: number; popAt: string; /** Knees bent the wrong way, degrees, and knees and elbows bent too far. */ back: number; over: number; /** Least room between the two legs, cm (bones, not skin). */ cross: number; /** Hips' hardest pull over the ground, m/s². */ pull: number; /** Share of frames with neither foot marked down. */ air: number; /** Fast feet marked as down, and still low feet marked as up: share of frames. */ falseDown: number; missed: number; /** For a stride that goes round: how far the end is from the start, degrees. */ seam: number; faults: string[] }

export function check(body: Body, t: Take): Fault {
  const F = new Frames(body), n = t.n, toe: V[][] = [[], []], heel: V[][] = [[], []], Qs: Q[][] = [], roots: V[] = []; let back = 0, over = 0, cross = 1e9;
  for (let i = 0; i < n; i++) {
    F.at(t, i); for (const s of [0, 1]) { toe[s]!.push(F.toe[s]!.clone()); heel[s]!.push(F.heel[s]!.clone()); } Qs.push(F.Q.map((q) => q.clone())); roots.push(F.root.clone()); const J = F.J;
    for (const a of [13, 16]) { const k = knee(F, a); back = Math.max(back, -k); over = Math.max(over, k - 150); }
    for (const [a, b, d] of [[6, 7, 8], [10, 11, 12]] as const) { const u = J[b]!.clone().sub(J[a]!).normalize(), w = J[d]!.clone().sub(J[b]!).normalize(); over = Math.max(over, THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(u.dot(w), -1, 1))) - 155); }
    cross = Math.min(cross, seg(J[14]!, J[15]!, J[17]!, J[18]!), seg(J[13]!, J[14]!, J[17]!, J[18]!), seg(J[14]!, J[15]!, J[16]!, J[17]!));
  }
  // What a foot stands on is the lower of its heel and its ball, and it may roll from one to the other without having slid.
  const lowY = (s: number, i: number): number => Math.min(toe[s]![i]!.y, heel[s]![i]!.y), moved = (s: number, i: number): number => { const P = toe[s]![i]!.y + toe[s]![i - 1]!.y < heel[s]![i]!.y + heel[s]![i - 1]!.y ? toe[s]! : heel[s]!; return Math.hypot(P[i]!.x - P[i - 1]!.x, P[i]!.z - P[i - 1]!.z); };
  let floor = 1e9; for (const s of [0, 1]) for (let i = 0; i < n; i++) floor = Math.min(floor, lowY(s, i));
  let slide = 0, slideSum = 0, downT = 0, float = 0, falseDown = 0, missed = 0, air = 0;
  for (const s of [0, 1]) { let from = -1; for (let i = 0; i <= n; i++) { const on = i < n && (t.feet[i]! >> s) & 1; if (on && from < 0) from = i; if (!on && from >= 0) { let path = 0, low = 1e9, far = 0; const P = toe[s]![from]!.y < heel[s]![from]!.y ? toe[s]! : heel[s]!; for (let k = from; k < i; k++) { low = Math.min(low, lowY(s, k)); far = Math.max(far, Math.hypot(P[k]!.x - P[from]!.x, P[k]!.z - P[from]!.z)); if (k > from) { path += moved(s, k); downT += 1 / FPS; } } slideSum += path; for (let k = from; k < i; k++) float = Math.max(float, lowY(s, k) - low); slide = Math.max(slide, Math.min(path, far)); from = -1; } }
    for (let i = 1; i < n - 1; i++) { const v = (moved(s, i) + moved(s, i + 1)) * FPS / 2, on = (t.feet[i]! >> s) & 1; if (on && v > 0.9) falseDown++; if (!on && v < 0.12 && lowY(s, i) - floor < 0.02) missed++; } }
  for (let i = 0; i < n; i++) if (!t.feet[i]) air++;
  // One frame out of line with its neighbours, bone by bone.
  let pop = 0, popAt = ""; for (let b = 0; b < N; b++) for (let i = 1; i < n - 1; i++) { const odd = angle(Qs[i - 1]![b]!.clone().slerp(Qs[i + 1]![b]!, 0.5), Qs[i]![b]!) - 0.6 * angle(Qs[i - 1]![b]!, Qs[i + 1]![b]!); if (odd > pop) { pop = odd; popAt = `${NAMES[b]}@${i}`; } }
  let pull = 0; for (let i = 2; i < n - 2; i++) { const a = roots[i + 2]!.clone().sub(roots[i]!).sub(roots[i]!.clone().sub(roots[i - 2]!)); a.y = 0; pull = Math.max(pull, a.length() * (FPS / 2) ** 2); }
  let seam = 0; if (t.beat) { const k = Math.min(n - 1, Math.round(t.beat)); for (let b = 1; b < N; b++) seam = Math.max(seam, angle(Qs[0]![0]!.clone().invert().multiply(Qs[0]![b]!), Qs[k]![0]!.clone().invert().multiply(Qs[k]![b]!))); let quick = 0; for (let b = 1; b < N; b++) quick = Math.max(quick, angle(Qs[0]![0]!.clone().invert().multiply(Qs[0]![b]!), Qs[1]![0]!.clone().invert().multiply(Qs[1]![b]!))); seam = Math.max(0, seam - quick / 2); /* the beat is not a whole number of frames: half a frame's turning is the rounding's */ }
  const f: Fault = { clip: t.name, who: body.sex, kind: t.kind + (t.made ? "*" : ""), secs: n / FPS, slide: slide * 100, slideRate: (slideSum / Math.max(downT, 1e-3)) * 100, float: float * 100, sink: Math.max(0, -floor) * 100, pop, popAt, back, over, cross: cross * 100, pull, air: air / n, falseDown: falseDown / (2 * n), missed: missed / (2 * n), seam, faults: [] };
  const still = t.kind === "idle" || t.kind === "talk", flies = Boolean(t.air) || /jump|land|climb|fall|getup|duck|over|hop|leap|vault/.test(t.kind), flat = !ROUGH.test(t.kind);
  if (!Number.isFinite(pop + slide + pull + cross)) f.faults.push("not a number");
  if (f.pop > 12) f.faults.push(`pop ${f.pop.toFixed(0)}° ${popAt}`);
  if (f.back > 5) f.faults.push(`knee back ${f.back.toFixed(0)}°`);
  if (f.over > 0) f.faults.push(`bent too far ${f.over.toFixed(0)}°`);
  if (f.cross < 3) f.faults.push(`legs cross ${f.cross.toFixed(1)} cm`);
  if (f.slide > (still ? 4 : 8)) f.faults.push(`foot slides ${f.slide.toFixed(0)} cm`);
  if (f.float > 6 && !flies && flat) f.faults.push(`down foot floats ${f.float.toFixed(0)} cm`);
  if (f.sink > 1.5) f.faults.push(`under the ground ${f.sink.toFixed(1)} cm`);
  if (f.pull > 45) f.faults.push(`hips jerk ${f.pull.toFixed(0)} m/s²`);
  if (f.falseDown > 0.04) f.faults.push(`fast foot marked down ${(f.falseDown * 100).toFixed(0)}%`);
  if (f.missed > 0.1) f.faults.push(`still foot marked up ${(f.missed * 100).toFixed(0)}%`);
  if (t.beat && f.seam > 3) f.faults.push(`loop does not close ${f.seam.toFixed(1)}°`);
  return f;
}
const NAMES = ["root", "spine", "chest", "neck", "head", "clavL", "armL", "foreL", "handL", "clavR", "armR", "foreR", "handR", "thighL", "shinL", "footL", "thighR", "shinR", "footR"];

/** Mend what can be mended, in place, and say what was done. Made strides are left as they are: they were solved for this body. */
export function mend(body: Body, t: Take): string[] {
  const did: string[] = [], F = new Frames(body), S = body.joints, q = new THREE.Quaternion(), get = (i: number, b: number, out: Q): Q => out.fromArray(t.local as unknown as number[], (i * N + b) * 4);
  if (t.made) return did;
  // 1. A frame that is not of the movement at all, at either end: the recording's first is sometimes the arms-out pose it was fitted in.
  const cut = (from: number, to: number): void => { t.local = t.local.slice(from * N * 4, to * N * 4); t.root = t.root.slice(from * 4, to * 4); t.feet = t.feet.slice(from, to); t.n = to - from; if (t.air) t.air = [t.air[0] - from, t.air[1] - from]; };
  const jump = (i: number, j: number): number => Math.hypot(t.root[i * 4]! - t.root[j * 4]!, t.root[i * 4 + 1]! - t.root[j * 4 + 1]!, t.root[i * 4 + 2]! - t.root[j * 4 + 2]!); let a = 0, b = t.n; while (b - a > 12 && jump(a, a + 1) > 0.3) a++; while (b - a > 12 && jump(b - 1, b - 2) > 0.3) b--; if (a > 0 || b < t.n) { did.push(`cut ${a + t.n - b} frame${a + t.n - b > 1 ? "s" : ""} at the ends`); cut(a, b); }
  const n = t.n;
  // 2. A bone that jumps for a frame or two and comes back: carried across from the frames either side.
  { let mended = 0; const A = new THREE.Quaternion(), B = new THREE.Quaternion(), C = new THREE.Quaternion(); for (let pass = 0; pass < 2; pass++) for (let bn = 0; bn < N; bn++) for (let i = 1; i < n - 1; i++) { get(i - 1, bn, A); get(i, bn, B); for (const w of [1, 2]) { if (i + w > n - 1) break; get(i + w, bn, C); const span = angle(A, C), odd = angle(A.clone().slerp(C, 0.5), B) - 0.6 * span; if (odd > 10 && span < 40) { for (let k = 0; k < w; k++) { q.copy(A).slerp(C, (k + 1) / (w + 1)); t.local.set([q.x, q.y, q.z, q.w], ((i + k) * N + bn) * 4); } mended++; break; } } } if (mended) did.push(`${mended} jumps of a bone smoothed`); }
  // 3. Which foot is down, from the feet themselves: slow, and (on flat ground) low. Stays shorter than a tenth of a second are none.
  const flat = !ROUGH.test(t.kind), P: V[][][] = [[[], []], [[], []]], hipV: number[] = []; for (let i = 0; i < n; i++) { F.at(t, i); for (const s of [0, 1]) { P[s]![0]!.push(F.toe[s]!.clone()); P[s]![1]!.push(F.heel[s]!.clone()); } }
  for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1); hipV.push(Math.hypot(t.root[j * 4]! - t.root[k * 4]!, t.root[j * 4 + 2]! - t.root[k * 4 + 2]!) * FPS / (j - k)); }
  let floor = 1e9; for (const s of [0, 1]) for (let i = 0; i < n; i++) floor = Math.min(floor, P[s]![0]![i]!.y, P[s]![1]![i]!.y);
  if (flat && floor < -0.004) { for (let i = 0; i < n; i++) t.root[i * 4 + 1]! -= floor; for (const s of [0, 1]) for (const k of [0, 1]) for (const p of P[s]![k]!) p.y -= floor; did.push(`lifted ${(-floor * 100).toFixed(1)} cm out of the ground`); floor = 0; }
  if (!["idle", "talk"].includes(t.kind)) { const was = t.feet.slice(); let changed = 0; for (const s of [0, 1]) { const on = new Uint8Array(n); for (let i = 0; i < n; i++) { const j = Math.min(n - 1, i + 1), k = Math.max(0, i - 1), sp = (pp: V[]): number => pp[j]!.distanceTo(pp[k]!) * FPS / (j - k), v = Math.min(sp(P[s]![0]!), sp(P[s]![1]!)), low = Math.min(P[s]![0]![i]!.y, P[s]![1]![i]!.y) - floor; on[i] = v < 0.3 + 0.12 * hipV[i]! && (!flat || low < 0.05) ? 1 : 0; }
      for (let i = 0; i < n; ) { if (!on[i]) { i++; continue; } let j = i; while (j < n && on[j]) j++; if (j - i < 3) on.fill(0, i, j); i = j; } for (let i = 1; i < n - 1; i++) if (!on[i] && on[i - 1] && on[i + 1]) on[i] = 1; for (let i = 0; i < n; i++) { t.feet[i] = (t.feet[i]! & ~(1 << s)) | (on[i]! << s); } } for (let i = 0; i < n; i++) if (was[i] !== t.feet[i]) changed++; if (changed > n * 0.02) did.push(`feet down marked again (${Math.round((changed / n) * 100)}% of frames changed)`); }
  // 4. A foot that is down stays where it came down, on its heel or on its ball as it rolls; legs are bent to that, knees forward.
  const off = [new Float32Array(n * 3), new Float32Array(n * 3)], locked = [new Uint8Array(n), new Uint8Array(n)]; let most = 0;
  for (const s of [0, 1]) { for (let i = 0; i < n; ) { if (!((t.feet[i]! >> s) & 1)) { i++; continue; } let j = i; while (j < n && (t.feet[j]! >> s) & 1) j++;
      let k = P[s]![0]![i]!.y < P[s]![1]![i]!.y ? 0 : 1, pin = P[s]![k]![i]!.clone(), ox = 0, oz = 0; for (let f = i; f < j; f++) { const other = 1 - k; if (P[s]![other]![f]!.y < P[s]![k]![f]!.y - 0.012) { k = other; pin = P[s]![k]![f]!.clone().add(v3(ox, 0, oz)); } ox = pin.x - P[s]![k]![f]!.x; oz = pin.z - P[s]![k]![f]!.z; off[s]![f * 3] = ox; off[s]![f * 3 + 2] = oz; locked[s]![f] = 1; most = Math.max(most, Math.hypot(ox, oz)); } i = j; }
    // Between stays the correction eases from one to the next, so that nothing jumps as a foot lands or leaves.
    for (let i = 0; i < n; ) { if (locked[s]![i]) { i++; continue; } let j = i; while (j < n && !locked[s]![j]) j++; const A = i > 0 ? [off[s]![(i - 1) * 3]!, off[s]![(i - 1) * 3 + 2]!] : [0, 0], B = j < n ? [off[s]![j * 3]!, off[s]![j * 3 + 2]!] : [0, 0], len = j - i, ease = Math.max(1, Math.min(5, len / 2)); for (let f = i; f < j; f++) { const wa = Math.max(0, 1 - (f - i + 1) / ease), wb = Math.max(0, 1 - (j - f) / ease); off[s]![f * 3] = A[0]! * wa + B[0]! * wb; off[s]![f * 3 + 2] = A[1]! * wa + B[1]! * wb; } i = j; } }
  // A knee is a hinge across the thigh: the leg is bent in the plane the thigh already faces, so that the knee is in front of it and nothing twists.
  let knees = 0; const d = v3(), nrm = v3(), pole = v3(), K = v3(), T = v3(), X = v3(), Y = v3(), Z = v3(), M = new THREE.Matrix4(), M0 = new THREE.Matrix4(), rest = (from: Bone, to: Bone): Q => { Y.set(from.at[0] - to.at[0], from.at[1] - to.at[1], from.at[2] - to.at[2]).normalize(); X.set(1, 0, 0).addScaledVector(Y, -Y.x).normalize(); Z.crossVectors(X, Y); return new THREE.Quaternion().setFromRotationMatrix(M0.makeBasis(X, Y, Z)).invert(); }, r0 = [13, 14, 16, 17].map((bn) => rest(S[bn]!, S[bn + 1]!)), aim = (from: V, to: V, n: V, inv: Q, out: Q): void => { Y.copy(from).sub(to).normalize(); X.copy(n).addScaledVector(Y, -n.dot(Y)).normalize(); Z.crossVectors(X, Y); out.setFromRotationMatrix(M.makeBasis(X, Y, Z)).multiply(inv); };
  for (let i = 0; i < n; i++) { F.at(t, i); for (const s of [0, 1]) { const th = s ? 16 : 13, H = F.J[th]!, an = F.J[th + 2]!, la = S[th + 1]!, lb = S[th + 2]!, lt = S[th]!, A = Math.hypot(la.at[0] - lt.at[0], la.at[1] - lt.at[1], la.at[2] - lt.at[2]), B = Math.hypot(lb.at[0] - la.at[0], lb.at[1] - la.at[1], lb.at[2] - la.at[2]);
      T.copy(an).add(v3(off[s]![i * 3]!, 0, off[s]![i * 3 + 2]!)); if (flat) { const lowest = Math.min(F.toe[s]!.y, F.heel[s]!.y); if (lowest < 0) T.y -= lowest; }
      d.copy(T).sub(H); const far = d.length(), reach = Math.min(far, (A + B) * 0.9985); d.divideScalar(far); if (knee(F, th) < 2) knees++;
      nrm.set(1, 0, 0).applyQuaternion(F.Q[th]!); nrm.addScaledVector(d, -nrm.dot(d)).normalize(); pole.crossVectors(d, nrm);
      const x = (A * A - B * B + reach * reach) / (2 * reach), hgt = Math.sqrt(Math.max(0, A * A - x * x)); K.copy(H).addScaledVector(d, x).addScaledVector(pole, hgt); T.copy(H).addScaledVector(d, reach);
      const footQ = F.Q[th + 2]!.clone(); aim(H, K, nrm, r0[s * 2]!, F.Q[th]!); aim(K, T, nrm, r0[s * 2 + 1]!, F.Q[th + 1]!); F.Q[th + 2]!.copy(footQ); F.keep(t, i, [th, th + 1, th + 2]); } }
  if (most > 0.01) did.push(`feet held where they land (they slid up to ${(most * 100).toFixed(0)} cm)`); if (knees) did.push(`knees brought forward in ${knees} leg-frames`);
  return did;
}

if (process.argv[1]?.includes("clips")) {
  const file = process.argv[2] ?? "public/town/motion.bin", out = process.argv[3], clean = process.argv[4], lib = readLibrary(file), yard = new Yard(), rows: { before: Fault; after: Fault; did: string[] }[] = [], only = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
  for (const sex of (process.env.WHO ? [process.env.WHO] : ["f", "m"]) as ("f" | "m")[]) {
    const p = await person(sex, yard), sole = p.body.head.sole, body: Body = { sex, joints: p.body.head.skeleton as never, toes: [sole[0]![1]!, sole[1]![1]!], heels: [sole[0]![0]!, sole[1]![0]!] }, moves = new Moves(lib, body.joints as never, body.toes as never, sex);
    const mine = (lib.head.clips as Clip[]).filter((c) => (c.who === sex || c.who === "b") && (!only || only.test(c.name) || only.test(c.kind))), takes: Take[] = [];
    for (const c of mine) { const t = take(lib, moves, body, c), before = check(body, t), did = mend(body, t); rows.push({ before, after: check(body, t), did }); takes.push(t); }
    if (clean) { // The mended takes, for training: all the numbers in one file, and a list of what is where.
      const list: object[] = []; let at = 0; const parts: Buffer[] = []; for (const t of takes) { list.push({ name: t.name, kind: t.kind, made: t.made, beat: t.beat, air: t.air, what: t.what, first: at, count: t.n }); at += t.n; parts.push(Buffer.from(t.local.buffer, t.local.byteOffset, t.local.byteLength), Buffer.from(t.root.buffer, t.root.byteOffset, t.root.byteLength), Buffer.from(t.feet.buffer, t.feet.byteOffset, t.feet.byteLength)); }
      fs.writeFileSync(`${clean}-${sex}.bin`, Buffer.concat(parts)); fs.writeFileSync(`${clean}-${sex}.json`, JSON.stringify({ frames: at, fps: FPS, bones: NAMES, order: "for each take: local n*19*4 float32, root n*4 float32 (x y z yaw), feet n uint8", joints: body.joints, toes: body.toes, heels: body.heels, takes: list })); }
    if (process.env.SHEETS) { // Moments of each, from the side and from behind: the body alone, on a floor.
      const dir = process.env.SHEETS; fs.mkdirSync(dir, { recursive: true }); const [an, a0, a1, am] = (process.env.AT ?? "").split(":"), skin = new Skin(p), W = an ? 220 : 150, H = an ? 290 : 200, F = new Frames(body), look = new Look(W, H, yard.touch);
      for (const c of mine) { if (an && c.name !== an) continue; const t = process.env.MENDED ? takes[mine.indexOf(c)]! : take(lib, moves, body, c), shots: Uint8Array[] = [], many = an ? Number(am ?? 8) : 8 * Math.min(3, Math.ceil(t.n / 300)); for (const view of [0, 1]) for (let k = 0; k < many; k++) { const i = Math.min(t.n - 1, an ? Math.round(Number(a0) + (k / Math.max(1, many - 1)) * (Number(a1) - Number(a0))) : Math.round(((k + 0.5) / many) * (t.n - 1))); F.at(t, i); const S = body.joints; for (let b = 0; b < N; b++) { const a = S[b]!.at; p.bones[b]!.compose(F.J[b]!.clone().sub(v3(a[0], a[1], a[2]).applyQuaternion(F.Q[b]!)), F.Q[b]!, v3(1, 1, 1)); } const mid = v3(F.root.x, 0.95, F.root.z), away = view ? v3(-Math.sin(F.yaw), 0, -Math.cos(F.yaw)) : v3(Math.cos(F.yaw), 0, -Math.sin(F.yaw)); look.aim(mid.clone().addScaledVector(away, 5).setY(1.3), mid, 2.5); shots.push(look.frame(skin).slice()); } sheet(`${dir}/${sex}-${c.kind}-${c.name}${process.env.MENDED ? "-mended" : ""}.png`, shots, W, H, an ? many : 8); }
    }
  }
  const bad = rows.filter((r) => r.before.faults.length), still = rows.filter((r) => r.after.faults.length); console.log(`${file}: ${lib.head.clips.length} clips, ${rows.length} checks (her and him); with faults as they are ${bad.length}, after mending ${still.length}`);
  if (process.env.TELL) for (const r of rows) if (r.before.faults.length || r.after.faults.length) console.log(`${r.before.who} ${r.before.kind.padEnd(8)} ${r.before.clip.padEnd(14)} ${r.before.secs.toFixed(1).padStart(5)}s  ${r.before.faults.join("; ") || "-"}  =>  ${r.after.faults.join("; ") || "clean"}`);
  const m = (k: keyof Fault, w: "before" | "after"): string => { const v = rows.map((r) => r[w][k] as number).sort((a, b) => a - b); return `${v[v.length >> 1]!.toFixed(1)}/${v[v.length - 1]!.toFixed(1)}`; };
  for (const k of ["slide", "slideRate", "float", "sink", "pop", "back", "pull"] as const) console.log(`${k.padEnd(10)} median/worst  as they are ${m(k, "before").padStart(12)}   mended ${m(k, "after").padStart(12)}`);
  if (out) fs.writeFileSync(out, JSON.stringify(rows));
}
