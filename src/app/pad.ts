/** A game controller, in the standard layout (A, B, X, Y). Read once a frame, just before it is used, and not smoothed: what a stick says now is what happens now.
 * The feel is the game's: its dead zones, its curves and how fast it looks about. */
/** Where a stick or trigger starts to count, where it is already full, how much finer it is near the start, and how much of a plain straight answer is mixed in. */
interface Curve { from: number; full: number; bend: number; straight: number }
const STEER: Curve = { from: 0.1, full: 0.04, bend: 1.5, straight: 0.25 }, GAS: Curve = { from: 0.05, full: 0.03, bend: 1.3, straight: 0 }, BRAKE: Curve = { from: 0.05, full: 0.05, bend: 1, straight: 0 }, LOOK: Curve = { from: 0.12, full: 0.04, bend: 2, straight: 0.1 };
export const shape = (v: number, c: Curve): number => { const n = Math.min(1, Math.max(0, (Math.abs(v) - c.from) / (1 - c.from - c.full))); return Math.sign(v) * ((1 - c.straight) * n ** c.bend + c.straight * n); };
const smooth = (x: number, a: number, b: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The left stick for aircraft, boats and which way to walk: straight, so that what they make of it is their own. */ const DEAD = 0.13, FULL = 0.96;
/** Radians a second with the right stick right over, and how much faster after it has been held there a moment. */ const RATE = (120 * Math.PI) / 180, BOOST = 1.6, AFTER = 0.25, RAMP = 0.4;
/** How far a stick has to be, and how far it has to have gone, before a hand is on it: a worn one lies off the middle by itself. */ const PUSHED = 0.3, MOVED = 0.25;
/** Buttons by the standard mapping. */ const NAMES = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "view", "menu", "ls", "rs", "up", "down", "left", "right"] as const;
export type PadButton = (typeof NAMES)[number];
/** Whatever takes the controller while it is open: the panel. */ export interface Menu { open(): boolean; press(b: PadButton): void; /** The sticks as they are, down positive, and the triggers. */ step(dt: number, x: number, y: number, scroll: number, held: ReadonlySet<PadButton>): void }
interface Motors { effects?: readonly string[]; playEffect(type: string, how: Record<string, number>): Promise<unknown>; reset?(): Promise<unknown> }
const one = (x: number): number => Math.min(1, Math.max(0, x));
export class Pad {
  /** Right and up are positive. */ readonly move = { x: 0, y: 0 }; readonly look = { x: 0, y: 0 }; lt = 0; rt = 0; /** The same for a car: the stick across, and the two pedals. */ steer = 0; gas = 0; brake = 0; /** How fast somebody on foot is asked to go: 0.45 is a walk, 1 a jog. */ pace = 0; /** Less than 1 turns the view slower: a narrow lens. */ fine = 1; readonly held = new Set<PadButton>();
  /** The same, told first and only to be shown, with its coming up. */ onDown: (b: PadButton) => void = () => {}; onUp: (b: PadButton) => void = () => {}; /** A button has gone down. */ onPress: (b: PadButton) => void = () => {}; /** One has been picked up, or lost, or can't be read. */ onChange: (said: string) => void = () => {};
  /** What was touched last: decides whose names are shown. */ last: "keys" | "pad" = "keys"; menu: Menu | null = null;
  private at = -1; private rim = 0; private readonly odd = new Set<string>(); /** Down since before anybody was listening: not a press until it has been let go of. */ private readonly stale = new Set<PadButton>(); private readonly down = new Set<PadButton>(); private away = false; private raw: number[] = [0, 0, 0, 0]; private rest: number[] = [0, 0, 0, 0]; private pulled = false;
  constructor() {
    addEventListener("gamepaddisconnected", (e) => { if (e.gamepad.index === this.at) this.lost(); });
    const keys = (e: Event): void => { if (e.isTrusted) this.hand("keys"); }; for (const t of ["keydown", "pointerdown", "wheel"]) addEventListener(t, keys, { capture: true, passive: true }); /* A knock on the desk is not a hand on the mouse. */ addEventListener("mousemove", (e) => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) >= 4) this.hand("keys"); }, true);
  }
  get on(): boolean { return this.at >= 0; }
  private hand(h: "keys" | "pad"): void { if (h === "keys") { for (let i = 0; i < 4; i++) this.rest[i] = this.raw[i]!; if (this.last === "pad") this.still(); } this.last = h; }
  /** Let go of everything: whatever is still down has to come up before it counts again. */ private loose(): void { for (const b of [...this.held]) { this.held.delete(b); this.onUp(b); } for (const b of this.down) this.stale.add(b); this.lt = this.rt = this.steer = this.gas = this.brake = this.pace = this.rim = this.move.x = this.move.y = this.look.x = this.look.y = 0; }
  private drop(): void { this.still(); this.at = -1; this.loose(); this.down.clear(); this.stale.clear(); }
  private lost(): void { this.drop(); this.last = "keys"; this.onChange("The controller has gone."); }
  /** Round, not square, so that a push a little off straight is not pulled straight. */
  private stick(out: { x: number; y: number }, x: number, y: number, how: (l: number) => number): void { const l = Math.hypot(x, y), k = l > 1e-6 ? how(Math.min(1, l)) / l : 0; out.x = x * k; out.y = -y * k; }
  /** A controller that isn't one: a script's or a recording's (dev/input.ts). While it gives one, no other is read, and it counts whether or not the page is in front. */ from: (() => Gamepad | null) | null = null; private lent = false; /** What was read last, as it came. */ seen: Gamepad | null = null;
  poll(dt: number): void {
    const own = this.from?.() ?? null; if (own) { if (!this.lent) { this.drop(); this.lent = true; } this.read(own, dt, true); return; } if (this.lent) { this.lent = false; this.drop(); }
    const pads = navigator.getGamepads?.() ?? []; let p = this.at >= 0 ? pads[this.at] : null;
    for (const q of pads) { if (!q?.connected || q === p) continue; if (q.mapping !== "standard") { if (!this.odd.has(q.id)) { this.odd.add(q.id); this.onChange("This controller's layout isn't one the browser knows."); } continue; } if (!p?.connected || q.buttons.some((b) => b.pressed)) { const first = this.at < 0; this.drop(); this.at = q.index; p = q; for (let i = 0; i < 4; i++) this.rest[i] = q.axes[i] ?? 0; if (first) this.onChange("Controller ready."); } }
    if (!p?.connected) { this.seen = null; if (this.on) this.lost(); return; } this.read(p, dt, false);
  }
  private read(p: Gamepad, dt: number, lent: boolean): void {
    this.seen = p;
    // What is down, and whether a hand did it.
    const a = this.raw; for (let i = 0; i < 4; i++) a[i] = p.axes[i] ?? 0; const lt = p.buttons[6]?.value ?? 0, rt = p.buttons[7]?.value ?? 0, fresh: PadButton[] = [], up: PadButton[] = []; NAMES.forEach((n, i) => { const b = p.buttons[i], is = Boolean(b && (b.pressed || b.value > 0.5)); if (is && !this.down.has(n)) { this.down.add(n); fresh.push(n); } else if (!is && this.down.delete(n)) { this.stale.delete(n); up.push(n); } });
    const pulled = Math.max(lt, rt) > 0.2; if (fresh.length || (pulled && !this.pulled) || [0, 2].some((i) => Math.hypot(a[i]!, a[i + 1]!) > PUSHED && Math.hypot(a[i]! - this.rest[i]!, a[i + 1]! - this.rest[i + 1]!) > MOVED)) this.hand("pad"); this.pulled = pulled;
    // Hands off while the page is behind something else, or the panel is open: then it is the panel's.
    const front = lent || document.hasFocus(), menu = !lent && front && this.menu?.open() ? this.menu : null; if (menu || !front) { if (!this.away) { this.away = true; this.still(); for (const n of fresh) this.down.delete(n); this.loose(); for (const n of fresh) this.down.add(n); } if (menu) { for (const n of fresh) menu.press(n); const free = new Set([...this.down].filter((n) => !this.stale.has(n))); const y = a[3]!, t = rt - lt, s = Math.abs(y) >= Math.abs(t) ? y : t, k = (Math.abs(s) - 0.2) / 0.8; if (menu.open()) menu.step(dt, a[0]!, a[1]!, k > 0 ? Math.sign(s) * k * k : 0, free); } else for (const n of fresh) this.stale.add(n); return; }
    if (this.away) { this.away = false; for (const n of this.down) if (!fresh.includes(n)) this.stale.add(n); }
    this.stick(this.move, a[0]!, a[1]!, (l) => Math.min(1, Math.max(0, (l - DEAD) / (FULL - DEAD)))); this.stick(this.look, a[2]!, a[3]!, (l) => shape(l, LOOK)); const free = (n: PadButton, v: number): number => (this.stale.has(n) ? 0 : v); this.lt = free("lt", lt); this.rt = free("rt", rt);
    this.steer = shape(a[0]!, STEER); this.gas = shape(this.rt, GAS); this.brake = shape(this.lt, BRAKE); const push = shape(Math.min(1, Math.hypot(a[0]!, a[1]!)), STEER); this.pace = 0.45 + 0.55 * smooth(push, 0.55, 0.9); this.rim = Math.hypot(this.look.x, this.look.y) >= 0.95 ? this.rim + dt : 0;
    for (const n of up) if (this.held.delete(n)) this.onUp(n); for (const n of fresh) { this.held.add(n); this.onDown(n); this.onPress(n); if (!lent && this.menu?.open()) { this.away = true; this.loose(); return; } }
  }
  /** How far the right stick turns the view this frame, in radians. Held right over, it speeds up after a moment. */
  turn(dt: number): { x: number; y: number } { const fast = RATE * this.fine * (1 + (BOOST - 1) * smooth(this.rim, AFTER, AFTER + RAMP)); return { x: -this.look.x * fast * dt, y: this.look.y * fast * dt }; }
  // The motors. Not every browser gives them, and one that will not shake is not worth an error.
  private motors(): Motors | null { return this.at < 0 ? null : ((navigator.getGamepads?.()[this.at] as unknown as { vibrationActuator?: Motors } | null)?.vibrationActuator ?? null); } private shaking = false;
  /** The light quick motor and the heavy slow one, 0 to 1, for so many milliseconds; and those in the triggers, where there are any. */
  shake(light: number, heavy: number, ms: number, left = 0, right = 0): void { const m = this.motors(); if (!m) return; this.shaking = true; void m.playEffect("dual-rumble", { startDelay: 0, duration: ms, weakMagnitude: one(light), strongMagnitude: one(heavy) })?.catch?.(() => {}); if ((left > 0 || right > 0) && m.effects?.includes("trigger-rumble")) void m.playEffect("trigger-rumble", { startDelay: 0, duration: ms, leftTrigger: one(left), rightTrigger: one(right) })?.catch?.(() => {}); }
  still(): void { if (this.shaking) { this.shaking = false; void this.motors()?.reset?.()?.catch?.(() => {}); } }
}
