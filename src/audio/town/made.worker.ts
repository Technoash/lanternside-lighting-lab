// Makes every short sound off the main thread, and hands them over whole.
import type { Ready } from "../bank.js";
import { evenGain } from "../model/loudness.js";
import { animalRecipes } from "./animals.js";
import { recipes } from "./made.js";
onmessage = (e: MessageEvent<number>) => { const rate = e.data, out: Ready[] = []; for (const [name, make] of [...recipes(), ...animalRecipes()]) { const parts = make(rate); out.push({ name, parts, gain: evenGain(parts, rate) }); } (postMessage as (m: unknown, t: Transferable[]) => void)(out, out.flatMap((r) => r.parts.map((p) => p.buffer as ArrayBuffer))); };
