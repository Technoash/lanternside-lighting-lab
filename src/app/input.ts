// Every key, mouse button, finger and controller button comes in here, and nowhere else. It settles three things, once for all of them:
//
//   1. Whose it is. Something laid over the game may take the keys or the controller while it is open (a Taker). A press belongs to
//      whoever had the device when it went down, until it comes up: a button that closes the panel does nothing in the game, and one
//      held while the panel opens has to be let go of before it counts again. Sticks and triggers the same.
//   2. What it means. The game's own table (hud/keys.ts) says what each does in the state the player is in, and names the act; main.ts
//      has the acts. So what is written on the screen and what happens are one and the same line.
//   3. When it counts. A controller is looked at far more often than the game draws, and the game is given one change of each button at
//      a step: a quick tap between two slow pictures is still a press and a letting go.
//
// Two buttons together for something else (a Combo) never also do what they do alone. Keys can be made to stand for others with `bind`,
// at this one place: everything behind it, and the names on the screen, follow.
import { Pads, type PadButton } from "./pads.js";
export type Device = "keys" | "pad" | "touch";
/** Something over the game that is worked with the keys or with a controller while it is open. */
export interface Taker {
  id: string; takes: readonly ("keys" | "pad")[]; open(): boolean; /** One of the controller's buttons went down. */ press?(b: PadButton): void;
  /** The left stick, right and down positive, how far to scroll, and what is held of the buttons that went down while it was open. */ step?(dt: number, x: number, y: number, scroll: number, held: ReadonlySet<PadButton>): void;
}
/** Two buttons for one thing. In any order if they come together, or the second while the first is held and nobody is being walked with the stick. `order`: the first has to be the first. */
export interface Combo { id: string; of: readonly [PadButton, PadButton]; order?: boolean; press(): void }
/** A key or button as the game is told of it. `lost`: it did not come up, but it is not the game's any more. */
export interface Press { code: string; by: Device; down: boolean; lost: boolean }
export interface Click { button: number; down: boolean; /** The mouse is the game's alone, with no pointer on the screen. */ locked: boolean }
/** The view turned by hand: how far, in the page's own pixels. */ export interface Drag { x: number; y: number; by: "mouse" | "touch" | "locked" }
interface Hears { press: Press; click: Click; wheel: number; drag: Drag }
/** Seconds within which two buttons are one push of two thumbs. */ const TOGETHER = 0.15, /** A tap while the game stood still for so long is not for later. */ OLD = 0.5, /** Milliseconds between two looks at a controller. */ OFTEN = 8;
/** A stick is a hand's from here; until it is back here it is still the same push. */ export const PUSHED = 0.3; const PULLED = 0.1;
const GAME = "game", NOBODY = "nobody"; type Part = "left" | "right" | "lt" | "rt"; const PARTS: Part[] = ["left", "right", "lt", "rt"];
/** What a controller says to the game at one step. */ export interface Given { axes: number[]; lt: number; rt: number; downs: PadButton[]; ups: PadButton[] }
/** Letters are typed here, or a slider is moved with the arrows: those keys are not the game's. */
const typed = (e: KeyboardEvent): boolean => { const t = e.target as HTMLElement | null, is = (q: string): boolean => t?.matches?.(q) ?? false; if (t?.closest?.(".monaco-editor,[contenteditable]")) return true; if (is("textarea,select")) return true; if (is("input")) return !is("[type=range],[type=checkbox],[type=radio]") || /^(Arrow|Space|Home|End|Page|Enter)/.test(e.code); return is("button,summary,a") && /^(Space|Enter)/.test(e.code); };
export class Input {
  readonly pads = new Pads((t) => this.say(t)); /** Said to the player. */ say: (t: string) => void = () => {};
  /** What the game's table has for a key or a button now, by the name of the act, and the acts. */ find: (code: string, pad: boolean) => string | null = () => null; acts: Record<string, (code: string, p: Press) => void> = {}; /** The same in words, and the state the table takes the player to be in. */ says: (code: string, pad: boolean) => string | null = () => null; mode: () => string = () => "";
  /** What was touched last: decides whose names are shown. */ onHand: (h: "keys" | "pad") => void = () => {};
  /** A recording made before this was here is being played: the few things that have changed since go the old way. */ old = false; /** A script or a recording works the game's controls: a real controller still works the panel and the tools, and nothing else. */ lent = false;
  private readonly takers: Taker[] = []; private readonly combos: Combo[] = []; private readonly tools = new Map<string, (e: KeyboardEvent) => boolean>(); private readonly ears: { [K in keyof Hears]: ((x: Hears[K]) => void)[] } = { press: [], click: [], wheel: [], drag: [] };
  /** Whose each button that is down is, and since when it has been down. */ private readonly of = new Map<PadButton, string>(); private readonly since = new Map<PadButton, number>(); /** For the game, in the order they came. */ private queue: { b: PadButton; down: boolean; at: number; from: number }[] = []; private had = GAME;
  /** Still the push of somebody who had the controller before: not until it has been let go of. */ private readonly stale = new Set<Part>(); private readonly raw: Record<Part, number> = { left: 0, right: 0, lt: 0, rt: 0 };
  /** Acts under way, by the key or button that began them: whatever is being done then, they are told when it ends. */ private readonly running = new Map<string, string>(); private readonly keys = new Map<string, string>(); private readonly mouse = new Set<number>(); private finger = ""; private plainly = false;
  private readonly means_ = new Map<string, string>(); private time = 0; private seen = 0; /** When the game last asked. */ private gave = 0; private timer: ReturnType<typeof setInterval> | null = null;
  constructor(el: HTMLElement) {
    addEventListener("keydown", (e) => { this.hand(e); if (e.metaKey || e.ctrlKey || e.altKey) return; if (this.tools.get(e.code)?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
    addEventListener("keydown", (e) => {
      /* With Cmd down a Mac never says that another key came up. */ if (/^Meta/.test(e.code)) { this.letGo("keys"); return; } if (e.metaKey || e.ctrlKey || typed(e) || this.who("keys") !== GAME) return;
      if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); /* A key that repeats is one that is held, not one that is pressed. */ if (!e.repeat && !this.keys.has(e.code)) { const c = this.means(e.code); this.keys.set(e.code, c); this.press(c, "keys"); }
    });
    addEventListener("keyup", (e) => { const c = this.keys.get(e.code); if (c !== undefined) { this.keys.delete(e.code); this.release(c, "keys"); } });
    addEventListener("blur", () => { this.letGo("keys"); for (const b of [...this.mouse]) this.click(b, false); });
    /* A knock on the desk is not a hand on the mouse. */ addEventListener("mousemove", (e) => { if (e.isTrusted && Math.abs(e.movementX) + Math.abs(e.movementY) >= 4) this.onHand("keys"); if (this.locked(el)) this.tell("drag", { x: e.movementX, y: e.movementY, by: "locked" }); }, true);
    addEventListener("pointerdown", (e) => { this.finger = e.pointerType; this.hand(e); }, { capture: true, passive: true }); addEventListener("wheel", (e) => this.hand(e), { capture: true, passive: true });
    addEventListener("mousedown", (e) => { if ((this.finger && this.finger !== "mouse") || (e.target !== el && !this.locked(el))) return; this.click(e.button, true, el); }); addEventListener("mouseup", (e) => this.click(e.button, false, el), true);
    el.addEventListener("wheel", (e) => { if (e.ctrlKey || !e.deltaY) return; e.preventDefault(); this.tell("wheel", Math.sign(e.deltaY)); }, { passive: false });
    let last: PointerEvent | null = null; el.addEventListener("pointerdown", (e) => { if (last || this.locked(el)) return; last = e; el.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur(); });
    el.addEventListener("pointermove", (e) => { if (!last || e.pointerId !== last.pointerId) return; const x = e.clientX - last.clientX, y = e.clientY - last.clientY; last = e; this.tell("drag", { x, y, by: e.pointerType === "mouse" ? "mouse" : "touch" }); }); for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, (e) => { if (last && (e as PointerEvent).pointerId === last.pointerId) last = null; });
    addEventListener("gamepadconnected", () => { this.timer ??= setInterval(() => this.look(), OFTEN); }); addEventListener("gamepaddisconnected", () => { this.look(); if (this.timer && this.pads.at < 0) { clearInterval(this.timer); this.timer = null; } });
  }
  private locked(el: HTMLElement): boolean { return document.pointerLockElement === el; }
  private hand(e: Event): void { if (e.isTrusted) this.onHand("keys"); }
  /** Hear what the game is given. `first`: before anything has come of it. */
  on<K extends keyof Hears>(what: K, f: (x: Hears[K]) => void, first = false): () => void { const l = this.ears[what]; if (first) l.unshift(f); else l.push(f); return () => { const k = l.indexOf(f); if (k >= 0) l.splice(k, 1); }; }
  private tell<K extends keyof Hears>(what: K, x: Hears[K]): void { for (const f of [...this.ears[what]]) f(x); }

  // ---- Whose it is ----
  /** The newest is asked first. */ take(t: Taker): () => void { this.takers.unshift(t); return () => { const k = this.takers.indexOf(t); if (k >= 0) this.takers.splice(k, 1); }; }
  private taker(d: "keys" | "pad"): Taker | null { return this.takers.find((t) => t.takes.includes(d) && t.open()) ?? null; }
  /** Who has the keys or the controller now: "game", "nobody" while the page is behind something else, or the name of what is open. */
  who(d: "keys" | "pad"): string { if (d === "pad" && !(document.hasFocus?.() ?? true) && this.pads.now !== this.pads.made) return NOBODY; return this.taker(d)?.id ?? GAME; }
  /** A key that is for the tools, wherever the player is: heard before all else. It answers whether it was. */ tool(code: string, f: (e: KeyboardEvent) => boolean): void { const was = this.tools.get(code); this.tools.set(code, was ? (e) => was(e) || f(e) : f); }
  /** Whose the press of a button that is down is. */ holder(b: PadButton): string { return this.of.get(b) ?? ""; }
  combo(c: Combo): void { this.combos.push(c); }

  // ---- What it means ----
  /** Let one key or button stand for another, until it is bound to itself again. */
  bind(from: string, to: string): void { if (from === to) this.means_.delete(from); else this.means_.set(from, to); this.letGo("keys"); this.letGo("pad"); }
  means<T extends string>(code: T): T { return this.plainly ? code : ((this.means_.get(code) as T) ?? code); }
  /** What has to be pressed for something that the table has under this name. */ printed(code: string): string { for (const [a, b] of this.means_) if (b === code) return a; return code; }
  /** Keys that come from a script or a recording mean what they say. */ plain(f: () => void): void { this.plainly = true; try { f(); } finally { this.plainly = false; } }
  /** Something goes down in the game: whoever listens is told, and what the table has for it is begun. */
  press(code: string, by: Device): void { const p: Press = { code, by, down: true, lost: false }; const act = this.find(code, by === "pad"); this.tell("press", p); if (act !== null && this.acts[act]) { this.running.set(`${by} ${code}`, act); this.acts[act]!(code, p); } }
  release(code: string, by: Device, lost = false): void { const p: Press = { code, by, down: false, lost }, k = `${by} ${code}`, act = this.running.get(k); this.running.delete(k); this.tell("press", p); if (act !== undefined) this.acts[act]?.(code, p); }
  private click(button: number, down: boolean, el?: HTMLElement): void { if (down === this.mouse.has(button)) return; if (down) this.mouse.add(button); else this.mouse.delete(button); this.tell("click", { button, down, locked: el ? this.locked(el) : false }); }
  /** Everything that is down stops being the game's. */
  letGo(d: "keys" | "pad"): void { if (d === "keys") { for (const c of [...this.keys.values()]) this.release(c, "keys", true); this.keys.clear(); return; } for (const b of [...this.of.keys()]) this.giveUp(b, NOBODY); for (const k of PARTS) if (this.raw[k] > (k.length > 2 ? PUSHED : PULLED)) this.stale.add(k); }

  // ---- A controller ----
  /** Held by the game now, for whoever asks at every step. */ readonly held = new Set<PadButton>();
  /** Taken from whoever had it. */ private giveUp(b: PadButton, to: string): void { this.queue = this.queue.filter((q) => q.b !== b); this.of.set(b, to); if (this.held.delete(b)) this.release(b, "pad", true); }
  /** Whoever has the controller now has nothing of what was pressed for somebody else. */
  private settle(): void { const who = this.who("pad"); if (who === this.had) return; this.had = who; this.letGo("pad"); }
  private feel(p: Gamepad): void { const a = p.axes; this.raw.left = Math.hypot(a[0] ?? 0, a[1] ?? 0); this.raw.right = Math.hypot(a[2] ?? 0, a[3] ?? 0); this.raw.lt = p.buttons[6]?.value ?? 0; this.raw.rt = p.buttons[7]?.value ?? 0; }
  /** Somebody else worked the controls meanwhile: whatever is down on the controller by now was not meant for the game. */
  afresh(): void { this.letGo("pad"); this.pads.look(); const p = this.pads.now; if (!p) return; this.feel(p); this.of.clear(); for (const b of this.pads.down) this.of.set(this.means(b), NOBODY); this.letGo("pad"); }
  /** See what has changed on the controller. Called often by itself while one is there, and at each step of the game otherwise. */
  look(dt?: number): void {
    const t = performance.now() / 1000, by = this.timer ? Math.min(0.1, Math.max(0, t - this.seen)) : (dt ?? 0); this.seen = t; this.time += by; this.settle(); const l = this.pads.look(), p = this.pads.now;
    if (l.lost) { this.letGo("pad"); this.of.clear(); this.stale.clear(); for (const k of PARTS) this.raw[k] = 0; this.onHand("keys"); this.say("The controller has gone."); return; } if (!p) return;
    const a = p.axes; this.feel(p); for (const k of PARTS) if (this.raw[k] < (k.length > 2 ? PUSHED : PULLED)) this.stale.delete(k);
    for (const b of l.up) { const q = this.means(b); if (this.of.get(q) === GAME) this.queue.push({ b: q, down: false, at: this.time, from: 0 }); this.of.delete(q); this.since.delete(q); }
    /* Down since before it was this one's, or anybody's. */ if (l.swapped) for (const b of this.pads.down) if (!l.fresh.includes(b) && !this.of.has(this.means(b))) { this.of.set(this.means(b), NOBODY); if (b === "lt" || b === "rt") this.stale.add(b); }
    if (l.fresh.length) this.onHand("pad"); for (const b of l.fresh) if (!this.of.has(this.means(b))) this.went(this.means(b)); const w = this.taker("pad"); if (w?.step && this.had === w.id) { const y = this.part("right", a[3] ?? 0), pull = this.part("rt", this.raw.rt) - this.part("lt", this.raw.lt), s = Math.abs(y) >= Math.abs(pull) ? y : pull, k = (Math.abs(s) - 0.2) / 0.8; w.step(by, this.part("left", a[0] ?? 0), this.part("left", a[1] ?? 0), k > 0 ? Math.sign(s) * k * k : 0, new Set([...this.of].filter(([, o]) => o === w.id).map(([b]) => b))); this.settle(); }
  }
  private part(k: Part, v: number): number { return this.stale.has(k) ? 0 : v; }
  private went(b: PadButton): void {
    this.since.set(b, this.time); const who = this.who("pad"); if (who === NOBODY) { this.of.set(b, NOBODY); return; }
    const w = this.taker("pad"); /* Not over something that has to be answered first. */ if (!w?.takes.includes("keys")) for (const c of this.combos) { const k = c.of.indexOf(b); if (k < 0 || (c.order && k === 0)) continue; const o = c.of[1 - k]!, t = this.since.get(o); if (t === undefined || (this.time - t > TOGETHER && this.raw.left > PUSHED)) continue; this.giveUp(o, c.id); this.of.set(b, c.id); c.press(); this.settle(); return; }
    if (w) { this.of.set(b, w.id); w.press?.(b); this.settle(); return; }
    /* The panel opens even while the game stands still. */ if (this.find(b, true) === "panel") { this.of.set(b, "panel"); this.press(b, "pad"); this.release(b, "pad"); this.settle(); return; }
    /* A script has the game's own controls. */ if (this.lent) { this.of.set(b, NOBODY); return; }
    /* What is done once waits a moment for the other thumb, if there is something else for the two of them. */ const waits = this.combos.some((c) => !c.order && c.of.includes(b)) && this.find(b, true) !== null; this.of.set(b, GAME); this.queue.push({ b, down: true, at: this.time, from: waits ? this.time + TOGETHER : 0 });
  }
  /** What the controller says to the game at this step: the sticks and triggers as far as they are the game's, and one change of each button. */
  give(dt: number): Given | null {
    this.look(dt); const p = this.pads.now; if (!p) { this.queue = []; return null; }
    const downs: PadButton[] = [], ups: PadButton[] = [], later: typeof this.queue = [], had = new Set<PadButton>(), never = new Set<object>();
    this.queue.forEach((q, k) => {
      if (never.has(q)) return; if (had.has(q.b)) { later.push(q); return; } const up = q.down ? this.queue.find((u, n) => n > k && u.b === q.b && !u.down) : undefined;
      if (up && q.at > this.gave && this.time - q.at > OLD) { never.add(up); return; } had.add(q.b); if (!q.down) { if (this.held.delete(q.b)) ups.push(q.b); } else if (q.from > this.time && !up) later.push(q); else { this.held.add(q.b); downs.push(q.b); }
    }); this.queue = later; this.gave = this.time;
    const mine = this.had === GAME, axis = (k: number): number => (mine ? this.part(k < 2 ? "left" : "right", p.axes[k] ?? 0) : 0); return { axes: [0, 1, 2, 3].map(axis), lt: mine ? this.part("lt", this.raw.lt) : 0, rt: mine ? this.part("rt", this.raw.rt) : 0, downs, ups };
  }
  /** Those changes, told one after the other: what the first does may take the controller away from the rest. */
  deliver(g: Given): void { for (const b of g.ups) this.release(b, "pad"); for (const b of g.downs) if (this.held.has(b)) { this.press(b, "pad"); this.settle(); } }
}
