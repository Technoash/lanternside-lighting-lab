// What has been thrown, from the hand to the bang and as long after as it matters: grenades on their way, blasts, a flash in the eyes and
// ringing ears, smoke poured into the air (engine/gpu/smoke.ts).
import * as THREE from "three";
import type { LabSound } from "../audio/lab.js";
import type { Instance } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import type { TownField } from "./field.js";
import { Piece, type Part } from "./kit.js";
import { KITS } from "./kits.js";
import type { Cases, Marks } from "./litter.js";
import { Mark } from "./marks.wgsl.js";
import { Prop } from "./prop.js";
import { Kind, type Sparks } from "./sparks.js";
import { Dice, Spring3 } from "./spring.js";
import { blast, blindness, dazzle, Lob, LOADS, type Load } from "./throwing.js";
interface Out { lob: Lob; prop: Prop; load: Load; after: number; far: number; soot: boolean }
export const ORDER: Load[] = ["frag", "flash", "smoke"], POCKETS: Record<Load, number> = { frag: 4, flash: 4, smoke: 3 };
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), M = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), STILL = { joints: {}, loose: {} };
let lever: Part | null = null; /** The spring throws it off as soon as nobody holds it down. */ const leverOf = (): Part => (lever ??= new Piece("lever", "park").sweep([[0, 6, -44], [0, 5, -34], [0, 0, -22], [0, -1, 20], [0, 1, 44]], [[-6, -0.6], [6, -0.6], [6, 0.6], [-6, 0.6]], [1, 0, 0]).build());
export class Lobs {
  readonly bag: Record<Load, number> = { ...POCKETS }; load: Load = "frag"; readonly out: Out[] = []; private readonly spare = new Map<Load, Prop[]>(); private readonly dice = new Dice(4409); /** What a blast does to a head, radians. */ readonly shake = new Spring3(7.5, 0.34); private blind = 0; private blindT = 0; private deaf = 0; private ringing = false; private readonly now = new THREE.Vector3();
  /** A blast here, for whoever stands in its way: how much of it reaches somebody at a place. */ onBlast: (at: THREE.Vector3, load: Load, reaches: (feet: THREE.Vector3, high: number) => number) => void = () => {};
  constructor(private readonly v: Viewer, private readonly field: TownField, private readonly sparks: Sparks, private readonly marks: Marks, private readonly cases: Cases, private readonly sound: LabSound, private readonly say: (what: string, at: THREE.Vector3, values?: Record<string, number | string>) => void, private readonly root: THREE.Object3D) {}
  next(): Load { const i = ORDER.indexOf(this.load); this.load = ORDER.slice(i + 1).concat(ORDER.slice(0, i + 1)).find((l) => this.bag[l] > 0) ?? ORDER[(i + 1) % 3]!; return this.load; }
  /** The lever, from a hand that has let go of it. */
  spoon(hand: THREE.Matrix4, carried: THREE.Vector3): void { const d = this.dice, at = V.set(0.03, 0.03, 0).applyMatrix4(hand).clone(), v = new THREE.Vector3(1.6 + d.soft() * 0.4, 1.9, 0.5 * d.soft()).transformDirection(hand).multiplyScalar(2.4).add(carried); this.cases.throw(leverOf(), at, v, new THREE.Quaternion().setFromRotationMatrix(M.extractRotation(hand)), new THREE.Vector3(d.soft() * 16, d.soft() * 12, 20)); this.say("spoon", at); }
  /** Out of the hand, or from it: `cooked` seconds of its fuse are gone. */
  throw(load: Load, at: THREE.Vector3, q: THREE.Quaternion, v: THREE.Vector3, cooked: number): void {
    // It leaves from the eye's side of any wall the hand has gone into.
    const list = this.spare.get(load) ?? this.spare.set(load, []).get(load)!; let prop = list.pop(); if (!prop) { prop = new Prop(this.v, KITS[load]!().model); prop.hidden.add("pin").add("spoon"); prop.root.traverse((o) => { o.userData.own = false; }); this.root.add(prop.root); } prop.show(true); const lob = new Lob(LOADS[load], at, v, this.dice, cooked); lob.q.copy(q); this.out.push({ lob, prop, load, after: 0, far: 0, soot: false });
  }
  /** All there is to it, at once: in the hand it was kept in too long, or on the ground. */
  go(load: Load, at: THREE.Vector3): void {
    const cam = this.v.camera, look = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld), far = cam.position.distanceTo(at), under = this.field.cast(at, DOWN, 1.4), kind = under ? this.field.kind(under.mat) : "air", smoke = this.v.gpu?.fx.smoke;
    if (load === "smoke") { this.say("smoke", at); smoke?.begin(at); return; }
    this.say(load === "frag" ? "boom" : "bang", at, { indoors: this.sound.scene?.indoors ?? 0 }); smoke?.pushes.push({ at: at.clone(), wide: load === "frag" ? 2.6 : 1.5, v: new THREE.Vector3(), burst: load === "frag" ? 16 : 5 }); const hurt = dazzle(at, cam.position, look, this.field);
    if (load === "frag") { this.sparks.blast(at, under ? under.normal : UP, kind, under !== null); if (under) this.marks.put(at.clone().addScaledVector(DOWN, under.distance), under.normal, Mark.scorch, kind === "water" ? 0 : 1.15); const k = Math.max(0, 1 - far / 26) ** 2; if (k > 0) { const a = this.dice, b = 0.42 * k; this.shake.kick(b * (1.2 + 0.4 * a.soft()), b * 1.3 * a.soft(), b * 1.1 * a.soft()); } this.deaf = Math.max(this.deaf, hurt.deaf * 0.55 * Math.max(0, 1 - far / 9)); }
    else { this.sparks.bang(at); if (hurt.blind > this.blindNow) { this.blind = hurt.blind; this.blindT = 0; } this.deaf = Math.max(this.deaf, hurt.deaf); const k = Math.max(0, 1 - far / 12) ** 2 * 0.16; this.shake.kick(k, k * this.dice.soft(), k * this.dice.soft()); }
    this.onBlast(at, load, load === "frag" ? (feet, high) => blast(at, feet, high, this.field) : (feet, high) => dazzle(at, V.copy(feet).setY(feet.y + high * 0.92), new THREE.Vector3().subVectors(at, feet), this.field).blind);
  }
  get blindNow(): number { return this.blind > 0 ? blindness(this.blind, this.blindT) : 0; }
  step(dt: number): void {
    for (let i = this.out.length - 1; i >= 0; i--) {
      const o = this.out[i]!, l = o.lob; if (!l.gone || o.load === "smoke") { if (!l.gone) l.step(dt, this.field, (hard, kind) => { if (hard > 0.6) this.say("bounce", l.at, { hard, surface: kind }); }, () => this.go(o.load, l.at)); else { o.after += dt; if (dt > 0 && !l.lying) { l.gone = false; l.age = -1e9; l.step(dt, this.field, () => {}, () => {}); l.gone = true; } } }
      // Through smoke that is there already.
      if (!l.gone && l.v.lengthSq() > 4) this.v.gpu?.fx.smoke.pushes.push({ at: l.at.clone(), wide: 0.34, v: l.v.clone().multiplyScalar(0.55), burst: 0 });
      if (l.gone && (o.load !== "smoke" || o.after > 40)) { o.prop.show(false); this.spare.get(o.load)!.push(o.prop); this.out.splice(i, 1); continue; } o.prop.put(M.compose(l.at, l.q, ONE), STILL);
    }
    if (this.blind > 0) { this.blindT += dt; if (this.blindNow < 0.004) this.blind = 0; } this.deaf = Math.max(0, this.deaf - dt / (2.5 + 5 * this.deaf)); const e = this.sound.engine, on = this.deaf > 0.12; if (e && on !== this.ringing) { this.ringing = on; e.snapshot("deaf", on); if (on) this.say("ears", this.v.camera.position, { much: this.deaf }); }
  }
  /** The head knocked about, and what a flash leaves of the picture. Light far past white: the eye shuts itself against it, and is slow to open again. */
  see(dt: number, cam: THREE.PerspectiveCamera): void {
    const s = this.shake.step(dt, this.now); if (s.lengthSq() > 1e-9) { cam.quaternion.multiply(Q.setFromEuler(E.set(s.x, s.y, s.z, "YXZ"))); cam.updateMatrixWorld(); }
    const b = this.blindNow; if (b > 0) { const k = (this.blindT < 0.12 ? 260 : 60) / (0.4 + this.v.day.exposure); this.sparks.over.push([0, 0, 0, 0, 0, 0, 0, 0, k * b, k * b * 0.985, k * b * 0.95, Math.min(1, b * 1.15), Kind.veil, 0, 0, 0.3]); }
  }
  instances(): Instance[] { return this.out.flatMap((o) => o.prop.instances()); }
}
