// What is worn under a top stays under it. Each top is hung over one pair of trousers and worn with others, and a fuller pair, a pocket or a belt loop stood through it.
import type { Piece } from "./piece.js";
const TALL = 0.02, WIDE = 0.1, ROUND = 64, BACK = 0.03, /** How far behind the cloth in front it is set, and how far below the hem it takes to come out again. */ GAP = 0.008, EASE = 0.035;
const isArm = (b: number): boolean => (b >= 6 && b <= 8) || (b >= 10 && b <= 12);
/** The lower piece, drawn in wherever it stands outside the upper one. Seen from a line up through the body: which way round, how high, how far out. */
export function under(low: Piece, top: Piece): Piece {
  const n = top.at.length / 3, turn = new Float32Array(n), out = new Float32Array(n), P = top.at, T = top.tris; let hem = 9; for (let i = 0; i < n; i++) { const x = P[i * 3]!, z = P[i * 3 + 2]! - BACK; turn[i] = Math.atan2(x, z); out[i] = Math.hypot(x, z); hem = Math.min(hem, P[i * 3 + 1]!); }
  const cells = new Map<number, number[]>(), ends = new Float32Array(ROUND).fill(9), at = (y: number, g: number): number => y * 1000 + g, slot = (g: number): number => Math.min(ROUND - 1, Math.floor(((g + Math.PI) / (2 * Math.PI)) * ROUND));
  for (let t = 0; t < T.length; t += 3) {
    const v = [T[t]!, T[t + 1]!, T[t + 2]!], y = v.map((i) => P[i * 3 + 1]!), g = v.map((i) => turn[i]!); if (Math.min(...y) > hem + 0.3 || Math.max(...g) - Math.min(...g) > 1 || v.some((i) => [0, 1, 2, 3].some((j) => isArm(top.bones[i * 4 + j]!) && top.weights[i * 4 + j]! > 60))) continue;
    for (let k = 0; k < 3; k++) ends[slot(g[k]!)] = Math.min(ends[slot(g[k]!)]!, y[k]!);
    for (let a = Math.floor(Math.min(...y) / TALL); a <= Math.floor(Math.max(...y) / TALL); a++) for (let b = Math.floor(Math.min(...g) / WIDE); b <= Math.floor(Math.max(...g) / WIDE); b++) { const k = at(a, b), l = cells.get(k); if (l) l.push(t); else cells.set(k, [t]); }
  }
  const reach = (y: number, g: number): number => { let far = 0; for (const t of cells.get(at(Math.floor(y / TALL), Math.floor(g / WIDE))) ?? []) {
    const a = T[t]!, b = T[t + 1]!, c = T[t + 2]!, ya = P[a * 3 + 1]!, yb = P[b * 3 + 1]!, yc = P[c * 3 + 1]!, ga = turn[a]!, gb = turn[b]!, gc = turn[c]!, d = (yb - yc) * (ga - gc) + (gc - gb) * (ya - yc), u = ((yb - yc) * (g - gc) + (gc - gb) * (y - yc)) / d, v = ((yc - ya) * (g - gc) + (ga - gc) * (y - yc)) / d;
    if (u >= -0.01 && v >= -0.01 && u + v <= 1.01) { const r = u * out[a]! + v * out[b]! + (1 - u - v) * out[c]!; if (!far || r < far) far = r; } } return far; };
  const next = low.at.slice(), tall = new Float32Array(ROUND).fill(-9); let moved = 0; for (let i = 0; i < next.length; i += 3) { const s = slot(Math.atan2(next[i]!, next[i + 2]! - BACK)); tall[s] = Math.max(tall[s]!, next[i + 1]!); }
  for (let i = 0; i < next.length; i += 3) { const x = next[i]!, y = next[i + 1]!, z = next[i + 2]! - BACK; if (y < hem - EASE || y > hem + 0.3) continue; const g = Math.atan2(x, z), end = ends[slot(g)]! + 0.006; if (end > 8 || y < end - EASE || tall[slot(g)]! < end /* skin between the two */) continue; const r = Math.hypot(x, z), far = reach(Math.max(y, end), g); if (!far || r <= far - GAP) continue; const k = 1 - ((r - far + GAP) / r) * Math.min(1, 1 - (end - y) / EASE); next[i] = x * k; next[i + 2] = BACK + z * k; moved++; }
  return moved ? { ...low, at: next } : low;
}
