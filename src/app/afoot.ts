// Whoever is on a floor that moves and is not one of the two people: the camera that walks with nobody seen, and dogs and
// cats. What a floor does with a body is town/frames.ts; a lift, a step of an escalator and a turning door are one to this.
import * as THREE from "three";
import { type Carried, type Frames, Rider } from "../town/frames.js";
import type { Animal } from "../town/animals/body.js";
/** How high the eye of the walking camera is above its feet (controls.ts). */ const EYE = 1.66;
export class Afoot {
  private readonly rider = new Rider(); private readonly feet: Carried = { at: new THREE.Vector3(), yaw: 0 }; private readonly was = new THREE.Vector3(); private readonly paws = new Map<Animal, Rider>(); private readonly paw: Carried = { at: new THREE.Vector3(), yaw: 0 };
  constructor(private readonly frames: Frames) {}
  /** The camera has walked, and floors have not moved yet: which it stands on, and where on it. */
  stand(cam: THREE.Vector3, walks: boolean): void { if (!walks) { this.rider.frame = null; return; } this.feet.at.copy(cam).setY(cam.y - EYE); this.frames.stand(this.rider, this.feet); }
  /** Floors have moved, and nobody else has: it goes where its own went, and turns as far. Gives back the turn. */
  carry(cam: THREE.Vector3): number { this.was.copy(this.feet.at); this.feet.yaw = 0; if (!this.rider.frame || !this.frames.carry(this.rider, this.feet)) return 0; cam.add(this.feet.at).sub(this.was); return this.feet.yaw; }
  /** The walking camera as somebody the crowd leaves room for, while it is on such a floor; nobody otherwise. */ get here(): { at: THREE.Vector3; vel: THREE.Vector3 }[] { return this.rider.frame ? this.me : []; } private readonly me = [{ at: this.feet.at, vel: new THREE.Vector3() }];
  /** The same for whoever goes on four feet, near enough to be seen on one: carried, then asked again which floor is under them, for their own step comes later. */
  beasts(all: readonly { a: Animal; far: number }[]): void {
    for (const a of this.paws.keys()) if (!a.alive) this.paws.delete(a); if (!this.frames.list.length) return; const b = this.paw;
    for (const { a, far } of all) { const f = a.four; if (!f || far > 45) continue; let r = this.paws.get(a); if (r?.frame) { b.at.set(f.at[0]!, f.at[1]!, f.at[2]!); b.yaw = f.yaw; this.was.copy(b.at); if (!f.flying && this.frames.carry(r, b)) f.taken(b.at.x - this.was.x, b.at.y - this.was.y, b.at.z - this.was.z); } if (!r) this.paws.set(a, (r = new Rider())); }
  }
  /** After they have stepped: which floor each is on now. */
  settle(): void { const b = this.paw; for (const [a, r] of this.paws) { const f = a.four!; b.at.set(f.at[0]!, f.at[1]!, f.at[2]!); b.yaw = f.yaw; this.frames.stand(r, b); } }
}
