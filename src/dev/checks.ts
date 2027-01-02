// Checks of the world: each looks for one sort of fault and lists where it is. They run a little at a time, so the game goes on beside them, and what they find can be read, counted, flown to and pictured like anything else in the list.
// A new check is one entry: a name, what it looks for, and a function that hands over what it finds and gives way often.
import * as THREE from "three";
import { breathe } from "./clock.js"; import type { Game } from "./game.js"; import { realNow } from "./host.js"; import { act, num, oneOf, place, plain, word } from "./kinds.js"; import { LabError, type List, near } from "./list.js"; import type { Where } from "./where.js";
export interface At { x: number; y: number; z: number }
export interface Finding { id: string; check: string; at: At | null; size: number; says: string; /** How many like it lie together there. */ like: number; where: string }
/** What a check is handed. */
export interface Tools { g: Game; where: Where; /** Something found: where, how bad, and in words. What has the same `alike` and lies within `together` metres counts as one. */ found(at: At | null, size: number, says: string, alike?: string, together?: number): void; /** Said beside the result: what was looked at, or what could not be. */ note(says: string): void; ask: Record<string, number> }
export interface Check { name: string; about: string; /** What `size` is. */ unit?: string; /** It lists things worth knowing, which are not faults. */ lists?: true; /** Why it has nothing to look at in this world. */ not?(g: Game): string | null; run(t: Tools): Generator<number, void> }
export type State = "not run" | "waiting" | "running" | "done" | "nothing to check" | "failed" | "stopped";
export interface Result { check: Check; state: State; part: number; found: Finding[]; /** Found and not listed, for want of room. */ more: number; notes: string[]; took: number; wrong: string }
const MOST = 20000;
export class Checks {
  readonly all: Result[]; private queue: Result[] = []; private going: Promise<void> | null = null; /** How much of each moment they may take, in ms. */ share = 8; /** Counts up when there is something new to show. */ turns = 0;
  constructor(private readonly g: Game, private readonly list: List, private readonly where: Where, checks: readonly Check[]) { this.all = checks.map((check) => ({ check, state: "not run", part: 0, found: [], more: 0, notes: [], took: 0, wrong: "" })); this.expose(); }
  named(n: string): Result { const r = this.all.find((x) => x.check.name === n); if (!r) throw new LabError("unknown_check", `there is no check called ${n}`, near(n, this.all.map((x) => x.check.name))); return r; }
  /** Those with these names, or all of them. */ pick(names: readonly string[]): Result[] { return !names.length || names.includes("all") || names.includes("map") ? this.all : names.map((n) => this.named(n)); }
  get busy(): boolean { return this.going !== null; } get found(): Finding[] { return this.all.flatMap((r) => r.found); }
  /** Run some. Those waiting already are not asked for twice. */
  run(names: readonly string[] = []): Promise<void> { for (const r of this.pick(names)) if (r.state !== "running" && !this.queue.includes(r)) { Object.assign(r, { state: "waiting", part: 0, found: [], more: 0, notes: [], took: 0, wrong: "" }); this.queue.push(r); } this.turns++; return (this.going ??= this.work().finally(() => (this.going = null))); }
  stop(): void { for (const r of this.queue.splice(0)) r.state = "stopped"; for (const r of this.all) if (r.state === "running") r.state = "stopped"; }
  private async work(): Promise<void> {
    for (let r = this.queue.shift(); r; r = this.queue.shift()) {
      const not = r.check.not?.(this.g); if (not) { r.state = "nothing to check"; r.notes = [not]; this.turns++; continue; } r.state = "running"; const it = r.check.run(this.tools(r));
      try { for (let over = false; !over && r.state === "running"; ) { const t0 = realNow(); while (realNow() - t0 < this.share) { const n = it.next(); if (n.done) { over = true; break; } r.part = n.value; } r.took += realNow() - t0; this.turns++; await breathe(); } if (r.state === "running") { r.state = "done"; r.part = 1; } }
      catch (e) { r.state = "failed"; r.wrong = (e as Error).message; console.error(e); } it.return?.(); r.found.sort((a, b) => b.size - a.size); this.turns++;
    }
  }
  private tools(r: Result): Tools {
    const groups = new Map<string, Finding>(), { where } = this; let n = 0;
    return { g: this.g, where, ask: {}, note: (s) => void (r.notes.length < 12 && !r.notes.includes(s) && r.notes.push(s)), found: (at, size, says, alike = says, together = 2) => {
      if (at) { const cell = (v: number): number => Math.floor(v / together); /* The four corners a neighbour may be in, so that one fault across a line of the grid stays one. */ let had: Finding | undefined; for (let i = -1; i <= 1 && !had; i++) for (let j = -1; j <= 1 && !had; j++) for (let h = -1; h <= 1 && !had; h++) { const f = groups.get(`${alike}|${cell(at.x) + i}|${cell(at.y) + h}|${cell(at.z) + j}`); if (f && Math.hypot(f.at!.x - at.x, f.at!.y - at.y, f.at!.z - at.z) <= together) had = f; } if (had) { had.like++; if (size > had.size) { had.size = size; had.says = says; } return; }
        if (r.found.length >= MOST) { r.more++; return; } const f: Finding = { id: `${r.check.name}_${++n}`, check: r.check.name, at: { x: at.x, y: at.y, z: at.z }, size, says, like: 1, where: where.said(where.at(at.x, at.y + 0.1, at.z)) }; groups.set(`${alike}|${cell(at.x)}|${cell(at.y)}|${cell(at.z)}`, f); r.found.push(f); return; }
      if (r.found.length >= MOST) { r.more++; return; } r.found.push({ id: `${r.check.name}_${++n}`, check: r.check.name, at: null, size, says, like: 1, where: "" }); } };
  }
  /** Where to look at it from: a few metres off, on the side with the most room. */
  from(f: Finding): { at: At; look: At } { const p = f.at; if (!p) throw new LabError("no_place", `${f.id} is about the whole world`); const t = this.g.town, o = new THREE.Vector3(p.x, p.y + 0.3, p.z), d = new THREE.Vector3(); let best = -1, way = 0, high = 0; for (const up of [0.45, 1.2]) for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; d.set(Math.sin(a), up, Math.cos(a)).normalize(); const l = Math.min(4.5, t.wall(o, d, 5) ?? 5); if (l > best + 0.3) { best = l; way = a; high = up; } } d.set(Math.sin(way), high, Math.cos(way)).normalize(); const l = Math.max(0.6, best - 0.4); return { at: { x: o.x + d.x * l, y: o.y + d.y * l, z: o.z + d.z * l }, look: p }; }
  fly(f: Finding): void { this.list.do("camera.put", this.from(f) as never); }
  private expose(): void {
    this.list.add<Result>("checks", { about: "What can be looked for in the world: faults of the map, by sort", all: () => this.all, id: (r) => r.check.name, shows: ["state", "found", "worst", "about"], values: {
      about: word("What it looks for", (r: Result) => r.check.about), state: oneOf("How far it is", ["not run", "waiting", "running", "done", "nothing to check", "failed", "stopped"], (r: Result) => r.state), part: num("How much of it is done", { min: 0, max: 1 }, (r: Result) => r.part), found: num("How many places it found", {}, (r: Result) => r.found.length + r.more), worst: num("The greatest size among them", {}, (r: Result) => r.found[0]?.size ?? 0), unit: word("What size is", (r: Result) => r.check.unit ?? ""), took: num("Working time", { unit: "ms" }, (r: Result) => Math.round(r.took)), notes: word("What was looked at, and what could not be", (r: Result) => [r.wrong, ...r.notes].filter(Boolean).join(" ")),
    }, does: { run: act("Look for it, from the start", {}, (r: Result) => { void this.run([r.check.name]); return { until: () => r.state !== "running" && r.state !== "waiting", within: Infinity }; }) } });
    this.list.add<Finding>("findings", { about: "What the checks found, worst first in each", many: true, all: () => this.found, id: (f) => f.id, at: (f) => f.at, shows: ["check", "size", "says", "where", "like"], values: { at: place("Where", (f: Finding) => f.at), check: word("Which check found it, by its name in `checks`", (f: Finding) => plain(f.check)), size: num("How bad: the check says of what", {}, (f: Finding) => f.size), says: word("What is wrong", (f: Finding) => f.says), where: word("The place it is in", (f: Finding) => f.where), like: num("How many of the same lie together there", {}, (f: Finding) => f.like) },
      does: { look: act("Fly the camera there", {}, (f: Finding) => this.fly(f)) } });
  }
}
