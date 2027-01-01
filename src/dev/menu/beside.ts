// The lab's own panel opens on the left, where pins mostly are. While one of its pages is open, whatever of the menu lies
// over it stands beside it, and goes back when it closes. Where everything was put stays as it was: this only says where it shows.
import { useState } from "react";
import { useLive } from "./kit.js";
export interface Box { x: number; y: number; w: number; h: number }
const GAP = 8, over = (a: Box, b: Box, by: number): boolean => a.x < b.x + b.w + by && b.x < a.x + a.w + by && a.y < b.y + b.h + by && b.y < a.y + a.h + by;
/** Where each shows, in a window `W` by `H`. Those clear of the page stay. The others go right together, as they stand to each other, past whatever is there already, or to the nearest free place. Null: there is none beside the page. */
export function beside(boxes: readonly Box[], page: Box | null, W: number, H: number): (Box | null)[] {
  if (!page) return [...boxes]; const covers = boxes.map((b) => over(b, page, 0)); if (!covers.includes(true)) return [...boxes];
  const edge = page.x + page.w + GAP, by = edge - Math.min(...boxes.filter((_, i) => covers[i]).map((b) => b.x)), there = boxes.filter((_, i) => !covers[i]), out: (Box | null)[] = [...boxes];
  for (const i of boxes.map((_, k) => k).filter((k) => covers[k]).sort((a, b) => boxes[a]!.x - boxes[b]!.x || boxes[a]!.y - boxes[b]!.y)) {
    const b = boxes[i]!, last = W - b.w - GAP, low = Math.max(b.y, H - b.h - GAP), want = Math.max(edge, Math.min(b.x + by, last)); let best: Box | null = null, far = Infinity;
    for (const x of [want, edge, ...there.map((q) => q.x + q.w + GAP)]) for (const y of [b.y, GAP + 4, ...there.map((q) => q.y + q.h + GAP)]) { if (x < edge || x > last || y > low) continue; const c = { ...b, x, y }, d = Math.abs(x - want) + 2 * Math.abs(y - b.y); if (d < far && !there.some((q) => over(c, q, GAP - 1))) { best = c; far = d; } }
    out[i] = best; if (best) there.push(best);
  }
  return out;
}
/** The open page of the lab's panel, as it lies on the screen, or null while it is shut. */
export function usePage(): Box | null {
  const [page, set] = useState<Box | null>(null);
  useLive(() => { const d = document.getElementById("drawer"), r = d && !d.hidden ? d.getBoundingClientRect() : null, now = r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null; if (now?.x !== page?.x || now?.y !== page?.y || now?.w !== page?.w || now?.h !== page?.h) set(now); }, 50);
  return page;
}
