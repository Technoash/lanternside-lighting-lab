// Which lamps belong to one room, so that they come on and go off together, and whether daylight gets into it. A lamp
// carries one number (the red of its glow), which engine/time/schedule.ts reads: here that number is given anew, by the
// room, before anything is lit, so nothing changes as the town loads. The same numbers go to the tiles' loader
// (tile.worker.ts), so that a fitting glows when the light it gives is on.
import { lampOf } from "../engine/lighting/lamps.js";
import { corners, type Plans } from "./animals/indoors.js";
import type { LampSpec, Manifest } from "./types.js";
/** Below half: a room with no window to speak of. From half on: one that daylight gets into. See `lampLevel`. */ export const DAYLIT = 0.5;
/** A lamp's place, its kind and its new number, both as bytes. */ export type Relit = [x: number, y: number, z: number, kind: number, red: number];
interface Room { pts: [number, number][]; y0: number; y1: number; lot: number; use: string; name: string }
const byte = (v: number): number => Math.round(v * 255), /** 0 to 1, always the same for the same words. */ dealt = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822519); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
const within = (p: [number, number][], x: number, z: number): boolean => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [a, b] = p[i]!, [d, e] = p[j]!; if (b > z !== e > z && x < ((d - a) * (z - b)) / (e - b) + a) c = !c; } return c; };
const roomsOf = (plans: Plans): Room[] => plans.lots.flatMap((l, lot) => { const c = Math.cos(l.yaw), s = Math.sin(l.yaw); return l.spaces.map((r) => { const ring = corners(r.ring), pts: [number, number][] = []; for (let i = 0; i < ring.length; i += 2) pts.push([l.origin[0]! + ring[i]! * c + ring[i + 1]! * s, l.origin[2]! - ring[i]! * s + ring[i + 1]! * c]); return { pts, y0: l.origin[1]! + r.y0, y1: l.origin[1]! + r.y1, lot, use: r.use ?? "", name: r.name ?? "" }; }); });
/** The longest stretch of a room's walls with nothing of its building behind it, metres: where its windows can be. */
function open(r: Room, all: Room[]): number {
  const same = all.filter((o) => o !== r && o.lot === r.lot && o.use !== "none" && o.y0 < r.y0 + 1.5 && o.y1 > r.y0 + 1.5), n = r.pts.length, turn = r.pts.reduce((a, [x, z], i) => { const [u, w] = r.pts[(i + 1) % n]!; return a + x * w - u * z; }, 0) > 0 ? 1 : -1; let best = 0;
  for (let i = 0; i < n; i++) { const [a, b] = r.pts[i]!, [c, d] = r.pts[(i + 1) % n]!, l = Math.hypot(c - a, d - b); if (l < 0.8) continue; const nx = (turn * (d - b)) / l, nz = (-turn * (c - a)) / l; let run = 0; for (let t = 0.25; t < l; t += 0.25) { const x = a + ((c - a) * t) / l, z = b + ((d - b) * t) / l; run = same.some((o) => [0.35, 0.7, 1.2].some((far) => within(o.pts, x + nx * far, z + nz * far))) ? 0 : run + 0.25; best = Math.max(best, run); } } return best;
}
/** So long a stretch of outside wall is a room with a window; less is a hall with a front door. */ const WINDOW = 2.4;
/** The storeys of a building that only says where it stands, metres. */ const STOREY = 3.6;

/** Gives the lamps of rooms their numbers. `props`: the number for all of a prop's home lamps, by the prop's place in the manifest's list. */
export function byRoom(m: Pick<Manifest, "lamps" | "buildings" | "protos">, plans: Plans | null): { moved: Relit[]; props: Map<number, number> } {
  const moved: Relit[] = [], props = new Map<number, number>(), give = (l: LampSpec, red: number): void => { l.c[0] = red / 255; moved.push([l.at[0]!, l.at[1]!, l.at[2]!, byte(l.c[2]!), red]); }, rooms = plans ? roomsOf(plans) : [], lit = new Map<Room, number>();
  const stands = m.protos.flatMap((p, i) => (/lamp/.test(p.name) && p.near.meshes.some((q) => q.mat === "glow") ? p.at.map((at) => ({ i, at })) : []));
  for (const l of m.lamps) {
    const kind = lampOf(l.c[2]!), [x, y, z] = l.at as [number, number, number];
    if (kind === "down" || kind === "shade") {
      const r = rooms.find((o) => y > o.y0 - 0.3 && y < o.y1 + 0.6 && within(o.pts, x, z)); if (!r) continue; let red = lit.get(r); if (red === undefined) { const day = open(r, rooms) >= WINDOW, /* a flat goes to bed as one */ home = dealt(`${r.lot}:${r.y0.toFixed(1)}:${r.name.split(",")[0]}`); lit.set(r, (red = Math.min(day ? 255 : 127, Math.max(day ? 128 : 0, Math.round((day ? DAYLIT : 0) * 255 + home * 127))))); }
      /* A lamp that is a prop is the same shape wherever it stands, so all of that make go by one number. */ let near = -1, d = 0.8; if (kind === "shade") for (const s of stands) { const q = Math.hypot(s.at[0]! - x, s.at[2]! - z); if (q < d && Math.abs(s.at[1]! - y) < 3.2) { d = q; near = s.i; } } if (near >= 0) { let own = props.get(near); if (own === undefined) props.set(near, (own = 128 + Math.round(dealt(m.protos[near]!.name) * 127))); l.c[0] = own / 255; } else give(l, red);
    } else if (l.c[2]! >= 0.6 && l.c[2]! < 0.8 && l.c[0]! >= 0.25 /* those burn all night */) {
      const b = m.buildings.findIndex((o) => o.rect && x > o.rect[0]! - 0.2 && x < o.rect[1]! + 0.2 && z > o.rect[2]! - 0.2 && z < o.rect[3]! + 0.2); if (b < 0) continue; give(l, 64 + Math.round(dealt(`${b}:${Math.floor((y - m.buildings[b]!.baseY + 0.4) / STOREY)}`) * 190));
    }
  }
  return { moved, props };
}
/** In a tile's loader: every fitting's own glow gets the number of the lamp it is. */
export function relight(parts: { mat: string; vertices: Uint8Array }[], q: { min: number[]; size: number[] }, lamps: readonly Relit[]): void {
  const by = new Map<number, Relit[]>(); for (const l of lamps) { const k = by.get(l[3]); if (k) k.push(l); else by.set(l[3], [l]); }
  for (const p of parts) { if (p.mat !== "glow") continue; const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.byteLength >> 1); for (let v = 0; v * 16 < p.vertices.length; v++) { const list = by.get(p.vertices[v * 16 + 10]!); if (!list) continue; const x = q.min[0]! + (u[v * 8]! / 65535) * q.size[0]!, y = q.min[1]! + (u[v * 8 + 1]! / 65535) * q.size[1]!, z = q.min[2]! + (u[v * 8 + 2]! / 65535) * q.size[2]!; let best: Relit | null = null, d = 2.6; for (const l of list) { const e = (l[0] - x) ** 2 + (l[2] - z) ** 2 + 4 * (l[1] - y) ** 2; if (e < d) { d = e; best = l; } } if (best) p.vertices[v * 16 + 8] = best[4]; } }
}
/** A lamp's place, its kind as a byte and its hue's number. */ export type Hued = [x: number, y: number, z: number, kind: number, hue: number];
/** In a tile's loader: every fitting's glow is given the hue of the lamp it is, in its corners' spare fourth byte, and none where no lamp has one. */
export function paint(parts: { mat: string; vertices: Uint8Array }[], q: { min: number[]; size: number[] }, lamps: readonly Hued[]): void {
  const by = new Map<number, Hued[]>(); for (const l of lamps) { const k = by.get(l[3]); if (k) k.push(l); else by.set(l[3], [l]); }
  for (const p of parts) { if (p.mat !== "glow") continue; const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.byteLength >> 1); for (let v = 0; v * 16 < p.vertices.length; v++) { let hue = 0, d = 2.6; const list = by.get(p.vertices[v * 16 + 10]!); if (list) { const x = q.min[0]! + (u[v * 8]! / 65535) * q.size[0]!, y = q.min[1]! + (u[v * 8 + 1]! / 65535) * q.size[1]!, z = q.min[2]! + (u[v * 8 + 2]! / 65535) * q.size[2]!; for (const l of list) { const e = (l[0] - x) ** 2 + (l[2] - z) ** 2 + 4 * (l[1] - y) ** 2; if (e < d) { d = e; hue = l[4]; } } } p.vertices[v * 16 + 11] = hue; } }
}
/** The same for a prop, which is one shape wherever it stands. */
export function repaint(parts: { mat: string; vertices: Uint8Array }[], hue: number): void { for (const p of parts) if (p.mat === "glow") for (let o = 0; o < p.vertices.length; o += 16) p.vertices[o + 11] = hue; }
/** The same for a prop, whose home lamps all go by one number. */
export function reprop(parts: { mat: string; vertices: Uint8Array }[], red: number): void { for (const p of parts) if (p.mat === "glow") for (let o = 0; o < p.vertices.length; o += 16) { const k = lampOf(p.vertices[o + 10]! / 255); if (k === "shade" || k === "down") p.vertices[o + 8] = red; } }
