// The moving things the rays are given each step, by kind, so that it can be seen what was asked for and what there was no room for. The order is the game's own unless the menu or a script asks for another.
import type { Instance } from "../engine/rays/rayScene.js";
import type { Moving } from "./game.js";
export class Movers implements Moving {
  on = 0; order: string[] | null = null; readonly rows: Moving["rows"] = []; private readonly by = new Map<string, Moving["rows"][number]>();
  constructor(readonly most: number) {}
  put(groups: readonly (readonly [kind: string, list: readonly Instance[]])[]): Instance[] {
    const o = this.order, all = o ? [...groups].sort((a, b) => (o.indexOf(a[0]) + 1 || 999) - (o.indexOf(b[0]) + 1 || 999)) : groups, out: Instance[] = []; this.rows.length = 0;
    for (const [kind, list] of all) { let r = this.by.get(kind); if (!r) this.by.set(kind, (r = { kind, asked: 0, kept: 0 })); r.asked = list.length; r.kept = Math.max(0, Math.min(list.length, this.most - out.length)); this.rows.push(r); for (const i of list) out.push(i); } return out;
  }
}
