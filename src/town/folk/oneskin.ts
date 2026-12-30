import { MeshoptSimplifier } from "meshoptimizer"; import type { BodyHead, File } from "../person.js";
/** A body's bare skin comes as two sheets, the face and the rest, with their edges in the same place. Thinned each by itself they part there, and the dark inside of the hair
 *  shows through as specks round the eyes and nose. This is the two as one sheet: which point of the body each corner is, its paint, and the triangles, those of no size left out. */
export function oneSkin(f: File<BodyHead>, paint: File<BodyHead> = f, take: (a: number, b: number, c: number) => boolean = () => true): { from: number[]; tint: number[]; index: number[] } {
  const P = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, same = new Map<string, number>(), from: number[] = [], tint: number[] = [], index: number[] = [];
  for (const m of f.head.meshes) { if (m.group || (m.name !== "face" && m.name !== "skin")) continue; const I = f.at(Uint32Array as never, m.index, 4) as Uint32Array, T = paint.at(Uint8Array as never, m.tint, 1) as Uint8Array, one = new Int32Array(m.count).fill(-1);
    const id = (v: number): number => { if (one[v]! >= 0) return one[v]!; const i = v + m.first, at = [0, 1, 2].map((c) => Math.round(P[i * 3 + c]! * 2e4)).join(); let k = same.get(at); if (k === undefined) { same.set(at, (k = from.length)); from.push(i); tint.push(T[v * 4]!, T[v * 4 + 1]!, T[v * 4 + 2]!); } return (one[v] = k); };
    for (let t = 0; t < I.length; t += 3) { if (!take(I[t]! + m.first, I[t + 1]! + m.first, I[t + 2]! + m.first)) continue; const a = id(I[t]!), b = id(I[t + 1]!), c = id(I[t + 2]!); if (a !== b && b !== c && c !== a) index.push(a, b, c); } }
  return { from, tint, index };
}
/** The same with few triangles, `head` of them above the neck and `all` together. One part is thinned while the other holds still: in one go the hands would take what the mouth needs. Only the triangles to `take`.
 *  The paint counts as well as the shape, or the corners of the lips go where it suits the triangles. */
export function thinSkin(f: File<BodyHead>, head: number, all: number, take?: (a: number, b: number, c: number) => boolean): { from: number[]; tint: number[]; index: number[] } {
  const s = oneSkin(f, f, take), n = s.from.length, B = f.at(Uint8Array as never, f.head.bones, 1) as Uint8Array, W = f.at(Uint8Array as never, f.head.weights, 1) as Uint8Array, P = f.at(Float32Array as never, f.head.rest, 4) as Float32Array, N = f.at(Int8Array as never, f.head.normal, 1) as Int8Array, up = new Uint8Array(n), down = new Uint8Array(n), pos = new Float32Array(n * 3), more = new Float32Array(n * 6);
  s.from.forEach((i, v) => { let on = 0; for (let k = 0; k < 4; k++) if (B[i * 4 + k] === 4) on += W[i * 4 + k]!; up[v] = on > 127 ? 1 : 0; down[v] = 1 - up[v]!; for (let c = 0; c < 3; c++) { pos[v * 3 + c] = P[i * 3 + c]!; more[v * 6 + c] = s.tint[v * 3 + c]! / 255; more[v * 6 + 3 + c] = N[i * 4 + c]! / 127; } });
  let body = 0; for (let t = 0; t < s.index.length; t += 3) if (!(up[s.index[t]!] && up[s.index[t + 1]!] && up[s.index[t + 2]!])) body++;
  const [part] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(s.index), pos, 3, more, 6, [0.8, 0.8, 0.8, 0.25, 0.25, 0.25], down, Math.min(s.index.length, (body + head) * 3), 0.05, []), [thin] = MeshoptSimplifier.simplifyWithAttributes(part, pos, 3, more, 6, [0, 0, 0, 0, 0, 0], up, Math.min(part.length, all * 3), 0.05, []);
  const at = new Map<number, number>(), out = { from: [] as number[], tint: [] as number[], index: [] as number[] }; for (const v of thin) { let k = at.get(v); if (k === undefined) { at.set(v, (k = out.from.length)); out.from.push(s.from[v]!); out.tint.push(s.tint[v * 3]!, s.tint[v * 3 + 1]!, s.tint[v * 3 + 2]!); } out.index.push(k); } return out;
}
