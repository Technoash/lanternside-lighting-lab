// A weapon as it is drawn and as the rays meet it: one mesh for each stiff piece, each with a material of its own because where it was
// a frame ago is part of that. The same shapes go to the ray structures, so a weapon is reflected, throws a shadow and is lit like all else.
import * as THREE from "three";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { partAt } from "./handling.js";
import type { Part } from "./kit.js";
import type { Model } from "./model.js";
import { ARMS } from "./steel.wgsl.js";
interface Bit { part: Part; mesh: THREE.Mesh; prev: { value: THREE.Matrix4 }; placed: Placed | null; m: THREE.MeshStandardMaterial }
const placed = new WeakMap<Part, Placed | null>(), MM = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001), M = new THREE.Matrix4().makeScale(1000, 1000, 1000), T = new THREE.Matrix4();
/** A piece's place in the rays, once however many of it there are. */
/** All the pieces of one weapon end to end, so that they do not each take rows of their own; asked again when there was no room. */ const together = (v: Viewer, parts: Part[]): void => { const l = parts.filter((p) => !placed.get(p)), got = l.length ? v.rays.placeAll(l.map((p) => p.structure)) : null; got?.forEach((r, i) => placed.set(l[i]!, r)); };
export const inRays = (v: Viewer, p: Part): Placed | null => { let r = placed.get(p); if (r === undefined) placed.set(p, (r = v.rays.place(p.structure.structure, p.structure.quant))); return r; };
/** What weapons and their litter are painted by: `more` picks the branch in steel.wgsl.ts, `at` is the muzzle's end of it in millimetres. */
export const steel = (v: Viewer, more = ARMS, at = 0): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }); patchSurface(m, { colour: [1, 1, 1], roughness: 0.5, metalness: 0, detail: "none", metres: 1, class: 0, more, car: [at, 0, 0, 0] }, null, v.surface); return m; };
export class Prop {
  readonly root = new THREE.Group(); private readonly bits: Bit[] = []; private fresh = true; /** How hot its barrel is, 0 to 1. */ heat = 0; readonly hidden = new Set<string>(); private readonly seen: Instance[] = [];
  constructor(v: Viewer, readonly model: Model) {
    together(v, model.parts);
    for (const part of model.parts) { const m = steel(v, model.skin ?? ARMS, model.muzzle[2]), prev = { value: new THREE.Matrix4() }; patchGbuffer(m, v.surface, prev); const mesh = new THREE.Mesh(part.geometry, m); mesh.userData.pair = { rays: m, maps: m }; /* Not looked at through its own scope. */ mesh.userData.own = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; mesh.receiveShadow = true; this.root.add(mesh); this.bits.push({ part, mesh, prev, placed: inRays(v, part), m }); }
    this.root.visible = false;
  }
  get on(): boolean { return this.root.visible; }
  show(on: boolean): void { if (on && !this.root.visible) this.fresh = true; this.root.visible = on; }
  /** Where a piece is in the world, metres. */ at(name: string): THREE.Matrix4 | null { return this.bits.find((b) => b.part.name === name)?.mesh.matrixWorld ?? null; }
  /** Put it somewhere, with its joints as they stand. */
  put(at: THREE.Matrix4, how: { joints: Record<string, number>; loose: Record<string, number[]> }): void {
    for (const b of this.bits) { const w = b.mesh.matrixWorld; if (!this.fresh) b.prev.value.copy(w); w.copy(at).multiply(MM).multiply(partAt(this.model, b.part.name, how, T)).multiply(M); b.mesh.matrix.copy(w); if (this.fresh) b.prev.value.copy(w); b.mesh.visible = !this.hidden.has(b.part.name); b.m.userData.slip = this.heat; } this.fresh = false;
  }
  instances(): Instance[] { this.seen.length = 0; if (this.root.visible) for (const b of this.bits) if (b.placed && b.mesh.visible) this.seen.push({ structure: b.placed, matrix: b.mesh.matrixWorld }); return this.seen; }
}
