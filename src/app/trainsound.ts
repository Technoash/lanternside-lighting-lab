// What of a train is heard, and when: from its state and the clock alone, so a machine that only follows a train hears it
// as the one does that decides. The sounds themselves are audio/town/trains.ts. Off with `on`, or with the cars on the desk.
import * as THREE from "three";
import { leafAt, type Moved, type RailPlan, type RailState } from "../town/railrun.js";
/** As much of the engine as this needs (audio/engine.ts). */ type At = { x: number; y: number; z: number }; interface Heard { readonly alive: boolean; set(v: Record<string, number>): void; move(at: At): void; stop(): void } export interface Ears { cue(id: string, o: { at?: At; values?: Record<string, number> }): Heard | null }
/** A train, as much of it as this needs. */ export interface Sounding { readonly plan: RailPlan; readonly now: Moved; readonly rail: { readonly state: RailState }; readonly cars: readonly { along: number; body: { frame: { now: THREE.Matrix4; into(p: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 } } }[]; readonly spec: { bogie: number; long: number; half: number } }
/** Metres between two joints; to where a train is heard at all, and its joints; how often it says that its doors will shut, seconds. */ const JOINT = 25, FAR = 200, KNOCKS = 60, BEEP = 0.5;
const LASTS = ["motor", "roll", "squeal"] as const, A = new THREE.Vector3(), B = new THREE.Vector3();
export class TrainSound {
  /** The switch. */ on = true; private readonly held = new Map<string, Heard>(); private t: number | null = null; private s = 0;
  constructor(private readonly train: Sounding) {}
  private has(k: number): number { return this.held.has(`motor:${k}`) ? 1 : 0; }
  private hush(): void { for (const h of this.held.values()) h.stop(); this.held.clear(); this.t = null; }
  /** Once a tick, when its floors have settled. `ear`: where it is heard from. */
  step(ears: Ears | null, t: number, ear: THREE.Vector3): void {
    const { plan: p, now, cars, rail: { state: r }, spec } = this.train; if (!ears || !this.on) { if (this.held.size || this.t !== null) this.hush(); return; }
    const near = cars.map((c, k) => { const q = c.body.frame.into(ear, A), out = Math.max(Math.abs(q.x) - spec.half, Math.abs(q.z) - spec.long / 2, 0); return { c, k, d: Math.hypot(Math.max(0, Math.abs(q.x) - spec.half), Math.max(0, Math.abs(q.z) - spec.long / 2)), in: out === 0 && Math.abs(q.y - 1) < 2 }; }).sort((a, b) => a.d - b.d - /* Of two as near, the one that is heard already. */ (this.has(a.k) - this.has(b.k)) * 3), inside = near.some((n) => n.in), was = this.t; this.t = t;
    if (near[0]!.d > FAR) { this.hush(); return; } const doors = Math.max(...r.leaves.map((l) => (r.does === "stand" ? leafAt(p, l, t) : 0))), shut = inside ? 1 - doors : 0, kmh = Math.abs(now.v) * 3.6, slows = now.a * Math.sign(now.v) < 0;
    // What lasts: in the car nearest and the one after it.
    const values = { kmh, pull: Math.min(1, Math.abs(now.a) / p.pull.up), shut, bite: slows && kmh > 0.5 ? Math.min(1, Math.abs(now.a) / p.pull.hard) * Math.max(0, 1 - kmh / 28) : 0 };
    const want = new Map<string, { of: string; at: At }>(); for (const { c, k, d } of near.slice(0, 2)) if (d < FAR) { const at = this.out(c, 0, -0.6, Math.max(-spec.long / 2, Math.min(spec.long / 2, c.body.frame.into(ear, A).z))); for (const of of LASTS) if (of === "squeal" ? values.bite > 0 : kmh > 0.2) want.set(`${of}:${k}`, { of, at }); }
    for (const [k, h] of this.held) if (!want.has(k) || !h.alive) { h.stop(); this.held.delete(k); } for (const [k, { of, at }] of want) { const h = this.held.get(k); if (h) { h.move(at); h.set(values); } else { const n = ears.cue(`train.${of}`, { at, values }); if (n) this.held.set(k, n); } }
    // What happens at a moment: whatever has come due since the last tick, and nothing that was before it.
    if (was === null || t <= was || t - was > 1) { this.s = now.s; return; } const due = (x: number): boolean => x > was && x <= t, all = (id: string, high: number): void => { for (const { c, d } of near) if (d < 45) ears.cue(id, { at: this.out(c, 0, high, 0), values: { shut: 0 } }); };
    if (Math.abs(now.s - this.s) < 20) for (const { c } of near) for (const e of [-1, 1]) { const o = c.along + e * spec.bogie, a = Math.floor((this.s + o) / JOINT), b = Math.floor((now.s + o) / JOINT); if (a !== b) { const at = this.out(c, 0, -1, e * spec.bogie); if (Math.hypot(at.x - ear.x, at.z - ear.z) < KNOCKS) ears.cue("train.joint", { at, values: { kmh, shut } }); } } this.s = now.s;
    if (r.does === "stand" && due(r.t)) for (const { c, d } of near.slice(0, 2)) if (d < 70) ears.cue("train.air", { at: this.out(c, 0, -0.7, spec.bogie), values: { shut } });
    if (r.does !== "stand") return; const first = r.leaves[0]!; if (r.leaves.some((l) => !l.met && due(l.t))) { all("train.chime", 2); all("train.door.open", 1); }
    r.leaves.forEach((l, k) => { if (l.met && due(l.t)) { const c = cars[Math.floor(k / (p.doors / cars.length))]!; ears.cue("train.door.open", { at: this.out(c, 0, 1, 0), values: { shut: 0 } }); } });
    const shuts = Math.min(...r.leaves.filter((l) => leafAt(p, l, t) > 0).map((l) => l.shuts), Infinity); if (shuts < Infinity) { const from = shuts - p.times.warn, a = Math.floor((was - from) / BEEP), b = Math.floor((t - from) / BEEP); if (t >= from && t < shuts + p.times.shut && a !== b) all("train.beep", 2); } if (r.leaves.some((l) => due(l.shuts) && (l.met > 0 || l === first))) all("train.door.shut", 1);
  }
  private out(c: Sounding["cars"][number], x: number, y: number, z: number): At { const v = B.set(x, y, z).applyMatrix4(c.body.frame.now); return { x: v.x, y: v.y, z: v.z }; }
}
