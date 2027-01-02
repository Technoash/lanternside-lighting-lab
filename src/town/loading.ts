// What is drawn of what the lists name, moment by moment. In early and out late, a few changes a frame, and worked out anew each time from where
// the eye is and where it is going, so there is no queue to fall behind. What is wanted where the eye is now is never made to wait.
/** Changes a call, beyond what is in sight now; seconds something stays after it was last wanted; and metres the eye goes before it is let go sooner. */
export const CHANGES = 64, STAYS = 10, LEAVES = 24;

export class Chooser {
  private readonly on = new Map<number, { t: number; x: number; y: number; z: number }>(); private last: [number, number, number] | null = null;
  /** Goes up whenever what is drawn changes. */ version = 0;
  has(id: number): boolean { return this.on.has(id); }
  get size(): number { return this.on.size; }
  /** `now`: what can be seen from about here. `soon`: from where the eye will be, nearest first. */
  update(seconds: number, x: number, y: number, z: number, now: Iterable<number>, soon: Iterable<number>): void {
    const jumped = !this.last || Math.hypot(x - this.last[0], y - this.last[1], z - this.last[2]) > LEAVES; this.last = [x, y, z];
    if (jumped) this.on.clear(); let changed = jumped, room = CHANGES;
    const want = (id: number, may: boolean): void => { const q = this.on.get(id); if (q) { q.t = seconds; q.x = x; q.y = y; q.z = z; } else if (may) { this.on.set(id, { t: seconds, x, y, z }); changed = true; } };
    for (const id of now) want(id, true);
    for (const id of soon) { const fresh = !this.on.has(id); want(id, jumped || room > 0); if (fresh) room--; }
    let out = CHANGES; for (const [id, q] of this.on) { if (out <= 0) break; if (q.t !== seconds && (seconds - q.t > STAYS || Math.hypot(x - q.x, y - q.y, z - q.z) > LEAVES)) { this.on.delete(id); changed = true; out--; } }
    if (changed) this.version++;
  }
}

/** Corners left out between two runs for which it is not worth a draw of its own: they are drawn with them. */ export const GAP = 600;
/** The runs of a cut mesh's list of corners that are drawn: what is large, then each block that `shows`, runs that touch made one. */
export function runsOf(c: { plain: number; blocks: Float64Array; ends: Uint32Array }, shows: (i: number) => boolean, gap = GAP): [number, number][] {
  const out: [number, number][] = c.plain ? [[0, c.plain]] : []; let from = c.plain;
  c.ends.forEach((to, i) => { if (shows(i)) { const l = out.at(-1); if (l && from - (l[0] + l[1]) <= gap) l[1] = to - l[0]; else out.push([from, to - from]); } from = to; });
  return out;
}
