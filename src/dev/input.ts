// A player who is not a person: a controller, keys and a mouse that a script or a recording works, put in where the real ones come in, so that the lab's own feel applies to them.
import type { Controls } from "../app/controls.js";
import type { PadButton } from "../app/pad.js";
import type { Clock } from "./clock.js";
import type { Steps } from "./steps.js";
export const BUTTONS = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "view", "menu", "ls", "rs", "up", "down", "left", "right"] as const satisfies readonly PadButton[];
/** A controller as a browser tells of one. */ export interface RawPad { index: number; id: string; connected: boolean; mapping: string; axes: number[]; buttons: { pressed: boolean; value: number }[] }
export const rawPad = (id = "script"): RawPad => ({ index: 90, id, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
const lim = (x: number, a = -1): number => Math.min(1, Math.max(a, Number(x) || 0));
/** What a script holds: two sticks, two triggers and the buttons, each let go again when whoever pressed it ends. */
export class ScriptPad {
  readonly raw = rawPad(); private readonly gone = new Set<unknown>();
  constructor(private readonly steps: Steps, /** Told the first time it is touched. */ private readonly taken: () => void) { for (const b of BUTTONS) if (b !== "lt" && b !== "rt") Object.defineProperty(this, b, { value: this.button(b), enumerable: true }); }
  private touch(undo: () => void): void { this.taken(); const b = this.steps.now; if (!b) return; if (!this.gone.has(b)) { this.gone.add(b); b.release.push(() => this.gone.delete(b)); } b.release.push(undo); }
  private set(name: PadButton, v: number): void { const b = this.raw.buttons[BUTTONS.indexOf(name as never)]!; b.value = v; b.pressed = v > 0.5; }
  private stick(i: 0 | 2): { set(x: number, y: number): void; moveTo(to: readonly [number, number], how: { over: number }): Promise<void> } {
    const a = this.raw.axes, put = (x: number, y: number): void => { a[i] = lim(x); a[i + 1] = -lim(y); }, let_ = (): void => { a[i] = a[i + 1] = 0; };
    return { set: (x, y) => { this.touch(let_); put(x, y); }, moveTo: async ([x, y], { over }) => { this.touch(let_); const n = this.steps.count(over), x0 = a[i]!, y0 = -a[i + 1]!; for (let k = 1; k <= n; k++) { put(x0 + ((x - x0) * k) / n, y0 + ((y - y0) * k) / n); await this.steps.step(); } } };
  }
  readonly leftStick = this.stick(0); readonly rightStick = this.stick(2);
  get leftTrigger(): number { return this.raw.buttons[6]!.value; } set leftTrigger(v: number) { this.touch(() => this.set("lt", 0)); this.set("lt", lim(v, 0)); }
  get rightTrigger(): number { return this.raw.buttons[7]!.value; } set rightTrigger(v: number) { this.touch(() => this.set("rt", 0)); this.set("rt", lim(v, 0)); }
  private button(n: PadButton): { down: boolean; hold(s: number): Promise<void> } { const pad = this; return { get down(): boolean { return pad.raw.buttons[BUTTONS.indexOf(n as never)]!.pressed; }, set down(on: boolean) { pad.touch(() => pad.set(n, 0)); pad.set(n, on ? 1 : 0); }, async hold(s: number): Promise<void> { this.down = true; await pad.steps.step(pad.steps.count(s)); pad.set(n, 0); await pad.steps.step(); } }; }
  still(): void { this.raw.axes.fill(0); for (const b of this.raw.buttons) { b.pressed = false; b.value = 0; } }
}
const keyOf = (code: string): string => (/^Key(.)$/.exec(code)?.[1] ?? /^Digit(.)$/.exec(code)?.[1] ?? { Space: " ", Escape: "Escape" }[code] ?? code).toLowerCase();
/** Keys and mouse, as the page hears them. */
export class Hands {
  readonly down = new Set<string>(); constructor(private readonly controls: Controls, private readonly canvas: HTMLElement) {}
  key(code: string, on: boolean): void { if (on === this.down.has(code)) return; if (on) this.down.add(code); else this.down.delete(code); (document.body ?? document).dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code, key: keyOf(code), bubbles: true, cancelable: true })); }
  turn(x: number, y: number): void { this.controls.turn(-x * 0.0042, -y * 0.0036); }
  mouse(button: number, on: boolean): void { for (const t of on ? ["pointerdown", "mousedown"] : ["pointerup", "mouseup"]) this.canvas.dispatchEvent(new (t.startsWith("pointer") ? PointerEvent : MouseEvent)(t, { button, buttons: on ? 1 << button : 0, bubbles: true, cancelable: true, clientX: this.canvas.clientWidth / 2, clientY: this.canvas.clientHeight / 2 })); }
  wheel(by: number): void { this.canvas.dispatchEvent(new WheelEvent("wheel", { deltaY: by, bubbles: true, cancelable: true })); }
  still(): void { for (const k of [...this.down]) this.key(k, false); }
}
/** A run of somebody's hands on the controls, step by step. Only what changes is written. */
export interface Recording { made: string; world: string; code: string; seed: number | null; start: Record<string, unknown>; steps: number; time: number; /** How long each step was, where they were not even. */ dts: number[] | null; events: ([step: number, what: "key", code: string, on: 0 | 1] | [step: number, what: "turn", x: number, y: number] | [step: number, what: "mouse", button: number, on: 0 | 1] | [step: number, what: "pad", axes: number[], buttons: number[]] | [step: number, what: "led", who: number, x: number | null, z: number] | [step: number, what: "do", path: string, how: Record<string, unknown>])[]; /** The world each second, in few letters: a replay that went the same way has the same. */ prints: string[]; /** Where the two of them were at the end. */ ends?: number[][]; /** What had been asked of the game before it began, and how the world was then: to come back to the same moment. */ before?: { told: { step: number; ask: Record<string, unknown> }[]; to: number; print: string } }
type Heard = Recording["events"][number] extends infer E ? (E extends [number, ...infer R] ? R : never) : never;
/** Hears all that is done to the controls, by whoever: the keys, the mouse, a controller, and what is asked for by name. */
export class Ears {
  readonly to = new Set<(e: Heard, /** Steps ago. */ ago: number) => void>(); /** Whoever is led somewhere, by a script or by name: the way they are to go. */ private readonly led = new Map<number, string>(); private padWas = ""; /** How the controller stands now. */ pad: Heard | null = null; private polling = false; private tell(e: Heard, ago = 0): void { for (const f of this.to) f(e, ago); } /** How the controller stands, and who is led where: what a recording that begins now has to begin with. */ now(): Heard[] { return [...(this.pad ? [this.pad] : []), ...[...this.led].map(([k, w]) => { const [x, z] = w.split(","); return ["led", k, Number(x), Number(z)] as Heard; })]; }
  constructor(clock: Clock, controls: Controls, canvas: HTMLElement, /** Whether a key press belongs to the menu and not to the game. */ mine: (e: Event) => boolean, people: () => readonly { walker: { want: { x: number; z: number } } }[]) {
    const on = (t: EventTarget, k: string, f: (e: never) => void): void => t.addEventListener(k, f as EventListener, true); on(window, "keydown", (e: KeyboardEvent) => { if (!e.repeat && !mine(e)) this.tell(["key", e.code, 1]); }); on(window, "keyup", (e: KeyboardEvent) => { if (!mine(e)) this.tell(["key", e.code, 0]); }); on(canvas, "mousedown", (e: MouseEvent) => this.tell(["mouse", e.button, 1])); on(window, "mouseup", (e: MouseEvent) => this.tell(["mouse", e.button, 0]));
    const c = controls, turn = c.turn; c.turn = (x, y) => { if (!this.polling) this.tell(["turn", +x.toFixed(6), +y.toFixed(6)]); turn.call(c, x, y); }; const poll = c.pad.poll; c.pad.poll = (dt) => { this.polling = true; poll.call(c.pad, dt); const p = c.pad.seen; if (p) { const a = p.axes.slice(0, 4).map((x) => +x.toFixed(4)), b = p.buttons.slice(0, 16).map((x) => +x.value.toFixed(3)), s = `${a}|${b}`; if (s !== this.padWas) { this.padWas = s; this.pad = ["pad", a, b]; this.tell(["pad", a, b]); } } }; clock.after.push(() => { this.polling = false; for (const k of [0, 1]) { const p = c.led.has(k) ? people()[k] : undefined, w = p ? `${+p.walker.want.x.toFixed(4)},${+p.walker.want.z.toFixed(4)}` : null; if (w === (this.led.get(k) ?? null)) continue; if (w === null) { this.led.delete(k); this.tell(["led", k, null, 0], 1); } else { this.led.set(k, w); const [x, z] = w.split(","); this.tell(["led", k, Number(x), Number(z)], 1); } } });
  }
  /** Something asked for by name. Where somebody is sent is heard step by step, as the way they are led. */ did(path: string, how: Record<string, unknown>): void { if (!/^people\..*\.(walk|goTo|stop)$/.test(path)) this.tell(["do", path, how]); }
}
export class Recorder {
  now: Recording | null = null; private from = 0; private uneven = false; private dts: number[] = []; private t0 = 0;
  constructor(private readonly clock: Clock, private readonly ears: Ears, private readonly print: () => string, private readonly about: () => Omit<Recording, "steps" | "time" | "events" | "prints" | "dts">, private readonly ends: () => number[][]) { clock.after.push((dt) => this.step(dt)); ears.to.add((e, ago) => this.now?.events.push([Math.max(0, this.at() - ago), ...e] as never)); }
  private at(): number { return this.clock.steps - this.from; }
  begin(): void { this.end(); this.now = { ...this.about(), steps: 0, time: 0, dts: null, events: [], prints: [] }; for (const e of this.ears.now()) this.now.events.push([0, ...e] as never); this.from = this.clock.steps; this.t0 = this.clock.time; this.uneven = false; this.dts = []; }
  private step(dt: number): void { const r = this.now; if (!r) return; this.dts.push(+dt.toFixed(6)); if (Math.abs(dt - 1 / 60) > 1e-6) this.uneven = true; const n = this.at(); if (n % 60 === 0) r.prints.push(this.print()); }
  end(): Recording | null { const r = this.now; this.now = null; if (!r) return null; r.steps = this.at(); r.time = +(this.clock.time - this.t0).toFixed(3); r.dts = this.uneven ? this.dts : null; r.ends = this.ends(); return r; }
}
