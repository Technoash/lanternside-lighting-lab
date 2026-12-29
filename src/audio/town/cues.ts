// What the town can say, and what each of it sounds like. Every loudness here is in dB up close, as in the world, and
// every one can be trimmed on the desk.
import { SoundBank, type Instrument, type Ready, type Workshop } from "../bank.js";
import { cue, layer } from "../model/defaults.js";
import type { Cue, Layer, When } from "../model/types.js";
import { glide } from "../graph/slot.js";
import liveUrl from "./live.js?url";
import { animalCues, animalRecipes } from "./animals.js";
import { afloatBank, afloatCues } from "./afloat.js";
import { BIRDS, CLOTHS, recipes, SHOES, TAKES, type Floor, type Shoe, type Top } from "./made.js";

/** Something from live.js. `slow`: seconds each control takes to follow, unless it is named in `quick`. */
const live = (kind: string, parts: number, slow = 0.05, options: Record<string, unknown> = {}, quick: Record<string, number> = {}): Instrument => (ctx) => {
  const n = new AudioWorkletNode(ctx, `town-${kind}`, { numberOfInputs: 0, outputChannelCount: [parts], processorOptions: { parts, ...options } });
  return { output: n, set: (name, v, now) => { const p = n.parameters.get(name); if (p) glide(p, v, now, quick[name] ?? slow); }, stop: (at) => n.port.postMessage(at) };
};
export const RAIN_ON = ["street", "leaves", "roof", "car", "cloth", "glass"] as const;
/** On its own thread where there are threads; otherwise the bank makes them itself. */
const elsewhere: Workshop = (rate) => new Promise<Ready[]>((done, fail) => { if (typeof Worker === "undefined") { fail(new Error("no threads")); return; } const w = new Worker(new URL("./made.worker.ts", import.meta.url), { type: "module" }); const end = (): void => { clearTimeout(late); w.terminate(); }, late = setTimeout(() => { end(); fail(new Error("too slow")); }, 15000); w.onmessage = (e: MessageEvent<Ready[]>) => { end(); done(e.data); }; w.onerror = () => { end(); fail(new Error("the maker stopped")); }; w.postMessage(rate); });

export function townBank(bank = new SoundBank()): SoundBank {
  bank.module(liveUrl).workshop(elsewhere); for (const [name, make] of recipes()) bank.samples(name, make); for (const [name, make] of animalRecipes()) bank.samples(name, make);
  for (const on of RAIN_ON) bank.instrument(`rain.${on}`, live("rain", 4, 0.25, { on })); bank.instrument("rain.own", live("rain", 1, 0.25, { on: "car" }));
  return afloatBank(bank).instrument("wind.leaves", live("wind", 4, 0.12, { of: "leaves" })).instrument("wind.air", live("wind", 4, 0.12, { of: "air" })).instrument("sea", live("sea", 4, 0.5, {}, { c0: 0.07, c1: 0.07, c2: 0.07, c3: 0.07 })).instrument("under", live("under", 4, 0.15)).instrument("hum", live("hum", 4, 0.8))
    .instrument("engine", live("engine", 1, 0.03)).instrument("road", live("road", 1, 0.05)).instrument("passing", live("passing", 1, 0.05)).instrument("bike", live("bike", 1, 0.04)).instrument("air", live("air", 4, 0.12))
    .instrument("craft.prop", live("craft", 1, 0.06, { of: "prop" })).instrument("craft.rotor", live("craft", 1, 0.06, { of: "rotor" })).instrument("craft.quad", live("craft", 1, 0.04, { of: "quad" })).instrument("craft.jet", live("craft", 1, 0.08, { of: "jet" })).instrument("craft.fan", live("craft", 1, 0.12, { of: "fan" })).instrument("horn.reed", live("horn", 1, 0.03, { of: "reed" })).instrument("horn.shaker", live("horn", 1, 0.03, { of: "shaker" }));
}

/** A control of a live sound that takes a value of the same name as it is, between two ends. */
const straight = (name: string, lo = 0, hi = 1, from = name): Layer["params"][number] => ({ from, to: name, curve: [[lo, lo], [hi, hi]] }), quarters = [0, 1, 2, 3].map((k) => straight(`q${k}`));
/** A live sound gets quieter by itself. This tells the mix by how much, so that a car ticking over does not push the birds aside as if it were at full tilt. Measured by audio-sums.mjs. */
const told = (from: string, curve: [number, number][]): Layer["params"][number] => ({ from, to: "told", curve }), RAIN = told("rain", [[0.02, -36], [0.1, -21], [0.35, -9.5], [1, 0]]), BLOW = told("blow", [[0.4, -50], [1.6, -25], [6, 0], [12, 6]]), FILM = told("film", [[0, 0], [1, 5]]);
const bed = (id: string, name: string, channel: string, loud: number, sound: string, params: Layer["params"], over: Partial<Cue> = {}): Cue => cue(id, { name, channel, loud, loop: true, place: "bed", fadeIn: 0.6, fadeOut: 0.8, max: 1, full: "refuse", layers: [layer({ sounds: [sound] })], params, ...over });

// ---- Footfalls ----
const ON: Record<Floor, string[]> = { hard: ["default", "asphalt", "brick", "ceramic", "concrete", "glass", "plaster", "rock"], hollow: ["wood"], ringing: ["metal", "paintedmetal"], soft: ["bark", "carpet", "cloth", "dirt", "foliage", "grass", "gravel", "mud", "sand", "snow", "water"] };
const LYING: Record<Top, { made: string[]; grit: number; scuff: number }> = {
  paving: { made: ["default", "asphalt", "brick", "concrete", "rock"], grit: -8, scuff: -11 }, tile: { made: ["ceramic", "glass", "plaster"], grit: -15, scuff: -15 }, boards: { made: ["wood"], grit: -14, scuff: -14 }, plate: { made: ["metal", "paintedmetal"], grit: -14, scuff: -13 }, carpet: { made: ["carpet", "cloth"], grit: -11, scuff: -14 },
  grass: { made: ["grass", "foliage", "bark"], grit: -5, scuff: -7 }, gravel: { made: ["gravel"], grit: 4, scuff: 0 }, dirt: { made: ["dirt", "mud"], grit: -5, scuff: -9 }, sand: { made: ["sand", "snow", "water"], grit: -4, scuff: -6 },
};
/** Against trainers, on the same ground. */
const HARDER: Record<Shoe, number> = { shoes: 0, sandals: 1, thongs: 0, clogs: 6 }, WALK: [number, number] = [0, 2.3], RUN: [number, number] = [2.3, 20];
const takes = (name: string, n = TAKES): string[] => Array.from({ length: n }, (_, k) => `${name}.${k}`);
function footfall(shoes: readonly Shoe[]): Layer[] {
  const out: Layer[] = [], at = (surface: string[], more: When = {}): When => ({ surface, ...more });
  for (const s of shoes) for (const [floor, surface] of Object.entries(ON) as [Floor, string[]][]) {
    const db = HARDER[s] + { hard: 0, hollow: 3, ringing: 2, soft: -5 }[floor]; out.push(layer({ sounds: takes(`heel.${s}.${floor}`), level: [db - 1.5, db], pitch: [-0.6, 0.6], when: at(surface, { shoe: [s] }) }));
    // Walking, the ball of the foot comes down about a tenth of a second after the heel; running, almost with it.
    for (const [speed, delay, down] of [[WALK, [0.082, 0.112], -5], [RUN, [0.014, 0.028], -1.5]] as [[number, number], [number, number], number][]) out.push(layer({ sounds: takes(`toe.${s}.${floor}`), level: [db + down - 2, db + down], pitch: [-0.6, 0.6], delay, when: at(surface, { shoe: [s], speed }) }));
  }
  if (shoes.includes("thongs")) out.push(layer({ sounds: takes("flip"), level: [-6, -2], pitch: [-1, 1], delay: [0.30, 0.36], when: { shoe: ["thongs"], speed: WALK } }), layer({ sounds: takes("flip"), level: [-4, 0], pitch: [-1, 1], delay: [0.13, 0.17], when: { shoe: ["thongs"], speed: RUN } }));
  for (const [top, { made, grit, scuff }] of Object.entries(LYING) as [Top, { made: string[]; grit: number; scuff: number }][]) out.push(layer({ sounds: takes(`grit.${top}`, TAKES + 2), level: [grit - 2, grit + 1], pitch: [-1.5, 1.5], when: at(made), /* Wet ground holds its grit. */ params: [{ from: "wet", to: "level", curve: [[0.2, 0], [0.8, -5]] }] }),
    layer({ sounds: takes(`scuff.${top}`), level: [scuff - 4, scuff], pitch: [-1.5, 1.5], delay: [0.46, 0.56], chance: 0.6, when: at(made, { speed: [0.3, 2.3] }) }), layer({ sounds: takes(`scuff.${top}`), level: [scuff - 1, scuff + 2], pitch: [0, 2], delay: [0.12, 0.17], chance: 0.8, when: at(made, { speed: RUN }) }));
  out.push(layer({ sounds: takes("splash", 6), level: [-7, -3], pitch: [-2, 2], delay: [0, 0.012], when: { surface: ["default", "asphalt", "brick", "concrete", "rock", "ceramic", "wood", "metal", "paintedmetal", "dirt", "mud", "sand", "gravel"], wet: [0.3, 1] }, params: [{ from: "wet", to: "level", curve: [[0.3, -14], [0.7, -3], [1, 0]] }] }));
  return out;
}
const PACE: Layer["params"] = [{ from: "speed", to: "level", curve: [[0.4, -8], [1.4, 0], [3, 5], [5.4, 9]] }];
const steps = (id: string, name: string, loud: number, pitch: number): Cue => cue(id, { name, channel: "steps", loud, pitch: [pitch - 0.5, pitch + 0.5], level: [-1.5, 0], max: 4, size: 0.3, fadeOut: 0.04, layers: footfall(SHOES), params: PACE });

/** Heard from its own seat, through the skin of it. */
const CABIN: Layer["params"] = [{ from: "inside", to: "level", curve: [[0, 0], [1, -6]] }, { from: "inside", to: "lowpass", curve: [[0, 18000], [1, 2300]] }];
const craft = (of: string, name: string, loud: number, size: number, tell: Layer["params"][number]): Cue => cue(`craft-${of}`, { name, channel: "cars", loud, priority: 2, loop: true, fadeIn: 0.15, fadeOut: 0.5, max: 1, full: "refuse", size, near: Math.max(1.5, size * 1.4), far: of === "quad" ? 250 : 4000, layers: [layer({ sounds: [`craft.${of}`] })], params: [straight("turn", 0, 1.3), straight("load", 0, 1.3), straight("speed", 0, 400), straight("pitch", 0.5, 2), tell, ...CABIN] });

export const townCues = (): Cue[] => [
  ...animalCues(),
  ...afloatCues(),
  bed("rain-street", "Rain on the street", "weather", 64, "rain.street", [straight("rain"), RAIN, ...quarters]), bed("rain-leaves", "Rain on leaves", "weather", 62, "rain.leaves", [straight("rain"), RAIN, ...quarters]), bed("rain-roof", "Rain on the roof over you", "shelter", 60, "rain.roof", [straight("rain"), RAIN, ...quarters]),
  bed("rain-cloth", "Rain on an awning", "shelter", 63, "rain.cloth", [straight("rain"), RAIN, ...quarters]), bed("rain-glass", "Rain on windows", "shelter", 56, "rain.glass", [straight("rain"), RAIN, ...quarters]),
  cue("rain-car", { name: "Rain on a car", channel: "weather", loud: 61, loop: true, fadeIn: 0.5, fadeOut: 0.6, max: 3, full: "refuse", size: 3, near: 1.5, far: 25, layers: [layer({ sounds: ["rain.own"] })], params: [straight("rain"), RAIN] }),
  bed("wind-leaves", "Wind in leaves", "weather", 60, "wind.leaves", [straight("blow", 0, 30), BLOW, ...quarters]), bed("wind-air", "Wind", "weather", 63, "wind.air", [straight("blow", 0, 30), straight("howl"), BLOW, ...quarters]),
  bed("sea", "Sea", "weather", 64, "sea", [straight("surf"), told("surf", [[0, -15], [1, 0]]), straight("size"), straight("seen"), ...[0, 1, 2, 3].map((k) => straight(`c${k}`)), ...quarters, { from: "shore", to: "level", curve: [[8, 0], [20, -4], [50, -10], [120, -18], [240, -30]] }, { from: "shore", to: "lowpass", curve: [[10, 16000], [60, 7000], [240, 2200]] }]),
  bed("under", "Under water", "water", 60, "under", [straight("deep"), straight("surge"), told("surge", [[0, -6], [1, 0]])], { fadeIn: 0.12, fadeOut: 0.18 }),
  cue("swim-splash", { name: "Hands and feet in water", channel: "water", loud: 62, max: 5, full: "quietest", size: 0.4, near: 1.5, far: 40, pitch: [-5, 1], level: [-3, 0], layers: [layer({ sounds: takes("splash", 6) })], params: [{ from: "hard", to: "level", curve: [[0, -22], [0.3, -9], [1, 4]] }, { from: "hard", to: "pitch", curve: [[0, 3], [1, -7]] }] }),
  bed("town-far", "Town far off", "town", 57, "hum", [straight("busy"), told("busy", [[0, -18], [1, 0]]), straight("bright"), { from: "indoors", to: "level", curve: [[0, 0], [1, -9]] }, { from: "indoors", to: "lowpass", curve: [[0, 9000], [0.3, 2500], [1, 450]] }], { fadeIn: 2, fadeOut: 2 }),
  cue("bird", { name: "Bird", channel: "town", loud: 58, max: 3, full: "refuse", near: 3, far: 90, pitch: [-0.7, 0.7], level: [-9, 0], fadeOut: 0.1, layers: [layer({ sounds: takes("bird", BIRDS) })] }),
  steps("step-her", "Her steps", 64, 1.6), steps("step-him", "His steps", 66, -1.4),
  cue("step-passer", { name: "Passers' steps", channel: "steps", loud: 58, priority: -2, pitch: [-2, 2], level: [-4, 0], max: 6, size: 0.3, far: 28, layers: footfall(["shoes"]), params: PACE }),
  cue("land", { name: "Landing", channel: "steps", loud: 62, max: 2, size: 0.3, layers: [layer({ sounds: takes("thud", 3), pitch: [-1, 1] })], params: [{ from: "fell", to: "level", curve: [[1.5, -12], [4, 0], [8, 6]] }] }),
  ...CLOTHS.map((c) => cue(`cloth-${c}`, { name: { skirt: "Skirt", denim: "Denim", light: "Light cloth" }[c], channel: "steps", loud: { skirt: 47, denim: 45, light: 43 }[c], priority: -1, max: 3, full: "quietest", size: 0.5, far: 12, level: [-4, 0], pitch: [-1.5, 1.5], layers: [layer({ sounds: takes(`cloth.${c}`, 5), delay: [0.02, 0.14] })], params: [{ from: "speed", to: "level", curve: [[0.4, -8], [1.4, 0], [5, 9]] }] })),
  cue("car-engine", { name: "Your engine", channel: "cars", loud: 77, priority: 2, loop: true, fadeIn: 0.05, fadeOut: 0.3, max: 1, full: "refuse", size: 2.5, layers: [layer({ sounds: ["engine"] })], params: [straight("revs", 0, 9000), straight("load"), told("revs", [[300, -9], [800, -4], [2200, 0], [5000, 5.5], [6200, 7]]), told("load", [[0, -5], [0.3, 0], [1, 5]])] }),
  cue("car-tyres", { name: "Your tyres", channel: "cars", loud: 80, priority: 2, loop: true, fadeIn: 0.05, fadeOut: 0.3, max: 1, full: "refuse", size: 3.5, layers: [layer({ sounds: ["road"] })], params: [straight("speed", 0, 80), straight("rough"), straight("loose"), straight("soft"), straight("wet", 0, 1, "film"), straight("skid"), straight("squeal"), straight("brake"), told("speed", [[0.5, -60], [2.8, -30], [5.5, -19], [13.9, -6], [19.4, -1.5], [25, 2.5]]), told("loose", [[0, 0], [1, 5]]), told("skid", [[0, 0], [1, 7]]), FILM] }),
  cue("car-door-open", { name: "Car door, opening", channel: "cars", loud: 61, max: 2, size: 0.6, near: 1.2, far: 40, layers: [layer({ sounds: takes("unlatch", 3), pitch: [-0.4, 0.4] })] }), cue("car-door-shut", { name: "Car door, shutting", channel: "cars", loud: 72, priority: 1, max: 2, size: 0.9, near: 1.5, far: 80, layers: [layer({ sounds: takes("slam", 3), pitch: [-0.4, 0.4] })] }),
  bed("car-air", "Wind past your car", "cars", 64, "air", [straight("speed", 0, 80), told("speed", [[3, -50], [8, -27], [16, -10.5], [25, 0], [35, 8]])], { fadeIn: 0.2, fadeOut: 0.4 }),
  cue("bike", { name: "Bicycle", channel: "steps", loud: 62, priority: 2, loop: true, fadeIn: 0.05, fadeOut: 0.3, max: 3, full: "refuse", size: 1, layers: [layer({ sounds: ["bike"] })], params: [straight("speed", 0, 30), straight("rough"), straight("loose"), straight("soft"), straight("wet", 0, 1, "film"), straight("pedal", 0, 4), straight("effort"), straight("coast", 0, 200), straight("brake"), straight("skid"), told("speed", [[0.3, -34], [1.5, -19], [3, -9.5], [6, 0], [10, 6.5]])] }),
  cue("bike-bell", { name: "Bicycle bell", channel: "steps", loud: 72, priority: 2, max: 2, size: 0.2, layers: [layer({ sounds: takes("bell", 3) })] }), cue("bike-stand", { name: "Bicycle stand", channel: "steps", loud: 60, max: 2, size: 0.3, layers: [layer({ sounds: takes("stand", 3), pitch: [-0.5, 0.5] })] }),
  cue("car-passing", { name: "Other cars", channel: "cars", loud: 81, loop: true, fadeIn: 0.4, fadeOut: 0.5, max: 5, full: "refuse", size: 3, layers: [layer({ sounds: ["passing"] })], params: [straight("revs", 0, 9000), straight("load"), straight("speed", 0, 80), straight("rough"), straight("loose"), straight("soft"), straight("wet", 0, 1, "film"), straight("pitch", 0.8, 1.25), told("speed", [[0, -21], [5, -17], [13.9, -5.5], [25, 3]]), told("loose", [[0, 0], [1, 5]]), FILM] }),
  // What flies. The jets really are 40 dB over a street; here they are as much over it as the ears and the limiter bear.
  craft("prop", "Propeller", 82, 5, told("load", [[0.1, -9.5], [0.5, -2], [1, 0]])), craft("rotor", "Helicopter", 84, 6, told("turn", [[0.3, -26], [0.5, -16], [1, 0]])), craft("quad", "Drone", 66, 0.4, told("turn", [[0.4, -11], [0.6, -5], [0.9, 0]])), craft("jet", "Fighter", 91, 6, told("load", [[0.1, -24], [0.5, -9], [1, 0], [1.25, 4]])), craft("fan", "Airliner's engines", 87, 16, told("load", [[0.1, -21], [0.5, -9.5], [1, 0]])),
  ...(["reed", "shaker"] as const).map((of) => cue(`stall-${of}`, { name: of === "reed" ? "Stall horn" : "Stall shaker", channel: "cars", loud: of === "reed" ? 66 : 70, priority: 3, loop: true, fadeIn: 0.03, fadeOut: 0.12, max: 1, full: "refuse", place: "direct", layers: [layer({ sounds: [`horn.${of}`] })], params: [straight("much")] })),
  cue("craft-tyres", { name: "Aircraft tyres", channel: "cars", loud: 78, loop: true, fadeIn: 0.02, fadeOut: 0.25, max: 1, full: "refuse", size: 4, near: 5, layers: [layer({ sounds: ["road"] })], params: [straight("speed", 0, 80), straight("rough"), straight("loose"), straight("soft"), straight("wet", 0, 1, "film"), straight("skid"), straight("squeal"), straight("brake"), told("speed", [[0.5, -60], [5.5, -19], [13.9, -6], [25, 2.5], [60, 12]]), told("skid", [[0, 0], [1, 7]]), CABIN[0]!] }),
  cue("craft-thud", { name: "Wheels coming down", channel: "cars", loud: 76, max: 3, size: 3, near: 5, layers: [layer({ sounds: takes("thud", 3), pitch: [-9, -6] })], params: [{ from: "fell", to: "level", curve: [[0.3, -16], [1.5, -4], [4, 4]] }] }),
  bed("craft-air", "Wind past the aircraft", "cars", 63, "air", [straight("speed", 0, 80), told("speed", [[3, -50], [8, -27], [16, -10.5], [25, 0], [35, 8]])], { fadeIn: 0.2, fadeOut: 0.4 }),
];
