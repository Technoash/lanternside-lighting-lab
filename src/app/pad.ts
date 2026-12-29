/** A game controller, in the standard layout (Xbox names). Read once a frame, just before it is used, and not smoothed: what a stick says now is what happens now. */
const DEAD = 0.13, FULL = 0.96;
/** Buttons by the standard mapping. */ const NAMES = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "view", "menu", "ls", "rs", "up", "down", "left", "right"] as const;
export type PadButton = (typeof NAMES)[number];
export class Pad {
  /** Right and up are positive. */ readonly move = { x: 0, y: 0 }; readonly look = { x: 0, y: 0 }; lt = 0; rt = 0; /** Less than 1 turns the view slower: a narrow lens. */ fine = 1; readonly held = new Set<PadButton>();
  /** A button has gone down. */ onPress: (b: PadButton) => void = () => {}; /** One has been picked up, or lost, or can't be read. */ onChange: (said: string) => void = () => {};
  private at = -1; private rim = 0; private readonly odd = new Set<string>();
  constructor() { addEventListener("gamepaddisconnected", (e) => { if (e.gamepad.index === this.at) { this.drop(); this.onChange("The controller has gone."); } }); }
  get on(): boolean { return this.at >= 0; }
  private drop(): void { this.at = -1; this.held.clear(); this.lt = this.rt = this.move.x = this.move.y = this.look.x = this.look.y = 0; }
  /** Round, not square, so that a push a little off straight is not pulled straight; `curve` above 1 is finer near the middle. */
  private stick(out: { x: number; y: number }, x: number, y: number, curve: number): void { const l = Math.hypot(x, y), k = l < DEAD ? 0 : Math.min(1, (l - DEAD) / (FULL - DEAD)) ** curve / l; out.x = x * k; out.y = -y * k; }
  poll(dt: number): void {
    const pads = navigator.getGamepads?.() ?? []; let p = this.at >= 0 ? pads[this.at] : null;
    for (const q of pads) { if (!q?.connected || q === p) continue; if (q.mapping !== "standard") { if (!this.odd.has(q.id)) { this.odd.add(q.id); this.onChange("This controller's layout isn't one the browser knows."); } continue; } if (!p || q.buttons.some((b) => b.pressed)) { const first = this.at < 0; this.drop(); this.at = q.index; p = q; if (first) this.onChange("Controller ready."); } }
    if (!p?.connected) { if (this.on) this.drop(); return; }
    // Hands off while the page is behind something else.
    if (!document.hasFocus()) { this.held.clear(); this.lt = this.rt = this.move.x = this.move.y = this.look.x = this.look.y = 0; return; }
    const a = p.axes; this.stick(this.move, a[0] ?? 0, a[1] ?? 0, 1); this.stick(this.look, a[2] ?? 0, a[3] ?? 0, 1.8); this.lt = p.buttons[6]?.value ?? 0; this.rt = p.buttons[7]?.value ?? 0;
    this.rim = Math.hypot(this.look.x, this.look.y) > 0.95 ? this.rim + dt : 0;
    NAMES.forEach((n, i) => { const b = p!.buttons[i], down = Boolean(b && (b.pressed || b.value > 0.5)); if (down && !this.held.has(n)) { this.held.add(n); this.onPress(n); } else if (!down) this.held.delete(n); });
  }
  /** How far the right stick turns the view this frame, in radians. Held right over, it speeds up after a moment. */
  turn(dt: number): { x: number; y: number } { const fast = 2.3 * this.fine * (1 + 0.6 * Math.min(1, Math.max(0, (this.rim - 0.2) / 0.4))); return { x: -this.look.x * fast * dt, y: this.look.y * fast * 0.7 * dt }; }
}
