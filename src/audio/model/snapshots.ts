// Changes laid over the mix for a situation, each fading at its own pace.
import { clamp, lerp, lerpHz, smoothstep } from "./math.js";
import type { Snapshot, SnapshotMaster } from "./types.js";

export interface Over { level: number; send: number; lowpass: number; highpass: number }
export interface Blend { channels: Map<string, Over>; master: SnapshotMaster }
export const NO_LOWPASS = 24000, NO_HIGHPASS = 5;
export const nothing = (): Over => ({ level: 0, send: 0, lowpass: NO_LOWPASS, highpass: NO_HIGHPASS });

/** Lay them down from the lowest priority to the highest, each by its weight from 0 to 1. */
export function blend(active: { snapshot: Snapshot; weight: number }[], base: Required<SnapshotMaster>): { channels: Map<string, Over>; master: Required<SnapshotMaster> } {
  const channels = new Map<string, Over>(), master = { ...base };
  for (const { snapshot: s, weight: w } of [...active].sort((a, b) => a.snapshot.priority - b.snapshot.priority)) {
    const cover = s.mode === "replace";
    for (const [id, c] of Object.entries(s.channels)) {
      const o = channels.get(id) ?? nothing(); channels.set(id, o);
      if (c.level !== undefined) o.level = cover ? lerp(o.level, c.level, w) : o.level + c.level * w;
      if (c.send !== undefined) o.send = cover ? lerp(o.send, c.send, w) : o.send + c.send * w;
      if (c.lowpass !== undefined) o.lowpass = lerpHz(o.lowpass, cover ? c.lowpass : Math.min(o.lowpass, c.lowpass), w);
      if (c.highpass !== undefined) o.highpass = lerpHz(o.highpass, cover ? c.highpass : Math.max(o.highpass, c.highpass), w);
    }
    for (const k of ["window", "night", "clarity"] as const) { const v = s.master[k]; if (v !== undefined) master[k] = lerp(master[k], v, w); }
  }
  return { channels, master };
}

/** Which snapshots are on, and how far in each one is. */
export class SnapshotFader {
  private readonly on = new Set<string>();
  private readonly progress = new Map<string, number>();
  set(id: string, on: boolean): void { if (on) this.on.add(id); else this.on.delete(id); }
  isOn(id: string): boolean { return this.on.has(id); }
  weight(id: string): number { return smoothstep(this.progress.get(id) ?? 0); }
  step(dt: number, all: Snapshot[]): { snapshot: Snapshot; weight: number }[] {
    const known = new Set(all.map((s) => s.id));
    for (const id of this.progress.keys()) if (!known.has(id)) this.progress.delete(id);
    const out: { snapshot: Snapshot; weight: number }[] = [];
    for (const snapshot of all) {
      const on = this.on.has(snapshot.id), seconds = on ? snapshot.fadeIn : snapshot.fadeOut, was = this.progress.get(snapshot.id) ?? 0;
      const p = clamp(was + (on ? 1 : -1) * (seconds > 0 ? dt / seconds : 1), 0, 1);
      if (p > 0) { this.progress.set(snapshot.id, p); out.push({ snapshot, weight: smoothstep(p) }); } else this.progress.delete(snapshot.id);
    }
    return out;
  }
}
