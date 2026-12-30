// How an officer stands about: thumbs at the belt, hands on the front of a vest, and a word into the talking piece on the shoulder.
// Where wrists go, in the trunk's own frame, as the other ways of standing have it (town/stance.ts). Looks only: nobody is on duty here.
import type { Hold, Lay } from "../town/stance.js";
export type Duty = "belt" | "vest" | "plate" | "mic";
/** What somebody in this does with their hands of their own accord, the likelier the oftener it is there; null for whoever is no officer. */
export const dutyOf = (fit: string): readonly Hold[] | null => { const r = /^police-(\w+)/.exec(fit)?.[1]; return !r ? null : r === "plain" || r === "rider" ? ["hang", "clasp", "hips", "behind"] : r === "armoured" ? ["plate", "plate", "belt", "mic", "clasp"] : r === "traffic" ? ["vest", "vest", "belt", "mic", "clasp"] : ["belt", "belt", "behind", "mic", "clasp"]; };
/** The two ways an officer in the street stands (town/crowd.ts films them). */ export const standing = (fit: string, groom: string): [Hold, Hold] => { const r = fit.slice(7); return r === "armoured" ? ["plate", "belt"] : r === "traffic" ? ["vest", groom === "bun" ? "belt" : "mic"] : r === "jacket" ? ["behind", groom === "bob" ? "mic" : "belt"] : r === "plain" || r === "rider" ? ["hang", "clasp"] : ["belt", r === "beat" ? "mic" : "behind"]; };
/** `long`: from the shoulder down to where the wrist hangs; `waist` below the shoulder; `front`: how far ahead the trunk comes at a height and a place across. */
export function duty(h: Duty, k: 0 | 1, long: number, waist: number, front: (y: number, x: number) => number, m: boolean): Lay | null {
  // Knuckles over the belt, thumbs behind it, fingers hanging before it.
  if (h === "belt") { const y = waist + (m ? 0.055 : 0.065), x = m ? (k ? 0.150 : 0.132) : 0.128; return { at: [x, y, front(y, x) + /* over the pouch there */ (k ? 0.030 : m ? 0.050 : 0.038)], elbow: [1, -0.35, -0.45], along: [-0.40, -0.88, 0.02], thumb: [-0.75, 0.25, -0.55] }; }
  // Hands resting on the front of a vest one on the other, under the camera; armour stands further out.
  if (h === "vest" || h === "plate") { const y = -long * (k ? 0.465 : 0.450), x = m ? 0.080 : 0.066; return { at: [x, y, front(y, x) + (k ? 0.040 : 0.072) + (h === "plate" ? 0.026 : 0)], elbow: [1, -0.80, -0.20], along: [-0.95, 0.10, 0.02], thumb: [0.10, 0.95, 0.05] }; }
  // The right hand goes over to the left shoulder and closes on it; the left one hangs.
  if (!k) return null; const y = m ? -0.055 : -0.050, x = m ? -0.036 : -0.028; return { at: [x, y, front(y, x) + 0.050], elbow: [0.55, -1, 0.35], along: [-0.80, 0.58, -0.14], thumb: [0.45, 0.80, -0.10] };
}
