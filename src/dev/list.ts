// One list of everything that can be read or changed while the game runs. Each value is named once; the menu, the pins, the charts, the breakpoints, the scripts and the lab command all read this list.
// A name is a path: `sky.hour`, `people.her.speed`, `lifts.main.door`. Values are only read when something looks at them.
import { type Act, type Event_, guard, type Kind, plain, type Shape, type Single, type Value } from "./kinds.js";
export class LabError extends Error { constructor(readonly code: string, says: string, readonly near: string[] = []) { super(says); } }
/** One value of one thing, found by its path. */
export interface Row { path: string; about: string; shape: Shape; read(): unknown; write: ((to: never) => void) | null; /** Of what, for a table's row. */ of: object | null }
export interface Happening { /** `lifts.arrive` */ name: string; kind: string; event: string; who: object | null; data: Record<string, unknown> }
type AnyKind = Kind<never>; const NOTHING = Object.freeze([]) as readonly never[];
const close = (a: string, b: string): number => { const x = a.toLowerCase(), y = b.toLowerCase(); if (x === y) return 0; let row = Array.from({ length: y.length + 1 }, (_, i) => i); for (let i = 1; i <= x.length; i++) { const next = [i]; for (let j = 1; j <= y.length; j++) next[j] = Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (x[i - 1] === y[j - 1] ? 0 : 1)); row = next; } return row[y.length]!; };
/** The names most like this one. */
export const near = (word: string, of: Iterable<string>, most = 5): string[] => { const w = word.split(".").at(-1)!.toLowerCase(); return [...of].map((n) => { const last = n.split(".").at(-1)!.toLowerCase(); return { n, d: Math.min(close(word, n), close(w, last) + 0.5, last.includes(w) || w.includes(last) ? 1.5 : 99) }; }).filter((x) => x.d <= Math.max(2, word.length * 0.45)).sort((a, b) => a.d - b.d).slice(0, most).map((x) => x.n); };
export class List {
  readonly kinds = new Map<string, AnyKind>(); readonly singles = new Map<string, Single>(); private readonly given = new Map<string, WeakMap<object, string>>(); private readonly kindOf_ = new WeakMap<object, string>();
  add<T extends object>(name: string, kind: Kind<T>): void { this.fresh(name); guard(name, kind); this.kinds.set(name, kind as unknown as AnyKind); this.given.set(name, new WeakMap()); }
  single(name: string, s: Single): void { this.fresh(name); guard(name, s); this.singles.set(name, s); }
  private fresh(name: string): void { if (this.kinds.has(name) || this.singles.has(name)) throw new Error(`there is already something called ${name}`); }

  // Things.
  all(kind: string): object[] { const k = this.kinds.get(kind); if (!k) throw new LabError("unknown_kind", `there is no kind of thing called ${kind}`, near(kind, this.kinds.keys())); const o: object[] = []; for (const t of k.all() as Iterable<object>) { this.kindOf_.set(t, kind); o.push(t); } return o; }
  kindOf(t: object): string | null { return this.kindOf_.get(t) ?? null; }
  /** Says what kind an object is, for one met before anybody listed its kind. */ claim(t: object, kind: string): void { this.kindOf_.set(t, kind); }
  /** What a thing is called: a short name if it has one now, or its own. */
  nameOf(kind: string, t: object, own = false): string { const k = this.kinds.get(kind)!; if (!own && k.names) for (const [n, of] of Object.entries(k.names)) if (of() === (t as never)) return n; return this.own(kind, k, t); }
  private own(kind: string, k: AnyKind, t: object, i = -1): string { const had = this.given.get(kind)!; let n = had.get(t); if (n === undefined) had.set(t, (n = plain(k.id(t as never, i >= 0 ? i : [...(k.all() as Iterable<object>)].indexOf(t))))); return n; }
  one(kind: string, name: string): object { name = this.kinds.get(kind)?.names?.[name] ? name : plain(name); const k = this.kinds.get(kind); if (!k) throw new LabError("unknown_kind", `there is no kind of thing called ${kind}`, near(kind, this.kinds.keys())); const short = k.names?.[name]; if (short) { const t = short(); if (!t) throw new LabError("not_there", `${kind}.${name} isn't here now`); this.kindOf_.set(t, kind); return t; } let i = 0; for (const t of k.all() as Iterable<object>) if (this.own(kind, k, t, i++) === name) { this.kindOf_.set(t, kind); return t; } throw new LabError("unknown_thing", `there is no ${kind}.${name}`, near(name, this.names(kind)).map((n) => `${kind}.${n}`)); }
  /** What each is called. `every`: also the own names of those with a short one. */
  names(kind: string, every = false): string[] { const k = this.kinds.get(kind)!, o = Object.keys(k.names ?? {}).filter((n) => k.names![n]!()); let i = 0; const short = new Set(Object.values(k.names ?? {}).map((f) => f() as object | null)); for (const t of k.all() as Iterable<object>) { const n = this.own(kind, k, t, i++); if (every || !short.has(t)) o.push(n); } return o; }
  placeOf(t: object): { x: number; y: number; z: number } | null { const kind = this.kindOf_.get(t); return kind ? (this.kinds.get(kind)!.at?.(t as never) ?? null) : null; }

  // Values.
  private row(path: string, v: Value<never>, t: object | null): Row { return { path, about: v.about, shape: v, read: () => v.get(t as never), write: v.set ? (to: never) => v.set!(t as never, to) : null, of: t }; }
  /** The value a path stands for. A thing's short name is looked up anew each time it is read, so `vehicles.mine` follows you from one to the next. */
  find(path: string): Row {
    const [a, b, c, ...rest] = path.split("."), s = this.singles.get(a!); if (s) { const v = b && c === undefined ? s.values[b] : undefined; if (v) return this.row(path, v as Value<never>, null); throw new LabError("unknown_path", `there is no value called ${path}`, near(path, Object.keys(s.values).map((n) => `${a}.${n}`))); }
    const k = this.kinds.get(a!); if (!k) throw new LabError("unknown_path", `there is no value called ${path}`, near(path, this.paths())); if (!b) throw new LabError("a_kind", `${a} is many things: say which, and what of it`, this.names(a!).slice(0, 5).map((n) => `${a}.${n}`)); const v = c && !rest.length ? k.values[c] : undefined, t = this.one(a!, b); if (!v) throw new LabError("unknown_path", c ? `there is no value called ${path}` : `${path} is a thing: say what of it`, near(c ?? "", Object.keys(k.values)).concat(c ? [] : Object.keys(k.values).slice(0, 5)).slice(0, 5).map((n) => `${a}.${b}.${n}`));
    const short = k.names?.[b]; if (!short) return this.row(path, v, t); const now = (): object => { const q = short(); if (!q) throw new LabError("not_there", `${a}.${b} isn't here now`); return q as object; }; return { path, about: v.about, shape: v, of: t, read: () => v.get(now() as never), write: v.set ? (to: never) => v.set!(now() as never, to) : null };
  }
  /** Every value of a thing, or of a part there is one of. */
  under(path: string): Row[] { const [a, b] = path.split("."), s = this.singles.get(a!); if (s) return Object.entries(s.values).map(([n, v]) => this.row(`${a}.${n}`, v as Value<never>, null)); const t = this.one(a!, b!); return Object.entries(this.kinds.get(a!)!.values).map(([n, v]) => this.row(`${a}.${b}.${n}`, v, t)); }
  /** Paths to look through: those of each part there is one of, and of the things that have short names. Kinds with many say `lamps.*.lit`. */
  *paths(): Iterable<string> { for (const [n, s] of this.singles) for (const v of Object.keys(s.values)) yield `${n}.${v}`; for (const [n, k] of this.kinds) { const who = Object.keys(k.names ?? {}); for (const w of who) if (k.names![w]!()) for (const v of Object.keys(k.values)) yield `${n}.${w}.${v}`; for (const v of Object.keys(k.values)) yield `${n}.*.${v}`; } }
  about(path: string): Shape | null { const [a, b, c] = path.split("."); return (this.singles.get(a!)?.values[b!] ?? this.kinds.get(a!)?.values[c ?? ""] ?? null) as Shape | null; }
  /** Rows that a few words would mean, best first. */
  search(words: string, most = 40): { path: string; about: string; set: boolean; what: "value" | "action" | "event" }[] {
    const w = words.toLowerCase().split(/[\s.]+/).filter(Boolean), out: { path: string; about: string; set: boolean; what: "value" | "action" | "event"; n: number }[] = [], weigh = (path: string, about: string): number => { const p = path.toLowerCase(), a = about.toLowerCase(); let n = 0; for (const x of w) { if (p.split(".").includes(x)) n += 5; else if (p.split(".").some((q) => q.startsWith(x))) n += 3; else if (p.includes(x)) n += 2; else if (a.includes(x)) n += 1; else return 0; } return n + (p.includes("*") ? 0 : 0.5); };
    const put = (path: string, about: string, set: boolean, what: "value" | "action" | "event"): void => { const n = weigh(path, about); if (n) out.push({ path, about, set, what, n }); };
    for (const p of this.paths()) { const s = this.about(p)! as Value<never>; put(p, s.about, Boolean(s.set), "value"); } for (const [n, s] of this.singles) { for (const [d, x] of Object.entries(s.does ?? {})) put(`${n}.${d}`, x.about, false, "action"); for (const [e, x] of Object.entries(s.events ?? {})) put(`${n}.${e}`, x.about, false, "event"); } for (const [n, k] of this.kinds) { for (const [d, x] of Object.entries(k.does ?? {})) put(`${n}.*.${d}`, x.about, false, "action"); for (const [e, x] of Object.entries(k.events ?? {})) put(`${n}.${e}`, x.about, false, "event"); }
    return out.sort((a, b) => b.n - a.n || a.path.length - b.path.length).slice(0, most).map(({ path, about, set, what }) => ({ path, about, set, what }));
  }

  // Changing. What a value was is kept until it is put back, and a frozen one is written again after every step.
  readonly changed = new Map<string, { was: unknown }>(); readonly frozen = new Map<string, { row: Row; to: unknown }>();
  /** Makes what somebody typed into what the value takes, or says why not. */
  check(shape: Shape, to: unknown, what: string): unknown {
    const no = (says: string, n: string[] = []): never => { throw new LabError("wrong_value", `${what} ${says}`, n); };
    switch (shape.t) {
      case "number": { const n = typeof to === "string" && to.trim() !== "" ? Number(to) : to; if (typeof n !== "number" || !Number.isFinite(n)) return no("takes a number"); if ((shape.min !== undefined && n < shape.min) || (shape.max !== undefined && n > shape.max)) throw new LabError("out_of_range", `${what} takes ${shape.min ?? "any"} to ${shape.max ?? "any"}`); return n; }
      case "flag": return typeof to === "boolean" ? to : to === "true" || to === "on" || to === "yes" ? true : to === "false" || to === "off" || to === "no" ? false : no("takes true or false");
      case "word": return typeof to === "string" ? to : String(to);
      case "oneOf": { const c = typeof shape.of === "function" ? shape.of() : (shape.of ?? []); return c.includes(to as string) || !c.length ? to : no(`takes one of ${c.slice(0, 12).join(", ")}`, near(String(to), c)); }
      case "place": { if (typeof to === "string" && /^[a-z]\w*(\.[\w~]+)?$/i.test(to)) { const at = to === "camera" ? this.find("camera.at").read() : to.includes(".") ? this.placeOf(this.one(to.split(".")[0]!, to.split(".")[1]!)) : null; if (!at) return no("takes a place: x,y,z, a thing such as people.her, or camera"); return { ...(at as object) }; } const p = typeof to === "string" ? to.split(",").map(Number) : Array.isArray(to) ? to : to && typeof to === "object" ? [(to as { x: number }).x, (to as { y: number }).y, (to as { z: number }).z] : []; return p.length === 3 && p.every((n) => Number.isFinite(n)) ? { x: p[0], y: p[1], z: p[2] } : no("takes a place: x,y,z"); }
      case "places": { const l = typeof to === "string" ? to.trim().split(/\s+/) : to; return Array.isArray(l) && l.length ? l.map((p) => this.check({ t: "place", about: "" }, p, what)) : no("takes places: x,y,z x,y,z"); }
      case "thing": { if (typeof to === "string") { const [k, n] = to.split("."); return n ? this.one(k!, n) : no("takes a thing, such as people.her"); } return to && typeof to === "object" ? to : no("takes a thing"); }
      default: return to;
    }
  }
  set(path: string, to: unknown, keep = true): { was: unknown; now: unknown } { const r = this.find(path); if (!r.write) throw new LabError("read_only", `${path} can only be read`); const x = this.check(r.shape, to, path), was = r.read(); if (keep && !this.changed.has(path)) this.changed.set(path, { was }); r.write(x as never); const f = this.frozen.get(path); if (f) f.to = x; return { was, now: r.read() }; }
  reset(path?: string): string[] { const list = path ? [path] : [...this.changed.keys()]; for (const p of list) { const c = this.changed.get(p); if (!c) { if (path && !this.frozen.has(p)) throw new LabError("not_changed", `${p} hasn't been changed`); } else { try { this.find(p).write?.(c.was as never); } catch { /* It has gone meanwhile, and its change with it. */ } this.changed.delete(p); } this.frozen.delete(p); } return list; }
  freeze(path: string, to?: unknown): unknown { const r = this.find(path); if (!r.write) throw new LabError("read_only", `${path} can only be read`); if (to !== undefined) this.set(path, to); const now = r.read(); if (!this.changed.has(path)) this.changed.set(path, { was: now }); this.frozen.set(path, { row: r, to: now }); return now; }
  thaw(path: string): void { this.frozen.delete(path); }
  /** After each step. */ hold(): void { if (this.frozen.size) for (const [p, f] of this.frozen) try { f.row.write!(f.to as never); } catch { this.frozen.delete(p); } }

  // Doing.
  /** What an action needs, from a path such as `lifts.main.press` or `sky.clear`. */
  action(path: string): { act: Act<never>; of: object | null } { const [a, b, c] = path.split("."), s = this.singles.get(a!); if (s) { const x = s.does?.[b ?? ""]; if (x) return { act: x as Act<never>, of: null }; throw new LabError("unknown_action", `there is no action called ${path}`, near(b ?? "", Object.keys(s.does ?? {})).map((n) => `${a}.${n}`)); } const k = this.kinds.get(a!); if (!k) throw new LabError("unknown_action", `there is no action called ${path}`, near(a!, [...this.kinds.keys(), ...this.singles.keys()])); const t = this.one(a!, b ?? ""), x = k.does?.[c ?? ""]; if (!x) throw new LabError("unknown_action", `there is no action called ${path}`, near(c ?? "", Object.keys(k.does ?? {})).map((n) => `${a}.${b}.${n}`)); return { act: x, of: t }; }
  /** Does it, once what it takes has been looked at. */
  do(path: string, how: Record<string, unknown> = {}): unknown { const { act, of } = this.action(path), fit = this.fit(act, how, path); this.told?.(path, how); return act.run(of as never, fit as never); }
  /** Told of everything that is done by name, by whoever. */ told: ((path: string, how: unknown) => void) | null = null;
  fit(a: { takes: Record<string, Shape> }, how: Record<string, unknown>, path: string): Record<string, unknown> { const o: Record<string, unknown> = {}; for (const [n, s] of Object.entries(a.takes)) { if (how[n] === undefined) { if (!s.opt) throw new LabError("missing", `${path} needs ${n}: ${s.about}`, Object.keys(a.takes)); continue; } o[n] = this.check(s, how[n], `${path} ${n}`); } for (const n of Object.keys(how)) if (!a.takes[n]) throw new LabError("unknown_word", `${path} doesn't take ${n}`, near(n, Object.keys(a.takes))); return o; }

  // Hearing.
  private readonly ears = new Set<(h: Happening) => void>(); /** Whether anybody listens: ask before working out what to say. */ get heard(): boolean { return this.ears.size > 0; }
  hear(f: (h: Happening) => void): () => void { this.ears.add(f); return () => void this.ears.delete(f); }
  emit(kind: string, event: string, who: object | null, data: Record<string, unknown> = {}): void { if (!this.ears.size) return; if (who) this.kindOf_.set(who, kind); const h: Happening = { name: `${kind}.${event}`, kind, event, who, data }; for (const f of [...this.ears]) f(h); }
  eventsOf(kind: string): Record<string, Event_> { return this.kinds.get(kind)?.events ?? this.singles.get(kind)?.events ?? {}; }
  /** Every thing of a kind with some of its values: a table. */
  table(kind: string, o: { columns?: readonly string[] | undefined; sort?: string | undefined; most?: number | undefined; where?: ((t: object) => boolean) | undefined } = {}): { columns: string[]; rows: Record<string, unknown>[]; of: number } {
    const k = this.kinds.get(kind)!, all = this.all(kind).filter((t) => !o.where || o.where(t)), columns = [...(o.columns?.length ? o.columns : (k.shows ?? Object.keys(k.values)))].filter((c) => c !== "name" || k.values.name); for (const c of columns) if (!k.values[c]) throw new LabError("unknown_path", `${kind} has no ${c}`, near(c, Object.keys(k.values)));
    let list = all; if (o.sort) { const down = o.sort.startsWith("-"), c = o.sort.replace(/^[-+]/, ""), v = k.values[c]; if (!v) throw new LabError("unknown_path", `${kind} has no ${c}`, near(c, Object.keys(k.values))); const by = new Map(all.map((t) => [t, v.get(t as never) as number])); list = [...all].sort((a, b) => { const x = by.get(a)!, y = by.get(b)!; return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1); }); }
    return { columns, of: all.length, rows: list.slice(0, o.most ?? 1e9).map((t) => ({ name: this.nameOf(kind, t), ...Object.fromEntries(columns.map((c) => [c, this.said(k.values[c]!.get(t as never))])) })) };
  }
  /** A value as it is written down: a thing becomes its name, a long number loses what nobody reads. */
  said(x: unknown, deep = 0): unknown { if (typeof x === "number") return Number.isFinite(x) ? Math.round(x * 1e4) / 1e4 : String(x); if (x === null || typeof x !== "object") return x === undefined ? null : x; const kind = this.kindOf_.get(x); if (kind) return `${kind}.${this.nameOf(kind, x)}`; if (deep > 5) return "…"; if (Array.isArray(x) || ArrayBuffer.isView(x)) return Array.from(x as ArrayLike<unknown>, (v) => this.said(v, deep + 1)); if (x instanceof Map) return Object.fromEntries([...x].map(([k, v]) => [String(k), this.said(v, deep + 1)])); return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, this.said(v, deep + 1)])); }
  get size(): number { let n = 0; for (const s of this.singles.values()) n += Object.keys(s.values).length; for (const k of this.kinds.values()) n += Object.keys(k.values).length; return n; }
  static readonly none = NOTHING;
}
