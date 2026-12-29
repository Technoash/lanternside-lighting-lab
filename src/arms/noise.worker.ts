// Makes the weapons' sounds off the main thread, as audio/town/made.worker.ts does the town's.
import { evenGain } from "../audio/model/loudness.js";
import type { Ready } from "../audio/bank.js";
import { recipes } from "./noise.js";
onmessage = (e: MessageEvent<number>) => { const rate = e.data, out: Ready[] = []; for (const [name, make] of recipes()) { const parts = make(rate); out.push({ name, parts, gain: evenGain(parts, rate) }); } (postMessage as (m: unknown, t: Transferable[]) => void)(out, out.flatMap((r) => r.parts.map((p) => p.buffer as ArrayBuffer))); };
