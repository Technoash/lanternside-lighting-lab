// What is in front of somebody, read from its shape alone: how high, how deep, where its edge is, what is behind it, and
// whether there is room to stand or to go over. Nothing here knows a wall from a car or a bin.
import * as THREE from "three";
import type { Block } from "./town.js";
import type { Hit, Touch } from "./touch.js";
type V = THREE.Vector3; const vec = (x = 0, y = 0, z = 0): V => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
/** How far apart the heights along the way over are, where they begin, and how many. */ const STEP = 0.05, FROM = -0.6, MANY = 90;
/** Anything less than this over the feet is walked up. */ export const LOW = 0.27;
/** Everything measured from the edge that is taken hold of: x to the left, y up, z into it. */
export interface Hold {
  /** The edge, at the height of what is on top. */ readonly at: V; /** Facing into it. */ yaw: number; /** The edge over the feet, and how far off it is. */ high: number; near: number; /** How far what is below the edge stands out from it, toward whoever is there. */ out: number;
  /** Heights against the edge, from FROM on, STEP apart. */ readonly top: Float32Array; /** How far the top goes on, and the highest on the way over it. */ depth: number; most: number; /** Where feet can stand on it, and how high that is; nothing if nowhere. */ stand: number | null; level: number; /** Its own slope there. */ /** How far it goes on to either side of the way over, up to half a metre: a post has next to nothing. */ wide: number;
  /** The ground behind, against the edge, and where it begins; nothing if there is none, or it is not free. */ far: number | null; farAt: number; /** Leaves: it gives. */ soft: boolean; /** Glass where a hand or a foot would go. */ glass: boolean; on: Block | null; mat: string; /** The whole of it is higher than can be reached. */ beyond: boolean;
}
export const heightAt = (h: Hold, z: number): number => { const i = clamp((z - FROM) / STEP, 0, MANY - 1.001), k = Math.floor(i), a = h.top[k]!, b = h.top[k + 1]!; return a < -50 || b < -50 ? Math.min(a, b) : a + (b - a) * (i - k); };
const UP = vec(0, 1), DOWN = vec(0, -1);
/** How far leaves give under a foot. */
export const SAG = 0.07;
export class Feeler {
  constructor(readonly touch: Touch, private readonly skip: () => unknown = () => null) {}
  hit(o: V, d: V, far: number): Hit | null { return this.touch.along(o, d, far, this.skip()); }
  /** The top of whatever is under a place. */ down(x: number, y: number, z: number, far: number): Hit | null { return this.hit(vec(x, y, z), DOWN, far); }
  /**
   * What is this way. `p` is where the feet are, `way` where they are going, `tall` how high the head is and `reach` how far to
   * look; `highest` is the highest edge worth finding. `over` keeps to the way they go rather than turning to face it.
   */
  find(p: V, way: V, reach: number, highest: number, tall: number, over: boolean, moved = 0, faced: V | null = null): Hold | null {
    // The face of it: the nearest thing at any height from the knees to over the head, and which way it looks.
    const side = vec(way.z, 0, -way.x), o = vec(); let near = 1e9, first: Hit | null = null; const look = vec(), rows: number[] = [], seen: [number, V][] = []; for (let y = LOW; y < Math.min(highest, 2.2); y += 0.12) rows.push(y);
    for (const y of rows) for (const s of [0, -0.16, 0.16]) { const h = this.hit(o.copy(p).addScaledVector(side, s).setY(p.y + y), way, reach); if (!h) continue; const n = vec(h.normal.x, 0, h.normal.z); if (n.dot(way) > 0) n.negate(); if (h.distance < near - 0.02) { near = h.distance; first = h; } if (n.length() > 0.35) seen.push([h.distance, n.normalize()]); } /* What is well behind it has no say in which way it faces. */ for (const [d, n] of seen) if (d < near + 0.35) look.addScaledVector(n, 1 / (0.1 + d - Math.min(near, d)));
    if (!first) return null; if (look.lengthSq() < 1e-6) look.copy(way).negate(); look.normalize(); let into = look.clone().negate(); const slant = Math.acos(clamp(into.dot(way), -1, 1)); if (slant > 1.05) return null;
    if (over) { const most = 0.6, turn = Math.sign(into.x * way.z - into.z * way.x) || 1; into = slant <= most ? way.clone() : way.clone().applyAxisAngle(UP, -turn * (slant - most)); } if (faced) into = faced; const left = vec(into.z, 0, -into.x), yaw = Math.atan2(into.x, into.z);
    const ahead = (y: number, far: number): number => { let d = far; for (const s of [0, -0.1, 0.1]) d = Math.min(d, this.hit(o.copy(p).addScaledVector(left, s).setY(p.y + y), into, far)?.distance ?? far); return d; };
    near = 1e9; for (const y of rows) near = Math.min(near, ahead(y, reach + 1)); /* Turned to face a corner, straight ahead may go by it: they come at it from in front of where it is. */ { const d = first.distance, x = way.x * d * left.x + way.z * d * left.z; if (near > d + 0.3 && moved < 3 && Math.abs(x) > 0.03 && Math.abs(x) < 0.7) { const again = this.find(p.clone().addScaledVector(left, x + Math.sign(x) * 0.08), way, reach + 0.2, highest, tall, over, 3, into); if (again && !again.beyond && again.near < d + 0.5) return again; } } if (near > reach + 0.9) return null;
    // Where it first opens: high enough for somebody to go through, and nothing over their own head on the way up.
    const roof = this.hit(vec(p.x, p.y + 1.1, p.z), UP, highest + 1.6), lid = Math.min(highest + 1.4, roof ? 1.1 + roof.distance - 0.05 : 99); let open = -1, up = 0; for (let y = 0.2, from = -1; y <= lid; y += 0.08) { if (ahead(y, near + 0.45) > near + 0.30) { if (from < 0) from = y; up = y; if (y - from > 0.75) open = from; if (y - from > 1.9) break; } else { if (open >= 0) break; from = -1; } if (from < 0 && y > highest + 0.35) break; }
    const hold: Hold = { at: vec(p.x, p.y, p.z).addScaledVector(into, near), yaw, high: 99, near, out: 0, top: new Float32Array(MANY).fill(-99), depth: 0, most: 0, stand: null, level: 0, wide: 0.5, far: null, farAt: 0, soft: first.soft, glass: first.glass, on: first.on, mat: first.mat, beyond: true }; if (open < 0) return hold;
    // What is on top and behind, looked down on from the opening; no further than the opening goes.
    const eye = up - 0.02, deep = Math.min(4.2, ahead(eye, near + 4.2) - near - 0.02), T = new Float32Array(MANY).fill(-99), what: (Hit | null)[] = []; let end = 0;
    for (let i = 0; i < MANY; i++) { const z = near + FROM + i * STEP; if (z < 0.02) { what.push(null); continue; } if (z - near > deep) { what.push(null); break; } let best: Hit | null = null; for (const s of z - near < 0.6 ? [0, -0.09, 0.09] : [0]) { const h = this.down(p.x + into.x * z + left.x * s, p.y + eye, p.z + into.z * z + left.z * s, eye + 6); if (h && (!best || h.distance < best.distance)) best = h; } what.push(best); T[i] = best ? eye - best.distance : -99; end = i; }
    // A narrow thing may stand between two of the places looked at: one more look, right behind its face.
    { const k = Math.round(-FROM / STEP); for (const d of [0.012, 0.03, 0.055]) { const h = this.down(p.x + into.x * (near + d), p.y + eye, p.z + into.z * (near + d), eye + 1); if (h && eye - h.distance > T[k]!) { T[k] = eye - h.distance; what[k] = h; } } }
    // The first place flat enough for a foot and with room for the rest of them, or else the highest of the first lump.
    const at = (i: number): number => T[i] ?? -99, foot = Math.round(0.25 / STEP); let lip = -1, stood = -1; const start = Math.round(-FROM / STEP);
    for (let i = start - 1; i + foot <= end; i++) { if (at(i) < LOW) continue; let lo = 99, hi = -99; for (let k = i; k <= i + foot; k++) { lo = Math.min(lo, at(k)); hi = Math.max(hi, at(k)); } if (hi - lo > 0.13 || hi > highest + 0.02) continue; const z = near + FROM + (i + foot / 2) * STEP, h = this.hit(vec(p.x + into.x * z, p.y + hi + 0.12, p.z + into.z * z), UP, tall); if (h) continue; stood = i; break; }
    // Something of its own in front, a railing before a bank: that comes first.
    if (stood >= 0) { let hi = -99, low = 0; for (let i = start - 1; i < stood; i++) { if (at(i) > LOW + 0.1 && low === 0) hi = Math.max(hi, at(i)); else if (hi > 0 && at(i) < hi - 0.3 && ++low >= 7) { stood = -1; break; } else if (hi > 0 && low && at(i) >= hi - 0.3) break; } }
    if (stood >= 0) { lip = stood; while (lip > start - 1 && at(lip - 1) > at(stood) - 0.10) lip--; } else { let hi = -99, gone = false; for (let i = start - 1; i <= Math.min(end, start + 24) && !gone; i++) { if (at(i) > hi) { hi = at(i); lip = i; } else if (hi > LOW && at(i) < hi - 0.3) gone = true; } if (hi < LOW) return null; while (lip > start - 1 && at(lip - 1) > hi - 0.07) lip--; }
    // Its edge, to a centimetre.
    let y = at(stood >= 0 ? Math.min(end, lip + 1) : lip), z = FROM + lip * STEP; if (stood < 0) for (let i = lip; at(i) > y - 0.07; i++) y = Math.max(y, at(i)); { let a = z - STEP, b = z; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; let h: Hit | null = null; for (const s of [0, -0.09, 0.09]) { const g = this.down(p.x + into.x * (near + m) + left.x * s, p.y + eye, p.z + into.z * (near + m) + left.z * s, eye + 1); if (g && (!h || g.distance < h.distance)) h = g; } if (h && eye - h.distance > y - 0.10) b = m; else a = m; } z = b; }
    if (y > highest + 0.02) return hold; hold.beyond = false; hold.high = y; hold.near = near + z; hold.out = Math.max(0, z); hold.at.copy(p).addScaledVector(into, near + z).setY(p.y + y); const h0 = what[Math.min(end, lip + 1)] ?? what[lip]; if (h0) { hold.on = h0.on ?? hold.on; hold.mat = h0.mat; hold.soft = h0.soft; hold.glass = h0.glass; }
    for (let i = 0; i < MANY; i++) { const s = z + FROM + i * STEP, k = (s - FROM) / STEP, j = Math.floor(k); hold.top[i] = j < 0 ? at(0) - y : j + 1 > end ? -99 : at(j) < -50 || at(j + 1) < -50 ? Math.min(at(j), at(j + 1)) - (at(j) < -50 && at(j + 1) < -50 ? 0 : y) : (Math.abs(at(j + 1) - at(j)) > 0.2 ? at(k - j < 0.5 ? j : j + 1) : at(j) + (at(j + 1) - at(j)) * (k - j)) - y; }
    // How deep: on until it falls away. What stands up further on (a cabin behind a bonnet) is higher, not the end of it.
    { let i = hold.top[start]! > -0.28 ? start : start + 1; while (i < MANY && hold.top[i]! > -0.28) { hold.most = Math.max(hold.most, hold.top[i]!); i++; } let a = FROM + (i - 1) * STEP, b = FROM + i * STEP; if (i >= MANY || hold.top[i]! < -50) a = b = i >= MANY ? 9 : a; else for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (this.level(hold, 0, m) > -0.28) a = m; else b = m; } hold.depth = Math.max(0.02, a); }
    // The way its edge runs says how to face it, better than whatever a rail's or a corner's own surface happens to do.
    if (!moved && !over) for (const w of [0.2, 0.1]) { const d = [w, -w].map((x) => this.hit(vec(p.x + left.x * x, hold.at.y - 0.04, p.z + left.z * x), into, hold.near + 0.5)?.distance ?? null); if (d[0] === null || d[1] === null) continue; const m = (d[0]! - d[1]!) / (2 * w); if (Math.abs(m) < 0.1) break; const to = into.clone().addScaledVector(left, -m).normalize(); if (to.dot(way) < 0.42) break; const again = this.find(p, way, reach + 0.3, highest, tall, over, 1, to); if (again && !again.beyond && Math.abs(again.at.y - hold.at.y) < 0.25) return again; break; }
    // As far as it goes to either side. By its end, or at a corner of it, they take it a little further in.
    const zs = [Math.min(hold.depth / 2, 0.12), 0.015, 0.045], on = (n: number): boolean => zs.some((z) => Math.abs(this.level(hold, n * 0.07, z, hold.most + 0.4)) < 0.25 + hold.most); let c = 0; for (const n of [0, 1, -1, 2, -2]) if (on(n)) { c = n; break; } let l = c, r = c; while (l < 7 && on(l + 1)) l++; while (r > -7 && on(r - 1)) r--; hold.wide = Math.max(0, Math.min(l, -r)) * 0.07;
    if (moved < 4 && hold.wide < 0.25 && l + r !== 0) { const again = this.find(p.clone().addScaledVector(left, clamp((l + r) * 0.035, -0.32, 0.32)), way, reach + 0.2, highest, tall, over, Math.max(2, moved + 1), into); if (again && !again.beyond && again.wide > hold.wide - 0.01) return again; }
    if (stood >= 0) { const s = Math.max(0.02, FROM + stood * STEP - z) + 0.14; hold.stand = s; hold.level = heightAt(hold, s) - (hold.soft ? SAG : 0); hold.glass = Boolean(what[Math.min(end, stood + 3)]?.glass); }
    // Behind it: ground that is lower, level enough, and not something else's side.
    if (hold.depth < 3.4) { let lo = 99, hi = -99; for (const d of [0.26, 0.42, 0.62]) { const g = this.level(hold, 0, hold.depth + d); lo = Math.min(lo, g); hi = Math.max(hi, g); } if (lo > -7 && hi < 0.05 && hi - lo < 0.45) { hold.far = hi; hold.farAt = hold.depth + 0.26; const from = this.place(hold, 0, Math.max(0.35, hold.most + 0.35), -0.2), stop = this.hit(from, into, hold.depth + 0.95); if (stop) hold.far = null; } }
    return hold;
  }
  /** A point of a hold's own, in the world. */
  place(h: Hold, x: number, y: number, z: number, out = vec()): V { const s = Math.sin(h.yaw), c = Math.cos(h.yaw); return out.set(h.at.x + x * c + z * s, h.at.y + y, h.at.z - x * s + z * c); }
  /** How high it is at a place of its own, looked down on from a little over it. */
  level(h: Hold, x: number, z: number, from = h.most + 0.5): number { const g = this.hit(this.place(h, x, from, z), DOWN, from + 8); return g ? from - g.distance : -99; }
  /** The top at a place for a hand or a foot: how high, and how it lies. */
  topAt(h: Hold, x: number, z: number): { y: number; n: V } | null { const from = 0.35 + Math.max(0, heightAt(h, z)), g = this.hit(this.place(h, x, from, z), DOWN, from + 0.4); return g ? { y: from - g.distance, n: g.normal.y < 0 ? g.normal.clone().negate() : g.normal.clone() } : null; }
  /** Its side at a place: how far in front of the edge (less than nothing) or behind it. */
  sideAt(h: Hold, x: number, y: number, from = -0.9): { z: number; n: V; glass: boolean } | null { const g = this.hit(this.place(h, x, y, from), vec(Math.sin(h.yaw), 0, Math.cos(h.yaw)), -from + 0.35); return g ? { z: from + g.distance, n: g.normal, glass: g.glass } : null; }
}
