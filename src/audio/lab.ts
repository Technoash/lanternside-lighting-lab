// The lab's side of the sound: made at the first click or key, then told what happens. Nothing here knows the town's
// types, only the shapes it needs.
import type { AudioEngine } from "./engine.js";
import type { Values } from "./model/types.js";
import type { Scene, Someone, Step, World } from "./town/scene.js";

type Camera = { matrixWorld: { elements: ArrayLike<number> } };
/** Where the desk keeps its mix (desk/store.ts). */
const DESK = "sound-desk";
export class LabSound {
  engine: AudioEngine | null = null; scene: Scene | null = null; private world: World | null = null; private Scene: typeof Scene | null = null;
  /** Said once if sound cannot start. */ trouble = ""; /** Milliseconds a frame on this thread, everything counted: usual, and the worst of late. */ ms = 0; worst = 0;
  constructor() {
    const begin = (): void => { for (const e of ["pointerup", "keydown"]) removeEventListener(e, begin); void this.open(); };
    for (const e of ["pointerup", "keydown"]) addEventListener(e, begin);
  }
  /** What there is to be heard. May come before the first click or after it. */
  meet(world: World): void { this.world = world; }
  private async open(): Promise<void> {
    try {
      const context = new AudioContext({ latencyHint: "interactive" }); void context.resume(); // Here, while the click still counts.
      const [{ AudioEngine }, { parseMix }, { townBank, townCues }, { armsBank, armsCues }, { policeBank, policeCues }, { trainBank, trainCues }] = await Promise.all([import("./engine.js"), import("./model/check.js"), import("./town/cues.js"), import("../arms/cues.js"), import("../police/siren.js"), import("./town/trains.js")]);
      // The mix from the desk, and whatever the desk does to it from now on, in another window.
      const kept = (text: string | null): unknown => (text ? parseMix(text).value ?? undefined : undefined), read = (): string | null => { try { return localStorage.getItem(DESK); } catch { return null; } };
      const engine = await AudioEngine.create({ context, mix: kept(read()), bank: trainBank(policeBank(armsBank(townBank()))), cues: [...townCues(), ...armsCues(), ...policeCues(), ...trainCues()], most: matchMedia("(pointer: coarse)").matches ? { real: 16, fine: 6 } : undefined });
      addEventListener("storage", (e) => { if (e.key === DESK) { const m = kept(e.newValue); if (m) engine.load(m); } });
      await this.use(engine); await engine.unlock(); engine.unlockOn(window);
    } catch (e) { this.trouble = (e as Error).message; }
  }
  /** Play through this engine from now on: the live one, or one that plays into memory for the measuring scripts. */
  async use(engine: AudioEngine): Promise<void> { this.Scene = (await import("./town/scene.js")).Scene; this.scene = null; this.engine = engine; }
  /** Once a frame, after the camera has moved. `values` are the slow things: rain, wet, wind. */
  frame(camera: Camera, values: Values & { rain: number; wet: number; wind: number }, dt: number): void {
    const a = this.engine; if (!a) return; const t0 = performance.now(), m = camera.matrixWorld.elements, at = { x: m[12], y: m[13], z: m[14] }; if (!this.scene && this.world && this.Scene) this.scene = new this.Scene(a, this.world);
    if (!Number.isFinite(at.x + at.y + at.z + m[0] + m[9])) return; // For a frame after a jump the camera may be nowhere at all, and one such number would silence everything for good.
    a.listen({ at, forward: { x: -m[8], y: -m[9], z: -m[10] }, up: { x: m[4], y: m[5], z: m[6] } });
    for (const k in values) a.value(k, values[k]); if (!(a.context instanceof AudioContext) || a.context.state === "running") this.scene?.frame(at, dt, values); a.update();
    const ms = performance.now() - t0; this.ms += (ms - this.ms) * 0.02; this.worst = Math.max(this.worst * 0.999, ms);
  }
  splash(at: { x: number; y: number; z: number }, hard: number): void { if (this.scene && this.engine) this.engine.cue("swim-splash", { at: { x: at.x, y: at.y, z: at.z }, values: { hard } }); }
  step(s: Step, who: Someone): void { this.scene?.step(s, who); }
}
