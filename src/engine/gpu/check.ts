// Before anything is drawn: fire rays at a few hundred known triangles on the card, work out the same answers here, and
// compare. A driver that gets a shader wrong says nothing about it; the town just loses its shadows and reflections.
import * as THREE from "three";
import { buildStructure, buildTop, relocate, type Box } from "../rays/format.js";
import { offsetTriangles, writeInstance, type Instance, type RayScene } from "../rays/rayScene.js";
import { stacks, suited, type Way } from "./device.js";
import { plainTraceWgsl, traceWgsl } from "./light.wgsl.js";
const RAYS = 512, COPIES = 3, TRIS = 160;
/** The roads to the same answer, quickest first. */
const WAYS: { name: string; way: Way }[] = [{ name: "quick", way: { shared: false, plain: false } }, { name: "careful", way: { shared: true, plain: false } }, { name: "plain", way: { shared: false, plain: true } }, { name: "plain and careful", way: { shared: true, plain: true } }];
const using = (): number => (stacks.plain ? 2 : 0) + (stacks.shared ? 1 : 0);
/** What the plain walk does in all over the test rays, on a card that gets it right: steps, copies gone into, leaves, triangles. */
const HEALTHY = "12316 1046 1977 6433";
export async function checkRays(d: GPUDevice, forced: Way | null): Promise<{ rays: string; raysRight: boolean }> {
  let s = 12345; const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, world: Box = { min: [-20, -20, -20], max: [20, 20, 20] }, quant = { min: [-4, -4, -4], size: [8, 8, 8] };
  const positions = new Uint16Array(TRIS * 9), index = new Uint32Array(TRIS * 3).map((_, i) => i), attributes = new Uint16Array(TRIS * 3); for (let t = 0; t < TRIS; t++) { const c = [rnd(), rnd(), rnd()]; for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) positions[t * 9 + v * 3 + k] = Math.round(Math.min(1, Math.max(0, c[k]! * 0.8 + 0.1 + (rnd() - 0.5) * 0.24)) * 65535); }
  const { structure } = buildStructure({ positions, stride: 3, index, attributes }, quant), BASE = 32, list: Instance[] = Array.from({ length: COPIES }, (_, i) => ({ structure: { root: BASE, quant, nodeRow: 0, nodeRows: 0, triRow: 0, triRows: 0, triangles: TRIS }, matrix: new THREE.Matrix4().makeRotationY(i * 1.1).setPosition(i * 7 - 7, i - 1, i * 2 - 2) }));
  const inst = new Float32Array(COPIES * 16), boxes = list.map((l, i) => writeInstance(inst, i, l)), wq = { min: world.min, size: world.max.map((v, k) => v - world.min[k]!) }, top = buildTop(boxes, [0, 1, 2], wq, 0), low = relocate(structure.nodes, BASE, 0); offsetTriangles(low, structure.nodeCount, 0);
  const nodes = new Uint32Array(BASE * 8 + low.length); nodes.set(top); nodes.set(low, BASE * 8); const rays = new Float32Array(RAYS * 8), right: number[] = [], corners = list.flatMap((l) => Array.from({ length: TRIS * 3 }, (_, i) => new THREE.Vector3(...[0, 1, 2].map((k) => quant.min[k]! + (positions[i * 3 + k]! / 65535) * quant.size[k]!)).applyMatrix4(l.matrix)));
  const ray = new THREE.Ray(), hit = new THREE.Vector3(); for (let i = 0; i < RAYS; i++) { ray.origin.set(rnd() * 30 - 15, rnd() * 12 - 6, rnd() * 24 - 12); ray.direction.set(rnd() * 20 - 10, rnd() * 6 - 3, rnd() * 10 - 5).sub(ray.origin).normalize(); let best = 100; for (let t = 0; t < corners.length; t += 3) if (ray.intersectTriangle(corners[t]!, corners[t + 1]!, corners[t + 2]!, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin)); right.push(best); rays.set([...ray.origin.toArray(), 0, ...ray.direction.toArray(), 0], i * 8); }
  const sc = wq.size.map((v) => 65535 / v);
  const buffer = (a: Uint32Array | Uint16Array | Float32Array): GPUBuffer => { const b = d.createBuffer({ size: a.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(b, 0, a as Uint32Array<ArrayBuffer>); return b; }, inputs = [nodes, structure.tris, inst].map(buffer);
  const at = wq.min.map((m, k) => -m * sc[k]!), score = async (way: Way): Promise<number> => { try { const a = await fire(d, inputs, rays, sc, at, way, 100); return right.reduce((n, t, i) => n + (Math.abs(a[i * 2]! - t) < 0.01 + t * 0.002 && (a[i * 2 + 1]! > 0.5) === (t > 99) ? 1 : 0), 0); } catch (e) { console.warn("[ray check]", e); return -1; } };
  // The first way that gets them right is the one to use. If none does, the best of them, and what each small part of the walk came to.
  let best = -2; const said: string[] = []; for (const { name, way } of WAYS) { if (forced && (way.shared !== forced.shared || way.plain !== forced.plain)) continue; const n = await score(way); said.push(`${name} ${n < 0 ? "would not compile" : n}`); if (n > best) { best = n; Object.assign(stacks, way); } if (n > RAYS * 0.98) break; }
  let parts = ""; if (said.length > 1 || forced) try { parts = `\nParts: ${await pieces(d, inputs, nodes, structure.tris, inst, rays, sc, at)}`; } catch (e) { parts = `\nParts: ${(e as Error).message.slice(0, 200)}`; }
  for (const b of inputs) b.destroy(); return { rays: `Test rays right, of ${RAYS} (${right.filter((t) => t < 100).length} should hit): ${said.join(", ")}. Using: ${WAYS[using()]!.name}.${parts}`, raysRight: best > RAYS * 0.98 };
}
/** Each small thing the walk is made of, on its own, 64 times over, against the same sum done here: so a card that gets the walk wrong says where. */
async function pieces(d: GPUDevice, inputs: GPUBuffer[], nodes: Uint32Array, tris: Uint16Array | Uint32Array, inst: Float32Array, rays: Float32Array, sc: number[], at: number[]): Promise<string> {
  const T = new Uint32Array(tris.buffer, tris.byteOffset, tris.byteLength >> 2), row = (i: number): number => (i % 3) * 4, inverse = (v: number): number => (v < 0 ? -1 : 1) / Math.max(Math.abs(v), 1e-7), N = 64, all = Array.from({ length: N }, (_, i) => i), ray = (i: number, k: number): number => rays[i * 8 + k]!, near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.01 + Math.abs(b) * 0.002;
  const box = (i: number): number => { let a = 0, b = 1e6; for (let k = 0; k < 3; k++) { const n = nodes[k]!, o = ray(i, k) * sc[k]! + at[k]!, v = inverse(ray(i, 4 + k) * sc[k]!), p = ((n & 65535) - o) * v, q = ((n >>> 16) - o) * v; a = Math.max(a, Math.min(p, q)); b = Math.min(b, Math.max(p, q)); } return a <= b ? a : -1; };
  const O = "let o = rays[i * 2u].xyz * F.topScale.xyz + F.topOffset.xyz; let v = safeInverse(rays[i * 2u + 1u].xyz * F.topScale.xyz);", list = "var sp = 0; for (var k = 0; k < 12; k++) { stack[sp] = i + u32(k * k); sp++; } var t = 0u; for (var k = 0; k < 40; k++) { if (sp == 0) { break; } sp--; t = t * 2u + stack[sp]; } return f32(t);", listed = (i: number): number => { let t = 0; for (let k = 11; k >= 0; k--) t = t * 2 + i + k * k; return t; };
  const tests: [string, Way, string, (i: number) => number][] = [
    ["boxes read", WAYS[0]!.way, "return f32(nodes[i % 60u].x & 0xffffu);", (i) => nodes[(i % 60) * 4]! & 65535],
    ["top bit", WAYS[0]!.way, "if ((nodes[i % 60u].w & LEAF) != 0u) { return 1.0; } return 0.0;", (i) => nodes[(i % 60) * 4 + 3]! >>> 31],
    ["top bit plain", WAYS[0]!.way, "if (nodes[i % 60u].w >= LEAF) { return 1.0; } return 0.0;", (i) => nodes[(i % 60) * 4 + 3]! >>> 31],
    ["count", WAYS[0]!.way, "return f32((nodes[i % 60u].w >> 26u) & 31u);", (i) => (nodes[(i % 60) * 4 + 3]! >>> 26) & 31],
    ["triangles read", WAYS[0]!.way, "return corner(tris[i]).x + corner(tris[i]).y * 0.5;", (i) => (T[i * 2]! & 65535) + (T[i * 2]! >>> 16) * 0.5],
    ["copies read", WAYS[0]!.way, "return dot(instances[i % 3u], vec4f(rays[i * 2u].xyz, 1.0));", (i) => inst[row(i)]! * ray(i, 0) + inst[row(i) + 1]! * ray(i, 1) + inst[row(i) + 2]! * ray(i, 2) + inst[row(i) + 3]!],
    ["number to link", WAYS[0]!.way, "return f32(u32(instances[3].x));", () => Math.trunc(inst[12]!)],
    ["inverse", WAYS[0]!.way, "return dot(safeInverse(rays[i * 2u + 1u].xyz), vec3f(1.0));", (i) => inverse(ray(i, 4)) + inverse(ray(i, 5)) + inverse(ray(i, 6))],
    ["inverse plain", WAYS[2]!.way, "return dot(safeInverse(rays[i * 2u + 1u].xyz), vec3f(1.0));", (i) => inverse(ray(i, 4)) + inverse(ray(i, 5)) + inverse(ray(i, 6))],
    ["box", WAYS[0]!.way, `${O} let t = boxEntry(nodes[0], o, v, 1e6); if (t < 1e30) { return t; } return -1.0;`, box],
    ["box plain", WAYS[2]!.way, `${O} let t = span(nodes[0], o, v, 1e6); if (t.x <= t.y) { return t.x; } return -1.0;`, box],
    ["triangle", WAYS[2]!.way, "let a = corner(tris[i * 3u]); let b = corner(tris[i * 3u + 1u]); let c = corner(tris[i * 3u + 2u]); let n = normalize(cross(b - a, c - a)); return meets(i * 3u, (a + b + c) / 3.0 - n * 1000.0, n).x;", () => 1000],
    ["list", WAYS[0]!.way, list, listed], ["list shared", WAYS[1]!.way, list, listed]];
  const said = await Promise.all(tests.map(async ([name, way, body, want]) => { try { const a = await fire(d, inputs, rays.subarray(0, N * 8), sc, at, way, 100, `fn piece(i: u32) -> f32 { ${body} }`, "vec2f(piece(id.x), 0.0)"), n = all.filter((i) => near(a[i * 2]!, want(i))).length, i = all.find((i) => !near(a[i * 2]!, want(i))); return `${name} ${n}${i === undefined ? "" : ` (${i}: ${a[i * 2]!.toPrecision(6)} for ${want(i).toPrecision(6)})`}`; } catch (e) { return `${name} ${(e as Error).message.slice(0, 80)}`; } }));
  const sum = async (answer: string): Promise<number[]> => { const a = await fire(d, inputs, rays, sc, at, WAYS[stacks.shared ? 3 : 2]!.way, 100, "", answer), s = [0, 0]; a.forEach((v, i) => { s[i % 2] += v; }); return s; };
  const walked = [...(await sum("vec2f(f32(wStep), f32(wInto))")), ...(await sum("vec2f(f32(wLeaf), f32(wTest))"))].join(" "); return `${said.join(", ")}, of ${N} each. Walked ${walked} (${HEALTHY} is right).`;
}

/** Fire rays on the card: how far each went, and whether light would get through. */
async function fire(d: GPUDevice, inputs: GPUBuffer[], rays: Float32Array, scale: number[], offset: number[], way: Way, reach: number, more = "", answer = ""): Promise<Float32Array> {
  const v3 = (a: number[]): string => `vec3f(${a.map((x) => x.toFixed(4)).join(", ")})`, n = rays.length / 8, code = /* wgsl */ `
@group(0) @binding(0) var<storage, read> nodes: array<vec4u>; @group(0) @binding(1) var<storage, read> tris: array<vec2u>; @group(0) @binding(2) var<storage, read> instances: array<vec4f>; @group(0) @binding(3) var<storage, read> rays: array<vec4f>; @group(0) @binding(4) var<storage, read_write> answers: array<vec2f>;
${way.plain ? plainTraceWgsl(384) : traceWgsl(384)}
${more}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let o = rays[id.x * 2u].xyz; let r = rays[id.x * 2u + 1u].xyz; let h = trace(o, r, ${reach.toFixed(1)}); answers[id.x] = ${answer || `vec2f(h.t, transmitted(o, r, ${reach.toFixed(1)}).x)`}; }`.replaceAll("F.topScale.xyz", v3(scale)).replaceAll("F.topOffset.xyz", v3(offset));
  const group = d.createBindGroupLayout({ entries: [0, 1, 2, 3, 4].map((binding) => ({ binding, visibility: GPUShaderStage.COMPUTE, buffer: { type: binding < 4 ? "read-only-storage" as const : "storage" as const } })) });
  const pipeline = await d.createComputePipelineAsync({ layout: d.createPipelineLayout({ bindGroupLayouts: [group] }), compute: { module: d.createShaderModule({ label: "ray check", code: suited(code, { shared: way.shared, plain: false }) }) } }), from = d.createBuffer({ size: rays.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }), out = d.createBuffer({ size: n * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), back = d.createBuffer({ size: n * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); d.queue.writeBuffer(from, 0, rays as Float32Array<ArrayBuffer>);
  const e = d.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipeline); p.setBindGroup(0, d.createBindGroup({ layout: group, entries: [...inputs, from, out].map((b, binding) => ({ binding, resource: { buffer: b } })) })); p.dispatchWorkgroups(n / 64); p.end(); e.copyBufferToBuffer(out, 0, back, 0, n * 8); d.queue.submit([e.finish()]);
  await back.mapAsync(GPUMapMode.READ); const a = new Float32Array(back.getMappedRange().slice(0)); for (const b of [from, out, back]) b.destroy(); return a;
}
/** The same rays at the town itself, each way, against the walls the walkers feel for. Its small things are only on the card, so a few rays may stop short. */
export async function checkTown(d: GPUDevice, scene: RayScene, eye: THREE.Vector3, cast: (o: THREE.Vector3, d: THREE.Vector3, far: number) => number | null): Promise<{ good: number; said: string }> {
  const N = 256, far = 60, rays = new Float32Array(N * 8), right: number[] = []; let s = 99; const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, dir = new THREE.Vector3();
  for (let i = 0; i < N; i++) { dir.set(rnd() * 2 - 1, rnd() * 1.4 - 0.9, rnd() * 2 - 1).normalize(); rays.set([...eye.toArray(), 0, ...dir.toArray(), 0], i * 8); right.push(cast(eye, dir, far) ?? far); }
  const u = scene.uniforms, inputs = [scene.nodes.buffer!, scene.tris.buffer!, scene.instances.buffer!], said: string[] = []; let good = 0;
  for (const { name, way } of WAYS) try { const a = await fire(d, inputs, rays, (u.topScale!.value as THREE.Vector3).toArray(), (u.topOffset!.value as THREE.Vector3).toArray(), way, far); let near = 0, hits = 0, dark = 0; right.forEach((t, i) => { if (Math.abs(a[i * 2]! - t) < 0.05 + t * 0.01) near++; if (a[i * 2]! < far * 0.999) hits++; if (a[i * 2 + 1]! < 0.5) dark++; }); said.push(`${name}: ${near} agree, ${hits} hit, ${dark} shaded`); if (way.shared === stacks.shared && way.plain === stacks.plain) good = near; } catch (e) { said.push(`${name}: ${(e as Error).message.slice(0, 120)}`); }
  return { good, said: `${N} rays at the town (${right.filter((t) => t < far).length} should hit). ${said.join(". ")}.` };
}
