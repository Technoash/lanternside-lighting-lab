// The aircraft in fewer triangles (src/craft/thin.ts): how many are left at each distance, and how far the skin has moved, which must
// be about a line of the picture from there at the most. No browser. Names ask for others than those that use it: far.ts jet heli
import fs from "node:fs"; import * as THREE from "three";
const files = globalThis as unknown as { document: unknown; fetch: unknown }; files.document = { baseURI: "file:///x/" }; files.fetch = async (u: URL | string) => { const b = fs.readFileSync(`public/${String(u).split("/x/")[1]}`); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const { crew } = await import("../src/craft/crew.js"), { shapeOf } = await import("../src/craft/models.js"), { FAR, RAYS, ready, THIN, thinned } = await import("../src/craft/thin.js"); await ready; const c = await crew(); let bad = 0;
const names = process.argv.slice(2), T = new THREE.Triangle(), P = new THREE.Vector3(), Q = new THREE.Vector3();
for (const kind of names.length ? names : [...FAR]) {
  const parts = shapeOf(kind as "police", c).joints.flatMap((j) => j.parts()), many = (l: typeof parts): number => l.reduce((s, p) => s + p.geometry.getAttribute("position").count / 3, 0), all = many(parts); console.log(`${kind}: ${all} triangles in ${parts.length} pieces`);
  for (const { off, from } of [{ off: RAYS, from: 0 }, ...THIN]) {
    const l = parts.map((p) => thinned(p, off)); let worst = 0, where = "", was = 0, is = 0; const area = (a: ArrayLike<number>): number => { let s = 0; for (let t = 0; t < a.length; t += 9) { T.a.fromArray(a, t); T.b.fromArray(a, t + 3); T.c.fromArray(a, t + 6); s += T.getArea(); } return s; };
    // The new skin against the old: the middle of each triangle and of its sides, two hundred triangles to a piece.
    parts.forEach((p, i) => { const a = p.geometry.getAttribute("position").array, b = l[i]!.geometry.getAttribute("position").array; was += area(a); is += area(b); if (a === b) return; const step = Math.max(1, Math.floor(b.length / 9 / 200)) * 9; for (let k = 0; k < b.length; k += step) for (const [u, v, w] of [[1 / 3, 1 / 3, 1 / 3], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5]] as const) { P.set(0, 0, 0); [u, v, w].forEach((x, c) => { for (let e = 0; e < 3; e++) P.setComponent(e, P.getComponent(e) + x * b[k + c * 3 + e]!); }); let d = Infinity; for (let t = 0; t < a.length; t += 9) { T.a.fromArray(a, t); T.b.fromArray(a, t + 3); T.c.fromArray(a, t + 6); T.closestPointToPoint(P, Q); d = Math.min(d, Q.distanceToSquared(P)); } d = Math.sqrt(d); if (d > worst) { worst = d; where = p.mat; } } });
    const line = from ? (from * 2 * 0.466) / 1080 : 0.003, ok = worst < line * 1.6 && is > was * 0.93; if (!ok) bad++; console.log(ok ? "ok  " : "NO  ", from ? `from ${from} m` : "for the rays", many(l), "triangles; the new skin at most", (worst * 1000).toFixed(1), `mm from the old (${where}), a line there is`, (line * 1000).toFixed(1), "mm;", ((is / was) * 100).toFixed(1), "% of its area is there");
  }
}
console.log(bad ? `${bad} wrong` : "all well"); process.exit(bad ? 1 : 0);
