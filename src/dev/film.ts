// Films of the game: it goes on by even steps, and each picture is drawn to the end before the next, so a slow machine gives the same smooth film as a fast one, only later.
import { undrawn } from "./host.js"; import { LabError } from "./list.js"; import type { Lab } from "./open.js"; import type { Viewer } from "../engine/viewer.js";
export interface FilmWay { /** Such as 1280x720. */ size?: string; fps?: number; name?: string; /** Values printed into the picture, by name. */ with?: string[]; /** How many stills in the one picture beside it. */ sheet?: number }
export interface Filmed { files: string[]; frames: number; seconds: number }
/** Where the pictures go. */ export interface Reel { frame(jpg: Blob): Promise<void>; end(): Promise<Filmed>; drop(): void }
export const RATES = [24, 25, 30, 50, 60]; const SIZES = [360, 540, 720, 900, 1080];
/** What is in the picture now, with whatever is to be drawn over it. */
export async function photo(v: Viewer, type: "image/png" | "image/jpeg", over?: (c: OffscreenCanvasRenderingContext2D, w: number, h: number) => void): Promise<Blob> {
  const how = { type, ...(type === "image/jpeg" && { quality: 0.95 }) }; let c: OffscreenCanvas, g: OffscreenCanvasRenderingContext2D;
  if (v.onGpu && v.gpu) { const k = await v.gpu.snapshot(); c = new OffscreenCanvas(k.width, k.height); g = c.getContext("2d")!; g.putImageData(new ImageData(new Uint8ClampedArray(k.data.buffer as ArrayBuffer), k.width, k.height), 0, 0); }
  else { v.render(); const e = v.renderer.domElement; c = new OffscreenCanvas(e.width, e.height); g = c.getContext("2d")!; g.drawImage(e, 0, 0); } over?.(g, c.width, c.height); return c.convertToBlob(how);
}
/** How long a step is, and how many make a picture: even, and never longer than a sixtieth. */
export const stepsOf = (fps: number): { fps: number; each: number } => { const each = Math.max(1, Math.ceil(60 / fps - 0.01)); return { fps: fps * each, each }; };
export const sizeOf = (s: string): [number, number] => { const m = /^(\d{2,4})x(\d{2,4})$/.exec(s); if (!m || Number(m[1]) % 2 || Number(m[2]) % 2) throw new LabError("wrong_value", `${s} isn't a size: say two even numbers, such as 1280x720`); return [Number(m[1]), Number(m[2])]; };
export class Filmer {
  /** Which run is being filmed now. */ on: string | null = null; frames = 0;
  constructor(private readonly lab: Lab) {}
  /** Film until something is over, or for so many seconds of the game. */
  async film(run: string, way: FilmWay, until: { seconds?: number; over?: () => boolean }): Promise<Filmed> {
    const { lab } = this, { clock, game, list } = lab, v = game.v; if (undrawn) throw new LabError("not_drawn", "nothing is drawn in this game, so there is no film: film from the menu, or start a game that draws"); if (!lab.outside.film) throw new LabError("no_server", "a film needs the lab's own server: start the lab with npm run dev, or with the lab command"); if (this.on) throw new LabError("not_now", "something is being filmed already");
    const fps = way.fps ?? 30, [width, height] = sizeOf(way.size ?? "1280x720"); if (!RATES.includes(fps)) throw new LabError("wrong_value", `a film has ${RATES.join(", ")} pictures a second, not ${fps}`); const shown = (way.with ?? []).map((p) => list.find(p)), reel = await lab.outside.film(run, { name: way.name ?? "film", fps, width, height, sheet: way.sheet ?? 12 }); this.on = run; this.frames = 0;
    // The lab's own frames stop meanwhile: every picture is asked for here.
    const page = (window as unknown as { proto?: { pause(on: boolean): void } }).proto, was = { fps: clock.fps, uneven: clock.uneven, held: clock.paused, size: String(list.find("picture.size").read()) }, s = stepsOf(fps), draw = async (): Promise<void> => { v.render(); await v.finish(); };
    try {
      page?.pause(true); clock.fps = s.fps; clock.uneven = 0; const fine = SIZES.find((n) => n >= height) ?? 1080; game.setScale(fine); v.reset(); for (let i = 0; i < 40; i++) await draw(); const end = until.seconds === undefined ? Infinity : Math.round(until.seconds * fps);
      while (this.frames < end && !until.over?.()) { const r = await clock.run({ steps: s.each }); await draw(); const jpg = await photo(v, "image/jpeg", shown.length ? (g, w, h) => { const px = Math.max(12, Math.round(h / 36)); g.font = `600 ${px}px Barlow, system-ui, sans-serif`; const lines = shown.map((x) => { const y = list.said(x.read()), u = x.shape.unit; return `${x.path}  ${typeof y === "number" ? (Math.abs(y) < 10 ? y.toFixed(2) : y.toFixed(1)) : typeof y === "object" ? JSON.stringify(y) : String(y)}${u ? ` ${u}` : ""}`; }), wide = Math.max(...lines.map((l) => g.measureText(l).width)); g.fillStyle = "#0009"; g.fillRect(px, h - px - lines.length * px * 1.4 - px * 0.6, wide + px, lines.length * px * 1.4 + px * 0.6); g.fillStyle = "#fff"; lines.forEach((l, i) => g.fillText(l, px * 1.5, h - px * 1.5 - (lines.length - 1 - i) * px * 1.4)); void w; } : undefined); await reel.frame(jpg); this.frames++; if (r.stopped) break; }
      return await reel.end();
    } catch (e) { reel.drop(); throw e; } finally { this.on = null; clock.fps = was.fps; clock.uneven = was.uneven; game.setScale(Number(was.size)); clock.paused = was.held; page?.pause(false); }
  }
}
