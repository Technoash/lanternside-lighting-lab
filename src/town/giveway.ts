// People who make room. Two bodies about to meet in a corridor each go a little to their own side and turn a shoulder, and
// whoever stands about does not do it in the middle of a narrow way or in a doorway. Sideways only, and never through
// anything: where somebody is going, and when, stays with whatever sent them there (town/between.ts).
import * as THREE from "three";
import { clear } from "./rise.js"; import { gate } from "./liftriders.js"; import type { LiftSpec } from "./types.js";
import type { Town } from "./town.js";
/** As much of somebody as this needs: a passer-by, or whoever is played. */
export interface Met { at: THREE.Vector3; vel: THREE.Vector3; /** Whoever is played: the way they are asked to go, metres a second. Brought to a stop against somebody they still ask, and that is when it counts. */ wants?: THREE.Vector3 }
/** How they mean to go. */ const means = (o: Met): THREE.Vector3 => (o.wants && o.wants.lengthSq() > 0.05 ? o.wants : o.vel);
export interface Giver extends Met { yaw: number; v: number }
/** What somebody is doing about it: how fast they go aside, how far their shoulders are turned, for whom, which way, and for how long yet if that one is lost sight of; when to look round again, and where they are easing to. */
export interface Give { x: number; z: number; twist: number; whom: Met["at"] | null; way: [number, number]; keep: number; look: number; ease: { x: number; z: number; far: number } | null }
export const giving = (): Give => ({ x: 0, z: 0, twist: 0, whom: null, way: [0, 0], keep: 0, look: 0, ease: null });
/** Middle to middle, as two pass without touching; from how many seconds off they see to it. */ const PASS = 0.62, SOON = 2.4;
/** Aside, and easing to a wall, metres a second. */ const ASIDE = 0.75, EASE = 0.35;
/** A way narrower than this is not stood about in the middle of; one narrower than the next is a doorway. From the wall, for whoever stands along it; and how far off a wall is looked for. */ const NARROW = 2.6, DOOR = 1.15, ALONG = 0.36, REACH = 1.8;
const clamp = THREE.MathUtils.clamp, O = new THREE.Vector3(), D = new THREE.Vector3(), I = new THREE.Vector3(), N = new THREE.Vector3();

/** May somebody be moved by this? By their errand: those who only stand about or stroll. Whoever is at a lift's button or door, in it, or getting on a moving stair has a place of their own there. */
export function loose(e: object): boolean { const q = e as { does?: string; on?: boolean; boards?: boolean }; return q.does !== undefined ? q.does === "stand" || q.does === "off" : !q.on && !q.boards; }
/** Of an errand by lift: how deep a place is in the room before its door that whoever comes out needs, metres; 0 outside it. */
function doorway(e: object, x: number, y: number, z: number): number { const h = (e as { home?: { at: THREE.Vector3; spec: Pick<LiftSpec, "door" | "stops" | "car">; into(p: THREE.Vector3, to?: THREE.Vector3): THREE.Vector3 } }).home; if (!h) return 0; const q = h.into(O.set(x, y, z), I), k = h.spec.stops.findIndex((s) => Math.abs(s.y + h.at.y - y) < 0.3), { g, x: mid, w } = gate(h.spec, k), on = q.z * g /* out of the end that opens on this floor */, s = w / 2 + 0.1 - Math.abs(q.x - mid), out = 0.6 - (on - h.spec.car.d / 2); return on < -h.spec.car.d / 2 ? 0 : Math.max(0, Math.min(s, out)); }

/** Is there room for a body that much further that way? Bars too, which rays go between; and nobody else is stepped into. */
function room(town: Town, e: object, at: THREE.Vector3, x: number, z: number, far: number, others: readonly Met[]): boolean {
  const tx = at.x + x * far, tz = at.z + z * far; if (others.some((o) => o.at !== at && Math.abs(o.at.y - at.y) < 1.2 && Math.hypot(o.at.x - tx, o.at.z - tz) < Math.min(0.5, Math.hypot(o.at.x - at.x, o.at.z - at.z) - 0.005))) return false;
  const deep = doorway(e, tx, at.y, tz); if ((deep > 0 && deep >= doorway(e, at.x, at.y, at.z)) || !clear(town, at, x, z, far)) return false; /* Floor under the whole of them. */ if (!town.cast(O.set(tx + x * 0.2, at.y + 0.6, tz + z * 0.2), D.set(0, -1, 0), 1.1)) return false;
  for (const up of [0.72, 1.05]) { const q = town.near(O.set(tx, at.y + up, tz), 0.28, N); if (q && Math.hypot(tx - q.x, tz - q.z) < Math.hypot(at.x - q.x, at.z - q.z)) return false; } return true;
}
const reach = (town: Town, x: number, y: number, z: number, dx: number, dz: number): number => { let d = REACH; for (const up of [0.45, 1.1]) d = Math.min(d, town.wall(O.set(x, y + up, z), D.set(dx, 0, dz), REACH) ?? REACH); return d; };
/** The narrowest way across a place: how wide, along which line, and how far to each end of it. */
function across(town: Town, x: number, y: number, z: number): { wide: number; x: number; z: number; a: number; b: number } {
  let best = { wide: 9, x: 1, z: 0, a: REACH, b: REACH }; for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 8, dx = Math.sin(t), dz = Math.cos(t), a = reach(town, x, y, z, dx, dz), b = reach(town, x, y, z, -dx, -dz); if (a < REACH && b < REACH && a + b < best.wide) best = { wide: a + b, x: dx, z: dz, a, b }; } return best;
}
/** Where whoever stands here had better stand: along the nearer wall, or out of the doorway; null where they are well. */
function better(town: Town, e: object, p: Met, others: readonly Met[]): Give["ease"] {
  const w = across(town, p.at.x, p.at.y, p.at.z); if (w.wide > NARROW) return null;
  if (w.wide < DOOR) { let to: Give["ease"] = null, most = w.wide + 0.3; for (const s of [1, -1]) for (const far of [0.8, 1.3]) { const x = -w.z * s, z = w.x * s; if (!room(town, e, p.at, x, z, far, others)) break; const q = across(town, p.at.x + x * far, p.at.y, p.at.z + z * far).wide; if (q > most) { most = q; to = { x, z, far }; } } if (to) return to; }
  for (const s of w.a < w.b ? [1, -1] : [-1, 1]) { const far = (s > 0 ? w.a : w.b) - ALONG; if (far < 0.06) return null; if (room(town, e, p.at, w.x * s, w.z * s, far, others)) return { x: w.x * s, z: w.z * s, far }; } return null;
}

/** How wide somebody is to whoever walks into them, from the middle: less with a shoulder turned. */ export const girth = (g: Give): number => 0.22 - 0.1 * Math.min(1, Math.abs(g.twist) / 0.5);

/** Once a tick, after whatever moves them has. `walks`: they are on their way somewhere, whether or not they have been brought to a stop; `left`: how far they still have to go, as nobody is met beyond that. */
export function giveWay(town: Town, p: Giver, g: Give, e: object, walks: boolean, dt: number, others: readonly Met[], left = 9): void {
  if (dt <= 0) return; const face = p.yaw - g.twist, fx = Math.sin(face), fz = Math.cos(face), go = walks ? Math.max(p.v, 0.7) : 0; let when = walks ? Math.min(SOON, Math.max(0, left - 0.3) / go) : SOON, whom: Met["at"] | null = null, ax = 0, az = 0, tx = 0, tz = 0, twist = 0;
  for (const o of others) {
    if (o.at === p.at || Math.abs(o.at.y - p.at.y) > 0.9) continue; const x = o.at.x - p.at.x, z = o.at.z - p.at.z, d = Math.hypot(x, z); if (d > 4) continue;
    const to = means(o), wx = to.x - fx * go, wz = to.z - fz * go, w = Math.hypot(wx, wz), t = w < 0.2 ? -1 : -(x * wx + z * wz) / (w * w); /* Side by side with whoever they made room for: as they are until that one is by. */ if (o.at === g.whom && d < 0.75) { when = 0; whom = o.at; g.keep = 0.4; continue; }
    if (t <= 0 || t >= when) continue; const cx = x + wx * t, cz = z + wz * t, m = Math.hypot(cx, cz); if (m >= PASS && o.at !== g.whom) continue; when = t; whom = o.at; if (o.at === g.whom) continue;
    /* Away from where the other goes by. Straight at one another, or nearly: each to their own left, as cars go. */ const ux = walks ? fx : -wx / w, uz = walks ? fz : -wz / w, on = cx * uz - cz * ux, s = on > 0.12 ? -1 : 1; ax = uz * s; az = -ux * s;
  }
  if (whom) {
    if (whom !== g.whom) { if (!room(town, e, p.at, ax, az, 0.12, others) && room(town, e, p.at, -ax, -az, 0.3, others)) { ax = -ax; az = -az; } g.whom = whom; g.way = [ax, az]; } [ax, az] = g.way; g.keep = 0.4; g.look = 0.6; g.ease = null;
    /* How far to their side of the other they are already. */ const has = -((whom.x - p.at.x) * ax + (whom.z - p.at.z) * az), need = PASS + 0.04 - has, ok = need > 0.02 && room(town, e, p.at, ax, az, Math.min(need, 0.06), others); if (ok) { const v = ASIDE * clamp(need / 0.2, 0.2, 1); tx = ax * v; tz = az * v; }
    /* The chest towards whoever goes by, more so where there is no more room to give. */ if (when < 1.3 && need > 0.02) twist = (ax * fz - az * fx >= 0 ? -1 : 1) * (walks ? 0.5 : 0.95) * clamp(need / 0.2, 0.4, 1);
  } else if ((g.keep -= dt) > 0) twist = g.twist;
  else if (walks) g.ease = null;
  else {
    if ((g.look -= dt) <= 0 && !g.ease) { g.look = 0.8; g.ease = better(town, e, p, others); }
    if (g.ease) { const q = g.ease; if (q.far <= 0.01) g.ease = null; else { const v = Math.min(EASE, q.far * 3 + 0.05); tx = q.x * v; tz = q.z * v; } }
  }
  if (g.keep <= 0) g.whom = null; const k = 1 - Math.exp(-9 * dt); g.x += (tx - g.x) * k; g.z += (tz - g.z) * k; const turn = clamp(twist - g.twist, -2.2 * dt, 2.2 * dt); g.twist += turn; p.yaw += turn;
  const v = Math.hypot(g.x, g.z), far = v * dt; if (v < 0.02) return; if (!room(town, e, p.at, g.x / v, g.z / v, far, others)) { g.x = g.z = 0; if (g.ease) { g.ease = null; g.look = 2; } return; }
  p.at.x += g.x * dt; p.at.z += g.z * dt; p.vel.x += g.x; p.vel.z += g.z; if (g.ease) g.ease.far -= far; /* Their feet go with it. */ if (!walks) p.v = Math.max(p.v, Math.min(v, 0.5));
}
/** Those who stand to an errand of their own (at a lift's button or doors, in its car, at a shelf or a till, about to get on a moving stair) let nobody else move them, but step aside for whoever is played, and go back to it once that one is by. */
const STANDS = new Set(["plate", "wait", "ride", "queue", "pay"]);
function aside(town: Town, p: Giver, g: Give, e: object, dt: number, others: readonly Met[], move: () => boolean): boolean | null {
  const q = e as { does?: string; on?: boolean; ride?: object; sits?: boolean; local?: THREE.Vector3; cab?: { into(p: THREE.Vector3, to?: THREE.Vector3): THREE.Vector3 } | null }, rides = q.does === "ride"; const near = (far: number): Met[] => others.filter((o) => o.wants && o.wants.lengthSq() > 0.05 && Math.abs(o.at.y - p.at.y) < 0.9 && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < far);
  /* On a moving stair they stand to their side of it already: they turn a shoulder, chest to whoever squeezes by. */ if (q.does === undefined && q.on && q.ride) { const o = near(1.3)[0]; if (!o && Math.abs(g.twist) < 0.01) return null; p.yaw -= g.twist; const goes = move(); const on = o ? (o.at.x - p.at.x) * Math.cos(p.yaw) - (o.at.z - p.at.z) * Math.sin(p.yaw) : 0; g.twist += clamp((o ? Math.sign(on || 1) * 0.9 : 0) - g.twist, -2.2 * dt, 2.2 * dt); p.yaw += g.twist; return goes; }
  if (q.sits || (q.does !== undefined ? !(STANDS.has(q.does) || (q.does === "stand" && "shop" in q)) || (rides && !q.cab) : q.on)) return null;
  const me = near(2.6); if (!me.length) return null;
  /* Out of the way already, they stay out of it; in a car they are carried whatever they do. */ let goes = true; p.yaw -= g.twist; if (rides || !g.whom) goes = move(); else { p.v = Math.max(0, p.v - 3.2 * dt); (p as { turn?: number }).turn = 0; p.vel.set(0, 0, 0); } p.yaw += g.twist; if (!goes) return false;
  const x = p.at.x, z = p.at.z; g.look = 1; g.ease = null; giveWay(town, p, g, rides ? {} : e, false, dt, me); if (rides && (p.at.x !== x || p.at.z !== z)) { q.cab!.into(p.at, I); q.local!.x = I.x; q.local!.z = I.z; } return true;
}
/** The same for somebody on an errand, whatever it is: `move` is what moves them on, and says whether they are still about it. They are told of as they face, not as their shoulders are. */
export function onErrand(town: Town, p: Giver, g: Give, e: object, dt: number, others: readonly Met[], move: () => boolean): boolean {
  if (dt > 0 && (!loose(e) || /* at a shelf they have a place of their own too */ "shop" in e)) { const done = aside(town, p, g, e, dt, others, move); if (done !== null) return done; } p.yaw -= g.twist; const goes = move(); p.yaw += g.twist; if (!goes || dt <= 0) return goes; const q = e as { does?: string; path?: { x: number; z: number }[] }, to = q.path?.[0];
  if (loose(e)) giveWay(town, p, g, e, q.does !== undefined ? q.does === "off" : to !== undefined, dt, others, to ? Math.hypot(to.x - p.at.x, to.z - p.at.z) : 0); else { const k = g.twist * (1 - Math.exp(-6 * dt)); g.twist -= k; p.yaw -= k; g.x = g.z = 0; g.whom = g.ease = null; } return goes;
}
/** May somebody be left standing at a place for good? Not in a doorway, or in a passage as narrow as one. */
export const standable = (town: Town, at: THREE.Vector3): boolean => across(town, at.x, at.y, at.z).wide >= DOOR;
