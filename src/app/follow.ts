import * as THREE from "three";
import type { Town } from "../town/town.js";
/**
 * The third-person camera. Two things that never mix: where the player aims it (`yaw`, `pitch`), which is theirs, at once
 * and unsmoothed; and how it moves of its own accord, which is laid over that and never written back. The one thing that
 * does turn the aim is swinging round behind somebody on the move, and it lets go the moment the player looks about.
 *
 * It follows the path the player steers, not the body's steps along it: a run must never shake the picture.
 */
export interface Followed { at: THREE.Vector3; goal: THREE.Vector3; vel: THREE.Vector3; /** Eye height over the ground, about. */ tall: number; /** Further off than usual, in metres. */ off?: number; /** Metres farther back than for somebody on foot. */ far?: number; /** How much more readily it comes round behind. */ swing?: number; /** Climbing: where their feet will be at the end of it. */ then?: THREE.Vector3 | null }
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export class Follow {
  yaw = 0; pitch = -0.08; /** How much it moves by itself: 0 none, 1 all. */ life = 1; /** Drawn in over the shoulder to aim, 0 to 1. */ aim = 0; /** 1 over the right shoulder, -1 the left. */ side = 1;
  private readonly eye = new THREE.Vector3(); private readonly lead = new THREE.Vector3(); private away = 2.75; private over = 0; private pace = 0; private lean = 0; private wide = 0; private off = 0; private t = 0; private quiet = 9; private pull = 0; private snap = true; private home: number | null = null; /** How much further down it looks than it is aimed, to see over what they climbed. */ private lift = 0; private held = 0; /** They have been higher than where they will come down: it is over something, not up on to it. */ private crest = false; private readonly spot = new THREE.Vector3(); private falls = 0; /** What it is raised and looks down by for that, or the slope behind would push it into their back. */ private tilt = 0;
  /** The player has looked about: the camera is theirs. */
  look(dx: number, dy: number): void { this.yaw = wrap(this.yaw + dx); this.pitch = clamp(this.pitch + dy, -1.2, 0.75); this.quiet = 0; this.pull = 0; this.home = null; }
  get looked(): number { return this.quiet; }
  /** Ask it round behind them. */
  behind(yaw: number): void { this.home = yaw; }
  cut(): void { this.snap = true; }
  /** What they stand on has moved, and taken them with it (town/frames.ts): the camera goes too. Whoever steers it turns its aim as much. */
  carried(m: THREE.Matrix4): void { const { x, y, z } = this.eye; this.eye.applyMatrix4(m); this.spot.applyMatrix4(m); const dx = this.eye.x - x, dz = this.eye.z - z, go = dx * dx + dz * dz; /* Taken down a slope and looking down it: how steep it falls away before the camera, and so how it rises behind it. */ this.falls = go > 1e-10 ? clamp((-(this.eye.y - y) * -(Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz)) / go, 0, 0.6) : 0; }
  step(dt: number, cam: THREE.PerspectiveCamera, p: Followed, town: Town): void {
    const d = Math.min(dt, 0.1), jump = this.snap || this.eye.distanceTo(p.at) > 6, ease = (rate: number): number => (jump ? 1 : 1 - Math.exp(-d * rate)), k = this.life, go = Math.hypot(p.vel.x, p.vel.z);
    if (jump) { this.lead.set(0, 0, 0); this.lean = 0; this.home = null; this.pull = 0; }
    this.t += d; this.quiet += d; this.pace += (go - this.pace) * ease(2.6); const run = smooth(this.pace, 1.5, 4.8), was = this.yaw;
    // Round behind them: gently, after a while of not being steered, and never for somebody running at the camera.
    if (this.home !== null) { const off = wrap(this.home - this.yaw); this.yaw = wrap(this.yaw + off * ease(9)); this.pitch += (-0.1 - this.pitch) * ease(9); if (Math.abs(off) < 0.01) this.home = null; }
    else if (k > 0 && go > 0.6) { const off = wrap(Math.atan2(-p.vel.x, -p.vel.z) - this.yaw); this.pull += ((this.quiet > 1.4 / (p.swing ?? 1) && Math.abs(off) < 2.2 ? 1 : 0) - this.pull) * (1 - Math.exp(-d * 1.8)); this.yaw = wrap(this.yaw + Math.sin(off) * (0.55 + 0.75 * run) * (p.swing ?? 1) * this.pull * k * d); this.pitch += (-0.1 - this.pitch) * (1 - Math.exp(-d * 0.35)) * this.pull * k; } else this.pull *= Math.exp(-d * 4);
    // Where it turns about: their path, a little behind it, and looking a little to where they are going.
    const e = this.eye; if (jump) e.set(p.goal.x, p.at.y + p.tall, p.goal.z); e.x += (p.goal.x - e.x) * ease(9); e.z += (p.goal.z - e.z) * ease(9); /* Not down with them into the crouch of a landing. */ this.crest = p.then ? this.crest || p.at.y > p.then.y + 0.5 : this.crest && this.held > 0; const down = this.crest && p.then; if (down) { this.spot.set(down.x, down.y + p.tall, down.z); this.held = 0.6; } else this.held -= d; e.y += (Math.max(p.at.y, down ? down.y : -1e9) + p.tall - e.y) * ease(5);
    this.lead.x += (p.vel.x * 0.13 * k - this.lead.x) * ease(2.2); this.lead.z += (p.vel.z * 0.13 * k - this.lead.z) * ease(2.2);
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), at = e.clone().add(this.lead), free = (o: THREE.Vector3, way: THREE.Vector3, far: number, gap: number): number => { const h = town.block(o, way, far + gap, true); return h ? Math.max(0, Math.min(far, h.distance - gap)) : far; };
    // Never round a corner before them: the point it looks at has to be somewhere they could see.
    { const way = at.clone().sub(e), l = way.length(); if (l > 0.01) { const f = free(e, way.divideScalar(l), l, 0.25); at.copy(e).addScaledVector(way, f); } }
    const want = this.side * k * (0.30 - 0.12 * run) + this.side * 0.24 * this.aim, room = free(at, right.clone().multiplyScalar(Math.sign(want) || 1), Math.abs(want), 0.25) * Math.sign(want); this.over += (room - this.over) * ease(Math.abs(room) < Math.abs(this.over) ? 16 : 3); at.addScaledVector(right, this.over);
    // A slow drift, as of a camera held in the hand by somebody standing very still. Three waves that never come round together.
    const s = this.t, drift = k * (0.0034 + 0.0016 * run), dy = drift * (Math.sin(s * 0.53) + 0.6 * Math.sin(s * 0.91 + 1.3)), dp = drift * 0.7 * (Math.sin(s * 0.67 + 0.7) + 0.6 * Math.sin(s * 1.13 + 2.9));
    this.lean += (clamp(jump || d === 0 ? 0 : (wrap(this.yaw - was) / d) * 0.012 * run, -0.016, 0.016) * k - this.lean) * ease(3);
    // Over a wall with them: up before they are down behind it, and back down once they are clear of it.
    if (jump) this.lift = 0; if (down || this.lift > 0.01) { const o = this.held > 0 ? this.spot : at, c = new THREE.Vector3(); let best = 0, most = -1; for (let i = 0; i < 7; i++) { const up = i * 0.18, a = this.pitch - up; if (a < -1.3) break; const f = free(o, c.set(Math.sin(this.yaw) * Math.cos(a), -Math.sin(a), Math.cos(this.yaw) * Math.cos(a)), 2.9, 0.3); if (f > most + 0.15) { most = f; best = up; } if (f > 2.85) break; } this.lift += (best - this.lift) * ease(best > this.lift ? 3.5 : 1.8); }
    this.tilt += (this.falls * 0.32 - this.tilt) * ease(1.4); this.falls = 0;
    const yaw = this.yaw + dy, pitch = clamp(this.pitch + dp - this.lift - this.tilt, -1.4, 1.2), back = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    this.off += ((p.off ?? 0) - this.off) * ease(1.6); const far = 2.75 + this.off + (p.far ?? 0) + k * (0.65 * run + 0.35 * smooth(-this.pitch, 0.3, 1)) - 1.3 * this.aim, gap = Math.max(0.5, town.past(at, back, Math.max(free(at, back, far, 0.25), /* Right under the wall they have come over it stays up where it is, as long as it will see them where they come down. */ this.held > 0 && this.lift > 0.05 ? free(this.spot, back, far, 0.25) : 0), 0.16)); this.away += (gap - this.away) * ease(gap < this.away ? 22 : this.aim > 0 ? 9 : 3);
    this.wide += (k * 7 * run - this.wide) * ease(2.4); cam.fov = BASE + this.wide - 12 * this.aim; cam.position.copy(at).addScaledVector(back, this.away); cam.rotation.set(pitch, yaw, this.lean, "YXZ"); this.snap = false;
  }
}
/** What the lens is when nobody is followed. */ export const BASE = 60;
