// What a drone is flown with: a small grey box with two sticks and a screen, held in both hands by whoever stands there.
import * as THREE from "three";
import type { Instance } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { CLASS } from "../town/materials.js";
import type { Person } from "../town/person.js";
import { Joint, STUFF, traced } from "./build.js";
const F = new THREE.Vector3(), L = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
export class Remote {
  readonly root = new THREE.Group(); private readonly prev = { value: new THREE.Matrix4() }; private readonly rays: Instance[] = []; private who: Person | null = null; private up = 0;
  constructor(v: Viewer) {
    // Its own axes: x to the holder's left, y up out of its face, z away from them.
    const j = new Joint("remote"); j.pebble("dark", [0, 0, 0], [0.082, 0.017, 0.050], 24, 0.55); for (const s of [-1, 1]) { j.pebble("dark", [s * 0.062, -0.012, -0.030], [0.022, 0.018, 0.040], 14, 0.8); j.tube("steel", [s * 0.045, 0.012, 0.004], [s * 0.045, 0.034, 0.004], 0.0022, 8); j.pebble("rubber", [s * 0.045, 0.035, 0.004], [0.006, 0.003, 0.006], 10); j.strut("dark", [s * 0.050, 0.004, 0.045], [s * 0.066, 0.030, 0.120], 0.016, 0.006); }
    j.box("black", [0, 0.040, 0.064], [0.072, 0.040, 0.004], 0.35); j.box("pane", [0, 0.0405, 0.0592], [0.067, 0.035, 0.0006], 0.35);
    const parts = j.parts(); for (const p of parts) { const s = STUFF[p.mat]!, mat = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.rough }); patchSurface(mat, { colour: s.colour, roughness: s.rough, metalness: 0, detail: "none", metres: 1, class: CLASS.plain, more: 0, car: [0, 0, 0, 0] }, null, v.surface); patchGbuffer(mat, v.surface, this.prev); const m = new THREE.Mesh(p.geometry, mat); m.userData.pair = { rays: mat, maps: mat }; m.matrixAutoUpdate = false; p.geometry.computeBoundingSphere(); this.root.add(m); }
    this.root.matrixAutoUpdate = false; this.root.visible = false; const t = traced(parts, (m) => STUFF[m]!.colour), put = t && v.rays.place(t.structure, t.quant); if (put) this.rays.push({ structure: put, matrix: this.root.matrixWorld });
  }
  /** Hold it up in front, or, with nobody, put it away and let their hands drop. Called before that person's own step. */
  held(p: Person | null, dt: number): void {
    if (this.who && this.who !== p) { this.who.walker.grip = 0; this.up = 0; } this.who = p; const first = !this.root.visible; this.root.visible = p !== null; if (!p) return; this.up += (1 - this.up) * (1 - Math.exp(-6 * dt)); const w = p.walker, k = p.sex === "m" ? 1 : 0.93;
    F.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)); L.set(F.z, 0, -F.x); C.copy(p.at).addScaledVector(F, 0.31 * k); C.y += 1.07 * k; for (const s of [0, 1] as const) w.hands[s]!.copy(C).addScaledVector(L, (s ? -1 : 1) * 0.10).addScaledVector(F, -0.12).setY(C.y - 0.012); w.grip = this.up;
    const tip = 0.35, y = new THREE.Vector3(0, Math.cos(tip), 0).addScaledVector(F, -Math.sin(tip)), z = F.clone().multiplyScalar(Math.cos(tip)).setY(Math.sin(tip)); M.makeBasis(L, y, z).setPosition(C); this.prev.value.copy(this.root.matrixWorld); this.root.matrix.copy(M); this.root.updateMatrixWorld(true); if (first) this.prev.value.copy(this.root.matrixWorld);
  }
  instances(): Instance[] { return this.root.visible ? this.rays : []; }
}
