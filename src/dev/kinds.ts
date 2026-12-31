// What a value, an action and an event are, and the types that scripts see, made from the same list. Nothing here knows of any one part of the game.
export interface Point { x: number; y: number; z: number }
type Type = "number" | "flag" | "word" | "oneOf" | "place" | "places" | "thing" | "call" | "data";
export interface Shape { t: Type; about: string; unit?: string; min?: number; max?: number; of?: readonly string[] | (() => readonly string[]); /** What kind of thing. */ kind?: string; opt?: boolean }
type How = Pick<Shape, "unit" | "min" | "max">;
/** Something of a `T` that can be read, and set if it says how. */
export interface Value<T> extends Shape { get(t: T): unknown; set?: ((t: T, to: never) => void) | undefined }
type Get<T, V> = (t: T) => V; type Set<T, V> = (t: T, to: V) => void;
const val = <T>(d: Shape, get: Get<T, unknown>, set?: Set<T, never>): Value<T> => ({ ...d, get, ...(set && { set }) });
export const num = <T>(about: string, how: How, get: Get<T, number>, set?: Set<T, number>): Value<T> => val({ t: "number", about, ...how }, get, set as never);
export const flag = <T>(about: string, get: Get<T, boolean>, set?: Set<T, boolean>): Value<T> => val({ t: "flag", about }, get, set as never);
export const word = <T>(about: string, get: Get<T, string>, set?: Set<T, string>): Value<T> => val({ t: "word", about }, get, set as never);
export const oneOf = <T>(about: string, of: Shape["of"], get: Get<T, string>, set?: Set<T, string>): Value<T> => val({ t: "oneOf", about, of: of! }, get, set as never);
export const place = <T>(about: string, get: Get<T, Point | null>, set?: Set<T, Point>): Value<T> => val({ t: "place", about }, (t) => { const p = get(t); return p && { x: p.x, y: p.y, z: p.z }; }, set as never);
/** Another thing of the list: what somebody stands on, who holds a lead. The object itself is given back. */
export const thing = <T>(about: string, kind: string | undefined, get: Get<T, object | null>): Value<T> => val({ t: "thing", about, ...(kind && { kind }) }, get);
/** Something with parts, to look at. */ export const data = <T>(about: string, get: Get<T, unknown>): Value<T> => val({ t: "data", about }, get);
/** What an action or an event takes along. */
export const takes = { num: (about: string, how: How = {}): Shape => ({ t: "number", about, ...how }), flag: (about: string): Shape => ({ t: "flag", about }), word: (about: string): Shape => ({ t: "word", about }), oneOf: (about: string, ...of: string[]): Shape => ({ t: "oneOf", about, of }), of: (about: string, of: () => readonly string[]): Shape => ({ t: "oneOf", about, of }), place: (about: string): Shape => ({ t: "place", about }), places: (about: string): Shape => ({ t: "places", about }), thing: (about: string, kind?: string): Shape => ({ t: "thing", about, ...(kind && { kind }) }), call: (about: string): Shape => ({ t: "call", about }), maybe: (s: Shape): Shape => ({ ...s, opt: true }) };
export interface Act<T> { about: string; takes: Record<string, Shape>; run(t: T, how: Record<string, never>): unknown }
export const act = <T>(about: string, takes_: Record<string, Shape>, run: (t: T, how: any) => unknown): Act<T> => ({ about, takes: takes_, run });
export interface Event_ { about: string; with: Record<string, Shape> }
/** Many things that are read alike. */
export interface Kind<T extends object = object> {
  about: string; /** All of them now. */ all(): Iterable<T>; /** What one is called; the same for as long as it is there. Letters, figures and _. */ id(t: T, i: number): string;
  /** Short names that stand for one of them, such as the one you drive. */ names?: Record<string, () => T | null>; /** Where one is, for `near` and the map. */ at?(t: T): Point | null;
  values: Record<string, Value<T>>; does?: Record<string, Act<T>>; events?: Record<string, Event_>; /** What a new one takes, if scripts may make them. */ make?: { takes: Record<string, Shape>; run(how: Record<string, never>): T; remove(t: T): void };
  /** The columns shown first in a table. */ shows?: readonly string[]; /** Too many to give each a name in the types. */ many?: boolean; /** A closer type for one of them, by its name. */ typed?: (name: string) => string | null;
}
/** A part of the game there is one of. */
export interface Single { about: string; values: Record<string, Value<void>>; does?: Record<string, Act<void>>; events?: Record<string, Event_> }

/** A name that can stand in a path and in a script without quotes. */
export const plain = (s: string): string => { const t = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9_$]+/g, "_").replace(/^_+|_+$/g, "") || "x"; return /^\d/.test(t) ? `n${t}` : t; };
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1), key = (k: string): string => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)), choices = (s: Shape): readonly string[] => (typeof s.of === "function" ? s.of() : (s.of ?? []));
const tidy = (s: string): string => s.replace(/\*\//g, "* /").replace(/\s+/g, " ");
export const saysOf = (s: Shape): string => `${s.about.replace(/\.$/, "")}${s.unit ? `, in ${s.unit}` : ""}${s.min !== undefined && s.max !== undefined ? `, ${s.min} to ${s.max}` : ""}`;
const type = (s: Shape): string => { switch (s.t) { case "number": return "number"; case "flag": return "boolean"; case "word": return "string"; case "oneOf": { const c = choices(s); return c.length ? c.map((x) => JSON.stringify(x)).join(" | ") : "string"; } case "place": return "Point"; case "places": return "readonly Point[]"; case "thing": return s.kind ? cap(s.kind) : "Thing"; case "call": return "() => unknown"; case "data": return "Json"; } };
/** Words every thing already has. A value may not take one. */ const TAKEN = new Set(["kind", "name", "touching", "on", "next", "remove", "pad", "values"]);
const fields = (o: Record<string, Shape>, pad: string): string => Object.entries(o).map(([k, s]) => `${pad}/** ${tidy(saysOf(s))}. */\n${pad}${key(k)}${s.opt ? "?" : ""}: ${type(s)};`).join("\n");
const body = (k: { values: Record<string, Value<never>>; does?: Record<string, Act<never>> }, pad: string): string => [
  ...Object.entries(k.values).map(([n, v]) => `${pad}/** ${tidy(saysOf(v))}. ${v.set ? "Can be set." : "Read only."} */\n${pad}${v.set ? "" : "readonly "}${key(n)}: ${type(v)}${v.t === "thing" ? " | null" : ""};`),
  ...Object.entries(k.does ?? {}).map(([n, a]) => { const t = Object.entries(a.takes), all = t.every(([, s]) => s.opt); return `${pad}/** ${tidy(a.about).replace(/\.$/, "")}. */\n${pad}${key(n)}(${t.length ? `how${all ? "?" : ""}: {\n${fields(a.takes, pad + "  ")}\n${pad}}` : ""}): Promise<void>;`; }),
].join("\n");
export function guard(name: string, k: { values: object; does?: object | undefined }): void { for (const n of [...Object.keys(k.values), ...Object.keys(k.does ?? {})]) if (TAKEN.has(n)) throw new Error(`${name}.${n}: every thing already has a word like that`); for (const n of Object.keys(k.does ?? {})) if (n in k.values) throw new Error(`${name}.${n} is both a value and something to do`); }
/** The whole list as TypeScript. `names`: which things of a kind to name, for the kinds that are few enough. */
export function declarations(kinds: ReadonlyMap<string, Kind<never>>, singles: ReadonlyMap<string, Single>, names: (kind: string) => string[], about = "the running game"): string {
  const ks = [...kinds], many = ([n, k]: [string, Kind<never>]): string => {
    const list = [...new Set([...Object.keys(k.names ?? {}).filter((x) => k.names![x]!()), ...(k.many ? [] : names(n))])], one = cap(n), made = k.make ? `, {\n${fields(k.make.takes, "      ")}\n    }` : "";
    return `    /** ${tidy(k.about)}. */\n    readonly ${key(n)}: Many<${one}, ${one}Events${made}>${list.length ? ` & {\n${list.map((x) => `      readonly ${key(x)}: ${k.typed?.(x) ?? one};`).join("\n")}\n    }` : ""};`;
  };
  return `// Made from ${about}. Do not edit: it is written again each time a game starts.
import type {} from "lab";
declare module "lab" {
${ks.map(([n, k]) => `  /** ${tidy(k.about)}. */
  export interface ${cap(n)} extends Thing, Hears<${cap(n)}, ${cap(n)}Events> {
    readonly kind: ${JSON.stringify(n)};
${body(k as never, "    ")}
  }
  export interface ${cap(n)}Events {
${Object.entries(k.events ?? {}).map(([e, x]) => `    /** ${tidy(x.about)}. */\n    ${key(e)}: {\n${fields(x.with, "      ")}\n    };`).join("\n")}
  }`).join("\n")}
${[...singles].filter(([, s]) => s.events).map(([n, s]) => `  export interface ${cap(n)}Events {\n${Object.entries(s.events!).map(([e, x]) => `    /** ${tidy(x.about)}. */\n    ${key(e)}: {\n${fields(x.with, "      ")}\n    };`).join("\n")}\n  }`).join("\n")}
  export interface Kinds {
${ks.map(([n]) => `    ${key(n)}: ${cap(n)};`).join("\n")}
  }
  export interface Lab {
${ks.map((x) => many(x as never)).join("\n")}
${[...singles].map(([n, s]) => `    /** ${tidy(s.about)}. */\n    readonly ${key(n)}: ${s.events ? `Hears<Lab, ${cap(n)}Events> & ` : ""}{\n${body(s as never, "      ")}\n    };`).join("\n")}
  }
}
`;
}
