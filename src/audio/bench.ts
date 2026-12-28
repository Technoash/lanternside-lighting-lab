// The real engine played into memory instead of a loudspeaker, a frame at a time, so it can be measured.
import { AudioEngine, type Options } from "./engine.js";
import { defaultMix } from "./model/defaults.js";
import type { Mix } from "./model/types.js";
import { testBank, testCues } from "./testSounds.js";

export const RATE = 48000;
const FRAME = 1 / 60;
export interface Played { sound: AudioBuffer; /** Milliseconds from start to end, and the part of it that was our own frames. */ ms: number; ours: number; engine: AudioEngine }
/** Runs `frame` before each of 60 updates a second, with the time. `exact` waits for every meter reading, as a live page has no need to. */
export async function play(seconds: number, o: Options & { channels?: number; exact?: boolean; /** `frame` calls update itself, as the lab does, and may take its time. */ manual?: boolean; ready?: (e: AudioEngine) => unknown }, frame: (t: number, e: AudioEngine) => unknown): Promise<Played> {
  const ctx = new OfflineAudioContext(o.channels ?? 2, Math.round(seconds * RATE), RATE), e = await AudioEngine.create({ bank: testBank(), cues: testCues(), seed: 1, ...o, context: ctx }); let ours = 0; await o.ready?.(e);
  const step = async (t: number): Promise<void> => {
    if (o.exact !== false) for (let i = 0; i < 40 && e.metered < t - 0.03; i++) await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });
    const a = performance.now(); await frame(t, e); if (!o.manual) e.update(); ours += performance.now() - a; next(t + FRAME); void ctx.resume();
  };
  let wrong: (e: Error) => void = () => {}; const broke = new Promise<never>((_, no) => { wrong = no; });
  const next = (t: number): void => { if (t < seconds - 0.004) void ctx.suspend(t).then(() => step(ctx.currentTime)).catch(wrong); };
  await frame(0, e); if (!o.manual) e.update(); next(FRAME); const from = performance.now(), sound = await Promise.race([ctx.startRendering(), broke]); return { sound, ms: performance.now() - from, ours, engine: e };
}

export interface Cost { /** Microseconds of audio thread for each block of 128 samples, which lasts 2,667. */ empty: number; fine: number; plain: number }
/** What this machine pays: with no sounds, and for each placed sound with and without the head filter. About two seconds of work. */
export async function measureCost(mix: Mix = defaultMix(), count = 32, seconds = 4): Promise<Cost> {
  const run = async (n: number, fine: number): Promise<number> => {
    const m = structuredClone(mix); m.output = "headphones"; m.voices = { ...m.voices, real: 128, fine }; for (const c of m.channels) c.limit = 256; let best = Infinity;
    for (let k = 0; k < 3; k++) { const p = await play(seconds, { mix: m, exact: false, cues: testCues().map((c) => ({ ...c, max: 64, full: "refuse" })) }, (t, e) => { if (t === 0) for (let i = 0; i < n; i++) e.cue("test-noise", { at: { x: Math.sin(i) * 3, y: 0, z: Math.cos(i) * 3 } }); const a = t * 0.8; e.listen({ at: { x: 0, y: 0, z: 0 }, forward: { x: Math.sin(a), y: 0, z: -Math.cos(a) }, up: { x: 0, y: 1, z: 0 } }); }); best = Math.min(best, p.ms - p.ours); }
    return (best * 1000) / ((seconds * RATE) / 128);
  };
  const empty = await run(0, 0), fine = await run(count, 128), plain = await run(count, 0); return { empty, fine: (fine - empty) / count, plain: (plain - empty) / count };
}
