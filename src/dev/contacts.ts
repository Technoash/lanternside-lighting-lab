// What touches what, worked out from where everything is after a step. Asked for one thing at a time, or watched: then it says when a touch begins and ends. Nothing is worked out while nobody asks.
import * as THREE from "three";
import { Solids } from "../town/solids.js";
import type { Block, Town } from "../town/town.js";
import type { List } from "./list.js";
import type { Point } from "./kinds.js";
export interface Touch { other: object; material: string; at: Point; speed: number; side: "under" | "side" | "over" }
/** A body that stands up, or a box with a heading: all that this asks of anything. */
export interface Form { at: THREE.Vector3; r: number; high: number; block?: Block; /** Who the town knows it as. */ who?: unknown }
/** Something still of the town: a chair, a wall. Named by what it is made of and where it stands. */
export interface Still { mat: string; x: number; y: number; z: number; top: number; wide: number; name: string }
const D = new THREE.Vector3(), O = new THREE.Vector3(), N = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0); /** Things pushed apart by the game end up exactly touching: this much further counts. */ const SKIN = 0.04;
/** A place in a block's own frame. */ const local = (b: Block, x: number, z: number): [number, number] => { const c = Math.cos(b.heading), s = Math.sin(b.heading), dx = x - b.root.position.x, dz = z - b.root.position.z; return [dx * c - dz * s, dx * s + dz * c]; };
export class Contacts {
  private readonly stills = new Map<string, Still>(); private readonly was = new Map<object, Map<object, { t: Touch; miss: number; step: number }>>(); /** Things whose touches somebody listens for. */ readonly watched = new Map<object, number>(); /** Whole kinds. */ readonly kinds = new Map<string, number>(); private step_ = 0;
  constructor(private readonly town: Town, private readonly list: List, /** How a thing stands, or nothing if it can't be touched. */ private readonly form: (t: object) => Form | null, private readonly velOf: (t: object) => THREE.Vector3 | null, private readonly movers: () => Iterable<object>) {}
  /** The same object each time for the same thing, so that it can be told apart. */
  still(mat: string, x: number, y: number, z: number, top: number, wide: number): Still { const name = `${mat.replace(/[^A-Za-z0-9]+/g, "_") || "town"}_${Math.round(x * 10)}_${Math.round(y * 10)}_${Math.round(z * 10)}`.replace(/-/g, "m"); let s = this.stills.get(name); if (!s) { if (this.stills.size > 20000) this.stills.clear(); this.stills.set(name, (s = { mat, x, y, z, top, wide, name })); } this.list.claim(s, "props"); return s; }
  /** Every solid piece within so many metres. */
  props(x: number, z: number, r: number): Still[] { return this.town.solids.near(x, z, r).filter((q) => Solids.gap(q, x, z) < r).map((q) => this.still(q.mat, q.x, q.y, q.z, q.top, Math.max(q.r, q.hx, q.hz) * 2)); }
  of(t: object): Touch[] {
    const f = this.form(t); if (!f) return []; const o: Touch[] = [], v = this.velOf(t), put = (other: object, material: string, at: Point, nx: number, nz: number, side: Touch["side"]): void => { const w = this.velOf(other), vx = (v?.x ?? 0) - (w?.x ?? 0), vz = (v?.z ?? 0) - (w?.z ?? 0); o.push({ other, material, at, side, speed: side === "side" ? Math.max(0, -(vx * nx + vz * nz)) : Math.abs((v?.y ?? 0) - (w?.y ?? 0)) }); };
    const { x, y, z } = f.at, half = f.block ? f.block.boxes[0]! : null;
    // Under it: whatever its middle stands on.
    { const q = this.town.solids.under(x, z, y + 0.35, 0.6), h = this.town.cast(O.set(x, y + 0.6, z), DOWN, 1), hy = h ? y + 0.6 - h.distance : -1e9; if (q && q.top > hy) put(this.still(q.mat, q.x, q.y, q.z, q.top, Math.max(q.r, q.hx, q.hz) * 2), q.mat, { x, y: q.top, z }, 0, 0, "under"); else if (h && y - hy < 0.3) { const fr = this.town.frames?.cast(O.set(x, y + 0.6, z), DOWN, 1) as { frame?: { id: string } } | null, on = fr?.frame ? this.floating(fr.frame.id) : null; put(on ?? this.still(h.mat || "ground", Math.round(x / 2) * 2, Math.round(hy), Math.round(z / 2) * 2, hy, 2), h.mat, { x, y: hy, z }, 0, 0, "under"); } }
    // Beside it: furniture, walls, people and whatever is on wheels.
    const reach = half ? Math.hypot(half[1][0]!, half[1][2]!) : f.r, gapOf = (px: number, pz: number, r: number): { gap: number; nx: number; nz: number } => { if (!f.block || !half) { const dx = x - px, dz = z - pz, l = Math.hypot(dx, dz) || 1e-6; return { gap: l - f.r - r, nx: dx / l, nz: dz / l }; } const [lx, lz] = local(f.block, px, pz), qx = Math.max(half[0][0]!, Math.min(half[1][0]!, lx)), qz = Math.max(half[0][2]!, Math.min(half[1][2]!, lz)), dx = qx - lx, dz = qz - lz, l = Math.hypot(dx, dz) || 1e-6, c = Math.cos(f.block.heading), s = Math.sin(f.block.heading); return { gap: l - r, nx: (dx * c + dz * s) / l, nz: (-dx * s + dz * c) / l }; };
    for (const q of [...this.town.solids.near(x, z, reach + SKIN)]) { if (q.top < y + 0.26 || q.y > y + f.high) continue; const g = f.block ? gapOf(q.x, q.z, Math.max(q.r, Math.min(q.hx, q.hz))) : (() => { Solids.out(q, x, z, N); return { gap: Solids.gap(q, x, z) - f.r, nx: N.x, nz: N.z }; })(); if (g.gap < SKIN) put(this.still(q.mat, q.x, q.y, q.z, q.top, Math.max(q.r, q.hx, q.hz) * 2), q.mat, { x: x - g.nx * f.r, y: y + 0.6, z: z - g.nz * f.r }, g.nx, g.nz, "side"); }
    if (!f.block) for (const up of [0.6, 1.2]) { if (up > f.high) break; const p = this.town.near(O.set(x, y + up, z), f.r + SKIN, D); if (!p || Math.abs(p.y - y - up) > 0.15) continue; const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1e-6, h = this.town.cast(O.set(x, y + up, z), N.set(-dx / l, 0, -dz / l), f.r + 0.2); put(this.still(h?.mat || "wall", Math.round(p.x), Math.round(y), Math.round(p.z), y + 2, 1), h?.mat ?? "", { x: p.x, y: p.y, z: p.z }, dx / l, dz / l, "side"); break; }
    for (const m of this.movers()) { if (m === t) continue; const g = this.form(m); if (!g || Math.abs(g.at.x - x) > 9 || Math.abs(g.at.z - z) > 9 || g.at.y > y + f.high || y > g.at.y + g.high) continue; const b = g.block; let q: { gap: number; nx: number; nz: number }; if (b && !f.block) { const h = b.boxes[0]!, [lx, lz] = local(b, x, z), qx = Math.max(h[0][0]!, Math.min(h[1][0]!, lx)), qz = Math.max(h[0][2]!, Math.min(h[1][2]!, lz)), dx = lx - qx, dz = lz - qz, l = Math.hypot(dx, dz) || 1e-6, c = Math.cos(b.heading), s = Math.sin(b.heading); q = { gap: l - f.r, nx: (dx * c + dz * s) / l, nz: (-dx * s + dz * c) / l }; } else if (b && f.block) { let best = { gap: 1e9, nx: 0, nz: 0 }; const h = b.boxes[0]!; for (const [cx, cz] of [[h[0][0]!, h[0][2]!], [h[1][0]!, h[0][2]!], [h[0][0]!, h[1][2]!], [h[1][0]!, h[1][2]!], [0, h[0][2]!], [0, h[1][2]!], [h[0][0]!, 0], [h[1][0]!, 0]]) { const c = Math.cos(b.heading), s = Math.sin(b.heading), e = gapOf(b.root.position.x + cx! * c + cz! * s, b.root.position.z - cx! * s + cz! * c, 0); if (e.gap < best.gap) best = e; } q = best; } else q = gapOf(g.at.x, g.at.z, g.r); if (q.gap < SKIN) { const over = g.at.y > y + f.high - 0.3; put(m, this.list.kindOf(m) ?? "", { x: (x + g.at.x) / 2, y: Math.max(y, g.at.y) + 0.5, z: (z + g.at.z) / 2 }, q.nx, q.nz, over ? "over" : "side"); } }
    return o;
  }
  /** Things made of moving floors: a lift, a step of an escalator, a train. Set by whoever knows their names. */ floating: (id: string) => object | null = () => null;
  watch(t: object): () => void { this.watched.set(t, (this.watched.get(t) ?? 0) + 1); return () => { const n = this.watched.get(t)! - 1; if (n) this.watched.set(t, n); else { this.watched.delete(t); this.was.delete(t); } }; }
  watchKind(k: string): () => void { this.kinds.set(k, (this.kinds.get(k) ?? 0) + 1); return () => { const n = this.kinds.get(k)! - 1; if (n) this.kinds.set(k, n); else this.kinds.delete(k); }; }
  /** After a step: who began to touch what, and who stopped. A gap of a step or two is not a stop. */
  after(): void {
    if (!this.watched.size && !this.kinds.size) return; this.step_++; const all = new Set<object>(this.watched.keys()); for (const k of this.kinds.keys()) for (const t of this.list.all(k)) all.add(t);
    for (const t of all) { const kind = this.list.kindOf(t); if (!kind) continue; let had = this.was.get(t); const first = !had; if (!had) this.was.set(t, (had = new Map())); const now = new Set<object>(); for (const c of this.of(t)) { now.add(c.other); const h = had.get(c.other); if (h) { h.t = c; h.miss = 0; h.step = this.step_; } else { had.set(c.other, { t: c, miss: 0, step: this.step_ }); if (!first) this.list.emit(kind, "touch", t, { ...c }); } } for (const [other, h] of had) if (!now.has(other) && ++h.miss > 2) { had.delete(other); this.list.emit(kind, "part", t, { ...h.t }); } }
  }
}
/** A place that is watched: a box, or with no depth a sheet. */
export interface ShapeOf { name: string; at: THREE.Vector3; size: THREE.Vector3; turn: number; /** Seconds since something last went through, for whoever draws it. */ lit: number; inside: Set<object>; through: number }
export class Shapes {
  readonly list = new Set<ShapeOf>(); private readonly was = new Map<object, THREE.Vector3>(); private n = 0;
  constructor(private readonly things: List, private readonly movers: () => Iterable<object>, private readonly at: (t: object) => { x: number; y: number; z: number } | null) {}
  make(o: { at: Point; size: Point; turn?: number; name?: string }): ShapeOf { const s: ShapeOf = { name: o.name ?? `shape_${++this.n}`, at: new THREE.Vector3(o.at.x, o.at.y, o.at.z), size: new THREE.Vector3(Math.abs(o.size.x), Math.abs(o.size.y), Math.abs(o.size.z)), turn: ((o.turn ?? 0) * Math.PI) / 180, lit: 99, inside: new Set(), through: 0 }; this.list.add(s); this.things.claim(s, "shapes"); return s; }
  remove(s: ShapeOf): void { this.list.delete(s); if (!this.list.size) this.was.clear(); }
  private into(s: ShapeOf, p: { x: number; y: number; z: number }): [number, number, number] { const c = Math.cos(s.turn), n = Math.sin(s.turn), x = p.x - s.at.x, z = p.z - s.at.z; return [x * c - z * n, p.y - s.at.y, x * n + z * c]; }
  /** How much of the way from one place to the next lies in a box: when it goes in and when it comes out, 0 to 1, or nothing. */
  static span(a: readonly number[], b: readonly number[], half: readonly number[]): [number, number] | null { let lo = 0, hi = 1; for (let k = 0; k < 3; k++) { const d = b[k]! - a[k]!; if (Math.abs(d) < 1e-9) { if (Math.abs(a[k]!) > half[k]!) return null; continue; } const t = (-half[k]! - a[k]!) / d, u = (half[k]! - a[k]!) / d; lo = Math.max(lo, Math.min(t, u)); hi = Math.min(hi, Math.max(t, u)); if (lo > hi) return null; } return [lo, hi]; }
  after(dt: number): void {
    if (!this.list.size) return; for (const s of this.list) s.lit += dt; const seen = new Set<object>();
    for (const t of this.movers()) {
      const p = this.at(t); if (!p) continue; seen.add(t); const q = this.was.get(t), now = { x: p.x, y: p.y + 0.9, z: p.z }; if (!q) { this.was.set(t, new THREE.Vector3(now.x, now.y, now.z)); for (const s of this.list) { const l = this.into(s, now); if (s.size.z > 0 && [s.size.x, s.size.y, s.size.z].every((d, k) => Math.abs(l[k]!) <= d / 2)) s.inside.add(t); } continue; }
      const far = Math.hypot(now.x - q.x, now.z - q.z); /* Put somewhere else by hand, not gone there. */ if (far > 20) { q.set(now.x, now.y, now.z); continue; }
      for (const s of this.list) {
        const r = Math.hypot(s.size.x, s.size.z) / 2 + far; if (Math.abs(now.x - s.at.x) > r || Math.abs(now.z - s.at.z) > r) { if (!s.inside.has(t)) continue; } const a = this.into(s, q), b = this.into(s, now), speed = far / Math.max(dt, 1e-6), say = (e: "enter" | "leave", way: 1 | -1, k: number): void => { s.lit = 0; const at = { x: q.x + (now.x - q.x) * k, y: q.y + (now.y - q.y) * k, z: q.z + (now.z - q.z) * k }; if (e === "enter") s.through++; this.things.emit("shapes", e, s, { who: t, way, at, speed }); };
        if (s.size.z === 0) { if (a[2] < 0 === b[2] < 0) continue; const k = a[2] / (a[2] - b[2]), x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k; if (Math.abs(x) <= s.size.x / 2 && Math.abs(y) <= s.size.y / 2) say("enter", b[2] > a[2] ? 1 : -1, k); continue; }
        const half = [s.size.x / 2, s.size.y / 2, s.size.z / 2], in_ = b.every((v, k) => Math.abs(v) <= half[k]!), had = s.inside.has(t), way = b[2] >= a[2] ? 1 : -1; if (in_ && !had) { s.inside.add(t); say("enter", way, 1); } else if (!in_ && had) { s.inside.delete(t); say("leave", way, 1); } else if (!in_ && !had) { const c = Shapes.span(a, b, half); if (c && c[1] > c[0]) { say("enter", way, c[0]); say("leave", way, c[1]); } }
      }
      q.set(now.x, now.y, now.z);
    }
    for (const t of this.was.keys()) if (!seen.has(t)) { this.was.delete(t); for (const s of this.list) s.inside.delete(t); }
  }
}
