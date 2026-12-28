// What the town's own walls do to sound, felt out with a few rays a frame on the CPU: what is behind something, the way
// round a corner, how big and how hard the place is, whether there is a roof and what is on it. Everything here is late by
// a moment and rough; the engine smooths it. docs/AUDIO.md, section 4, has the sums.
import { ROOMS, type Acoustics, type Path, type Room } from "../acoustics.js";
import { clamp, lerp, type Vec3 } from "../model/math.js";

export interface Hit { distance: number; normal: Vec3; mat: string }
/** As much of the town as sound needs. */
export interface Walls {
  /** The nearest solid thing. */ cast(o: Vec3, d: Vec3, far: number): Hit | null;
  /** How far to a wall or a window. */ wall(o: Vec3, d: Vec3, far: number): number | null;
}
/** The share of sound each thing soaks up at a bounce, for the middle of talk; and how much more of the top it takes. Round
 *  figures from building acoustics tables, by the names in town/surfaces.ts. */
const SOAK: Record<string, [number, number]> = { asphalt: [0.06, 0], bark: [0.3, 0.2], brick: [0.05, 0.05], carpet: [0.35, 0.5], ceramic: [0.03, 0], cloth: [0.5, 0.6], concrete: [0.04, 0.02], dirt: [0.35, 0.3], foliage: [0.5, 0.6], glass: [0.06, 0], grass: [0.45, 0.6], gravel: [0.45, 0.4], metal: [0.05, 0], mud: [0.3, 0.3], paintedmetal: [0.06, 0], plaster: [0.10, 0.05], rock: [0.04, 0.02], sand: [0.4, 0.5], snow: [0.7, 0.8], water: [0.02, 0], wood: [0.13, 0.05] }, PLAIN: [number, number] = [0.08, 0.05];
const DIRECTIONS = 24, FAR = 70, BOUNCES = 4, POINTS = 5, SHY = 0.45;
/** Rays for the listener go out all round, evenly. */
const OUT: Vec3[] = Array.from({ length: DIRECTIONS }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / DIRECTIONS, r = Math.sqrt(1 - y * y), a = i * 2.399963; return { x: Math.cos(a) * r, y, z: Math.sin(a) * r }; });
/** Which quarter of the compass, in the order a bed's parts lie: south-west, north-west, north-east, south-east, with north as -z. */
export const quarterOf = (x: number, z: number): number => (z > 0 ? (x < 0 ? 0 : 3) : x < 0 ? 1 : 2);

interface Source { at: Vec3; size: number; met: number[]; point: number; /** The way round, and how long it is from here. */ via: Vec3 | null; round: number; tried: number; best: number; found: Vec3 | null; path: Path; fresh: boolean }
/** One of the listener's rays: how its first leg ended, and what the rest of it met. */
interface Feeler { metres: number; free: boolean; end: Vec3 | null; long: number; soaked: number; dull: number; legs: number }

export class RayAcoustics implements Acoustics {
  /** Milliseconds a frame it may take, and the most rays. */ budget = 0.3; most = 26;
  /** Rays cast last frame, and in all. */ cast = 0; total = 0;
  /** Is there something overhead, how high, of what, and how many floors: 0 is open sky. */ readonly over = { floors: 0, metres: 0, mat: "" };
  /** The share of upward rays that get away: 1 is a field, 0 a closed room. */ sky = 1;
  /** By quarter: the share of rays that get away, and how far the rest went. */ readonly open = [1, 1, 1, 1]; readonly reach = [FAR, FAR, FAR, FAR];
  /** Anything else that wants a ray now and then: called with a way to cast one, and says how many it used. */ also: ((cast: Walls["cast"]) => number) | null = null;
  private readonly sources = new Map<number, Source>(); private turn: number[] = []; private readonly feelers: (Feeler | null)[] = OUT.map(() => null); private n = 0; private phase = 0; private place: Room = { ...ROOMS.open }; private readonly here: Vec3 = { x: 0, y: 0, z: 0 }; private readonly way: Vec3 = { x: 0, y: 0, z: 0 }; private readonly from: Vec3 = { x: 0, y: 0, z: 0 }; private rounds = 0; private last = 0;
  private readonly walls: Walls; private readonly made: (mat: string) => string;
  constructor(walls: Walls, made: (mat: string) => string) { this.walls = walls; this.made = made; }
  /** Everything is known only once a whole round has gone out. */ get known(): boolean { return this.rounds > 0; }

  step(listener: Vec3, now: number): void {
    const jumped = Math.hypot(listener.x - this.here.x, listener.y - this.here.y, listener.z - this.here.z) > 4; this.here.x = listener.x; this.here.y = listener.y; this.here.z = listener.z;
    // Somewhere else altogether: what was known is worth nothing.
    if (jumped) { this.feelers.fill(null); this.rounds = 0; for (const s of this.sources.values()) { s.met.length = s.point = 0; s.via = null; s.found = null; s.best = Infinity; } }
    const dt = clamp(now - this.last, 0, 0.1); this.last = now; const until = performance.now() + this.budget; let used = 0; this.spare = 3; const most = jumped ? this.most * 2 : this.most;
    // Turn about: sources, the room, and the rest.
    for (let idle = 0; used < most && idle < 4 && performance.now() < until; ) { const k = (this.phase = (this.phase + 1) % 4), did = k === 0 || k === 2 ? this.look() : k === 1 ? this.feel() : (this.also?.((o, d, far) => this.walls.cast(o, d, far)) ?? 0); used += did; idle = did ? 0 : idle + 1; }
    this.cast = used; this.total += used; this.settle(dt);
  }
  path(id: number, at: Vec3, size: number, to: Vec3): Path {
    let s = this.sources.get(id); if (!s) { s = { at: { x: at.x, y: at.y, z: at.z }, size, met: [], point: 0, via: null, round: 0, tried: 0, best: Infinity, found: null, path: { blocked: 0, metres: 0, via: null }, fresh: true }; this.sources.set(id, s); this.turn.push(id); }
    s.at.x = at.x; s.at.y = at.y; s.at.z = at.z; s.size = size; const straight = Math.hypot(at.x - to.x, at.y - to.y, at.z - to.z), p = s.path;
    // A short sound is over before its turn comes: it gets one ray at once, down the middle, if there is any to spare.
    if (s.fresh) { s.fresh = false; if (straight < 60 && this.spare > 0) { this.spare--; s.met.push(this.blocks(s, 0)); s.point = 1; } }
    let shut = 0; for (const m of s.met) shut += m; shut = s.met.length ? shut / s.met.length : 0; p.via = null; p.metres = straight; p.blocked = shut;
    if (shut > 0.5 && s.via) { const long = Math.hypot(s.via.x - to.x, s.via.y - to.y, s.via.z - to.z) + s.round, much = clamp(0.1 + 0.38 * (long / Math.max(straight, 1) - 1), 0.1, 0.9); if (much < shut) { p.blocked = much; p.metres = long; p.via = s.via; } }
    return p;
  }
  private spare = 3;
  forget(id: number): void { if (this.sources.delete(id)) this.turn = this.turn.filter((x) => x !== id); }
  room(): Room { return this.place; }

  /** 1 for a wall between, half for a window, 0 for nothing. */
  private blocks(s: Source, point: number): number {
    // The middle, then left, right, over and under, as wide as the thing itself. Never at the ground it stands on.
    const { from, way, here } = this, wide = Math.max(0.35, s.size * 0.45), dx = s.at.x - here.x, dz = s.at.z - here.z, flat = Math.hypot(dx, dz) || 1, side = point === 1 ? wide : point === 2 ? -wide : 0, up = Math.max(0.35, s.size * 0.3) + (point === 3 ? wide : point === 4 ? -Math.min(wide, 0.2) : 0);
    from.x = here.x; from.y = here.y; from.z = here.z; way.x = dx - (dz / flat) * side; way.y = s.at.y + up - here.y; way.z = dz + (dx / flat) * side; const long = Math.hypot(way.x, way.y, way.z); if (long < SHY + 0.1) return 0; way.x /= long; way.y /= long; way.z /= long; return this.shut(from, way, long - SHY);
  }
  private shut(o: Vec3, d: Vec3, far: number): number { return this.walls.cast(o, d, far) ? 1 : this.walls.wall(o, d, far) !== null ? 0.5 : 0; }
  /** The next source in turn: one ray at it, and if it is hidden, one more for a way round. */
  private look(): number {
    const id = this.turn.shift(); if (id === undefined) return 0; this.turn.push(id); const s = this.sources.get(id)!; if (Math.hypot(s.at.x - this.here.x, s.at.z - this.here.z) > 140) return 0;
    s.met[s.point] = this.blocks(s, s.point); s.point = (s.point + 1) % POINTS; let n = 2, shut = 0; for (const m of s.met) shut += m ?? 0; if (shut / s.met.length <= 0.5) { s.via = null; return n; }
    // Anywhere the listener's own rays land can be seen from here. If the source can see it too, sound comes that way.
    for (let k = 0; k < 2; k++) {
      const p = this.feelers[s.tried]?.end; s.tried = (s.tried + 1) % DIRECTIONS; if (p) { const { from, way } = this, y = s.at.y + Math.max(0.35, s.size * 0.3); from.x = p.x; from.y = p.y; from.z = p.z; way.x = s.at.x - p.x; way.y = y - p.y; way.z = s.at.z - p.z; const long = Math.hypot(way.x, way.y, way.z), whole = long + Math.hypot(p.x - this.here.x, p.y - this.here.y, p.z - this.here.z); if (whole < s.best && long > SHY) { way.x /= long; way.y /= long; way.z /= long; n++; if (!this.walls.cast(from, way, long - SHY)) { s.best = whole; s.found = { x: p.x, y: p.y, z: p.z }; s.round = long; } } }
      if (s.tried === 0) { s.via = s.found; s.best = Infinity; s.found = null; } // A whole round: the shortest of them stands until the next.
    }
    return n;
  }
  /** One of the listener's rays, all its bounces at once. */
  private feel(): number {
    const i = this.n; this.n = (this.n + 5) % DIRECTIONS; if (this.n === 0) this.rounds++; const f = (this.feelers[i] ??= { metres: FAR, free: true, end: null, long: 0, soaked: 0, dull: 0, legs: 0 }), { from, way, here } = this, d0 = OUT[i];
    from.x = here.x; from.y = here.y; from.z = here.z; way.x = d0.x; way.y = d0.y; way.z = d0.z; f.long = f.soaked = f.dull = f.legs = 0; f.free = true; f.end = null; f.metres = FAR; let n = 0;
    for (let b = 0; b < BOUNCES; b++) {
      const h = this.walls.cast(from, way, FAR); n++; f.legs++; if (!h || !(h.distance >= 0)) { f.soaked += 1; f.long += FAR / 3; break; } const [soak, dull] = SOAK[this.made(h.mat)] ?? PLAIN; f.long += h.distance; f.soaked += soak; f.dull += dull;
      const back = Math.max(0, h.distance - 0.05); from.x += way.x * back; from.y += way.y * back; from.z += way.z * back; if (!b) { f.free = false; f.metres = h.distance; f.end = { x: from.x, y: from.y, z: from.z }; }
      const into = 2 * (way.x * h.normal.x + way.y * h.normal.y + way.z * h.normal.z); way.x -= into * h.normal.x; way.y -= into * h.normal.y; way.z -= into * h.normal.z; const l = Math.hypot(way.x, way.y, way.z); if (!(l > 0.5)) break; /* A sliver of a triangle has no side to bounce off. */ way.x /= l; way.y /= l; way.z /= l;
    }
    if (i % 6 === 0) n += this.roof(); return n;
  }
  private roof(): number {
    const { from, here } = this, up = { x: 0, y: 1, z: 0 }; from.x = here.x; from.y = here.y; from.z = here.z; let floors = 0, n = 0; for (; floors < 3; floors++) { const h = this.walls.cast(from, up, 40); n++; if (!h) break; if (!floors) { this.over.metres = h.distance; this.over.mat = h.mat; } from.y += h.distance + 0.7; /* Past the thickness of a floor. */ } this.over.floors = floors; return n;
  }
  /** What all the feelers say together. */
  private settle(dt: number): void {
    let long = 0, legs = 0, soaked = 0, dull = 0, shut = 0, n = 0, up = 0, away = 0; const open = [0, 0, 0, 0], all = [0, 0, 0, 0], reach = [0, 0, 0, 0];
    this.feelers.forEach((f, i) => { if (!f) return; const d = OUT[i]; n++; long += f.long; legs += f.legs; soaked += f.soaked; dull += f.dull; if (!f.free) shut++; if (d.y > 0.12) { up++; if (f.free) away++; } if (Math.abs(d.y) < 0.75) { const q = quarterOf(d.x, d.z); all[q]++; if (f.free) open[q]++; reach[q] += f.metres; } }); if (n < DIRECTIONS / 2) return;
    // Quick to follow, slow to settle: a second or so, as an ear takes a room.
    const k = this.rounds < 2 ? 1 : 1 - Math.exp(-dt / 0.5), L = long / legs, a = clamp(soaked / legs + 0.1 * clamp((shut / n - 0.8) / 0.2, 0, 1), 0.03, 0.97) /* A room has chairs, curtains and people in it, which these rays do not see. */, r = this.place; this.sky += ((up ? away / up : 1) - this.sky) * k; for (let q = 0; q < 4; q++) if (all[q]) { this.open[q] += (open[q] / all[q] - this.open[q]) * k; this.reach[q] += (reach[q] / all[q] - this.reach[q]) * k; }
    r.seconds = lerp(r.seconds, clamp((13.8 * L) / (343 * -Math.log(1 - a)), 0.15, 4), k); r.size = lerp(r.size, clamp(0.45 + L / 6, 0.4, 2.4), k); r.damping = lerp(r.damping, clamp(7500 * (1 - 1.6 * (dull / legs)), 1800, 7500), k); // Ground always sends some back; it is walls that make a place.
    r.enclosed = lerp(r.enclosed, clamp(((shut / n - 0.5) / 0.5) * 1.05, 0.03, 1), k);
  }
}
