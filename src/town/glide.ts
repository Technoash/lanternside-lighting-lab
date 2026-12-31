// How high somebody's body goes over steps. Feet land on each tread; what they carry does not climb them one by one, but
// goes by the line through them. Told by the floor itself a little before and behind, so that it holds for any stair.
/** Metres looked at along the way, and at how many places: two treads or so, whose edges then cancel out. */ const LONG = 0.6, AT = 9;
/** More than this from one place to the next is no step: the edge of something, or a thing to be walked round. */ const STEP = 0.24;
/**
 * The floor's height for a body at (x, z) that goes (vx, vz), metres a second, with `here` the floor right under it.
 * `under` gives the floor near a height, or null. Standing still, or on the level, it is `here`.
 */
export function glide(x: number, z: number, vx: number, vz: number, here: number, under: (x: number, z: number, near: number) => number | null): number {
  const go = Math.hypot(vx, vz), much = Math.min(1, (go - 0.2) / 0.5); if (much <= 0) return here; const dx = vx / go, dz = vz / go, half = (AT - 1) / 2, d = LONG / (AT - 1); let sum = 0;
  /* Nothing but level floor a stride to either side: no more is asked. */ const a = under(x + (dx * LONG) / 2, z + (dz * LONG) / 2, here), b = under(x - (dx * LONG) / 2, z - (dz * LONG) / 2, here); if (a !== null && b !== null && Math.abs(a - here) < 0.01 && Math.abs(b - here) < 0.01) return here;
  for (const s of [1, -1]) { let last = here, up = 0; for (let i = 1; i <= half; i++) { const h = under(x + dx * d * i * s, z + dz * d * i * s, last); if (h !== null && Math.abs(h - last) <= STEP) last = h; else if (!up) up = i; /* The ends count half. */ sum += (last - here) * (i === half ? 0.5 : 1); } }
  return here + (sum / (AT - 1)) * much;
}
