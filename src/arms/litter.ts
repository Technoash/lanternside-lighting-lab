// What shooting leaves lying about: marks in what was hit, and cases on the ground.
import * as THREE from "three";
import { patchGbuffer } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import type { Town } from "../town/town.js";
import { Piece, type Part } from "./kit.js";
import { Mark } from "./marks.wgsl.js";
import { steel } from "./prop.js";
import type { Met } from "./shot.js";
import { Dice } from "./spring.js";
import { ARMS, MARK } from "./steel.wgsl.js";
const MARKS = 512, X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), E = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
const KIND: Record<string, [Mark, number]> = { metal: [Mark.metal, 0.021], paintedmetal: [Mark.metal, 0.021], wood: [Mark.wood, 0.034], bark: [Mark.wood, 0.04], glass: [Mark.glass, 0.16], dirt: [Mark.soil, 0.06], grass: [Mark.soil, 0.055], sand: [Mark.soil, 0.07], mud: [Mark.soil, 0.05], gravel: [Mark.soil, 0.05], snow: [Mark.soil, 0.05], plaster: [Mark.plaster, 0.05], brick: [Mark.plaster, 0.042], default: [Mark.stone, 0.042] }, NONE = new Set(["water", "foliage", "cloth", "carpet", "body"]);
export class Marks {
  readonly mesh: THREE.InstancedMesh; private next = 0; readonly dice = new Dice(9181);
  constructor(v: Viewer, private readonly town: Town) {
    const g = new THREE.PlaneGeometry(2, 2); g.deleteAttribute("uv"); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(16).fill(255), 4, true)); const m = steel(v, MARK); m.polygonOffset = true; m.polygonOffsetFactor = -1.5; m.polygonOffsetUnits = -24; m.side = THREE.DoubleSide;
    this.mesh = new THREE.InstancedMesh(g, m, MARKS); this.mesh.userData.pair = { rays: m, maps: m }; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false;
  }
  /** One round's. */ of(m: Met, wide = 0.0076): void { if (NONE.has(m.kind) || (m.what && !(m.what as { still?: boolean }).still)) return; const [kind, size] = KIND[m.kind] ?? KIND.default!; if (m.did === "skipped") this.put(m.at, m.normal, Mark.cut, size * 2.2, m.way); else this.put(m.at, m.normal, kind, size * (0.75 + 0.5 * this.dice.next()) * Math.sqrt(wide / 0.0076)); if (m.did === "through" && m.out && kind !== Mark.glass) this.put(m.out.clone().addScaledVector(m.way, -0.003), m.normal.clone().negate(), kind === Mark.stone ? Mark.plaster : kind, size * 1.35); }
  put(at: THREE.Vector3, n: THREE.Vector3, kind: Mark, size: number, along?: THREE.Vector3): void {
    n = n.clone().normalize(); if (along) X.copy(along).addScaledVector(n, -along.dot(n)).normalize(); else if (kind === Mark.wood && Math.abs(n.y) < 0.9) X.crossVectors(DOWN, n).normalize(); else { const a = this.dice.next() * 6.283; X.set(Math.cos(a), Math.sin(a * 1.7), Math.sin(a)); X.addScaledVector(n, -X.dot(n)).normalize(); } if (!(X.lengthSq() > 0.5)) X.set(1, 0, 0); Y.crossVectors(n, X).normalize();
    // It must not hang over an edge: as much of it as the surface under it has room for.
    let s = size; if (size > 0.05) for (let t = 0; t < 4 && s > 0.03; t++) { let whole = true; for (let i = 0; i < 6 && whole; i++) { const a = (i / 6) * 6.283; P.copy(at).addScaledVector(X, Math.cos(a) * s).addScaledVector(Y, Math.sin(a) * s).addScaledVector(n, 0.05); const h = this.town.cast(P, Q.copy(n).negate(), 0.08) ?? this.town.pane(P, Q, 0.08); whole = h !== null; } if (whole) break; s *= 0.66; }
    const i = this.next++ % MARKS, a = this.mesh.instanceMatrix.array as Float32Array; P.copy(at).addScaledVector(n, 0.0012); a.set([X.x * s, X.y * s, X.z * s, 0, Y.x * s, Y.y * s, Y.z * s, kind, n.x, n.y, n.z, this.dice.next(), P.x, P.y, P.z, 1], i * 16); this.mesh.count = Math.min(MARKS, this.next); this.mesh.instanceMatrix.needsUpdate = true;
  }
}
interface Case { mesh: THREE.Mesh; prev: { value: THREE.Matrix4 }; at: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; spin: THREE.Vector3; still: number; hits: number; long: number; wide: number; settled: boolean }
/** Brass, or a shell's plastic and brass: [radius, neck, body, shoulder, length] in millimetres. */
export function emptyCase(name: string, r: number, neck: number, body: number, shoulder: number, long: number, plastic = false): Part {
  const p = new Piece(name, "brass"); p.with([0, 0, long / 2], [0, 0, 0], (q) => { if (plastic) { q.of("brass", 0.3).lathe([[0, 0], [0, r], [-1.6, r], [-1.8, r * 0.95], [-11, r * 0.95], [-11, r * 0.9]], 18, 0.15); q.of("red", 0.2).lathe([[-10.5, r * 0.92], [-long, r * 0.90], [-long, r * 0.8]], 18, 0.2); } else q.of("brass", 0.3).lathe([[0, 0], [0, r * 0.94], [-1.2, r], [-1.6, r * 0.86], [-2.8, r * 0.86], [-3.4, r * 0.985], [-body, r * 0.93], [-shoulder, neck], [-long, neck]], 16, 0.12); q.of("dark", 0).lathe([[-long + 0.1, neck * 0.86], [-long + 0.1, 0]].reverse() as [number, number][], 12, 0); q.of("copper", 0).lathe([[0.03, 0], [0.03, r * 0.42]].reverse() as [number, number][], 12, 0); }); return p.build();
}
export class Cases {
  readonly root = new THREE.Group(); private readonly free: Case[] = []; private readonly all: Case[] = []; private readonly dice = new Dice(5519); /** It has touched something: how hard, and what. */ onLand: (at: THREE.Vector3, hard: number, mat: string, plastic: boolean) => void = () => {};
  constructor(private readonly v: Viewer, private readonly town: Town) {}
  throw(part: Part, at: THREE.Vector3, v: THREE.Vector3, q: THREE.Quaternion, spin: THREE.Vector3): void {
    let c: Case; if (this.all.length < 72) { const m = steel(this.v, ARMS), prev = { value: new THREE.Matrix4() }; patchGbuffer(m, this.v.surface, prev); const mesh = new THREE.Mesh(part.geometry, m); mesh.userData.pair = { rays: m, maps: m }; mesh.matrixAutoUpdate = false; this.root.add(mesh); c = { mesh, prev, at: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), spin: new THREE.Vector3(), still: 0, hits: 0, long: 0, wide: 0, settled: false }; } else c = this.all.shift()!;
    c.mesh.geometry = part.geometry; const b = part.geometry.boundingBox ?? (part.geometry.computeBoundingBox(), part.geometry.boundingBox!); c.long = (b.max.z - b.min.z) / 2; c.wide = b.max.x; c.at.copy(at); c.v.copy(v); c.q.copy(q); c.spin.copy(spin); c.still = c.hits = 0; c.settled = false; this.all.push(c); this.place(c); c.prev.value.copy(c.mesh.matrixWorld);
  }
  private place(c: Case): void { c.mesh.matrixWorld.compose(c.at, c.q, ONE); c.mesh.matrix.copy(c.mesh.matrixWorld); }
  step(dt: number): void {
    for (const c of this.all) {
      if (c.settled) { if (c.still++ < 2) c.prev.value.copy(c.mesh.matrixWorld); continue; } c.prev.value.copy(c.mesh.matrixWorld); c.v.y -= 9.81 * dt; c.v.multiplyScalar(Math.exp(-0.25 * dt)); const l = c.v.length() * dt; if (l > 1e-6) { P.copy(c.v).normalize(); const r = c.wide * 1.0, h = this.town.cast(c.at, P, l + r); if (h) {
        const n = h.normal; if (n.dot(P) > 0) n.negate(); const into = -c.v.dot(n); c.at.addScaledVector(P, Math.max(0, h.distance - r)); c.hits++; if (into > 0.25 && c.hits < 5) this.onLand(c.at, into, h.mat, false); const back = into > 0.45 ? 0.32 + 0.18 * this.dice.next() : 0; c.v.addScaledVector(n, (1 + back) * into); c.v.multiplyScalar(0.72); if (back) { c.v.x += this.dice.soft() * 0.35 * into * 0.4; c.v.z += this.dice.soft() * 0.35 * into * 0.4; c.spin.set(this.dice.soft(), this.dice.soft(), this.dice.soft()).multiplyScalar(9 + 12 * into); }
        // Lying on it: its length along the ground, rolling to a stop.
        if (!back && n.y > 0.5) { X.set(0, 0, 1).applyQuaternion(c.q); Y.copy(X).addScaledVector(n, -X.dot(n)); if (Y.lengthSq() < 1e-4) Y.set(1, 0, 0); Y.normalize(); QA.setFromUnitVectors(X, Y); QB.identity().slerp(QA, Math.min(1, dt * 22)); c.q.premultiply(QB); c.spin.multiplyScalar(0.6); c.v.multiplyScalar(Math.exp(-dt * 5)); if (c.v.length() < 0.05 && X.dot(Y) > 0.999) { c.settled = true; c.still = 0; this.rest(c, n); this.place(c); continue; } }
      } else c.at.addScaledVector(c.v, dt); } const s = c.spin.length(); if (s > 0.01) c.q.premultiply(QA.setFromAxisAngle(E.copy(c.spin).divideScalar(s), s * dt)); this.place(c);
    }
  }
  /** Exactly on what is under it. */ private rest(c: Case, n: THREE.Vector3): void { P.copy(c.at).addScaledVector(n, 0.05); const h = this.town.cast(P, Q.copy(n).negate(), 0.2); if (h) c.at.copy(P).addScaledVector(n, -(h.distance - c.wide * 0.96)); }
}
const ONE = new THREE.Vector3(1, 1, 1), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
