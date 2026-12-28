// Reads mixes and cues that may be old, hand-written, cut short or hostile, and always gives back something safe to play.
// What was wrong is said in plain words in `notes`; what was only left out takes its usual value without a word.
import type { Curve } from "./math.js";
import { BAND_TYPES, MASTER, MIX_VERSION, channel, compressor, cue, defaultMix, duck, layer, snapshot, spatial } from "./defaults.js";
import type { Band, Channel, Compressor, Cue, Duck, Effect, Layer, Mix, Param, Snapshot, SnapshotChannel, SnapshotMaster, Spatial, When } from "./types.js";

type Raw = Record<string, unknown>;
const MOST = { channels: 64, bands: 8, snapshots: 64, ducks: 64, cues: 1024, layers: 128, sounds: 64, points: 32, params: 16, notes: 40 };
const isObject = (v: unknown): v is Raw => typeof v === "object" && v !== null && !Array.isArray(v);
/** Letters first, so a name can never be one of JavaScript's own hidden keys. */
const NAME = /^[a-z][a-z0-9._-]{0,47}$/i, HIDDEN = new Set(["constructor", "prototype", "toString", "valueOf", "hasOwnProperty"]);
export const goodId = (v: unknown): v is string => typeof v === "string" && NAME.test(v) && !HIDDEN.has(v);

class Reader {
  readonly notes: string[] = [];
  note(text: string): void { if (this.notes.length < MOST.notes) this.notes.push(text); else if (this.notes.length === MOST.notes) this.notes.push("There are more problems than these."); }
  num(o: Raw, key: string, or: number, lo: number, hi: number, where: string): number {
    const v = o[key]; if (v === undefined) return or;
    if (typeof v !== "number" || !Number.isFinite(v)) { this.note(`${where}: ${key} is not a number, so ${or} is used.`); return or; }
    if (v < lo || v > hi) { const k = v < lo ? lo : hi; this.note(`${where}: ${key} was ${v}, now ${k}.`); return k; }
    return v;
  }
  flag(o: Raw, key: string, or: boolean): boolean { return typeof o[key] === "boolean" ? o[key] : or; }
  text(o: Raw, key: string, or: string): string { const v = o[key]; return typeof v === "string" && v.trim() ? v.trim().slice(0, 60) : or; }
  one<T extends string>(o: Raw, key: string, or: T, all: readonly T[], where: string): T {
    const v = o[key]; if (v === undefined) return or; if (all.includes(v as T)) return v as T;
    this.note(`${where}: ${key} is not one of ${all.join(", ")}, so ${or} is used.`); return or;
  }
  list(o: Raw, key: string, most: number, where: string): unknown[] {
    const v = o[key]; if (v === undefined) return []; if (!Array.isArray(v)) { this.note(`${where}: ${key} should be a list.`); return []; }
    if (v.length > most) this.note(`${where}: only the first ${most} of ${key} are kept.`); return v.slice(0, most);
  }
  range(o: Raw, key: string, lo: number, hi: number, where: string): [number, number] {
    const v = o[key]; if (v === undefined) return [0, 0];
    if (typeof v === "number") { const n = this.num({ [key]: v }, key, 0, lo, hi, where); return [n, n]; }
    if (!Array.isArray(v)) { this.note(`${where}: ${key} should be [lowest, highest].`); return [0, 0]; }
    const a = this.num({ [key]: v[0] }, key, 0, lo, hi, where), b = this.num({ [key]: v[1] }, key, a, lo, hi, where); return a <= b ? [a, b] : [b, a];
  }
  curve(o: Raw, key: string, lo: number, hi: number, where: string): Curve {
    const good = this.list(o, key, MOST.points, where).filter((p): p is [number, number] => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    return good.map(([x, y]): [number, number] => [x, Math.min(hi, Math.max(lo, y))]).sort((a, b) => a[0] - b[0]);
  }
}

function readBand(r: Reader, v: unknown, where: string): Band | null {
  if (!isObject(v)) { r.note(`${where}: a band was not readable.`); return null; }
  if (!BAND_TYPES.includes(v.type as Band["type"])) { r.note(`${where}: no kind of band is called "${String(v.type)}".`); return null; }
  return { type: v.type as Band["type"], hz: r.num(v, "hz", 1000, 20, 20000, where), db: r.num(v, "db", 0, -30, 18, where), q: r.num(v, "q", 0.7, 0.1, 12, where), on: r.flag(v, "on", true) };
}
function readComp(r: Reader, v: unknown, where: string): Compressor {
  const d = compressor(), o = isObject(v) ? v : {};
  return { on: r.flag(o, "on", d.on), threshold: r.num(o, "threshold", d.threshold, -60, 0, where), ratio: r.num(o, "ratio", d.ratio, 1, 20, where), knee: r.num(o, "knee", d.knee, 0, 30, where), attack: r.num(o, "attack", d.attack, 0.0005, 0.5, where), release: r.num(o, "release", d.release, 0.01, 3, where), makeup: r.num(o, "makeup", d.makeup, 0, 24, where) };
}
function readSpatial(r: Reader, v: unknown, or: Spatial, where: string): Spatial {
  const o = isObject(v) ? v : {}, near = r.num(o, "near", or.near, 0.1, 500, where);
  return {
    placed: r.num(o, "placed", or.placed, 0, 1, where), width: r.num(o, "width", or.width, 0, 2, where), near, far: Math.max(near + 0.1, r.num(o, "far", or.far, 0.2, 10000, where)), rolloff: r.num(o, "rolloff", or.rolloff, 0, 4, where),
    curve: r.curve(o, "curve", -120, 0, where), muffle: r.num(o, "muffle", or.muffle, 0, 1, where), air: r.num(o, "air", or.air, 0, 1, where), farWet: r.num(o, "farWet", or.farWet, 0, 1, where),
  };
}
function readEffect(r: Reader, v: unknown, where: string): Effect | null {
  if (v === undefined || v === null) return null;
  if (isObject(v) && v.type === "reverb") return { type: "reverb", follow: r.flag(v, "follow", true), seconds: r.num(v, "seconds", 0.8, 0.1, 10, where), size: r.num(v, "size", 1, 0.3, 2.5, where), damping: r.num(v, "damping", 5000, 500, 20000, where), predelay: r.num(v, "predelay", 0.01, 0, 0.2, where) };
  if (isObject(v) && v.type === "echo") return { type: "echo", time: r.num(v, "time", 0.3, 0.02, 1.9, where), feedback: r.num(v, "feedback", 0.35, 0, 0.9, where), damping: r.num(v, "damping", 4000, 200, 20000, where) };
  r.note(`${where}: this effect is not known, so it is left out.`); return null;
}
/** Names with dB beside them. */
function readLevels(r: Reader, v: unknown, lo: number, hi: number, where: string): Record<string, number> {
  const out: Record<string, number> = {}; if (!isObject(v)) return out;
  for (const k of Object.keys(v).slice(0, MOST.cues)) if (goodId(k)) out[k] = r.num(v, k, 0, lo, hi, where);
  return out;
}
function readChannel(r: Reader, v: unknown): Channel | null {
  if (!isObject(v) || !goodId(v.id)) { r.note("A channel without a usable id was left out."); return null; }
  const id = v.id, d = channel(id, id), where = `Channel ${id}`;
  return {
    id, name: r.text(v, "name", id), parent: typeof v.parent === "string" ? v.parent : MASTER, level: r.num(v, "level", 0, -80, 12, where), mute: r.flag(v, "mute", false), solo: r.flag(v, "solo", false),
    eq: r.list(v, "eq", MOST.bands, where).map((b) => readBand(r, b, where)).filter((b): b is Band => b !== null), comp: readComp(r, v.comp, where), sends: readLevels(r, v.sends, -80, 12, where),
    spatial: readSpatial(r, v.spatial, spatial(), where), limit: Math.round(r.num(v, "limit", d.limit, 1, 256, where)), priority: r.num(v, "priority", d.priority, 0, 10, where), speech: r.flag(v, "speech", false), hdr: r.flag(v, "hdr", true), effect: readEffect(r, v.effect, where),
  };
}
/** One master, every other channel under it, and no sound sent round in a circle. */
function readTree(r: Reader, raw: unknown): Channel[] {
  if (!Array.isArray(raw) || !raw.length) { r.note("There were no channels, so the usual ones are used."); return defaultMix().channels; }
  const seen = new Map<string, Channel>(); if (raw.length > MOST.channels) r.note(`Only the first ${MOST.channels} channels are kept.`);
  for (const v of raw.slice(0, MOST.channels)) { const c = readChannel(r, v); if (!c) continue; if (seen.has(c.id)) r.note(`There were two channels called ${c.id}. The first is kept.`); else seen.set(c.id, c); }
  let master = seen.get(MASTER); if (!master) { r.note("There was no master, so one was added."); master = defaultMix().channels[0]; }
  master.parent = null; master.sends = {}; master.effect = null; master.solo = false; master.spatial.width = Math.min(master.spatial.width, 2); seen.delete(MASTER);
  const all = [master, ...seen.values()], byId = new Map(all.map((c) => [c.id, c]));
  for (const c of seen.values()) {
    if (!byId.has(c.parent!) || c.parent === c.id) { r.note(`Channel ${c.id}: "${c.parent}" cannot hold it, so the master does.`); c.parent = MASTER; }
    if (c.effect && c.parent !== MASTER) { r.note(`Channel ${c.id}: a channel with an effect belongs to the master.`); c.parent = MASTER; }
  }
  for (const c of seen.values()) { const met = new Set<string>(); for (let at: Channel | undefined = c; at && at.parent; at = byId.get(at.parent)) { if (met.has(at.id)) { r.note(`Channel ${at.id} was inside itself, so the master holds it.`); at.parent = MASTER; break; } met.add(at.id); } }
  for (const c of seen.values()) {
    if (byId.get(c.parent!)?.effect) { r.note(`Channel ${c.id}: a channel with an effect cannot hold others.`); c.parent = MASTER; }
    for (const to of Object.keys(c.sends)) if (c.effect || !byId.get(to)?.effect) { r.note(`Channel ${c.id}: it cannot send to "${to}".`); delete c.sends[to]; }
  }
  return all;
}
function readSnapshot(r: Reader, v: unknown): Snapshot | null {
  if (!isObject(v) || !goodId(v.id)) { r.note("A snapshot without a usable id was left out."); return null; }
  const where = `Snapshot ${v.id}`, channels: Record<string, SnapshotChannel> = {}, master: SnapshotMaster = {}, d = snapshot(v.id, v.id);
  const put = <T extends object>(to: T, o: Raw, key: keyof T & string, lo: number, hi: number): void => { if (o[key] !== undefined) (to as Raw)[key] = r.num(o, key, key === "lowpass" ? hi : key === "highpass" ? lo : 0, lo, hi, where); };
  if (isObject(v.channels)) for (const [id, c] of Object.entries(v.channels).slice(0, MOST.channels)) if (goodId(id) && isObject(c)) { const to: SnapshotChannel = {}; put(to, c, "level", -80, 12); put(to, c, "send", -80, 24); put(to, c, "lowpass", 100, 20000); put(to, c, "highpass", 20, 8000); channels[id] = to; }
  if (isObject(v.master)) { put(master, v.master, "window", 10, 90); put(master, v.master, "night", 0, 1); put(master, v.master, "clarity", 0, 1); }
  return { id: v.id, name: r.text(v, "name", v.id), priority: r.num(v, "priority", 0, 0, 100, where), mode: r.one(v, "mode", "add", ["add", "replace"], where), fadeIn: r.num(v, "fadeIn", d.fadeIn, 0, 60, where), fadeOut: r.num(v, "fadeOut", d.fadeOut, 0, 60, where), channels, master };
}
function readDuck(r: Reader, v: unknown, channels: Channel[]): Duck | null {
  if (!isObject(v)) return null; const byId = new Map(channels.map((c) => [c.id, c])), { by, of } = v;
  if (typeof by !== "string" || typeof of !== "string" || !byId.has(by) || !byId.has(of)) { r.note(`A ducking rule names a channel that is not here (${String(by)}, ${String(of)}).`); return null; }
  for (let at: Channel | undefined = byId.get(by); at; at = at.parent ? byId.get(at.parent) : undefined) if (at.id === of) { r.note(`Ducking: ${by} is part of ${of}, so it would duck itself.`); return null; }
  const d = duck(by, of, 0), where = `Ducking ${by} over ${of}`;
  return { id: goodId(v.id) ? v.id : d.id, on: r.flag(v, "on", true), by, of, db: r.num(v, "db", -6, -40, 0, where), attack: r.num(v, "attack", d.attack, 0.01, 5, where), hold: r.num(v, "hold", d.hold, 0, 10, where), release: r.num(v, "release", d.release, 0.02, 20, where), threshold: r.num(v, "threshold", d.threshold, -80, 0, where) };
}
const unique = <T extends { id: string }>(r: Reader, what: string, list: (T | null)[]): T[] => { const seen = new Set<string>(); return list.filter((x): x is T => { if (!x) return false; if (seen.has(x.id)) { r.note(`There were two ${what} called ${x.id}. The first is kept.`); return false; } seen.add(x.id); return true; }); };

export type Step = (mix: Raw) => Raw;
/** From each old version to the next. Empty until the shape first changes: add `1: (m) => ...` when it becomes 2. */
export const STEPS: Record<number, Step> = {};
/** Brings an old mix up to date one version at a time. */
export function upgrade(raw: Raw, r: { note(text: string): void }, to = MIX_VERSION, steps: Record<number, Step> = STEPS): Raw {
  let at = typeof raw.version === "number" && Number.isInteger(raw.version) && raw.version >= 0 ? raw.version : to, mix = raw;
  if (at > to) r.note(`This mix is from a newer version (${at}). What is understood is used.`);
  for (; at < to; at++) if (steps[at]) mix = steps[at](structuredClone(mix));
  return mix;
}

export interface Checked<T> { value: T; notes: string[] }
export function checkMix(input: unknown): Checked<Mix> {
  const r = new Reader(), d = defaultMix();
  if (!isObject(input)) { r.note("This is not a mix, so the usual one is used."); return { value: d, notes: r.notes }; }
  const raw = upgrade(input, r), hdr = isObject(raw.hdr) ? raw.hdr : {}, lim = isObject(raw.limiter) ? raw.limiter : {}, voices = isObject(raw.voices) ? raw.voices : {}, channels = readTree(r, raw.channels);
  const value: Mix = {
    format: "lab-mix", version: MIX_VERSION, name: r.text(raw, "name", "Unnamed"), output: r.one(raw, "output", d.output, ["headphones", "stereo", "5.1", "7.1"], "Mix"), clarity: r.num(raw, "clarity", d.clarity, 0, 1, "Mix"),
    hdr: { on: r.flag(hdr, "on", d.hdr.on), top: r.num(hdr, "top", d.hdr.top, 50, 110, "Loudness window"), window: r.num(hdr, "window", d.hdr.window, 10, 90, "Loudness window"), release: r.num(hdr, "release", d.hdr.release, 1, 100, "Loudness window"), night: r.num(hdr, "night", d.hdr.night, 0, 1, "Loudness window") },
    limiter: { ceiling: r.num(lim, "ceiling", d.limiter.ceiling, -24, -0.1, "Limiter"), release: r.num(lim, "release", d.limiter.release, 0.01, 2, "Limiter") },
    voices: { real: Math.round(r.num(voices, "real", d.voices.real, 1, 128, "Voices")), fine: Math.round(r.num(voices, "fine", d.voices.fine, 0, 128, "Voices")), floor: r.num(voices, "floor", d.voices.floor, -100, -30, "Voices"), priorityDb: r.num(voices, "priorityDb", d.voices.priorityDb, 0, 12, "Voices") },
    channels, snapshots: unique(r, "snapshots", r.list(raw, "snapshots", MOST.snapshots, "Mix").map((s) => readSnapshot(r, s))), ducks: unique(r, "ducking rules", r.list(raw, "ducks", MOST.ducks, "Mix").map((x) => readDuck(r, x, channels))), trims: readLevels(r, raw.trims, -40, 24, "Cue levels"),
  };
  return { value, notes: r.notes };
}
/** A mix from pasted or stored text. Null when it cannot be one at all: keep the mix that is playing. */
export function parseMix(text: string): { value: Mix | null; notes: string[] } {
  if (text.length > 2_000_000) return { value: null, notes: ["That is too long to be a mix."] };
  let raw: unknown; try { raw = JSON.parse(text); } catch { return { value: null, notes: ["That is not JSON, so nothing was changed."] }; }
  if (!isObject(raw) || !(raw.format === "lab-mix" || Array.isArray(raw.channels))) return { value: null, notes: ["That is JSON, but not a mix. Nothing was changed."] };
  return checkMix(raw);
}

const readParams = (r: Reader, o: Raw, where: string): Param[] => r.list(o, "params", MOST.params, where).flatMap((v) => {
  if (!isObject(v) || !goodId(v.from) || !goodId(v.to)) { r.note(`${where}: a control needs "from" and "to".`); return []; }
  const [lo, hi] = v.to === "level" ? [-120, 24] : v.to === "pitch" ? [-48, 48] : v.to === "lowpass" ? [100, 24000] : [-1e6, 1e6], curve = r.curve(v, "curve", lo, hi, where);
  if (!curve.length) { r.note(`${where}: the control from ${v.from} has no curve.`); return []; } return [{ from: v.from, to: v.to, curve }];
});
function readLayer(r: Reader, v: unknown, where: string): Layer | null {
  if (!isObject(v)) return null; const d = layer(), when: When = {}, sounds = r.list(v, "sounds", MOST.sounds, where).filter((s): s is string => typeof s === "string");
  if (!sounds.length) { r.note(`${where}: a layer with no sounds was left out.`); return null; }
  if (isObject(v.when)) for (const [k, w] of Object.entries(v.when)) if (goodId(k) && Array.isArray(w) && w.length) { if (w.length === 2 && w.every((n) => Number.isFinite(n))) when[k] = [w[0], w[1]]; else if (w.every((s) => typeof s === "string")) when[k] = w; else r.note(`${where}: "when ${k}" is not readable.`); }
  return { sounds, pick: r.one(v, "pick", d.pick, ["shuffle", "random", "order"], where), level: r.range(v, "level", -80, 24, where), pitch: r.range(v, "pitch", -48, 48, where), delay: r.range(v, "delay", 0, 10, where), chance: r.num(v, "chance", 1, 0, 1, where), when, params: readParams(r, v, where) };
}
function readCue(r: Reader, v: unknown): Cue | null {
  if (!isObject(v) || !goodId(v.id)) { r.note("A cue without a usable id was left out."); return null; }
  const id = v.id, d = cue(id), where = `Cue ${id}`, layers = r.list(v, "layers", MOST.layers, where).map((l) => readLayer(r, l, where)).filter((l): l is Layer => l !== null), c = isObject(v.cone) ? v.cone : null;
  if (!layers.length) { r.note(`${where}: it has nothing to play.`); return null; }
  return {
    id, name: r.text(v, "name", id), channel: goodId(v.channel) ? v.channel : MASTER, loud: r.num(v, "loud", d.loud, 0, 140, where), priority: r.num(v, "priority", 0, -10, 10, where), place: r.one(v, "place", "object", ["object", "bed", "direct"], where), loop: r.flag(v, "loop", false),
    layers, level: r.range(v, "level", -80, 24, where), pitch: r.range(v, "pitch", -48, 48, where), params: readParams(r, v, where), max: Math.round(r.num(v, "max", d.max, 1, 64, where)), full: r.one(v, "full", d.full, ["oldest", "quietest", "refuse"], where), cooldown: r.num(v, "cooldown", 0, 0, 3600, where),
    fadeIn: r.num(v, "fadeIn", d.fadeIn, 0, 30, where), fadeOut: r.num(v, "fadeOut", d.fadeOut, 0.01, 30, where), size: r.num(v, "size", 0, 0, 1000, where),
    cone: c && { inner: r.num(c, "inner", 90, 0, 360, where), outer: r.num(c, "outer", 270, 0, 360, where), outerDb: r.num(c, "outerDb", -12, -80, 0, where) }, near: typeof v.near === "number" ? r.num(v, "near", 1, 0.1, 500, where) : null, far: typeof v.far === "number" ? r.num(v, "far", 100, 0.2, 10000, where) : null,
  };
}
export function checkCues(input: unknown): Checked<Cue[]> {
  const r = new Reader(), list = Array.isArray(input) ? input : isObject(input) ? r.list(input, "cues", MOST.cues, "Cues") : [];
  return { value: unique(r, "cues", list.slice(0, MOST.cues).map((c) => readCue(r, c))), notes: r.notes };
}
