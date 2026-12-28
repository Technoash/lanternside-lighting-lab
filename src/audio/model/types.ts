// The shape of a mix: plain data, all of it safe to write as JSON. See docs/AUDIO.md, "The engine as built".
import type { Curve } from "./math.js";

export type BandType = "lowcut" | "lowshelf" | "peak" | "notch" | "highshelf" | "highcut";
export interface Band { type: BandType; hz: number; db: number; q: number; on: boolean }
export interface Compressor { on: boolean; threshold: number; ratio: number; knee: number; attack: number; release: number; makeup: number }

/** How a channel's sounds sit in the world. */
export interface Spatial {
  /** 1 comes from its place, 0 from the middle of the head. */ placed: number;
  /** Of the finished stereo picture: 0 is mono, 1 as it is, 2 wide. */ width: number;
  /** Metres: at full level inside `near`, silent at `far`. */ near: number; far: number;
  /** 1 is nature's 6 dB for each doubling of distance. */ rolloff: number;
  /** Used instead of the three above when it has points: [metres, dB]. */ curve: Curve;
  /** How much walls muffle it, and how much distance dulls it: 0 to 1. */ muffle: number; air: number;
  /** How much of its reverb outlasts distance: 0 fades with the sound, 1 does not fade. */ farWet: number;
}
export type Effect =
  | { type: "reverb"; /** Take the room from the acoustics rather than from these numbers. */ follow: boolean; seconds: number; size: number; damping: number; predelay: number }
  | { type: "echo"; time: number; feedback: number; damping: number };

export interface Channel {
  id: string; name: string; /** Null only for the master. */ parent: string | null;
  level: number; mute: boolean; solo: boolean;
  eq: Band[]; comp: Compressor;
  /** To channels that hold an effect, in dB. */ sends: Record<string, number>;
  spatial: Spatial;
  /** Most sounds at once, children included, and how much they matter against others: 0 to 10. */ limit: number; priority: number;
  /** Kept easy to follow by the clarity control. */ speech: boolean;
  /** Steps back when something louder is heard. */ hdr: boolean;
  effect: Effect | null;
}

export interface Duck {
  id: string; on: boolean; /** The channel that is listened for, and the one that drops. */ by: string; of: string;
  /** Speech ducks by this much at full clarity, less below it. */ db: number;
  /** Seconds to get there, to wait, and to come back. */ attack: number; hold: number; release: number; /** `by` must be louder than this. */ threshold: number;
}
export interface SnapshotChannel { level?: number; lowpass?: number; highpass?: number; /** Added to every send. */ send?: number }
export interface SnapshotMaster { window?: number; night?: number; clarity?: number }
export interface Snapshot {
  id: string; name: string; /** Low ones are laid down first. */ priority: number;
  /** "add" joins what is under it, "replace" covers it. */ mode: "add" | "replace";
  /** Seconds. */ fadeIn: number; fadeOut: number;
  channels: Record<string, SnapshotChannel>; master: SnapshotMaster;
}

export type Output = "headphones" | "stereo" | "5.1" | "7.1";
export interface Mix {
  format: "lab-mix"; version: number; name: string; output: Output;
  /** 0 is as in life, 1 keeps speech easy to follow. */ clarity: number;
  /** `top` is the loudness (dB in the world) that plays at full level when nothing is louder; `window` how far under the loudest is still heard; `release` in dB a second. */
  hdr: { on: boolean; top: number; window: number; release: number; /** 0 to 1: brings loud and quiet together. */ night: number };
  limiter: { ceiling: number; release: number };
  /** Most sounds playing, most of those placed with the costly headphone filter, the level nobody hears, and what one step of priority is worth in dB. */
  voices: { real: number; fine: number; floor: number; priorityDb: number };
  channels: Channel[]; snapshots: Snapshot[]; ducks: Duck[];
  /** One cue made louder or quieter, in dB. */ trims: Record<string, number>;
}

/** A game value turned into a change. `to` is one of the names below, or a control of a live sound. */
export interface Param { from: string; to: "level" | "pitch" | "lowpass" | /** See Applied in cues.ts. */ "told" | (string & {}); curve: Curve }
/** Plays only when every value named matches: one of a list of words, or inside a range of numbers. */
export type When = Record<string, string[] | [number, number]>;
export interface Layer {
  /** Takes in turn from these. */ sounds: string[]; pick: "shuffle" | "random" | "order";
  level: [number, number]; pitch: [number, number]; delay: [number, number]; chance: number; when: When; params: Param[];
}
export interface Cue {
  id: string; name: string; channel: string;
  /** dB in the world at `spatial.near`: a quiet step 45, talk 65, a passing car 75, a siren 100. */ loud: number;
  /** Added to the channel's. */ priority: number;
  /** One place, all round, or straight to the ears. */ place: "object" | "bed" | "direct";
  loop: boolean; layers: Layer[]; level: [number, number]; pitch: [number, number]; params: Param[];
  max: number; /** When there are already `max`. */ full: "oldest" | "quietest" | "refuse"; cooldown: number;
  fadeIn: number; fadeOut: number;
  /** Metres across: from inside it the sound has no direction. */ size: number;
  /** Degrees; full inside `inner`, `outerDb` beyond `outer`. */ cone: { inner: number; outer: number; outerDb: number } | null;
  /** Instead of the channel's own. */ near: number | null; far: number | null;
}
export type Values = Record<string, number | string>;
