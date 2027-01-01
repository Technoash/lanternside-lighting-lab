// The general tools every script has. What the game itself offers is in lab.d.ts, which the running game writes.
declare module "lab" {
  /** x, y and z in metres. y is up. */
  export interface Point { x: number; y: number; z: number }
  export type Json = string | number | boolean | null | readonly Json[] | { readonly [name: string]: Json };
  /** A place. Short, so that a list of places stays on one line. */
  export function at(x: number, y: number, z: number): Point;
  /** Anything in the game: a person, a lift, a lamp, a chair, a button of the panel. */
  export interface Thing {
    readonly kind: keyof Kinds;
    readonly name: string;
    /** Where it is. */
    readonly at: Point;
    /** What it touches now, or only one other thing or kind. */
    touching(other?: Thing | keyof Kinds): Touch[];
    /** Take away something this script made. */
    remove(): void;
    /** All its values at once, for a log. */
    values(): { [name: string]: Json };
  }
  export interface Hears<T, V> {
    /** Each time it happens, until the script ends. */
    on<E extends keyof V>(event: E, then: (e: V[E], who: T) => unknown): void;
    /** Wait for it once. Fails after 60 seconds of game time, or `within`. */
    next<E extends keyof V>(event: E, how?: { within?: number }): Promise<V[E]>;
  }
  export interface Touch {
    /** The other thing. */
    other: Thing;
    /** What it is made of there. */
    material: string;
    at: Point;
    /** How hard, in metres a second. */
    speed: number;
    /** `under` is what it stands on. */
    side: "under" | "side" | "over";
  }
  /** Something that went through a shape. */
  export interface Crossing { who: Thing; /** 1 or -1: which way through. */ way: number; at: Point; /** In metres a second. */ speed: number }
  export interface Many<T extends Thing, V, M = never> extends Hears<T, V> {
    /** Every one that fits. */
    all(fits?: (t: T) => boolean): T[];
    /** Those within so many metres, nearest first. */
    near(what: Thing | Point, metres: number): T[];
    /** One by its name. Fails if there is none. */
    named(name: string): T;
    /** Make one. It goes when the script ends. */
    make(how: M): T;
  }
  /** A group of buttons in the lab's panel. */
  export interface Control<C extends string> extends Thing {
    /** Press one as a person would. */
    press(how: { choice: C }): Promise<void>;
    /** The choice that is lit. */
    readonly shows: string;
    /** Put other words on a button. They go back when the script ends. */
    label(choice: C, to: string): void;
    /** Hide a button until the script ends. */
    hide(choice: C): void;
    /** Show a button on another page until the script ends. */
    move(choice: C, page: "Move" | "Places" | "Sky" | "People" | "Picture" | "Speed"): void;
  }
  export interface Slider extends Thing { readonly shows: string; press(how: { choice: string }): Promise<void> }
  /** x and y from -1 to 1. Right and up are more. */
  export interface Stick { set(x: number, y: number): void; moveTo(to: readonly [x: number, y: number], how: { over: number }): Promise<void> }
  export interface Button { down: boolean; /** Hold it for so many seconds. The shortest is one step. */ hold(seconds: number): Promise<void> }
  /** A controller. What is held goes up again when the function that pressed it ends. */
  export interface Pad {
    readonly leftStick: Stick; readonly rightStick: Stick;
    /** 0 to 1. */ leftTrigger: number;
    /** 0 to 1. */ rightTrigger: number;
    readonly a: Button; readonly b: Button; readonly x: Button; readonly y: Button;
    readonly lb: Button; readonly rb: Button; readonly ls: Button; readonly rs: Button;
    readonly view: Button; readonly menu: Button;
    readonly up: Button; readonly down: Button; readonly left: Button; readonly right: Button;
  }
  export interface Lab {
    // Ask the world
    /** The first thing on a line from one place to another. */
    ray(from: Point, to: Point): { at: Point; material: string; distance: number } | null;
    /** A way on foot from one place to another, stairs and doorways included: its corners. Null if there is none. */
    route(from: Thing | Point, to: Thing | Point): Point[] | null;
    /** Everything within so many metres, nearest first. */
    near(what: Thing | Point, metres: number): Thing[];
    /** Any value by its path, such as "sky.hour". For names worked out as the script runs. */
    get(path: string): Json;
    set(path: string, to: Json): void;
    /** Do anything a thing can, by its path, such as "world.go". */
    act(path: string, how?: { readonly [name: string]: Json | Thing }): Promise<void>;
    // Listen
    /** Each time a condition turns true. It is looked at after every step. */
    when(is: () => boolean, then: () => unknown): void;
    // Time, all of it in game steps
    /** Let the world take so many steps: one if you don't say. */
    step(n?: number): Promise<void>;
    seconds(n: number): Promise<void>;
    /** Wait until it is true. Fails after 60 seconds of game time, or `within`. */
    until(is: () => boolean, how?: { within?: number }): Promise<void>;
    /** Side by side. Ends when all have. */
    together(...parts: (() => Promise<unknown>)[]): Promise<void>;
    /** Side by side. Ends when one has, and stops the rest. */
    first(...parts: (() => Promise<unknown>)[]): Promise<void>;
    // Work the controls
    /** The player's controller. */
    readonly pad: Pad;
    /** A controller of somebody's own: her and him at once. */
    padOf(who: People): Pad;
    /** Keys by the lab's own names, such as KeyW. */
    readonly keys: { press(key: string, how?: { for: number }): Promise<void>; down(key: string): void; up(key: string): void };
    /** The mouse, in screen points. */
    readonly mouse: { moveBy(x: number, y: number, how: { over: number }): Promise<void>; readonly left: Button; readonly right: Button; wheel(by: number): void };
    /** Play a recording of somebody's controls, by its name. */
    play(recording: string): Promise<void>;
    // Report
    log(...what: unknown[]): void;
    /** A picture, once the light has settled. The world holds still for it. */
    shot(name?: string, how?: { quick?: boolean }): Promise<string>;
    /** How two pictures of this run differ, from 0 to 255 a point: on the whole, at the worst point, and what share of the points differ by more than 8. */
    compare(a: string, b: string): Promise<{ mean: number; worst: number; changed: number }>;
    /** Keep these numbers after every step, for the chart and the ten second memory. */
    keep(what: () => Record<string, number | boolean>): void;
    /** Save some data with the run. */
    save(name: string, data: unknown): Promise<void>;
    /** Something was found wrong: listed in the run, and the script goes on. */
    fault(what: string, where?: Thing | Point, size?: number): void;
    fail(why: string): never;
  }
  export interface Ask<T> { readonly about: string; readonly start: T }
  export const ask: {
    number(about: string, how: { start: number; min?: number; max?: number }): Ask<number>;
    choice<const C extends string>(about: string, of: readonly C[], how?: { start?: C }): Ask<C>;
    yes(about: string, how?: { start?: boolean }): Ask<boolean>;
    text(about: string, how?: { start?: string; /** It has to be answered before the script runs. */ must?: boolean }): Ask<string>;
  };
  export interface Script<A> {
    /** What it is called in the list. */
    name: string;
    /** A sentence on what it does. */
    about?: string;
    /** The world it needs. A game started for it opens there. */
    world?: string;
    hour?: number;
    seed?: number;
    /** What it asks before it runs: fields in the menu, options on the command line. */
    asks?: A;
    /** Keep listening after `run` ends. */
    stays?: boolean;
    /** Make a film of it. */
    film?: { size?: `${number}x${number}`; fps?: 24 | 25 | 30 | 50 | 60 };
    run(lab: Lab & { readonly asked: { readonly [K in keyof A]: A[K] extends Ask<infer T> ? T : never } }): Promise<void> | void;
  }
  export function script<const A extends Record<string, Ask<any>> = {}>(s: Script<A>): Script<A>;
}
