// The sky as light: what a ray sees when it hits nothing. The game's own SKY_GLSL
// (`skyRadiance`) slots in here unchanged.
import * as THREE from "three";
import type { DayState } from "../time/day.js";
export const SKY_LIGHT_GLSL = /* glsl */ `
uniform vec3 zenith, horizon, ground, keyColour, keyDir;
uniform float starLight;
vec3 skyRadiance(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(horizon, zenith, pow(up, 0.45));
  float s = max(dot(d, keyDir), 0.0);
  c += keyColour * (0.05 * pow(s, 8.0) + 0.12 * pow(s, 64.0)) * (1.0 - 0.6 * up);
  return d.y < 0.0 ? mix(c, ground, min(1.0, -d.y * 6.0)) : c;
}
`;
export const KEY_SCALE = 2.1;
export function newSkyUniforms(): Record<string, THREE.IUniform> { return { zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, ground: { value: new THREE.Color() }, keyColour: { value: new THREE.Color() }, keyDir: { value: new THREE.Vector3(0, 1, 0) }, starLight: { value: 0 } }; }
export function setSky(u: Record<string, THREE.IUniform>, d: DayState): void {
  const sun = d.sunIntensity > d.moonIntensity;
  (u.keyDir!.value as THREE.Vector3).copy(sun ? d.sunDirection : d.moonDirection);
  (u.keyColour!.value as THREE.Color).copy(sun ? d.sunColour : d.moonColour).multiplyScalar((sun ? d.sunIntensity : d.moonIntensity) * KEY_SCALE);
  (u.zenith!.value as THREE.Color).copy(d.zenith); (u.horizon!.value as THREE.Color).copy(d.horizon);
  (u.ground!.value as THREE.Color).copy(d.horizon).multiplyScalar(0.35); u.starLight!.value = d.stars;
}
