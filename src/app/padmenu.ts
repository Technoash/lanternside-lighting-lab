// The panel worked with a controller: a mark that goes from one thing to the next, the way the stick is pushed. It presses the same
// buttons a mouse does, so anything added to the panel can be reached without a word here.
import type { Menu, PadButton } from "./pad.js";
type Way = "up" | "down" | "left" | "right"; const WAYS: Way[] = ["up", "down", "left", "right"];
/** A held direction, as a held key: seconds before it goes on by itself, and between one and the next. */ const FIRST = 0.4, NEXT = 0.12, /** A stick is a direction from here, and until it is back here. */ ON = 0.5, OFF = 0.35, SCROLL = 1400;
const CSS = `#panel .marked{outline:3px solid #fff!important;outline-offset:2px;box-shadow:0 0 0 7px #000a;position:relative;z-index:1}#panel:has(.marked){bottom:max(66px,calc(50px + env(safe-area-inset-bottom)))}#padhint{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:4;display:flex;flex-wrap:wrap;justify-content:center;width:max-content;max-width:calc(100vw - 20px);box-sizing:border-box;gap:4px 16px;background:var(--panel);border-radius:7px;padding:8px 14px;font-size:14px;pointer-events:none;white-space:nowrap}#padhint span{display:flex;align-items:center;gap:7px}#padhint kbd{padding:2px 5px}@media(max-width:820px){#padhint{font-size:12px;gap:4px 10px;padding:6px 10px}}`;
/** On the page and not folded away: what lies in a closed fold still has a place, so that alone does not tell. */ const seen = (e: HTMLElement): boolean => e.offsetParent !== null && (e.checkVisibility?.() ?? true);
export class PadMenu implements Menu {
  private mark: HTMLElement | null = null; private way: Way | null = null; private wait = 0; private readonly hint = document.createElement("div"); private readonly pushed = new Set<Way>(); private readonly begun = new Set<Way>();
  /** `hints`: what the buttons do here, from the table. `chosen`: something has been picked, in this box of the panel. */
  constructor(private readonly root: HTMLElement, private readonly tab: (t: string) => void, private readonly close: () => void, hints: { cap: string; words: string }[], private readonly chosen: (box: string) => void) {
    const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); this.hint.id = "padhint"; this.hint.hidden = true; for (const h of hints) { const e = document.createElement("span"), k = document.createElement("kbd"); k.textContent = h.cap; e.append(k, h.words); this.hint.append(e); } document.body.append(this.hint);
    /* A mouse takes over: no two marks. */ addEventListener("pointerdown", () => this.show(null), true);
  }
  open(): boolean { return this.root.classList.contains("open"); }
  private get tabs(): HTMLButtonElement[] { return [...this.root.querySelectorAll<HTMLButtonElement>("#rail button[aria-expanded]")].filter((b) => b.offsetParent); }
  /** Everything there is to choose now. */ private get all(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>("button,input,select,summary")].filter((e) => !(e as HTMLButtonElement).disabled && seen(e)); }
  private show(e: HTMLElement | null): void { if (this.mark !== e) { this.mark?.classList.remove("marked"); e?.classList.add("marked"); this.mark = e; } this.hint.hidden = !e; if (e) { e.scrollIntoView({ block: "nearest" }); e.focus({ preventScroll: true }); } }
  /** The mark, or somewhere to start: what is chosen already on this page, or its first thing. */
  private here(): HTMLElement | null { if (this.mark?.isConnected && seen(this.mark)) return this.mark; const page = this.all.filter((e) => e.closest("#drawer")), e = page.find((x) => x.getAttribute("aria-pressed") === "true") ?? page[0] ?? this.tabs[0] ?? null; this.show(e); return e; }
  /** Opened, with the controller. */ begin(): void { if (!this.tabs.some((b) => b.getAttribute("aria-expanded") === "true")) this.tab(this.tabs[0]!.value); this.show(null); this.way = null; this.pushed.clear(); /* The push that was walking is not a choice. */ for (const w of WAYS) this.begun.add(w); this.here(); }
  end(): void { this.mark?.blur(); this.show(null); this.way = null; this.pushed.clear(); }
  press(b: PadButton): void {
    if (b === "b" || b === "menu") { this.end(); this.close(); return; }
    if (b === "lb" || b === "rb") { const t = this.tabs, i = t.findIndex((x) => x.getAttribute("aria-expanded") === "true"), n = t[(Math.max(0, i) + (b === "rb" ? 1 : t.length - 1)) % t.length]!; this.show(null); this.tab(n.value); this.here(); return; }
    const had = this.mark, e = this.here(); if (b !== "a" || !e || !had) return;
    if (e instanceof HTMLSelectElement) this.turn(e, 1, true); else if (e instanceof HTMLButtonElement || e.tagName === "SUMMARY") { const box = e.closest("[id]:not(button)")?.id ?? ""; e.click(); if (this.open()) this.here(); this.chosen(box); }
  }
  /** Left and right on something that has a value. */
  private turn(e: HTMLElement, by: number, round = false): boolean {
    if (e instanceof HTMLSelectElement) { const n = e.options.length, i = e.selectedIndex + by; e.selectedIndex = round ? (i + n) % n : Math.max(0, Math.min(n - 1, i)); e.dispatchEvent(new Event("change", { bubbles: true })); return true; }
    if (e instanceof HTMLInputElement && e.type === "range") { const lo = Number(e.min), hi = Number(e.max), step = Math.max(Number(e.step) || 0, (hi - lo) / 48); e.value = String(Math.max(lo, Math.min(hi, Number(e.value) + by * step))); for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); return true; } return false;
  }
  private go(w: Way): void {
    const was = this.mark, e = this.here(); if (!e || !was) return; const x = w === "left" ? -1 : w === "right" ? 1 : 0, y = w === "up" ? -1 : w === "down" ? 1 : 0; if (x && this.turn(e, x)) return;
    // The nearest that way: how far on it is, and rather more for how far off to the side.
    const r = e.getBoundingClientRect(), rail = Boolean(e.closest("#rail")); let best: HTMLElement | null = null, least = 1e9; for (const o of this.all) { if (o === e || (y && Boolean(o.closest("#rail")) !== rail)) continue; const q = o.getBoundingClientRect(), on = x ? (x > 0 ? q.left - r.right : r.left - q.right) : y > 0 ? q.top - r.bottom : r.top - q.bottom, off = x ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), mid = x ? Math.abs((q.top + q.bottom - r.top - r.bottom) / 2) : Math.abs(q.left - r.left); if (on < -4 || (x && off > 0 && !o.closest("#rail") && !rail)) continue; const far = Math.max(0, on) + off * 2.5 + mid * 0.2; if (far < least) { least = far; best = o; } } if (best) this.show(best);
  }
  step(dt: number, x: number, y: number, scroll: number, held: ReadonlySet<PadButton>): void {
    let fresh: Way | null = null; for (const w of WAYS) { const flat = w === "left" || w === "right", along = flat ? x : y, across = flat ? y : x, v = w === "left" || w === "up" ? -along : along, is = held.has(w) || (v > (this.pushed.has(w) || this.begun.has(w) ? OFF : ON) && Math.abs(along) >= Math.abs(across)); if (!is) { this.pushed.delete(w); this.begun.delete(w); } else if (this.begun.has(w) && !held.has(w)) continue; else if (!this.pushed.has(w)) { this.pushed.add(w); this.begun.delete(w); fresh = w; } }
    if (fresh) { this.way = fresh; this.wait = FIRST; this.go(fresh); } else if (this.way && !this.pushed.has(this.way)) this.way = null; else if (this.way && (this.wait -= dt) <= 0) { this.wait += NEXT; this.go(this.way); }
    if (scroll) this.root.querySelector("#drawer")!.scrollTop += scroll * SCROLL * dt;
  }
}
