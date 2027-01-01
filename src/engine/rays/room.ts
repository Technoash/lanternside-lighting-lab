// Who gets a place among the moving things that rays can hit, when there are more of them than places. The people played
// come first and whole: a mirror that has a belly and no legs is worse than one that lacks a car across the town. After
// them whatever is largest from where the eye is, so what goes missing is always the least that could be seen.
import type { Instance } from "./rayScene.js";
type Group = readonly [kind: string, list: readonly Instance[]];
interface Shown { readonly most: number; readonly rows: { kind: string; asked: number; kept: number }[]; order: string[] | null; put(groups: readonly Group[]): Instance[] }
const WHOLE = new Set(["people", "held", "weapons"]);
/** How large a thing is from there: its half breadth over how far off it is, squared. */
const looks = (i: Instance, eye: { x: number; y: number; z: number }): number => { const { min, size } = i.structure.quant, e = i.matrix.elements, x = min[0]! + size[0]! / 2, y = min[1]! + size[1]! / 2, z = min[2]! + size[2]! / 2, dx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]! - eye.x, dy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]! - eye.y, dz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]! - eye.z; return (size[0]! ** 2 + size[1]! ** 2 + size[2]! ** 2) / 4 / Math.max(0.01, dx * dx + dy * dy + dz * dz); };
/** The groups with what there is no place for taken out, each in the order it came in. */
export function choose(groups: readonly Group[], most: number, eye: { x: number; y: number; z: number }): readonly Group[] {
  const all = groups.reduce((n, g) => n + g[1].length, 0); if (all <= most) return groups; let left = most; const kept = new Set<Instance>(), rest: { i: Instance; by: number }[] = [];
  for (const [kind, list] of groups) for (const i of list) if (WHOLE.has(kind) && left > 0) { kept.add(i); left--; } else rest.push({ i, by: looks(i, eye) });
  rest.sort((a, b) => b.by - a.by); for (let k = 0; k < left && k < rest.length; k++) kept.add(rest[k]!.i); return groups.map(([kind, list]) => [kind, list.filter((i) => kept.has(i))] as const);
}
/** The list for the rays, by way of the count that the menu shows (dev/moving.ts): there, what was asked for stays what was asked for. */
export function placed(shown: Shown, groups: readonly Group[], eye: { x: number; y: number; z: number }): Instance[] { if (shown.order) return shown.put(groups); const out = shown.put(choose(groups, shown.most, eye)); for (const r of shown.rows) r.asked = groups.find((g) => g[0] === r.kind)?.[1].length ?? r.asked; return out; }
