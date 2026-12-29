// The driving dial, small in the corner while somebody drives or rides: speed large, the gear in its own box, revs as a row of
// slanted cells that turn amber towards the red. Its look and its rules are the game's. Any vehicle has one that says these
// things about itself: dial.from(() => mine ?? null).
export interface Driven {
  /** What it is called. */ name: string; /** Unsigned. */ kmh: number; /** How fast the engine turns, as a share of its limit, and where the red starts on the same scale. */ revs: number; red: number;
  /** "R", "N" or the gear's number; an automatic says "D" and the gear. */ gear: string; automatic?: boolean; /** Held still on its brakes by itself. */ hold?: boolean;
  /** A shift it would not make: flashes, and says why if there is something to say. */ refused?: string | true | null; /** Which camera, if there is more than one. */ camera?: string | null;
  /** A motorbike's lean in degrees, right is positive; nothing in a car. */ lean?: number | null; /** Its rider is walking it backwards. */ walking?: boolean;
}
const CELLS = 28, SHADOW = "0 1px 2px rgba(0,0,0,.9)";
const CSS = `#drive{position:fixed;right:max(16px,env(safe-area-inset-right));bottom:max(16px,env(safe-area-inset-bottom));z-index:1;pointer-events:none;display:grid;gap:3px;justify-items:end;padding:7px 10px 7px 22px;background:linear-gradient(100deg,transparent 0,rgba(8,10,13,.55) 18px);clip-path:polygon(15px 0,100% 0,100% 100%,0 100%);font-family:"Avenir Next","Segoe UI Variable Text","Segoe UI","Helvetica Neue",Helvetica,Arial,sans-serif;line-height:normal;color:#f2f4f6;text-shadow:${SHADOW};contain:layout paint}
.touch #drive{bottom:calc(max(24px,env(safe-area-inset-bottom)) + 80px)}
#drive,#drive *{box-sizing:content-box}#drive .top{display:flex;align-items:baseline;gap:6px}#drive .speed{font-size:40px;font-weight:700;line-height:.9;font-variant-numeric:tabular-nums;letter-spacing:-.02em}#drive .unit{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#b9c0c9}
#drive .bottom{display:flex;align-items:center;gap:7px}#drive .gear{min-width:21px;padding:1px 4px;font-size:18px;font-weight:700;line-height:1;text-align:center;border:2px solid #f2f4f6;border-radius:3px;font-variant-numeric:tabular-nums}#drive .gear.no{color:#ffb347;border-color:#ffb347;animation:drive-no .25s steps(2) infinite}@keyframes drive-no{50%{opacity:.3}}
#drive .hold,#drive .walking{padding:1px 4px;font-size:11px;border:1px solid;border-radius:3px}#drive .hold{font-weight:700;letter-spacing:.1em;color:#7fdc8a}#drive .walking{letter-spacing:.06em;color:#9fd0ff}#drive .why{font-size:12px;letter-spacing:.06em;color:#ffb347}
#drive .revs{display:flex;gap:2px;transform:skewX(-18deg)}#drive .revs i{width:5px;height:13px;background:rgba(220,226,232,.16);border:1px solid rgba(8,10,13,.6)}#drive .revs i.on{background:#e9eef2}#drive .revs i.hot{background:#ffb347}#drive .revs i.red{background:#ff4b3a;box-shadow:0 0 6px rgba(255,75,58,.7)}
#drive .lean{display:flex;align-items:center;gap:8px;font-size:13px;font-variant-numeric:tabular-nums;color:#b9c0c9}#drive .lean i{width:2px;height:14px;border-radius:1px;background:currentColor}#drive .name{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#b9c0c9}`;
export class Dial {
  private readonly root = document.createElement("div"); private readonly cells: HTMLElement[] = []; private readonly at: Record<string, HTMLElement> = {}; private readonly was = new Map<string, unknown>(); private readonly sources: (() => Driven | null)[] = [];
  constructor() {
    const s = document.createElement("style"); s.textContent = CSS; document.head.append(s); const r = this.root; r.id = "drive"; r.hidden = true;
    r.innerHTML = `<div class="top"><span class="speed"></span><span class="unit">km/h</span></div><div class="bottom"><span class="hold">HOLD</span><span class="walking">walking back</span><span class="gear"></span><div class="revs">${"<i></i>".repeat(CELLS)}</div></div><div class="why"></div><div class="lean"><i></i><span></span></div><div class="name"></div>`;
    for (const n of ["speed", "hold", "walking", "gear", "why", "lean", "name"]) this.at[n] = r.querySelector(`.${n}`)!; this.at["tilt"] = r.querySelector(".lean i")!; this.at["degrees"] = r.querySelector(".lean span")!; this.cells.push(...r.querySelectorAll<HTMLElement>(".revs i")); document.body.append(r);
  }
  /** Something else that can be driven. It is asked every frame, and says nothing while nobody drives it; the last to come is asked first. */ from(f: () => Driven | null): void { this.sources.unshift(f); }
  /** The page is touched only where something has changed. */ private set(k: string, v: unknown, f: () => void): void { if (this.was.get(k) !== v) { this.was.set(k, v); f(); } }
  private text(k: string, v: string): void { this.set(k, v, () => { this.at[k]!.textContent = v; }); } private shown(k: string, on: boolean): void { this.set(`${k}?`, on, () => { this.at[k]!.hidden = !on; }); }
  step(): void {
    let d: Driven | null = null; for (const f of this.sources) if ((d = f())) break; this.set("root", !d, () => { this.root.hidden = !d; }); if (!d) return;
    this.text("speed", String(Math.round(d.kmh))); this.text("gear", d.gear); this.set("no", Boolean(d.refused), () => this.at["gear"]!.classList.toggle("no", Boolean(d.refused))); this.shown("hold", Boolean(d.hold)); this.shown("walking", Boolean(d.walking));
    const why = typeof d.refused === "string" ? d.refused : ""; this.text("why", why); this.shown("why", Boolean(why)); const lean = d.lean ?? null, turn = Math.round(lean ?? 0); this.shown("lean", lean !== null); if (lean !== null) { this.set("tilt", turn, () => { this.at["tilt"]!.style.transform = `rotate(${turn}deg)`; }); this.text("degrees", `${Math.abs(turn)}°`); }
    this.text("name", d.camera ? `${d.name} · ${d.camera}` : d.name); const lit = Math.round(d.revs * CELLS), red = Math.floor(d.red * CELLS); this.set("lit", lit * 100 + red, () => this.cells.forEach((c, i) => { const s = i >= lit ? "" : i >= red ? "red" : i >= red - 4 ? "hot" : "on"; if (c.className !== s) c.className = s; }));
  }
}
