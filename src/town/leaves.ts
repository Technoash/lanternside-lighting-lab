// Crowns. The map gives a tree as a few closed lumps with now and then some sprigs laid on. Here each lump is worked into
// what it stands for: sprays of leaves on it and a little out from it, and the lump itself drawn in to a dark heart. It is
// done as a tile is unpacked, before the rays' structure is built, so what is drawn and what a ray meets are the same leaves.
import type { Quant } from "../engine/rays/format.js";
import type { Part } from "./types.js";
const STRIDE = 16, LUMP = "furniture.foliage", LEAF = "furniture.leaves", FROND = "furniture.frond", /** Of a lump itself (materials.ts). */ COLOUR = [0.2, 0.27, 0.1] as const;
type V3 = [number, number, number];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], along = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V3): number => Math.hypot(...a), unit = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
/** A direction as a corner keeps it, in two numbers. */
function packed(n: V3): [number, number] { const l = Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]); let [x, y] = [n[0] / l, n[1] / l]; if (n[2] < 0) [x, y] = [(1 - Math.abs(y)) * (x >= 0 ? 1 : -1), (1 - Math.abs(x)) * (y >= 0 ? 1 : -1)]; return [Math.round(x * 127), Math.round(y * 127)]; }
/** The same numbers for the same lump on every visit. */
function dice(at: V3): () => number { let a = (Math.round(at[0] * 97) * 73856093) ^ (Math.round(at[1] * 97) * 19349663) ^ (Math.round(at[2] * 97) * 83492791); return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
interface Lump { tris: number[]; verts: Set<number>; lo: V3; hi: V3; mid: V3; area: number; colour: V3 }
/** Rays are given one card in so many, so much bigger and with fewer holes (light.wgsl.ts): as much shade from a fifth of the shapes. */
const ONE_IN = 5, BIGGER = 1.7;
interface Card { at: V3; x: V3; y: V3; heart: V3; face: V3; tint: V3; cell: number }

/** Move every part's points into a bigger box. */
export function regrow(parts: Part[], from: Quant, min: number[], size: number[]): void { for (const p of parts) { const u = new Uint16Array(p.vertices.buffer); for (let v = 0; v < u.length; v += 8) for (let k = 0; k < 3; k++) u[v + k] = Math.min(65535, Math.max(0, Math.round(((from.min[k]! + (u[v + k]! / 65535) * from.size[k]! - min[k]!) / size[k]!) * 65535))); } }

/** Every closed lump of a part on its own: triangles that share corners. */
function lumpsOf(p: Part, at: (p: Part, v: number) => V3): Lump[] {
  const u = new Uint16Array(p.vertices.buffer), ids = new Map<string, number>(), up: number[] = [], root = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]!]!; return a; }, id = Array.from({ length: u.length / 8 }, (_, v) => { const k = `${u[v * 8]! >> 1},${u[v * 8 + 1]! >> 1},${u[v * 8 + 2]! >> 1}`; let i = ids.get(k); if (i === undefined) { ids.set(k, (i = up.length)); up.push(i); } return i; }), out = new Map<number, Lump>();
  for (let t = 0; t < p.index.length; t += 3) { const a = root(id[p.index[t]!]!); up[root(id[p.index[t + 1]!]!)] = a; up[root(id[p.index[t + 2]!]!)] = a; }
  for (let t = 0; t < p.index.length; t += 3) {
    const r = root(id[p.index[t]!]!); let l = out.get(r); if (!l) out.set(r, (l = { tris: [], verts: new Set(), lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], mid: [0, 0, 0], area: 0, colour: [0, 0, 0] }));
    l.tris.push(t); const q = [0, 1, 2].map((k) => at(p, p.index[t + k]!)) as [V3, V3, V3], a = len(cross(sub(q[1], q[0]), sub(q[2], q[0]))) / 2; l.area += a;
    q.forEach((c, k) => { const v = p.index[t + k]!; l!.verts.add(v); for (let i = 0; i < 3; i++) { l!.lo[i] = Math.min(l!.lo[i]!, c[i]!); l!.hi[i] = Math.max(l!.hi[i]!, c[i]!); l!.mid[i]! += (c[i]! * a) / 3; l!.colour[i]! += (((p.vertices[v * STRIDE + 8 + i]! / 255) ** 2) * a) / 3; } });
  }
  for (const l of out.values()) for (let i = 0; i < 3; i++) { l.mid[i]! /= l.area || 1; l.colour[i]! /= l.area || 1; } return [...out.values()];
}

/** A palm's leaf comes as a rib in four lengths with a flat sheet down each side, and from below, or in a car's glass, those are black spikes. Here each
 *  sheet is cut into the narrow leaflets it stands for, which hang a little and lean to the tip; the camera and the rays have the same ones. What is not
 *  built that way (ferns, blades of grass, a palm's dead skirt) is left alone. */
const LEAFLETS = 13 /* a side, to each length of the rib */, REACH = 0.62 /* how much of a length one leans on by */;
export function feathered(parts: Part[], quant: Quant): void {
  for (const p of parts) {
    if (p.mat !== FROND) continue; const u = new Uint16Array(p.vertices.buffer, p.vertices.byteOffset, p.vertices.length >> 1), I = p.index, at = (v: number): V3 => [0, 1, 2].map((k) => quant.min[k]! + (u[v * 8 + k]! / 65535) * quant.size[k]!) as V3, near = (a: V3, b: V3): boolean => len(sub(a, b)) < 0.012;
    // Four triangles are one length of it: two sheets of four corners, and the two corners both have are the rib.
    interface One { a: V3; b: V3; l: [V3, V3]; r: [V3, V3]; v: number } const sheet = (t: number): number[] | null => { const [a, b, c, d] = [I[t]!, I[t + 1]!, I[t + 2]!, I[t + 5]!]; return I[t + 3] === a && I[t + 4] === c ? [a, b, c, d] : null; }, turned = (o: One): One => ({ ...o, a: o.b, b: o.a, l: [o.l[1], o.l[0]], r: [o.r[1], o.r[0]] });
    const one = (t: number): One | null => { if (t + 12 > I.length) return null; const p1 = sheet(t), p2 = sheet(t + 6); if (!p1 || !p2) return null; const A = p1.map(at), B = p2.map(at); for (let i = 0; i < 4; i++) { const i2 = (i + 1) % 4; for (let k = 0; k < 4; k++) for (const s of [1, 3]) { const k2 = (k + s) % 4; if (near(A[i]!, B[k]!) && near(A[i2]!, B[k2]!) && len(sub(A[i]!, A[i2]!)) > 0.12) return { a: A[i]!, b: A[i2]!, l: [A[(i + 3) % 4]!, A[(i + 2) % 4]!], r: [B[(k + 4 - s) % 4]!, B[(k2 + s) % 4]!], v: p1[i]! }; } } return null; };
    const kept: number[] = [], quads: { q: [V3, V3, V3, V3]; v: number; light: number }[] = []; for (let t = 0; t < I.length; ) {
      const run: One[] = []; for (let s = one(t); s; s = one(t + run.length * 12)) { const e = run[run.length - 1]; if (e) { if (near(e.b, s.b)) s = turned(s); if (!near(e.b, s.a)) { if (run.length > 1) break; if (near(e.a, s.b)) s = turned(s); if (!near(e.a, s.a)) break; run[0] = turned(e); } } run.push(s); }
      if (run.length < 3) { for (let k = 0; k < 3; k++) kept.push(I[t + k]!); t += 3; continue; } t += run.length * 12;
      const n = run.length, on = (s: number, w: (q: (typeof run)[0]) => [V3, V3]): V3 => { const i = Math.min(n - 1, Math.floor(s)), [a, b] = w(run[i]!); return along(a, sub(b, a), Math.min(1, s - i)); }, rib = (s: number): V3 => on(s, (q) => [q.a, q.b]), rnd = dice(run[0]!.a);
      for (const side of ["l", "r"] as const) for (let i = 0; i < n * LEAFLETS; i++) {
        const s = (i + 0.5) / LEAFLETS, half = 0.46 / LEAFLETS, foot0 = rib(s - half), foot1 = rib(Math.min(n, s + half)), out = Math.min(n, s + REACH * (0.8 + 0.4 * rnd())), edge = on(Math.min(n - 0.02, out), (q) => q[side]), mid = rib(s), tip = along(mid, sub(edge, mid), 0.94 + 0.1 * rnd()); tip[1] -= len(sub(tip, mid)) * (0.10 + 0.10 * rnd());
        // Widest a third of the way out, then to a point.
        const way = sub(tip, mid), run_ = unit(sub(foot1, foot0)), wide = len(sub(foot1, foot0)) * 0.62, belly = along(mid, way, 0.42); belly[1] += len(way) * 0.03; quads.push({ q: [foot0, along(belly, run_, wide), tip, along(belly, run_, -wide)], v: run[Math.min(n - 1, Math.floor(s))]!.v, light: 0.86 + 0.26 * rnd() });
      }
      // The rib itself, which was the fold between the sheets.
      for (let i = 0; i < n * 2; i++) { const a = rib(i / 2), b = rib((i + 1) / 2), side = unit(cross(sub(b, a), [0, 1, 0])), w = (k: number): number => 0.016 * (1 - (0.8 * k) / (n * 2)); quads.push({ q: [along(a, side, -w(i)), along(a, side, w(i)), along(b, side, w(i + 1)), along(b, side, -w(i + 1))], v: run[Math.floor(i / 2)]!.v, light: 1.25 }); }
    }
    if (!quads.length) continue; const old = p.vertices.length / STRIDE, vertices = new Uint8Array((old + quads.length * 4) * STRIDE), dv = new DataView(vertices.buffer), index = new Uint32Array(kept.length + quads.length * 6); vertices.set(p.vertices); index.set(kept);
    quads.forEach(({ q, v, light }, i) => { let N = unit(cross(sub(q[1], q[0]), sub(q[3], q[0]))); if (N[1] < 0) N = N.map((x) => -x) as V3; const [nx, ny] = packed(N); q.forEach((c, k) => { const o = (old + i * 4 + k) * STRIDE; vertices.copyWithin(o, v * STRIDE, (v + 1) * STRIDE); for (let j = 0; j < 3; j++) { dv.setUint16(o + j * 2, Math.min(65535, Math.max(0, Math.round(((c[j]! - quant.min[j]!) / quant.size[j]!) * 65535))), true); vertices[o + 8 + j] = Math.min(255, vertices[o + 8 + j]! * Math.sqrt(light)); } dv.setInt8(o + 6, nx); dv.setInt8(o + 7, ny); }); const o = old + i * 4; index.set([o, o + 1, o + 2, o, o + 2, o + 3], kept.length + i * 6); });
    p.vertices = vertices; p.index = index;
  }
}
/** Leaves for every lump that is a crown, a bush or a potted plant. `far`: fewer and bigger, for the shape a tree is drawn with a long way off. Ivy and window boxes are too thin to be one. */
export function leafOut(parts: Part[], quant: Quant, far: boolean): Quant {
  const at = (p: Part, v: number): V3 => { const u = new Uint16Array(p.vertices.buffer, v * STRIDE, 3); return [0, 1, 2].map((k) => quant.min[k]! + (u[k]! / 65535) * quant.size[k]!) as V3; }, cards = new Map<string, Card[]>();
  // The map's own sprigs: where they lie thick, a lump has leaves enough; and they say what colour this tree's are.
  const own: { at: V3; area: number; colour: V3 }[] = []; for (const p of parts) if (p.mat === LEAF) for (let t = 0; t < p.index.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => at(p, p.index[t + k]!)) as [V3, V3, V3], o = p.index[t]! * STRIDE + 8; own.push({ at: [0, 1, 2].map((k) => (a[k]! + b[k]! + c[k]!) / 3) as V3, area: len(cross(sub(b, a), sub(c, a))) / 2, colour: [0, 1, 2].map((k) => (p.vertices[o + k]! / 255) ** 2) as V3 }); }
  for (const p of parts) {
    if (p.mat !== LUMP) continue; const u = new Uint16Array(p.vertices.buffer), list: Card[] = [];
    for (const l of lumpsOf(p, at)) {
      const size = sub(l.hi, l.lo), most = Math.max(...size), half = (size[0] + size[1] + size[2]) / 6; if (l.tris.length < 8 || Math.min(...size) < most * 0.24 || most < 0.16) continue; const rnd = dice(l.mid), ball = (): V3 => { for (;;) { const v: V3 = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1], d = len(v); if (d < 1 && d > 0.05) return unit(v); } };
      // Every sprig of the map's that is on this lump or a little outside it.
      let laid = 0, n = 0; const hue: V3 = [0, 0, 0]; for (const o of own) { let off = 0; for (let k = 0; k < 3; k++) off = Math.max(off, (Math.abs(o.at[k]! - (l.lo[k]! + l.hi[k]!) / 2) * 2) / size[k]!); if (off > 3) continue; if (off < 1.5) laid += o.area; if (off > 1.5 && half < 0.35) continue; /* A bush's colour is its own, a bough's is its tree's. */ n++; for (let k = 0; k < 3; k++) hue[k]! += o.colour[k]!; }
      // A fir's tier is a cone: broad at its foot, a point on top.
      let foot = 0, tip = 0; for (const v of l.verts) { const q = at(p, v), h = (q[1] - l.lo[1]) / size[1], r = Math.hypot(q[0] - (l.lo[0] + l.hi[0]) / 2, q[2] - (l.lo[2] + l.hi[2]) / 2) / most; if (h < 0.12) foot = Math.max(foot, r); if (h > 0.88) tip = Math.max(tip, r); } const fir = foot > 0.4 && tip < 0.12;
      const tone = (n > 3 ? hue.map((h) => h / n) : l.colour.map((c, k) => c * COLOUR[k]! * [2.1, 1.35, 2.1][k]!)) as V3, bare = laid < l.area * 1.6;
      if (bare) {
        const s = Math.min(1.1, Math.max(0.2, half * 0.85)) * (far ? 1.4 : 1), many = Math.min(400, Math.max(8, Math.round((l.area * (far ? 1.7 : fir ? 3.2 : half < 0.35 ? 5 : 3.4)) / (s * s)))), base = tone;
        const ends: number[] = []; let sum = 0; for (const t of l.tris) { const [a, b, c] = [0, 1, 2].map((k) => at(p, p.index[t + k]!)) as [V3, V3, V3], N = cross(sub(b, a), sub(c, a)); sum += (len(N) / 2) * (fir && unit(N)[1] < -0.6 ? 0.25 : 1); ends.push(sum); }
        for (let i = 0, j = 0; i < many; i++) {
          const w = ((i + rnd()) / many) * sum; while (ends[j]! < w && j < ends.length - 1) j++; const [a, b, c] = [0, 1, 2].map((k) => at(p, p.index[l.tris[j]! + k]!)) as [V3, V3, V3]; let e = rnd(), f = rnd(); if (e + f > 1) { e = 1 - e; f = 1 - f; }
          const on = along(along(a, sub(b, a), e), sub(c, a), f), flat = unit(cross(sub(b, a), sub(c, a))), out = unit(along(unit(sub(on, l.mid)), flat, 0.6)), deep = rnd() ** 1.6, face = unit(along(ball(), out, fir ? 1.1 : 0.55));
          // Leaves on a fir lie down its slope; on anything else they lie anyhow.
          const run: V3 = fir ? unit([on[0] - l.mid[0], -0.75 * Math.hypot(on[0] - l.mid[0], on[2] - l.mid[2]) - 0.1, on[2] - l.mid[2]]) : ball(), x = unit(cross(face, cross(run, face))), y = cross(face, x), big = s * (0.78 + 0.44 * rnd()), light = (0.62 + 0.38 * (1 - deep)) * (0.84 + 0.32 * rnd());
          list.push({ at: along(l.mid, sub(on, l.mid), 1.06 - 0.42 * deep), x: x.map((v) => v * big * (fir ? 0.72 : 0.5)) as V3, y: y.map((v) => v * big * (fir ? 0.42 : 0.5)) as V3, heart: l.mid, face: out, tint: base.map((v, k) => v * light * (1 + (rnd() - 0.5) * [0.14, 0.08, 0.16][k]!)) as V3, cell: Math.floor(rnd() * 4) });
        }
      }
      // What is left of the lump, dark and in its leaves' own colour, keeps light and the eye from passing straight through the middle.
      const keep = half < 0.35 ? 0.66 : bare ? 0.5 : 0.22; for (const v of l.verts) { const q = along(l.mid, sub(at(p, v), l.mid), keep); for (let k = 0; k < 3; k++) { u[v * 8 + k] = Math.round(((q[k]! - quant.min[k]!) / quant.size[k]!) * 65535); p.vertices[v * STRIDE + 8 + k] = 255 * Math.sqrt(Math.min(1, (tone[k]! * 0.5) / COLOUR[k]!)); } }
    }
    if (list.length) cards.set(p.layer, [...(cards.get(p.layer) ?? []), ...list]);
  }
  if (!cards.size) return quant; const min = [...quant.min], max = quant.min.map((v, k) => v + quant.size[k]!);
  for (const list of cards.values()) for (const c of list) for (let k = 0; k < 3; k++) { const r = (Math.abs(c.x[k]!) + Math.abs(c.y[k]!)) * BIGGER; min[k] = Math.min(min[k]!, c.at[k]! - r); max[k] = Math.max(max[k]!, c.at[k]! + r); }
  const size = max.map((v, k) => v - min[k]!); regrow(parts, quant, min, size);
  for (const [layer, list] of cards) {
    const vertices = new Uint8Array(list.length * 4 * STRIDE), dv = new DataView(vertices.buffer), index = new Uint32Array(list.length * 6);
    list.forEach((c, i) => {
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b], k) => {
        const o = (i * 4 + k) * STRIDE, q = along(along(c.at, c.x, a!), c.y, b!), [nx, ny] = packed(unit(along(unit(sub(q, c.heart)), c.face, 0.5)));
        for (let j = 0; j < 3; j++) { dv.setUint16(o + j * 2, Math.round(((q[j]! - min[j]!) / size[j]!) * 65535), true); dv.setUint8(o + 8 + j, Math.round(Math.sqrt(Math.min(1, c.tint[j]!)) * 255)); } dv.setInt8(o + 6, nx); dv.setInt8(o + 7, ny); dv.setUint8(o + 11, 255);
        dv.setInt16(o + 12, ((c.cell & 1) + (a! + 1) / 2) * 512, true); dv.setInt16(o + 14, ((c.cell >> 1) + (b! + 1) / 2) * 512, true);
      });
      const v = i * 4; index.set([v, v + 1, v + 2, v + 2, v + 3, v], i * 6);
    }); parts.push({ mat: LEAF, layer, vertices, index });
  }
  return { min, size };
}
/** A leaf triangle turned so that the square corner of its card comes first: a ray that meets it then knows where on the card it is. */
export function squared(p: Part, t: number): [number, number, number] { const uv = new Int16Array(p.vertices.buffer), i = [p.index[t]!, p.index[t + 1]!, p.index[t + 2]!] as const; for (let k = 0; k < 3; k++) { const [a, b, c] = [i[k]!, i[(k + 1) % 3]!, i[(k + 2) % 3]!], U = (x: number): number => uv[x * 8 + 6]! - uv[a * 8 + 6]!, V = (x: number): number => uv[x * 8 + 7]! - uv[a * 8 + 7]!; if (Math.abs(U(b) * U(c) + V(b) * V(c)) < 4 && Math.abs(U(b) * V(c) - V(b) * U(c)) > 4) return [a, b, c]; } return [...i]; }
/** The leaves of a crown that rays meet, or null if these are not cards of four corners each. */
export function thinned(p: Part): Part | null {
  const n = p.index.length / 6, some = Math.ceil(n / ONE_IN), vertices = new Uint8Array(some * 4 * STRIDE), u = new Uint16Array(vertices.buffer), index = new Uint32Array(some * 6);
  for (let i = 0; i < some; i++) {
    const six = p.index.subarray(i * ONE_IN * 6, i * ONE_IN * 6 + 6), four = [...new Set(six)]; if (four.length !== 4) return null; const o = i * 4;
    four.forEach((v, c) => vertices.set(p.vertices.subarray(v * STRIDE, (v + 1) * STRIDE), (o + c) * STRIDE)); six.forEach((v, c) => { index[i * 6 + c] = o + four.indexOf(v); });
    for (let k = 0; k < 3; k++) { let mid = 0; for (let c = 0; c < 4; c++) mid += u[(o + c) * 8 + k]! / 4; for (let c = 0; c < 4; c++) u[(o + c) * 8 + k] = Math.min(65535, Math.max(0, Math.round(mid + (u[(o + c) * 8 + k]! - mid) * BIGGER))); }
  }
  return { ...p, vertices, index, thin: true };
}
