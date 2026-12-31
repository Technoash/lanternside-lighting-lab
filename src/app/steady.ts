// A frame that goes wrong is not the end of the game: the next one is asked for whatever happens, each different error is
// told once, and one that comes back frame after frame is there to be read on the page for as long as it does.

/** Told as the browser tells an error nobody caught: in the console with its place, and to whatever listens for those. */
const tell = (e: unknown): void => { if (typeof reportError === "function") reportError(e); else console.error(e); };
const TOLD = 50;

export class Steady {
  private readonly told = new Set<string>(); private readonly run = new Map<string, { times: number; says: string }>();
  private readonly say: (e: unknown) => void;
  constructor(say: (e: unknown) => void = tell) { this.say = say; }
  /** One part of a frame. The others are done though this one fails. */
  part(name: string, what: () => void): void {
    try { what(); this.run.delete(name); } catch (e) {
      const { message, stack } = e instanceof Error ? e : { message: String(e), stack: "" }, was = this.run.get(name); this.run.set(name, { times: (was?.times ?? 0) + 1, says: message });
      // By where it was thrown: a message with a number in it is not a new error every frame. Never so many that they hide the rest.
      const at = (stack ?? "").split("\n").find((l) => /^\s*at |@/.test(l)) ?? message, key = `${name} ${at.trim()}`; if (this.told.has(key) || this.told.size > TOLD) return; this.told.add(key);
      if (this.told.size > TOLD) this.say(new Error(`more than ${TOLD} different errors: no more of them are told`)); this.say(e);
    }
  }
  /** What fails every frame now, in words; empty when all is well. */
  get failing(): string { return [...this.run].filter(([, r]) => r.times > 9).map(([name, r]) => `${name} fails every frame (${r.times}): ${r.says.slice(0, 160)}`).join("; "); }
}
