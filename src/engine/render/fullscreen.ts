// One full-screen triangle pair, drawn with a shader into a target: the shape
// of every post step (AO, bloom). Each owns its scene so a pass can compile it
// ahead, and none walks a matrix (the quad's vertices are already clip space).

import * as THREE from "three";

export const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export class FullscreenQuad {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly mesh: THREE.Mesh;

  constructor(material?: THREE.Material) {
    this.scene.matrixWorldAutoUpdate = false;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  set material(material: THREE.Material) {
    this.mesh.material = material;
  }

  /** Draw `material` into `target` (null: the canvas). */
  draw(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  async compile(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): Promise<void> {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    await renderer.compileAsync(this.scene, this.camera);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
  }
}

/** A half-float colour target for a post step: linear, filtered, unmultisampled, no depth. */
export function postTarget(name: string): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: false,
  });
  target.texture.name = name;
  return target;
}
