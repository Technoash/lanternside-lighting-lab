// One channel: everything its sounds go through between their places and the channel above.
//   in → effect → EQ → compressor → snapshot tone → width → fader → parent
//   wet in → the same EQ → its own fader → one gain for each send
import { toGain } from "../model/math.js";
import type { Channel } from "../model/types.js";
import { NO_HIGHPASS, NO_LOWPASS } from "../model/snapshots.js";
import { compUnit, effectUnit, eqShape, eqUnit, toneUnit, widthUnit, type CompUnit, type EffectUnit, type EqUnit, type RoomSound, type ToneUnit, type WidthUnit } from "./parts.js";
import { FADE, glide, Slot, type Later } from "./slot.js";

export interface StripState { /** The fader with mute, solo, ducking and snapshots counted, in dB. */ db: number; /** The same with every channel above it: reverb does not pass through those. */ wetDb: number; sendDb: number; lowpass: number; highpass: number; /** Some snapshot filters this channel. */ toned: boolean }

export class Strip {
  readonly input: GainNode; readonly wetInput: GainNode; readonly output: GainNode;
  private readonly ctx: BaseAudioContext; private readonly later: Later; private channels: number;
  private readonly slots: Record<"effect" | "eq" | "comp" | "tone" | "width" | "wetEq", Slot>; private readonly wetFader: GainNode;
  private shape = { effect: "", eq: "", comp: false, tone: false, width: false };
  private parent: { id: string; gate: GainNode } | null = null; private readonly sends = new Map<string, GainNode>();
  constructor(ctx: BaseAudioContext, later: Later, channels: number) {
    this.ctx = ctx; this.later = later; this.channels = channels; const slot = (): Slot => new Slot(ctx, later);
    this.input = new GainNode(ctx); this.wetInput = new GainNode(ctx); this.output = new GainNode(ctx, { gain: 0 }); this.wetFader = new GainNode(ctx, { gain: 0 });
    this.slots = { effect: slot(), eq: slot(), comp: slot(), tone: slot(), width: slot(), wetEq: slot() }; const s = this.slots;
    let at: AudioNode = this.input; for (const x of [s.effect, s.eq, s.comp, s.tone, s.width]) { at.connect(x.input); at = x.output; } at.connect(this.output); this.wetInput.connect(s.wetEq.input); s.wetEq.output.connect(this.wetFader);
  }
  /** dB the compressor is taking off. */
  get cut(): number { return (this.slots.comp.unit as CompUnit | null)?.cut ?? 0; }

  /** Make the strip match its data. Called every frame, and does only what has changed. */
  apply(c: Channel, state: StripState, room: RoomSound, now: number): void {
    const { ctx, slots, shape } = this, eq = eqShape(c.eq), effect = c.effect?.type ?? "", wide = Math.abs(c.spatial.width - 1) > 1e-3;
    if (effect !== shape.effect) { shape.effect = effect; slots.effect.swap(c.effect && effectUnit(ctx, c.effect, this.channels)); }
    if (eq !== shape.eq) { shape.eq = eq; slots.eq.swap(eqUnit(ctx, c.eq)); slots.wetEq.swap(eqUnit(ctx, c.eq)); }
    if (c.comp.on !== shape.comp) { shape.comp = c.comp.on; slots.comp.swap(c.comp.on ? compUnit(ctx, c.comp) : null); }
    if (state.toned !== shape.tone) { shape.tone = state.toned; slots.tone.swap(state.toned ? toneUnit(ctx, NO_LOWPASS, NO_HIGHPASS) : null); }
    if (wide !== shape.width) { shape.width = wide; slots.width.swap(wide ? widthUnit(ctx, this.channels, c.spatial.width) : null); }
    if (c.effect) (slots.effect.unit as EffectUnit).set(c.effect, room, now);
    (slots.eq.unit as EqUnit | null)?.set(c.eq, now); (slots.wetEq.unit as EqUnit | null)?.set(c.eq, now); if (c.comp.on) (slots.comp.unit as CompUnit).set(c.comp, now);
    if (state.toned) (slots.tone.unit as ToneUnit).set(state.lowpass, state.highpass, now); if (wide) (slots.width.unit as WidthUnit).set(c.spatial.width, now);
    glide(this.output.gain, toGain(state.db), now); glide(this.wetFader.gain, toGain(state.wetDb), now);
    for (const [to, g] of this.sends) glide(g.gain, toGain((c.sends[to] ?? -200) + state.sendDb), now);
  }
  /** Another number of speakers: the parts that care are made again, faded over like any change. */
  channelsAre(n: number): void { if (n === this.channels) return; this.channels = n; this.shape.effect = ""; if (this.shape.width) { this.shape.width = false; this.slots.width.swap(null); } }
  /** Who it plays into. Moving it fades one out and the other in. */
  under(id: string, input: AudioNode): void {
    if (this.parent?.id === id) return; const t = this.ctx.currentTime, gate = new GainNode(this.ctx, { gain: 0 }); this.output.connect(gate).connect(input); glide(gate.gain, 1, t, FADE / 5); this.leave(); this.parent = { id, gate };
  }
  private leave(): void { const old = this.parent; if (!old) return; const t = this.ctx.currentTime; glide(old.gate.gain, 0, t, FADE / 5); this.later.add(t + FADE * 2, () => { old.gate.disconnect(); this.output.disconnect(old.gate); }); }
  sendTo(id: string, input: AudioNode): void { if (this.sends.has(id)) return; const g = new GainNode(this.ctx, { gain: 0 }); this.wetFader.connect(g).connect(input); this.sends.set(id, g); }
  unsend(id: string): void { const g = this.sends.get(id); if (!g) return; const t = this.ctx.currentTime; this.sends.delete(id); glide(g.gain, 0, t, FADE / 5); this.later.add(t + FADE * 2, () => { this.wetFader.disconnect(g); g.disconnect(); }); }
  get sending(): string[] { return [...this.sends.keys()]; }
  /** Fade away, then take it apart. */
  close(): void { const t = this.ctx.currentTime; glide(this.output.gain, 0, t, FADE / 5); glide(this.wetFader.gain, 0, t, FADE / 5); this.later.add(t + FADE * 3, () => this.dispose()); }
  dispose(): void { for (const n of [this.input, this.wetInput, this.output, this.wetFader, ...this.sends.values()]) n.disconnect(); this.parent?.gate.disconnect(); for (const s of Object.values(this.slots)) s.dispose(); }
}
