// How an escalator moves and what it does to whoever is on it: plain numbers in, plain numbers out, the same as
// the maker's own (kit/escalator-run.mjs there; tests/escalators.test.ts holds the two together). Nothing in the
// motion knows a clock or a random number, so a browser and a server given the same description and the same tick
// get the same answer, and one long jump gives what many short ones do.
//
// Places are in the escalator's own metres: s along the climb from the outer edge of the lower landing plate, y up
// from the lower floor, t across, to the right of somebody facing up. Drawn, that is x = t, y = y, z = -s, turned and
// stood by its description. Steps ride a closed chain, one every `pitch`; each is known by its number. `dist` is how
// far the chain has gone, up counted positive.
import * as THREE from "three";
import type { MeshBVH } from "three-mesh-bvh";
import { Frame, type Rider } from "./frames.js";

/** The way one escalator is made, as its description has it: all that its motion asks. */
export interface Run {
  speed: number; accel: number; pitch: number; depth: number; steps: number; rise: number; length: number; half: number; sink: number; lip: number; heel: number; toe: number;
  /** Where the combs are. */ comb: number[]; cos: number; sin: number; turn: number; wheel: number; chain: number; top: number; from: number; to: number;
  bend: { at: number[]; r: number[] }; slope: { s: number; y: number; long: number };
  rail: { ends: number[]; newel: number; high: number; thick: number; in: number; long: number; seen: number; loop: number };
}
/** At time t it had gone `dist`, went at `v`, and was told to go at `to`. */ export interface Belt { t: number; dist: number; v: number; to: number }
/** A place on a path, and the cosine and sine of the way it goes there. */ export interface Point { s: number; y: number; c: number; n: number }
export interface Place { s: number; t: number }
export interface Floor { y: number; on: "plate" | "step"; k: number | null; v: [number, number] }

const mod = (a: number, n: number): number => a - n * Math.floor(a / n);
const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

// ---- The belt: how far it has gone. A belt is { t, dist, v, to }: at time t it had gone `dist`, went at `v`, and was
// told to go at `to`. Times are in seconds: whoever steps it gives tick / rate.

/** A belt at rest, or already running the way it is told (1 up, -1 down, 0 still). */
export const belt = (run: Run, way = 0, t = 0): Belt => ({ t, dist: 0, v: way * run.speed, to: way * run.speed });
/** How far it has gone at time t, and how fast it goes. */
export function beltAt(run: Run, b: Belt, t: number): { dist: number; v: number } {
  const dt = Math.max(0, t - b.t), dv = b.to - b.v, ramp = Math.abs(dv) / run.accel;
  if (dt >= ramp) return { dist: b.dist + ((b.v + b.to) / 2) * ramp + b.to * (dt - ramp), v: b.to };
  const a = Math.sign(dv) * run.accel;
  return { dist: b.dist + b.v * dt + (a * dt * dt) / 2, v: b.v + a * dt };
}
/**
 * Told at time t to go up (1), down (-1) or stop (0): the belt from then on. It is never thrown into reverse: told to
 * go the other way while it moves, it stops, and has to be told again.
 */
export function command(run: Run, b: Belt, t: number, way: number): Belt {
  const { dist, v } = beltAt(run, b, t), turn = way !== 0 && Math.abs(v) > 1e-9 && Math.sign(v) !== way;
  return { t, dist, v, to: turn ? 0 : way * run.speed };
}

// ---- The chain's path. The run people see: level, a bend, the slope, a bend, level. Then round the upper wheel, back
// underneath, and round the lower one. The point that rides it is the middle of a step's tread.

/** The top of the chain q metres along it: { s, y, c, n }, c and n the cosine and sine of its slope. */
function along(run: Run, q: number): Point {
  const { from, bend, slope } = run, a = bend.at[0] - from, A = run.turn;
  if (q <= a) return { s: from + q, y: 0, c: 1, n: 0 };
  let r = q - a; const la = bend.r[0] * A;
  if (r < la) { const f = r / bend.r[0]; return { s: bend.at[0] + bend.r[0] * Math.sin(f), y: bend.r[0] * (1 - Math.cos(f)), c: Math.cos(f), n: Math.sin(f) }; }
  r -= la;
  if (r < slope.long) return { s: slope.s + r * run.cos, y: slope.y + r * run.sin, c: run.cos, n: run.sin };
  r -= slope.long; const lb = bend.r[1] * A;
  if (r < lb) { const f = (lb - r) / bend.r[1]; return { s: bend.at[1] - bend.r[1] * Math.sin(f), y: run.rise - bend.r[1] * (1 - Math.cos(f)), c: Math.cos(f), n: Math.sin(f) }; }
  return { s: bend.at[1] + r - lb, y: run.rise, c: 1, n: 0 };
}
/** The other way about: how far along the chain's top the place s is. */
export function chainAt(run: Run, s: number): number {
  const { from, bend, slope } = run, A = run.turn, a = bend.at[0] - from, la = bend.r[0] * A, lb = bend.r[1] * A;
  if (s <= bend.at[0]) return s - from;
  if (s < slope.s) return a + bend.r[0] * Math.asin(clamp((s - bend.at[0]) / bend.r[0], 0, 1));
  const end = slope.s + slope.long * run.cos;
  if (s <= end) return a + la + (s - slope.s) / run.cos;
  if (s < bend.at[1]) return a + la + slope.long + lb - bend.r[1] * Math.asin(clamp((bend.at[1] - s) / bend.r[1], 0, 1));
  return a + la + slope.long + lb + (s - bend.at[1]);
}
/** The height of the chain's top line over s, and its slope. */
export const lineAt = (run: Run, s: number): Point => along(run, chainAt(run, s));
/** The line the steps' front edges touch: rails, glass, skirts and the underside all follow it. */
export const noseAt = (run: Run, s: number): Point => lineAt(run, s + run.depth / 2);

/** Any place on the closed chain: { s, y, pitch, top }: pitch is how far the step is turned over (level all along the top). */
export function chainPose(run: Run, q: number): { s: number; y: number; pitch: number; top: boolean } {
  q = mod(q, run.chain); const w = run.wheel, half = Math.PI * w, top = run.top;
  if (q < top) { const p = along(run, q); return { s: p.s, y: p.y, pitch: 0, top: true }; }
  q -= top;
  if (q < half) { const f = q / w; return { s: run.to + w * Math.sin(f), y: run.rise - w * (1 - Math.cos(f)), pitch: -f, top: false }; }
  q -= half;
  if (q < top) { const p = along(run, top - q); return { s: p.s, y: p.y - 2 * w, pitch: -Math.PI + Math.atan2(p.n, p.c), top: false }; }
  const f = (q - top) / w;
  return { s: run.from - w * Math.sin(f), y: -w * (1 + Math.cos(f)), pitch: -Math.PI - f, top: false };
}
/** Step k when the chain has gone `dist`: the middle of its tread, its pitch, and whether any of it shows between the combs. */
export function stepAt(run: Run, dist: number, k: number): { k: number; s: number; y: number; pitch: number; shown: boolean } {
  const p = chainPose(run, dist + k * run.pitch), h = run.depth / 2;
  return { k, s: p.s, y: p.y - run.sink, pitch: p.pitch, shown: p.top && p.s + h > run.comb[0] && p.s - h < run.comb[1] };
}
/** The steps that show, foot to head: what is to be drawn, and what is solid of what moves. */
export function stepsShown(run: Run, dist: number): { k: number; s: number; y: number }[] {
  const h = run.depth / 2, phase = mod(dist, run.pitch), whole = Math.floor(dist / run.pitch), out: { k: number; s: number; y: number }[] = [];
  for (let m = Math.ceil((chainAt(run, run.comb[0] - h) - phase) / run.pitch); ; m++) {
    const q = phase + m * run.pitch, p = along(run, q);
    if (p.s - h >= run.comb[1]) return out;
    if (p.s + h > run.comb[0]) out.push({ k: mod(m - whole, run.steps), s: p.s, y: p.y - run.sink });
  }
}

// ---- What is under a foot.

/** The step whose tread is uppermost at s, as { k, q }: q is where on the chain it is. A gap belongs to the step above it. */
function under(run: Run, dist: number, s: number): { k: number; q: number } {
  const phase = mod(dist, run.pitch), m = Math.floor((chainAt(run, s + run.pitch - run.depth / 2) - phase) / run.pitch + 1e-9);
  return { k: mod(m - Math.floor(dist / run.pitch), run.steps), q: phase + m * run.pitch };
}
/** The landing plates and the combs' slope down to the steps, or null between the combs. */
function plate(run: Run, s: number): number | null {
  const [a, b] = run.comb;
  if (s > a && s < b) return null;
  if (s < 0 || s > run.length) return null;
  return (s <= a ? 0 : run.rise) - run.sink * clamp(1 - (s <= a ? a - s : s - b) / run.lip, 0, 1);
}
/**
 * The floor at a place: { y, on: "plate" | "step", k, v: [along, up] } with the speed the floor goes at, or null off
 * the escalator. `speed` is the belt's now (beltAt().v).
 */
export function floorAt(run: Run, dist: number, speed: number, s: number, t = 0): Floor | null {
  if (Math.abs(t) > run.half) return null;
  const p = plate(run, s);
  if (p !== null) return { y: p, on: "plate", k: null, v: [0, 0] };
  if (s < 0 || s > run.length) return null;
  const { k, q } = under(run, dist, s), at = along(run, q);
  return { y: at.y - run.sink, on: "step", k, v: [speed * at.c, speed * at.n] };
}

// ---- Being carried.

/** How far up its tread somebody on the step at q may stand before the front of the next step is at their toes. */
const room = (run: Run, q: number): number => along(run, q + run.pitch).s - along(run, q).s - run.pitch + run.depth / 2 - run.toe;
/**
 * Somebody at `who` ({ s, t }) while the chain went from `d0` to `d1`: where they are then, { s, t, y, k, done }.
 * They stay on their step, on the spot of it they stood on; only where the next step closes over the back of a tread
 * are they pushed forward by it, as a riser does to a heel. At the far comb the step goes under and they are left
 * standing on the plate, `run.heel` past the comb's edge, with `done` true: from there they walk, or stand in the way.
 * `walk` ({ s, t }) is what they walked of themselves meanwhile, against the step they are on.
 */
export function carry(run: Run, who: Place, d0: number, d1: number, walk: Place | null = null): Place & { y: number | null; k: number | null; done: boolean } {
  const [a, b] = run.comb, gone = d1 - d0, stop = gone > 0 ? b + run.heel : a - run.heel;
  let s = who.s, done = false;
  if (gone !== 0 && Math.abs(who.t) <= run.half && s > (gone < 0 ? a - run.heel : a) && s < (gone > 0 ? b + run.heel : b)) {
    const st = under(run, d0, s), q1 = clamp(st.q + gone, 0, run.top);
    // The least room there was on the way: on the slope it is the same all along, in the bends it only grows or shrinks.
    let least = Math.min(room(run, st.q), room(run, q1)); const lo = run.bend.at[0] - run.from + run.bend.r[0] * run.turn, hi = lo + run.slope.long - run.pitch;
    if (hi > lo && Math.min(st.q, q1) < hi && Math.max(st.q, q1) > lo) least = Math.min(least, run.pitch * run.cos - run.pitch + run.depth / 2 - run.toe);
    // Somebody walking up into the next step's front is nearer to it than anybody stands: they are not put back, only kept as near.
    const u = s - along(run, st.q).s; s = along(run, q1).s + Math.min(u, Math.max(least, 0) + Math.max(0, u - room(run, st.q)));
    if (gone > 0 ? s >= stop : s <= stop) { s = stop; done = true; }
  }
  const t = clamp(who.t + (walk?.t ?? 0), -run.half, run.half);
  if (walk) s += walk.s;
  const f = floorAt(run, d1, 0, s, t);
  return { s, t, y: f ? f.y : null, k: f ? f.k : null, done };
}

/** Toes are to be this far from the edge before them, least and most, when somebody stands to be taken: not in the next step's front, nor heels in the last one's. */ const CLEAR = [0.15, 0.25] as const;
/** Whether somebody who will come to rest at s, facing up it (1) or down (-1), would stand well on their step, or has to go a little further. Off the steps anywhere will do. */
export function standsWell(run: Run, dist: number, s: number, faces: number): boolean {
  if (s <= run.comb[0]! || s >= run.comb[1]!) return true; const st = under(run, dist, s), h = run.depth / 2, lo = along(run, st.q).s - h, hi = along(run, st.q + run.pitch).s - h, ahead = faces > 0 ? hi - s : s - lo;
  return ahead > CLEAR[0] && ahead < CLEAR[1];
}

// ---- The handrail: a loop of its own that goes at the steps' speed, so a hand on it stays over the step it goes with.

/** A place on the rail's path u metres from where it comes out of the lower inlet: { s, y, c, n } (its middle; c, n the way it goes). */
export function railAt(run: Run, u: number): Point {
  const R = run.rail, r = R.newel, half = Math.PI * r; u = clamp(u, 0, R.seen);
  if (u < R.in) return { s: R.ends[0] + R.in - u, y: R.high - 2 * r, c: -1, n: 0 };
  u -= R.in;
  if (u < half) { const f = u / r; return { s: R.ends[0] - r * Math.sin(f), y: R.high - r - r * Math.cos(f), c: -Math.cos(f), n: Math.sin(f) }; }
  u -= half;
  if (u < R.long) { const p = along(run, chainAt(run, R.ends[0] + run.depth / 2) + u); return { s: p.s - run.depth / 2, y: p.y + R.high, c: p.c, n: p.n }; }
  u -= R.long;
  if (u < half) { const f = u / r; return { s: R.ends[1] + r * Math.sin(f), y: run.rise + R.high - r + r * Math.cos(f), c: Math.cos(f), n: -Math.sin(f) }; }
  return { s: R.ends[1] - (u - half), y: run.rise + R.high - 2 * r, c: -1, n: 0 };
}
/** Where a mark printed on the rail (u0 along the rubber) is now, or null while it is inside. */
export function railMark(run: Run, dist: number, u0: number): Point | null { const u = mod(u0 + dist, run.rail.loop); return u <= run.rail.seen ? railAt(run, u) : null; }
/** Where a hand rests beside somebody at s: the rail's upper face. */
export const handAt = (run: Run, s: number): number | null => (s < run.rail.ends[0] || s > run.rail.ends[1] ? null : noseAt(run, s).y + run.rail.high + run.rail.thick / 2);

// ---- For feet and rays (frames.ts).

/** The steps of one escalator as they are now, met as a mesh is, and worked out instead of looked up: what frames.ts asks of a shape and no more. */
class Treads {
  dist = 0; private spans: Span[] = []; private readonly hit = new THREE.Vector3(); private readonly face = { normal: new THREE.Vector3() };
  constructor(private readonly run: Run) { this.go(0, 0); }
  /** `way`: which way it goes. Where it brings people to, the first hand's breadth of the plate is still its own: there the last step sets them down clear of the comb. */
  go(dist: number, way: number): void { const r = this.run, [a, b] = r.comb as [number, number]; this.dist = dist; this.spans = stepsShown(r, dist).map((p) => this.span(p)); if (way > 0) this.spans.push([b, b + r.heel, r.rise - DEEP, r.rise + 0.0005]); else if (way < 0) this.spans.push([a - r.heel, a, -DEEP, 0.0005]); }
  getBoundingBox(b: THREE.Box3): THREE.Box3 { const r = this.run; b.min.set(-r.half, -DEEP - r.sink, -r.comb[1]! - r.heel); b.max.set(r.half, r.rise + 0.001, r.heel - r.comb[0]!); return b; }
  /** A step's box: along, and up. A hair is added in front and under the combs, so that nothing falls between two. */
  private span(p: { s: number; y: number }): Span { const h = this.run.depth / 2, [a, b] = this.run.comb as [number, number]; return [Math.max(a - 0.01, p.s - h - 0.006), Math.min(b + 0.01, p.s + h), p.y - DEEP, p.y]; }
  raycastFirst(ray: THREE.Ray): { distance: number; point: THREE.Vector3; face: { normal: THREE.Vector3 }; faceIndex: number } | null {
    const o = ray.origin, d = ray.direction, half = this.run.half; let best = Infinity;
    for (const [s0, s1, y0, y1] of this.spans) {
      let near = 0, far = best, axis = -1, sign = 1;
      for (const [k, x, v, lo, hi] of [[0, o.x, d.x, -half, half], [1, o.y, d.y, y0, y1], [2, o.z, d.z, -s1, -s0]] as const) {
        if (Math.abs(v) < 1e-9) { if (x < lo || x > hi) { far = -1; break; } continue; }
        const a = ((v > 0 ? lo : hi) - x) / v, b = ((v > 0 ? hi : lo) - x) / v; if (a > near) { near = a; axis = k; sign = v > 0 ? -1 : 1; } if (b < far) far = b; if (near >= far) break;
      }
      if (axis < 0 || near >= far || near >= best) continue; best = near; this.face.normal.set(0, 0, 0).setComponent(axis, sign);
    }
    return best < Infinity ? { distance: best, point: ray.at(best, this.hit), face: this.face, faceIndex: 0 } : null;
  }
  closestPointToPoint(p: THREE.Vector3, to: { point: THREE.Vector3; distance: number; faceIndex: number }, _least = 0, most = Infinity): typeof to | null {
    let best = most, met = false; for (const [s0, s1, y0, y1] of this.spans) { const x = clamp(p.x, -this.run.half, this.run.half), y = clamp(p.y, y0, y1), z = clamp(p.z, -s1, -s0), l = Math.hypot(p.x - x, p.y - y, p.z - z); if (l < best) { best = l; met = true; to.point.set(x, y, z); to.distance = l; to.faceIndex = 0; } } return met ? to : null;
  }
}
/** Along from and to, up from and to. */ type Span = [number, number, number, number];
/** How far down a step's front is met: more than one step rises over the next. */ const DEEP = 0.25;

/**
 * The moving part of an escalator as a floor that moves. The frame itself stays where the escalator stands: what goes is
 * the steps in it, each its own way, so whoever stands on them is taken by their own step and not with the frame. Walking
 * is theirs, laid on top; at the comb they are left on the plate.
 */
export class Steps extends Frame {
  private readonly treads: Treads; /** How far it has gone, now and the tick before. */ dist = 0; before = 0; private way = 0;
  constructor(id: string, readonly run: Run, at: THREE.Matrix4) { const t = new Treads(run); super(id, t as unknown as MeshBVH, "metal"); this.treads = t; this.local.copy(at); /* A step rises 23 cm, and somebody walking up is that much below their next one for a moment. */ this.hold = 0.24; }
  go(dist: number): void { this.before = this.dist; this.dist = dist; const way = Math.sign(dist - this.before); if (way || this.way) this.treads.go(dist, way); this.way = way; }
  override moved(out: THREE.Matrix4, r?: Rider): THREE.Matrix4 | null {
    if (!r || this.dist === this.before) return null; const run = this.run, who = { s: -r.place.z, t: r.place.x }, was = floorAt(run, this.before, 0, who.s, who.t); if (!was) return null;
    // Moved by as much as their step was, not put on it: a body still coming up on to the next one goes on doing so.
    const now = carry(run, who, this.before, this.dist); if (now.y === null) return null; WENT.set(0, now.y - was.y, who.s - now.s).transformDirection(this.now); const l = Math.hypot(now.y - was.y, who.s - now.s); return out.makeTranslation(WENT.x * l, WENT.y * l, WENT.z * l);
  }
}
const WENT = new THREE.Vector3();
