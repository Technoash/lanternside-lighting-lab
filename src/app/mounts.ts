// One key gets on, into and off whatever there is: a bicycle, a boat. Whoever has hold of something lets go of that; anybody
// else gets the nearest thing in reach. Anything new to be got into joins the list and nothing else has to know.
import type * as THREE from "three";
import type { Person } from "../town/person.js";
import type { Follow } from "./follow.js";
/** What the player is asking, in the terms controls.ts has. */
export interface Hands { go: number; side: number; fast: boolean; yaw: number; space: boolean; lt: number; rt: number; /** Where they would walk. */ want: THREE.Vector3; keys: ReadonlySet<string>; held: ReadonlySet<string> }
/** Is there something to be got onto, or somebody on it? */ export type Near = "" | "near" | "ride"; export type What = "bike" | "boat" | "motor" | "lift";
export interface Mountable {
  readonly what: What; /** This one has them. */ holds(p: Person): boolean; /** Metres to the nearest they could take, Infinity if there is none. */ gap(p: Person): number; /** On, off, in or out. */ key(p: Person): boolean; /** Say once what the key would do here. */ tell(p: Person): void; /** What the key would do for them now, in a few words. */ words?(p: Person): string;
  /** The player's hands, once a frame. True while they are its. */ act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean; /** Another of the controller's buttons. */ button(p: Person, b: string): boolean; leave(p: Person): void; /** Has them only for a moment, on the way out: no buttons of its own. */ readonly passing?: boolean;
}
/** With a controller the same button also takes the car, so there it has to be plain which is meant. */ const BESIDE = 2;
export class Mounts {
  onNear: (s: Near, what: What) => void = () => {}; private down = false; private was = ""; private for: Person | null = null; /** Somebody was walked or carried this frame. */ private acted = false;
  constructor(private readonly list: Mountable[]) {}
  /** One more kind of thing to get onto. */ join(m: Mountable): void { this.list.push(m); }
  private on(p: Person): Mountable | undefined { return this.list.find((m) => m.holds(p)); }
  private nearest(p: Person, most = Infinity): Mountable | undefined { if (p.walker.act) return undefined; let best: Mountable | undefined; for (const m of this.list) { const g = m.gap(p); if (g < most) { most = g; best = m; } } return best; }
  /** Their hands are not free, and it has been said why (handcuffs): nothing new is got onto or into. A lift's button can be pushed all the same. */ tied: (p: Person) => boolean = () => false;
  key(p: Person | undefined, most?: number): boolean { if (!p) return false; const on = this.on(p), m = on ?? this.nearest(p, most); return !m ? false : (!on && m.what !== "lift" && this.tied(p)) || m.key(p); }
  /** The same for whichever has them or is nearest; `pad`: only what the controller's button would reach. */ words(p: Person | undefined, pad = false): string | null { return (p && (this.on(p) ?? this.nearest(p, pad ? BESIDE : undefined))?.words?.(p)) ?? null; }
  /** The key that is down has been answered already: it is not for a bicycle that happens to stand there. */ answered(): void { this.down = true; }
  button(p: Person | undefined, b: string): boolean { return b === "y" ? this.key(p, BESIDE) : Boolean(p && this.on(p)?.button(p, b)); }
  act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean {
    this.acted = true; const e = h.keys.has("KeyE"); if (e && !this.down) this.key(p); this.down = e; const on = this.on(p); if (on?.passing) return on.act(dt, p, h, cam, follow); const m = on ?? this.nearest(p), is = m ? `${on ? "ride" : "near"} ${m.what}` : ""; if (p !== this.for) { this.for = p; this.was = "?"; } if (is !== this.was) { this.was = is; this.onNear(on ? "ride" : m ? "near" : "", m?.what ?? "bike"); } if (!on) m?.tell(p); return on?.act(dt, p, h, cam, follow) ?? false;
  }
  /** Once a frame, after the player. What is near is said once, not every frame, for it draws the buttons again; and once more when somebody has been away in a car or flying. */
  step(): void { if (!this.acted) this.for = null; this.acted = false; }
  leave(p: Person): void { for (const m of this.list) m.leave(p); }
}
