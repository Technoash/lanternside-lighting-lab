// A plan of what is round your head: test sounds to add, drag, move with the arrow keys, or set going in a circle.
import { ROOMS, type SetByHand } from "../acoustics.js";
import { clamp } from "../model/math.js";
import { button, choose, flip, h, M, PCT, s, slider, Page } from "./kit.js";
import type { Handle } from "../engine.js";
import type { Desk } from "./desk.js";

interface Source { n: number; cue: string; name: string; x: number; y: number; z: number; circles: boolean; /** Seconds between plays, for a sound that does not last. */ every: number; next: number; on: Handle | null; g: SVGGElement }
const R = 145, FAR = 40;
/** Near things get more of the plan than far ones. */
const out = (m: number): number => Math.sqrt(clamp(m / FAR, 0, 1)) * (R - 12), back = (px: number): number => (clamp(px, 0, R - 12) / (R - 12)) ** 2 * FAR;
const KINDS: [string, string, number][] = [["test-noise", "Noise", 0], ["test-pace", "Talk-paced buzz", 0], ["test-motor", "Motor", 0], ["test-tone", "Tone", 0], ["test-tick", "Ticks", 0.5], ["test-step", "Steps", 0.52]];

export class Pad {
  readonly root: HTMLElement; heading = 0;
  private readonly d: Desk; private readonly hand: SetByHand; private readonly page = new Page(); private readonly all: Source[] = []; private readonly dots = s("g"); private chosen: Source | null = null; private count = 0; private last = performance.now(); private readonly about = h("div");
  constructor(d: Desk, hand: SetByHand) {
    this.d = d; this.hand = hand; const p = this.page, plan = s("svg", { class: "plot", viewBox: `${-R} ${-R} ${2 * R} ${2 * R}`, role: "group", "aria-label": "Plan from above. You are in the middle, facing up" });
    for (const m of [1, 5, 15, 40]) plan.append(s("circle", { class: "grid", r: out(m), fill: "none" }), s("text", { x: 3, y: -out(m) + 12 }, `${m} m`)); const head = s("g", {}, s("path", { d: "M-9 2a9 9 0 0118 0 9 9 0 01-18 0zM-4-6l4-7 4 7", fill: "var(--ink)" })); plan.append(head, this.dots);
    let room = "street" as keyof typeof ROOMS;
    this.root = h("aside", { id: "head", "aria-label": "Test sounds" }, h("h2", {}, "Round your head"), plan, h("div", { class: "row", style: "margin:9px 0 4px" }, KINDS.map(([cue, name, every]) => button(`add.${cue}`, name, () => this.add(cue, name, every), { "aria-label": `Add ${name}` }))), this.about,
      h("div", { class: "card", style: "margin-top:10px" }, slider(p, { key: "turn", label: "Turn your head", min: -180, max: 180, step: 1, show: (v) => `${v}°`, usual: 0, get: () => Math.round((this.heading * 180) / Math.PI), set: (v) => { this.heading = (v * Math.PI) / 180; head.setAttribute("transform", `rotate(${v})`); p.refresh(); } })),
      h("div", { class: "card", style: "margin-top:8px" }, h("h3", {}, "Stand-ins for the town"), slider(p, { key: "wall", label: "Wall between", min: 0, max: 1, show: PCT, usual: 0, get: () => this.hand.blocked, set: (v) => { this.hand.blocked = v; p.refresh(); } }), choose(p, "room", "Room", () => [["open", "Open ground"], ["street", "Street"], ["room", "Room"], ["hall", "Hall"]], () => room, (v) => { room = v; this.hand.place = ROOMS[v]; })));
    this.tell();
  }
  add(cue: string, name: string, every: number): void {
    const spots = [[0, -2], [2, -1], [-2, -1], [2, 1.5], [-2, 1.5], [0, 3]], [x, z] = spots[this.count % spots.length], n = ++this.count, g = s("g", { tabindex: 0, role: "button", "data-key": `source.${n}` }, s("circle", { class: "halo", r: 15 }), s("circle", { class: "dot", r: 10 }), s("text", { class: "tag", y: 4 }, String(n)));
    const o: Source = { n, cue, name, x, y: 0, z, circles: false, every, next: 0, on: null, g }; this.all.push(o); this.dots.append(g); g.addEventListener("focus", () => this.pick(o));
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); g.focus(); g.setPointerCapture(e.pointerId); }); g.addEventListener("pointermove", (e) => { if (!g.hasPointerCapture(e.pointerId)) return; const r = g.ownerSVGElement!.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * 2 * R - R, py = ((e.clientY - r.top) / r.height) * 2 * R - R, l = Math.hypot(px, py) || 1, m = back(l); o.x = (px / l) * m; o.z = (py / l) * m; o.circles = false; this.page.refresh(); });
    g.addEventListener("keydown", (e) => { const m = Math.hypot(o.x, o.z), step = Math.max(0.1, m * 0.1), move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }; if (Object.hasOwn(move, e.key)) { e.preventDefault(); o.x += move[e.key][0]; o.z += move[e.key][1]; this.page.refresh(); } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); this.remove(o); } }); this.pick(o); void this.d.engine.unlock().then(() => this.d.header()); g.focus();
  }
  private remove(o: Source): void { o.on?.stop(); o.g.remove(); this.all.splice(this.all.indexOf(o), 1); if (this.chosen === o) this.pick(this.all.at(-1) ?? null); }
  clear(): void { for (const o of [...this.all]) this.remove(o); }
  get spot(): { x: number; y: number; z: number } { const o = this.chosen; return o ? { x: o.x, y: o.y, z: o.z } : { x: 0, y: 0, z: -3 }; }
  private pick(o: Source | null): void { if (o === this.chosen && o) return; this.chosen = o; for (const x of this.all) x.g.setAttribute("class", x === o ? "on" : ""); this.tell(); }
  /** What can be done with the chosen sound. */
  private tell(): void {
    const o = this.chosen; if (!o) { this.about.replaceChildren(h("p", { class: "small" }, "Add a sound, then drag it round. The arrow keys move it too, and Delete takes it away.")); return; }
    const p = this.page; this.about.replaceChildren(h("h3", { style: "margin-top:9px" }, `${o.n}. ${o.name}`), slider(p, { key: "distance", label: "Distance", min: 0.2, max: FAR, ratio: true, show: M, get: () => Math.max(0.2, Math.hypot(o.x, o.z)), set: (v) => { const l = Math.hypot(o.x, o.z); if (l < 1e-3) { o.x = 0; o.z = -v; } else { o.x *= v / l; o.z *= v / l; } p.refresh(); } }), slider(p, { key: "height", label: "Height", min: -5, max: 10, step: 0.1, show: (v) => `${v.toFixed(1)} m`, usual: 0, get: () => o.y, set: (v) => { o.y = v; p.refresh(); } }), flip(p, "circles", "Goes round you", () => o.circles, (v) => { o.circles = v; p.refresh(); }), button("source.remove", "Take it away", () => this.remove(o)));
  }
  tick(): void {
    const now = performance.now(), dt = Math.min(0.1, (now - this.last) / 1000), { engine, values } = this.d; this.last = now; engine.listen({ at: { x: 0, y: 0, z: 0 }, forward: { x: Math.sin(this.heading), y: 0, z: -Math.cos(this.heading) }, up: { x: 0, y: 1, z: 0 } });
    for (const o of this.all) {
      if (o.circles) { const a = 0.9 * dt, c = Math.cos(a), q = Math.sin(a), { x, z } = o; o.x = x * c - z * q; o.z = x * q + z * c; }
      const l = Math.hypot(o.x, o.z), k = l > 1e-3 ? out(l) / l : 0; o.g.setAttribute("transform", `translate(${(o.x * k).toFixed(1)} ${(o.z * k).toFixed(1)})`); o.g.setAttribute("aria-label", `${o.name}, ${M(l)} away, ${Math.round((Math.atan2(o.x, -o.z) * 180) / Math.PI)} degrees round`); if (engine.context.state !== "running") continue;
      if (o.every) { if (now >= o.next) { o.next = now + o.every * 1000; engine.cue(o.cue, { at: o, values }); } } else if (!o.on?.alive) o.on = engine.cue(o.cue, { follow: o, values }); else o.on.set(values);
    }
  }
}
