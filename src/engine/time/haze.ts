// How hazy the air is: one number that the air far off, the lit air close by and the far end of a reflection all go by, so
// that they can never say different things. 1 is as thick as it once was in every weather and at every hour; on a clear day
// that greyed out most of what is worth seeing at the end of a street, and it is never thicker than that now by itself.
//
// It hangs on the day, the hour and the weather and on nothing else: not on where the eye is, nor on what has loaded. The
// same three give the same air. The weather's part comes and goes over half a minute or so, whatever brought it.
/** What a metre of the lit air close by hides, where the haze is 1 and the eye is open as by day. */
export const NEAR = 0.0014;
export interface Weather { /** As it is asked of the sky: 1 is grey all over, more has no gaps. */ cover: number; /** 0 to 1. */ rain: number; /** Metres a second. */ wind: number }
/** How long the weather's part takes to be two thirds of the way there, seconds. */
const LAG = 15;
/** Through a day with nothing in the sky: hour and how hazy. Clearest after noon, when the warm ground has lifted it; thicker again as the evening cools. */
const CLEAR: readonly (readonly [number, number])[] = [[0, 0.5], [5, 0.54], [7, 0.56], [10, 0.45], [13.5, 0.4], [16.5, 0.42], [18.75, 0.52], [21, 0.5], [24, 0.5]];
const ease = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const die = (n: number): number => { let h = Math.imul(n | 0, 747796405) ^ 0x2f6b5d1; h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 8) / 16777216; };
/** From one number a whole step apart to the next, with no corners. */
const along = (t: number): number => { const i = Math.floor(t); return die(i) + (die(i + 1) - die(i)) * ease(0, 1, t - i); };
function clear(hour: number): number { let k = 1; while (k < CLEAR.length - 1 && hour > CLEAR[k]![0]) k++; const [a, x] = CLEAR[k - 1]!, [b, y] = CLEAR[k]!; return x + (y - x) * ease(a, b, hour); }
/** What rain adds: most of it with the first of the rain, but never all at once, so that rain beginning is no step. */
const wash = (rain: number): number => { const r = Math.min(1, Math.max(0, rain)); return r * (2 - r); };
/** How misty the morning of a day is, 0 to 1: most hardly, one in a while a good deal. */
export const mistOf = (day: number): number => 0.05 + 0.95 * die(day * 2 + 901) ** 3;
/** How hazy it is. Runs on without a step from one day into the next. */
export function hazeAt(day: number, hour: number, w: Weather): number {
  // Mist lies in still air about sunrise and is gone by mid-morning. Wind carries it off, and rain has its own.
  const mist = 0.35 * mistOf(day) * ease(4.5, 7, hour) * (1 - ease(7.5, 10.5, hour)) * (1 - ease(2, 5, w.wind)) * (1 - 0.7 * w.rain);
  const drifts = 0.05 * (2 * along((day * 24 + hour) / 3) - 1), grey = 0.15 * ease(0.7, 1.3, w.cover);
  return Math.min(1, Math.max(0.3, clear(hour) + drifts + mist + grey + 0.35 * wash(w.rain)));
}
/** The air as time goes by. */
export class Haze {
  /** Which day it is. The clock running past midnight makes it the next. */ day = 0; /** Whether it goes by the hour and the weather, or stays at `held`. */ varies = true; held = 0.5; /** How hazy it is now. */ now = 0.5;
  private readonly w: Weather = { cover: 0, rain: 0, wind: 0 }; private hour = -1; private fresh = true;
  /** The next step has its weather at once: somebody is put down somewhere else, in another weather. */ cut(): void { this.fresh = true; }
  step(dt: number, hour: number, to: Weather): void {
    /* Run past midnight, either way, and not put to another hour. */ if (this.hour >= 0) { const by = hour - this.hour; if (by < -23.5) this.day++; else if (by > 23.5) this.day--; } this.hour = hour;
    const k = this.fresh ? 1 : 1 - Math.exp(-dt / LAG), w = this.w; this.fresh = false; w.cover += (to.cover - w.cover) * k; w.rain += (to.rain - w.rain) * k; w.wind += (to.wind - w.wind) * k;
    this.now = this.varies ? hazeAt(this.day, hour, w) : this.held;
  }
  /** What a metre of the lit air close by hides. `open`: how far the eye has opened for the hour; `night`: 0 to 1. By night this is what draws the shafts and rings of lamps, and it reaches 70 m and no further, so it is thinned less than the rest. */
  near(strength: number, open: number, night: number): number { const k = this.now; return NEAR * strength * (k + (Math.max(k, 0.75) - k) * night) * (1 + 0.8 * Math.max(0, open - 1)); }
}
