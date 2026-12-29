// The everyday clothes in the panel: whole looks by name first, then the colours of each piece of the one that is on.
import { fitFor, GARMENTS, LOOKS, type RGB } from "./looks.js";
const hex = (c: RGB): string => `rgb(${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)))).join(",")})`;
export function everyday(wire: (box: string, f: (value: string) => void) => void, press: (box: string, value: string) => void, say: (t: string) => void, put: (who: number, fit: string) => Promise<unknown>): void {
  for (const who of [0, 1]) {
    const mine = Object.entries(LOOKS).filter(([, l]) => (l.sex === "m" ? 1 : 0) === who); document.getElementById(`wear${who}`)!.insertAdjacentHTML("afterend", `<h2 data-icon="tee">Everyday</h2><div id="look${who}" class="tiles">${mine.map(([k, l]) => `<button value="${k}" data-icon="${l.icon}"><span>${l.name}</span></button>`).join("")}</div><div id="dye${who}"></div>`);
    let on = "", colours: number[] = []; const wear = (): void => void put(who, fitFor(on, colours)).catch((e: Error) => say(`That did not load: ${e.message}`)), dye = document.getElementById(`dye${who}`)!;
    const paint = (): void => { dye.innerHTML = on ? LOOKS[on]!.wears.map((w, i) => GARMENTS[w]!.as ? "" : `<p class="small">${GARMENTS[w]!.name}</p><div class="row">${GARMENTS[w]!.colours.map((c, j) => `<button value="${i}.${j}" aria-pressed="${colours[i] === j}"><i class="swatch" style="background:${hex(c.cloth)}"></i>${c.name}</button>`).join("")}</div>`).join("") : ""; };
    wire(`look${who}`, (v) => { on = v; colours = LOOKS[v]!.wears.map((_, i) => LOOKS[v]!.first?.[i] ?? 0); press(`look${who}`, v); paint(); wear(); }); wire(`dye${who}`, (v) => { const [i, j] = v.split(".").map(Number); colours[i!] = j!; paint(); wear(); });
  }
}
