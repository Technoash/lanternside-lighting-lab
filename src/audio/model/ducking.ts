// One channel dropping while another is heard.
import { towards } from "./math.js";
import type { Duck } from "./types.js";

interface State { amount: number; wait: number }
export class Ducker {
  private readonly states = new Map<string, State>();
  /** How far into its duck a rule is, 0 to 1. */
  amount(id: string): number { return this.states.get(id)?.amount ?? 0; }
  /** Moves every rule on, and gives each ducked channel its dB. Rules on one channel do not add up: the deepest wins. */
  step(dt: number, rules: Duck[], levelOf: (channel: string) => number, strengthOf: (rule: Duck) => number): Map<string, number> {
    const out = new Map<string, number>(), live = new Set<string>();
    for (const rule of rules) {
      live.add(rule.id); let s = this.states.get(rule.id); if (!s) this.states.set(rule.id, (s = { amount: 0, wait: 0 }));
      const heard = rule.on && levelOf(rule.by) > rule.threshold;
      if (heard) s.wait = rule.hold; else s.wait = rule.on ? s.wait - dt : 0;
      const want = heard || s.wait > 0 ? 1 : 0;
      s.amount += (want - s.amount) * towards(dt, (want ? rule.attack : rule.release) / 3); // Three time constants is 95% there.
      if (s.amount < 1e-4) s.amount = 0;
      out.set(rule.of, Math.min(out.get(rule.of) ?? 0, rule.db * s.amount * strengthOf(rule)));
    }
    for (const id of this.states.keys()) if (!live.has(id)) this.states.delete(id);
    return out;
  }
}
