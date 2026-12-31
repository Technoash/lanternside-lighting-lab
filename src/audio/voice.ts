// One sound that is on, heard or not: its place in time, and how loud it is from here. No Web Audio in the sums.
import type { Acoustics } from "./acoustics.js";
import type { Chain, Playing } from "./graph/chain.js";
import type { Unit } from "./graph/slot.js";
import { applyParams, type Applied, type Plan } from "./model/cues.js";
import { blockedDb, coneDb, cutoff, distanceDb, forSpeech, OPEN_HZ, placedBySize } from "./model/loudness.js";
import { OFF, semitones, towards, type Vec3 } from "./model/math.js";
import { seenFrom, type Listener, type Seen } from "./model/place.js";
import { isPlace, refused } from "./model/sane.js";
import type { Why } from "./model/ranking.js";
import type { Channel, Cue, Param, Spatial, Values } from "./model/types.js";

/** One layer of a cue as it plays. */
export interface Part {
  sound: string; db: number; pitch: number; params: Param[]; applied: Applied;
  /** Seconds still to wait before it starts, then seconds into the sound. */ wait: number; phase: number; length: number;
  playing: Playing | null;
}
export interface Voice {
  id: number; cue: Cue; channel: Channel; plan: Plan; parts: Part[];
  begun: boolean; age: number;
  values: Values; /** The revision of the shared values these were worked out from; 0 is never. */ revision: number; applied: Applied;
  at: Vec3 | null; follow: Vec3 | null; facing: Vec3 | null; /** Who asked for one that follows something, for when that is lost. */ sent: Error | null;
  /** Its nodes, while it is really playing. */ chain: Chain | null; unit: Unit | null; fine: boolean; why: Why;
  /** What the acoustics say, smoothed: share blocked, extra metres, and how far aside it seems to be. */ blocked: number | null; extra: number; aside: Vec3;
  /** From here, all in dB: in the world, lost to distance and facing, lost to walls, and moved by the loudness window. */ loud: number; lost: number; wall: number; window: number;
  seen: Seen; placed: number; hz: number;
  /** To its channel, to the reverb, and out of the master. */ dry: number; wet: number; out: number;
}

const AHEAD: Seen = { x: 0, y: 0, z: -1, metres: 0 };
const WALL_SMOOTHING = 0.15;
const NONE = applyParams([], {});
export const copy = (p?: Vec3 | null): Vec3 | null => (p ? { x: p.x, y: p.y, z: p.z } : null);

export function makeVoice(id: number, plan: Plan, channel: Channel, lengthOf: (sound: string) => number, values: Values, at: Vec3 | undefined, follow: Vec3 | undefined, facing: Vec3 | undefined): Voice {
  const part = (l: Plan["layers"][number]): Part => ({ sound: l.sound, db: l.db, pitch: l.pitch, params: l.params, applied: NONE, wait: l.delay, phase: 0, length: plan.cue.loop ? Infinity : lengthOf(l.sound), playing: null });
  return {
    id, cue: plan.cue, channel, plan, parts: plan.layers.map(part), begun: false, age: 0, values: { ...values }, revision: 0, applied: NONE,
    at: copy(at), follow: follow ?? null, sent: follow ? new Error("sent from here") : null, facing: copy(facing), chain: null, unit: null, fine: false, why: "too quiet", blocked: null, extra: 0, aside: { x: 0, y: 0, z: 0 },
    loud: 0, lost: 0, wall: 0, window: 0, seen: AHEAD, placed: 0, hz: OPEN_HZ, dry: OFF, wet: OFF, out: OFF,
  };
}

export const rateOf = (v: Voice, p: Part): number => semitones(v.plan.pitch + v.applied.pitch + p.pitch + p.applied.pitch);

/** Work out again what the game's values do, if any have changed. */
export function refresh(v: Voice, globals: Values, revision: number): void {
  if (v.revision === revision) return;
  v.revision = revision; const values = { ...globals, ...v.values };
  v.applied = applyParams(v.cue.params, values);
  for (const p of v.parts) p.applied = applyParams(p.params, values);
}

/** Moves it on in time, playing or not. False once it has run out. */
export function advance(v: Voice, dt: number): boolean {
  if (!v.begun) return (v.begun = true);
  v.age += dt; let on = false;
  for (const p of v.parts) {
    const run = Math.max(0, dt - p.wait); p.wait = Math.max(0, p.wait - dt); p.phase += run * rateOf(v, p);
    if (p.phase < p.length + 0.05) on = true;
  }
  return on;
}

/** How loud it is from here, from where, and how dull. */
export function hear(v: Voice, listener: Listener, acoustics: Acoustics, dt: number, clarity: number, trim: number): void {
  /* What it follows is nowhere: it stays where that was last, or is not heard until that is somewhere. */ if (v.follow) { if (isPlace(v.follow)) v.at = copy(v.follow); else refused(`${v.cue.id}: what it follows`, v.sent ?? undefined); }
  const at = v.at; v.loud = v.cue.loud + v.plan.db + v.applied.db + trim;
  if (v.cue.place === "object" && !at && v.follow) { v.lost = OFF; v.wall = v.placed = 0; v.seen = AHEAD; return; }
  if (v.cue.place !== "object" || !at) { v.lost = v.wall = v.placed = 0; v.seen = AHEAD; v.hz = Math.min(OPEN_HZ, v.applied.lowpass); return; }

  const own = v.channel.spatial, near = v.cue.near ?? own.near, set: Spatial = { ...own, near, far: Math.max(near + 0.1, v.cue.far ?? own.far) }, s = v.channel.speech ? forSpeech(set, clarity) : set;
  const straight = Math.hypot(at.x - listener.at.x, at.y - listener.at.y, at.z - listener.at.z), asked = acoustics.path(v.id, at, v.cue.size, listener.at), known = Number.isFinite(asked.blocked + asked.metres) && (!asked.via || isPlace(asked.via)), path = known ? asked : { blocked: 0, metres: straight, via: null };
  if (!known) refused(`${v.cue.id}: what the acoustics say of it`);
  const k = v.blocked === null ? 1 : towards(dt, WALL_SMOOTHING), was = v.blocked ?? 0;
  v.blocked = was + (path.blocked - was) * k; v.extra += (Math.max(0, path.metres - straight) - v.extra) * k;
  for (const a of ["x", "y", "z"] as const) v.aside[a] += ((path.via ? path.via[a] - at[a] : 0) - v.aside[a]) * k;

  const metres = straight + v.extra;
  v.seen = { ...seenFrom(listener, { x: at.x + v.aside.x, y: at.y + v.aside.y, z: at.z + v.aside.z }), metres };
  v.lost = distanceDb(metres, s) + coneDb(facingOf(v, at, listener.at, straight), v.cue.cone);
  v.wall = blockedDb(v.blocked, s.muffle);
  v.hz = Math.min(cutoff(v.blocked, s.muffle, metres, s.air), v.applied.lowpass);
  v.placed = s.placed * placedBySize(straight, v.cue.size);
}
/** 1 when it faces the listener, -1 when it faces away. */
function facingOf(v: Voice, at: Vec3, to: Vec3, metres: number): number {
  const f = v.facing; if (!f || metres < 0.01) return 1;
  return ((to.x - at.x) * f.x + (to.y - at.y) * f.y + (to.z - at.z) * f.z) / (metres * (Math.hypot(f.x, f.y, f.z) || 1));
}
