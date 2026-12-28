// A face with something going on behind it: it blinks, looks about and at whoever is near, and wears small moods that
// come and go. What it says (speech.ts) is laid over that. Sixteen shapes, in the order tools/person/bake.py makes them.
import * as THREE from "three";
import type { Person } from "./person.js";
const clamp = THREE.MathUtils.clamp;
export const SHAPES = ["blink", "smile", "browUp", "squint", "jaw", "wide", "pucker", "press", "upper", "lower", "frown", "funnel", "worry", "sneer", "browDown", "widen"] as const;
export type Shape = (typeof SHAPES)[number]; export type Look = Partial<Record<Shape, number>>;
const AT = Object.fromEntries(SHAPES.map((s, i) => [s, i])) as Record<Shape, number>;
/** What crosses a face with nothing much to do, and how often. */
const MOODS: [number, Look][] = [
  [5, { smile: 0.12 }], [4, { smile: 0.45, squint: 0.08 }], [2.4, { smile: 0.8, upper: 0.22, jaw: 0.07, squint: 0.16 }], [1.6, { press: 0.4, browDown: 0.18 }],
  [1.4, { browUp: 0.55, widen: 0.2 }], [1.2, { browDown: 0.35, squint: 0.2, pucker: 0.12 }], [1, { worry: 0.45, frown: 0.12 }], [1.2, { jaw: 0.09, lower: 0.1 }], [0.8, { wide: 0.35, smile: 0.2, browUp: 0.2 }],
];
const ALL = MOODS.reduce((n, m) => n + m[0], 0);
export class Face {
  private t = 0; private blinkAt = 1.4; private lookAt = 0; private readonly look = new THREE.Vector2(); readonly gaze = new THREE.Vector2(); private moodAt = 0; private seed: number; private readonly near = new THREE.Vector3(); private readonly now = new Float32Array(16); private wish: Look = MOODS[0]![1]; private pupil = 0.36;
  /** Somebody else worth looking at, most of the time. */ regard: THREE.Vector3 | null = null;
  /** An expression held on purpose, in place of the passing ones. */ hold: Look | null = null; /** The mouth of somebody talking, added on top; and how much talking there is, 0 to 1. */ readonly speech = new Float32Array(16); talk = 0;
  constructor(private readonly me: Person) { this.seed = 11 + me.who * 97; }
  private rnd(): number { this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647; return this.seed / 2147483647; }
  /** One frame on: written into the frame's faces, 24 numbers a person (engine/gpu/light.wgsl.ts, Frame.face). */
  step(dt: number, camera: THREE.Vector3, out: Float32Array): void {
    const at = this.regard && this.t % 8.5 < 6 ? this.regard : camera, o = this.me.who * 24, d = Math.min(dt, 0.1), moving = this.me.speed.lengthSq() > 0.1, w = this.now; this.t += d;
    // Eyes jump, then hold. Mostly at you if you are close enough to talk to.
    const n = this.near.copy(at).sub(this.me.eyes), far = n.length(), side = Math.atan2(n.x, n.z) - this.me.yaw, turn = Math.atan2(Math.sin(side), Math.cos(side)), up = Math.asin(clamp(n.y / Math.max(far, 0.01), -1, 1)), sees = far < 5 && Math.abs(turn) < (at === camera ? 0.95 : 1.4) && !moving;
    if (this.t > this.lookAt) { const you = sees && this.rnd() < 0.74; this.lookAt = this.t + (you ? 1.2 + 2.6 * this.rnd() : 0.5 + 1.4 * this.rnd()); const a = (this.rnd() - 0.5) * (you ? 0.05 : 0.7), h = (this.rnd() - 0.5) * (you ? 0.04 : 0.24); this.look.set(you ? turn + a : a, you ? up + h : h - 0.03); if (Math.abs(this.look.x - this.gaze.x) > 0.3 && this.rnd() < 0.6) this.blinkAt = Math.min(this.blinkAt, this.t); }
    // Between the jumps an eye is never quite still.
    this.gaze.lerp(this.look, 1 - Math.exp(-38 * d)); const drift = Math.sin(this.t * 2.1 + this.me.who) * 0.004 + Math.sin(this.t * 5.3) * 0.002;
    if (this.t > this.moodAt) { this.moodAt = this.t + 1.8 + 3.6 * this.rnd(); let r = this.rnd() * ALL; this.wish = MOODS.find((m) => (r -= m[0]) <= 0)?.[1] ?? MOODS[0]![1]; }
    const wish = this.hold ?? this.wish; for (let i = 1; i < 16; i++) { const to = wish[SHAPES[i]!] ?? 0; w[i]! += (to - w[i]!) * (1 - Math.exp(-(to > w[i]! ? 4.5 : 2.6) * d)); }
    // A lid shuts in under a tenth of a second and opens in twice that; it also follows the eye down.
    const b = this.t - this.blinkAt; let shut = 0; if (b >= 0) { shut = b < 0.08 ? b / 0.08 : b < 0.11 ? 1 : Math.max(0, 1 - (b - 0.11) / 0.17); if (b > 0.3) this.blinkAt = this.t + (this.rnd() < 0.14 ? 0.12 : 1.8 + 3.8 * this.rnd()); } shut = shut * shut * (3 - 2 * shut);
    // The head has gone part of the way (person.ts), so the eyes need only do the rest.
    const x = clamp(this.gaze.x - this.me.turned.x, -0.55, 0.55) + drift, y = clamp(this.gaze.y + this.me.turned.y, -0.3, 0.26), down = clamp(-y * 0.9 + 0.04, 0, 0.35), lid = Math.max(shut, down, this.hold?.blink ?? 0), quiet = 1 - 0.75 * this.talk, eased = (i: number): number => w[i]! * (i >= AT.jaw && i <= AT.funnel ? quiet : 1);
    for (let i = 0; i < 16; i++) out[o + i] = clamp(eased(i) + this.speech[i]!, 0, 1.15); out[o] = lid; out[o + AT.browUp]! += Math.max(0, y) * 0.6; out[o + AT.widen] = Math.max(0, out[o + AT.widen]! + Math.max(0, y) * 0.8) * (1 - lid); out[o + AT.squint] = Math.max(0, out[o + AT.squint]! * (1 - lid));
    // A smile that shows teeth lifts the cheeks and lets the jaw go; lips pressed or pushed out cannot smile as wide.
    out[o + AT.smile]! *= 1 - 0.55 * clamp(out[o + AT.pucker]!, 0, 1); this.pupil += (0.36 + 0.03 * Math.sin(this.t * 0.7) - this.pupil) * (1 - Math.exp(-2 * d)); out[o + 16] = x; out[o + 17] = y; out[o + 18] = this.pupil; out[o + 19] = this.talk;
  }
}
