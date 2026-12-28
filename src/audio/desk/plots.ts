// Two drawings: an EQ whose points can be dragged or moved with the arrow keys, and loudness over distance.
import { bandNode } from "../graph/parts.js";
import { distanceDb } from "../model/loudness.js";
import { clamp } from "../model/math.js";
import type { Band, Spatial } from "../model/types.js";
import { DB, HZ, s, type Page } from "./kit.js";

export const BAND_NAMES: Record<Band["type"], string> = { lowcut: "Low cut", lowshelf: "Low shelf", peak: "Peak", notch: "Notch", highshelf: "High shelf", highcut: "High cut" };
export const hasGain = (b: Band): boolean => b.type === "peak" || b.type.endsWith("shelf");
const W = 640, H = 220, TOP = 20, LOW = 20, HIGH = 20000, x = (hz: number): number => (Math.log(hz / LOW) / Math.log(HIGH / LOW)) * W, hzAt = (px: number): number => LOW * (HIGH / LOW) ** (px / W), y = (db: number): number => H / 2 - (db / TOP) * (H / 2 - 8), dbAt = (py: number): number => ((H / 2 - py) / (H / 2 - 8)) * TOP;
const POINTS = Float32Array.from({ length: 160 }, (_, i) => hzAt((i / 159) * W));
let quiet: OfflineAudioContext | null = null;
/** The browser's own answer for what these filters do, so the drawing cannot disagree with the sound. */
function response(bands: Band[]): number[] {
  quiet ??= new OfflineAudioContext(1, 128, 48000); const total = new Array<number>(POINTS.length).fill(0), mag = new Float32Array(POINTS.length), phase = new Float32Array(POINTS.length);
  for (const b of bands) if (b.on) { bandNode(quiet, b).getFrequencyResponse(POINTS, mag, phase); mag.forEach((m, i) => { total[i] += 20 * Math.log10(Math.max(m, 1e-6)); }); } return total;
}

export interface EqHooks { get(): Band[]; chosen(): number; choose(i: number): void; move(i: number, change: (b: Band) => void): void; remove(i: number): void }
export function eqPlot(p: Page, o: EqHooks): SVGSVGElement {
  const line = s("path", { class: "line" }), under = s("path", { class: "under" }), dots = s("g"), root = s("svg", { class: "plot", viewBox: `0 0 ${W} ${H}`, role: "group", "aria-label": "EQ. Drag the points, or choose one and use the arrow keys" });
  for (const hz of [50, 100, 200, 500, 1000, 2000, 5000, 10000]) root.append(s("line", { class: "grid", x1: x(hz), x2: x(hz), y1: 0, y2: H }), s("text", { x: x(hz) + 3, y: H - 5 }, hz < 1000 ? String(hz) : `${hz / 1000}k`)); for (const db of [-12, 0, 12]) root.append(s("line", { class: db ? "grid" : "grid zero", x1: 0, x2: W, y1: y(db), y2: y(db) }), s("text", { x: 4, y: y(db) - 4 }, `${db > 0 ? "+" : ""}${db}`)); root.append(under, line, dots);
  const made: { g: SVGGElement; dot: SVGCircleElement; halo: SVGCircleElement; tag: SVGTextElement }[] = [];
  const make = (i: number): void => {
    const halo = s("circle", { class: "halo", r: 15 }), dot = s("circle", { class: "dot", r: 9 }), tag = s("text", { class: "tag", dy: 4 }, String(i + 1)), g = s("g", { tabindex: 0, role: "slider", "data-key": `eq.${i}` }, halo, dot, tag); dots.append(g); made.push({ g, dot, halo, tag });
    g.addEventListener("focus", () => o.choose(i));
    g.addEventListener("pointerdown", (e) => { e.preventDefault(); g.focus(); g.setPointerCapture(e.pointerId); }); g.addEventListener("pointermove", (e) => { if (!g.hasPointerCapture(e.pointerId)) return; const r = root.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W, py = ((e.clientY - r.top) / r.height) * H; o.move(i, (b) => { b.hz = Math.round(clamp(hzAt(px), 20, 20000)); if (hasGain(b)) b.db = Number(clamp(dbAt(py), -18, 18).toFixed(1)); }); });
    g.addEventListener("wheel", (e) => { e.preventDefault(); o.move(i, (b) => { b.q = clamp(b.q * Math.exp(-Math.sign(e.deltaY) * 0.08), 0.1, 12); }); }, { passive: false });
    g.addEventListener("keydown", (e) => {
      const fine = e.shiftKey ? 0.2 : 1, act: Record<string, () => void> = { ArrowLeft: () => o.move(i, (b) => { b.hz = clamp(b.hz * 2 ** (-fine / 12), 20, 20000); }), ArrowRight: () => o.move(i, (b) => { b.hz = clamp(b.hz * 2 ** (fine / 12), 20, 20000); }), ArrowUp: () => o.move(i, (b) => { if (hasGain(b)) b.db = clamp(b.db + 0.5 * fine, -18, 18); }), ArrowDown: () => o.move(i, (b) => { if (hasGain(b)) b.db = clamp(b.db - 0.5 * fine, -18, 18); }), "+": () => o.move(i, (b) => { b.q = clamp(b.q * 1.1, 0.1, 12); }), "=": () => act["+"](), "-": () => o.move(i, (b) => { b.q = clamp(b.q / 1.1, 0.1, 12); }), Delete: () => o.remove(i), Backspace: () => o.remove(i) };
      if (Object.hasOwn(act, e.key)) { e.preventDefault(); act[e.key](); }
    });
  };
  p.onChange(() => {
    const bands = o.get(), r = response(bands), d = r.map((db, i) => `${i ? "L" : "M"}${((i / 159) * W).toFixed(1)} ${clamp(y(db), -20, H + 20).toFixed(1)}`).join(""); line.setAttribute("d", d); under.setAttribute("d", `${d}L${W} ${y(0)}L0 ${y(0)}Z`); while (made.length < bands.length) make(made.length); while (made.length > bands.length) made.pop()!.g.remove();
    bands.forEach((b, i) => { const m = made[i], cy = clamp(y(hasGain(b) ? b.db : 0), 10, H - 10); for (const c of [m.dot, m.halo]) { c.setAttribute("cx", String(x(b.hz))); c.setAttribute("cy", String(cy)); } m.tag.setAttribute("x", String(x(b.hz))); m.tag.setAttribute("y", String(cy)); m.g.setAttribute("class", `${o.chosen() === i ? "on" : ""} ${b.on ? "" : "off"}`); const say = `${BAND_NAMES[b.type]} at ${HZ(b.hz)}${hasGain(b) ? `, ${DB(b.db)}` : ""}, Q ${b.q.toFixed(2)}`; m.g.setAttribute("aria-label", `Band ${i + 1}`); m.g.setAttribute("aria-valuetext", say); m.g.setAttribute("aria-valuenow", String(Math.round(b.hz))); });
  });
  return root;
}

export function distancePlot(p: Page, get: () => Spatial): SVGSVGElement {
  const w = 300, t = 90, line = s("path", { class: "line" }), marks = s("g"), root = s("svg", { class: "plot", viewBox: `0 0 ${w} ${t}`, role: "img", "aria-label": "Loudness over distance" }); root.append(marks, line);
  p.onChange(() => { const sp = get(), far = sp.far * 1.05, at = (m: number): number => Math.sqrt(m / far) * w; line.setAttribute("d", Array.from({ length: 101 }, (_, i) => { const m = (i / 100) ** 2 * far; return `${i ? "L" : "M"}${at(m).toFixed(1)} ${(4 + clamp(-distanceDb(m, sp) / 60, 0, 1) * (t - 8)).toFixed(1)}`; }).join("")); marks.replaceChildren(...[1, 5, 20, 100, 400].filter((m) => m < sp.far).flatMap((m) => [s("line", { class: "grid", x1: at(m), x2: at(m), y1: 0, y2: t }), s("text", { x: at(m) + 3, y: t - 5 }, `${m} m`)])); }); return root;
}
