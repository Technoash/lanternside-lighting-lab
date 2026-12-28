// The lab's side of the sound: made at the first click or key, then told what happens. Nothing here knows the town's
// types, only the shapes it needs. Until the real sounds are made it plays the test ones.
import type { AudioEngine } from "./engine.js";
import type { Vec3 } from "./model/math.js";
import type { Values } from "./model/types.js";

export interface Step { at: Vec3; /** What it lands on: a name from FOOT in town/surfaces.ts. */ made: string; speed: number }
export class LabSound {
  engine: AudioEngine | null = null;
  /** Said once if sound cannot start. */ trouble = "";
  constructor() {
    const begin = (): void => { for (const e of ["pointerup", "keydown"]) removeEventListener(e, begin); void this.open(); };
    for (const e of ["pointerup", "keydown"]) addEventListener(e, begin);
  }
  private async open(): Promise<void> {
    try {
      const context = new AudioContext({ latencyHint: "interactive" }); void context.resume(); // Here, while the click still counts.
      const [{ AudioEngine }, { testBank, testCues }] = await Promise.all([import("./engine.js"), import("./testSounds.js")]);
      const engine = await AudioEngine.create({ context, bank: testBank(), cues: testCues(), most: matchMedia("(pointer: coarse)").matches ? { real: 16, fine: 6 } : undefined });
      await engine.unlock(); engine.unlockOn(window); this.engine = engine;
    } catch (e) { this.trouble = (e as Error).message; }
  }
  /** Once a frame, after the camera has moved. `values` are the slow things: rain, wet, wind. */
  frame(camera: { matrixWorld: { elements: ArrayLike<number> } }, values: Values): void {
    const a = this.engine; if (!a) return; const m = camera.matrixWorld.elements;
    a.listen({ at: { x: m[12], y: m[13], z: m[14] }, forward: { x: -m[8], y: -m[9], z: -m[10] }, up: { x: m[4], y: m[5], z: m[6] } });
    for (const k in values) a.value(k, values[k]); a.update();
  }
  step(s: Step): void { this.engine?.cue("test-step", { at: s.at, values: { surface: s.made, speed: s.speed } }); }
}
