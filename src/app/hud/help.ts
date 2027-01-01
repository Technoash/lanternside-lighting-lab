// The whole list of keys for whatever one is in: over the picture on H, and in the panel under Move. From the same table as the caption.
import { type Lab, type Mode, modeOf, rows } from "./keys.js";
const CSS = `#help{position:fixed;left:50%;bottom:140px;transform:translateX(-50%);z-index:2;pointer-events:none;width:max-content;max-width:min(900px,calc(100vw - 180px));max-height:calc(100dvh - 156px);overflow:hidden;background:var(--panel);border-radius:9px;padding:12px 18px 14px}#help h2{margin:0 0 8px;font-size:15px;font-weight:600}#help .list{columns:3 210px;column-gap:26px}
.list>div{display:flex;align-items:baseline;gap:9px;break-inside:avoid;padding:2.5px 0;font-size:13.5px;line-height:1.3}.list>div>span:first-child{flex:none;display:flex;gap:3px}.list kbd{text-shadow:none;color:var(--ink);font-size:11px;padding:2px 4px;min-width:18px;border-width:1px;border-color:#ffffff66}#keyshere .list>div>span:first-child{width:92px;flex-wrap:wrap}`;
export class Help {
  open = false; private readonly root = document.createElement("div"); private readonly tab: HTMLElement; private was = "";
  constructor(private readonly lab: Lab, private readonly panel: HTMLElement) { this.tab = panel.closest<HTMLElement>("[data-tab]")!; const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); this.root.id = "help"; this.root.hidden = true; document.body.append(this.root); }
  toggle(on = !this.open): void { this.open = on; this.root.hidden = !on; }
  private fill(m: Mode, pad: boolean): void { const list = `<div class="list">${rows(this.lab, m, pad, (c) => this.lab.controls.input.printed(c)).map((r) => `<div><span>${r.caps.map((c) => `<kbd>${c}</kbd>`).join("")}</span><span>${r.words}</span></div>`).join("")}</div>`; this.root.innerHTML = `<h2>${m.name}</h2>${list}`; this.panel.innerHTML = `<h2>Keys: ${m.name.toLowerCase()}</h2>${list}`; }
  /** Drawn again only when it can be seen and says something else. */
  step(): void { if (!this.open && this.tab.hidden) return; const m = modeOf(this.lab), pad = this.lab.controls.pad.last === "pad", k = `${m.id}|${pad}|${this.lab.arms()?.id ?? ""}`; if (k !== this.was) { this.was = k; this.fill(m, pad); } }
}
