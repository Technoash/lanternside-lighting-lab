// When the audio thread falls behind, cost is cut a step at a time, and given back after a calm spell.
const STEPS = [{ fine: 1, real: 1 }, { fine: 0.5, real: 1 }, { fine: 0, real: 1 }, { fine: 0, real: 0.6 }, { fine: 0, real: 0.35 }];
const CALM = 20;
export class Governor {
  step = 0;
  private seen: number | null = null; private bad = -Infinity; private moved = -Infinity;
  /** `dropouts` is the browser's running count. */
  update(now: number, dropouts: number): { fine: number; real: number } {
    const fresh = this.seen === null ? 0 : dropouts - this.seen; this.seen = dropouts;
    if (fresh > 0) { if (now - this.bad < 5 && now - this.moved > 1 && this.step < STEPS.length - 1) { this.step++; this.moved = now; } this.bad = now; } // One alone may be the machine; two in five seconds are ours.
    else if (this.step && now - Math.max(this.bad, this.moved) > CALM) { this.step--; this.moved = now; }
    return STEPS[this.step];
  }
}
