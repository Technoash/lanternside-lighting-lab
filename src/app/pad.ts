import { type Given, type Input, PUSHED } from "./input.js";
import { BUTTONS, type PadButton } from "./pads.js";
/** A game controller as the game feels it, in the standard layout (A, B, X, Y). Read once a frame, just before it is used, and not smoothed: what a stick says now is what happens now. Which controller, and whether it is the game's at the moment, is settled before (input.ts).
 * The feel is the game's: its dead zones, its curves and how fast it looks about. */
/** Where a stick or trigger starts to count, where it is already full, how much finer it is near the start, and how much of a plain straight answer is mixed in. */
interface Curve { from: number; full: number; bend: number; straight: number }
const STEER: Curve = { from: 0.1, full: 0.04, bend: 1.5, straight: 0.25 }, GAS: Curve = { from: 0.05, full: 0.03, bend: 1.3, straight: 0 }, BRAKE: Curve = { from: 0.05, full: 0.05, bend: 1, straight: 0 }, LOOK: Curve = { from: 0.12, full: 0.04, bend: 2, straight: 0.1 };
export const shape = (v: number, c: Curve): number => { const n = Math.min(1, Math.max(0, (Math.abs(v) - c.from) / (1 - c.from - c.full))); return Math.sign(v) * ((1 - c.straight) * n ** c.bend + c.straight * n); };
const smooth = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The left stick for aircraft, boats and which way to walk: straight, so that what they make of it is their own. */ const DEAD = 0.13, FULL = 0.96;
/** Radians a second with the right stick right over, and how much faster after it has been held there a moment. */ const RATE = (120 * Math.PI) / 180, BOOST = 1.6, AFTER = 0.25, RAMP = 0.4;
/** How far a stick has to be, and how far it has to have gone, before a hand is on it: a worn one lies off the middle by itself. */ const MOVED = 0.25, WORN = 0.35;
export type { PadButton } from "./pads.js";
interface Motors { effects?: readonly string[]; playEffect(type: string, how: Record<string, number>): Promise<unknown>; reset?(): Promise<unknown> }
const one = (x: number): number => Math.min(1, Math.max(0, x));
export class Pad {
  /** Right and up are positive. */ readonly move = { x: 0, y: 0 }; readonly look = { x: 0, y: 0 }; lt = 0; rt = 0; /** The same for a car: the stick across, and the two pedals. */ steer = 0; gas = 0; brake = 0; /** How fast somebody on foot is asked to go: 0.45 is a walk, 1 a jog. */ pace = 0; /** Less than 1 turns the view slower: a narrow lens. */ fine = 1; readonly held: Set<PadButton>;
  /** What was touched last: decides whose names are shown. */ last: "keys" | "pad" = "keys";
  /** What is down on a controller that isn't one. */ private readonly down = new Set<PadButton>(); private rim = 0; private readonly raw = [0, 0, 0, 0]; private readonly rest = [0, 0, 0, 0]; private pulled = false;
  /** With `input` it is the player's own; without, only what a script lends it. */
  constructor(private readonly input: Input | null = null) { this.held = input?.held ?? new Set(); if (input) input.onHand = (h) => this.hand(h); }
  get on(): boolean { return !this.lent && (this.input?.pads.at ?? -1) >= 0; }
  private hand(h: "keys" | "pad"): void { if (h === "keys") { for (let i = 0; i < 4; i++) this.rest[i] = this.raw[i]!; if (this.last === "pad") this.still(); } this.last = h; }
  /** Round, not square, so that a push a little off straight is not pulled straight. */
  private stick(out: { x: number; y: number }, x: number, y: number, how: (l: number) => number): void { const l = Math.hypot(x, y), k = l > 1e-6 ? how(Math.min(1, l)) / l : 0; out.x = x * k; out.y = 0 - y * k; }
  /** A controller that isn't one: a script's or a recording's (dev/input.ts). While it gives one, no other is read, and it is the game's whether or not the page is in front or a menu is open. */ from: (() => Gamepad | null) | null = null; private lent = false; /** What the game was given last, as a browser would tell of it. */ seen: Pick<Gamepad, "axes" | "buttons"> | null = null;
  private drop(): void { this.still(); this.input?.afresh(); for (const b of [...this.held]) { this.held.delete(b); this.input?.release(b, "pad", true); } this.down.clear(); this.take([0, 0, 0, 0], 0, 0, 0); }
  poll(dt: number): void {
    const own = this.from?.() ?? null; if (Boolean(own) !== this.lent) { this.drop(); this.lent = Boolean(own); if (this.input) this.input.lent = this.lent; } if (own) { this.read(own, dt); return; }
    const g = this.input?.give(dt) ?? null; if (!g) { this.seen = null; this.take([0, 0, 0, 0], 0, 0, dt); return; }
    /* Nobody's hand is on it: a worn stick that lies off the middle by itself does not walk anybody about. */ this.feel(g.axes, g.lt, g.rt, g.downs.length > 0); for (const k of [0, 2]) if (this.last === "keys" && !this.moved(k) && Math.hypot(g.axes[k]!, g.axes[k + 1]!) < WORN) g.axes[k] = g.axes[k + 1] = 0;
    this.seen = { axes: g.axes, buttons: this.told(g) }; this.take(g.axes, g.lt, g.rt, dt); this.input!.deliver(g);
  }
  /** What is held, in a browser's words: a finger near the middle of a trigger comes out on the side it counts for. */
  private told(g: Given): GamepadButton[] { return BUTTONS.map((b) => { const is = this.held.has(b), v = b === "lt" ? g.lt : b === "rt" ? g.rt : Number(is), value = is ? Math.max(v, 0.501) : Math.min(v, 0.5); return { pressed: is, touched: is, value }; }); }
  private read(p: Gamepad, dt: number): void {
    const fresh: PadButton[] = [], up: PadButton[] = []; BUTTONS.forEach((n, i) => { const b = p.buttons[i], is = Boolean(b && (b.pressed || b.value > 0.5)); if (is && !this.down.has(n)) { this.down.add(n); fresh.push(n); } else if (!is && this.down.delete(n)) up.push(n); });
    this.seen = p; const a = [0, 1, 2, 3].map((k) => p.axes[k] ?? 0), lt = p.buttons[6]?.value ?? 0, rt = p.buttons[7]?.value ?? 0; this.feel(a, lt, rt, fresh.length > 0); this.take(a, lt, rt, dt);
    for (const n of up) if (this.held.delete(n)) this.input?.release(n, "pad"); for (const n of fresh) { this.held.add(n); this.input?.press(n, "pad"); }
  }
  private moved(k: number): boolean { return Math.hypot(this.raw[k]! - this.rest[k]!, this.raw[k + 1]! - this.rest[k + 1]!) > MOVED; }
  /** Whether a hand did it. */ private feel(a: number[], lt: number, rt: number, pressed: boolean): void { for (let i = 0; i < 4; i++) this.raw[i] = a[i]!; const pulled = Math.max(lt, rt) > 0.2; if (pressed || (pulled && !this.pulled) || [0, 2].some((k) => Math.hypot(a[k]!, a[k + 1]!) > PUSHED && this.moved(k))) this.hand("pad"); this.pulled = pulled; }
  private take(a: number[], lt: number, rt: number, dt: number): void {
    this.stick(this.move, a[0]!, a[1]!, (l) => Math.min(1, Math.max(0, (l - DEAD) / (FULL - DEAD)))); this.stick(this.look, a[2]!, a[3]!, (l) => shape(l, LOOK)); this.lt = lt; this.rt = rt;
    this.steer = shape(a[0]!, STEER); this.gas = shape(rt, GAS); this.brake = shape(lt, BRAKE); const push = shape(Math.min(1, Math.hypot(a[0]!, a[1]!)), STEER); this.pace = 0.45 + 0.55 * smooth(push, 0.55, 0.9); this.rim = Math.hypot(this.look.x, this.look.y) >= 0.95 ? this.rim + dt : 0;
  }
  /** How far the right stick turns the view this frame, in radians. Held right over, it speeds up after a moment. */
  turn(dt: number): { x: number; y: number } { const fast = RATE * this.fine * (1 + (BOOST - 1) * smooth(this.rim, AFTER, AFTER + RAMP)); return { x: -this.look.x * fast * dt, y: this.look.y * fast * dt }; }
  // The motors. Not every browser gives them, and one that will not shake is not worth an error.
  private motors(): Motors | null { return !this.on ? null : ((this.input!.pads.now as unknown as { vibrationActuator?: Motors } | null)?.vibrationActuator ?? null); } private shaking = false;
  /** The light quick motor and the heavy slow one, 0 to 1, for so many milliseconds; and those in the triggers, where there are any. */
  shake(light: number, heavy: number, ms: number, left = 0, right = 0): void { const m = this.motors(); if (!m) return; this.shaking = true; void m.playEffect("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: one(light), strongMagnitude: one(heavy) })?.catch?.(() => {}); if ((left > 0 || right > 0) && m.effects?.includes("trigger-rumble")) void m.playEffect("trigger-rumble", { startDelay: 0, duration: ms, leftTrigger: one(left), rightTrigger: one(right) })?.catch?.(() => {}); }
  still(): void { if (this.shaking) { this.shaking = false; void this.motors()?.reset?.()?.catch?.(() => {}); } }
}
