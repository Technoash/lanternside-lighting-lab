// How somebody stands in the middle of a movement, written down and put back: every plain number of theirs, as it is. It is for a moment's replay (box.ts), and knows nothing of what the numbers mean, so that it goes on working when the walk changes. Whatever isn't plain (the town, what they wear, a wall they hold on to) stays as it is.
import type { Person } from "../town/person.js";
export type Plain = null | number | boolean | string | { $v: number[] } | { $f: number[] } | { $clip: string } | Plain[] | { [k: string]: Plain };
interface Clips { lib: { head: { clips: { name: string }[] } } }
/** What is somebody's own way of moving, by the names of its classes. Nothing else that is made of a class is gone into. */ const OWN = new Set(["Object", "Array", "Person", "Walker", "Stance", "Swim", "Seam", "Climber", "Leap", "Follow", "Controls", "Lift", "Escalator", "Escalators"]);
/** Left alone: made anew from the rest, or no part of how they move. */ const NOT = new Set(["climb", "body", "hair", "root", "bones", "pieces", "locks", "placed", "shape", "shape0", "shape1", "shape2", "by", "town", "rays", "lib", "ground", "things", "moves", "waters", "feel", "fit", "skirtNet", "hangs", "shoes", "sex", "style", "limbs", "who", "ride", "home", "mate", "score", "p", "lifts", "boats", "spec", "plan", "keys", "said", "taken", "splashes", "wetTo", "wetHair"]);
const big = 256, dotted = (v: object): v is { toArray(): number[]; fromArray(a: number[]): unknown } => typeof (v as { toArray?: unknown }).toArray === "function" && typeof (v as { fromArray?: unknown }).fromArray === "function", round = (n: number): number => (Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : 0);
const clipOf = (v: object, clips: Clips[]): string | null => { for (let k = 0; k < clips.length; k++) if ((clips[k]!.lib.head.clips as object[]).includes(v)) return `${k}:${(v as { name: string }).name}`; return null; };
/** Everything plain in it, some steps deep. What can't be written is left out. */
export function take(o: object, clips: Clips[] = [], deep = 4, seen = new Set<object>()): Plain | undefined {
  if (seen.has(o)) return undefined; if (dotted(o)) return { $v: o.toArray().map(round) }; if (ArrayBuffer.isView(o)) { const a = o as unknown as Float32Array; return a.length <= big ? { $f: Array.from(a, round) } : undefined; }
  const clip = clipOf(o, clips); if (clip) return { $clip: clip }; if (deep < 0 || !OWN.has(o.constructor?.name.replace(/^_/, "") ?? "")) return undefined; seen.add(o);
  const one = (v: unknown): Plain | undefined => (typeof v === "number" ? round(v) : v === null || typeof v === "boolean" || typeof v === "string" ? v : typeof v === "object" ? take(v as object, clips, deep - 1, seen) : undefined);
  if (Array.isArray(o)) { if (o.length > big) return undefined; const l = o.map(one); return l.some((x) => x === undefined) ? undefined : (l as Plain[]); }
  const out: Record<string, Plain> = {}; for (const k of Object.keys(o)) { if (NOT.has(k)) continue; const x = one((o as Record<string, unknown>)[k]); if (x !== undefined) out[k] = x; } return out;
}
/** Put it back into something of the same shape. What has changed its kind since is left as it is, and named. */
export function put(o: object, was: Plain, clips: Clips[] = [], at = "", lost: string[] = []): string[] {
  if (was === null || typeof was !== "object") return lost; if ("$v" in was) { if (dotted(o)) o.fromArray((was as { $v: number[] }).$v); else lost.push(at); return lost; } if ("$f" in was) { const f = (was as { $f: number[] }).$f; if (ArrayBuffer.isView(o) && (o as unknown as Float32Array).length === f.length) (o as unknown as Float32Array).set(f); else lost.push(at); return lost; }
  for (const [k, w] of Object.entries(was as Record<string, Plain>)) {
    const slot = o as Record<string, unknown>, here = at ? `${at}.${k}` : k; if (!(k in slot) && !Array.isArray(o)) { lost.push(here); continue; } const now = slot[k];
    if (w === null || typeof w !== "object") { if (now === undefined || now === null || typeof now === typeof w || w === null) { const own = Object.getOwnPropertyDescriptor(slot, k); if (!own || own.writable) slot[k] = w; } else lost.push(here); }
    else if ("$clip" in w) { const [n, name] = (w as { $clip: string }).$clip.split(/:(.*)/s) as [string, string], c = clips[Number(n)]?.lib.head.clips.find((x) => x.name === name); if (c) slot[k] = c; else lost.push(here); }
    else if (now && typeof now === "object") put(now, w, clips, here, lost); else if (whole(w)) slot[k] = fresh(w); else lost.push(here);
  } return lost;
}
/** Nothing in it but plain things, so that it can be made where there is none now. */ const whole = (w: Plain): boolean => w === null || typeof w !== "object" || (!("$v" in w) && !("$clip" in w) && Object.values(w).every((x) => whole(x as Plain)));
const fresh = (w: Plain): unknown => (w === null || typeof w !== "object" ? w : "$f" in w ? new Float32Array((w as { $f: number[] }).$f) : Array.isArray(w) ? w.map(fresh) : Object.fromEntries(Object.entries(w).map(([k, v]) => [k, fresh(v as Plain)])));
const clipsOf = (p: Person): Clips[] => [p.walker.moves, p.walker.jumps].filter(Boolean) as unknown as Clips[];
/** All of one person's movement. */ export const stance = (p: Person): Plain => take(p, clipsOf(p), 5) ?? null;
/** Put it back. What couldn't be is told. */ export const stand = (p: Person, was: Plain): string[] => put(p, was, clipsOf(p));
