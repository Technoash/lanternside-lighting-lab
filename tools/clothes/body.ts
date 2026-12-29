// The two bodies as something to cut and hang cloth on: every bit of skin any of the body files shows, as points that know
// which way is out and which bones carry them.
import fs from "node:fs";
import * as THREE from "three";
import type { BodyHead, File } from "../../src/town/person.js";
export type V = [number, number, number];
export function read(name: string): File<BodyHead> { const b = fs.readFileSync(`public/town/${name}.bin`), n = b.readUInt32LE(0), all = b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer; return { head: JSON.parse(b.subarray(4, 4 + n).toString()) as BodyHead, at: (kind, s, bytes) => new kind(all.slice(4 + n + s[0], 4 + n + s[0] + s[1] * bytes)) }; }
/** Points with a way out: a body, or a garment under the one being made. */
export interface Cloud { p: Float32Array; n: Float32Array; b: Uint8Array; w: Float32Array; /** Whose: 0 skin, 1 shoes, 2 cloth. */ kind: Uint8Array }
export const SKIN = { f: ["tank", "gym", "run", "maxi", "skirt", "dress"], m: ["gym", "linen", "shorts", "shirt", "tee"] } as const;
export interface Form { cloud: Cloud; S: V[]; parent: number[]; sex: "f" | "m"; file: File<BodyHead> }
export function form(sex: "f" | "m"): Form {
  const p: number[] = [], n: number[] = [], bb: number[] = [], ww: number[] = [], kind: number[] = [], seen = new Set<string>(), cell = new Set<string>(); let first: File<BodyHead> | null = null;
  const put = (x: number, y: number, z: number, q: number[], bones: number[], weights: number[], k: number, only: (x: number, y: number, z: number, arm: number) => boolean): void => { let s = 0; bones.forEach((b, j) => { if ((b >= 6 && b <= 8) || (b >= 10 && b <= 12)) s += weights[j]!; }); if (!only(x, y, z, s > 0.5 ? 1 : 0)) return; const key = `${Math.round(x * 220)},${Math.round(y * 220)},${Math.round(z * 220)}`; if (seen.has(key)) return; seen.add(key); p.push(x, y, z); n.push(...q); bb.push(...bones); ww.push(...weights); kind.push(k); };
  // Every corner, and places along each triangle where it is big, so that nothing thin slips between two points.
  const add = (f: File<BodyHead>, name: string, k: number, inward: number, only: (x: number, y: number, z: number, arm: number) => boolean): void => {
    const h = f.head, P = f.at(Float32Array as never, h.rest, 4) as Float32Array, N = new Int8Array((f.at(Uint32Array as never, [h.normal[0], h.normal[1] / 4], 4) as Uint32Array).buffer), B = f.at(Uint8Array as never, h.bones, 1) as Uint8Array, W = new Uint8Array((f.at(Uint32Array as never, [h.weights[0], h.weights[1] / 4], 4) as Uint32Array).buffer);
    for (const m of h.meshes) { if (m.name !== name) continue; const I = f.at(Uint32Array as never, m.index, 4) as Uint32Array; for (let t = 0; t < I.length; t += 3) { const v = [0, 1, 2].map((j) => I[t + j]! + m.first), at = v.map((i) => [P[i * 3]!, P[i * 3 + 1]!, P[i * 3 + 2]!]), nn = v.map((i) => { const l = Math.hypot(N[i * 4]!, N[i * 4 + 1]!, N[i * 4 + 2]!) || 1; return [N[i * 4]! / l, N[i * 4 + 1]! / l, N[i * 4 + 2]! / l]; }), long = Math.max(Math.hypot(at[0]![0]! - at[1]![0]!, at[0]![1]! - at[1]![1]!, at[0]![2]! - at[1]![2]!), Math.hypot(at[0]![0]! - at[2]![0]!, at[0]![1]! - at[2]![1]!, at[0]![2]! - at[2]![2]!), Math.hypot(at[2]![0]! - at[1]![0]!, at[2]![1]! - at[1]![1]!, at[2]![2]! - at[1]![2]!)), K = Math.max(1, Math.ceil(long / 0.006));
      for (let a = 0; a <= K; a++) for (let b = 0; a + b <= K; b++) { const u = [a / K, b / K, 1 - (a + b) / K], q = [0, 1, 2].map((e) => u[0]! * nn[0]![e]! + u[1]! * nn[1]![e]! + u[2]! * nn[2]![e]!), l = Math.hypot(...q) || 1, c = u.indexOf(Math.max(...u)), i = v[c]!; let s = 0; for (let j = 0; j < 4; j++) s += W[i * 4 + j]!; const o = q.map((x) => x / l); put(...([0, 1, 2].map((e) => u[0]! * at[0]![e]! + u[1]! * at[1]![e]! + u[2]! * at[2]![e]! - o[e]! * inward) as V), o, [0, 1, 2, 3].map((j) => B[i * 4 + j]!), [0, 1, 2, 3].map((j) => W[i * 4 + j]! / (s || 1)), k, only); } } }
  };
  const files = SKIN[sex].map((f) => read(`body-${sex}-${f}`)); first = files[files.length - 1]!; if (sex === "f") first = files[0]!;
  for (const f of files) add(f, "skin", 0, 0, () => true);
  const limb = (b: ArrayLike<number>, w: ArrayLike<number>, o: number): number => { let s = 0; for (let j = 0; j < 4; j++) if ((b[o + j]! >= 6 && b[o + j]! <= 8) || (b[o + j]! >= 10 && b[o + j]! <= 12)) s += w[o + j]!; return s > 0.5 ? 1 : 0; };
  for (let i = 0; i < p.length; i += 3) cell.add(`${limb(bb, ww, (i / 3) * 4)}:${Math.floor(p[i]! * 80)},${Math.floor(p[i + 1]! * 80)},${Math.floor(p[i + 2]! * 80)}`);
  // Where no file shows the skin, the closest-fitting clothes stand in for it, a little further in.
  const bare = (x: number, y: number, z: number, arm: number): boolean => { const a = Math.floor(x * 80), b = Math.floor(y * 80), c = Math.floor(z * 80); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) if (cell.has(`${arm}:${a + i},${b + j},${c + k}`)) return false; return true; };
  const of = (f: string): File<BodyHead> => files[(SKIN[sex] as readonly string[]).indexOf(f)]!;
  if (sex === "m") { add(of("tee"), "jeans", 0, 0.010, (x, y, z, a) => y > 0.12 && y < 1.02 && bare(x, y, z, a)); add(of("gym"), "top", 0, 0.007, (x, y, z, a) => y > 1.0 && bare(x, y, z, a)); }
  else { add(of("tank"), "jeans", 0, 0.005, (x, y, z, a) => y > 0.12 && y < 0.90 && bare(x, y, z, a)); add(of("tank"), "top", 0, 0.002, (x, y, z, a) => y > 0.88 && bare(x, y, z, a)); }
  const h = first.head; return { cloud: { p: Float32Array.from(p), n: Float32Array.from(n), b: Uint8Array.from(bb), w: Float32Array.from(ww), kind: Uint8Array.from(kind) }, S: h.skeleton.map((s) => s.at), parent: h.skeleton.map((s) => s.parent), sex, file: first };
}
export const join = (a: Cloud, b: Cloud): Cloud => { const f = (x: Float32Array, y: Float32Array): Float32Array => { const o = new Float32Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }, u = (x: Uint8Array, y: Uint8Array): Uint8Array => { const o = new Uint8Array(x.length + y.length); o.set(x); o.set(y, x.length); return o; }; return { p: f(a.p, b.p), n: f(a.n, b.n), b: u(a.b, b.b), w: f(a.w, b.w), kind: u(a.kind, b.kind) }; };
/** A pose: a turn for each bone against its parent, in radians about x, y, z. */
export type Turns = Record<number, V>;
export function matrices(f: Form, t: Turns): THREE.Matrix4[] { const M: THREE.Matrix4[] = []; f.S.forEach((s, i) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(t[i] ?? [0, 0, 0]))); m.premultiply(new THREE.Matrix4().makeTranslation(...s)).multiply(new THREE.Matrix4().makeTranslation(-s[0], -s[1], -s[2])); const q = f.parent[i]!; M[i] = q < 0 ? m : M[q]!.clone().multiply(m); }); return M; }
export function posed(c: Cloud, M: THREE.Matrix4[]): { p: Float32Array; n: Float32Array } {
  const p = new Float32Array(c.p.length), n = new Float32Array(c.n.length); for (let i = 0; i < c.p.length / 3; i++) { const x = c.p[i * 3]!, y = c.p[i * 3 + 1]!, z = c.p[i * 3 + 2]!, a = c.n[i * 3]!, b = c.n[i * 3 + 1]!, d = c.n[i * 3 + 2]!; for (let j = 0; j < 4; j++) { const w = c.w[i * 4 + j]!; if (!w) continue; const e = M[c.b[i * 4 + j]!]!.elements; for (let k = 0; k < 3; k++) { p[i * 3 + k]! += w * (e[k]! * x + e[4 + k]! * y + e[8 + k]! * z + e[12 + k]!); n[i * 3 + k]! += w * (e[k]! * a + e[4 + k]! * b + e[8 + k]! * d); } } } return { p, n };
}
