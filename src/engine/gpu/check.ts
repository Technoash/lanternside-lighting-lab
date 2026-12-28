// Before anything is drawn: fire rays at a few hundred known triangles on the card, work out the same answers here, and
// compare. A driver that gets a shader wrong says nothing about it; the town just loses its shadows and reflections.
import * as THREE from "three";
import { buildStructure, buildTop, relocate, type Box } from "../rays/format.js";
import { offsetTriangles, writeInstance, type Instance, type RayScene } from "../rays/rayScene.js";
import { sharedStack, stacks } from "./device.js";
import { traceWgsl } from "./light.wgsl.js";
const RAYS = 512, COPIES = 3, TRIS = 160;
export async function checkRays(d: GPUDevice, wary: boolean): Promise<{ rays: string; raysRight: boolean }> {
  let s = 12345; const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, world: Box = { min: [-20, -20, -20], max: [20, 20, 20] }, quant = { min: [-4, -4, -4], size: [8, 8, 8] };
  const positions = new Uint16Array(TRIS * 9), index = new Uint32Array(TRIS * 3).map((_, i) => i), attributes = new Uint16Array(TRIS * 3); for (let t = 0; t < TRIS; t++) { const c = [rnd(), rnd(), rnd()]; for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) positions[t * 9 + v * 3 + k] = Math.round(Math.min(1, Math.max(0, c[k]! * 0.8 + 0.1 + (rnd() - 0.5) * 0.24)) * 65535); }
  const { structure } = buildStructure({ positions, stride: 3, index, attributes }, quant), BASE = 32, list: Instance[] = Array.from({ length: COPIES }, (_, i) => ({ structure: { root: BASE, quant, nodeRow: 0, nodeRows: 0, triRow: 0, triRows: 0, triangles: TRIS }, matrix: new THREE.Matrix4().makeRotationY(i * 1.1).setPosition(i * 7 - 7, i - 1, i * 2 - 2) }));
  const inst = new Float32Array(COPIES * 16), boxes = list.map((l, i) => writeInstance(inst, i, l)), wq = { min: world.min, size: world.max.map((v, k) => v - world.min[k]!) }, top = buildTop(boxes, [0, 1, 2], wq, 0), low = relocate(structure.nodes, BASE, 0); offsetTriangles(low, structure.nodeCount, 0);
  const nodes = new Uint32Array(BASE * 8 + low.length); nodes.set(top); nodes.set(low, BASE * 8); const rays = new Float32Array(RAYS * 8), right: number[] = [], corners = list.flatMap((l) => Array.from({ length: TRIS * 3 }, (_, i) => new THREE.Vector3(...[0, 1, 2].map((k) => quant.min[k]! + (positions[i * 3 + k]! / 65535) * quant.size[k]!)).applyMatrix4(l.matrix)));
  const ray = new THREE.Ray(), hit = new THREE.Vector3(); for (let i = 0; i < RAYS; i++) { ray.origin.set(rnd() * 30 - 15, rnd() * 12 - 6, rnd() * 24 - 12); ray.direction.set(rnd() * 20 - 10, rnd() * 6 - 3, rnd() * 10 - 5).sub(ray.origin).normalize(); let best = 100; for (let t = 0; t < corners.length; t += 3) if (ray.intersectTriangle(corners[t]!, corners[t + 1]!, corners[t + 2]!, false, hit)) best = Math.min(best, hit.distanceTo(ray.origin)); right.push(best); rays.set([...ray.origin.toArray(), 0, ...ray.direction.toArray(), 0], i * 8); }
  const sc = wq.size.map((v) => 65535 / v);
  const buffer = (a: Uint32Array | Uint16Array | Float32Array): GPUBuffer => { const b = d.createBuffer({ size: a.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }); d.queue.writeBuffer(b, 0, a as Uint32Array<ArrayBuffer>); return b; }, inputs = [nodes, structure.tris, inst].map(buffer);
  const score = async (shared: boolean): Promise<number> => { try { const a = await fire(d, inputs, rays, sc, wq.min.map((m, k) => -m * sc[k]!), shared, 100); return right.reduce((n, t, i) => n + (Math.abs(a[i * 2]! - t) < 0.01 + t * 0.002 && (a[i * 2 + 1]! > 0.5) === (t > 99) ? 1 : 0), 0); } catch (e) { console.warn("[ray check]", e); return -1; } };
  const own = await score(false), group = own < RAYS * 0.98 || wary ? await score(true) : NaN; stacks.shared = group > RAYS * 0.98 || group > own; for (const b of inputs) b.destroy();
  const said = (n: number): string => (Number.isNaN(n) ? "not tried" : n < 0 ? "would not compile" : `${n} of ${RAYS} right`), best = stacks.shared ? group : own; return { rays: `Test rays: ${said(own)} the quick way, ${said(group)} the careful way. Using the ${stacks.shared ? "careful" : "quick"} way.`, raysRight: best > RAYS * 0.98 };
}

/** Fire rays on the card: how far each went, and whether light would get through. */
async function fire(d: GPUDevice, inputs: GPUBuffer[], rays: Float32Array, scale: number[], offset: number[], shared: boolean, reach: number): Promise<Float32Array> {
  const v3 = (a: number[]): string => `vec3f(${a.map((x) => x.toFixed(4)).join(", ")})`, n = rays.length / 8, code = /* wgsl */ `
@group(0) @binding(0) var<storage, read> nodes: array<vec4u>; @group(0) @binding(1) var<storage, read> tris: array<vec2u>; @group(0) @binding(2) var<storage, read> instances: array<vec4f>; @group(0) @binding(3) var<storage, read> rays: array<vec4f>; @group(0) @binding(4) var<storage, read_write> answers: array<vec2f>;
${traceWgsl(384).replaceAll("F.topScale.xyz", v3(scale)).replaceAll("F.topOffset.xyz", v3(offset))}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) { let o = rays[id.x * 2u].xyz; let r = rays[id.x * 2u + 1u].xyz; let h = trace(o, r, ${reach.toFixed(1)}); answers[id.x] = vec2f(h.t, transmitted(o, r, ${reach.toFixed(1)}).x); }`;
  const pipeline = await d.createComputePipelineAsync({ layout: "auto", compute: { module: d.createShaderModule({ label: "ray check", code: shared ? sharedStack(code) : code }) } }), from = d.createBuffer({ size: rays.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }), out = d.createBuffer({ size: n * 8, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }), back = d.createBuffer({ size: n * 8, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); d.queue.writeBuffer(from, 0, rays as Float32Array<ArrayBuffer>);
  const e = d.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(pipeline); p.setBindGroup(0, d.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [...inputs, from, out].map((b, binding) => ({ binding, resource: { buffer: b } })) })); p.dispatchWorkgroups(n / 64); p.end(); e.copyBufferToBuffer(out, 0, back, 0, n * 8); d.queue.submit([e.finish()]);
  await back.mapAsync(GPUMapMode.READ); const a = new Float32Array(back.getMappedRange().slice(0)); for (const b of [from, out, back]) b.destroy(); return a;
}
/** The same rays at the town itself, both ways, against the walls the walkers feel for. Its small things are only on the card, so a few rays may stop short. */
export async function checkTown(d: GPUDevice, scene: RayScene, eye: THREE.Vector3, cast: (o: THREE.Vector3, d: THREE.Vector3, far: number) => number | null): Promise<string> {
  const N = 256, far = 60, rays = new Float32Array(N * 8), right: number[] = []; let s = 99; const rnd = (): number => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296, dir = new THREE.Vector3();
  for (let i = 0; i < N; i++) { dir.set(rnd() * 2 - 1, rnd() * 1.4 - 0.9, rnd() * 2 - 1).normalize(); rays.set([...eye.toArray(), 0, ...dir.toArray(), 0], i * 8); right.push(cast(eye, dir, far) ?? far); }
  const u = scene.uniforms, inputs = [scene.nodes.buffer!, scene.tris.buffer!, scene.instances.buffer!], said: string[] = [];
  for (const shared of [false, true]) try { const a = await fire(d, inputs, rays, (u.topScale!.value as THREE.Vector3).toArray(), (u.topOffset!.value as THREE.Vector3).toArray(), shared, far); let near = 0, hits = 0, dark = 0; right.forEach((t, i) => { if (Math.abs(a[i * 2]! - t) < 0.05 + t * 0.01) near++; if (a[i * 2]! < far * 0.999) hits++; if (a[i * 2 + 1]! < 0.5) dark++; }); said.push(`${shared ? "careful" : "quick"}: ${near} agree, ${hits} hit, ${dark} shaded`); } catch (e) { said.push(`${shared ? "careful" : "quick"}: ${(e as Error).message.slice(0, 120)}`); }
  return `${N} rays at the town (${right.filter((t) => t < far).length} should hit). ${said.join(". ")}.`;
}
