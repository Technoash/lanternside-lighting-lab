// How the world goes on while frames come as they may. A frame is not one step: it is shared out into steps no longer than
// a sixtieth of a second or so, all as long as each other, and the last of them ends when the frame does. So walking, floors,
// lifts and cars meet the town in steps of one size whether sixty frames come in a second or ten, and what is drawn is
// always the world as it is now, with nothing guessed between two steps.
import * as THREE from "three";
/** The longest a step should be. */ export const STEP = 1 / 60;
/** A step may be this much longer before two are made of it: frames of a screen at 60 are not all of one length. */ export const SLACK = 1.1;
/** The longest frame made up for. Slower than ten a second, the world slows down instead: it never takes a longer step. */ export const MOST = 0.1;
/** The most of a frame, in ms, that steps may take of a computer too slow for them. Past it the world slows down too. */ const BUSY = 40;
/** How many steps a frame this long is, and how long each. */
export const share = (dt: number): { n: number; dt: number } => { const all = Math.min(MOST, Math.max(0, dt)), n = Math.max(1, Math.ceil(all / (STEP * SLACK) - 1e-6)); return { n, dt: all / n }; };
export class Pace {
  /** What one step has lately cost, in ms. */ cost = 0;
  /** A frame of the browser's, `real` seconds after the last: how much of it the world goes on by. */
  allow(real: number): number { const { n, dt } = share(real), most = this.cost > 0 ? Math.max(2, Math.floor(BUSY / this.cost)) : n; return Math.min(n, most) * dt; }
  /** `n` steps took this long. One that waited for something is not what they cost. */ spent(ms: number, n: number): void { const one = Math.min(ms / Math.max(1, n), 60); this.cost += (one - this.cost) * 0.05; }
}
/** Where everything that moves was in the last picture, for whatever tells the graphics card how far it has come since (patchGbuffer). Each thing writes that down as it takes a step, which is right while a frame is one step; of several, the first one's is the one to keep. */
export class Before {
  private readonly of = new Map<THREE.IUniform<THREE.Matrix4>, { by: WeakRef<object>; kept: THREE.Matrix4 }>(); private had = false;
  /** Something that moves: where it writes down where it was, and what goes with it when it goes. */ add(prev: THREE.IUniform<THREE.Matrix4>, by: object): void { this.of.set(prev, { by: new WeakRef(by), kept: new THREE.Matrix4() }); }
  /** Somebody who sees to it alone. */ leave(prev: THREE.IUniform<THREE.Matrix4>): void { this.of.delete(prev); }
  /** Whether this step is the first since the last picture. */ get fresh(): boolean { return !this.had; }
  get size(): number { return this.of.size; }
  /** The picture is made: the next step is the first of another. */ drawn(): void { this.had = false; }
  /** After everybody has written it down, once a step. */
  step(): void {
    if (!this.had) { this.had = true; for (const [p, o] of this.of) if (o.by.deref()) o.kept.copy(p.value); else this.of.delete(p); return; }
    for (const [p, { kept }] of this.of) { const a = p.value.elements, b = kept.elements; /* Put somewhere else in between: it has not come from there. */ if ((a[12]! - b[12]!) ** 2 + (a[13]! - b[13]!) ** 2 + (a[14]! - b[14]!) ** 2 < FAR * FAR) p.value.copy(kept); }
  }
}
/** Nothing goes further than this between two pictures, in metres. */ const FAR = 12;
export const past = new Before();
