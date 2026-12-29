// Somewhere to step aboard from: a timber jetty on piles out over the sand, a gangway hinged on the end of it, and a landing
// that floats, so that it is always the same step down into a boat whatever the sea is doing. Built from where the ground is.
import * as THREE from "three";
import type { Solid, Solids } from "../solids.js";
import { Build, C, type Piece, type V } from "./build.js";
import type { Water } from "./float.js";
/** Heights over still water: of the jetty, and of the landing over the water it is on. */ export const HIGH = 1.95, FREE = 0.60;
export const WIDE = 1.15, BAY = 3, RAMP = 6, RAFT = { half: 1.25, long: 3.6, count: 3 } as const, WOOD: V = C.grey_wood, PALE: V = [0.33, 0.295, 0.245];
export interface Plan { /** Where the jetty leaves the land, and which way it runs. */ x: number; z: number; yaw: number; /** Metres from there to the hinge of the gangway. */ long: number; /** How high the ground is where it starts. */ foot: number }
/** Where to begin, coming in from a place out on the water along a line: at the first ground as high as the jetty. */
export function planOf(bed: (x: number, z: number) => number, x: number, z: number, yaw: number): Plan { const s = Math.sin(yaw), c = Math.cos(yaw); let best = 0, top = -99; for (let d = 0; d < 160; d += 0.5) { const h = bed(x - s * d, z - c * d); if (h > top) { top = h; best = d; } if (h > HIGH - 0.17) break; } return { x: x - s * best, z: z - c * best, yaw, long: best, foot: top }; }
/** Eased along its top edge, the ends sawn square. */
const board = (b: Build, x: number, y: number, z: number, hx: number, hy: number, hz: number, ease = 0.004): void => b.plate([[x - hx, z - hz], [x + hx, z - hz], [x + hx, z + hz], [x - hx, z + hz]], y - hy, y + hy, ease);
const jitter = (n: number): number => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
/** The part that stands still. Its own frame: z out along it from the land, y over still water. `down`: how high the bed is along it. */
export function jetty(p: Plan, down: (z: number, x: number) => number): { piece: Piece; lamp: V; posts: [number, number, number][] } {
  const b = new Build(), H = HIGH, posts: [number, number, number][] = []; b.use("plank", PALE); for (let z = 0.075, i = 0; z < p.long; z += 0.152, i++) board(b, (jitter(i) - 0.5) * 0.02, H - 0.022 + (jitter(i + 0.5) - 0.5) * 0.004, z, WIDE, 0.022, 0.0715);
  b.use("beam", WOOD); for (const x of [-0.92, 0, 0.92]) for (let z = 0; z < p.long; z += BAY) { const e = Math.min(p.long, z + BAY) - 0.004; board(b, x, H - 0.145, (z + e) / 2, 0.05, 0.10, (e - z) / 2, 0.002); }
  const n = Math.ceil(p.long / BAY); for (let i = 0; i <= n; i++) {
    const z = Math.min(p.long - 0.16, Math.max(0.2, i * BAY)); b.use("plank", WOOD); board(b, 0, H - 0.345, z, WIDE + 0.12, 0.099, 0.075, 0.003); b.use("post", WOOD);
    for (const x of [-0.95, 0.95]) { const y = down(z, x) - 0.6; if (y > H - 0.5) continue; b.lathe([[0.105, y], [0.118, H - 1.4], [0.112, H - 0.446]], 12); posts.push([x, z, H - 0.446]); }
    // A cross of braces wherever there is height for one.
    const g = down(z, 0); if (g < H - 1.5 && i % 2 === 0) for (const s of [1, -1]) { const a: V = [-0.95 * s, Math.max(g + 0.25, -0.9), z + 0.135 * s], c: V = [0.95 * s, H - 0.55, z + 0.135 * s]; b.sweep([a, c], () => [[0.02, -0.06], [0.02, 0.06], [-0.02, 0.06], [-0.02, -0.06]], { up: [0, 1, 0] }); }
  }
  // Rails down both sides: a post at each bay, two rails, the top one flat to lean on.
  for (const s of [1, -1]) { for (let i = 0; i <= n; i++) { const z = Math.min(p.long - 0.06, Math.max(0.06, i * BAY)); b.use("post", WOOD); board(b, s * (WIDE + 0.045), H + 0.30, z, 0.045, 0.72, 0.045, 0.004); b.bolt([s * (WIDE + 0.0905), H - 0.10, z], [s, 0, 0], 0.012); b.bolt([s * (WIDE + 0.0905), H - 0.24, z], [s, 0, 0], 0.012); }
    b.use("beam", PALE); for (let i = 0; i < n; i++) { const z0 = i * BAY + 0.003, z1 = Math.min(p.long, (i + 1) * BAY) - 0.003; if (z1 - z0 < 0.2) continue; board(b, s * (WIDE + 0.025), H + 1.042, (z0 + z1) / 2, 0.068, 0.020, (z1 - z0) / 2, 0.006); board(b, s * (WIDE - 0.020), H + 0.56, (z0 + z1) / 2, 0.018, 0.055, (z1 - z0) / 2, 0.004); } }
  // Up from the sand, if the sand is lower than the boards.
  { const rise = H - p.foot, k = Math.max(0, Math.ceil(rise / 0.2) - 1); b.use("plank", PALE); for (let i = 1; i <= k; i++) board(b, 0, H - (rise * i) / (k + 1) - 0.03, -0.17 - (i - 1) * 0.3, WIDE - 0.05, 0.03, 0.155, 0.005); }
  // At the end: a lamp on a post, and a lifebuoy on the rail beside it.
  const L: V = [-(WIDE + 0.045), H + 3.05, p.long - 0.45]; b.at(L[0], 0, L[2], () => { b.use("post", WOOD); board(b, 0, H + 1.45, 0, 0.055, 1.48, 0.055, 0.006); b.use("steel", C.dark); b.lathe([[0, H + 2.93], [0.075, H + 2.93], [0.085, H + 2.96], [0.085, H + 2.975], [0, H + 2.975]], 16); b.lathe([[0, H + 3.13], [0.125, H + 3.13], [0.12, H + 3.15], [0.03, H + 3.21], [0, H + 3.215]], 18); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * Math.PI / 2; b.rod([Math.cos(a) * 0.072, H + 2.97, Math.sin(a) * 0.072], [Math.cos(a) * 0.072, H + 3.135, Math.sin(a) * 0.072], 0.005, 6); } b.use("lamp", [0.8, 0.76, 0.66]); b.lathe([[0, H + 2.976], [0.05, H + 2.976], [0.056, H + 3.0], [0.056, H + 3.10], [0.04, H + 3.128], [0, H + 3.128]], 16); });
  b.at(WIDE - 0.075, H + 0.62, p.long - 1.7, () => { const N = 40, R = 0.27; b.sweep(Array.from({ length: N }, (_, i): V => { const a = (i / N) * Math.PI * 2; return [0, Math.sin(a) * R, Math.cos(a) * R]; }), () => Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [Math.cos(a) * 0.062, Math.sin(a) * 0.045] as [number, number]; }), { closed: true, up: [1, 0, 0], made: (i) => (Math.floor((i / N) * 8 + 0.5) % 2 ? ["plastic", C.white] : ["plastic", [0.62, 0.05, 0.02]]) }); b.rope(Array.from({ length: 33 }, (_, i): V => { const a = (i / 32) * Math.PI * 2, r = 0.345 + 0.028 * Math.abs(Math.sin(a * 2)); return [-0.01, Math.sin(a) * r, Math.cos(a) * r]; }), 0.006, C.rope); });
  // Four long posts that the landing rides up and down between.
  b.use("post", WOOD); for (const [x, z] of guides(p)) { const y = down(z, x) - 0.8; b.lathe([[0.12, y], [0.135, 0.4], [0.125, H + 0.75], [0.10, H + 0.82], [0, H + 0.84]], 14); posts.push([x, z, 99]); }
  return { piece: b.done(), lamp: [L[0], L[1], L[2]], posts };
}
const landing = (p: Plan): number => p.long + RAMP - 0.75;
const guides = (p: Plan): [number, number][] => { const a = landing(p), e = a + RAFT.long * RAFT.count; return [[RAFT.half + 0.19, a + 0.45], [-RAFT.half - 0.19, a + 0.45], [RAFT.half + 0.19, e - 0.3], [-RAFT.half - 0.19, e - 0.3]]; };
/** Hinged at its own origin, running out along z. */
export function gangway(): Piece {
  const b = new Build(), w = 0.52; b.use("alloy", C.alloy); for (const s of [1, -1]) { b.block([s * w, -0.075, RAMP / 2], [0.022, 0.065, RAMP / 2 - 0.02], 0.004); b.tube([[s * w, 0, 0.12], [s * w, 0.86, 0.12], [s * w, 0.96, 0.24], [s * w, 0.96, RAMP - 0.36], [s * w, 0.86, RAMP - 0.24], [s * w, 0, RAMP - 0.24]].map((p) => p as V), 0.019, 9); b.tube([[s * w, 0.50, 0.13], [s * w, 0.50, RAMP - 0.25]], 0.014, 8); for (let z = 1.4; z < RAMP - 0.6; z += 1.15) b.tube([[s * w, -0.02, z], [s * w, 0.955, z]], 0.014, 8); }
  b.use("grip", [0.16, 0.165, 0.17]); b.block([0, -0.030, RAMP / 2], [w - 0.024, 0.016, RAMP / 2 - 0.01], 0.003); b.use("rubber", C.black); for (let z = 0.3; z < RAMP - 0.1; z += 0.4) b.block([0, -0.0125, z], [w - 0.05, 0.006, 0.014], 0.003); b.at(0, -0.13, RAMP - 0.08, () => { b.both(() => b.within(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(w - 0.05, 0, 0), () => b.lathe([[0, -0.02], [0.05, -0.02], [0.055, -0.012], [0.055, 0.012], [0.05, 0.02], [0, 0.02]], 16))); }); return b.done();
}
/** One length of the landing, about the middle of its waterline. */
export function raft(): Piece {
  const b = new Build(), h = RAFT.half, l = RAFT.long / 2 - 0.03; b.use("plank", PALE); for (let z = -l + 0.072, i = 0; z < l - 0.05; z += 0.1445, i++) board(b, 0, FREE - 0.021 + (jitter(i + 9) - 0.5) * 0.003, z, h - 0.012, 0.021, 0.068); b.use("beam", WOOD); for (const x of [-h + 0.05, -0.4, 0.4, h - 0.05]) board(b, x, FREE - 0.137, 0, 0.045, 0.092, l, 0.003); b.use("plank", WOOD); for (const s of [1, -1]) board(b, 0, FREE - 0.137, s * (l + 0.012), h, 0.088, 0.012, 0.002);
  b.use("plastic", [0.03, 0.05, 0.075]); for (const x of [-0.72, 0.72]) for (const z of [-0.9, 0.9]) b.block([x, -0.035, z], [0.44, 0.235, 0.80], 0.06, 3); b.use("rubber", C.black); b.both(() => b.sweep([[h, FREE - 0.10, -l], [h, FREE - 0.10, l]], () => [[0, -0.07], [-0.045, -0.055], [-0.065, 0], [-0.045, 0.055], [0, 0.07]].map(([x, y]) => [-x!, y!] as [number, number]), { up: [0, 1, 0] })); b.both(() => { for (const z of [-1.1, 1.1]) b.cleat([h - 0.10, FREE, z], 1.7); }); return b.done();
}
/** A line made fast at both ends, a metre long from the origin along z, hanging a little. */
export function line(): Piece { const b = new Build(), N = 14; b.rope(Array.from({ length: N + 1 }, (_, i): V => { const t = i / N; return [0, -0.34 * t * (1 - t), t]; }), 0.0052, C.rope, 7); return b.done(); }
/** It all, as something to walk on, and moving with the sea. */
export class Stage {
  /** Where each length of the landing is, and the gangway: for the drawing. */ readonly rafts = Array.from({ length: RAFT.count }, () => new THREE.Matrix4()); readonly ramp = new THREE.Matrix4(); readonly still = new THREE.Matrix4(); private readonly slabs: { q: Solid; raft: number; z: number }[] = []; private readonly treads: { q: Solid; t: number }[] = []; private readonly sit = { y: NaN, v: 0, a: 0, w: 0, r: 0, wy: 0, wa: 0 }; private readonly c: number; private readonly s: number; readonly out: number; readonly lamp = new THREE.Vector3();
  constructor(readonly plan: Plan, solids: Solids | null, posts: [number, number, number][]) {
    const p = plan, yaw = p.yaw; this.c = Math.cos(yaw); this.s = Math.sin(yaw); this.out = landing(p); this.still.makeRotationY(yaw).setPosition(p.x, 0, p.z); if (!solids) return;
    const put = (x: number, z: number, hx: number, hz: number, r: number, y: number, top: number): Solid => { const w = this.at(x, 0, z, new THREE.Vector3()); return solids.add([{ x: 0, z: 0, hx, hz, r, top: top - y }], "planks", w.x, y, w.z, yaw, 1)[0]!; };
    // A body's shins are let past anything within 0.6 m of the foot of a solid (solids.ts), so each floor is a slab that deep.
    for (let z = 0; z < p.long; z += BAY) { const e = Math.min(p.long, z + BAY); put(0, (z + e) / 2, WIDE, (e - z) / 2, 0, HIGH - 0.6, HIGH); } const rise = HIGH - p.foot, k = Math.max(0, Math.ceil(rise / 0.2) - 1); for (let i = 1; i <= k; i++) { const y = HIGH - (rise * i) / (k + 1); put(0, -0.17 - (i - 1) * 0.3, WIDE, 0.155, 0, y - 0.6, y); }
    for (const s of [1, -1]) for (let z = 0.45; z < p.long; z += 0.9) put(s * (WIDE + 0.03), z, 0.05, 0.45, 0, HIGH, HIGH + 1.06); for (const [x, z, top] of posts) put(x, z, 0, 0, 0.12, -5, top);
    for (let i = 0; i < RAFT.count; i++) for (let j = 0; j < 5; j++) { const z = ((j + 0.5) / 5 - 0.5) * RAFT.long; this.slabs.push({ q: put(0, this.out + (i + 0.5) * RAFT.long + z, RAFT.half, RAFT.long / 10 + 0.002, 0, FREE - 0.6, FREE), raft: i, z }); } for (let i = 0; i < 24; i++) { const t = (i + 0.5) / 24; this.treads.push({ q: put(0, p.long + t * RAMP * 0.97, 0.50, (RAMP / 48) * 0.98, 0, HIGH - 0.6, HIGH), t }); } for (const s of [1, -1]) for (let i = 0; i < 7; i++) { const t = (i + 0.5) / 7.6; this.rails.push({ q: put(s * 0.53, p.long + t * RAMP * 0.97, 0.03, 0.42, 0, HIGH - 0.6, HIGH + 0.96), t }); }
  } private readonly rails: { q: Solid; t: number }[] = [];
  /** A place in its frame, in the world. */ at(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 { return out.set(this.plan.x + x * this.c + z * this.s, y, this.plan.z - x * this.s + z * this.c); }
  /** The landing rides the water under it, the gangway lies on the first. */
  step(dt: number, sea: Water): void {
    // Its lengths are bolted into one, so what it follows is the best straight line through the waves along it: a short wave goes by under it.
    const d = Math.min(dt, 0.05), p = V1, L = RAFT.long, n = RAFT.count * 2 + 1, all = L * RAFT.count, q = this.sit; let y = 0, up = 0, sq = 0, roll = 0; for (let i = 0; i < n; i++) { const e = (i / (n - 1) - 0.5) * all; let h = 0; for (const x of [-1, 1]) { this.at(x * RAFT.half * 0.8, 0, this.out + all / 2 + e, p); const w = sea.at(p.x, p.z), a = Math.max(w.height, w.bed + 0.3); h += a / 2; roll += (x * a) / n; } y += h / n; up += h * e; sq += e * e; } const tilt = up / sq; roll = Math.atan2(roll, RAFT.half * 1.6);
    if (!(Math.abs(q.y - y) < 2)) { q.y = y; q.v = q.w = 0; q.a = tilt; q.r = roll; q.wy = y; q.wa = tilt; } /* Water drags it along, so it is held back by how it moves against the water, not against the land. */ const vy = d > 0 ? THREE.MathUtils.clamp((y - q.wy) / d, -2, 2) : 0, va = d > 0 ? THREE.MathUtils.clamp((tilt - q.wa) / d, -0.5, 0.5) : 0; q.wy = y; q.wa = tilt; q.v += ((y - q.y) * 90 - (q.v - vy) * 15) * d; q.y += q.v * d; q.w += ((tilt - q.a) * 50 - (q.w - va * 0.7) * 12) * d; q.a += q.w * d; q.r += (roll - q.r) * Math.min(1, d * 6);
    const ends = this.rafts.map((_, i): [number, number] => [q.y + q.a * (i * L - all / 2), q.y + q.a * ((i + 1) * L - all / 2)]);
    ends.forEach(([a, b], i) => { this.at(0, (a + b) / 2, this.out + (i + 0.5) * L, p); this.rafts[i]!.compose(p, Q1.setFromEuler(E.set(-Math.atan2(b - a, L), this.plan.yaw, q.r * 0.5, "YXZ")), ONE); }); for (const s of this.slabs) { const [a, b] = ends[s.raft]!, y = (a + b) / 2 + ((b - a) * s.z) / L + FREE; s.q.top = y; s.q.y = y - 0.6; }
    const foot = ends[0]![0] + ((ends[0]![1] - ends[0]![0]) * 0.75) / L + FREE + 0.16, fall = Math.asin(THREE.MathUtils.clamp((HIGH + 0.02 - foot) / RAMP, -0.5, 0.9)); this.at(0, HIGH + 0.02, this.plan.long + 0.02, p); this.ramp.compose(p, Q1.setFromEuler(E.set(fall, this.plan.yaw, 0, "YXZ")), ONE); for (const [l, up] of [[this.treads, 0], [this.rails, 0.96]] as const) for (const { q, t } of l) { const y = HIGH + 0.02 - Math.sin(fall) * t * RAMP; q.top = y + up; q.y = y - 0.6; }
  }
  /** Where a craft lies alongside, and where its lines go: on one side of the landing, some way along it. */
  berth(side: 1 | -1, along: number, half: number): { x: number; z: number; yaw: number } { const p = this.at(side * (RAFT.half + 0.10 + half), 0, this.out + along, new THREE.Vector3()); return { x: p.x, z: p.z, yaw: this.plan.yaw }; }
  cleat(i: number, side: 1 | -1, end: 1 | -1, out: THREE.Vector3): THREE.Vector3 { return out.set(side * (RAFT.half - 0.10), FREE + 0.05, end * 1.1).applyMatrix4(this.rafts[Math.max(0, Math.min(RAFT.count - 1, i))]!); }
}
const V1 = new THREE.Vector3(), Q1 = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
