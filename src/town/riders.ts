// Passers-by on escalators. Each comes up to the foot or the head of one from a few steps off, waits for a step to
// themselves, stands on it to the other end, walks clear of it, and takes the one beside it back if there is one.
// How an escalator takes a body with it is town/escalator.ts; how somebody looks as they walk and stand is the crowd's
// (town/crowd.ts), which asks this only where they are, which way they face and whether they stand.
import * as THREE from "three";
import { carry, floorAt, standsWell, type Run, type Steps } from "./escalator.js";
import { clear } from "./rise.js";
import type { Town } from "./town.js";
/** An escalator, as much of it as this needs: how fast it goes now, up its climb. */
export interface Lane { spec: { id: string; run: Run }; stands: THREE.Matrix4; steps: Steps; v: number }
/** Somebody it moves: a passer-by of the crowd's. */
interface Traveller { at: THREE.Vector3; vel: THREE.Vector3; yaw: number; turn: number; v: number; pace: number; lane: number }
interface Other { at: THREE.Vector3; /** Whoever is played: how they are asked to go. */ wants?: THREE.Vector3 }
/** What somebody is about: on it at s (metres of its own), or on the way along `path`, whose last point is where they board. */
export interface Errand { ride: Lane; /** 1 to its head, -1 to its foot. */ way: 1 | -1; on: boolean; s: number; t: number; /** Has a step, and stands. */ stands: boolean; path: THREE.Vector3[]; boards: boolean; stuck: number; /** Off it, with none to take back: seconds yet to stand where they are, and where they have been. */ rest: number; been: THREE.Vector3[] }
const clamp = THREE.MathUtils.clamp, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), P = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Matrix4();
/** How near an escalator has to be for anybody to be on it, metres; for how many metres of climb there is somebody; the room kept to whoever is before one on it. */ const NEAR = 60, EACH = 3.2, ROOM = 0.72, /** and to whoever is played. */ BEHIND = 3.6, /** Of those who got off with no way back, so many at most are about. */ STROLL = 3, /** Whoever is played and comes to stand nearer behind somebody than the first has them walk on up the steps, till it is the second. */ CLOSE = [1.9, 2.7] as const;

export class Riders {
  readonly kind = "escalator" as const;
  /** How far there is to walk straight off each end, once it has been looked at. */ private readonly open = new Map<string, number>(); private readonly soon = new Map<Lane, number>(); private readonly out: Errand[] = [];
  constructor(private readonly town: Town, private readonly lanes: () => readonly Lane[]) {}
  private place(l: Lane, s: number, y: number, t: number, to = new THREE.Vector3()): THREE.Vector3 { return to.set(t, y, -s).applyMatrix4(l.stands); }
  /** Which way somebody faces who goes `way` along it. */
  private faces(l: Lane, way: number): number { Q.set(0, 0, -way).transformDirection(l.stands); return Math.atan2(Q.x, Q.z); }
  private end(run: Run, way: number): { s: number; y: number } { return way > 0 ? { s: run.comb[1]!, y: run.rise } : { s: run.comb[0]!, y: 0 }; }
  /** Metres of clear floor straight out from an end (the head: 1), as far as is asked after. */
  private room(l: Lane, end: 1 | -1): number {
    const key = `${l.spec.id}:${end}`, had = this.open.get(key); if (had !== undefined) return had; const e = this.end(l.spec.run, end), at = this.place(l, e.s + end * 0.5, e.y, 0); if (!this.town.here(at.x, at.z)) return 0;
    const yaw = this.faces(l, end), x = Math.sin(yaw), z = Math.cos(yaw); let far = 0; while (far < 7 && clear(this.town, P.copy(at).setX(at.x + x * far).setZ(at.z + z * far), x, z, 0.5)) far += 0.5; this.open.set(key, far + 0.5); return far + 0.5;
  }
  /** Where across it somebody stands who goes that way: to the left, so that whoever is in a hurry gets by on the right; anywhere on one too narrow for two. */
  private side(run: Run, way: number, luck: number): number { return run.half < 0.42 ? (luck - 0.5) * 0.2 : -way * (Math.min(0.27, run.half - 0.22) - 0.03 * luck); }
  private boarding(l: Lane, way: 1 | -1, t: number, from: number): THREE.Vector3[] { const e = this.end(l.spec.run, -way as 1 | -1); return [this.place(l, e.s - way * from, e.y, t), this.place(l, e.s + way * 0.04, e.y, t)]; }
  private seen(at: THREE.Vector3, eye: THREE.Vector3, look: THREE.Vector3): boolean { const x = at.x - eye.x, z = at.z - eye.z, d = Math.hypot(x, z); return d < 45 && (x * look.x + z * look.z) / Math.max(d, 1e-6) > -0.1; }
  /** Somebody who is nowhere is wanted here: puts them where nobody looks, or says there is no call for them. `spread`: anywhere on it, as when a place is first come to. */
  enter(p: Traveller, eye: THREE.Vector3, look: THREE.Vector3, spread: boolean, random: () => number): Errand | null {
    for (const l of this.lanes()) {
      const run = l.spec.run, way = Math.sign(l.v) as 1 | -1 | 0; if (!way) continue; const mid = this.place(l, run.length / 2, run.rise / 2, 0, P); if (mid.distanceTo(eye) > NEAR + run.length / 2 || this.out.filter((e) => e.ride === l && (e.on || e.boards)).length >= Math.max(1, Math.round(run.length / EACH / 1.6)) || this.out.filter((e) => e.ride === l && !e.on && !e.boards).length >= STROLL || (this.soon.get(l) ?? 0) > 0) continue;
      const t = this.side(run, way, random()), gap = Math.min(6, this.room(l, -way as 1 | -1)); if (gap < 1.4 || this.room(l, way) < 1.4) continue; const e: Errand = { ride: l, way, on: false, s: 0, t, stands: false, path: this.boarding(l, way, t, gap - 0.4), boards: true, stuck: 0, rest: 0, been: [] }, at = e.path[0]!.clone();
      if (spread) { const s = run.comb[0]! + 1 + random() * (run.comb[1]! - run.comb[0]! - 2), f = floorAt(run, l.steps.dist, 0, s, t); if (!f || this.out.some((o) => o.ride === l && o.on && Math.abs(o.s - s) < 1)) continue; e.on = true; e.s = s; e.path = []; this.place(l, s, f.y, t, at); }
      if (!spread && this.seen(at, eye, look)) continue; if (this.out.some((o) => o.ride === l && !o.on && o.boards && o.path.length > 1)) continue;
      p.at.copy(at); p.yaw = this.faces(l, way); p.v = e.on ? 0 : p.pace; p.turn = 0; p.vel.set(0, 0, 0); this.soon.set(l, spread ? 0 : 2 + random() * 5); this.out.push(e); return e;
    } return null;
  }
  leave(e: Errand): void { const i = this.out.indexOf(e); if (i >= 0) this.out.splice(i, 1); }
  /** Once a tick, before any of them. */
  tick(dt: number): void { for (const [l, s] of this.soon) if (s > 0) this.soon.set(l, s - dt); }
  /** Whether the first steps of it are free of others. */
  private free(e: Errand, others: readonly Other[]): boolean {
    const run = e.ride.spec.run, c = this.end(run, -e.way as 1 | -1).s; M.copy(e.ride.stands).invert();
    // Behind whoever is played stands the camera: nobody gets on so near that it would be pushed into their back. A passer-by has a lane of the pavement; who is played has none.
    for (const o of others) if (!("lane" in o)) { const q = P.copy(o.at).applyMatrix4(M), on = (-q.z - c) * e.way; if (on > 0 && on < BEHIND && Math.abs(q.x) < run.half && -q.z > run.comb[0]! && -q.z < run.comb[1]!) return false; }
    return !this.out.some((o) => o !== e && o.on && o.ride === e.ride && Math.abs(o.s - c) < ROOM + 0.1);
  }
  /** Does whoever is played stand close behind them on it? Their back would be the whole of the picture. */
  private pressed(e: Errand, others: readonly Other[]): boolean {
    const run = e.ride.spec.run; let seen = false; for (const o of others) if (!("lane" in o) && /* one who walks wants by, and is let by where they stand */ !((o.wants?.lengthSq() ?? 0) > 0.05)) { if (!seen) M.copy(e.ride.stands).invert(); seen = true; const q = P.copy(o.at).applyMatrix4(M), by = (e.s + q.z) * e.way; if (by > 0 && by < CLOSE[e.stands ? 0 : 1] && /* past them, not behind them */ Math.abs(q.x - e.t) < 0.34 && -q.z > run.comb[0]! && -q.z < run.comb[1]!) return true; } return false;
  }
  /** Moves somebody on. False once they are done and nobody looks. */
  step(p: Traveller, e: Errand, dt: number, others: readonly Other[], eye: THREE.Vector3, look: THREE.Vector3): boolean {
    const x0 = p.at.x, z0 = p.at.z; if (e.on) this.ride(p, e, dt, others); else if (!this.walk(p, e, dt, others) && !this.seen(p.at, eye, look)) return false; /* No time gone by: as fast as they were. A speed that is no number spreads to whoever makes room for them, and from there to where they stand. */ if (dt > 0) p.vel.set((p.at.x - x0) / dt, 0, (p.at.z - z0) / dt); return true;
  }
  private ride(p: Traveller, e: Errand, dt: number, others: readonly Other[]): void {
    const l = e.ride, run = l.spec.run, { dist, before } = l.steps, y0 = floorAt(run, before, 0, e.s, e.t)?.y, c = carry(run, e, before, dist); e.s = c.s; let y = P.copy(p.at).applyMatrix4(M.copy(l.stands).invert()).y; if (c.y !== null && y0 !== undefined) y += c.y - y0;
    const goes = Math.sign(l.v) === e.way, end = this.end(run, e.way).s, left = (end - e.s) * e.way; const pressed = goes && left > 1.2 && this.pressed(e, others); if (pressed) e.stands = false; else if (goes && !e.stands && left > 1 && standsWell(run, dist, e.s + e.way * p.v * 0.13, e.way)) e.stands = true; /* Already walking as they come to the end, so that nobody behind is brought up against their back. */ if (!goes || left < 0.8) e.stands = false;
    /* Somebody walks up behind them: over to the very side. */ if (run.half > 0.42 && goes && others.some((o) => (o.wants?.lengthSq() ?? 0) > 0.05 && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < 2.2 && Math.abs(o.at.y - p.at.y) < 1.6)) e.t += clamp((Math.sign(e.t) || -e.way) * (run.half - 0.19) - e.t, -0.4 * dt, 0.4 * dt);
    // Walking on it: up to the step they stand on, off its end, or all the way where it has stopped. Never into somebody's back.
    let v = e.stands ? 0 : left < 0.8 && goes ? p.pace : Math.min(p.pace, 0.75); if (v && this.before(p, others, this.faces(l, e.way), 0.62)) v = 0; p.v += clamp(v - p.v, -3.2 * dt, 2 * dt); e.s += e.way * p.v * dt; const f = floorAt(run, dist, 0, e.s, e.t); if (f) y += (f.y - y) * (1 - Math.exp(-14 * dt)); this.place(l, e.s, y, e.t, p.at); this.turn(p, this.faces(l, e.way), dt);
    if ((end + e.way * run.heel - e.s) * e.way > 0.01) return; e.on = false; e.boards = false; e.stuck = 0; const far = Math.min(this.room(l, e.way) - 0.3, 1.9 + 1.2 * p.lane), at = this.end(run, e.way), off = this.place(l, at.s + e.way * far, at.y, e.t); e.path = [off]; e.rest = 0; e.been = [p.at.clone()];
    // Back by the one beside it, if one starts here.
    for (const o of this.lanes()) { const way = Math.sign(o.v) as 1 | -1 | 0; if (o === l || !way) continue; const from = this.end(o.spec.run, -way as 1 | -1), b = this.place(o, from.s, from.y, 0, P); if (Math.hypot(b.x - off.x, b.z - off.z) > 5 || Math.abs(b.y - off.y) > 0.3 || this.room(o, -way as 1 | -1) < 1.6) continue; const [a, on] = this.boarding(o, way, this.side(o.spec.run, way, p.lane), Math.min(far, this.room(o, -way as 1 | -1) - 0.3)) as [THREE.Vector3, THREE.Vector3]; const way_ = Q.copy(a).sub(off), d = Math.hypot(way_.x, way_.z); if (d > 0.1 && !clear(this.town, off, way_.x / d, way_.z / d, d)) continue; e.ride = o; e.way = way; e.boards = true; e.path.push(a, on); break; }
    /* None does: well clear of it before they look about. */ if (!e.boards) e.path = [this.place(l, at.s + e.way * Math.min(this.room(l, e.way) - 0.3, 2.6 + 0.9 * p.lane), at.y, (p.lane - 0.5) * 0.36)];
  }
  private walk(p: Traveller, e: Errand, dt: number, others: readonly Other[]): boolean {
    const to = e.path[0]; if (!to) { p.v = Math.max(0, p.v - 3.2 * dt); p.turn = 0; /* Nor do they stay where somebody has come to stand beside them. */ if (others.some((o) => o !== (p as Other) && Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z) < 1.3 && Math.abs(o.at.y - p.at.y) < 1)) e.rest -= dt * 6; if ((e.rest -= dt) <= 0) this.onward(p, e, others); return false; } const last = e.boards && e.path.length === 1, dx = to.x - p.at.x, dz = to.z - p.at.z, d = Math.hypot(dx, dz);
    if (d < (last ? 0.06 : 0.35) || (last && dx * Math.sin(this.faces(e.ride, e.way)) + dz * Math.cos(this.faces(e.ride, e.way)) < 0.02)) { e.path.shift(); if (last) { P.copy(p.at).applyMatrix4(M.copy(e.ride.stands).invert()); e.on = true; e.stands = false; e.s = -P.z; e.t = clamp(P.x, -0.27, 0.27); } return true; }
    /* Somebody stands in the way of one who only strolls: another way, then. */ if (!e.boards && e.been.length > 0 && e.stuck > 0.8) { e.path = []; this.onward(p, e, others); return true; }
    const off = Math.atan2(dx, dz), turned = wrap(off - p.yaw); this.turn(p, off, dt); let v = Math.min(p.pace, last && d < 1 ? 0.8 : 9) * clamp(1.2 - Math.abs(turned) * 0.9, 0.12, 1); if (last && d < 0.45 && !this.free(e, others)) v = 0; else if (e.stuck < 4 && this.before(p, others, p.yaw, 0.75)) { v = 0; e.stuck += dt; } else e.stuck = Math.max(0, e.stuck - dt * 0.5);
    p.v += clamp(v - p.v, -3.2 * dt, 1.8 * dt); const go = Math.min(d, p.v * dt), near = d < 0.8 ? off : p.yaw; p.at.x += Math.sin(near) * go; p.at.z += Math.cos(near) * go; const f = this.town.floor(p.at.x, p.at.z, p.at.y + 0.6, 1.3); if (f) p.at.y += (f.y - p.at.y) * (1 - Math.exp(-14 * dt)); return true;
  }
  /** Is this where people come off one or get on? */ landing(at: THREE.Vector3): boolean { return this.inTheWay(at.x, at.y, at.z, 2.4); }
  /** Whether a place is on an escalator, or, `wide`, where people come off one or get on. */
  private inTheWay(x: number, y: number, z: number, wide: number): boolean { for (const l of this.lanes()) { const q = P.set(x, y, z).applyMatrix4(M.copy(l.stands).invert()), run = l.spec.run; if (Math.abs(q.x) < run.half + (wide ? 0.8 : 0.3) && -q.z > run.comb[0]! - 0.1 - wide && -q.z < run.comb[1]! + 0.1 + wide && q.y > -0.6 && q.y < run.rise + 0.6) return true; } return false; }
  /** Got off, and none goes back from here: on across the floor, a stretch at a time, away from the landing, not where they have been nor beside anybody; a while standing at the end of each but the first. */
  private onward(p: Traveller, e: Errand, others: readonly Other[]): void {
    const n = e.been.length, luck = (k: number): number => (((p.lane + 1) * 7.31 + n * 0.618 + k * 0.381) % 1 + 1) % 1, from = e.been[0]!, near = others.reduce((m, o) => (o === (p as Other) || Math.abs(o.at.y - p.at.y) > 1.5 ? m : Math.min(m, Math.hypot(o.at.x - p.at.x, o.at.z - p.at.z))), 9); let best: THREE.Vector3 | null = null, most = -1e9;
    for (let k = 0; k < 12; k++) for (let ok = false, i = 0; i < 4; i++) {
      const far = [7, 4.5, 2.5, 1.4][i]!, a = p.yaw + (k * Math.PI) / 6, x = Math.sin(a), z = Math.cos(a), tx = p.at.x + x * far, tz = p.at.z + z * far; if (!ok && !(ok = clear(this.town, p.at, x, z, far))) continue; let on = others.some((o) => { const u = o.at.x - p.at.x, w = o.at.z - p.at.z, d = u * x + w * z; return o !== (p as Other) && d > 0 && d < Math.min(far, 1.6) && Math.abs(u * z - w * x) < 0.45 && Math.abs(o.at.y - p.at.y) < 0.9; }); for (let d = 0.4; d < far && !on; d += 0.5) on = this.inTheWay(p.at.x + x * d, p.at.y, p.at.z + z * d, 0); if (on || this.inTheWay(tx, p.at.y, tz, 2.4)) continue;
      const apart = (list: readonly THREE.Vector3[]): number => list.reduce((m, q) => Math.min(m, Math.hypot(q.x - tx, q.z - tz)), 9), folk = Math.min(apart(others.filter((o) => o !== (p as Other) && Math.abs(o.at.y - p.at.y) < 1.5).map((o) => o.at)), apart(this.out.filter((o) => o !== e && o.path.length > 0).map((o) => o.path.at(-1)!))); if (folk < 1.8 && folk < near + 0.3) continue;
      const s = far * 0.5 + Math.min(8, Math.hypot(tx - from.x, tz - from.z)) * 0.6 + Math.min(4, apart(e.been.slice(1))) * 0.7 + Math.min(4, folk) * 0.4 + Math.cos(a - p.yaw) * 0.8 + luck(k) * 1.5 - Math.max(0, 1.8 - folk) * 6; if (s > most) { most = s; best = new THREE.Vector3(tx, p.at.y, tz); }
    }
    e.stuck = 0; e.rest = n < 2 ? 0 : 3 + 6 * luck(5); e.been.push(p.at.clone()); if (e.been.length > 6) e.been.splice(1, 1); if (best) e.path = [best]; else e.rest = this.landing(p.at) ? 0.3 : 2;
  }
  private turn(p: Traveller, to: number, dt: number): void { p.turn += (clamp(wrap(to - p.yaw) * 3.2, -2.4, 2.4) - p.turn) * (1 - Math.exp(-9 * dt)); p.yaw += p.turn * dt; }
  /** Whether somebody is in the way, so near. */
  private before(p: Traveller, others: readonly Other[], yaw: number, gap: number): boolean { const x = Math.sin(yaw), z = Math.cos(yaw); return others.some((o) => { if (o === (p as Other)) return false; const a = o.at.x - p.at.x, b = o.at.z - p.at.z, on = a * x + b * z; return on > 0.04 && on < gap && Math.abs(a * z - b * x) < 0.36 && Math.abs(o.at.y - p.at.y) < 0.9; }); }
}
