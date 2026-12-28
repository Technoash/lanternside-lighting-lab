// The same drive and the same rooms, drawn several ways, as fast as the card can go.
// Frames are timed by waiting for the card to finish, so the screen's refresh rate
// doesn't hide the answer: five frames, then a wait, so neither way of waiting counts for much.
import type { Viewer } from "../engine/viewer.js";
import type { Mode, Town } from "../town/town.js";
import type { Controls } from "./controls.js";
interface Bench { v: Viewer; town: Town; tick(dt: number): void; go(place: string): Promise<void>; setMode(m: Mode): void; setScale(s: number | "game"): void; setHour(h: number): void; setBackend(b: string): void; extra(name: string, on: boolean): void; controls: Controls }
interface Way { name: string; mode: Mode; scale: number | "game"; backend: "webgl" | "webgpu"; rate?: 1 | 2 | 4 | "smart"; shared?: boolean; film?: boolean }
const rays = (name: string, backend: "webgl" | "webgpu", more: Partial<Way> = {}): Way => ({ name, mode: "rays", scale: "game", backend, ...more });
// All at 1.2 million pixels but the first and last.
const WAYS: Way[] = [
  { name: "Shadow maps, full size (WebGL)", mode: "maps", scale: 1, backend: "webgl" },
  rays("WebGL, every pixel", "webgl"), rays("WebGL, quarter bounce", "webgl", { rate: 4 }),
  rays("WebGPU copy, every pixel", "webgpu", { shared: false }), rays("WebGPU copy, quarter bounce", "webgpu", { rate: 4, shared: false }),
  rays("WebGPU, quarter bounce, shared reads", "webgpu", { rate: 4 }), rays("WebGPU, rays where needed, shared reads", "webgpu", { rate: "smart" }),
  rays("The same, with haze, glow, wet road and the person", "webgpu", { rate: "smart", film: true }),
  rays("Rays where needed, at 50%", "webgpu", { rate: "smart", scale: 0.5 }),
];
const SCENES = [{ name: "Street, day", place: "High Street", hour: 15.5 }, { name: "Street, night", place: "High Street", hour: 21 }, { name: "Pub, day", place: "The Anchor pub", hour: 14 }, { name: "Two people, close", place: "The people", hour: 16.5 }, { name: "Over town", place: "Over the town", hour: 17 }];
export async function benchmark(b: Bench, out: HTMLElement): Promise<void> {
  const film = b.v.settings, had = { haze: film.haze, glow: film.glow, wet: film.wet, person: film.person }; const rest = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms)), rows: number[][] = WAYS.map(() => []), work: number[][] = WAYS.map(() => []), parts: Map<string, number>[][] = WAYS.map(() => []), usable = WAYS.map((w) => w.backend === "webgl" || (b.v.gpu !== null && !b.v.gpu.lost)); const quick = Boolean((window as unknown as { quickBench?: boolean }).quickBench), WARM = quick ? 2 : 25, COUNT = quick ? 2 : 50, EACH = quick ? 1 : 5;
  const show = (done: string): void => {
    const top = Math.max(1, ...rows.flat()); out.innerHTML = `<p>${done}</p><div class="scroll"><table><thead><tr><th>Milliseconds a frame</th>${SCENES.map((s) => `<th>${s.name}</th>`).join("")}</tr></thead><tbody>${WAYS.map((w, i) => `<tr><td class="name">${w.name}</td>${SCENES.map((_, j) => { const x = rows[i]![j]; return `<td>${x === undefined ? "" : `<b>${x.toFixed(1)}</b><i style="width:${(x / top) * 100}%"></i>`}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>`;
  };
  show("Loading the whole ring of tiles first…"); while (!b.town.idle) { b.town.stream(b.v.camera.position); await rest(50); }
  for (const [j, s] of SCENES.entries()) for (const [i, w] of WAYS.entries()) {
    if (!usable[i]) continue;
    show(`Testing ${s.name.toLowerCase()}: ${w.name.toLowerCase()}…`); b.setHour(s.hour); b.setMode(w.mode); b.setScale(w.scale); b.setBackend(w.backend); b.v.settings.upscaler = "fsr3"; for (const x of ["haze", "glow", "wet", "person"]) b.extra(x, w.film === true); b.v.settings.split = true; b.v.settings.shared = w.shared ?? true; b.v.settings.smart = w.rate === "smart"; b.v.settings.bounceRate = w.rate === "smart" ? 4 : (w.rate ?? 1); const clock = w.backend === "webgpu" ? b.v.gpu!.clock : null; if (clock) { clock.smooth = true; clock.ms.clear(); } await b.go(s.place); const yaw = b.controls.yaw; const times: number[] = [];
    let t = 0, js = 0;
    for (let f = 0; f < WARM + COUNT; f++) { b.controls.yaw = yaw + Math.sin(f * 0.05) * 0.25; if (f % EACH === 0) { await b.v.finish(); await rest(); t = performance.now(); } const j0 = performance.now(); b.tick(1 / 60); b.v.render(); if (f >= WARM) js += performance.now() - j0; if (f % EACH === EACH - 1) { await b.v.finish(); if (f >= WARM) times.push((performance.now() - t) / EACH); } }
    if (clock) { await rest(60); parts[i]![j] = new Map(clock.ms); }
    times.sort((x, y) => x - y); rows[i]![j] = times[times.length >> 1]!; work[i]![j] = js / COUNT; show("Working…"); await rest(20);
  }
  b.extra("haze", had.haze > 0); b.extra("glow", had.glow > 0); b.extra("wet", had.wet > 0); b.extra("person", had.person);
  const c = b.v.renderer.domElement, gl = b.v.renderer.getContext(), d = gl.getExtension("WEBGL_debug_renderer_info"), card = d ? String(gl.getParameter(d.UNMASKED_RENDERER_WEBGL)) : "unknown";
  show(`Done, at ${c.width}×${c.height}. Under 16.7 ms is 60 frames a second.`); const split = WAYS.flatMap((w, i) => { const all = [...new Set(parts[i]!.flatMap((m) => [...m.keys()]))]; return all.length ? ["", `${w.name}: ms on the card`, ...all.map((k) => [`  ${k}`, ...parts[i]!.map((m) => (m.get(k) ?? 0).toFixed(1))].join("\t"))] : []; });
  const text = [`Lighting test at ${c.width}x${c.height} on ${card}`, `WebGPU: ${b.v.gpu ? b.v.gpu.lost || b.v.gpu.gpu.name : "not offered"}`, ["ms per frame", ...SCENES.map((s) => s.name)].join("\t"), ...WAYS.map((w, i) => [w.name, ...(usable[i] ? rows[i]!.map((x) => x.toFixed(1)) : ["not tested"])].join("\t")), "", "Of which the processor: ms of page code a frame", ...WAYS.flatMap((w, i) => (usable[i] ? [[w.name, ...work[i]!.map((x) => x.toFixed(1))].join("\t")] : [])), ...split].join("\n");
  const copy = document.createElement("button"); copy.textContent = "Copy results"; copy.onclick = () => { navigator.clipboard.writeText(text).then(() => { copy.textContent = "Copied"; }, () => { const p = document.createElement("pre"); p.textContent = text; out.append(p); }); }; const shut = document.createElement("button"); shut.textContent = "Close"; shut.style.marginLeft = "6px"; shut.onclick = () => { out.hidden = true; }; out.append(copy, shut); (window as unknown as { benchText: string }).benchText = text;
}
