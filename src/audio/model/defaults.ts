// What a mix and a cue are before anyone changes them. Every level here is a starting value, to be tuned by ear.
import type { Band, BandType, Channel, Compressor, Cue, Duck, Layer, Mix, Snapshot, Spatial } from "./types.js";

export const MIX_VERSION = 1;
export const MASTER = "master";
export const BAND_TYPES: BandType[] = ["lowcut", "lowshelf", "peak", "notch", "highshelf", "highcut"];

export const band = (type: BandType = "peak", hz = 1000, db = 0, q = 0.7): Band => ({ type, hz, db, q, on: true });
export const compressor = (over: Partial<Compressor> = {}): Compressor => ({ on: false, threshold: -20, ratio: 3, knee: 6, attack: 0.01, release: 0.15, makeup: 0, ...over });
export const spatial = (over: Partial<Spatial> = {}): Spatial => ({ placed: 1, width: 1, near: 1, far: 120, rolloff: 1, curve: [], muffle: 1, air: 1, farWet: 0.4, ...over });
export function channel(id: string, name: string, over: Partial<Channel> = {}): Channel {
  return { id, name, parent: MASTER, level: 0, mute: false, solo: false, eq: [], comp: compressor(), sends: {}, spatial: spatial(), limit: 32, priority: 4, speech: false, hdr: true, effect: null, ...over };
}
export const duck = (by: string, of: string, db: number): Duck => ({ id: `${by}-${of}`, on: true, by, of, db, attack: 0.12, hold: 0.45, release: 0.9, threshold: -50 });
export const snapshot = (id: string, name: string, over: Partial<Snapshot> = {}): Snapshot => ({ id, name, priority: 0, mode: "add", fadeIn: 1, fadeOut: 1, channels: {}, master: {}, ...over });

export function defaultMix(): Mix {
  return {
    format: "lab-mix", version: MIX_VERSION, name: "Start", output: "headphones", clarity: 0.7,
    hdr: { on: true, top: 66, window: 50, release: 12, night: 0 },
    limiter: { ceiling: -1, release: 0.12 },
    voices: { real: 48, fine: 24, floor: -66, priorityDb: 4 },
    channels: [
      channel(MASTER, "Master", { parent: null, level: -9, limit: 256, priority: 0, hdr: false }),
      channel("voice", "Voice", { sends: { reverb: -16 }, eq: [band("lowcut", 90), band("peak", 2800, 1.5, 0.8)], spatial: spatial({ near: 1.5, far: 60 }), limit: 6, priority: 9, speech: true, hdr: false }),
      channel("steps", "Steps and cloth", { sends: { reverb: -16 }, spatial: spatial({ far: 45 }), limit: 12, priority: 5 }),
      channel("cars", "Cars", { level: -3, sends: { reverb: -18 }, spatial: spatial({ near: 2, far: 250 }), limit: 12, priority: 6 }),
      channel("weather", "Weather", { sends: { reverb: -26 }, spatial: spatial({ far: 60 }), limit: 12, priority: 5 }),
      channel("shelter", "Rain overhead", { sends: { reverb: -20 }, limit: 6, priority: 5 }), // Apart from the weather, which being indoors shuts out.
      channel("arms", "Weapons", { sends: { reverb: -13 }, spatial: spatial({ near: 1, far: 600, air: 1 }), limit: 24, priority: 8 }),
      channel("water", "In the water", { sends: { reverb: -30 }, spatial: spatial({ far: 40 }), limit: 8, priority: 6 }), // Apart from the weather, for it is what is left when your head goes under.
      channel("town", "Town", { sends: { reverb: -12 }, spatial: spatial({ far: 180 }), limit: 16, priority: 3 }),
      channel("music", "Music", { sends: { reverb: -20 }, spatial: spatial({ near: 1.5, far: 90 }), limit: 4, priority: 7, hdr: false }),
      channel("interface", "Interface", { spatial: spatial({ placed: 0 }), limit: 6, priority: 10, hdr: false }),
      channel("reverb", "Reverb", { hdr: false, effect: { type: "reverb", follow: true, seconds: 0.8, size: 1, damping: 5000, predelay: 0.01 }, eq: [band("lowcut", 120)] }),
    ],
    ducks: [duck("voice", "steps", -4.3), duck("voice", "cars", -5.7), duck("voice", "weather", -4.3), duck("voice", "shelter", -4.3), duck("voice", "town", -5.7), duck("voice", "music", -11.4)],
    snapshots: [
      snapshot("indoors", "Indoors", { priority: 10, fadeIn: 0.8, fadeOut: 0.8, channels: { weather: { level: -10, lowpass: 900 }, cars: { level: -5, lowpass: 1800 } } }),
      snapshot("in-car", "In the car", { priority: 20, fadeIn: 0.5, fadeOut: 0.5, channels: { weather: { level: -6, lowpass: 1400 }, town: { level: -9, lowpass: 1200 }, steps: { level: -12 } } }),
      snapshot("underwater", "Under water", { priority: 50, fadeIn: 0.09, fadeOut: 0.16, channels: { voice: { level: -12, lowpass: 450 }, steps: { level: -14, lowpass: 500 }, cars: { level: -20, lowpass: 260 }, weather: { level: -11, lowpass: 320 }, shelter: { level: -18, lowpass: 300 }, town: { level: -26, lowpass: 220 } } }),
      snapshot("heavy-rain", "Heavy rain", { priority: 5, fadeIn: 2.5, fadeOut: 4, channels: { weather: { level: 3 }, town: { level: -4, lowpass: 7000 } } }),
      snapshot("talking", "Talking", { priority: 30, fadeIn: 0.6, fadeOut: 1.2, channels: { town: { level: -2 }, music: { level: -3 } }, master: { clarity: 0.85 } }),
      snapshot("deaf", "Ears ringing", { priority: 60, fadeIn: 0.03, fadeOut: 3.5, channels: Object.fromEntries(["voice", "steps", "cars", "weather", "town", "arms", "music"].map((id) => [id, { level: -16, lowpass: 520 }])) }),
      snapshot("night", "Night listening", { priority: 40, fadeIn: 1, fadeOut: 1, master: { night: 0.7 } }),
      snapshot("menu", "Menu", { priority: 100, mode: "replace", fadeIn: 0.25, fadeOut: 0.4, channels: Object.fromEntries(["voice", "steps", "cars", "weather", "town"].map((id) => [id, { level: -14, lowpass: 700 }])) }),
    ],
    trims: {},
  };
}

export const layer = (over: Partial<Layer> = {}): Layer => ({ sounds: [], pick: "shuffle", level: [0, 0], pitch: [0, 0], delay: [0, 0], chance: 1, when: {}, params: [], ...over });
export function cue(id: string, over: Partial<Cue> = {}): Cue {
  return { id, name: id, channel: MASTER, loud: 60, priority: 0, place: "object", loop: false, layers: [], level: [0, 0], pitch: [0, 0], params: [], max: 8, full: "oldest", cooldown: 0, fadeIn: 0, fadeOut: 0.05, size: 0, cone: null, near: null, far: null, ...over };
}
