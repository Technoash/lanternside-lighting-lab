// The panel worked with a controller: a mark that goes from one thing to the next, the way the stick is pushed. It presses the same
// buttons a mouse does, so anything added to the panel can be reached without a word here.
import type { Taker } from "./input.js";
import type { PadButton } from "./pads.js";
type Way = "up" | "down" | "left" | "right"; const WAYS: Way[] = ["up", "down", "left", "right"];
/** A held direction, as a held key: seconds before it goes on by itself, and between one and the next. */ const FIRST = 0.4, NEXT = 0.12, /** A stick is a direction from here, and until it is back here. */ ON = 0.5, OFF = 0.35, /** Pushed between two directions, it stays with the one it had until the other is this much more. */ LEAN = 1.35, SCROLL = 1400;
const CSS = `#panel .marked{outline:3px solid #fff!important;outline-offset:2px;box-shadow:0 0 0 7px #000a;position:relative;z-index:1}#panel:has(.marked){bottom:max(66px,calc(50px + env(safe-area-inset-bottom)))}#padhint{position:fixed;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:4;display:flex;flex-wrap:wrap;justify-content:center;width:max-content;max-width:calc(100vw - 20px);box-sizing:border-box;gap:4px 16px;background:var(--panel);border-radius:7px;padding:8px 14px;font-size:14px;pointer-events:none;white-space:nowrap}#padhint span{display:flex;align-items:center;gap:7px}#padhint kbd{padding:2px 5px}@media(max-width:820px){#padhint{font-size:12px;gap:4px 10px;padding:6px 10px}}`;
/** By its name, so that a page without a browser can be asked too. */ const list = (e: HTMLElement): e is HTMLSelectElement => e.tagName === "SELECT", slider = (e: HTMLElement): e is HTMLInputElement => e.tagName === "INPUT" && (e as HTMLInputElement).type === "range";
/** On the page and not folded away: what lies in a closed fold still has a place, so that alone does not tell. */ const seen = (e: HTMLElement): boolean => e.offsetParent !== null && (e.checkVisibility?.() ?? true);
export class PadMenu implements Taker {
  readonly id = "panel"; readonly takes = ["pad"] as const;
  private mark: HTMLElement | null = null; private way: Way | null = null; private wait = 0; private readonly hint = document.createElement("div"); private readonly pushed = new Set<Way>(); private leans: Way | null = null;
  /** `hints`: what the buttons do here, from the table. `chosen`: something has been picked, in this box of the panel. */
  constructor(private readonly root: HTMLElement, /** Whether one of its pages shows, however it came to. */ readonly open: () => boolean, private readonly tab: (t: string) => void, private readonly close: () => void, hints: { cap: string; words: string }[], private readonly chosen: (box: string) => void) {
    const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); this.hint.id = "padhint"; this.hint.hidden = true; for (const h of hints) { const e = document.createElement("span"), k = document.createElement("kbd"); k.textContent = h.cap; e.append(k, h.words); this.hint.append(e); } document.body.append(this.hint);
    /* A mouse takes over: no two marks. */ addEventListener("pointerdown", () => this.show(null), true);
  }
  private get tabs(): HTMLButtonElement[] { return [...this.root.querySelectorAll<HTMLButtonElement>("#rail button[aria-expanded]")].filter((b) => b.offsetParent); }
  /** Everything there is to choose now. */ private get all(): HTMLElement[] { return [...this.root.querySelectorAll<HTMLElement>("button,input,select,summary")].filter((e) => !(e as HTMLButtonElement).disabled && seen(e)); }
  private show(e: HTMLElement | null): void { if (this.mark !== e) { this.mark?.classList.remove("marked"); e?.classList.add("marked"); this.mark = e; } this.hint.hidden = !e; if (e) { e.scrollIntoView({ block: "nearest" }); e.focus({ preventScroll: true }); } }
  /** The mark, or somewhere to start: what is chosen already on this page, or its first thing. */
  private here(): HTMLElement | null { if (this.mark?.isConnected && seen(this.mark)) return this.mark; const page = this.all.filter((e) => e.closest("#drawer")), e = page.find((x) => x.getAttribute("aria-pressed") === "true") ?? page[0] ?? this.tabs[0] ?? null; this.show(e); return e; }
  /** Opened, with the controller. */ begin(): void { if (!this.tabs.some((b) => b.getAttribute("aria-expanded") === "true")) this.tab(this.tabs[0]!.value); this.show(null); this.way = null; this.pushed.clear(); this.here(); }
  end(): void { this.mark?.blur(); this.show(null); this.way = null; this.pushed.clear(); }
  press(b: PadButton): void {
    if (b === "b" || b === "menu") { this.end(); this.close(); return; }
    if (b === "lb" || b === "rb") { const t = this.tabs, i = t.findIndex((x) => x.getAttribute("aria-expanded") === "true"), n = t[(Math.max(0, i) + (b === "rb" ? 1 : t.length - 1)) % t.length]!; this.show(null); this.tab(n.value); this.here(); return; }
    const had = this.mark, e = this.here(); if (b !== "a" || !e || !had) return;
    /* On the name of the page that is open: into it, where a click would shut it. */ if (e.closest("#rail") && e.getAttribute("aria-expanded") === "true") { this.show(null); this.here(); return; } if (list(e)) this.turn(e, 1, true); else if (e.tagName === "BUTTON" || e.tagName === "SUMMARY") { const box = e.closest("[id]:not(button)")?.id ?? ""; e.click(); if (this.open()) this.here(); this.chosen(box); }
  }
  /** Left and right on something that has a value. */
  private turn(e: HTMLElement, by: number, round = false): boolean {
    if (list(e)) { const n = e.options.length, i = e.selectedIndex + by; e.selectedIndex = round ? (i + n) % n : Math.max(0, Math.min(n - 1, i)); e.dispatchEvent(new Event("change", { bubbles: true })); return true; }
    if (slider(e)) { const lo = Number(e.min), hi = Number(e.max), step = Math.max(Number(e.step) || 0, (hi - lo) / 48); e.value = String(Math.max(lo, Math.min(hi, Number(e.value) + by * step))); for (const t of ["input", "change"]) e.dispatchEvent(new Event(t, { bubbles: true })); return true; } return false;
  }
  private go(w: Way): void {
    const was = this.mark, e = this.here(); if (!e || !was) return; const x = w === "left" ? -1 : w === "right" ? 1 : 0, y = w === "up" ? -1 : w === "down" ? 1 : 0; if (x && this.turn(e, x)) return;
    // The nearest that way: how far on it is, and rather more for how far off to the side.
    const r = e.getBoundingClientRect(), rail = Boolean(e.closest("#rail")); let best: HTMLElement | null = null, least = 1e9; for (const o of this.all) { if (o === e || (y && Boolean(o.closest("#rail")) !== rail)) continue; const q = o.getBoundingClientRect(), on = x ? (x > 0 ? q.left - r.right : r.left - q.right) : y > 0 ? q.top - r.bottom : r.top - q.bottom, off = x ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), mid = x ? Math.abs((q.top + q.bottom - r.top - r.bottom) / 2) : Math.abs(q.left - r.left); if (on < -4 || (x && off > 0 && !o.closest("#rail") && !rail)) continue; const far = Math.max(0, on) + off * 2.5 + mid * 0.2; if (far < least) { least = far; best = o; } } if (best) this.show(best);
  }
  step(dt: number, x: number, y: number, scroll: number, held: ReadonlySet<PadButton>): void {
    const ax = Math.abs(x), ay = Math.abs(y), to = (v: number, a: Way, b: Way): Way => (v < 0 ? a : b), flat = to(x, "left", "right"), tall = to(y, "up", "down"); const had = this.leans, size = (w: Way): number => (w === flat ? ax : w === tall ? ay : 0); let way: Way | null = ax > ay ? flat : tall;
    if (had && size(had) > OFF && size(way) < size(had) * LEAN) way = had; if (size(way) <= (way === had ? OFF : ON)) way = null; this.leans = way;
    let fresh: Way | null = null; for (const w of WAYS) { if (!held.has(w) && w !== way) this.pushed.delete(w); else if (!this.pushed.has(w)) { this.pushed.add(w); fresh ??= w; } }
    if (fresh) { this.way = fresh; this.wait = FIRST; this.go(fresh); } else if (this.way && !this.pushed.has(this.way)) this.way = null; else if (this.way && (this.wait -= dt) <= 0) { this.wait += NEXT; this.go(this.way); }
    if (scroll) { const d = this.root.querySelector<HTMLElement>("#drawer")!; d.scrollTop += scroll * SCROLL * dt; /* The mark comes along, so that the next push does not jump back to where it was. */ const r = d.getBoundingClientRect(), m = this.mark?.getBoundingClientRect(); if (m && this.mark!.closest("#drawer") && (m.bottom < r.top + 4 || m.top > r.bottom - 4)) { const on = this.all.filter((e) => e.closest("#drawer")).filter((e) => { const q = e.getBoundingClientRect(); return q.top >= r.top && q.bottom <= r.bottom; }), e = m.top > r.bottom - 4 ? on.at(-1) : on[0]; if (e) this.show(e); } }
  }
}
