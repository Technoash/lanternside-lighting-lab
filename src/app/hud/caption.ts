// The last key pressed, and what it does here and now: the key as a small cap and two to four words, always in the same place. It comes at
// once, stays a while after the key is let go of, and fades. The words are the table's (keys.ts).
import { capOf, type Does, type Lab, lineFor, type Mode, modeOf, padCap, type PadCode } from "./keys.js";
interface Shown { code: string; pad: boolean; line: Does | null; mode: Mode; el: HTMLElement; words: HTMLElement; said: string; down: boolean; fresh: boolean; /** Seconds left once it is let go of. */ left: number }
const /** A press is read after it; a held key was read while it was down. */ STAY = 2, HELD = 0.6, FADE = 0.25, MOST = 3, NOTHING = "Nothing here", KNOWN = /^(Key[A-Z]|Digit\d|Arrow|Space$|Shift)/;
const CSS = `#lastkey{position:fixed;left:0;right:0;bottom:max(16px,env(safe-area-inset-bottom));height:30px;z-index:2;pointer-events:none;display:flex;justify-content:center;gap:8px;contain:layout style;font:500 14px/1 "Avenir Next","Segoe UI Variable Text","Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;color:#f2f4f6;text-shadow:0 1px 2px rgba(0,0,0,.9)}
@media(max-width:1080px){html:not(.touch) #lastkey{left:96px;justify-content:flex-start}}
#lastkey>span{display:flex;align-items:center;gap:8px;padding:0 11px 0 5px;border-radius:5px;background:rgba(8,10,13,.5);white-space:nowrap;transition:opacity ${FADE}s linear;font-variant-numeric:tabular-nums}#lastkey>span.gone{opacity:0}#lastkey>span.none{color:#b9c0c9}
kbd{display:inline-block;min-width:20px;padding:3px 5px;border:1.5px solid currentColor;border-radius:4px;font:700 12px/1 "Avenir Next","Segoe UI Variable Text","Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;text-align:center;font-variant-numeric:tabular-nums}`;
export class Caption {
  on = true; private readonly root = document.createElement("div"); private list: Shown[] = []; private wait = 0; /** The sticks, felt as if they were buttons. */ private readonly pushed = { lstick: false, rstick: false };
  constructor(private readonly lab: Lab) {
    const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); this.root.id = "lastkey"; this.root.setAttribute("aria-hidden", "true"); document.body.append(this.root);
    // Heard before anybody acts on it, so that the words are about how things stood when it was pressed.
    const typing = (e: Event): boolean => { const t = e.target as HTMLElement; return t.matches?.("input,select,textarea") ?? false; };
    addEventListener("keydown", (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || typing(e) || !KNOWN.test(e.code) || ((e.target as HTMLElement).matches?.("button") && e.code === "Space")) return; this.press(e.code); }, true); addEventListener("keyup", (e) => this.free(e.code), true);
    addEventListener("mousedown", (e) => { const t = e.target as HTMLElement; if (e.button !== 1 && (t.tagName === "CANVAS" || document.pointerLockElement)) this.press(`Mouse${e.button}`); }, true); addEventListener("mouseup", (e) => this.free(`Mouse${e.button}`), true); addEventListener("wheel", (e) => { if ((e.target as HTMLElement).tagName === "CANVAS") { this.press("Wheel"); this.free("Wheel"); } }, { capture: true, passive: true });
    addEventListener("blur", () => { for (const x of this.list) x.down = false; }); lab.controls.pad.onDown = (b) => this.press(b, true); lab.controls.pad.onUp = (b) => this.free(b, true);
  }
  /** What is on show, for the checks. */ get said(): { cap: string; words: string }[] { return this.list.map((x) => ({ cap: x.el.firstElementChild!.textContent!, words: x.said })); }
  clear(): void { for (const x of this.list) x.el.remove(); this.list = []; }
  press(code: string, pad = false): void {
    if (!this.on) return; const l = this.lab, mode = modeOf(l), line = lineFor(l, mode, code, pad); if (!line && /^(Mouse|Wheel)/.test(code)) return; /* A click on the picture is only a click. */
    const said = !line ? NOTHING : line.now ? (line.now(l, code) ?? NOTHING) : line.words; let x = this.list.find((q) => q.code === code && q.pad === pad);
    if (!x) { const el = document.createElement("span"), cap = document.createElement("kbd"), words = document.createElement("b"); words.style.fontWeight = "500"; cap.textContent = pad ? padCap(code as PadCode) : capOf(code); el.append(cap, words); this.root.append(el); x = { code, pad, line, mode, el, words, said: "", down: true, fresh: true, left: 0 }; this.list.push(x); while (this.list.length > MOST) { const old = this.list.find((q) => !q.down) ?? this.list[0]!; old.el.remove(); this.list.splice(this.list.indexOf(old), 1); } }
    x.line = line; x.mode = mode; x.down = x.fresh = true; x.left = line?.hold && said !== NOTHING ? HELD : STAY; x.el.classList.remove("gone"); this.tell(x, said);
  }
  free(code: string, pad = false): void { for (const x of this.list) if (x.code === code && x.pad === pad) x.down = false; }
  private tell(x: Shown, said: string): void { if (x.said === said) return; x.said = said; x.words.textContent = said; x.el.classList.toggle("none", said === NOTHING); }
  /** Once a frame, after everything has moved. */
  step(dt: number): void {
    const { move, look } = this.lab.controls.pad; for (const [k, s] of [["lstick", move], ["rstick", look]] as const) { const is = Math.hypot(s.x, s.y) > (this.pushed[k] ? 0.15 : 0.4); if (is !== this.pushed[k]) { this.pushed[k] = is; if (is) this.press(k, true); else this.free(k, true); } }
    if (!this.list.length) return; const look_ = (this.wait -= dt) <= 0; if (look_) this.wait = 0.08; const mode = modeOf(this.lab); let gone = false;
    for (const x of this.list) {
      // What came of it is asked for as long as it shows, so that wheels on their way end up down; not once the player is somewhere else.
      if ((x.fresh || look_) && x.line?.then && (x.fresh || x.mode === mode)) this.tell(x, x.line.then(this.lab, x.code) ?? NOTHING); x.fresh = false; if (x.down && x.line?.hold) continue; if (!x.down || !x.line?.hold) x.left -= dt; if (x.left <= 0) x.el.classList.add("gone"); if (x.left <= -FADE) gone = true;
    }
    if (gone) this.list = this.list.filter((x) => { if (x.left > -FADE) return true; x.el.remove(); return false; });
  }
}
