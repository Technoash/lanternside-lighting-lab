// The person maker: a panel to make somebody else of either of the two, and a small way in for scripts (proto.maker).
// Whoever is saved stays in this browser; nothing is sent anywhere, and the text of a person holds no name.
import type { GpuFrame } from "../engine/gpu/gpuFrame.js";
import { FOLK_ROWS } from "../engine/gpu/folk.wgsl.js";
import { CONTROLS, copy, fresh, GROUPS, plain, put, read, surprise, write, type Folk } from "../town/folk/describe.js";
import { built } from "../town/folk/build.js";
import { Shaper } from "../town/folk/shape.js";
import { hairOf } from "../town/folk/skin.js";
import type { Person } from "../town/person.js";
import { icon } from "./icons.js";
interface Kept { name: string; text: string }
const STORE = "made-people", saved = (): Kept[] => { try { const l = JSON.parse(localStorage.getItem(STORE) ?? "[]") as Kept[]; return Array.isArray(l) ? l.filter((x) => typeof x?.name === "string" && read(x.text)) : []; } catch { return []; } }, keep = (l: Kept[]): void => { try { localStorage.setItem(STORE, JSON.stringify(l)); } catch { /* A browser that keeps nothing still makes people. */ } };
const LATER: Record<string, string> = { "Hair colour": "Its cut is chosen above.", Nails: "Voice and manner will follow here." };
/** What heads can be, and the colours of skin. */ export const SHAPES = new URL("town/shapes.bin", document.baseURI).href; /** What bodies can be: fetched when the first is wanted. */ export const BUILDS = new URL("town/builds.bin", document.baseURI).href;
export class Maker {
  readonly folk: Folk[] = [fresh("f"), fresh("m")]; private readonly past: string[][] = [[], []]; private readonly boxes: HTMLElement[] = []; private busy = false; private next: { k: number; seen: boolean } | null = null; private later = 0;
  readonly read = read; readonly write = write; readonly surprise = surprise; readonly fresh = fresh;
  constructor(private readonly people: Person[], private readonly gpu: GpuFrame, /** The bodies and the hair, sent to the card again. */ private readonly send: () => Promise<void>, private readonly note: (t: string) => void, private readonly view: (k: number, from: "front" | "side") => void, private readonly smile: (k: number) => void) {}
  /** Make one of the two into somebody. `seen`: by the rays too, which takes longer; without it only for the next moment. */
  async be(k: number, f: Folk, seen = true): Promise<void> {
    const p = this.people[k]!; if (f.sex !== p.sex) throw new Error("that person is made from the other body"); this.folk[k] = f; const by = (p.by ??= await Shaper.load(SHAPES)); by.from = BUILDS; if (built(f)) await by.builds();
    p.somebody = plain(f) ? null : { folk: copy(f), by }; await p.remade(); if (seen) { const style = p.styled; await p.wear(p.fit); await p.groom(style); } const m = p.made, o = k * FOLK_ROWS * 4; this.gpu.folk.set(m ? m.rows : by.plainRows(p.body, p.sex), o); this.gpu.dyed[k] = m && hairOf(f); await this.send();
  }
  /** While something is dragged: the latest only, one at a time; what the rays see follows when it has been let alone. */
  private ask(k: number, seen: boolean): void {
    this.next = { k, seen: seen || (this.next?.k === k && this.next.seen) }; if (this.busy) return; this.busy = true; void (async () => { while (this.next) { const n = this.next; this.next = null; await this.be(n.k, this.folk[n.k]!, n.seen); } })().catch((e: Error) => this.note(`That did not work: ${e.message}`)).finally(() => { this.busy = false; });
  }
  private change(k: number, f: Folk): void { this.mark(k); this.folk[k] = f; this.show(k); this.ask(k, true); }
  /** Remember how they are, to come back to. */
  private mark(k: number): void { const l = this.past[k]!, t = write(this.folk[k]!); if (l[l.length - 1] !== t) l.push(t); if (l.length > 100) l.shift(); }
  /** Build the panel for one of the two at the foot of their page. */
  panel(k: number, at: HTMLElement): void {
    const box = document.createElement("div"); box.className = "maker"; const id = (c: string): string => `mk${k}-${c}`, row = (c: (typeof CONTROLS)[number]): string => `<div class="ctl" data-c="${c.id}"><label for="${id(c.id)}">${c.name}</label><button class="undo1" aria-label="${c.name}: put it back" title="Put it back" hidden>${icon("again")}</button><input id="${id(c.id)}" type="range" min="${c.min}" max="${c.max}" step="1"><small>${c.less}</small><small>${c.more}</small></div>`, group = (g: string): string => CONTROLS.filter((c) => c.group === g).map(row).join("") + (LATER[g] ? `<p class="small">${LATER[g]}</p>` : "");
    box.innerHTML = `<h2>${icon("people")}Make a person</h2><p class="small">Start from ${k ? "him" : "her"} and change anything, or take whoever comes.</p><div class="row"><button data-do="surprise">Surprise me</button><button data-do="undo" disabled>Undo</button><button data-do="fresh" disabled>${k ? "Him" : "Her"} again</button></div><div class="row"><button data-do="front">Look at the face</button><button data-do="side">From the side</button><button data-do="smile">Smile</button></div>${GROUPS.map((g, i) => (i ? `<details><summary>${g}</summary>${group(g)}</details>` : `<h3>${g}</h3>${group(g)}`)).join("")}<h3>Keep them</h3><div class="row"><input type="text" class="name" maxlength="40" aria-label="A name for them" placeholder="A name for them"><button data-do="save">Save</button></div><div class="kept"></div><div class="row"><button data-do="copy">Copy as text</button><button data-do="load">Use the text below</button></div><textarea class="text" rows="3" spellcheck="false" aria-label="A person as text" placeholder="A person as text"></textarea><p class="small">People you save stay in this browser. The text holds no name.</p>`;
    at.append(box); this.boxes[k] = box; const text = box.querySelector<HTMLTextAreaElement>(".text")!, name = box.querySelector<HTMLInputElement>(".name")!; let held = false;
    box.addEventListener("input", (e) => { const t = e.target as HTMLInputElement, c = t.closest<HTMLElement>("[data-c]")?.dataset.c; if (!c) return; if (!held) { held = true; this.mark(k); } const f = copy(this.folk[k]!); put(f, c, Number(t.value)); this.folk[k] = f; this.show(k); this.ask(k, false); clearTimeout(this.later); this.later = window.setTimeout(() => this.ask(k, true), 600); });
    box.addEventListener("change", (e) => { if ((e.target as HTMLElement).closest("[data-c]")) held = false; });
    box.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest("button"); if (!b) return; const one = b.closest<HTMLElement>("[data-c]")?.dataset.c; if (one) { const f = copy(this.folk[k]!); put(f, one, CONTROLS.find((c) => c.id === one)!.mark[k as 0 | 1]); this.change(k, f); return; } const i = Number(b.dataset.i);
      switch (b.dataset.do) {
        case "surprise": this.change(k, surprise(Math.floor(Math.random() * 2 ** 31), k ? "m" : "f")); break; case "fresh": this.change(k, fresh(k ? "m" : "f")); break; case "undo": { const t = this.past[k]!.pop(); if (t) { this.folk[k] = read(t)!; this.show(k); this.ask(k, true); } break; } case "front": case "side": this.view(k, b.dataset.do); break; case "smile": this.smile(k); break;
        case "save": { const n = name.value.trim(); if (!n) { this.note("Give them a name first."); name.focus(); break; } keep([...saved().filter((x) => x.name !== n), { name: n, text: write(this.folk[k]!) }]); this.list(); this.note(`${n} is saved in this browser.`); break; }
        case "copy": text.value = write(this.folk[k]!); text.select(); void navigator.clipboard?.writeText(text.value).then(() => this.note("Copied."), () => this.note("Copy the text from the box.")); break; case "load": this.take(k, text.value); break; case "use": { const s = saved()[i]; if (s) { name.value = s.name; this.take(k, s.text); } break; } case "drop": { const l = saved(); l.splice(i, 1); keep(l); this.list(); break; }
      }
    }); this.show(k); this.list();
  }
  private take(k: number, t: string): void { const f = read(t); if (!f) { this.note("That text is not a person."); return; } if (f.sex !== this.people[k]!.sex) { this.note(`They were made from ${f.sex === "f" ? "her" : "him"}: load them on ${f.sex === "f" ? "her" : "his"} page.`); return; } this.change(k, f); }
  private show(k: number): void { const box = this.boxes[k], f = this.folk[k]!; if (!box) return; for (const [i, c] of CONTROLS.entries()) { const e = box.querySelector<HTMLElement>(`[data-c=${c.id}]`); if (!e) continue; e.querySelector("input")!.value = String(f.v[i]); e.querySelector("button")!.hidden = f.v[i] === c.mark[k as 0 | 1]; } box.querySelector<HTMLButtonElement>("[data-do=undo]")!.disabled = !this.past[k]!.length; box.querySelector<HTMLButtonElement>("[data-do=fresh]")!.disabled = plain(f); }
  /** Saved people, on the page of the one each was made from. */
  private list(): void { const l = saved(); this.boxes.forEach((box, k) => { const e = box.querySelector(".kept")!; e.replaceChildren(...l.flatMap((s, i) => { if ((read(s.text)!.sex === "m") !== (k === 1)) return []; const d = document.createElement("div"), use = document.createElement("button"), drop = document.createElement("button"); d.className = "row"; use.textContent = s.name; use.dataset.do = "use"; drop.innerHTML = icon("close"); drop.dataset.do = "drop"; drop.setAttribute("aria-label", `Forget ${s.name}`); use.dataset.i = drop.dataset.i = String(i); d.append(use, drop); return [d]; })); }); }
}
