// Channels as a tree: who holds whom, and who is heard when some are muted or soloed.
import { OFF } from "./math.js";
import type { Channel } from "./types.js";

export class Tree {
  readonly byId: Map<string, Channel>;
  /** Parents before children. */ readonly order: Channel[] = [];
  private readonly chains = new Map<string, string[]>();
  constructor(channels: Channel[]) {
    this.byId = new Map(channels.map((c) => [c.id, c]));
    const kids = new Map<string | null, Channel[]>();
    for (const c of channels) kids.set(c.parent, [...(kids.get(c.parent) ?? []), c]);
    const walk = (parent: string | null, above: string[]): void => { for (const c of kids.get(parent) ?? []) { const chain = [c.id, ...above]; this.order.push(c); this.chains.set(c.id, chain); walk(c.id, chain); } };
    walk(null, []);
  }
  /** The channel itself, then each one that holds it, up to the master. */
  chain(id: string): string[] { return this.chains.get(id) ?? []; }
  /** While anything is soloed: it, what it holds, what holds it, and the effects it feeds. */
  heard(): Set<string> {
    const solo = this.order.filter((c) => c.solo), all = new Set(this.order.map((c) => c.id));
    if (!solo.length) return all;
    const out = new Set<string>();
    for (const c of this.order) if (this.chain(c.id).some((id) => this.byId.get(id)!.solo)) { for (const id of this.chain(c.id)) out.add(id); for (const to of Object.keys(c.sends)) for (const id of this.chain(to)) out.add(id); }
    return out;
  }
  /** Each channel's own level in dB, with mute and solo counted. */
  levels(): Map<string, number> {
    const heard = this.heard();
    return new Map(this.order.map((c) => [c.id, c.mute || !heard.has(c.id) ? OFF : c.level]));
  }
}
