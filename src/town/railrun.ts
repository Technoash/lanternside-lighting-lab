// How a train runs, without a picture: the line it runs along, where on it the train is at any moment, its doors, its brake.
// Nothing here is added up from tick to tick. All that is ever decided is an event with a time on it (it leaves, a door goes
// back for somebody, the brake goes in), and where the train is and how far open each door is follows from the last of them
// and the clock. So a machine that is told the events, sooner or later, however fast it draws, has the train in the same
// place as the one that made them; and the whole of it, for somebody who joins, is the few numbers of `RailState`.
// Buses and trams are meant to run on the same: a line, a clock, doors that go back.

/** Along the line: so many metres straight, or round a bend of so many metres' radius (to the left of who goes along it if it is above nought). */
export interface Piece { long: number; radius?: number }
/** A place on the line: where, and the way it goes there: yaw nought looks along +z, as everybody's does. */
export interface Spot { x: number; z: number; yaw: number }
export class Line {
  readonly long: number; private readonly from: { s: number; at: Spot; p: Piece }[] = [];
  constructor(start: Spot, pieces: readonly Piece[]) { let s = 0, at = { ...start }; for (const p of pieces) { this.from.push({ s, at, p }); at = Line.on(at, p, p.long); s += p.long; } this.long = s; }
  private static on(a: Spot, p: Piece, d: number): Spot { if (!p.radius) return { x: a.x + Math.sin(a.yaw) * d, z: a.z + Math.cos(a.yaw) * d, yaw: a.yaw }; const r = p.radius, yaw = a.yaw + d / r; return { x: a.x + r * (Math.cos(a.yaw) - Math.cos(yaw)), z: a.z + r * (Math.sin(yaw) - Math.sin(a.yaw)), yaw }; }
  /** Past its ends it goes on as it was going. */
  at(s: number): Spot { let k = 0; while (k + 1 < this.from.length && this.from[k + 1]!.s <= s) k++; const f = this.from[k]!; return Line.on(f.at, f.p, s - f.s); }
  /** Where along it a place is nearest, and how far off to its left. */
  near(x: number, z: number): { s: number; off: number } {
    let best = { s: 0, off: Infinity }, least = Infinity; const last = this.from.length - 1; this.from.forEach(({ s, at: a, p }, k) => { const dx = x - a.x, dz = z - a.z; let d: number; if (!p.radius) d = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw); else { const r = p.radius, u = dx * Math.cos(a.yaw) - dz * Math.sin(a.yaw) - r, w = dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw); /* Seen from the bend's middle. */ d = Math.abs(r) * Math.atan2(w, -Math.sign(r) * u); }
      const on = Math.min(k === last ? Infinity : p.long, Math.max(k ? 0 : -Infinity, d)), q = Line.on(a, p, on), ex = x - q.x, ez = z - q.z, far = Math.hypot(ex, ez); if (far < least) { least = far; best = { s: s + on, off: ex * Math.cos(q.yaw) - ez * Math.sin(q.yaw) }; } }); return best;
  }
  /** Something long that stands on the line by two points of it, `half` metres before and behind its middle: a car on its two bogies. */
  carried(s: number, half: number): Spot { const a = this.at(s - half), b = this.at(s + half); return { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(b.x - a.x, b.z - a.z) }; }
}

/** How hard it pulls and brakes: metres a second, a second squared, and how fast either comes on, a second cubed. */
export interface Pull { speed: number; up: number; down: number; ease: number; /** The brake for when somebody is in the way, and how fast that comes on. */ hard: number; bite: number }
/** A stretch of time in which the pull changes evenly: from then on, so long, beginning with this speed and this pull, `s` metres on. */
interface Bit { t: number; long: number; s: number; v: number; a: number; j: number }
/** Where it is, how fast it goes and how hard it is pulled, along the way it goes. */ export interface Moved { s: number; v: number; a: number }
/** A movement made of such stretches, which ends at a stand. */
export class Glide {
  readonly bits: Bit[] = []; /** Seconds and metres of it. */ long = 0; far = 0;
  constructor(v: number, a: number, steps: readonly (readonly [number, number])[]) { let t = 0, s = 0; for (const [long, j] of steps) { if (!(long > 0)) continue; this.bits.push({ t, long, s, v, a, j }); s += v * long + (a * long * long) / 2 + (j * long * long * long) / 6; v += a * long + (j * long * long) / 2; a += j * long; t += long; } this.long = t; this.far = s; }
  at(t: number): Moved { const first = this.bits[0]; if (!first || t >= this.long) return { s: this.far, v: 0, a: 0 }; if (t <= 0) return { s: 0, v: first.v, a: first.a }; let k = 0; while (k + 1 < this.bits.length && this.bits[k + 1]!.t <= t) k++; const b = this.bits[k]!, d = t - b.t; return { s: b.s + b.v * d + (b.a * d * d) / 2 + (b.j * d * d * d) / 6, v: b.v + b.a * d + (b.j * d * d) / 2, a: b.a + b.j * d }; }
}
/** From a stand to so fast, or back: how long the pull takes to come on, and holds; it is let off as it came on. */
const ramp = (v: number, a: number, j: number): [number, number] => { const on = v * j < a * a ? Math.sqrt(v / j) : a / j; return [on, on > 0 ? Math.max(0, v / (on * j) - on) : 0]; }, metres = (v: number, a: number, j: number): number => { const [on, hold] = ramp(v, a, j); return (v * (2 * on + hold)) / 2; };
/** From a stand to a stand, `far` metres on. */
export function leg(far: number, p: Pull): Glide {
  let v = p.speed; const both = (w: number): number => metres(w, p.up, p.ease) + metres(w, p.down, p.ease);
  if (both(v) > far) { let lo = 0; for (let i = 0; i < 60; i++) { const mid = (lo + v) / 2; if (both(mid) > far) v = mid; else lo = mid; } v = lo; } if (v <= 0) return new Glide(0, 0, []);
  const [a, b] = ramp(v, p.up, p.ease), [c, d] = ramp(v, p.down, p.ease), j = p.ease; return new Glide(0, 0, [[a, j], [b, 0], [a, -j], [Math.max(0, (far - both(v)) / v), 0], [c, -j], [d, 0], [c, j]]);
}
/** The hard brake, from whatever it was doing: it comes on, holds, and lets off as the train comes to a stand. */
export function brake(v: number, a: number, p: Pull): Glide {
  if (v <= 0) return new Glide(0, 0, []); const j = p.bite, most = Math.sqrt(Math.max(0, j * v + (a * a) / 2)), h = Math.min(p.hard, most); return new Glide(v, a, [[(a + h) / j, -j], [h < p.hard ? 0 : (v + (a * a) / (2 * j)) / h - h / j, 0], [h / j, j]]);
}

/** Everything about a train and its line that does not change. */
export interface RailPlan {
  id: string; pull: Pull; /** Where its middle stands at each stop, along the line, and the side the platform is on: 1 to the left of who looks along the line (their +x), -1 to the right. */ stops: { name: string; s: number; side: 1 | -1 }[];
  /** Metres from its middle to either nose. */ half: number; /** Doorways on one side. */ doors: number;
  /** Seconds: from standing until the doors part, how long they take, how long they stand open at least, how long before they shut they say so, how long shutting takes, and from locked until it moves. */ times: { wait: number; open: number; dwell: number; warn: number; shut: number; lock: number };
  /** A door that met somebody goes back, stands so long and tries again; after so many times it stands open longer. */ back: { wait: number; tries: number; long: number };
}
/** One doorway: at `t` it was `from` open (0 to 1) and began to open; at `shuts` it begins to shut, unless something is said before. */
export interface Leaf { t: number; from: number; shuts: number; met: number }
/** All that a train is, at any time after `t`: small, plain, and enough for somebody who has only now come. */
export interface RailState {
  /** How many events have been. */ n: number; /** "stand": at a stop, with its doors. "go": on a leg. "brake": braking hard, and then standing between stops. */ does: "stand" | "go" | "brake"; /** Since when. */ t: number;
  /** Where its middle was then, how fast it went along the line and how hard it was pulled (both with a sign), and where the leg ends. */ s: number; v: number; a: number; to: number; /** The stop it stands at, or goes to. */ stop: number; /** The way it goes through its stops. */ way: 1 | -1; leaves: Leaf[];
}
export type RailEvent = { n: number; t: number } & ({ do: "go"; s: number; stop: number; way: 1 | -1 } | { do: "arrive" } | { do: "back"; door: number } | { do: "brake"; s: number; v: number; a: number });
const clamp = (v: number): number => Math.min(1, Math.max(0, v));

const opened = (p: RailPlan, t: number): Leaf[] => Array.from({ length: p.doors }, () => ({ t: t + p.times.wait, from: 0, shuts: t + p.times.wait + p.times.open + p.times.dwell, met: 0 }));
export const begin = (p: RailPlan, stop = 0, t = 0): RailState => ({ n: 0, does: "stand", t, s: p.stops[stop]!.s, v: 0, a: 0, to: p.stops[stop]!.s, stop, way: stop + 1 < p.stops.length ? 1 : -1, leaves: opened(p, t) });
/** The state after an event. Told one twice, or an old one, it stays as it is. */
export function told(p: RailPlan, was: RailState, e: RailEvent): RailState {
  if (e.n !== was.n + 1) return was; const n = e.n;
  if (e.do === "go") return { n, does: "go", t: e.t, s: e.s, v: 0, a: 0, to: p.stops[e.stop]!.s, stop: e.stop, way: e.way, leaves: was.leaves.map(() => ({ t: e.t, from: 0, shuts: e.t - 1e9, met: 0 })) };
  if (e.do === "brake") return { ...was, n, does: "brake", t: e.t, s: e.s, v: e.v, a: e.a };
  if (e.do === "arrive") return { ...was, n, does: "stand", t: e.t, s: was.to, v: 0, a: 0, leaves: opened(p, e.t) };
  return { ...was, n, leaves: was.leaves.map((l, k) => { if (k !== e.door) return l; const from = leafAt(p, l, e.t), met = l.met + 1; return { t: e.t, from, met, shuts: e.t + (1 - from) * p.times.open + (met > p.back.tries ? p.back.long : p.back.wait) }; }) };
}
/** As far as it will be open when it begins to shut. */ const most = (p: RailPlan, l: Leaf): number => clamp(l.from + Math.max(0, l.shuts - l.t) / p.times.open);
/** How far open a doorway is. */
export function leafAt(p: RailPlan, l: Leaf, t: number): number { return t <= l.shuts ? clamp(l.from + Math.max(0, t - l.t) / p.times.open) : clamp(most(p, l) - (t - l.shuts) / p.times.shut); }
/** When it will be shut if nothing comes between. */ const shutBy = (p: RailPlan, l: Leaf): number => l.shuts + most(p, l) * p.times.shut;

const glides = new WeakMap<RailState, Glide>(), signOf = (r: RailState): number => Math.sign(r.v) || Math.sign(r.to - r.s) || 1;
/** The movement the train is in, worked out once for each state; null while it stands at a stop. */
export function glideOf(p: RailPlan, r: RailState): Glide | null { if (r.does === "stand") return null; let g = glides.get(r); if (!g) glides.set(r, (g = r.does === "go" ? leg(Math.abs(r.to - r.s), p.pull) : brake(Math.abs(r.v), r.a * signOf(r), p.pull))); return g; }
/** Where the train's middle is along the line, and its speed and pull, with a sign: above nought the way the line is counted. */
export function placeOf(p: RailPlan, r: RailState, t: number): Moved { const g = glideOf(p, r); if (!g) return { s: r.s, v: 0, a: 0 }; const d = signOf(r), m = g.at(t - r.t); return { s: r.does === "go" && t - r.t >= g.long ? r.to : r.s + d * m.s, v: d * m.v, a: d * m.a }; }
/** Metres it still needs to come to a stand if the hard brake goes in now. */
export const stopsIn = (p: RailPlan, m: Moved): number => brake(Math.abs(m.v), m.a * (Math.sign(m.v) || 1), p.pull).far;
/** Is it saying that its doors are about to shut, or are they shutting? */ export const warns = (p: RailPlan, r: RailState, t: number): boolean => r.does === "stand" && r.leaves.some((l) => t > l.shuts - p.times.warn && leafAt(p, l, t) > 0);

/** What is seen from the train, by whoever decides: is somebody in that doorway, and how far before the nose, on the way it looks, is the nearest body on the track (Infinity: none)? */
export interface Sees { inDoor(door: number): boolean; ahead(way: 1 | -1, nose: number): number }
/** Before it goes on after a hard stop, the track has been clear so long, seconds; the least room it keeps before its nose, and how much it wants free to set off, metres. */ const CLEAR = 3, ROOM = 8, FREE = 40;
/** One that decides. Whoever only follows needs none of this: told(), and the clock. */
export class Rail {
  state: RailState; private since: number | null = null; /** Each event as it is made: for a sound, a voice, the wire. */ on: (e: RailEvent) => void = () => {};
  constructor(readonly plan: RailPlan, stop = 0, t = 0) { this.state = begin(plan, stop, t); }
  private say(e: RailEvent): void { this.state = told(this.plan, this.state, e); this.since = null; this.on(e); }
  /** Up to this moment. What follows from the clock alone is given its own time, not the time of the tick that saw it; so ticks may be as long or as uneven as they like. */
  step(t: number, sees: Sees): void {
    const p = this.plan;
    for (let guard = 0; guard < 8; guard++) {
      const r = this.state, n = r.n + 1;
      if (r.does === "go") {
        const end = r.t + glideOf(p, r)!.long; if (t >= end) { this.say({ n, t: end, do: "arrive" }); continue; }
        const m = placeOf(p, r, t), way = (Math.sign(r.to - r.s) || 1) as 1 | -1; if (Math.abs(m.v) > 0.01 && sees.ahead(way, m.s + way * p.half) < stopsIn(p, m) + ROOM) this.say({ n, t, do: "brake", ...m }); return;
      }
      if (r.does === "brake") {
        if (t < r.t + glideOf(p, r)!.long) return; const s = placeOf(p, r, t).s, way = (Math.sign(r.to - s) || 1) as 1 | -1; if (sees.ahead(way, s + way * p.half) < FREE) { this.since = null; return; }
        this.since ??= t; if (t - this.since < CLEAR) return; this.say({ n, t: this.since + CLEAR, do: "go", s, stop: r.stop, way: r.way }); continue;
      }
      // Standing: a door that is on its way shut and has somebody in it goes back.
      const met = r.leaves.findIndex((l, k) => t > l.shuts && leafAt(p, l, t) > 0 && sees.inDoor(k)); if (met >= 0) { this.say({ n, t, do: "back", door: met }); continue; }
      const off = Math.max(...r.leaves.map((l) => shutBy(p, l))) + p.times.lock; if (t < off || p.stops.length < 2) return;
      const way = p.stops[r.stop + r.way] ? r.way : (-r.way as 1 | -1), stop = r.stop + way, dir = (Math.sign(p.stops[stop]!.s - r.s) || 1) as 1 | -1; if (sees.ahead(dir, r.s + dir * p.half) < FREE) { this.since = t; return; }
      this.say({ n, t: this.since === null ? off : t, do: "go", s: r.s, stop, way });
    }
  }
}
