// Which sounds get to play when there are more than the limits allow.
export interface Candidate { id: number; channel: string; /** As it would come out, in dB. */ db: number; priority: number; /** Playing now, and with the fine filter now: both hold on a little. */ real: boolean; fine: boolean; /** Has a place, so the fine filter would help. */ placed: boolean }
export interface Limits { real: number; fine: number; floor: number; priorityDb: number; /** The channel and all that hold it. */ chain: (channel: string) => string[]; limit: (channel: string) => number }
export type Why = "playing" | "too quiet" | "channel full" | "all full";
export interface Verdict { why: Why; fine: boolean }
/** dB in favour of what is already so, or two equals would swap every frame. */
const HOLD = 3;

export function rank(list: Candidate[], lim: Limits): Map<number, Verdict> {
  const out = new Map<number, Verdict>(), used = new Map<string, number>(); let real = 0, fine = 0;
  const score = (c: Candidate): number => c.db + c.priority * lim.priorityDb + (c.real ? HOLD : 0);
  const queue: { c: Candidate; s: number }[] = [];
  for (const c of list) if (c.db + (c.real ? HOLD : 0) < lim.floor) out.set(c.id, { why: "too quiet", fine: false }); else queue.push({ c, s: score(c) });
  queue.sort((a, b) => b.s - a.s || a.c.id - b.c.id);
  for (const { c } of queue) {
    const chain = lim.chain(c.channel);
    if (chain.some((id) => (used.get(id) ?? 0) >= lim.limit(id))) { out.set(c.id, { why: "channel full", fine: false }); continue; }
    if (real >= lim.real) { out.set(c.id, { why: "all full", fine: false }); continue; }
    real++; for (const id of chain) used.set(id, (used.get(id) ?? 0) + 1);
    out.set(c.id, { why: "playing", fine: false });
  }
  // The fine filter goes by what the ear would miss, so a nudge for having it already counts here too.
  for (const { c } of queue.filter(({ c }) => c.placed && out.get(c.id)!.why === "playing").sort((a, b) => b.s + (b.c.fine ? HOLD : 0) - a.s - (a.c.fine ? HOLD : 0))) if (fine < lim.fine) { fine++; out.get(c.id)!.fine = true; }
  return out;
}
