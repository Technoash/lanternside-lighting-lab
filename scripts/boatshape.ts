// Is every craft closed and the right way out? With numbers, no picture: lines are drawn at it from all round, and the
// first face each one meets should look back at whoever is looking. Also what each kind costs in triangles, and that nothing is broken.
//   npx esbuild scripts/boatshape.ts --bundle --platform=node --format=esm --outfile=/tmp/x.mjs && node /tmp/x.mjs
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { MADE, type Piece } from "../src/town/boats/build.js";
import { gangway, jetty, line, raft } from "../src/town/boats/stage.js";
import { KINDS, makeCraft } from "../src/town/boats/index.js";
const NAMES = Object.keys(MADE); let bad = 0, seed = 7; const rnd = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
const shore = (): Record<string, { piece: Piece }> => { const bed = (z: number): number => 1.9 - z * 0.075, plan = { x: 0, z: 0, yaw: 0, long: 54, foot: 1.6 }; return { jetty: { piece: jetty(plan, bed).piece }, gangway: { piece: gangway() }, raft: { piece: raft() }, line: { piece: line() } }; };
for (const kind of [...KINDS, "landing"] as const) {
  const t0 = performance.now(), c = kind === "landing" ? { pieces: shore() } : makeCraft(kind), ms = performance.now() - t0; let all = 0; console.log(`${kind}: built in ${ms.toFixed(0)} ms`);
  for (const [name, { piece }] of Object.entries(c.pieces)) {
    const g = piece.main, n = g.getAttribute("position").count / 3, f = piece.fine ? piece.fine.getAttribute("position").count / 3 : 0; all += n + f; g.computeBoundingBox(); const b = g.boundingBox!, mid = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, nan = [...(g.getAttribute("position").array as Float32Array)].filter((x) => !Number.isFinite(x)).length;
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", g.getAttribute("position").clone()); geo.setIndex(Array.from({ length: n * 3 }, (_, i) => i)); const bvh = new MeshBVH(geo), tint = g.getAttribute("tint").array as Uint8Array, wrong = new Map<string, { n: number; at: number[] }>(); let hits = 0, back = 0; const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Vector3(), ray = new THREE.Ray();
    for (let i = 0; i < 24000; i++) { o.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(r * 2.2).add(mid); q.set(b.min.x + rnd() * (b.max.x - b.min.x), b.min.y + rnd() * (b.max.y - b.min.y), b.min.z + rnd() * (b.max.z - b.min.z)); d.copy(q).sub(o).normalize(); ray.set(o, d); const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (!h) continue; hits++; if (h.face!.normal.dot(d) <= 0) continue; back++; const k = NAMES[tint[h.face!.a * 4 + 3]!]!, w = wrong.get(k) ?? { n: 0, at: h.point.toArray().map((x) => +x.toFixed(2)) }; w.n++; wrong.set(k, w); }
    const share = back / Math.max(1, hits), ok = share < 0.002 && !nan; if (!ok) bad++; console.log(`  ${ok ? "ok " : "NOT"} ${name}: ${n} faces and ${f} fine, ${(share * 100).toFixed(2)}% seen from behind${nan ? `, ${nan} not numbers` : ""}${share > 0 ? ` (${[...wrong].sort((a, b) => b[1].n - a[1].n).slice(0, 5).map(([k, w]) => `${k} ${w.n} at ${w.at}`).join("; ")})` : ""}`);
  } console.log(`  ${all} triangles in all`);
}
process.exit(bad ? 1 : 0);
