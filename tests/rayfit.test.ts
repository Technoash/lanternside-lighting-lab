// Does everything in a town get into the rays' tables, whole, and is each thing told from every other? The town's own files
// go through the lab's own loader into the lab's own tables, with a card that only keeps what it is sent, and then the tree
// is walked from its root as a ray would, but down every branch.
//   npx esbuild tests/rayfit.test.ts --bundle --platform=node --format=esm --packages=external --outfile=node_modules/.cache/rayfit.mjs
//   WORLD=town node node_modules/.cache/rayfit.mjs      WORLD: a folder in public/. TIMES=4: with each of its tiles there four times over, as a larger town.
import fs from "node:fs"; import test from "node:test"; import assert from "node:assert/strict"; import * as THREE from "three";
import { fit, MOST, needOf } from "../src/engine/rays/fit.js";
import { buildStructure, LEAF, type Quant, type Structure } from "../src/engine/rays/format.js";
import { RawTexture } from "../src/engine/rays/raw.js";
import { MAX_MOVERS, RayScene, type Instance, type Placed } from "../src/engine/rays/rayScene.js";
const G = globalThis as unknown as Record<string, unknown>, WORLD = process.env.WORLD ?? "town", TIMES = Number(process.env.TIMES ?? 1), MB = 1048576;
G.GPUBufferUsage = { STORAGE: 1, COPY_DST: 2 };
/** A card with limits of its own that keeps what is written to it. */
interface Kept { size: number; data: Uint8Array; destroy(): void } const held = new Set<Kept>();
const card = (MBs: number): GPUDevice => ({ limits: { maxStorageBufferBindingSize: MBs * MB, maxBufferSize: MBs * MB }, createBuffer: ({ size }: { size: number }) => { assert.ok(size <= MBs * MB, `a buffer of ${size} bytes on a card that allows ${MBs} MB`); const b: Kept = { size, data: new Uint8Array(size), destroy: () => void held.delete(b) }; held.add(b); return b; }, queue: { writeBuffer: (b: Kept, at: number, d: ArrayBufferView) => { assert.ok(at + d.byteLength <= b.size, "written past the end"); b.data.set(new Uint8Array(d.buffer, d.byteOffset, d.byteLength), at); } } }) as unknown as GPUDevice;
const gl = (side: number): unknown => { const nothing: unknown = new Proxy(() => nothing, { get: (_, k) => (k === "get" ? () => ({}) : k === Symbol.toPrimitive ? () => 1 : nothing), apply: () => nothing }); return new Proxy({}, { get: (_, k) => (k === "MAX_TEXTURE_SIZE" ? 3379 : k === "getParameter" ? (p: number) => (p === 3379 ? side : 0) : nothing) }); };
const state: unknown = new Proxy(() => state, { get: () => state, apply: () => state });
const scene = (MBs: number, side = 16384): RayScene => { RawTexture.device = card(MBs); const s = new RayScene({ getContext: () => gl(side), state, properties: { get: () => ({}) } } as never, { min: [-2048, -60, -2048], max: [2048, 2400, 2048] }); s.tell = () => {}; return s; };
const words = (t: RawTexture): Uint32Array => { const d = (t.buffer as unknown as Kept).data; return new Uint32Array(d.buffer, 0, d.byteLength / 4); };
/** Down every branch from the root: each still thing once, by its number, and each triangle of each shape once. */
function walk(s: RayScene): { things: Map<number, number>; shapes: Map<number, { triangles: number; first: number; last: number }>; deep: number } {
  const n = words(s.nodes), inst = new Float32Array(words(s.instances).buffer), things = new Map<number, number>(), shapes = new Map<number, { triangles: number; first: number; last: number }>(), used = new Uint8Array((s.tris.height * 4096) / 3 + 1); let deep = 0;
  const shape = (root: number): { triangles: number; first: number; last: number } => { let triangles = 0, first = Infinity, last = -1; const stack: [number, number][] = [[root, 1]]; while (stack.length) { const [at, d] = stack.pop()!; if (d > deep) deep = d; for (const o of [at * 8 + 3, at * 8 + 7]) { const l = n[o]!; if (!(l & LEAF)) { stack.push([l, d + 1]); continue; } const count = (l >>> 26) & 31, from = l & 0x03ffffff; for (let k = 0; k < count; k++) { const t = from + k * 3; assert.ok(t + 2 < s.tris.height * 4096, "a triangle past the end"); used[Math.floor(t / 3)]!++; if (t < first) first = t; if (t > last) last = t; triangles++; } } } return { triangles, first, last }; };
  const stack = [n[3]!, n[7]!]; while (stack.length) { const l = stack.pop()!; if (l & LEAF) { if (!((l >>> 26) & 31)) continue; const id = l & 0x03ffffff; assert.ok(!things.has(id), `two things have the number ${id}`); const root = inst[id * 16 + 12]!; things.set(id, root); if (!shapes.has(root)) shapes.set(root, shape(root)); } else stack.push(n[l * 8 + 3]!, n[l * 8 + 7]!); }
  return { things, shapes, deep };
}
interface Spec { file: string; name: string; min: number[]; size: number[]; meshes: { i: number[] }[] } interface Made { structure: Structure | null; quant: Quant }
interface Town { tiles: Spec[]; protos: { name: string; near: Spec; at: number[][] }[]; props: { file: string } }
let answer: (m: { built?: Made[]; error?: string }) => void = () => {}; G.self = G; G.postMessage = (m: never) => answer(m); G.fetch = async (u: string) => { const b = fs.readFileSync(`public/${WORLD}/${u}`); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
await import("../src/town/tile.worker.js"); const ask = (r: object): Promise<Made[]> => new Promise((done, fail) => { answer = (m) => (m.built ? done(m.built) : fail(new Error(m.error))); (G.onmessage as (e: unknown) => void)({ data: { ...r, id: 1, key: "", collide: false } }); });
const M = JSON.parse(fs.readFileSync(`public/${WORLD}/town.json`, "utf8")) as Town;
const props = (await ask({ url: M.props.file, packs: M.protos.map((p) => ({ spec: p.near, rays: true, ...(/hedge/.test(p.name) ? {} : { leafy: "near" }) })) })), tiles: Made[] = []; for (const t of M.tiles) tiles.push((await ask({ url: t.file, packs: [{ spec: t, rays: true, leafy: "near" }] }))[0]!);

test(`all of ${WORLD}${TIMES > 1 ? `, ${TIMES} times over,` : ""} is in the tables, whole, and each thing has a number of its own`, () => {
  const town = { ...M, tiles: Array.from({ length: TIMES }, () => M.tiles).flat(), protos: M.protos.map((p) => ({ ...p, at: Array.from({ length: TIMES }, () => p.at).flat() })) }, s = scene(4096); s.reserve(needOf(town, town.tiles.length));
  const some = props.map((b, i) => ({ b, i })).filter((x) => x.b.structure), slots = s.placeAll(some.map((x) => ({ structure: x.b.structure!, quant: x.b.quant }))); assert.ok(slots, "the props found room"); const by = new Map(some.map((x, k) => [x.i, slots[k]!]));
  const all: { p: Placed; s: Structure }[] = some.map((x, k) => ({ p: slots[k]!, s: x.b.structure! })); let count = 0;
  for (let n = 0; n < TIMES; n++) tiles.forEach((b, i) => { const list: Instance[] = [], off = n * 40; if (b.structure) { const p = s.place(b.structure, b.quant, M.tiles[i]!.name); assert.ok(p, `${M.tiles[i]!.name} found room`); all.push({ p, s: b.structure }); list.push({ structure: p, matrix: new THREE.Matrix4().makeTranslation(off, 0, 0) }); } if (i === 0) M.protos.forEach((p, k) => { const slot = by.get(k); if (slot) for (const [x, y, z, yaw, size] of p.at) list.push({ structure: slot, matrix: new THREE.Matrix4().makeRotationY(yaw!).scale(new THREE.Vector3(size ?? 1, size ?? 1, size ?? 1)).setPosition(x! + off, y!, z!) }); }); count += list.length; s.setStatic(`${n}:${M.tiles[i]!.name}`, list); });
  s.updateMovers([]); s.update(); s.updateMovers([]); assert.deepEqual(s.lost, []); assert.equal(s.staticInstances, count);
  const w = walk(s), texels = words(s.tris); assert.equal(w.things.size, count, "things a ray can come to"); for (const id of w.things.keys()) assert.ok(id >= MAX_MOVERS && id < MAX_MOVERS + count);
  const ranges: [number, number][] = []; for (const { p, s: st } of all) { const r = w.shapes.get(p.root); if (!r) continue; /* stands nowhere */ assert.equal(r.triangles, st.triCount, "triangles a ray can come to"); assert.equal((r.last - r.first) / 3 + 1, st.triCount); ranges.push([r.first, r.last]); const a = new Uint32Array(st.tris.buffer, st.tris.byteOffset, st.tris.length / 2); for (let k = 0; k < a.length; k += 7) if (texels[r.first * 2 + k] !== a[k]) assert.fail("a triangle isn't as it was sent"); }
  ranges.sort((a, b) => a[0] - b[0]); for (let i = 1; i < ranges.length; i++) assert.ok(ranges[i]![0] > ranges[i - 1]![1], "two shapes share triangles");
  const r = { triangles: s.triangles, room: s.room, things: count, deep: w.deep, MB: +(s.gpuBytes / MB).toFixed(0), triMB: +(s.tris.bytes / MB).toFixed(0), nodeMB: +(s.nodes.bytes / MB).toFixed(0), instMB: +(s.instances.bytes / MB).toFixed(1) }; console.log(WORLD, TIMES, JSON.stringify(r)); assert.ok(w.deep < 40);
});
if (TIMES === 1) {
  test("on a card that gives less, what doesn't fit is said, by name, and the rest is whole", () => {
    const s = scene(128), said: string[] = []; s.tell = (m) => said.push(m); s.reserve(needOf(M, 77)); assert.ok(said.some((m) => /128 MB in one piece/.test(m)), said.join()); let lost = 0;
    for (let n = 0; n < 60 && !lost; n++) tiles.forEach((b, i) => { if (b.structure && !s.place(b.structure, b.quant, M.tiles[i]!.name)) { lost++; assert.ok(said.some((m) => m.includes(`no room for ${M.tiles[i]!.name} (`)), said.join()); } }); assert.ok(lost > 0);
  });
  test("more things than there are places for are said and left out, and nothing stops", () => {
    const s = scene(4096), said: string[] = []; s.tell = (m) => said.push(m); const p = s.place(tiles.find((t) => t.structure)!.structure!, { min: [0, 0, 0], size: [1, 1, 1] })!, some = (n: number): Instance[] => Array.from({ length: n }, (_, i) => ({ structure: p, matrix: new THREE.Matrix4().makeTranslation(i % 300, 0, i / 300) }));
    s.setStatic("a", some(9000)); s.setStatic("b", some(9000)); s.setStatic("c", some(500)); s.update(); s.updateMovers([]); assert.equal(s.staticInstances, 9500); assert.equal(walk(s).things.size, 9500); assert.match(said.join(), /9,000 things of b/);
  });
  test("many triangles in one place are all there", () => {
    for (const n of [1, 3, 31, 32, 33, 64, 100, 700]) { const o = buildStructure({ positions: new Uint16Array([0, 0, 0, 65535, 0, 0, 0, 65535, 65535]), stride: 3, index: Uint32Array.from({ length: n * 3 }, (_, i) => i % 3), attributes: new Uint16Array(n * 3) }, { min: [0, 0, 0], size: [1, 1, 1] }).structure, seen = new Uint8Array(n); const go = (at: number): void => { for (const k of [3, 7]) { const l = o.nodes[at * 8 + k]!; if (!(l & LEAF)) go(l); else for (let i = 0; i < ((l >>> 26) & 31); i++) seen[(l & 0x03ffffff) + i]!++; } }; go(0); assert.ok(seen.every((v) => v === 1), `${n} of them`); }
  });
  test("no table is ever larger than a link can count, or than the card allows", () => {
    for (const triangles of [0, 1e6, 5e6, 2e7, 1e8]) for (const bytes of [128 * MB, 2048 * MB, 4096 * MB, Infinity]) for (const side of [8192, 16384]) { const f = fit({ triangles, things: triangles / 300, pieces: 60 }, { side, bytes }, MAX_MOVERS); assert.ok(f.tri * 4096 <= 2 ** 26 && f.node * 2048 <= 2 ** 24 && f.tri * 32768 <= bytes && f.node * 65536 <= bytes && f.instance * 16384 <= bytes && Math.max(f.tri, f.node, f.instance) <= side); assert.ok(f.node > f.top + 1); assert.ok(f.short.length > 0 || (f.tri * 4096) / 3 >= triangles); }
    assert.equal(MOST.tri, 16384); assert.equal(MOST.node, 8192);
  });
}
