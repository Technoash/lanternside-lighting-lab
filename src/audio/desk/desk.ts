// The sound desk: a page for mixing by ear, on the real engine.
import { SetByHand } from "../acoustics.js";
import { AudioEngine, type Handle } from "../engine.js";
import { defaultMix } from "../model/defaults.js";
import type { Output, Values } from "../model/types.js";
import { testBank, testCues } from "../testSounds.js";
import { townBank, townCues } from "../town/cues.js";
import { button, h, icon, meter, Page, PCT, range } from "./kit.js";
import { mixPage } from "./mixPage.js";
import { Pad } from "./pad.js";
import { duckPage, keepPage, nowPage, OUTPUTS, overallPage, scenesPage, soundsPage } from "./pages.js";
import { Store } from "./store.js";

const PAGES: [string, string, string, (d: Desk, p: Page) => HTMLElement[]][] = [["mix", "Mix", "mix", mixPage], ["all", "Overall", "all", overallPage], ["sounds", "Sounds", "sounds", soundsPage], ["scenes", "Situations", "scenes", scenesPage], ["duck", "Ducking", "duck", duckPage], ["now", "Playing", "now", nowPage], ["keep", "Presets", "keep", keepPage]];

export class Desk {
  readonly engine: AudioEngine; readonly store: Store; readonly pad: Pad; readonly values: Values = { surface: "rock", speed: 1.4, revs: 1800, rain: 0.6, shoe: "shoes", wet: 0, film: 0, blow: 4, howl: 0.4, load: 0.4, busy: 0.6, bright: 0.5, surf: 1, size: 0.5, shore: 10, fell: 4, q0: 1, q1: 1, q2: 1, q3: 1 };
  /** What is chosen on the pages. */ channel = "voice"; band = 0; scene = "";
  private tab = "mix"; private page = new Page(); private shape = ""; private readonly top = new Page(); private readonly on = new Map<string, Handle>(); private readonly view = h("section", { id: "page", role: "tabpanel", tabindex: -1 }); private readonly start: HTMLButtonElement; private readonly tabs: HTMLButtonElement[];
  constructor(engine: AudioEngine, hand: SetByHand, root: HTMLElement) {
    this.engine = engine; this.store = new Store(engine, defaultMix()); this.pad = new Pad(this, hand); for (const [k, v] of Object.entries(this.values)) engine.value(k, v);
    this.start = button("start", "Turn sound on", () => void this.power(), { id: "start" });
    this.tabs = PAGES.map(([id, name, i]) => h("button", { type: "button", role: "tab", "data-key": `tab.${id}`, onclick: () => this.open(id) }, icon(i), h("span", {}, name)));
    const nav = h("nav", { role: "tablist", "aria-label": "Pages", "aria-orientation": "vertical", onkeydown: (e: KeyboardEvent) => { const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!by) return; e.preventDefault(); const at = (PAGES.findIndex(([id]) => id === this.tab) + by + PAGES.length) % PAGES.length; this.open(PAGES[at][0]); this.tabs[at].focus(); } }, this.tabs);
    root.replaceChildren(this.bar(), nav, this.view, this.pad.root); this.store.onChange(() => { this.top.refresh(); if (this.kind() !== this.shape) this.draw(); else { this.page.refresh(); this.say(); } }); this.open("mix");
    engine.context.addEventListener("statechange", () => this.header()); this.header();
    addEventListener("keydown", (e) => { if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || (e.target as Element).matches("textarea,input[type=text],input[type=number]")) return; e.preventDefault(); if (e.shiftKey) this.store.redo(); else this.store.undo(); });
    const frame = (): void => { requestAnimationFrame(frame); this.pad.tick(); this.engine.update(); this.page.tick(); this.top.tick(); }; frame();
  }
  private bar(): HTMLElement {
    const { store, engine, top: p } = this, loud = h("span", { class: "num", style: "width:176px;font-size:13px;color:var(--soft)" }); let n = 0; p.onFrame(() => { if (n++ % 12) return; const l = engine.loudness; loud.textContent = l.short < -70 ? "Silent" : `${l.short.toFixed(1)} LUFS${l.cut < -0.1 ? `, limited ${l.cut.toFixed(1)}` : ""}`; });
    const output = h("select", { "aria-label": "Output", "data-key": "output", onchange: () => store.edit("output", (m) => { m.output = output.value as Output; }) }, OUTPUTS.map(([v, t]) => h("option", { value: v, disabled: !engine.canPlay(v) }, engine.canPlay(v) ? t : `${t} (not connected)`))); p.onChange(() => { output.value = store.mix.output; });
    const undo = button("undo", "Undo", () => store.undo()), redo = button("redo", "Redo", () => store.redo()), sides = (["A", "B"] as const).map((x) => { const b = button(`side.${x}`, x, () => store.show(x), { "aria-label": `Listen to version ${x}` }); p.onChange(() => b.setAttribute("aria-pressed", String(store.side === x))); return b; }), match = button("match", "", () => store.match()); p.onChange(() => { undo.disabled = !store.canUndo; redo.disabled = !store.canRedo; match.textContent = store.side === "A" ? "Copy A to B" : "Copy B to A"; });
    return h("header", {}, h("h1", {}, "Sound desk"), h("div", {}, this.start), h("div", {}, output), h("div", {}, h("span", { style: "font-size:14px" }, "Speech clarity"), h("span", { style: "width:110px" }, range(p, { key: "top.clarity", label: "Speech clarity", min: 0, max: 1, show: PCT, usual: 0.7, get: () => store.mix.clarity, set: (v) => store.edit("clarity", (m) => { m.clarity = v; }) }))), h("div", { class: "gap" }, meter(p, () => engine.meter("master"), true), loud), h("div", {}, sides, match), h("div", {}, undo, redo));
  }
  private async power(): Promise<void> { const c = this.engine.context as AudioContext; if (c.state === "running") await c.suspend(); else await this.engine.unlock(); this.header(); }
  header(): void { const on = this.engine.context.state === "running"; this.start.textContent = on ? "Sound is on" : "Turn sound on"; this.start.setAttribute("aria-pressed", String(on)); }
  private open(tab: string): void { this.tab = tab; PAGES.forEach(([id], i) => { this.tabs[i].setAttribute("aria-selected", String(id === tab)); this.tabs[i].tabIndex = id === tab ? 0 : -1; }); this.draw(); this.view.scrollTop = 0; }
  /** What decides which controls there are, as against where they stand. */
  private kind(): string { const m = this.store.mix; return JSON.stringify([m.channels.map((c) => [c.id, c.name, c.parent, c.eq.map((b) => b.type), c.effect?.type, c.spatial.curve.length > 0]), m.snapshots.map((x) => [x.id, x.name, Object.keys(x.channels), Object.keys(x.master)]), m.ducks.map((k) => [k.id, k.by, k.of])]); }
  /** Draw the page again, keeping the scroll and the control the keyboard is on. */
  draw(): void {
    const key = (document.activeElement as HTMLElement | null)?.dataset?.key, { scrollTop } = this.view, strips = this.view.querySelector("#strips")?.scrollLeft ?? 0; this.shape = this.kind(); this.page = new Page();
    this.view.replaceChildren(...PAGES.find(([id]) => id === this.tab)![3](this, this.page)); this.say(); this.view.scrollTop = scrollTop; const s = this.view.querySelector("#strips"); if (s) s.scrollLeft = strips; if (key) document.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  /** What had to be mended in the last mix. */
  private say(): void { this.view.querySelector("#notes")?.remove(); const { notes } = this.store; if (notes.length) this.view.prepend(h("div", { id: "notes", role: "status" }, "Some of this mix had to be put right:", h("ul", {}, notes.slice(0, 8).map((n) => h("li", {}, n))))); }

  value(name: string, v: number | string): void { this.values[name] = v; this.engine.value(name, v); this.page.refresh(); }
  playing(cue: string): boolean { return this.on.get(cue)?.alive ?? false; }
  play(id: string): void { const was = this.on.get(id); if (was?.alive && this.engine.cues.find((c) => c.id === id)?.loop) { was.stop(); return; } void this.engine.unlock().then(() => { this.header(); const hnd = this.engine.cue(id, { at: this.pad.spot }); if (hnd) this.on.set(id, hnd); }); }
}

export async function openDesk(root: HTMLElement): Promise<Desk> { const hand = new SetByHand(), engine = await AudioEngine.create({ mix: defaultMix(), cues: [...townCues(), ...testCues()], bank: townBank(testBank()), acoustics: hand }); return new Desk(engine, hand, root); }
