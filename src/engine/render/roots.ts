import type * as THREE from "three";
/** The only thing that adds to or removes from the scene (as the game's render/roots.ts). */
export class SceneRoots {
  constructor(readonly scene: THREE.Scene) {}
  keep(...roots: THREE.Object3D[]): void { this.scene.add(...roots); }
  drop(...roots: THREE.Object3D[]): void { this.scene.remove(...roots); }
}
