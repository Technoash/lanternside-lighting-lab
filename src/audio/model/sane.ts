// What the game hands over is looked at where it comes in: one place or value that is no number would go into a node, stop
// the frame it is made in, or stay in a smoothed value for good. It is turned away, and said once who sent it.
import type { Vec3 } from "./math.js";
import type { Values } from "./types.js";

export const isPlace = (p: Vec3): boolean => Number.isFinite(p.x + p.y + p.z);
const told = new Set<string>();
/** Once for each `what`. `sent`: an error made where the thing was handed over, if that was not now. */
export function refused(what: string, sent: Error = new Error("sent from here")): void { if (told.has(what)) return; told.add(what); console.error(`sound: ${what} is no number. ${sent.stack ?? ""}`); }
/** Those of the values that say something. */
export function saneValues(cue: string, values: Values): Values {
  let out = values; for (const k in values) if (typeof values[k] === "number" && !Number.isFinite(values[k])) { refused(`${cue}: the value ${k}`); if (out === values) out = { ...values }; delete out[k]; } return out;
}
/** For a test. */ export const forget = (): void => told.clear();
