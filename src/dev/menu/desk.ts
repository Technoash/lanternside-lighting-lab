// Scripts from the menu: which there are, the check they must pass, running one, and what came of it.
import { type Compiled, type Fault, type Maps, trace } from "../../../tools/lab/core.mjs"; import type { Bridge } from "../bridge.js"; import type { Lab } from "../open.js"; import type { Asked, Run } from "../scripts.js"; import { Checking } from "./checker.js"; import { Keeper, type Text } from "./keeper.js"; import type { Store } from "./store.js";
export interface About { name: string; about: string; world: string | null; asks: Record<string, Asked>; stays: boolean }
export class Desk {
  readonly keeper: Keeper; readonly check: Checking; all: Text[] = []; /** No server, no scripts to list: said once. */ why = ""; /** Which run came of which script, and the way back from its JavaScript to its lines. */ readonly made = new Map<string, { script: string; maps: Maps }>(); private readonly ears = new Set<() => void>(); private readonly known = new Map<string, { text: string; about: About | null; faults: Fault[] }>();
  constructor(readonly lab: Lab, readonly bridge: Bridge, readonly store: Store) { this.keeper = new Keeper(lab); this.check = new Checking(lab); if (lab.outside.kept !== true) lab.outside = this.keeper; }
  hear = (f: () => void): (() => void) => { this.ears.add(f); return () => void this.ears.delete(f); }; private tell(): void { for (const f of this.ears) f(); }
  async load(): Promise<void> { try { this.all = await this.keeper.scripts(); this.why = ""; } catch (e) { this.all = []; this.why = (e as Error).message; } this.tell(); }
  find(name: string): Text | undefined { return this.all.find((s) => s.name === name && s.whose === "yours") ?? this.all.find((s) => s.name === name && s.whose !== "shared") ?? this.all.find((s) => s.name === name); }
  static id = (name: string): string => name.replace(/\.ts$/, "");
  compile(name: string, text: string): Promise<Compiled> { const id = Desk.id(name); return this.check.sources(id, Checking.together(id, text, this.all)); }
  /** What a script is called, does and asks. Checked first: one that doesn't pass is never opened. */
  async open(name: string, text: string): Promise<{ about: About | null; faults: Fault[] }> { const had = this.known.get(name); if (had?.text === text) return had; const c = await this.compile(name, text); let about: About | null = null, faults: Fault[] = []; if (!c.ok) faults = c.faults; else { const r = (await this.bridge.ask({ do: "opened", js: c.js, others: c.others })) as unknown as About & { ok: boolean; says?: string }; if (r.ok) about = r; else faults = [{ line: 1, column: 1, says: r.says ?? "it couldn't be opened" }]; } const o = { text, about, faults }; this.known.set(name, o); return o; }
  /** Check it, give it a folder, and start it. */
  async run(name: string, text: string, asked: Record<string, unknown> = {}): Promise<{ run: Run | null; faults: Fault[]; says?: string }> {
    const c = await this.compile(name, text); if (!c.ok) return { run: null, faults: c.faults }; let id: string | undefined; const { list } = this.lab, get = (p: string): unknown => list.said(list.find(p).read());
    if (await this.keeper.there()) { id = await this.keeper.begin(Desk.id(name), { script: name, world: get("world.id"), code: get("world.code"), asked }); await this.keeper.put(id, "script.ts", new Blob([text])); }
    const r = (await this.bridge.ask({ do: "script", js: c.js, others: c.others, asked, wait: false, ...(id && { id }) })) as { ok: boolean; says?: string; run?: string }; if (!r.ok) { if (id) void this.keeper.over({ id, state: "failed", faults: [], error: { says: r.says ?? "", at: "" } } as unknown as Run); return { run: null, faults: [], says: r.says ?? "it didn't start" }; } this.made.set(r.run!, { script: name, maps: c.maps }); if (this.lab.clock.paused) this.lab.clock.paused = false; this.tell(); return { run: this.lab.scripts.runs.get(r.run!) ?? null, faults: [] };
  }
  /** Where a run broke off, in the words of whoever wrote it. */ where(run: Run): { file: string; line: number; column: number } | null { return trace(run.error?.at, this.made.get(run.id)?.maps); }
  /** A free name like this one. */ free(name: string): string { const id = Desk.id(name).replace(/-mine(-\d+)?$/, ""); for (let n = 1; ; n++) { const t = `${id}-mine${n > 1 ? `-${n}` : ""}.ts`; if (!this.all.some((s) => s.name === t)) return t; } }
}
