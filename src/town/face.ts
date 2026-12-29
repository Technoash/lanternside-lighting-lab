// A face with something going on behind it: it blinks, looks about and at whoever is near, and wears small moods that
// come and go. It breathes, and nothing in it moves alone: a smile takes the cheeks, the lower lids and the wings of the
// nose with it, a word the brows. What it says (speech.ts) is laid over that. Sixteen shapes, in the order tools/person/bake.py makes them.
import * as THREE from "three";
import type { Person } from "./person.js";
import { PLAY_ROWS, push, type Play } from "./folk/play.js";
const clamp = THREE.MathUtils.clamp;
export const SHAPES = ["blink", "smile", "browUp", "squint", "jaw", "wide", "pucker", "press", "upper", "lower", "frown", "funnel", "worry", "sneer", "browDown", "widen"] as const;
export type Shape = (typeof SHAPES)[number]; export type Look = Partial<Record<Shape, number>>;
const AT = Object.fromEntries(SHAPES.map((s, i) => [s, i])) as Record<Shape, number>;
/** What crosses a face with nothing much to do, and how often. */
const MOODS: [number, Look][] = [
  [6, { smile: 0.12 }], [4, { smile: 0.45, squint: 0.08 }], [2.4, { smile: 0.8, upper: 0.22, jaw: 0.07, squint: 0.16 }], [1.6, { press: 0.4, browDown: 0.18 }],
  [1.4, { browUp: 0.55, widen: 0.2 }], [1.2, { browDown: 0.35, squint: 0.2, pucker: 0.12 }], [1, { worry: 0.45, frown: 0.12 }], [1.2, { jaw: 0.09, lower: 0.1 }], [0.8, { wide: 0.35, smile: 0.2, browUp: 0.2 }],
];
const ALL = MOODS.reduce((n, m) => n + m[0], 0);
/** Metres from the camera past which only the shapes move. */ const NEAR = 9;
const ease = (t: number): number => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
export class Face {
  private t = 0; private blinkAt = 1.4; private lookAt = 0; private readonly look = new THREE.Vector2(); readonly gaze = new THREE.Vector2(); private moodAt = 0; private seed: number; private readonly near = new THREE.Vector3(); private readonly now = new Float32Array(16); private wish: Look = MOODS[0]![1]; private pupil = 0.36;
  /** Somebody else worth looking at, most of the time. */ regard: THREE.Vector3 | null = null;
  /** An expression held on purpose, in place of the passing ones. */ hold: Look | null = null; /** The mouth of somebody talking, added on top; and how much talking there is, 0 to 1. */ readonly speech = new Float32Array(16); talk = 0;
  /** How bright it is where they look, 0 to 1: asked now and then, not every frame. */ glare: (() => number) | null = null; private bright = 0; private brightTo = 0; private brightAt = 0;
  private breath: number; private readonly side: [number, number]; private swallowAt: number; private said: Look = {}; private saidAt = -9; private saidLong = 0.4; private wasTalking = false; private gasp = 0; private readonly play: Play = { smileSide: 0, browSide: 0, flare: 0, tip: 0, cheek: [0, 0], chin: 0, swallow: 0, on: false };
  constructor(private readonly me: Person) { this.seed = 11 + me.who * 97; this.breath = this.rnd(); /* Which side leads, for good. */ this.side = [(this.rnd() < 0.5 ? -1 : 1) * (0.08 + 0.08 * this.rnd()), (this.rnd() < 0.5 ? -1 : 1) * (0.10 + 0.14 * this.rnd())]; this.swallowAt = 9 + 14 * this.rnd(); }
  private rnd(): number { this.seed = (Math.imul(this.seed, 48271) >>> 0) % 2147483647; return this.seed / 2147483647; }
  /** A word that matters: the brows go up a little, not always the same part of them, and sometimes the lids come down with it. */
  stress(): void { const r = this.rnd(), k = 0.6 + 0.6 * this.rnd(); this.said = r < 0.4 ? { browUp: 0.30 * k, worry: 0.12 * k } : r < 0.62 ? { worry: 0.28 * k } : r < 0.8 ? { browDown: 0.20 * k, squint: 0.12 * k } : { browUp: 0.16 * k, widen: 0.22 * k }; this.saidAt = this.t; this.saidLong = 0.34 + 0.3 * this.rnd(); if (this.rnd() < 0.10) this.blinkAt = Math.min(this.blinkAt, this.t + 0.12); }
  /** One frame on: written into the frame's faces, 24 numbers a person, and its small pushes (engine/gpu/light.wgsl.ts, Frame.face and Frame.play). */
  step(dt: number, camera: THREE.Vector3, out: Float32Array, pushes?: Float32Array): void {
    const at = this.regard && this.t % 8.5 < 6 ? this.regard : camera, o = this.me.who * 24, d = Math.min(dt, 0.1), fast = this.me.speed.length(), moving = fast > 0.32, w = this.now, close = camera.distanceTo(this.me.eyes) < NEAR; this.t += d;
    // Eyes jump, then hold. Mostly at you if you are close enough to talk to: from one eye to the other to the mouth, and away for a moment to think of the next word.
    const n = this.near.copy(at).sub(this.me.eyes), far = n.length(), side = Math.atan2(n.x, n.z) - this.me.yaw, turn = Math.atan2(Math.sin(side), Math.cos(side)), up = Math.asin(clamp(n.y / Math.max(far, 0.01), -1, 1)), sees = far < 5 && Math.abs(turn) < (at === camera ? 0.95 : 1.4) && !moving, talking = this.talk > 0.5;
    if (this.t > this.lookAt) { const you = sees && this.rnd() < (talking ? 0.80 : 0.76), wide = clamp(0.034 / Math.max(far, 0.3), 0.008, 0.055); this.lookAt = this.t + (talking ? (you ? 0.30 + 0.32 * this.rnd() : 0.45 + 0.5 * this.rnd()) : you ? 0.7 + 1.9 * this.rnd() : 0.5 + 1.3 * this.rnd()); const r = this.rnd(), a = you ? (r < 0.36 ? -wide : r < 0.72 ? wide : 0) + (this.rnd() - 0.5) * 0.012 : (this.rnd() - 0.5) * (talking ? 0.42 : 0.7), h = you ? (r < 0.72 ? 0 : -2 * wide) + (this.rnd() - 0.5) * 0.010 : (this.rnd() - 0.5) * 0.24 + (talking ? 0.03 : 0); this.look.set(you || (talking && sees) ? turn + a : a, you || (talking && sees) ? up + h : h - 0.03); if (Math.abs(this.look.x - this.gaze.x) > 0.30 && this.rnd() < (talking ? 0.35 : 0.6)) this.blinkAt = Math.min(this.blinkAt, this.t); }
    // Between the jumps an eye is never quite still.
    this.gaze.lerp(this.look, 1 - Math.exp(-46 * d)); const drift = Math.sin(this.t * 2.1 + this.me.who) * 0.003 + Math.sin(this.t * 5.3) * 0.0015;
    if (this.t > this.moodAt) { this.moodAt = this.t + 1.8 + 3.6 * this.rnd(); let r = this.rnd() * ALL; this.wish = MOODS.find((m) => (r -= m[0]) <= 0)?.[1] ?? MOODS[0]![1]; }
    const wish = this.hold ?? this.wish; for (let i = 1; i < 16; i++) { const to = wish[SHAPES[i]!] ?? 0; w[i]! += (to - w[i]!) * (1 - Math.exp(-(to > w[i]! ? 4.5 : 2.6) * d)); }
    // A lid comes down in about a seventh of a second and goes up in a quarter; more often in talk.
    const b = this.t - this.blinkAt; let shut = 0; if (b >= 0) { shut = b < 0.13 ? ease(b / 0.13) : b < 0.145 ? 1 : 1 - ease((b - 0.145) / 0.23); if (b > 0.39) this.blinkAt = this.t + (this.rnd() < 0.06 ? 0.10 : (talking ? 2.0 : 2.7) + (talking ? 2.8 : 3.6) * this.rnd()); }
    // Breath: in over two fifths of it, out over the rest, quicker on the move; a short one in before the first word.
    if (talking && !this.wasTalking) this.gasp = 1; this.wasTalking = talking; this.gasp *= Math.exp(-3.5 * d); this.breath += d * (0.23 + 0.13 * Math.min(4, fast)); const c = this.breath % 1, air = c < 0.4 ? Math.sin((c / 0.4) * Math.PI) : 0, puff = Math.min(1, fast / 4), into = Math.max(air * (0.45 + 0.55 * puff) * (1 - 0.6 * this.talk), this.gasp);
    if (this.glare && this.t > this.brightAt) { this.brightAt = this.t + 0.7; this.brightTo = close ? this.glare() : 0; } this.bright += (this.brightTo - this.bright) * (1 - Math.exp(-2.2 * d));
    const s = (this.t - this.saidAt) / this.saidLong, word = s > 0 && s < 1 ? Math.sin(Math.PI * s ** 0.7) : 0; let gulp = 0; if (this.t > this.swallowAt) { const g = (this.t - this.swallowAt) / 0.8; if (this.talk > 0.05 || g > 1) this.swallowAt = this.t + (g > 1 ? 14 + 22 * this.rnd() : 1.2); else gulp = Math.sin(Math.PI * g); }
    // The head has gone part of the way (person.ts), so the eyes need only do the rest; the lids go up and down with them.
    const x = clamp(this.gaze.x - this.me.turned.x, -0.55, 0.55) + drift, y = clamp(this.gaze.y + this.me.turned.y, -0.3, 0.26), down = clamp(-y * 0.9 + 0.04, 0, 0.35), lid = Math.max(shut, down, this.hold?.blink ?? 0), quiet = 1 - 0.75 * this.talk, eased = (i: number): number => w[i]! * (i >= AT.jaw && i <= AT.funnel ? quiet : i === AT.smile ? 1 - 0.35 * this.talk : 1), still = (k: number, r: number): number => Math.sin(this.t * r + k * 2.4 + this.me.who) * Math.sin(this.t * r * 0.37 + k);
    for (let i = 0; i < 16; i++) out[o + i] = clamp(eased(i) + this.speech[i]! + word * (this.said[SHAPES[i]!] ?? 0), 0, 1.15); const rest = this.me.body.marks?.ease ?? NONE, add = (k: Shape, v: number): void => { out[o + AT[k]]! += v; };
    add("smile", rest[0] * (1 - 0.6 * clamp(out[o + AT.smile]!, 0, 1))); add("browDown", -rest[1] + 0.05 * shut + 0.10 * this.bright); add("browUp", Math.max(0, y) * 0.6 + 0.035 * still(1, 0.9) + 0.03 * into); add("worry", 0.05 * Math.max(0, still(2, 0.7))); add("press", 0.05 * Math.max(0, still(3, 0.5)) * quiet + 0.22 * gulp); add("jaw", 0.010 * into);
    out[o] = lid; out[o + AT.widen] = Math.max(0, out[o + AT.widen]! + Math.max(0, y) * 0.8) * (1 - lid); // A smile that shows teeth lifts the cheeks and lets the jaw go; lips pressed or pushed out cannot smile as wide.
    out[o + AT.smile]! *= 1 - 0.55 * clamp(out[o + AT.pucker]!, 0, 1); const smile = clamp(out[o + AT.smile]!, 0, 1), sneer = clamp(out[o + AT.sneer]!, 0, 1), press = clamp(this.speech[AT.press]! * 1.8 + (this.hold?.press ?? 0) * 0.4, 0, 1), cheek = clamp(1.05 * (smile - 0.10) + 0.35 * sneer + 0.07 * shut + 0.30 * this.bright + 0.12 * out[o + AT.wide]!, 0, 1.2);
    const narrow = Math.max(0, out[o + AT.squint]! + 0.12 * ease((smile - 0.2) / 0.8) + 0.16 * this.bright); /* A smile in the sun narrows the eyes and does not shut them. */ out[o + AT.squint] = (narrow < 0.16 ? narrow : 0.16 + 0.14 * (1 - Math.exp(-(narrow - 0.16) / 0.14))) * (1 - lid); this.pupil += (0.36 - 0.09 * this.bright + 0.02 * Math.sin(this.t * 0.7) - this.pupil) * (1 - Math.exp(-2 * d)); out[o + 16] = x; out[o + 17] = y; out[o + 18] = this.pupil; out[o + 19] = this.talk;
    if (!pushes) return; const p = this.play, wander = still(4, 0.31); p.on = close; p.smileSide = this.side[0] + 0.05 * wander; p.browSide = this.side[1] * (1 + 0.5 * wander); p.flare = 0.85 * into + 0.55 * smile + 0.8 * sneer - 0.30 * press - 0.25 * clamp(out[o + AT.pucker]!, 0, 1); p.tip = press + 0.35 * clamp(out[o + AT.pucker]!, 0, 1) + 0.25 * out[o + AT.jaw]!; p.cheek[0] = cheek * (1 + this.side[0]); p.cheek[1] = cheek * (1 - this.side[0]); p.chin = clamp(press * 0.8 + 0.4 * out[o + AT.pucker]! + 0.5 * out[o + AT.press]!, 0, 1.2); p.swallow = gulp; const m = this.me.body.marks; if (m) push(this.me.body, m.mouth, p, pushes, this.me.who * PLAY_ROWS * 4); else pushes[this.me.who * PLAY_ROWS * 4 + 3] = 0;
  }
}
const NONE: [number, number] = [0, 0];
