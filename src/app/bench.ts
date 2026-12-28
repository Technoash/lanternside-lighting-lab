// The picture as it is played, in five places, then again with one thing left out at a time: what a thing costs is what
// the frame saves without it. (The card's own timers can't say: Apple's runs parts side by side and books one's time to
// another.) Everything is timed twice, there and back, so a card that warms up or a machine that is busy shows itself.
import type { Viewer } from "../engine/viewer.js";
import type { Mode, Town } from "../town/town.js";
import type { Controls } from "./controls.js";
import { world } from "./worlds.js";
interface Bench { v: Viewer; town: Town; tick(dt: number): void; /** False if there is no such place. */ go(place: string): Promise<boolean>; setMode(m: Mode): void; setScale(s: number): void; /** How finely it was being drawn when the test was asked for. */ lines: number; setHour(h: number): void; setRate(r: "smart"): void; setUpscaler(u: string): void; setBackend(b: string): void; extra(name: string, on: boolean): void; controls: Controls }
const ALL = ["haze", "glow", "wet", "person", "grass", "camera", "crowd", "rain"];
const EVERY: { name: string; off?: string; lines?: number }[] = [{ name: "Everything on" }, { name: "Without wet roads", off: "wet" }, { name: "Without people and hair", off: "person" }, { name: "Without haze", off: "haze" }, { name: "Without grass", off: "grass" }, { name: "Without glow", off: "glow" }, { name: "Without passers-by", off: "crowd" }, { name: "Without rain", off: "rain" }, { name: "Everything on at 540p", lines: 540 }, { name: "Everything on at 1080p", lines: 1080 }];
const middle = (a: number[]): number => [...a].sort((x, y) => x - y)[a.length >> 1] ?? NaN;
export async function benchmark(b: Bench, out: HTMLElement): Promise<void> {
  if (!b.v.gpu || b.v.gpu.lost) { out.textContent = "This test needs WebGPU, which isn't running here."; return; }
  const rest = (ms = 0): Promise<void> => new Promise((r) => setTimeout(r, ms)), next = (): Promise<number> => new Promise((r) => requestAnimationFrame(r)), quick = Boolean((window as unknown as { quickBench?: boolean }).quickBench), WARM = quick ? 2 : 15, COUNT = quick ? 2 : 30, EACH = quick ? 1 : 5, PLAY = quick ? 3 : 90;
  const WAYS = quick ? EVERY.slice(0, 2) : EVERY, scenes = world().tests.map(([name, place, hour]) => ({ name, place, hour })), rounds: number[][][] = [0, 1].map(() => WAYS.map(() => [])), work: number[] = [], rate: number[] = [], worst: number[] = [], parts: Map<string, number>[] = []; let hidden = false; const looked = (): void => { hidden ||= document.hidden; }; document.addEventListener("visibilitychange", looked); looked();
  const took = (i: number, j: number): number => Math.min(...rounds.map((r) => r[i]![j] ?? Infinity)), cell = (x: number | undefined, top = 0): string => `<td>${x === undefined || !Number.isFinite(x) ? "" : `<b>${x.toFixed(1)}</b>${top ? `<i style="width:${(x / top) * 100}%"></i>` : ""}`}</td>`;
  const show = (done: string): void => {
    const top = Math.max(1, ...WAYS.flatMap((_, i) => scenes.map((__, j) => took(i, j))).filter(Number.isFinite)); out.innerHTML = `<p>${done}</p><div class="scroll"><table><thead><tr><th>Milliseconds a frame</th>${scenes.map((s) => `<th>${s.name}</th>`).join("")}</tr></thead><tbody>${WAYS.map((w, i) => `<tr><td class="name">${w.name}</td>${scenes.map((_, j) => cell(took(i, j), top)).join("")}</tr>`).join("")}<tr><td class="name">Frames a second, played</td>${scenes.map((_, j) => cell(rate[j])).join("")}</tr><tr><td class="name">Longest wait for a frame, ms</td>${scenes.map((_, j) => cell(worst[j])).join("")}</tr></tbody></table></div>`;
  };
  const set = (w: (typeof EVERY)[number]): void => { b.setScale(w.lines ?? b.lines); for (const x of ALL) b.extra(x, x !== w.off); };
  b.setMode("rays"); b.setBackend("webgpu"); b.setUpscaler("fsr3"); b.setRate("smart"); const clock = b.v.gpu.clock;
  for (let j = 0; j < scenes.length; j++) {
    const s = scenes[j]!; show(`Going to ${s.place}…`); b.setHour(s.hour); if (!(await b.go(s.place))) { scenes.splice(j--, 1); continue; } for (let k = 0; k < 400; k++) { b.town.stream(b.v.camera.position); await rest(25); if (b.town.idle) break; }
    const place = b.v.camera.position.clone(), yaw = b.controls.yaw, look = (f: number): void => { b.controls.yaw = yaw + Math.sin(f * 0.05) * 0.25; };
    for (const r of [0, 1]) for (const i of r ? WAYS.map((_, k) => WAYS.length - 1 - k) : WAYS.keys()) {
      show(`${s.name}: ${WAYS[i]!.name.toLowerCase()}, ${r ? "second" : "first"} time…`); set(WAYS[i]!); b.v.camera.position.copy(place); clock.smooth = true; clock.ms.clear(); const times: number[] = []; let t = 0, js = 0;
      for (let f = 0; f < WARM + COUNT; f++) { look(f); if (f % EACH === 0) { await b.v.finish(); await rest(); t = performance.now(); } const j0 = performance.now(); b.tick(1 / 60); b.v.render(); if (f >= WARM) js += performance.now() - j0; if (f % EACH === EACH - 1) { await b.v.finish(); if (f >= WARM) times.push((performance.now() - t) / EACH); } }
      rounds[r]![i]![j] = middle(times); if (!i) { work[j] = js / COUNT; await rest(60); parts[j] = new Map(clock.ms); }
    }
    // Then simply played, a frame each time the screen asks for one: how even it is, not only how quick. Timed as frames are finished, not as they are asked for.
    show(`${s.name}: playing it…`); set(WAYS[0]!); b.v.camera.position.copy(place); const done: number[] = [], due: Promise<void>[] = []; let was = await next();
    for (let f = 0; f < PLAY + 10; f++) { const now = await next(); look(f); b.tick(Math.min(0.05, (now - was) / 1000)); b.v.render(); was = now; due.push(Promise.resolve(b.v.finish()).then(() => { done.push(performance.now()); })); if (due.length > 2) await due.shift(); } await Promise.all(due);
    const gaps = done.slice(10).map((t, k) => t - done[k + 9]!);
    rate[j] = 1000 / (gaps.reduce((a, x) => a + x, 0) / gaps.length); worst[j] = Math.max(...gaps); b.controls.yaw = yaw;
  }
  document.removeEventListener("visibilitychange", looked);
  const apart = Math.max(...scenes.flatMap((_, j) => WAYS.map((__, i) => Math.abs(rounds[0]![i]![j]! - rounds[1]![i]![j]!) / took(i, j)))), c = b.v.renderer.domElement, n = b.v.renderSize;
  const steady = hidden ? "The page was hidden for part of this, so run it again." : apart > 0.15 ? `The two rounds differ by up to ${(apart * 100).toFixed(0)}%, so something else was using this computer. Close other things and run it again.` : `The two rounds agree within ${(apart * 100).toFixed(0)}%.`;
  show(`Done: drawn at ${n.x}×${n.y}, shown at ${c.width}×${c.height}. ${steady}`);
  const row = (name: string, f: (j: number) => number): string => [name, ...scenes.map((_, j) => { const x = f(j); return Number.isFinite(x) ? x.toFixed(1) : "-"; })].join("\t"), names = [...new Set(parts.flatMap((m) => [...m.keys()]))];
  const text = [`Speed test, ${world().name}, drawn at ${n.x}x${n.y}, shown at ${c.width}x${c.height}`, `Card: ${b.v.gpu.gpu.name}. ${steady}`, "", ["ms per frame", ...scenes.map((s) => s.name)].join("\t"), ...WAYS.map((w, i) => row(w.name, (j) => took(i, j))), "", "What each costs, ms", ...WAYS.flatMap((w, i) => (w.off ? [row(w.name.replace("Without ", ""), (j) => took(0, j) - took(i, j))] : [])), "", row("Frames a second, played", (j) => rate[j]!), row("Longest wait for a frame, ms", (j) => worst[j]!), row("Page code a frame, ms", (j) => work[j]!), "", "The card's own timers, everything on (parts overlap, so only roughly)", ...names.map((k) => row(`  ${k}`, (j) => parts[j]!.get(k) ?? 0))].join("\n");
  const copy = document.createElement("button"); copy.textContent = "Copy results"; copy.onclick = () => { navigator.clipboard.writeText(text).then(() => { copy.textContent = "Copied"; }, () => { const p = document.createElement("pre"); p.textContent = text; out.append(p); }); }; const shut = document.createElement("button"); shut.textContent = "Close"; shut.style.marginLeft = "6px"; shut.onclick = () => { out.hidden = true; }; out.append(copy, shut); (window as unknown as { benchText: string }).benchText = text;
}
