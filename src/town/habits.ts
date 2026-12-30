// What the two do with their hands when nothing is asked of them: a look at the phone, a call, a coffee drunk standing, a bag of
// shopping. A phone comes out of a pocket and goes back in it. A cup and a bag have nowhere to go, so they come and go only while
// nobody sees it, and are otherwise kept, walking too. Whatever else wants the hands has them at once. Placed by everyday.ts.
import * as THREE from "three";
import type { Viewer } from "../engine/viewer.js";
import type { Instance } from "../engine/rays/rayScene.js";
import type { Person } from "./person.js";
import { Thing, type What } from "./things.js";
const smooth = THREE.MathUtils.smootherstep, M = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), P = new THREE.Vector3(), F = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
/** Seconds: hand to pocket, up out of it, up to the ear or the mouth. */ const FETCH = 0.55, OUT = 1.05, EAR = 0.95, LIP = 1.0;
export type Habit = "phone" | "call" | "cup" | "bag";
export class Habits {
  /** Whoever they are with: never the same thing at once. */ mate: Habits | null = null; /** Told what to have (a scene, a picture); null: as they please. */ private told: readonly Habit[] | null = null; private right: "phone" | "call" | "cup" | null = null; private bag = false;
  private readonly made: Partial<Record<What, Thing>> = {}; private rnd: number; private wait: number; private t = 0; private until = 0; private away = -1; private sip = 0; private sipping = -1; private stood = 0; private readonly hang = { at: new THREE.Vector3(), vel: new THREE.Vector3(), hand: new THREE.Vector3(), on: false }; private shown = false; private readonly look = new THREE.Vector3();
  constructor(private readonly v: Viewer, private readonly town: THREE.Object3D, readonly p: Person) { this.rnd = 5 + p.who * 6151; this.wait = 16 + 14 * this.random(); for (const w of ["cup", "phone", "bag"] as const) { const t = (this.made[w] = new Thing(v, w)); town.add(t.root); } }
  private random(): number { this.rnd = (this.rnd * 48271) % 2147483647; return this.rnd / 2147483647; }
  /** Have these now, a bag and one other thing at most, or nothing; and `please` to go on as they like. */ ask(...h: Habit[]): void { this.told = h; } please(): void { this.told = null; this.wait = 12; }
  /** A way of standing that was picked for them, for as long as their clothes allow it; false if these do not. */ private pose: "pocket" | "strap" | null = null; /** They have changed, and it is given up. */ onStand: () => void = () => {}; stand(h: "pocket" | "strap" | null): boolean { const st = this.p.walker.stance; if (h && !st.may[h]) return false; if (this.pose || h) st.ask(h); this.pose = h; return true; }
  get has(): Habit | null { return this.right ?? (this.bag ? "bag" : null); }
  /** What the eyes are on, if it is in the hand. */ get eyes(): THREE.Vector3 | null { return this.right === "phone" && this.p.daily.out[1] > 0.6 && this.p.daily.up[1] < 0.2 ? this.look : null; }
  /** Before their own step. `seen`: somebody could be looking at them. */
  step(dt: number, seen: boolean): void {
    const { p } = this, w = p.walker, st = w.stance, d = p.daily, busy = p.holding !== null || p.ride !== null || Boolean(w.act) || Boolean(w.swim?.on) || Boolean(p.climb?.busy) || w.grip > 0.01 || p.wet.state === "swim", still = w.idle && Math.hypot(p.speed.x, p.speed.z) < 0.15; this.stood = still ? this.stood + dt : 0;
    if (busy) { this.drop(); return; } const own = this.told === null, tells = this.told?.find((h) => h !== "bag"), ok = own ? st.free || this.pose !== null : true, m = this.mate, his = p.sex === "m";
    if (this.pose) { if (!st.may[this.pose]) { this.stand(null); this.onStand(); } else if (!this.right && !tells) st.ask(this.pose); }
    // A bag: in the left hand, so that the other one is free.
    if (this.bag) { if (own ? !seen && (this.wait < 0 || !ok) : !this.told!.includes("bag")) { d.take(0, null); this.bag = false; this.wait = 40 + 60 * this.random(); } }
    if (this.told?.includes("bag") && !this.bag) this.carry();
    if (this.right) this.has_(dt, seen, still, ok); else if (!own) { if (tells) this.begin(tells); }
    else if ((this.wait -= still || !seen ? dt : 0) < 0 && ok) {
      // Nobody looking: a cup or a bag may be there when they look again. Standing, with the arms down: the phone.
      if (!seen) { const u = this.random(); this.wait = 25 + 40 * this.random(); if (!this.bag && u < (his ? 0.20 : 0.45) && !m?.bag) this.carry(); else if (u > 0.55 && m?.right !== "cup") this.begin("cup"); }
      else if (this.stood > 5 && st.square < 0.3 && !st.rail && (!m || (m.right !== "phone" && m.right !== "call"))) this.begin(this.random() < 0.7 ? "phone" : "call"); else this.wait = 2;
    }
    st.full = this.right ? 2 : this.bag ? 1 : 0; st.down = this.right === "phone" ? smooth(d.out[1], 0.3, 1) * (1 - d.up[1]) : 0;
  }
  private carry(): void { this.bag = true; this.hang.on = false; this.p.daily.take(0, "bag"); this.wait = 60 + 60 * this.random(); }
  private begin(h: "phone" | "call" | "cup"): void { this.right = h; this.t = 0; this.away = -1; this.shown = false; this.sipping = -1; this.sip = 2.5 + 5 * this.random(); this.until = h === "phone" ? 8 + 9 * this.random() : h === "call" ? 14 + 16 * this.random() : 70 + 80 * this.random(); if (h === "cup") { this.p.daily.take(1, "cup"); this.shown = true; } }
  /** Something else wants the hands. */ private drop(): void { const d = this.p.daily, st = this.p.walker.stance; if (this.right) d.take(1, null); if (this.bag) d.take(0, null); this.right = null; this.bag = this.shown = false; st.full = st.down = 0; this.wait = Math.max(this.wait, 20); }
  private has_(dt: number, seen: boolean, still: boolean, ok: boolean): void {
    const d = this.p.daily, st = this.p.walker.stance; if (this.right === "cup") {
      this.t += dt; if (!this.told ? !seen && (this.t > this.until || !ok) : !this.told.includes("cup")) { d.take(1, null); this.right = null; this.shown = false; this.wait = 30 + 50 * this.random(); return; }
      if (this.sipping < 0) { if (still && st.square < 0.3 && (this.sip -= dt) < 0) this.sipping = 0; } else { this.sipping += dt; const u = this.sipping; d.up[1] = smooth(u, 0, LIP) * (1 - smooth(u, LIP + 0.9, 2 * LIP + 1.0)); if (u > 2 * LIP + 1) { this.sipping = -1; d.up[1] = 0; this.sip = 6 + 13 * this.random(); } } return;
    }
    // The phone waits until the arms are down, then: the hand to the pocket, out with it, up; and back the same way.
    if (this.t === 0 && !(st.hold === "hang" || (st.hold === "strap" && st.held === 1))) { if (!still || !ok) this.right = null; return; } if (this.t === 0) { d.take(1, "phone"); d.out[1] = 0; }
    this.t += dt; const call = this.right === "call", t = this.t - FETCH; this.shown = t > 0;
    if (this.away < 0) { d.out[1] = smooth(t, 0, OUT); if (call) d.up[1] = smooth(t, OUT + 0.7, OUT + 0.7 + EAR); if (((this.t > this.until && !this.told) || !still || !ok || st.square > 0.3 || (this.told && !this.told.includes(this.right!))) && (t < 0 || t > OUT + (call ? 0.7 + EAR : 0))) this.away = 0; return; }
    /* Down from the ear first, and then away. */ const was = call ? EAR * 0.9 : 0; this.away += dt * (still ? 1 : 1.5); d.up[1] = call && t > OUT ? 1 - smooth(this.away, 0, was) : 0; d.out[1] = t > OUT ? 1 - smooth(this.away, was * 0.8, was * 0.8 + 0.95) : 0; if (d.out[1] <= 0) { d.take(1, null); this.right = null; this.shown = false; this.wait = 25 + 45 * this.random(); }
  }
  /** Once the body is where it is this frame: the things go with the hands. */
  after(dt: number): void {
    const { p, made } = this, d = p.daily, on = p.root.visible; for (const w of ["cup", "phone"] as const) { const t = made[w]!, has = on && this.shown && d.has[1] === w && d.thing(1, M); if (has) { if (w === "cup") { /* Its hole is toward them however the hand has turned round it. */ Y.setFromMatrixColumn(M, 1).normalize(); F.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); X.copy(F).addScaledVector(Y, -F.dot(Y)).normalize(); Z.crossVectors(X, Y); P.setFromMatrixPosition(M).addScaledVector(Y, 0.012); M.makeBasis(X, Y, Z).setPosition(P); } else this.look.setFromMatrixPosition(M); t.show(true); t.put(M); } else t.show(false); }
    const t = made.bag!; if (!(on && this.bag && d.has[0] === "bag" && d.thing(0, M))) { t.show(false); this.hang.on = false; return; }
    // The bag is a weight on a string from the hand: behind it as it goes, and never far.
    const h = this.hang, long = 0.30; P.setFromMatrixPosition(M); Y.setFromMatrixColumn(M, 1).setY(0).normalize(); if (!h.on || dt > 0.2) { h.on = true; h.at.copy(P).addScaledVector(DOWN, long); h.vel.set(0, 0, 0); } else if (dt > 0) { const n = Math.min(4, Math.ceil(dt / 0.012)), e = dt / n; for (let i = 0; i < n; i++) { h.vel.y -= 9.8 * e; X.copy(h.at).sub(P); h.vel.multiplyScalar(Math.exp(-1.1 * e)); h.at.addScaledVector(h.vel, e); X.copy(h.at).sub(P); const l = X.length(); X.multiplyScalar(long / l); F.copy(P).add(X).sub(h.at); h.at.add(F); h.vel.addScaledVector(F, 1 / e); } Z.copy(P).sub(h.hand).divideScalar(dt); X.copy(h.vel).sub(Z); X.multiplyScalar(1 - Math.exp(-2.2 * dt)); h.vel.sub(X); }
    h.hand.copy(P); Z.copy(P).sub(h.at).normalize(); /* up */ Y.addScaledVector(Z, -Y.dot(Z)).normalize(); X.crossVectors(Z, Y); M.makeBasis(X, Z, Y).setPosition(P); t.show(true); t.put(M);
  }
  instances(): Instance[] { return Object.values(this.made).flatMap((t) => t.instances()); }
}
