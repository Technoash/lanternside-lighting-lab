// The little that is written on the screen while something is in hand: where rounds may go, that one has hit, and what is left.
const CSS = `#arms{position:fixed;inset:0;pointer-events:none;z-index:4;font:500 13px/1.1 system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000a}
#arms .x{position:absolute;left:50%;top:50%}#arms .x i{position:absolute;background:#fffffff0;box-shadow:0 0 2px #000c;border-radius:1px}#arms .x .dot{width:2px;height:2px;margin:-1px}
#arms .hit{position:absolute;left:50%;top:50%;opacity:0}#arms .hit i{position:absolute;width:9px;height:2px;margin:-1px 0;background:#fff;box-shadow:0 0 2px #000c;transform-origin:0 50%}
#arms .left{position:absolute;right:max(26px,env(safe-area-inset-right));bottom:26px;text-align:right;opacity:.96}#arms .left b{font-size:34px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.02em}#arms .left span{font-size:17px;opacity:.72;margin-left:7px;font-variant-numeric:tabular-nums}#arms .left small{display:block;opacity:.66;margin-bottom:3px;letter-spacing:.03em}#arms .left em{display:block;font-style:normal;margin-top:6px;opacity:.85}`;
export interface Shown { /** Half the gap, pixels; less than nothing hides it. */ gap: number; name: string; mag: number | null; spare: number | null; low: boolean; extra: string; dot: boolean }
export class Hud {
  private readonly root = document.createElement("div"); private readonly bars: HTMLElement[] = []; private readonly dot: HTMLElement; private readonly mark: HTMLElement; private readonly box: HTMLElement; private marked = 0; private was = ""; private seen = 0; private lost = false;
  constructor() {
    const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); this.root.id = "arms"; this.root.hidden = true; const x = document.createElement("div"); x.className = "x"; for (let i = 0; i < 4; i++) { const b = document.createElement("i"); b.style.width = i < 2 ? "8px" : "2px"; b.style.height = i < 2 ? "2px" : "8px"; b.style.margin = i < 2 ? "-1px 0" : "0 -1px"; x.append(b); this.bars.push(b); } this.dot = document.createElement("i"); this.dot.className = "dot"; x.append(this.dot);
    this.mark = document.createElement("div"); this.mark.className = "hit"; for (let i = 0; i < 4; i++) { const b = document.createElement("i"); b.style.transform = `rotate(${45 + i * 90}deg) translateX(5px)`; this.mark.append(b); } this.box = document.createElement("div"); this.box.className = "left"; this.root.append(x, this.mark, this.box); document.body.append(this.root);
  }
  /** A round has met something that counts. `down`: it was the last it needed. */ hit(down: boolean): void { this.marked = 1; this.mark.style.filter = down ? "sepia(1) saturate(9) hue-rotate(-35deg)" : ""; }
  show(on: boolean): void { this.root.hidden = !on; }
  step(dt: number, q: Shown): void {
    const k = 1 - Math.exp(-dt * 26), to = q.gap < 0 ? 0 : 1; this.seen += (to - this.seen) * k; const g = Math.max(3, q.gap); const [l, r, u, d] = this.bars as [HTMLElement, HTMLElement, HTMLElement, HTMLElement]; for (const b of this.bars) b.style.opacity = String(this.seen); this.dot.style.opacity = String(q.dot ? this.seen : 0); if (q.gap >= 0) { l.style.left = `${-g - 8}px`; r.style.left = `${g}px`; u.style.top = `${-g - 8}px`; d.style.top = `${g}px`; }
    this.marked = Math.max(0, this.marked - dt / 0.28); this.mark.style.opacity = String(Math.min(1, this.marked * 2)); const s = `${q.name}|${q.mag}|${q.spare}|${q.low}|${q.extra}`; if (s !== this.was) { this.was = s; this.box.innerHTML = `<small>${q.name}</small>${q.mag === null ? "" : `<b${q.low ? ' style="color:#ffb9a0"' : ""}>${q.mag}</b>`}${q.spare === null ? "" : `<span>${q.spare}</span>`}${q.extra ? `<em>${q.extra}</em>` : ""}`; }
  }
}
