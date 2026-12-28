// The offscreen frames. "rays" mode fills a surface buffer (what is there, not how
// it is lit); "maps" mode fills the game's own 4× multisampled lit frame.
import * as THREE from "three";
export const VIEW_DEPTH_GLSL = /* glsl */ `
float viewDepthOf(float stored, vec2 nearFar) { float d = stored * 2.0 - 1.0; return 2.0 * nearFar.x * nearFar.y / (nearFar.y + nearFar.x - d * (nearFar.y - nearFar.x)); }
`;
const depth = (): THREE.DepthTexture => new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
export class FrameTarget {
  readonly target: THREE.WebGLRenderTarget;
  readonly resolution = new THREE.Vector2(1, 1);
  constructor(samples: number, surface: boolean) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { count: surface ? 2 : 1, type: THREE.HalfFloatType, samples, depthTexture: depth(), minFilter: surface ? THREE.NearestFilter : THREE.LinearFilter, magFilter: surface ? THREE.NearestFilter : THREE.LinearFilter });
    if (surface) this.target.textures[0]!.type = THREE.UnsignedByteType;
  }
  get colour(): THREE.Texture { return this.target.texture; }
  /** xy: octahedral world normal; zw: how far the surface moved on screen since the last frame, in uv. */
  get motion(): THREE.Texture { return this.target.textures[1]!; }
  get depth(): THREE.DepthTexture { return this.target.depthTexture!; }
  setSize(w: number, h: number): void { if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h); this.resolution.set(w, h); }
}
/** Two or more half-float layers written together, kept as this frame and last. */
export class History {
  private pair: THREE.WebGLRenderTarget[];
  constructor(count: number, filter: THREE.MagnificationTextureFilter = THREE.LinearFilter) { this.pair = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { count, type: THREE.HalfFloatType, depthBuffer: false, minFilter: filter, magFilter: filter })); }
  get write(): THREE.WebGLRenderTarget { return this.pair[0]!; }
  get read(): THREE.WebGLRenderTarget { return this.pair[1]!; }
  swap(): void { this.pair.reverse(); }
  setSize(w: number, h: number): boolean { if (this.write.width === w && this.write.height === h) return false; for (const t of this.pair) t.setSize(w, h); return true; }
}
