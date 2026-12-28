// Eye adaptation: the frame's average brightness, measured on the GPU and
// followed slowly, scales the exposure toward a key. Noon sun and a street at
// dusk come out nearer each other than their light does, and walking into a
// mall or a tunnel opens the eye up over a second or two, as it does.
//
// Partial by design (`STRENGTH` < 1): a night still reads darker than a day.
// The measure is a log-average (one tiny target's mip chain), so the sun's disc
// or a lamp cannot swing it, and nothing is read back to the CPU
// (docs/engine/rendering.md#eye-adaptation).

import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX } from "./fullscreen.js";

/** The measure's size: 64² is 7 mips to one texel. */
const SIZE = 64;
const TOP_MIP = Math.log2(SIZE);
/** The exposed log-average the eye settles on. */
export const EXPOSURE_KEY = 0.2;
/** How much of the way to the key it goes: 0 none, 1 every frame the same brightness. */
export const EXPOSURE_STRENGTH = 0.6;
/** The most it may open up or stop down, against the world's own exposure. */
export const EXPOSURE_RANGE: [number, number] = [0.4, 2.0];
/** Per second, how quickly the eye follows (1 - e^(-rate·dt) of the gap each frame). */
const RATE = 1.6;

const MEASURE = /* glsl */ `
uniform sampler2D source;
uniform vec2 texel;
varying vec2 vUv;
void main() {
  // Four taps of the full frame per texel, as luminance, in log.
  vec3 c = texture2D(source, vUv + texel * vec2(-0.25, -0.25)).rgb + texture2D(source, vUv + texel * vec2(0.25, -0.25)).rgb
         + texture2D(source, vUv + texel * vec2(-0.25, 0.25)).rgb + texture2D(source, vUv + texel * vec2(0.25, 0.25)).rgb;
  float l = dot(c * 0.25, vec3(0.2126, 0.7152, 0.0722));
  // The centre counts more than the edges: what is looked at, not the sky over it.
  vec2 q = vUv * 2.0 - 1.0;
  float w = 1.0 - 0.5 * dot(q, q) * 0.5;
  gl_FragColor = vec4(log(clamp(l, 1e-4, 64.0)) * w, w, 0.0, 1.0);
}
`;

const ADAPT = /* glsl */ `
uniform sampler2D measure;
uniform sampler2D previous;
uniform float blend;
varying vec2 vUv;
void main() {
  vec2 m = textureLod(measure, vec2(0.5), ${TOP_MIP.toFixed(1)}).rg;
  float now = m.r / max(m.g, 1e-4);
  float before = texture2D(previous, vec2(0.5)).r;
  gl_FragColor = vec4(mix(before, now, blend), 0.0, 0.0, 1.0);
}
`;

function tinyTarget(name: string, size: number, mipmaps: boolean): THREE.WebGLRenderTarget {
  const target = new THREE.WebGLRenderTarget(size, size, {
    // Half float where it is mip-filtered (float32 is not filterable everywhere).
    type: mipmaps ? THREE.HalfFloatType : THREE.FloatType,
    depthBuffer: false,
    minFilter: mipmaps ? THREE.LinearMipmapLinearFilter : THREE.NearestFilter,
    magFilter: mipmaps ? THREE.LinearFilter : THREE.NearestFilter,
    generateMipmaps: mipmaps,
  });
  target.texture.name = name;
  return target;
}

export class AutoExposure {
  enabled = false;
  private readonly quad = new FullscreenQuad();
  private readonly measure = tinyTarget("exposure measure", SIZE, true);
  private adapted = [tinyTarget("exposure a", 1, false), tinyTarget("exposure b", 1, false)];
  private readonly measureMaterial = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: MEASURE,
    uniforms: { source: { value: null }, texel: { value: new THREE.Vector2() } },
    depthTest: false,
    depthWrite: false,
  });
  private readonly adaptMaterial = new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX,
    fragmentShader: ADAPT,
    uniforms: { measure: { value: this.measure.texture }, previous: { value: null }, blend: { value: 1 } },
    depthTest: false,
    depthWrite: false,
  });
  private last = -1;
  private snap = true;

  /** The adapted log-luminance, 1 × 1, linear and unexposed: the output pass reads it. */
  get texture(): THREE.Texture {
    return this.adapted[0]!.texture;
  }

  /** Jump straight to the next frame's measure: a load, a teleport. */
  reset(): void {
    this.snap = true;
  }

  render(renderer: THREE.WebGLRenderer, source: THREE.Texture): void {
    if (!this.enabled) {
      return;
    }
    const now = performance.now() / 1000;
    const dt = this.last < 0 ? 0 : Math.min(now - this.last, 0.5);
    this.last = now;
    this.measureMaterial.uniforms.source!.value = source;
    this.measureMaterial.uniforms.texel!.value.set(1 / SIZE, 1 / SIZE);
    this.quad.draw(renderer, this.measureMaterial, this.measure);
    const [into, from] = [this.adapted[1]!, this.adapted[0]!];
    this.adaptMaterial.uniforms.previous!.value = from.texture;
    this.adaptMaterial.uniforms.blend!.value = this.snap ? 1 : 1 - Math.exp(-RATE * dt);
    this.snap = false;
    this.quad.draw(renderer, this.adaptMaterial, into);
    this.adapted = [into, from];
  }

  /** The adapted log-average now, for the console: reads one texel back. */
  read(renderer: THREE.WebGLRenderer): number {
    const out = new Float32Array(4);
    renderer.readRenderTargetPixels(this.adapted[0]!, 0, 0, 1, 1, out);
    return Math.exp(out[0]!);
  }

  async prewarm(renderer: THREE.WebGLRenderer): Promise<void> {
    await this.quad.compile(renderer, this.measureMaterial, this.measure);
    await this.quad.compile(renderer, this.adaptMaterial, this.adapted[1]!);
  }

  dispose(): void {
    this.quad.dispose();
    this.measure.dispose();
    this.adapted.forEach((t) => t.dispose());
    this.measureMaterial.dispose();
    this.adaptMaterial.dispose();
  }
}

/** GLSL for the output pass: the factor the adapted average asks of the exposure. */
export const ADAPTATION_GLSL = /* glsl */ `
uniform sampler2D adaptLum;
float adaptation() {
  float avg = exp(texture2D(adaptLum, vec2(0.5)).r) * toneMappingExposure;
  return clamp(pow(${EXPOSURE_KEY.toFixed(3)} / max(avg, 1e-4), ${EXPOSURE_STRENGTH.toFixed(3)}), ${EXPOSURE_RANGE[0].toFixed(3)}, ${EXPOSURE_RANGE[1].toFixed(3)});
}
`;
