// Mixes that come with the lab, each made from the usual one.
import { defaultMix } from "./model/defaults.js";
import type { Mix } from "./model/types.js";

const from = (name: string, change: (m: Mix) => void): Mix => { const m = defaultMix(); m.name = name; change(m); return m; };
const of = (m: Mix, id: string): Mix["channels"][number] => m.channels.find((c) => c.id === id)!;
export const PRESETS: { about: string; mix: Mix }[] = [
  { about: "Headphones, speech easy to follow", mix: from("Start", () => {}) },
  { about: "Distance and walls count in full, and speech can be lost", mix: from("As in life", (m) => { m.clarity = 0; m.hdr.window = 65; }) },
  { about: "Laptop or desk speakers: less range, more of the quiet", mix: from("Small speakers", (m) => { m.output = "stereo"; m.clarity = 0.85; m.hdr.night = 0.35; const c = of(m, "master"); c.eq = [{ type: "lowcut", hz: 70, db: 0, q: 0.7, on: true }]; c.comp = { ...c.comp, on: true, threshold: -22, ratio: 2, makeup: 2 }; }) },
  { about: "Nothing sudden, for late hours", mix: from("Night", (m) => { m.hdr.night = 0.8; m.limiter.ceiling = -6; of(m, "master").level = -13; }) },
];
