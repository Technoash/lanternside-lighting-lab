// The audio engine. The game says what happened and where; the mix, all of it data, says what that sounds like.
//   const audio = await AudioEngine.create({ mix, cues, bank });
//   audio.cue("step", { at, values: { surface: "setts", speed: 1.4 } });   once
//   const car = audio.cue("engine", { follow: car.position });             for as long as it lasts; car.stop()
//   audio.value("rain", 0.35);  audio.snapshot("indoors", true);  audio.listen(...);  audio.update();
import workletUrl from "./graph/processors.js?url";
import { SetByHand, type Acoustics } from "./acoustics.js";
import { SoundBank } from "./bank.js";
import { Chain } from "./graph/chain.js";
import { LimiterPart, MeterBank, speakers, type Level, type Loudness } from "./graph/parts.js";
import { makeRenderer, type BedUnit, type ObjectUnit, type Renderer } from "./graph/renderers.js";
import { glide, Later, type Unit } from "./graph/slot.js";
import { Strip } from "./graph/strip.js";
import { checkCues, checkMix } from "./model/check.js";
import { CueDeck } from "./model/cues.js";
import { defaultMix, MASTER } from "./model/defaults.js";
import { Ducker } from "./model/ducking.js";
import { Governor } from "./model/governor.js";
import { HdrWindow, hdrDb, speechSend } from "./model/loudness.js";
import { OFF, random, toDb, toGain, type Vec3 } from "./model/math.js";
import { headingOf, type Listener, type Seen } from "./model/place.js";
import { rank, type Candidate, type Verdict, type Why } from "./model/ranking.js";
import { blend, nothing, SnapshotFader, type Over } from "./model/snapshots.js";
import { isPlace, refused, saneValues } from "./model/sane.js";
import { Tree } from "./model/tree.js";
import type { Channel, Cue, Mix, Output, Values } from "./model/types.js";
import { advance, copy, hear, makeVoice, rateOf, refresh, type Voice } from "./voice.js";

export interface Options {
  mix?: unknown; cues?: unknown; bank?: SoundBank; acoustics?: Acoustics; seed?: number;
  /** One of your own, such as an OfflineAudioContext. Otherwise a live one is made. */ context?: BaseAudioContext;
  /** Never more than this many, whatever the mix says: a phone might use { real: 16, fine: 6 }. */ most?: { real: number; fine: number };
  /** Go quiet while the page is hidden. On unless told otherwise, for a live context. */ pauseWhenHidden?: boolean;
}
export interface CueOptions { at?: Vec3; /** Read again every frame, so it can be the thing's own position. */ follow?: Vec3; /** Which way it faces, for a cue with a cone. */ facing?: Vec3; values?: Values }
/** A sound that is on. Everything here is safe to call after it has ended. */
export interface Handle { readonly alive: boolean; set(values: Values): void; move(at: Vec3, facing?: Vec3): void; /** Over its own fade, or this many seconds. */ stop(fade?: number): void }
export interface VoiceView { id: number; cue: string; name: string; channel: string; why: Why; fine: boolean; /** As it comes out, in dB. */ db: number; metres: number; distanceDb: number; wallDb: number; windowDb: number; age: number; /** Null for a sound with no place. */ seen: Seen | null }
/** Just now: each channel's level with everything counted, its ducking, the top of the loudness window, milliseconds spent a frame, and how far cost has been cut. */
export interface State { levels: Map<string, number>; ducks: Map<string, number>; top: number; ms: number; slowed: number }

const MUTED = -200, SWITCH = 0.03;

export class AudioEngine {
  readonly context: BaseAudioContext; readonly bank: SoundBank; acoustics: Acoustics;
  /** What was wrong with the last mix or cues, in plain words. */ notes: string[] = [];

  private current: Mix = defaultMix();
  private tree = new Tree(this.current.channels);
  /** Channels that some snapshot filters. */ private toned = new Set<string>();
  private readonly deck: CueDeck;
  private readonly later = new Later();
  private readonly snapshots = new SnapshotFader();
  private readonly ducker = new Ducker();
  private readonly window = new HdrWindow();
  private readonly governor = new Governor();

  private readonly strips = new Map<string, Strip>();
  private meters: MeterBank | null = null;
  private readonly limiter: LimiterPart;
  private readonly end: GainNode;
  private renderer: Renderer;

  private voices: Voice[] = [];
  private readonly spare: Chain[] = [];
  private nextId = 1;
  private readonly globals: Values = {};
  private revision = 1;
  private listener: Listener = { at: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };
  private last: number;
  private wanted = false;
  private readonly most: { real: number; fine: number };
  private readonly undo: (() => void)[] = [];
  private now_: State = { levels: new Map(), ducks: new Map(), top: 0, ms: 0, slowed: 0 };

  /** Loads what the audio thread needs, then prepares the sounds. */
  static async create(o: Options = {}): Promise<AudioEngine> {
    const context = o.context ?? new AudioContext({ latencyHint: "interactive" });
    if (!context.audioWorklet) throw new Error("Sound needs a secure page (https, or localhost).");
    await context.audioWorklet.addModule(workletUrl);
    const e = new AudioEngine(context, o), failed = await e.bank.prepare(context);
    if (failed.length) e.notes.push(`These sounds could not be made ready: ${failed.join(", ")}.`);
    return e;
  }
  private constructor(context: BaseAudioContext, o: Options) {
    this.context = context; this.bank = o.bank ?? new SoundBank(); this.acoustics = o.acoustics ?? new SetByHand();
    this.most = o.most ?? { real: 128, fine: 128 }; this.last = context.currentTime; this.deck = new CueDeck([], random(o.seed ?? Date.now()));
    this.renderer = makeRenderer(context, this.later, "stereo"); this.limiter = new LimiterPart(context, checkMix(o.mix ?? defaultMix()).value.limiter); this.end = new GainNode(context);
    this.limiter.node.connect(this.end).connect(context.destination);
    this.load(o.mix ?? defaultMix()); if (o.cues) this.loadCues(o.cues);
    if (context instanceof AudioContext && o.pauseWhenHidden !== false && typeof document !== "undefined") {
      const f = (): void => this.hidden(document.hidden);
      document.addEventListener("visibilitychange", f); this.undo.push(() => document.removeEventListener("visibilitychange", f));
    }
  }

  // ---- The mix ----
  get mix(): Mix { return this.current; }
  /** Any mix at all: it is checked, mended and faded in while everything keeps playing. Gives back what had to be mended. */
  load(input: unknown): string[] {
    const { value, notes } = checkMix(input);
    this.current = value; this.tree = new Tree(value.channels);
    this.toned = new Set(value.snapshots.flatMap((s) => Object.entries(s.channels).filter(([, c]) => c.lowpass !== undefined || c.highpass !== undefined).map(([id]) => id)));
    const output = this.canPlay(value.output) ? value.output : "stereo";
    if (output !== value.output) notes.push(`This output has no room for ${value.output}, so plain stereo is playing.`);
    if (output !== this.renderer.output) this.setOutput(output);
    this.wire(value.channels);
    for (const v of this.voices) v.channel = this.channelOf(v.cue);
    this.limiter.set(value.limiter, this.context.currentTime);
    return (this.notes = notes);
  }
  /** Strips that are new come in, strips that are gone fade out, and the rest are joined up as the data says. */
  private wire(channels: Channel[]): void {
    const { strips, tree } = this, first = !strips.size; let changed = false;
    for (const c of channels) if (!strips.has(c.id)) { strips.set(c.id, new Strip(this.context, this.later, this.renderer.channels)); changed = true; }
    if (first) strips.get(MASTER)!.output.connect(this.limiter.node);
    for (const [id, s] of strips) for (const to of s.sending) if (!tree.byId.has(to) || !(to in (tree.byId.get(id)?.sends ?? {}))) s.unsend(to);
    for (const c of channels) {
      const s = strips.get(c.id)!; if (c.parent) s.under(c.parent, strips.get(c.parent)!.input);
      for (const to of Object.keys(c.sends)) s.sendTo(to, strips.get(to)!.input);
    }
    for (const [id, s] of strips) if (!tree.byId.has(id)) {
      for (const v of this.voices) if (v.channel.id === id) this.silence(v, SWITCH);
      s.close(); strips.delete(id); changed = true;
    }
    if (changed) { this.meters?.dispose(); this.meters = new MeterBank(this.context, channels.map((c) => [c.id, strips.get(c.id)!.output])); }
  }
  loadCues(input: unknown): string[] {
    const { value, notes } = checkCues(input), names = new Set(this.bank.names()); this.deck.load(value);
    for (const c of value) {
      if (!this.tree.byId.has(c.channel)) notes.push(`Cue ${c.id}: there is no channel "${c.channel}", so it plays on the master.`);
      for (const s of new Set(c.layers.flatMap((l) => l.sounds))) if (!names.has(s)) notes.push(`Cue ${c.id}: there is no sound "${s}".`);
    }
    this.notes = [...this.notes, ...notes]; return notes;
  }
  get cues(): Cue[] { return this.deck.list(); }
  private channelOf(c: Cue): Channel { return this.tree.byId.get(c.channel) ?? this.tree.byId.get(MASTER)!; }

  // ---- Where it is heard ----
  /** What is playing, which is not what the mix asked for when the hardware lacks the speakers. */
  get output(): Output { return this.renderer.output; }
  canPlay(o: Output): boolean { const d = this.context.destination; return speakers(o) <= Math.max(2, d.maxChannelCount, d.channelCount); }
  private setOutput(output: Output): void {
    const { context } = this, next = (this.renderer = makeRenderer(context, this.later, output));
    for (const s of this.strips.values()) s.channelsAre(next.channels);
    for (const v of this.voices) if (v.chain) this.reseat(v);
    if (!(context instanceof AudioContext) || context.destination.channelCount === next.channels) return;
    // The browser may restart the device here, so it is done in a short silence.
    glide(this.end.gain, 0, context.currentTime, 0.01);
    this.later.add(context.currentTime + 0.06, () => {
      try { context.destination.channelCount = this.renderer.channels; } catch { /* It stays as it was, folded down. */ }
      glide(this.end.gain, 1, context.currentTime, 0.02);
    });
  }
  listen(l: Listener): void { if (isPlace(l.at) && isPlace(l.forward) && isPlace(l.up)) this.listener = l; else refused("where the listener is"); }

  // ---- What the game says ----
  /** Something happened. Null when nothing will play: no such cue, too soon, too many, or sound is not on yet. */
  cue(id: string, o: CueOptions = {}): Handle | null {
    const { context } = this, def = this.deck.get(id); if (!def) return null; if (o.at && !isPlace(o.at)) { refused(`${id}: where it is`); return null; } const facing = o.facing && !isPlace(o.facing) ? void refused(`${id}: which way it faces`) : o.facing, values = saneValues(id, o.values ?? {});
    if (!def.loop && context instanceof AudioContext && context.state !== "running") return null; // They would all go off at once later.
    const same = this.voices.filter((v) => v.cue.id === id); if (same.length >= def.max && def.full === "refuse") return null;
    const plan = this.deck.plan(id, { ...this.globals, ...values }, context.currentTime); if (!plan) return null;
    plan.layers = plan.layers.filter((l) => this.bank.has(l.sound)); if (!plan.layers.length) return null;
    if (same.length >= def.max) this.silence(same.reduce((a, b) => ((def.full === "quietest" ? b.out < a.out : b.age > a.age) ? b : a)), SWITCH);
    const v = makeVoice(this.nextId++, plan, this.channelOf(def), (s) => this.bank.length(s), values, o.at, o.follow, facing), alive = (): boolean => this.voices.includes(v);
    this.voices.push(v);
    return {
      get alive() { return alive(); },
      set: (values) => { Object.assign(v.values, saneValues(id, values)); v.revision = 0; },
      move: (at, facing) => { if (isPlace(at)) { v.at = copy(at); v.follow = null; } else refused(`${id}: where it is moved to`); if (facing) if (isPlace(facing)) v.facing = copy(facing); else refused(`${id}: which way it is turned`); },
      stop: (fade = def.fadeOut) => { if (alive()) this.silence(v, fade); },
    };
  }
  /** Something that lasts and that any cue may listen to: rain, wetness, wind, the hour. */
  value(name: string, v: number | string): void { if (typeof v === "number" && !Number.isFinite(v)) { refused(`the value ${name}`); return; } if (this.globals[name] !== v) { this.globals[name] = v; this.revision++; } }
  snapshot(id: string, on: boolean): void { this.snapshots.set(id, on); }
  snapshotOn(id: string): boolean { return this.snapshots.isOn(id); }
  stopAll(fade = 0.1): void { for (const v of [...this.voices]) this.silence(v, fade); }

  // ---- Every frame ----
  /** Call once a frame, after the game has moved. */
  update(): void {
    const begun = performance.now(), now = this.context.currentTime, dt = Math.max(0, now - this.last), { current: mix, tree } = this;
    this.last = now; this.later.step(now); this.acoustics.step(this.listener.at, now);
    const over = blend(this.snapshots.step(dt, mix.snapshots), { window: mix.hdr.window, night: mix.hdr.night, clarity: mix.clarity }), { clarity } = over.master;
    const ducks = this.ducker.step(dt, mix.ducks, (id) => toDb(this.meter(id).rms), (rule) => (tree.chain(rule.by).some((id) => tree.byId.get(id)!.speech) ? clarity : 1));
    const { own, total } = this.levels(over.channels, ducks);

    for (const v of [...this.voices]) {
      refresh(v, this.globals, this.revision);
      if (advance(v, dt)) hear(v, this.listener, this.acoustics, dt, clarity, mix.trims[v.cue.id] ?? 0); else this.silence(v, 0.01);
    }
    const top = this.weigh(dt, { ...mix.hdr, window: over.master.window, night: over.master.night }, total);
    this.perform(this.choose(now), now);
    this.shape(over.channels, own, total, clarity, now);
    this.now_ = { ducks, levels: own, top, ms: this.now_.ms + (performance.now() - begun - this.now_.ms) * 0.05, slowed: this.governor.step };
  }
  /** Each channel's level in dB with mute, solo, snapshots and ducking counted: its own, and with all above it. */
  private levels(over: Map<string, Over>, ducks: Map<string, number>): { own: Map<string, number>; total: Map<string, number> } {
    const own = this.tree.levels(), total = new Map<string, number>();
    for (const c of this.tree.order) {
      const l = own.get(c.id)!, db = l <= OFF ? MUTED : l + (over.get(c.id)?.level ?? 0) + (ducks.get(c.id) ?? 0);
      own.set(c.id, db); total.set(c.id, db + (c.parent ? total.get(c.parent)! : 0));
    }
    return { own, total };
  }
  /** Sets the loudness window by the loudest thing heard, and each sound's level inside it. */
  private weigh(dt: number, hdr: Mix["hdr"], total: Map<string, number>): number {
    const counted = this.voices.filter((v) => v.channel.hdr && total.get(v.channel.id)! > OFF), top = this.window.step(dt, counted.map((v) => ({ loud: v.loud + v.applied.told + v.lost + v.wall, age: v.age })), hdr);
    for (const v of this.voices) {
      const w = v.channel.hdr ? hdrDb(v.loud + v.applied.told + v.lost + v.wall, top, hdr) : { db: 0, out: false }, base = v.loud - hdr.top + w.db;
      v.window = w.db; v.dry = base + v.lost + v.wall; v.wet = base + v.lost * (1 - v.channel.spatial.farWet) + v.wall / 2;
      v.out = w.out ? MUTED : v.dry + v.applied.told + total.get(v.channel.id)!;
    }
    return top;
  }
  private choose(now: number): Map<number, Verdict> {
    const { tree, most, renderer } = this, { voices } = this.current;
    const list = this.voices.map((v): Candidate => ({ id: v.id, channel: v.channel.id, db: v.out, priority: v.channel.priority + v.cue.priority, real: v.chain !== null, fine: v.fine, placed: v.placed > 0.05 }));
    const dropouts = (this.context as { playbackStats?: { underrunEvents?: number } }).playbackStats?.underrunEvents, share = dropouts === undefined ? { fine: 1, real: 1 } : this.governor.update(now, dropouts);
    return rank(list, {
      real: Math.max(1, Math.round(Math.min(voices.real, most.real) * share.real)), fine: renderer.output === "headphones" ? Math.round(Math.min(voices.fine, most.fine) * share.fine) : 0,
      floor: voices.floor, priorityDb: voices.priorityDb, chain: (c) => tree.chain(c), limit: (c) => tree.byId.get(c)!.limit,
    });
  }
  private perform(verdicts: Map<number, Verdict>, now: number): void {
    const heading = headingOf(this.listener);
    for (const v of this.voices) { const x = verdicts.get(v.id)!; v.why = x.why; if (x.why !== "playing") { this.rest(v, SWITCH); v.fine = false; } }
    for (const v of this.voices) {
      const x = verdicts.get(v.id)!; if (x.why !== "playing") continue;
      const changed = x.fine !== v.fine; v.fine = x.fine;
      if (!v.chain) this.begin(v, now); else { if (changed) this.reseat(v); this.steer(v, now, heading); }
    }
  }
  private shape(over: Map<string, Over>, own: Map<string, number>, total: Map<string, number>, clarity: number, now: number): void {
    const room = this.acoustics.room();
    for (const c of this.tree.order) {
      const s = over.get(c.id) ?? nothing(), returned = c.effect?.type === "reverb" && c.effect.follow ? toDb(room.enclosed) : 0;
      this.strips.get(c.id)!.apply(c, { db: own.get(c.id)! + returned, wetDb: total.get(c.id)! - total.get(MASTER)!, sendDb: s.send + (c.speech ? speechSend(clarity) : 0), lowpass: s.lowpass, highpass: s.highpass, toned: this.toned.has(c.id) }, room, now);
    }
  }

  // ---- One sound's nodes ----
  private partsOf(v: Voice): number { return v.cue.place === "object" ? 1 : v.cue.place === "direct" ? 2 : Math.max(...v.parts.map((p) => this.bank.parts(p.sound))); }
  private seat(v: Voice): Unit {
    const { renderer } = this;
    return v.cue.place === "direct" ? renderer.direct() : v.cue.place === "bed" ? renderer.bed(this.partsOf(v), headingOf(this.listener)) : renderer.object(v.fine, v.seen, v.placed);
  }
  private reseat(v: Voice): void { v.unit = this.seat(v); v.chain!.reseat(v.unit); }
  private begin(v: Voice, now: number): void {
    for (const p of v.parts) {
      if (p.phase >= p.length) continue;
      p.playing = this.bank.start(this.context, p.sound, { when: now + p.wait, offset: p.phase, loop: v.cue.loop, rate: rateOf(v, p), gain: toGain(p.db + p.applied.db) });
      for (const set of [v.applied.set, p.applied.set]) for (const k in set) p.playing.set(k, set[k], now);
    }
    v.unit = this.seat(v); v.chain = this.spare.pop() ?? new Chain(this.context, this.later);
    v.chain.begin(this.strips.get(v.channel.id)!, v.unit, v.parts.flatMap((p) => p.playing ?? []), this.partsOf(v), v.dry, v.wet, v.hz, v.age > 0 ? SWITCH : v.cue.fadeIn);
  }
  private steer(v: Voice, now: number, heading: number): void {
    v.chain!.set(v.dry, v.wet, v.hz, now, v.age < v.cue.fadeIn ? v.cue.fadeIn / 3 : 0.02);
    if (v.cue.place === "object") (v.unit as ObjectUnit).place(v.seen, v.placed, now); else if (v.cue.place === "bed") (v.unit as BedUnit).turn(heading, now);
    for (const p of v.parts) if (p.playing) {
      p.playing.rate(rateOf(v, p), now); p.playing.level(toGain(p.db + p.applied.db), now);
      for (const set of [v.applied.set, p.applied.set]) for (const k in set) p.playing.set(k, set[k], now);
    }
  }
  /** Out of the sound but not out of mind: it goes on in time, and can come back. */
  private rest(v: Voice, fade: number): void {
    const c = v.chain; if (!c) return; v.chain = null; v.unit = null; for (const p of v.parts) p.playing = null;
    c.end(fade, (x) => { if (this.spare.length < 64) this.spare.push(x); else x.dispose(); });
  }
  private silence(v: Voice, fade: number): void { this.rest(v, Math.max(0.02, fade)); this.voices = this.voices.filter((x) => x !== v); this.acoustics.forget(v.id); }

  // ---- For the desk ----
  meter(id: string): Level { return this.meters?.levels.get(id) ?? { peak: 0, rms: 0 }; }
  /** The audio clock at the last meter reading. */ get metered(): number { return this.meters?.time ?? 0; }
  get loudness(): Loudness { return this.limiter.loudness; }
  clearLoudness(): void { this.limiter.clear(); }
  compressing(id: string): number { return this.strips.get(id)?.cut ?? 0; }
  get state(): State { return this.now_; }
  duckAmount(rule: string): number { return this.ducker.amount(rule); }
  snapshotWeight(id: string): number { return this.snapshots.weight(id); }
  view(): VoiceView[] {
    return this.voices.map((v) => ({ id: v.id, cue: v.cue.id, name: v.cue.name, channel: v.channel.id, why: v.why, fine: v.fine, db: v.out, metres: v.seen.metres, distanceDb: v.lost, wallDb: v.wall, windowDb: v.window, age: v.age, seen: v.cue.place === "object" ? v.seen : null }));
  }

  // ---- On and off ----
  /** Browsers keep sound off until a click or a key: call this from one. */
  async unlock(): Promise<void> { this.wanted = true; if (this.context instanceof AudioContext && this.context.state !== "running") await this.context.resume(); }
  /** Turns sound on at the first touch or key, and again after a phone call or the like has taken it away. */
  unlockOn(target: EventTarget): void {
    const f = (): void => { if (this.context.state !== "running" && this.context.state !== "closed") void this.unlock().catch(() => {}); };
    for (const e of ["pointerup", "keydown"]) { target.addEventListener(e, f); this.undo.push(() => target.removeEventListener(e, f)); }
  }
  private hidden(away: boolean): void {
    const c = this.context as AudioContext; if (!this.wanted) return;
    if (!away) { void c.resume().then(() => glide(this.end.gain, 1, c.currentTime, 0.03)); return; }
    glide(this.end.gain, 0, c.currentTime, 0.015); setTimeout(() => { if (document.hidden) void c.suspend(); }, 120);
  }
  async dispose(): Promise<void> {
    for (const f of this.undo) f();
    this.meters?.dispose(); for (const v of this.voices) v.chain?.dispose(); this.voices = []; this.later.flush();
    for (const s of this.strips.values()) s.dispose(); this.limiter.dispose(); this.end.disconnect();
    if (this.context instanceof AudioContext) await this.context.close();
  }
}
