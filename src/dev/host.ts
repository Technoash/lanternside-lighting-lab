// Who started this game, if not a person opening the page: set by the lab command before main.ts runs (tools/lab). In ordinary play there is none, and nothing here changes anything.
export interface Host {
  /** Whether anything is drawn. Without it the game is only worked out, and needs no graphics card. */ draws: boolean;
  /** Worlds found on this machine that worlds.ts does not list: names of folders under public/. */ worlds?: string[];
  /** What every random number of this run comes from. */ seed?: number;
  /** People in the street: without them a game is up in half the time. */ crowd?: boolean;
  /** Which version of the code this is. */ code?: string;
}
const g = globalThis as { labHost?: Host };
export const host = g.labHost ?? null;
/** Worked out and never drawn. */ export const undrawn = host !== null && !host.draws;
/** The clock on the wall, whatever the game is told. */ export const realNow = performance.now.bind(performance);
/** What a hosted game takes for the time of day: its own steps, so that a run can be had again (clock.ts moves it). */ export const gameNow = { ms: 0 };
if (host) {
  let s = (host.seed ?? 1) >>> 0; Math.random = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  performance.now = () => gameNow.ms;
}
