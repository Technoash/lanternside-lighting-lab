// A frame as named passes in a fixed order, after the game's render/pipeline.ts.
// `rays` onward is new; `world` and `output` keep their names and their jobs.
import type * as THREE from "three";
import type { SceneRoots } from "./roots.js";
export const PASSES = [
  // The scene, once: colour, normal and motion, no lighting ("rays" mode); or lit and
  // shadow-mapped as the game does it today ("maps" mode).
  "world",
  // A few hundred light probes, re-traced on a budget (lighting/probes.ts).
  "probes",
  // Per pixel: sun, one lamp, one bounce, one reflection (lighting/trace.ts).
  "rays",
  // This frame's few rays joined to the last frames', then smoothed (lighting/denoise.ts).
  "denoise",
  // Surface × light, sky, haze, then see-through glass over it (lighting/compose.ts).
  "compose",
  // Ambient occlusion: "maps" mode only. Rays make their own.
  "ao",
  // Render size to screen size, over time (upscale/temporal.ts).
  "upscale",
  "exposure",
  "output",
] as const;
export type PassName = (typeof PASSES)[number];
export interface PassContext { readonly renderer: THREE.WebGLRenderer; readonly scene: THREE.Scene; readonly camera: THREE.PerspectiveCamera; readonly roots: SceneRoots; frame: number }
export interface RenderPass { enabled?: () => boolean; render(ctx: PassContext): void }

/** GPU milliseconds per pass, where the browser offers timer queries. One pass is timed at a time, results a few frames late. */
class GpuTimer {
  private readonly gl: WebGL2RenderingContext; private readonly ext: { TIME_ELAPSED_EXT: number } | null;
  private readonly waiting: { name: PassName; q: WebGLQuery }[] = [];
  readonly ms = new Map<PassName, number>();
  constructor(renderer: THREE.WebGLRenderer) { this.gl = renderer.getContext() as WebGL2RenderingContext; this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2"); }
  get available(): boolean { return this.ext !== null; }
  run(name: PassName, draw: () => void): void {
    if (!this.ext || this.waiting.length > 60) return draw();
    const q = this.gl.createQuery()!; this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q); draw(); this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.waiting.push({ name, q });
  }
  collect(): void {
    while (this.waiting.length) {
      const { name, q } = this.waiting[0]!;
      if (!this.gl.getQueryParameter(q, this.gl.QUERY_RESULT_AVAILABLE)) return;
      const v = (this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) as number) / 1e6, was = this.ms.get(name);
      this.ms.set(name, was === undefined ? v : was + (v - was) * 0.1); this.gl.deleteQuery(q); this.waiting.shift();
    }
  }
}
export class FramePipeline {
  private readonly passes = new Map<PassName, RenderPass>();
  readonly gpu: GpuTimer;
  constructor(renderer: THREE.WebGLRenderer) { this.gpu = new GpuTimer(renderer); }
  use(name: PassName, pass: RenderPass): void { this.passes.set(name, pass); }
  render(ctx: PassContext): void {
    this.gpu.collect();
    for (const name of PASSES) { const p = this.passes.get(name); if (!p || (p.enabled && !p.enabled())) { this.gpu.ms.delete(name); continue; } this.gpu.run(name, () => p.render(ctx)); }
  }
}
