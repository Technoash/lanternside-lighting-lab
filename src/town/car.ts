// A small coupe: a body lofted along its length, with glass, wheels and lamps. The
// same triangles are drawn and traced; the whole car is five instances to a ray.
import * as THREE from "three";
import { buildStructure, pack565, type Quant, type Structure } from "../engine/rays/format.js";
import { CLASS, specOf } from "./materials.js";
type V = [number, number, number];
export interface CarPart { mat: string; geometry: THREE.BufferGeometry }
class Shell {
  private readonly by = new Map<string, number[]>();
  tri(mat: string, a: V, b: V, c: V): void { let l = this.by.get(mat); if (!l) this.by.set(mat, (l = [])); l.push(...a, ...b, ...c); }
  quad(mat: string, a: V, b: V, c: V, d: V): void { this.tri(mat, a, b, c); this.tri(mat, a, c, d); }
  parts(smooth: number): CarPart[] {
    return [...this.by].map(([mat, p]) => {
      const pos = new Float32Array(p), n = pos.length / 3, nrm = new Float32Array(pos.length), face: THREE.Vector3[] = [], at = new Map<string, number[]>(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
      for (let i = 0; i < n; i += 3) { A.fromArray(pos, i * 3); B.fromArray(pos, i * 3 + 3); C.fromArray(pos, i * 3 + 6); face.push(B.sub(A).cross(C.sub(A)).normalize().clone()); }
      for (let i = 0; i < n; i++) { const k = `${pos[i * 3]!.toFixed(3)},${pos[i * 3 + 1]!.toFixed(3)},${pos[i * 3 + 2]!.toFixed(3)}`; (at.get(k) ?? at.set(k, []).get(k)!).push(i); }
      for (const l of at.values()) for (const i of l) { const f = face[Math.floor(i / 3)]!; A.set(0, 0, 0); for (const j of l) { const g = face[Math.floor(j / 3)]!; if (g.dot(f) > smooth) A.add(g); } A.normalize().toArray(nrm, i * 3); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3)); return { mat, geometry: g };
    });
  }
}
/** Stations along the car, nose (-z) to tail: z, floor, waist and shoulder heights, half widths, roof height and half width (0: no cabin). */
const S = [
  [-2.12, 0.3, 0.52, 0.6, 0.62, 0, 0], [-2.02, 0.2, 0.56, 0.68, 0.78, 0, 0], [-1.6, 0.17, 0.62, 0.77, 0.86, 0, 0], [-1.0, 0.17, 0.66, 0.84, 0.88, 0, 0], [-0.75, 0.17, 0.67, 0.87, 0.88, 0.88, 0.7],
  [-0.1, 0.17, 0.68, 0.88, 0.89, 1.27, 0.56], [0.5, 0.17, 0.69, 0.89, 0.89, 1.31, 0.56], [1.0, 0.17, 0.7, 0.92, 0.89, 1.22, 0.55], [1.65, 0.19, 0.7, 0.95, 0.87, 0.96, 0.6], [2.02, 0.24, 0.66, 0.9, 0.82, 0, 0], [2.12, 0.34, 0.6, 0.8, 0.72, 0, 0],
] as const;
function body(): CarPart[] {
  const s = new Shell();
  const ring = (i: number): V[] => { const [z, f, w, h, x] = S[i]!; return [[-x * 0.9, f, z], [-x, f + 0.14, z], [-x * 1.02, w, z], [-x * 0.93, h, z], [-x * 0.5, h + 0.035, z], [0, h + 0.05, z], [x * 0.5, h + 0.035, z], [x * 0.93, h, z], [x * 1.02, w, z], [x, f + 0.14, z], [x * 0.9, f, z]]; };
  const wheel = (z: number): boolean => Math.min(Math.abs(z + 1.32), Math.abs(z - 1.3)) < 0.36;
  for (let i = 0; i + 1 < S.length; i++) {
    const steps = 8;
    for (let k = 0; k < steps; k++) {
      const a = ring(i), b = ring(i + 1), mix = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], t0 = k / steps, t1 = (k + 1) / steps;
      const A = a.map((p, j) => mix(p, b[j]!, t0)), B = a.map((p, j) => mix(p, b[j]!, t1)), mid = (A[0]![2] + B[0]![2]) / 2;
      for (let j = 0; j + 1 < A.length; j++) {
        const low = j === 0 || j === 9; let arch = (j === 0 || j === 1 || j === 8 || j === 9) && wheel(mid) && Math.abs(A[j]![0]) > 0.6;
        const lift = (p: V): V => { const d = Math.min(Math.abs(p[2] + 1.32), Math.abs(p[2] - 1.3)); return d < 0.37 ? [p[0], Math.max(p[1], 0.31 + Math.sqrt(Math.max(0, 0.137 - d * d))), p[2]] : p; };
        const q = arch ? [lift(A[j]!), lift(B[j]!), lift(B[j + 1]!), lift(A[j + 1]!)] : [A[j]!, B[j]!, B[j + 1]!, A[j + 1]!]; arch = false;
        s.quad(low ? "car.dark" : "car.paint", q[0]!, q[1]!, q[2]!, q[3]!);
      }
      s.quad("car.dark", A[10]!, B[10]!, B[0]!, A[0]!);
    }
  }
  for (const [i, tail] of [[0, false], [S.length - 1, true]] as const) { const r = ring(i), z = S[i]![0], c: V = [0, 0.5, z]; for (let j = 0; j + 1 < r.length; j++) { if (tail) s.tri("car.paint", c, r[j + 1]!, r[j]!); else s.tri("car.paint", c, r[j]!, r[j + 1]!); } if (tail) s.tri("car.dark", c, r[0]!, r[10]!); else s.tri("car.dark", c, r[10]!, r[0]!); }
  // The cabin: glass all round, a painted roof and pillars.
  const cab = (i: number): V[] => { const [z, , , h, x, r, rx] = S[i]!; return [[-x * 0.9, h - 0.01, z], [-rx, r, z], [-rx * 0.6, r + 0.04, z], [rx * 0.6, r + 0.04, z], [rx, r, z], [x * 0.9, h - 0.01, z]]; };
  for (let i = 4; i < 8; i++) { const a = cab(i), b = cab(i + 1); for (let j = 0; j < 5; j++) { const roof = j > 0 && j < 4 && (i === 5 || i === 6), pillar = i === 7 && (j === 0 || j === 4); s.quad(roof || pillar ? "car.paint" : "car.glass", a[j]!, b[j]!, b[j + 1]!, a[j + 1]!); } }
  for (const x of [-1, 1]) {
    const lamp = (mat: string, z: number, y: number, w: number, h: number, x0: number, sign: number): void => { const a: V = [x * x0, y, z], b: V = [x * (x0 + w), y, z - sign * 0.06], c: V = [x * (x0 + w), y + h, z - sign * 0.06], d: V = [x * x0, y + h, z]; if (x * sign > 0) s.quad(mat, a, b, c, d); else s.quad(mat, b, a, d, c); };
    lamp("car.head", -2.2, 0.5, 0.26, 0.1, 0.36, -1); lamp("car.tail", 2.215, 0.62, 0.28, 0.09, 0.36, 1);
// Mirrors: a solid housing, on an arm that reaches into the door.
    const box = (mat: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => { const [l, r] = x0 < x1 ? [x0, x1] : [x1, x0], p = (i: number, j: number, k: number): V => [i ? r : l, j ? y1 : y0, k ? z1 : z0]; s.quad(mat, p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)); s.quad(mat, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)); s.quad(mat, p(0, 1, 0), p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)); s.quad(mat, p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)); s.quad(mat, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0)); s.quad(mat, p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)); };
    box("car.paint", x * 0.92, x * 1.09, 0.92, 1.04, -0.64, -0.55); box("car.glass", x * 0.935, x * 1.075, 0.935, 1.025, -0.56, -0.545); box("car.dark", x * 0.74, x * 0.96, 0.86, 0.94, -0.62, -0.57);
  }
  return s.parts(0.72);
}
function wheel(): CarPart[] {
  const s = new Shell(), N = 28, R = 0.31, w = 0.11, at = (i: number, r: number, x: number): V => { const a = (i / N) * Math.PI * 2; return [x, Math.cos(a) * r, Math.sin(a) * r]; };
  for (let i = 0; i < N; i++) {
    s.quad("car.dark", at(i, R, -w), at(i, R, w), at(i + 1, R, w), at(i + 1, R, -w));
    for (const x of [-w, w]) { const f = (m: string, a: V, b: V, c: V, d: V): void => (x > 0 ? s.quad(m, a, b, c, d) : s.quad(m, d, c, b, a)); f("car.dark", at(i, 0.21, x), at(i + 1, 0.21, x), at(i + 1, R, x), at(i, R, x)); f("car.rim", at(i, 0.18, x * 0.95), at(i + 1, 0.18, x * 0.95), at(i + 1, 0.21, x), at(i, 0.21, x)); f(i % 4 < 2 ? "car.rim" : "car.dark", at(i, 0.03, x * 0.8), at(i + 1, 0.03, x * 0.8), at(i + 1, 0.18, x * (i % 4 < 2 ? 0.92 : 0.5)), at(i, 0.18, x * (i % 4 < 2 ? 0.92 : 0.5))); }
  }
  return s.parts(0.8);
}
/** A part list as a ray structure, in the same format as a map tile's. */
function trace(parts: CarPart[]): { structure: Structure; quant: Quant } {
  const box = new THREE.Box3(); for (const p of parts) { p.geometry.computeBoundingBox(); box.union(p.geometry.boundingBox!); }
  const quant: Quant = { min: box.min.toArray(), size: box.max.clone().sub(box.min).toArray() }, n = parts.reduce((k, p) => k + p.geometry.getAttribute("position").count, 0);
  const positions = new Uint16Array(n * 3), index = new Uint32Array(n), attributes = new Uint16Array(n); let v = 0;
  for (const p of parts) { const a = p.geometry.getAttribute("position").array, s = specOf(p.mat); for (let i = 0; i < a.length / 3; i++, v++) { for (let k = 0; k < 3; k++) positions[v * 3 + k] = Math.round(((a[i * 3 + k]! - quant.min[k]!) / quant.size[k]!) * 65535); index[v] = v; attributes[v] = [pack565(...s.colour), s.class === CLASS.glow ? CLASS.plain : s.class, 0][v % 3]!; } }
  return { structure: buildStructure({ positions, stride: 3, index, attributes }, quant).structure, quant };
}
export function makeCar(): { body: CarPart[]; wheel: CarPart[]; bodyRays: ReturnType<typeof trace>; wheelRays: ReturnType<typeof trace> } { const b = body(), w = wheel(); return { body: b, wheel: w, bodyRays: trace(b), wheelRays: trace(w) }; }
export const WHEELS: V[] = [[-0.8, 0.31, -1.32], [0.8, 0.31, -1.32], [-0.8, 0.31, 1.3], [0.8, 0.31, 1.3]];
