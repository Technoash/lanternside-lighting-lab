// A call from the street to a flat, as plain data: the world maker's own (kit/gate/intercom.mjs there) with types: change both
// or neither. Asked once a tick with what was pressed outside (`out`: "flat:3B") and what somebody in the flat did (`in`).
// `opens` is true for one tick; for as long as the phase is "open" the street door's latch is drawn.
export interface Press { id: string; at: number[]; n: number[]; size: number }
/** An intercom of a world, as its maker wrote it: `door` is an id in `doors`, places are [x, y, z, yaw]. */
export interface CallSpec { id: string; door: string; flats: string[]; panel: { at: number[]; presses: Press[] }; sets: { flat: string; at: number[]; presses: Press[] }[] }
export interface CallState { phase: "idle" | "typing" | "ringing" | "talking" | "open"; flat: string | null; typed: string; left: number; opens: boolean }
export const HOLDS = { typing: 8, ringing: 30, talking: 90, open: 5 };
export const hush = (): CallState => ({ phase: "idle", flat: null, typed: "", left: 0, opens: false });
export function talk(s: CallState, { out = null, in: inn = null, flats = null }: { out?: string | null; in?: string | null; flats?: readonly string[] | null } = {}, dt = 1 / 60): CallState {
  const to = (phase: keyof typeof HOLDS, more: Partial<CallState> = {}): CallState => ({ ...s, opens: false, ...more, phase, left: HOLDS[phase] }), left = Math.max(0, Math.round((s.left - dt) * 1e6) / 1e6), live = s.phase === "ringing" || s.phase === "talking", ring = (flat: string): CallState => (!flats || flats.includes(flat) ? to("ringing", { flat, typed: "" }) : hush());
  if (live && inn === "unlock") return to("open", { opens: true }); if (s.phase === "ringing" && inn === "talk") return to("talking"); if (live && inn === "end") return hush();
  if (out?.startsWith("flat:") && s.phase !== "talking") return ring(out.slice(5));
  if (out?.startsWith("pad:") && s.phase !== "talking") { const k = out.slice(4); if (k === "bell") return s.typed ? ring(s.typed) : hush(); if (k === "C") return hush(); return to("typing", { flat: null, typed: (s.phase === "typing" ? s.typed : "").concat(k).slice(-4) }); }
  return s.phase !== "idle" && left <= 0 ? hush() : { ...s, left, opens: false };
}
