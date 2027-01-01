// Two patches on three's own MeshStandardMaterial.
//   surface  the town's look: 8-bit tints, a repeating detail texture laid by world
//            position, lit panes and lamps. Both modes use it.
//   gbuffer  drops three's lighting and writes the surface buffer instead: albedo and
//            gloss-or-glow in one target, normal and motion in the other.
// A game material keeps its other patches; only `gbuffer` is new to it.
import * as THREE from "three";
import { addPatch } from "./patches.js";
import { EMISSION_GLSL } from "../lighting/lights.js";
import { CLASS, type SurfaceSpec } from "../../town/materials.js";
import { past } from "../../app/pace.js";

export interface SurfaceUniforms { schedule: THREE.IUniform; viewProj: THREE.IUniform<THREE.Matrix4>; prevViewProj: THREE.IUniform<THREE.Matrix4>; leafMap: THREE.IUniform; mipBias: THREE.IUniform<number> }
/** What a patched material is, for a renderer that writes its own shaders (gpu/worldPass.ts). */
export interface SurfaceFacts { kind: number; leaf: boolean; detail: THREE.Texture | null; scale: number; more: number; prev: THREE.IUniform<THREE.Matrix4> | null; /** Where a car's windows are (town/car.ts, Shape.glass). */ car?: number[] }
const facts = new WeakMap<THREE.Material, SurfaceFacts>(), PLAIN: SurfaceFacts = { kind: 0, leaf: false, detail: null, scale: 1, more: 0, prev: null };
export const surfaceOf = (m: THREE.Material): SurfaceFacts => facts.get(m) ?? PLAIN;
const replace = (text: string, from: string, to: string): string => { if (!text.includes(from)) throw new Error(`three's shader no longer has ${from}`); return text.replace(from, to); };

export function patchSurface(material: THREE.MeshStandardMaterial, spec: SurfaceSpec, detail: THREE.Texture | null, u: SurfaceUniforms): void {
  const leaf = spec.class === CLASS.leaf, glow = spec.class === CLASS.glow, pane = spec.class === CLASS.window;
  facts.set(material, { kind: spec.class, leaf, detail, scale: 1 / spec.metres, more: spec.more ?? 0, prev: null, ...(spec.car && { car: spec.car }) });
  addPatch(material, {
    name: "surface", key: `surface:${detail ? 1 : 0}${spec.class}`,
    apply(shader) {
      Object.assign(shader.uniforms, { schedule: u.schedule, leafMap: u.leafMap, mipBias: u.mipBias, detailMap: { value: detail }, detailScale: { value: 1 / spec.metres } });
      let v = replace(shader.vertexShader, "#include <common>", `#include <common>\nattribute vec4 tint;\nattribute vec2 leafUv;\nvarying vec3 vTint;\nvarying vec3 vWorldAt;\nvarying vec3 vWorldN;\nvarying vec2 vLeafUv;`);
      // Quantised geometry is stretched to size by its matrix; the stored normals are already true, so cancel that stretch.
      v = replace(v, "#include <beginnormal_vertex>", `
        #ifdef USE_INSTANCING
          vec3 stretch = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        #else
          vec3 stretch = vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
        #endif
        vec3 objectNormal = normal * stretch;`);
      v = replace(v, "#include <project_vertex>", `#include <project_vertex>
        { vec4 q = vec4(transformed, 1.0); vec3 m = normal;
          #ifdef USE_INSTANCING
            q = instanceMatrix * q; m = mat3(instanceMatrix) * (normal / stretch);
          #endif
          vWorldAt = (modelMatrix * q).xyz; vWorldN = m; }
        vTint = tint.rgb; vLeafUv = leafUv;`);
      shader.vertexShader = v;
      let f = replace(shader.fragmentShader, "#include <common>", `#include <common>\n${glow || pane ? EMISSION_GLSL : ""}\nuniform sampler2D detailMap;\nuniform sampler2D leafMap;\nuniform float detailScale, mipBias;\nvarying vec3 vTint;\nvarying vec3 vWorldAt;\nvarying vec3 vWorldN;\nvarying vec2 vLeafUv;`);
      f = replace(f, "#include <map_fragment>", `
        ${glow || pane ? "" : "diffuseColor.rgb *= vTint * vTint;"}
        ${detail ? `{ vec3 a = abs(vWorldN); vec2 at = (a.y > a.x && a.y > a.z ? vWorldAt.xz : a.x > a.z ? vWorldAt.zy : vWorldAt.xy) * detailScale;
          diffuseColor.rgb *= texture2D(detailMap, at, mipBias).rgb * 2.0; }` : ""}
        ${leaf ? "if (texture2D(leafMap, vLeafUv).a < 0.45) discard;" : ""}`);
      if (glow) f = replace(f, "#include <emissivemap_fragment>", "totalEmissiveRadiance = glowRadiance(vTint.r, vTint.b);");
      if (pane) f = replace(f, "#include <emissivemap_fragment>", "totalEmissiveRadiance = paneRadiance(vTint.r, vTint.g);");
      shader.fragmentShader = f;
    },
  });
}
/** Emission's strength in the 8-bit alpha: gloss below a half, glow above. */
export const SURFACE_CODE_GLSL = /* glsl */ `
float encodeSurface(float rough, float glow) { return glow > 0.004 ? 0.52 + 0.48 * clamp(log2(1.0 + glow * 8.0) / 7.0, 0.0, 1.0) : clamp(rough, 0.0, 1.0) * 0.48; }
void decodeSurface(float a, out float rough, out float glow) { if (a > 0.5) { rough = 1.0; glow = (exp2((a - 0.52) / 0.48 * 7.0) - 1.0) / 8.0; } else { rough = a / 0.48; glow = 0.0; } }
vec2 octEncode(vec3 n) { n /= abs(n.x) + abs(n.y) + abs(n.z); return n.z >= 0.0 ? n.xy : (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); }
vec3 octDecode(vec2 e) { vec3 n = vec3(e, 1.0 - abs(e.x) - abs(e.y)); if (n.z < 0.0) n.xy = (1.0 - abs(n.yx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.y >= 0.0 ? 1.0 : -1.0); return normalize(n); }
`;
export function patchGbuffer(material: THREE.MeshStandardMaterial, u: SurfaceUniforms, prevModel?: THREE.IUniform<THREE.Matrix4>): void {
  if (prevModel) past.add(prevModel, material);
  if (prevModel) facts.set(material, { ...surfaceOf(material), prev: prevModel });
  addPatch(material, {
    name: "gbuffer", key: `gbuffer:${prevModel ? "moves" : "still"}`,
    apply(shader) {
      Object.assign(shader.uniforms, { viewProj: u.viewProj, prevViewProj: u.prevViewProj, ...(prevModel && { prevModel }) });
      let v = replace(shader.vertexShader, "#include <common>", `#include <common>\nuniform mat4 viewProj, prevViewProj${prevModel ? ", prevModel" : ""};\nvarying vec4 vNow, vWas;`);
      v = replace(v, "#include <fog_vertex>", `{ vec4 q = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            q = instanceMatrix * q;
          #endif
          vNow = viewProj * modelMatrix * q; vWas = prevViewProj * ${prevModel ? "prevModel" : "modelMatrix"} * q; }`);
      shader.vertexShader = v;
      let f = replace(shader.fragmentShader, "#include <common>", `#include <common>\nlayout(location = 1) out highp vec4 gMotion;\nvarying vec4 vNow, vWas;\n${SURFACE_CODE_GLSL}`);
      for (const c of ["lights_physical_fragment", "lights_fragment_begin", "lights_fragment_maps", "lights_fragment_end", "aomap_fragment", "tonemapping_fragment", "colorspace_fragment", "fog_fragment", "premultiplied_alpha_fragment", "dithering_fragment"]) f = replace(f, `#include <${c}>`, "");
      f = replace(f, "#include <opaque_fragment>", `
        float g = max(totalEmissiveRadiance.r, max(totalEmissiveRadiance.g, totalEmissiveRadiance.b));
        vec3 base = g > 0.004 ? totalEmissiveRadiance / g : diffuseColor.rgb;
        gl_FragColor = vec4(sqrt(clamp(base, 0.0, 1.0)), encodeSurface(roughnessFactor, g));
        vec3 wn = normalize(inverseTransformDirection(normal, viewMatrix));
        gMotion = vec4(octEncode(wn), (vNow.xy / vNow.w - vWas.xy / vWas.w) * 0.5);`);
      shader.fragmentShader = f;
    },
  });
}
