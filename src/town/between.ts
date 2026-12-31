// How somebody of the crowd gets from one floor to another: by a moving stair, a lift or a stair, whichever of them
// the place has. Each of those is a kind of ride with the same four things asked of it (town/riders.ts for escalators,
// town/liftriders.ts for lifts); this chooses between them, once, when somebody who is nowhere is wanted somewhere.
import type * as THREE from "three";
/** What somebody is about, as much as the crowd reads of it: whether they were put down standing. */
export interface Going { on: boolean }
/** Somebody a ride moves: a passer-by of the crowd's. */
export interface Walker { at: THREE.Vector3; vel: THREE.Vector3; yaw: number; turn: number; v: number; pace: number; lane: number }
export interface Rides {
  readonly kind: "escalator" | "lift" | "stair" | "train";
  /** Somebody who is nowhere is wanted here: puts them where nobody looks, or says there is no call for them. `spread`: anywhere, as when a place is first come to. */
  enter(p: Walker, eye: THREE.Vector3, look: THREE.Vector3, spread: boolean, random: () => number): Going | null;
  /** Done with, or given up: an errand already left is left alone. */ leave(e: Going): void;
  /** Once a tick, before any of them. */ tick(dt: number): void;
  /** Moves somebody on. False once they are done and nobody looks. */
  step(p: Walker, e: Going, dt: number, others: readonly { at: THREE.Vector3 }[], eye: THREE.Vector3, look: THREE.Vector3): boolean;
  /** Set by whoever chooses: is an alarm sounding where this place is? */ alarm?: (at: THREE.Vector3) => boolean;
  /** Is this where people come out of it or wait for it? */ landing?(at: THREE.Vector3): boolean;
}
/** Of three who change floors, two go one floor and one goes further. */ const ONE = 2 / 3;

export class Between {
  private readonly all: Rides[] = []; private readonly by = new WeakMap<Going, Rides>();
  /** Is an alarm sounding in the building that holds this place? Whoever makes alarms sets it. While one sounds nobody is sent to a lift or a moving stair: stairs are the way out. */
  alarm: (at: THREE.Vector3) => boolean = () => false;
  add(r: Rides): this { this.all.push(r); r.alarm = (at) => this.alarm(at); return this; }
  /** The one rule. Somebody going one floor takes the moving stair if there is one, then the stair, then the lift; somebody going further takes the lift first. Whichever has no call for anybody near passes them to the next. */
  enter(p: Walker, eye: THREE.Vector3, look: THREE.Vector3, spread: boolean, random: () => number): Going | null {
    const order: Rides["kind"][] = this.alarm(eye) ? ["stair"] : random() < ONE ? ["escalator", "stair", "lift"] : ["lift", "escalator", "stair"];
    /* At a platform the train comes first. */ if (!this.alarm(eye)) order.unshift("train"); for (const kind of order) for (const r of this.all) { if (r.kind !== kind) continue; const e = r.enter(p, eye, look, spread, random); if (e) { this.by.set(e, r); return e; } } return null;
  }
  leave(e: Going): void { this.by.get(e)?.leave(e); }
  /** Whether a place is where people come off any of them or wait for one: nobody else is to stand there. */
  landing(at: THREE.Vector3): boolean { return this.all.some((r) => r.landing?.(at) ?? false); }
  tick(dt: number): void { for (const r of this.all) r.tick(dt); }
  /** With no time gone by (a picture held still) nobody is moved: a speed is a distance over that time. */
  step(p: Walker, e: Going, dt: number, others: readonly { at: THREE.Vector3 }[], eye: THREE.Vector3, look: THREE.Vector3): boolean { return dt <= 0 ? this.by.has(e) : (this.by.get(e)?.step(p, e, dt, others, eye, look) ?? false); }
}
