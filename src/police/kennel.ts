// The force's dog out in the lab, with whoever is played at the other end of its lead. What it can be told is in dogs.ts; here it is
// fetched, given to somebody, and kept with them. Looks only: it goes after nobody.
import * as THREE from "three";
import type { Animals } from "../app/animals.js"; import type { Person } from "../town/person.js";
import { WorkingDog, type Handler } from "./dogs.js"; import { fingers, inPalm, loosen, shut, slack } from "./grip.js"; import { GRIP } from "./leash.js"; import type { Patrol } from "./patrol.js"; import { HOLD } from "./cars.js";
/** What it can be told from the panel. */ export const ORDERS = { off: "No dog", heel: "Dog to heel", sit: "Sit", lie: "Lie down", wait: "Stay there", loose: "Off the lead", car: "Into the carrier", bark: "Bark" } as const;
export type Order = keyof typeof ORDERS;
/** The left wrist among a person's bones. */ const WRIST = 8, /** Where it lies in the back, across the car, and where it comes down behind it. */ IN = [-0.16, HOLD.y, 1.62] as const, OUT = [0, 0, 3.35] as const, /** Faster than this and they are riding or driving: it stays where it is until they are back. */ FAST = 8, NEAR = 1.0;
export class Kennel {
  dog: WorkingDog | null = null; private p: Person | null = null; private readonly hand = new THREE.Vector3(); private readonly who: Handler = { at: this.hand, vel: { x: 0, z: 0 }, yaw: 0 }; /** Does the lead belong on, and was it left behind? */ private led = true; /** The car it is in, or on its way into or out of. */ private car: Patrol | null = null; private way: "in" | "aboard" | "out" | "gone" = "gone"; private shut = 0; private decked = false; private readonly V = new THREE.Vector3(); private left = false;
  constructor(private readonly animals: () => Animals | null) {}
  /** Closed on the lead's loop; it has no other say in what the arms do. */ private readonly fist = (): void => {};
  /** To this person's left side, with its lead on; the same dog if there is one already. */
  bring(p: Person): WorkingDog | null {
    const all = this.animals(); if (!all) return null; if (this.p && this.p !== p) this.open(); this.p = p; if (!this.dog?.a.alive) { const x = p.at.x + Math.cos(p.yaw) * 0.6 - Math.sin(p.yaw) * 0.5, z = p.at.z - Math.sin(p.yaw) * 0.6 - Math.cos(p.yaw) * 0.5, y = all.places.floor(x, z, p.at.y + 0.6, 2)?.y ?? p.at.y; this.dog = new WorkingDog(all.add("patrol", 0, [x, y, z], p.yaw)); all.work(this.dog); }
    this.led = true; this.left = false; this.follow(); if (this.car && this.way !== "gone") this.way = "out"; else this.dog.heel(this.who); return this.dog;
  }
  private spot(c: Patrol, l: readonly [number, number, number]): [number, number, number] { const v = this.V.set(...l).applyMatrix4(c.root.matrixWorld); return [v.x, v.y, v.z]; }
  /** Into the back of this car: over the sill if it is by, or else it is there already. */
  aboard(c: Patrol, p: Person): void {
    const all = this.animals(); if (!all || !c.lifts) return; if (!this.dog || this.p !== p) this.bring(p); const d = this.dog; if (!d) return; if (this.car && this.car !== c) this.car.lifted = 0; this.car = c; c.root.updateMatrixWorld(true); if (!this.decked) { this.decked = true; all.places.decks.push((x, z) => this.car?.deck(x, z) ?? null); }
    const [x, , z] = this.spot(c, OUT); if (Math.hypot(d.a.x - x, d.a.z - z) < 4) { this.way = "in"; d.stand(); d.clip(false); d.a.go([x, p.at.y, z], "trot", 0.3); } else { const s = this.spot(c, IN); d.a.put(s[0], s[1], s[2], c.heading + Math.PI / 2); d.lie(); this.way = "aboard"; }
  }
  /** The car's back and the dog's way over its sill. True while that is what it is busy with. */
  private ferry(dt: number): boolean {
    const c = this.car, d = this.dog!; if (!c) return false; const w = this.way, wide = w === "in" || w === "out" || this.shut > 0; this.shut -= dt; c.lifted = Math.min(1, Math.max(0, c.lifted + (wide ? dt / 0.9 : -dt / 0.8)));
    if (w === "gone") { if (!c.lifted) this.car = null; return false; } /* From the leap on, or its own sides would push it out as it lands. */ d.a.riding = w === "aboard" || (w === "in" && d.jumping) || c.deck(d.a.x, d.a.z) !== null;
    if (w === "in" && c.lifted >= 1 && !d.jumping) { const s = this.spot(c, IN); if (Math.hypot(d.a.x - s[0], d.a.z - s[2]) < 0.3) { this.way = "aboard"; this.shut = 1.2; d.a.facing(c.heading + Math.PI / 2); d.lie(); } else if (d.a.busy !== "go") d.jump(s, "stand"); }
    else if (w === "out" && c.lifted >= 1 && !d.jumping) { const s = this.spot(c, OUT); if (c.deck(d.a.x, d.a.z) === null) { this.way = "gone"; this.shut = 1.5; d.a.riding = false; d.heel(this.who); } else d.jump([s[0], this.animals()!.places.floor(s[0], s[2], s[1] + 0.6, 1.6)?.y ?? s[1], s[2]], "stand"); }
    else if (w === "aboard") { /* It goes with the car. */ const s = this.spot(c, IN); if (Math.abs(c.speed) > 0.05 || Math.hypot(d.a.x - s[0], d.a.y - s[1], d.a.z - s[2]) > 0.32) d.a.put(s[0], s[1], s[2], c.heading + Math.PI / 2); }
    return true;
  }
  tell(o: Order, p: Person | undefined): void {
    if (o === "off") { this.open(); if (this.dog) this.animals()?.all.remove(this.dog.a); this.dog = this.p = null; this.way = "gone"; return; } if (!this.dog?.a.alive || (p && p !== this.p) || o === "heel") { if (!p || !this.bring(p)) return; } const d = this.dog!;
    /* Not while it is half way over the sill. */ if (this.way === "in" || this.way === "out") { if (o === "bark") d.bark(2); return; } if (o === "sit") d.sit(); else if (o === "lie") d.lie(); else if (o === "wait") { this.led = false; d.wait(this.who); } else if (o === "loose") this.led = false; else if (o === "bark") d.bark(2);
  }
  /** Once everybody has been moved, and the animals too: the lead hangs between where both of them now are. */
  step(dt: number, wind: ArrayLike<number>): void {
    const d = this.dog, p = this.p; if (!d || !p) { const c = this.car; if (c) { c.lifted = Math.max(0, c.lifted - dt / 0.8); if (!c.lifted) this.car = null; } return; } if (!d.a.alive) { this.open(); this.dog = this.p = null; return; } this.follow(); const v = Math.hypot(this.who.vel.x, this.who.vel.z), far = Math.hypot(p.at.x - d.a.x, p.at.z - d.a.z), busy = (p.holding !== null && p.holding !== this.fist) || Boolean(p.ride) || Boolean(p.walker.swim?.on) || !p.root.visible;
    if (this.ferry(dt)) { this.open(); d.step(dt, wind); return; }
    // Somebody who drives off, swims or takes something in their hands lets go of it. It lies down where it is, and comes back to heel when they do.
    if (!this.left && (busy || v > FAST)) { this.left = true; d.wait(this.who); } else if (this.left && !busy && v < 3 && far < 4) { this.left = false; if (this.led) d.heel(this.who); }
    const on = this.led && !this.left; if (!on) d.clip(false); else if (!d.held && far < NEAR) d.clip(true); if (d.held && far > 2.5) d.clip(false); if (d.held) this.close(p); else this.open(); d.step(dt, wind);
  }
  private follow(): void { const p = this.p!, w = this.who; w.at = p.at; w.vel = { x: p.speed.x, z: p.speed.z }; w.yaw = p.yaw; w.hand = inPalm(p, 0, GRIP.half, this.hand).applyMatrix4(p.bones[WRIST]!); }
  private close(p: Person): void { if (p.holding) return; p.holding = this.fist; fingers(p, 0, shut(p, 0, GRIP.half), null, 0); fingers(p, 1, slack(0.18), null, 0); }
  private open(): void { const p = this.p; if (p?.holding === this.fist) { p.holding = null; loosen(p); } }
}
