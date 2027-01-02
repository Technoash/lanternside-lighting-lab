// Every local light, in one texture, and a grid saying which matter where. The
// shader picks one of a cell's lights at random (by how bright it is there) and
// fires one ray at it, so ten lamps cost what one does.
import * as THREE from "three";
import { lampLevel, glowKindOf, litShare, type GlowKind } from "../time/schedule.js";
import { LAMPS, HUES, hueOf } from "./lamps.js";
import { RawTexture } from "../rays/raw.js";
import type { LampSpec } from "../../town/types.js";

/** Which cell of the lamps' grid a place falls in, in the card's words. The grid goes round and round. */ export const cellOf = (P: string): string => `lampCell(vec3i(floor((${P} - vec3f(${GRID_MIN.map((v) => v.toFixed(1)).join(", ")})) / vec3f(${CELL}.0, ${CELL_Y}.0, ${CELL}.0))))`;
export const CELL_WGSL = (): string => `fn lampCell(c: vec3i) -> vec3i { let n = vec3i(${GRID.join(", ")}); return vec3i(((c.x % n.x) + n.x) % n.x, c.y, ((c.z % n.z) + n.z) % n.z); }\n`;
export const CELL = 8, CELL_Y = 4, GRID = [104, 16, 104] as const, GRID_MIN = [-416, -4, -416] as const, SLOTS = 12;
const GW = 1024, LW = 1024;
const KIND: Record<GlowKind, { power: number; reach: number; colour: [number, number, number] } | null> = {
  street: { power: 26, reach: 28, colour: [1, 0.76, 0.48] }, porch: { power: 2.2, reach: 9, colour: [1, 0.72, 0.42] }, sign: { power: 1.6, reach: 7, colour: [1, 0.85, 0.65] },
  interior: { power: 8, reach: 13, colour: [1, 0.83, 0.62] }, signal: null, always: { power: 7, reach: 12, colour: [1, 0.9, 0.75] }, ...LAMPS,
};
const KINDS: GlowKind[] = ["street", "porch", "sign", "interior", "signal", "always"];
interface Light { p: THREE.Vector3; n: THREE.Vector3; kind: GlowKind; random: number; k: number; hue: number }
export const MAX_DYNAMIC = 12;
export interface DynamicLight { position: THREE.Vector3; direction: THREE.Vector3; colour: THREE.Color; power: number; cone: number; /** Metres it is worth working out for: 60 unless it says so. */ reach?: number }

export class LightField {
  readonly lights: Light[] = [];
  readonly uniforms: Record<string, THREE.IUniform>;
  private readonly data: Float32Array;
  readonly table: RawTexture; readonly grid: RawTexture;
  private readonly schedule = new THREE.DataTexture(new Uint8Array(256 * 8 * 4), 256, 8);
  private last = ""; /** Goes up when a lamp comes on or goes off. */ version = 0;
  constructor(renderer: THREE.WebGLRenderer, lamps: LampSpec[]) {
    const seen = new Map<string, Light>();
    for (const l of lamps) {
      const kind = glowKindOf(l.c[2]!), spec = KIND[kind]; if (!spec) continue;
      const id = [Math.round(l.at[0]! / 1.2), Math.round(l.at[1]! / 1.2), Math.round(l.at[2]! / 1.2), kind].join();
      const had = seen.get(id); if (had) { had.k = Math.min(1.6, had.k + 0.2); continue; }
      const light: Light = { p: new THREE.Vector3(...(l.at as [number, number, number])), n: new THREE.Vector3(...(l.n as [number, number, number])).normalize(), kind, /* As fine as a corner of the lamp itself holds it: the shaders look that up, and the lamp must not be on without its light. */ random: Math.round(l.c[0]! * 255) / 255, k: l.k ?? 1, hue: hueOf(l.hue) };
      seen.set(id, light); this.lights.push(light);
    }
    const rows = Math.max(1, Math.ceil((this.lights.length * 3) / LW));
    this.data = new Float32Array(rows * LW * 4); this.table = new RawTexture(renderer, "rgba32f", LW, rows);
    const cells = GRID[0] * GRID[1] * GRID[2], best: { i: number; w: number }[][] = Array.from({ length: cells }, () => []);
    this.lights.forEach((l, i) => {
      const { reach, power } = KIND[l.kind]!, lo = [0, 1, 2].map((k) => Math.max(k === 1 ? 0 : -1e6, Math.floor((l.p.getComponent(k) - reach - GRID_MIN[k]!) / (k === 1 ? CELL_Y : CELL)))), hi = [0, 1, 2].map((k) => Math.min(k === 1 ? GRID[1] - 1 : 1e6, Math.floor((l.p.getComponent(k) + reach - GRID_MIN[k]!) / (k === 1 ? CELL_Y : CELL)))), round = (i: number, n: number): number => ((i % n) + n) % n;
      for (let x = lo[0]!; x <= hi[0]!; x++) for (let y = lo[1]!; y <= hi[1]!; y++) for (let z = lo[2]!; z <= hi[2]!; z++) {
        const c = [GRID_MIN[0] + (x + 0.5) * CELL, GRID_MIN[1] + (y + 0.5) * CELL_Y, GRID_MIN[2] + (z + 0.5) * CELL];
        const d = Math.max(0, Math.hypot(c[0]! - l.p.x, c[1]! - l.p.y, c[2]! - l.p.z) - 4); if (d > reach) continue;
        /* What lies past the edge comes in at the other side: a lamp is asked how far off it is anyway. */ const list = best[(round(z, GRID[2]) * GRID[1] + y) * GRID[0] + round(x, GRID[0])]!; list.push({ i, w: power / (1 + d * d) });
      }
    });
    const ids = new Uint16Array(GW * Math.ceil((cells * 3) / GW) * 4).fill(65535);
    // Rooms are lit by day and streets by night: half the places are kept for each, or the ones that are off crowd out the ones that are on.
    best.forEach((list, c) => { list.sort((a, b) => b.w - a.w); const room = (i: number): boolean => this.lights[i]!.kind === "interior" || this.lights[i]!.kind === "always" || this.lights[i]!.kind === "shade" || this.lights[i]!.kind === "down" || this.lights[i]!.kind === "work", half = SLOTS / 2, a = list.filter((l) => room(l.i)), b = list.filter((l) => !room(l.i)), take = [...a.slice(0, half), ...b.slice(0, half)]; take.push(...a.slice(half), ...b.slice(half)); take.slice(0, SLOTS).forEach((l, s) => (ids[c * SLOTS + s] = l.i)); });
    const grid = this.grid = new RawTexture(renderer, "rgba16ui", GW, ids.length / 4 / GW); grid.write(0, ids);
    this.schedule.minFilter = this.schedule.magFilter = THREE.NearestFilter;
    this.uniforms = { lightTable: { value: this.table.texture }, lightGrid: { value: grid.texture }, schedule: { value: this.schedule }, dynCount: { value: 0 }, dynPos: { value: Array.from({ length: MAX_DYNAMIC }, () => new THREE.Vector4()) }, dynDir: { value: Array.from({ length: MAX_DYNAMIC }, () => new THREE.Vector4()) }, dynColour: { value: Array.from({ length: MAX_DYNAMIC }, () => new THREE.Vector4()) } };
  }
  /** Which lamps and windows are lit now: the game's own schedule, asked again when the clock has moved. */
  setTime(hour: number, elevation: number): void {
    const key = `${hour.toFixed(2)}|${elevation.toFixed(1)}`; if (key === this.last) return; this.last = key; this.version++;
    const c = new THREE.Color();
    this.lights.forEach((l, i) => {
      const s = KIND[l.kind]!, on = lampLevel(l.kind, l.random, elevation, hour) * s.power * l.k, o = i * 12;
      c.setRGB(...(l.hue ? HUES[l.hue - 1]![1] : s.colour)); if (!l.hue && l.kind === "street" && (l.random * 13.7) % 1 < 0.35) c.setRGB(1, 0.55, 0.22);
      this.data.set([l.p.x + l.n.x * 0.08, l.p.y + l.n.y * 0.08, l.p.z + l.n.z * 0.08, s.reach, c.r * on, c.g * on, c.b * on, 0, l.n.x, l.n.y, l.n.z, l.kind === "street" || l.kind === "interior" || l.kind === "always" || l.kind === "down" || l.kind === "work" ? 1 : 0], o);
    });
    this.table.write(0, this.data);
    const d = this.schedule.image.data as Uint8Array;
    KINDS.forEach((k, r) => { for (let i = 0; i < 256; i++) d[(r * 256 + i) * 4] = Math.round(255 * lampLevel(k, i / 255, elevation, hour)); });
    for (let i = 0; i < 256; i++) d[(6 * 256 + i) * 4] = Math.round(255 * litShare(i / 255, hour));
    /* A home's lamps keep their own hours (row 7; lampHome in lamps.ts). */ for (let i = 0; i < 256; i++) d[(7 * 256 + i) * 4] = Math.round(255 * lampLevel("shade", i / 255, elevation, hour));
    this.schedule.needsUpdate = true;
  }
  /** The lamps out of doors as points for the night from the air (gpu/points.ts), eight numbers each; and \`homes\`, a lamp or a window apiece. */
  far(homes: { x: number; y: number; z: number }[], elevation: number, hour: number): { data: Float32Array<ArrayBuffer>; count: number } {
    const data = new Float32Array((this.lights.length + homes.length) * 8); let n = 0; this.lights.forEach((l, i) => { if (l.kind === "interior" || l.kind === "always" || l.kind === "work") return; const o = i * 12, k = l.kind === "street" ? 0.26 : 0.16; if (this.data[o + 4]! + this.data[o + 5]! < 0.02) return; data.set([l.p.x, l.p.y, l.p.z, l.kind === "street" ? 1 : 0.3, this.data[o + 4]! * k, this.data[o + 5]! * k, this.data[o + 6]! * k, 220], n++ * 8); });
    homes.forEach((h, i) => { const r = (i * 0.61803399) % 1, street = i % 3 === 0, on = lampLevel(street ? "street" : "porch", r, elevation, hour) * (street ? 9 : 2); if (on > 0.02) data.set([h.x, h.y + (street ? 6 : 2.6), h.z, street ? 1 : 0, on, on * (street && r > 0.4 ? 0.78 : 0.6), on * (street && r > 0.4 ? 0.52 : 0.27), 120], n++ * 8); }); return { data, count: n };
  }
  setDynamic(list: DynamicLight[]): void {
    const u = this.uniforms; u.dynCount!.value = Math.min(MAX_DYNAMIC, list.length);
    list.slice(0, MAX_DYNAMIC).forEach((l, i) => { (u.dynPos!.value as THREE.Vector4[])[i]!.set(l.position.x, l.position.y, l.position.z, l.reach ?? 60); (u.dynDir!.value as THREE.Vector4[])[i]!.set(l.direction.x, l.direction.y, l.direction.z, l.cone); (u.dynColour!.value as THREE.Vector4[])[i]!.set(l.colour.r * l.power, l.colour.g * l.power, l.colour.b * l.power, 0); });
  }
}
/** What a lit pane or lamp gives off: read by the drawn surface and by a ray that lands on one, from the same table. */
export const EMISSION_GLSL = /* glsl */ `
uniform sampler2D schedule;
vec3 glowRadiance(float random, float kind) {
  int row = kind < 0.2 ? 0 : kind < 0.4 ? 1 : kind < 0.6 ? 2 : kind < 0.8 ? 3 : kind <= 0.925 ? 4 : 5;
  float on = texelFetch(schedule, ivec2(int(random * 255.0 + 0.5), row), 0).r;
  if (row == 4) return (random < 0.2 ? vec3(1.0, 0.08, 0.04) : random < 0.4 ? vec3(0.5, 0.25, 0.02) : random < 0.6 ? vec3(0.02, 0.3, 0.12) : vec3(0.2, 0.05, 0.02)) * 1.5;
  vec3 c = row == 0 ? (fract(random * 13.7) < 0.35 ? vec3(1.0, 0.55, 0.22) : vec3(1.0, 0.8, 0.56)) : vec3(1.0, 0.84, 0.6);
  return c * on * (row == 0 ? 9.0 : row == 3 ? 5.0 : 2.5);
}
vec3 paneRadiance(float random, float occupancy) {
  float share = texelFetch(schedule, ivec2(int(occupancy * 255.0 + 0.5), 6), 0).r;
  return random < share ? mix(vec3(1.0, 0.62, 0.32), vec3(0.85, 0.9, 1.0), step(0.8, fract(random * 57.3))) * (0.22 + 0.3 * fract(random * 91.7)) : vec3(0.0);
}
`;
export const LIGHTS_GLSL = /* glsl */ `
uniform highp sampler2D lightTable;
uniform highp usampler2D lightGrid;
uniform int dynCount;
uniform vec4 dynPos[${MAX_DYNAMIC}], dynDir[${MAX_DYNAMIC}], dynColour[${MAX_DYNAMIC}];
// Irradiance over pi from one lamp, unshadowed; L is where it is.
vec3 lampAt(uint i, vec3 P, vec3 N, out vec3 L) {
  int b = int(i) * 3;
  // Colour first: most of a cell's lamps are off at any one hour, and an unlit one is worth nothing more.
  vec4 c = texelFetch(lightTable, ivec2((b + 1) & ${LW - 1}, (b + 1) / ${LW}), 0); if (c.r <= 0.0) return vec3(0.0);
  vec4 p = texelFetch(lightTable, ivec2(b & ${LW - 1}, b / ${LW}), 0), n = texelFetch(lightTable, ivec2((b + 2) & ${LW - 1}, (b + 2) / ${LW}), 0);
  L = p.xyz; vec3 d = p.xyz - P; float r2 = dot(d, d); vec3 l = d / sqrt(r2);
  float w = clamp(1.0 - pow(r2 / (p.w * p.w), 2.0), 0.0, 1.0);
  float down = max(0.0, -dot(l, n.xyz));
  float shape = n.w > 0.5 ? 0.06 + 0.94 * down : 0.35 + 0.65 * down;
  return c.rgb * shape * max(0.0, dot(N, l)) * w * w / (r2 + 0.25);
}
vec3 beamAt(int i, vec3 P, vec3 N, out vec3 L) {
  vec4 p = dynPos[i], a = dynDir[i]; L = p.xyz; vec3 d = p.xyz - P; float r2 = dot(d, d); vec3 l = d / sqrt(r2);
  float w = clamp(1.0 - pow(r2 / (p.w * p.w), 2.0), 0.0, 1.0);
  return dynColour[i].rgb * smoothstep(a.w, a.w + (a.w > 0.98 ? (1.0 - a.w) * 0.6 : 0.12), -dot(l, a.xyz)) * max(0.0, dot(N, l)) * w * w / (r2 + 1.0);
}
// Choose one of the lights that reach P, in proportion to what each would give. 'pick' already carries 1/probability.
bool pickLamp(vec3 P, vec3 N, float xi, out vec3 pick, out vec3 L) {
  ivec3 c = ivec3(floor((P - vec3(${GRID_MIN.map((v) => v.toFixed(1)).join(",")})) / vec3(${CELL}.0, ${CELL_Y}.0, ${CELL}.0)));
  float total = 0.0; pick = vec3(0.0); L = vec3(0.0);
  if (all(greaterThanEqual(c, ivec3(0))) && all(lessThan(c, ivec3(${GRID.join(",")})))) {
    int b = ((c.z * ${GRID[1]} + c.y) * ${GRID[0]} + c.x) * 3;
    for (int t = 0; t < 3; t++) {
      uvec4 ids = texelFetch(lightGrid, ivec2((b + t) & ${GW - 1}, (b + t) / ${GW}), 0);
      for (int k = 0; k < 4; k++) {
        if (ids[k] == 65535u) { t = 3; break; }
        vec3 l; vec3 e = lampAt(ids[k], P, N, l); float w = dot(e, vec3(0.33));
        if (w <= 0.0) continue;
        total += w; float r = w / total;
        if (xi < r) { pick = e / w; L = l; xi /= r; } else xi = (xi - r) / (1.0 - r);
      }
    }
  }
  for (int i = 0; i < dynCount; i++) {
    vec3 l; vec3 e = beamAt(i, P, N, l); float w = dot(e, vec3(0.33));
    if (w <= 0.0) continue;
    total += w; float r = w / total;
    if (xi < r) { pick = e / w; L = l; xi /= r; } else xi = (xi - r) / (1.0 - r);
  }
  pick *= total;
  return total > 2e-4;
}
`;
