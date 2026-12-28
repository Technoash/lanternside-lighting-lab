// Screen-space ambient occlusion from the frame's depth alone, at half
// resolution: the creases, kerbs, alleys and undersides the hemisphere of sky
// light cannot reach. No normal buffer (that would be a second scene draw, which
// the pipeline exists to avoid): the normal is rebuilt from neighbouring depths.
// The estimator is the Alchemy one (McGuire et al. 2011), then a depth-aware
// blur. The output pass multiplies it into the linear colour before tone mapping
// (docs/engine/rendering.md#ambient-occlusion).

import * as THREE from "three";
import { FullscreenQuad, FULLSCREEN_VERTEX, postTarget } from "./fullscreen.js";
import type { FrameTarget } from "./target.js";

const VIEW_GLSL = /* glsl */ `
uniform sampler2D frameDepth;
uniform mat4 projInverse;
vec3 viewPosAt(vec2 uv) {
  float d = texture2D(frameDepth, uv).x;
  vec4 p = projInverse * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}
`;

const AO_FRAGMENT = /* glsl */ `
${VIEW_GLSL}
uniform vec2 texel;      // one full-resolution pixel in uv
uniform float radius;    // metres
uniform float projScale; // pixels per metre at 1 m depth, for the half-res target
uniform float strength;
uniform float fadeEnd;   // metres: none beyond
varying vec2 vUv;

#ifndef SAMPLES
#define SAMPLES 8
#endif

float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  float d = texture2D(frameDepth, vUv).x;
  if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPosAt(vUv);
  // The normal from whichever neighbour on each axis is nearer in depth, so a
  // silhouette does not bend it toward the background.
  vec3 l = viewPosAt(vUv - vec2(texel.x, 0.0)), r = viewPosAt(vUv + vec2(texel.x, 0.0));
  vec3 b = viewPosAt(vUv - vec2(0.0, texel.y)), t = viewPosAt(vUv + vec2(0.0, texel.y));
  vec3 dx = abs(l.z - P.z) < abs(r.z - P.z) ? P - l : r - P;
  vec3 dy = abs(b.z - P.z) < abs(t.z - P.z) ? P - b : t - P;
  vec3 N = normalize(cross(dx, dy));
  float z = -P.z;
  float screenR = radius * projScale / z;
  if (screenR < 1.0) { gl_FragColor = vec4(1.0); return; }
  screenR = min(screenR, 80.0);
  float angle = ign(gl_FragCoord.xy) * 6.2831853;
  float sum = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float a = (float(i) + 0.5) / float(SAMPLES);
    float th = angle + a * 6.2831853 * 2.6180339; // a spiral of golden turns
    vec2 offs = vec2(cos(th), sin(th)) * a * screenR * texel * 2.0;
    vec3 S = viewPosAt(vUv + offs);
    vec3 v = S - P;
    float vv = dot(v, v);
    float vn = dot(v, N);
    // Past the radius a sample is something else entirely: let it fall away.
    float range = 1.0 - smoothstep(0.5, 1.0, vv / (radius * radius));
    sum += max(0.0, vn - 0.015 * z) / (vv + 0.01) * range;
  }
  float ao = max(0.0, 1.0 - 2.0 * strength * sum / float(SAMPLES));
  ao = mix(ao, 1.0, smoothstep(fadeEnd * 0.6, fadeEnd, z));
  gl_FragColor = vec4(ao, z, 0.0, 1.0);
}
`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D aoTexture;
uniform vec2 aoTexel;
varying vec2 vUv;
void main() {
  vec2 c = texture2D(aoTexture, vUv).xy;
  float sum = 0.0, wsum = 0.0;
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      vec2 s = texture2D(aoTexture, vUv + vec2(float(x), float(y)) * aoTexel).xy;
      float w = 1.0 / (1e-3 + abs(s.y - c.y) / max(c.y, 1e-3) * 40.0);
      w = min(w, 1.0);
      sum += s.x * w;
      wsum += w;
    }
  }
  gl_FragColor = vec4(sum / max(wsum, 1e-4), c.y, 0.0, 1.0);
}
`;

export interface AoSettings {
  enabled: boolean;
  samples: number;
}

export class AoPass {
  /** The blurred occlusion in R (1 open, 0 shut), half resolution; what the output pass reads. */
  get texture(): THREE.Texture {
    return this.blurred.texture;
  }
  enabled = false;
  private readonly quad = new FullscreenQuad();
  private readonly raw = postTarget("ao raw");
  private readonly blurred = postTarget("ao");
  private readonly aoMaterial: THREE.ShaderMaterial;
  private readonly blurMaterial: THREE.ShaderMaterial;

  constructor() {
    this.aoMaterial = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: AO_FRAGMENT,
      uniforms: {
        frameDepth: { value: null },
        projInverse: { value: new THREE.Matrix4() },
        texel: { value: new THREE.Vector2() },
        radius: { value: 0.9 },
        projScale: { value: 1 },
        strength: { value: 0.9 },
        fadeEnd: { value: 220 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.blurMaterial = new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      uniforms: { aoTexture: { value: this.raw.texture }, aoTexel: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
    });
  }

  configure(settings: AoSettings): void {
    this.enabled = settings.enabled;
    if (this.aoMaterial.defines.SAMPLES !== settings.samples) {
      this.aoMaterial.defines.SAMPLES = settings.samples;
      this.aoMaterial.needsUpdate = true;
    }
  }

  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, frame: FrameTarget): void {
    if (!this.enabled) {
      return;
    }
    const w = Math.max(1, Math.floor(frame.resolution.x / 2));
    const h = Math.max(1, Math.floor(frame.resolution.y / 2));
    if (this.raw.width !== w || this.raw.height !== h) {
      this.raw.setSize(w, h);
      this.blurred.setSize(w, h);
    }
    const u = this.aoMaterial.uniforms;
    u.frameDepth!.value = frame.depth;
    (u.projInverse!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u.texel!.value as THREE.Vector2).set(1 / frame.resolution.x, 1 / frame.resolution.y);
    u.projScale!.value = h / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    this.quad.draw(renderer, this.aoMaterial, this.raw);
    (this.blurMaterial.uniforms.aoTexel!.value as THREE.Vector2).set(1 / w, 1 / h);
    this.quad.draw(renderer, this.blurMaterial, this.blurred);
  }

  async prewarm(renderer: THREE.WebGLRenderer): Promise<void> {
    if (!this.enabled) {
      return;
    }
    await this.quad.compile(renderer, this.aoMaterial, this.raw);
    await this.quad.compile(renderer, this.blurMaterial, this.blurred);
  }

  dispose(): void {
    this.quad.dispose();
    this.raw.dispose();
    this.blurred.dispose();
    this.aoMaterial.dispose();
    this.blurMaterial.dispose();
  }
}
