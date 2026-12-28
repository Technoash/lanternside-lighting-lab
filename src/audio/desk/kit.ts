// The desk's own small set of controls. Each reads the mix when it changes and says so when it is moved.
type Child = Node | string | null | undefined | false | Child[];
type Props = Record<string, unknown>;
/** `data-key` names a control, so the keyboard stays on it when a page is drawn again. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): HTMLElementTagNameMap[K] { return dress(document.createElement(tag), props, kids); }
export function s<K extends keyof SVGElementTagNameMap>(tag: K, props: Props = {}, ...kids: Child[]): SVGElementTagNameMap[K] { return dress(document.createElementNS("http://www.w3.org/2000/svg", tag), props, kids); }
function dress<E extends Element>(e: E, props: Props, kids: Child[]): E {
  for (const [k, v] of Object.entries(props)) if (v === undefined || v === false) continue; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v as EventListener); else e.setAttribute(k, v === true ? "" : String(v));
  const add = (c: Child): void => { if (Array.isArray(c)) c.forEach(add); else if (c || c === "") e.append(c as Node | string); }; kids.forEach(add); return e;
}

/** What a page is made of: controls to refresh when the mix changes, and parts that move every frame. */
export class Page {
  private readonly fresh: (() => void)[] = []; private readonly live: (() => void)[] = [];
  onChange(f: () => void): void { this.fresh.push(f); f(); }
  onFrame(f: () => void): void { this.live.push(f); }
  refresh(): void { for (const f of this.fresh) f(); }
  tick(): void { for (const f of this.live) f(); }
}

export const DB = (v: number): string => (v <= -80 ? "Off" : `${v > 0 ? "+" : ""}${v.toFixed(1)} dB`);
export const HZ = (v: number): string => (v >= 1000 ? `${(v / 1000).toFixed(v < 10000 ? 2 : 1)} kHz` : `${Math.round(v)} Hz`);
export const SEC = (v: number): string => (v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(v < 10 ? 2 : 1)} s`);
export const PCT = (v: number): string => `${Math.round(v * 100)}%`;
export const M = (v: number): string => `${v < 10 ? v.toFixed(1) : Math.round(v)} m`;

export interface Slide { key: string; label: string; min: number; max: number; step?: number; /** Even steps are even ratios: for pitch, time and distance. */ ratio?: boolean; show?: (v: number) => string; get: () => number; set: (v: number) => void; usual?: number }
/** The slider alone, for faders. */
export function range(p: Page, o: Slide): HTMLInputElement {
  const low = o.ratio ? Math.log(o.min) : o.min, high = o.ratio ? Math.log(o.max) : o.max, out = (x: number): number => (o.ratio ? Number(Math.exp(x).toPrecision(4)) : x), say = o.show ?? String;
  const e = h("input", { type: "range", min: low, max: high, step: o.ratio ? (high - low) / 200 : (o.step ?? 0.01), "aria-label": o.label, "data-key": o.key, title: o.usual === undefined ? undefined : `Double-click for ${say(o.usual)}` });
  e.addEventListener("input", () => o.set(out(Number(e.value)))); if (o.usual !== undefined) e.addEventListener("dblclick", () => o.set(o.usual!));
  p.onChange(() => { const v = o.get(), x = o.ratio ? Math.log(v) : v; if (Math.abs(Number(e.value) - x) > 1e-9) e.value = String(x); e.style.setProperty("--at", `${((x - low) / (high - low)) * 100}%`); e.setAttribute("aria-valuetext", say(v)); }); return e;
}
export function slider(p: Page, o: Slide): HTMLElement { const out = h("output"), say = o.show ?? String; p.onChange(() => { out.textContent = say(o.get()); }); return h("div", { class: "set" }, h("span", {}, o.label), range(p, o), out); }
export function flip(p: Page, key: string, label: string, get: () => boolean, set: (v: boolean) => void, about?: string): HTMLElement { const e = h("button", { class: "flip", type: "button", "data-key": key, onclick: () => set(!get()) }, h("span", {}, label, about && h("small", {}, about))); p.onChange(() => e.setAttribute("aria-pressed", String(get()))); return e; }
export function button(key: string, label: string, act: () => void, more: Props = {}): HTMLButtonElement { return h("button", { type: "button", "data-key": key, onclick: act, ...more }, label); }
export function choose<T extends string>(p: Page, key: string, label: string, options: () => [T, string, boolean?][], get: () => T, set: (v: T) => void): HTMLElement {
  const e = h("select", { "aria-label": label, "data-key": key, onchange: () => set(e.value as T) }); let was = "";
  p.onChange(() => { const l = options(), k = JSON.stringify(l); if (k !== was) { was = k; e.replaceChildren(...l.map(([v, t, no]) => h("option", { value: v, disabled: no === true }, t))); } e.value = get(); }); return h("div", { class: "set" }, h("span", {}, label), e);
}
export function pick<T extends string>(p: Page, key: string, label: string, options: [T, string][], get: () => T, set: (v: T) => void): HTMLElement { const all = options.map(([v, t]) => ({ v, e: button(`${key}.${v}`, t, () => set(v)) })); p.onChange(() => { for (const x of all) x.e.setAttribute("aria-pressed", String(get() === x.v)); }); return h("div", { class: "pick", role: "group", "aria-label": label }, all.map((x) => x.e)); }
export function text(p: Page, key: string, label: string, get: () => string, set: (v: string) => void): HTMLElement { const e = h("input", { type: "text", maxlength: 60, "aria-label": label, "data-key": key, onchange: () => { if (e.value.trim()) set(e.value.trim()); else e.value = get(); } }); p.onChange(() => { if (document.activeElement !== e) e.value = get(); }); return h("div", { class: "set" }, h("span", {}, label), e); }

/** A level from -60 dB to 0, with its peak held for a moment. */
export function meter(p: Page, read: () => { peak: number; rms: number }, flat = false): HTMLElement {
  const cover = h("i"), top = h("b"), db = (x: number): number => Math.max(0, Math.min(1, 1 + (20 * Math.log10(Math.max(x, 1e-6))) / 60)); let shown = 0, held = 0, wait = 0;
  p.onFrame(() => { const { peak, rms } = read(), x = db(rms), y = db(peak); shown = Math.max(x, shown - 0.02); if (y >= held) { held = y; wait = 50; } else if (--wait < 0) held = Math.max(0, held - 0.015); cover.style.transform = flat ? `scaleX(${1 - shown})` : `scaleY(${1 - shown})`; top.style[flat ? "left" : "bottom"] = `calc(${held * 100}% - 2px)`; });
  return h("div", { class: flat ? "meter flat" : "meter", "aria-hidden": "true" }, cover, top);
}
const ICON: Record<string, string> = {
  mix: "M6 4v16M12 4v16M18 4v16M4 14h4M10 8h4M16 12h4", all: "M4 9.500v5h3.500L12 18V6L7.500 9.500zM15.500 9a4.200 4.200 0 010 6M18 6.500a8 8 0 010 11", sounds: "M9 18V6l10-2v12M9 18a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0zM19 16a2.500 2.500 0 11-5 0 2.500 2.500 0 015 0z", scenes: "M12 4l8.500 4.500L12 13 3.500 8.500zM3.500 12.500L12 17l8.500-4.500M3.500 16.500L12 21l8.500-4.500",
  duck: "M3 6h5l3 10h2l3-10h5M9 20h6M12 16v4", now: "M4 6.500h11M4 12h16M4 17.500h7", keep: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
};
export const icon = (name: string): SVGElement => s("svg", { class: "i", viewBox: "0 0 24 24", "aria-hidden": "true" }, s("path", { d: ICON[name] }));
