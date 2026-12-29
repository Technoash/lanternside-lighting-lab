// Where somebody can sit in the street: each kind of bench is measured once from its own shape: how high its seat is, how far
// it goes along and across, and which side its back is on.
import type { Built, Part } from "./types.js";
/** In the bench's own frame: the middle of the seat, half its length and half its depth, the way along it and the way they face; `back` when it has one. */
export interface Seat { x: number; y: number; z: number; long: number; deep: number; /** The way a sitter looks, as an angle about up. */ face: number; back: boolean }
/** A place on one of them in the world: under whoever sits there, and the way they look; `mate` is the next place along. */
export interface Place { x: number; y: number; z: number; /** How high the seat is. */ high: number; face: number; back: boolean; taken: boolean; /** Looked at, and nobody can sit there. */ unfit?: boolean; mate: Place | null }
/** One bench set down: its places, as many as it has room for. */
export function placesOf(s: Seat, x: number, y: number, z: number, yaw: number, k: number): Place[] {
  const n = Math.max(1, Math.min(2, Math.floor((s.long * 2 * k) / 0.75))), c = Math.cos(yaw), q = Math.sin(yaw), out: Place[] = [], ax = Math.cos(s.face), az = -Math.sin(s.face);
  for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * Math.min(0.78, s.long), X = (s.x + ax * t) * k, Z = (s.z + az * t) * k; out.push({ x: x + X * c + Z * q, y, z: z - X * q + Z * c, high: s.y * k, face: s.face + yaw, back: s.back, taken: false, mate: null }); }
  if (n === 2) { out[0]!.mate = out[1]!; out[1]!.mate = out[0]!; } return out;
}
export function seatOf(parts: Part[], q: Built["quant"], scale: number): Seat | null {
  // What lies level and looks up, sorted by its height: the seat is most of it, somewhere between a low wall and a table.
  const bins = new Float32Array(80), tris: number[][] = [], a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]; let hx = 0, hz = 0, hn = 0;
  for (const p of parts) { const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.length >> 1), at = (v: number, o: number[]): void => { for (let k = 0; k < 3; k++) o[k] = (q.min[k]! + (u[v * 8 + k]! / 65535) * q.size[k]!) * scale; };
    for (let t = 0; t < p.index.length; t += 3) { at(p.index[t]!, a); at(p.index[t + 1]!, b); at(p.index[t + 2]!, c); const ux = b[0]! - a[0]!, uy = b[1]! - a[1]!, uz = b[2]! - a[2]!, vx = c[0]! - a[0]!, vy = c[1]! - a[1]!, vz = c[2]! - a[2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, area = Math.hypot(nx, ny, nz) / 2, y = (a[1]! + b[1]! + c[1]!) / 3, x = (a[0]! + b[0]! + c[0]!) / 3, z = (a[2]! + b[2]! + c[2]!) / 3; if (area < 1e-7) continue;
      if (Math.abs(ny) / (2 * area) > 0.86) { bins[Math.min(79, Math.max(0, Math.floor(y / 0.02)))]! += area; tris.push([x, y, z, area, Math.min(a[0]!, b[0]!, c[0]!), Math.max(a[0]!, b[0]!, c[0]!), Math.min(a[2]!, b[2]!, c[2]!), Math.max(a[2]!, b[2]!, c[2]!)]); } if (y > 0.62) { hx += x * area; hz += z * area; hn += area; } } }
  let best = 0, top = 0; for (let i = 17; i < 27; i++) { const n = bins[i]! + bins[i + 1]!; if (n >= best * 0.8 && n > 0.06) { best = Math.max(best, n); top = i + 1; } } if (!best) return null; let y = top * 0.02;
  let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (const t of tris) if (Math.abs(t[1]! - y) < 0.035) { x0 = Math.min(x0, t[4]!); x1 = Math.max(x1, t[5]!); z0 = Math.min(z0, t[6]!); z1 = Math.max(z1, t[7]!); }
  { let s = 0, n = 0; for (const t of tris) if (t[1]! > y - 0.02 && t[1]! < y + 0.02) { s += t[1]! * t[3]!; n += t[3]!; } if (n) y = s / n; }
  const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, along = w >= d, long = Math.max(w, d) / 2, deep = Math.min(w, d) / 2; if (deep < 0.13 || deep > 0.4 || long < 0.35) return null;
  const off = hn > 0.02 ? (along ? hz / hn - z : hx / hn - x) : 0, back = Math.abs(off) > deep * 0.45; return { x, y, z, long, deep, face: (along ? 0 : Math.PI / 2) + (off > 0 && back ? Math.PI : 0), back };
}
