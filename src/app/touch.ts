import { icon } from "./icons.js";
import type { Controls, Move } from "./controls.js";
import type { Near, What } from "./mounts.js";
/** Thumbs instead of keys: the left one steers wherever it lands, the right one looks (controls.ts), and a button or two sits under it. */
export function touch(controls: Controls, stage: HTMLElement): { show: (m: Move, near?: Near, what?: What, hovers?: boolean) => void; water: (on: boolean) => void } {
  const stick = document.getElementById("stick")!, nub = stick.querySelector("i")!, acts = document.getElementById("acts")!, R = 52; let id = -1, x0 = 0, y0 = 0;
  const let_go = (): void => { id = -1; controls.stick.x = controls.stick.y = 0; stick.className = ""; stick.style.left = stick.style.top = nub.style.transform = ""; };
  const pull = (e: PointerEvent): void => { let x = e.clientX - x0, y = e.clientY - y0; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } nub.style.transform = `translate(${x}px,${y}px)`; const k = Math.min(1, l / R), live = k < 0.16 ? 0 : 1; controls.stick.x = (x / R) * live; controls.stick.y = (-y / R) * live; stick.classList.toggle("fast", k > 0.92 && controls.mode !== "drive"); };
  // Before the picture hears of it, so a thumb that steers never also looks.
  stage.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse" || id >= 0 || e.clientX > innerWidth * 0.45) return; e.stopPropagation(); id = e.pointerId; x0 = e.clientX; y0 = e.clientY; stick.className = "held"; stick.style.left = `${x0}px`; stick.style.top = `${y0}px`; stage.setPointerCapture(id); pull(e); }, true);
  stage.addEventListener("pointermove", (e) => { if (e.pointerId !== id) return; e.stopPropagation(); pull(e); }, true);
  for (const t of ["pointerup", "pointercancel"] as const) stage.addEventListener(t, (e) => { if ((e as PointerEvent).pointerId !== id) return; e.stopPropagation(); let_go(); }, true);
  addEventListener("blur", let_go); document.addEventListener("contextmenu", (e) => { if (document.documentElement.classList.contains("touch")) e.preventDefault(); });
  const KEYS: Record<Move, [string, string, string][]> = { her: [["Space", "jump", "Jump"], ["KeyQ", "down", "Dive"]], him: [["Space", "jump", "Jump"], ["KeyQ", "down", "Dive"]], drive: [["Space", "brake", "Brake"]], air: [["KeyS", "down", "Less"], ["KeyW", "up", "More"]], fly: [["KeyQ", "down", "Down"], ["KeyE", "up", "Up"]], walk: [] };
  const BOAT: [string, string, string][] = [["KeyE", "boat", "Out"]];
  // Diving is offered to swimmers only.
  let on = false, foot = false; /** Keys a button here is holding down. Whatever a keyboard holds is not ours to let go of. */ const ours = new Set<string>(), drop = (k: string): void => { if (ours.delete(k)) controls.keys.delete(k); }; const dive = (): void => { const b = acts.querySelector<HTMLElement>("[value=KeyQ]"); if (b) b.hidden = foot && !on; };
  /** The drone's: its stick already moves it. */ const HOVER: [string, string, string][] = [["KeyQ", "down", "Down"], ["Space", "up", "Up"]];
  const RIDE: [string, string, string][] = [["Space", "brake", "Brake"], ["KeyB", "bell", "Bell"], ["KeyE", "bike", "Off"]];
  return { water: (w) => { if (w === on) return; on = w; if (!on && foot) drop("KeyQ"); dive(); }, show: (m, near = "", what = "bike", hovers = false) => { foot = m === "her" || m === "him"; for (const k of [...ours]) drop(k); acts.innerHTML = (near === "ride" ? (what === "boat" ? BOAT : RIDE) : near ? [...KEYS[m], what === "boat" ? (["KeyE", "boat", "Boat"] as const) : (["KeyE", "bike", "Bicycle"] as const)] : hovers ? HOVER : KEYS[m]).map(([k, i, t]) => `<button value="${k}">${icon(i)}<span>${t}</span></button>`).join(""); for (const b of acts.querySelectorAll("button")) { const up = (): void => { drop(b.value); b.classList.remove("held"); }; b.addEventListener("pointerdown", (e) => { e.preventDefault(); ours.add(b.value); controls.keys.add(b.value); b.classList.add("held"); }); for (const t of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(t, up); } dive(); } };
}
