// The last word on "where": the same sounds for headphones, two speakers, or a ring of them.
// Everything above this deals in directions. A native build could hand the same directions to a real object renderer.
import { bedGains, LAYOUTS, objectGains, type Seen } from "../model/place.js";
import type { Output } from "../model/types.js";
import { glide, unit, type Later, type Unit } from "./slot.js";

export interface ObjectUnit extends Unit { /** `placed`: 1 at its place, 0 in the middle. */ place(d: Seen, placed: number, now: number): void }
export interface BedUnit extends Unit { turn(heading: number, now: number): void }
export interface Renderer {
  readonly output: Output; /** How many channels it plays. */ readonly channels: number;
  /** `fine` asks for the best there is, `at` is where it starts: a part made in its place has nothing to move from. */ object(fine: boolean, at: Seen, placed: number): ObjectUnit;
  /** A sound from all round, in this many parts. */ bed(parts: number, heading: number): BedUnit;
  /** Past any room at all: interface sounds, and music that belongs to nobody in the world. */ direct(): Unit;
}

/** Sums `parts` inputs into the speakers through a table of gains. */
function matrix(ctx: BaseAudioContext, parts: number, speakers: number, first: number[][]): Unit & { set(g: number[][], now: number): void } {
  const input = new GainNode(ctx, { channelCount: parts, channelCountMode: "explicit", channelInterpretation: parts === 1 ? "speakers" : "discrete" }), split = new ChannelSplitterNode(ctx, { numberOfOutputs: parts }), merge = new ChannelMergerNode(ctx, { numberOfInputs: speakers }), gains = first.map((row, p) => row.map((gain, s) => { const g = new GainNode(ctx, { gain }); split.connect(g, p); g.connect(merge, 0, s); return g; })); input.connect(split);
  return { ...unit(input, merge, split, ...gains.flat()), set: (next, now) => gains.forEach((row, p) => row.forEach((g, s) => glide(g.gain, next[p][s], now, 0.02))) };
}
const direct = (ctx: BaseAudioContext): Unit => { const g = new GainNode(ctx, { channelCount: 2, channelCountMode: "explicit" }); return unit(g, g); };
function ringRenderer(ctx: BaseAudioContext, output: Exclude<Output, "headphones">): Renderer {
  const layout = LAYOUTS[output];
  return {
    output, channels: layout.length, direct: () => direct(ctx),
    object: (_fine, at, placed) => { const m = matrix(ctx, 1, layout.length, [objectGains(at, placed, layout)]); return { ...m, place: (d, p, now) => m.set([objectGains(d, p, layout)], now) }; },
    bed: (parts, heading) => { const m = matrix(ctx, parts, layout.length, bedGains(parts, heading, layout)); return { ...m, turn: (h, now) => m.set(bedGains(parts, h, layout), now) }; },
  };
}
/** Plain left and right, for speakers and for sounds not worth the head filter. */
function panned(ctx: BaseAudioContext, at: Seen, placed: number): ObjectUnit { const pan = new StereoPannerNode(ctx, { pan: at.x * placed }); return { ...unit(pan, pan), place: (d, p, now) => glide(pan.pan, d.x * p, now, 0.02) }; }
/** Halves of a smooth hand-over: together they are always 1. */
const RISE = Float32Array.from({ length: 65 }, (_, i) => 0.5 - 0.5 * Math.cos((Math.PI * i) / 64)), FALL = RISE.map((x) => 1 - x);
const WARM = 0.01, HAND_OVER = 0.04, TURN = 0.015;
/**
 * The browser's head filter, as loud as plain panning to 0.2 dB. It crackles when it is moved (-24 dB on a pure tone,
 * measured), so it never is: a new one is made in the new direction, run unheard until it has filled, and faded to.
 */
function headed(ctx: BaseAudioContext, later: Later, at: Seen, placed: number): ObjectUnit {
  const input = new GainNode(ctx), out = new GainNode(ctx), wide = new GainNode(ctx, { gain: placed }), middle = new GainNode(ctx, { gain: (1 - placed) * Math.SQRT1_2 }); let gone = false, busy = 0;
  const face = (d: Seen, gain: number) => { const head = new PannerNode(ctx, { panningModel: "HRTF", rolloffFactor: 0, positionX: d.x, positionY: d.y, positionZ: d.z }), gate = new GainNode(ctx, { gain }); input.connect(head).connect(gate).connect(wide); return { head, gate, d }; };
  let now_ = face(at, 1); wide.connect(out); input.connect(middle).connect(out);
  return {
    input, output: out,
    place: (d, p, now) => {
      glide(wide.gain, p, now, 0.02); glide(middle.gain, (1 - p) * Math.SQRT1_2, now, 0.02);
      const was = now_; if (now < busy || Math.hypot(d.x - was.d.x, d.y - was.d.y, d.z - was.d.z) < TURN) return;
      now_ = face(d, 0); now_.gate.gain.setValueCurveAtTime(RISE, now + WARM, HAND_OVER); was.gate.gain.setValueCurveAtTime(FALL, now + WARM, HAND_OVER);
      busy = now + WARM + HAND_OVER + 0.003; later.add(busy, () => { if (!gone) input.disconnect(was.head); was.head.disconnect(); was.gate.disconnect(); });
    },
    dispose: () => { gone = true; for (const n of [input, out, wide, middle, now_.head, now_.gate]) n.disconnect(); },
  };
}
export function makeRenderer(ctx: BaseAudioContext, later: Later, output: Output): Renderer {
  const ring = ringRenderer(ctx, output === "headphones" ? "stereo" : output); if (output !== "headphones" && output !== "stereo") return ring;
  return { ...ring, output, object: (fine, at, placed) => (output === "headphones" && fine ? headed(ctx, later, at, placed) : panned(ctx, at, placed)) };
}
