// What every key, mouse button and controller button does, in every state the player can be in: the one table. The caption
// (caption.ts), the help list (help.ts) and the README take their words from here, and scripts/keys-said.mjs presses everything to see
// that nothing the game listens to is missing.
//
// To add keys: put a Mode in MODES, above any that would also be true at the time, or a line in the list of one that is there.
//   { id: "horse", name: "On the horse", on: (l) => l.horse.rider === l.who, keys: [does("KeyW", "Walk on", { hold: true }), ...HANDS, ...PAGE] }
// The first line for a key whose `when` is true is the one that counts, for the words and for what happens: `act` names what is done when
// it goes down, and main.ts has the acts. A line without one is for something held, which is read for as long as it is down.
// `words` is two to four words. `now` says it more exactly at the
// moment of pressing, or null for "Nothing here"; `then` says what came of it, once it has happened, for as long as it is on show.
import type { Arms } from "../../arms/arms.js";
import type { PlaneFlight, QuadFlight } from "../../air/index.js";
import type { Person } from "../../town/person.js";
import type { Bikes } from "../bike.js";
import type { Boats } from "../boats.js";
import type { Controls } from "../controls.js";
import type { Flying } from "../flying.js";
import type { Mounts } from "../mounts.js";
import type { PadButton } from "../pad.js";
import type { Car } from "../vehicles.js";
/** What the words are about. */
export interface Lab { controls: Controls; car: Car; /** Near enough to its doors to get in; for a camera with nobody seen, near enough to it. */ byCar: () => boolean; /** Sitting on the police motorbike, or getting on or off it. */ motor: () => boolean; /** What the lamps of the police car or motorbike under one are at, if it is one. */ patrol: () => "off" | "on" | "siren" | "quick" | null; flying: Flying; bikes: Bikes; boats: Boats; mounts: Mounts; arms: () => Arms | null; people: Person[]; /** The film crew has the camera. */ crew: () => boolean; /** Who the controller goes back to on foot. */ afoot: () => "her" | "him"; /** What E would do for the camera that walks with nobody seen, at a door or an intercom. */ reach?: () => string | null; helped: () => boolean; weather: () => string; passing: () => boolean; /** A dog or a cat within reach of whoever is played. */ pet: () => string | null; /** What came of the last hand held out, or nothing while the key is down. */ petted: () => string }
/** What can be done once. The table says which key and button does which where; main.ts does it. */
export type Act = "air" | "arms" | "ride" | "mount" | "door" | "reach" | "alight" | "swap" | "fly" | "be" | "take" | "camera" | "crew" | "behind" | "shoulder" | "siren" | "lamps" | "back" | "on" | "weather" | "time" | "pet" | "fill" | "help" | "panel";
export type PadCode = PadButton | "lstick" | "rstick";
type Say = (l: Lab, code: string) => string | null;
export interface Does { /** KeyboardEvent.code, or Mouse0, Mouse2, Wheel. */ codes: readonly string[]; pad: readonly PadCode[]; words: string; /** Shown for as long as it is down. */ hold: boolean; /** Lines that share a row are one line of the help list, under these words. */ row?: string; when?: (l: Lab) => boolean; now?: Say; then?: Say; /** A controller's button that has to be held for this: it then means only this. */ chord?: PadButton; /** What is done once when it goes down, by its name in main.ts (`input.acts`). Without one it is only held, and read for as long as it is. */ act?: Act; /** Listened for by the code, but of no use here: not in the help list. */ idle?: boolean }
export interface Mode { id: string; name: string; on: (l: Lab) => boolean; keys: Does[] }
interface More { act?: Act; pad?: string; chord?: PadButton; hold?: boolean; row?: string; when?: (l: Lab) => boolean; now?: Say; then?: Say }
const split = (s: string): string[] => s.split(" ").filter(Boolean);
/** Keys and buttons with a space between them, and what they do. */
export const does = (codes: string, words: string, more: More = {}): Does => ({ codes: split(codes), words, hold: false, ...more, pad: split(more.pad ?? "") as PadCode[] });
/** Four keys and the left stick that go one way each. */
const ways = (row: string, w: string, s: string, a: string, d: string, more: { arrows?: boolean; when?: More["when"] } = {}): Does[] => { const k = (c: string, arrow: string, words: string): Does => does(more.arrows === false ? c : `${c} ${arrow}`, words, { hold: true, row, ...(more.when && { when: more.when }) }); return [k("KeyW", "ArrowUp", w), k("KeyA", "ArrowLeft", a), k("KeyS", "ArrowDown", s), k("KeyD", "ArrowRight", d), does("", row, { pad: "lstick", hold: true, row })]; };
/** Heard by the code here, and does nothing. */ const idle = (codes: string, pad = ""): Does => ({ ...does(codes, "Nothing here", { pad, now: () => null }), idle: true });

// ---- What the lab is doing, in words ----
const who = (l: Lab): Person | undefined => l.people[l.controls.mode === "her" ? 0 : l.controls.mode === "him" ? 1 : -1], swims = (l: Lab): boolean => Boolean(who(l)?.walker.swim?.on), biking = (l: Lab): ReturnType<Bikes["of"]> => l.bikes.of(who(l)), aboard = (l: Lab): ReturnType<Boats["of"]> => l.boats.of(who(l));
const CALLED: Record<string, string> = { rifle: "Rifle", carbine: "Carbine", smg: "Submachine gun", shotgun: "Shotgun", sniper: "Sniper rifle", marksman: "Marksman's rifle", pistol: "Pistol", knife: "Knife", bat: "Bat", fists: "Fists", frag: "Frag grenade", flash: "Flash grenade", smoke: "Smoke grenade" }, called = (id: string | null | undefined): string => (id && (CALLED[id] ?? id)) || "";
const armed = (l: Lab): boolean => Boolean(l.arms()?.id), slot = (l: Lab): ReturnType<Arms["slot"]> | null => { const a = l.arms(); return a?.id ? a.slot(a.id) : null; }, blunt = (l: Lab): boolean => Boolean(slot(l)?.kit.spec.blow), full = (l: Lab): boolean => { const s = slot(l); return Boolean(s && s.mag >= s.kit.spec.mag); };
const cooking = (l: Lab): boolean => Boolean(l.arms()?.cook); /** Hands that are on something else: a weapon asked for waits for them. */ const taken = (l: Lab): boolean => { const p = who(l), a = l.arms(); return Boolean(p && a?.taken(p)); }, wait = (l: Lab): string => (swims(l) ? "once ashore" : "once off");
const locked = (): boolean => typeof document !== "undefined" && document.pointerLockElement !== null, screenful = (): boolean => typeof document !== "undefined" && Boolean(document.fullscreenElement);
const picked = (l: Lab, code: string): string | null => { const a = l.arms(), id = a?.order[(Number(code.slice(5)) + 9) % 10]; if (!a || !id) return null; return taken(l) ? `${called(id)}, ${wait(l)}` : id === a.id ? "Put it away" : called(id); };
/** The weapon on its way into the hands. */ const coming: Say = (l) => { const a = l.arms() as unknown as { next: string | null; id: string | null; later: string | null }, n = taken(l) ? a.later : a.next === "none" ? a.id : (a.next ?? a.id); return n ? `${called(n)}${taken(l) ? `, ${wait(l)}` : ""}` : null; };
const plane = (l: Lab): PlaneFlight | null => { const f = l.flying.now?.flight; return f?.type === "plane" ? (f as PlaneFlight) : null; }, quad = (l: Lab): QuadFlight | null => { const f = l.flying.now?.flight; return f?.type === "quad" ? (f as QuadFlight) : null; }, pct = (x: number): string => `${Math.round(x * 100)}%`;
const lever: Say = (l) => { const p = plane(l); return p ? (p.reverse ? "Reverse thrust" : p.lever > 1.02 ? "Burner lit" : `Throttle ${pct(p.lever)}`) : null; }, power: Say = (l) => { const f = l.flying.now?.flight; return f ? `Power ${pct(f.now.power)}` : null; };
const flaps: Say = (l, code) => { const p = plane(l); return p ? (!p.stage && (code === "KeyX" || code === "down") ? /* Full help has pulled them in again. */ "Too fast for flaps" : p.stage ? `Flaps ${p.stage} of ${p.spec.stages.length - 1}` : "Flaps up") : null; };
const wheels: Say = (l) => { const p = plane(l); return !p ? null : !p.spec.retracts ? "Its wheels stay down" : p.now.ground ? (p.gearDown ? "Wheels stay down" : "Wheels up after take-off") : p.gearDown ? (p.gear > 0.99 ? "Wheels down" : "Wheels coming down") : p.gear < 0.01 ? "Wheels up" : "Wheels going up"; };
const HELP = { some: "Help: light", full: "Help: full", none: "Help: none" } as const, LOOK = { chase: "From behind", cockpit: "From the cockpit", wing: "By the wing", tower: "From the ground", pass: "Going by" } as const;

// ---- Lists that several states share ----
/** Everywhere, last. */
export const PAGE: Does[] = [
  does("KeyC", "Film crew", { act: "crew", then: (l) => { const m = l.controls.mode, on = l.crew(); return m === "air" || m === "fly" || m === "walk" ? (on ? "Film crew, later on" : "No film crew") : on ? "Film crew films you" : "Camera is yours"; } }),
  does("KeyF", "Fill the screen", { act: "fill", now: () => (screenful() ? "Leave full screen" : "Fill the screen") }), does("KeyH", "Show the keys", { act: "help", now: (l) => (l.helped() ? "Hide the keys" : "Show the keys") }), does("", "Open or close the panel", { pad: "menu", act: "panel", now: () => "Open the panel" }),
];
/** A controller's way about the town. */
const TOWN: Does[] = [
  does("", "Earlier in the day", { pad: "lb", hold: true, row: "Move the sun", when: (l) => !who(l) }), does("", "Later in the day", { pad: "rb", hold: true, row: "Move the sun", when: (l) => !who(l) }),
  does("", "Last place", { act: "back", pad: "left", row: "Another place" }), does("", "Next place", { act: "on", pad: "right", row: "Another place" }), does("", "Change the weather", { act: "weather", pad: "up", then: (l) => ({ dry: "Dry", light: "Light rain", heavy: "Heavy rain", wet: "Wet ground" })[l.weather()] ?? null }), does("", "Start or stop time", { act: "time", pad: "down", then: (l) => (l.passing() ? "Time passes" : "Time stands still") }),
];
/** On a controller, of use only on foot. */ const FEET = "b x rs";
/** Held down with the left stick, for what the lab has and the game has not. */ const shoulder = does("", "Other shoulder", { act: "shoulder", pad: "b", chord: "ls", then: (l) => (l.controls.follow.side > 0 ? "Over the right shoulder" : "Over the left shoulder") });
const LOOKS: Does = does("", "Look about", { pad: "rstick", hold: true });
/** A weapon, or the choice of one: for anybody on foot, afloat or in a boat. */
export const HANDS: Does[] = [
  shoulder,
  // With a grenade held back, the hands are full until it is thrown.
  does("Mouse2", "A short toss", { pad: "lt", hold: true, when: cooking }), { ...does("KeyG", "Let go to throw", { pad: "lb", hold: true, when: cooking }), idle: true }, { ...idle("Mouse0 Wheel Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 KeyR KeyQ KeyX KeyT KeyN KeyH", "rt rb x b left right"), when: cooking },
  does("Mouse0", "Fire", { pad: "rt", hold: true, when: (l) => armed(l) && !blunt(l), now: (l, c) => { const a = l.arms()!, s = slot(l)!; return c === "Mouse0" && !locked() ? "Take the mouse" : s.mag <= 0 && !s.loaded ? (s.spare > 0 ? "Empty: reloading" : "Nothing left") : "Fire"; } }),
  does("Mouse2", "Aim", { pad: "lt", hold: true, when: (l) => armed(l) && !blunt(l), }),
  does("Mouse0", "Strike", { pad: "rt", hold: true, when: blunt, now: (_, c) => (c === "Mouse0" && !locked() ? "Take the mouse" : "Strike") }), does("Mouse2", "One hard blow", { pad: "lt", when: blunt }), does("Mouse0", "Take the mouse", { when: (l) => !armed(l) && Boolean(l.arms()?.first) }),
  does("Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0", "Take up a weapon", { act: "arms", now: picked }), does("Wheel", "Next weapon", { when: armed, then: coming }), does("", "Next weapon", { act: "arms", pad: "rb", then: coming }),
  does("KeyR", "Reload", { act: "arms", pad: "x", when: (l) => armed(l) && !blunt(l), now: (l) => { const s = slot(l)!; return full(l) ? "It is full" : s.spare <= 0 ? "Nothing left to load" : "Reload"; } }),
  does("KeyQ", "Strike", { act: "arms", pad: "b", when: armed, now: (l) => (blunt(l) ? "One hard blow" : "Strike with it") }), does("KeyQ", "Fists", { act: "arms", when: (l) => !armed(l), now: (l) => (taken(l) ? `Fists, ${wait(l)}` : "Fists up") }),
  does("KeyG", "Throw a grenade", { act: "arms", pad: "lb", hold: true, when: (l) => !taken(l), now: (l) => { const L = l.arms()?.lobs; return !L ? null : Object.values(L.bag).every((n) => n <= 0) ? "Nothing left to throw" : "Let go to throw"; } }),
  /* With the hands on something else it is asked all the same, so that the player is told why not. */ { ...does("KeyG", "Throw a grenade", { act: "arms", when: taken, now: () => null }), idle: true },
  does("KeyX", "Next kind of grenade", { act: "arms", then: (l) => { const a = l.arms(); return !a ? null : `${called(a.lobs.load)}, ${a.lobs.bag[a.lobs.load]} left`; } }), does("", "Next kind of grenade", { act: "arms", pad: "right", when: armed, then: (l) => { const a = l.arms(); return !a ? null : `${called(a.lobs.load)}, ${a.lobs.bag[a.lobs.load]} left`; } }),
  { ...idle("", "x"), when: blunt }, does("KeyT", "Look it over", { act: "arms", when: armed }), does("KeyN", "Check it is loaded", { act: "arms", when: armed, now: (l) => (blunt(l) ? null : "Check it is loaded") }), does("KeyH", "Put it away", { act: "arms", pad: "left", when: armed }),
  does("KeyY", "Pet or call; hold: ball", { act: "pet", now: (l) => { const k = l.pet(); return k ? `Stroke the ${k}` : "Call, or throw a ball"; }, then: (l) => { const k = l.pet(); return l.petted() || (k ? `Stroke the ${k}` : "Call, or throw a ball"); } }),
  does("KeyV", "First or third person", { act: "arms", pad: "rs", then: (l) => (l.arms()?.first ? "Through their eyes" : "From behind") }),
];
const swap = does("", "Swap people", { act: "swap", pad: "x", now: (l) => (l.controls.mode === "her" ? "Be him" : "Be her") });
/** A controller on foot, with nothing in hand. */
const LOOSE: Does[] = [swap, does("", "Fly about", { act: "fly", pad: "view" }), does("", "Look from behind", { act: "behind", pad: "b" }), does("", "Film crew", { act: "crew", pad: "lt", then: (l) => (l.crew() ? "Film crew films you" : "Camera is yours") }), LOOKS, ...TOWN];
/** For a camera with nobody seen. */ const takeCar: Does = does("", "Take the car, if near", { act: "take", pad: "y", now: (l) => (l.byCar() ? "Take the car" : "No car in reach") });
/** Get on, into or off whatever is in reach. */ const mount: Does = does("KeyE", "Get on, in or off", { act: "door", now: (l) => l.mounts.words(who(l)) ?? (l.byCar() ? "Get into the car" : null) }), padMount: Does = does("", "Get on, in or off", { act: "mount", pad: "y", now: (l) => { const k = l.pet(); return l.mounts.words(who(l), true) ?? (k ? `Stroke the ${k}` : l.byCar() ? "Get into the car" : "No car in reach"); } });
const run = (words: string): Does => does("ShiftLeft ShiftRight", words, { pad: "ls", hold: true });
const FLOWN: Does[] = [
  does("KeyV", "Next view", { act: "air", pad: "b", then: (l) => (quad(l) && l.flying.look === "cockpit" ? "Its own camera" : LOOK[l.flying.look]) }), does("KeyL", "Landing lights", { act: "air", then: (l) => `${l.flying.now?.kind === "police" ? "Searchlight" : "Landing lights"} ${l.flying.now?.shining ? "on" : "off"}` }), does("KeyT", "Hold it as it is", { act: "air", pad: "right", then: (l) => { const f = l.flying.now?.flight; return !f ? null : f.now.ground ? "Only in the air" : f.hold.height === null ? "You have it" : "Holding height and heading"; } }),
  does("KeyR", "Start again", { act: "air", pad: "view" }), does("KeyJ", "Get out", { act: "air", pad: "y" }), LOOKS, ...PAGE,
];
const assist: Does = does("KeyP", "How much help", { act: "air", pad: "rs", then: (l) => { const f = l.flying.now?.flight; return f ? HELP[f.help] : null; } });
const wings: Does[] = [
  does("KeyW", "More throttle", { pad: "rt", hold: true, row: "Throttle", then: lever }), does("KeyS", "Less throttle", { pad: "lt", hold: true, row: "Throttle", then: lever }), does("KeyA ArrowLeft", "Roll left", { hold: true, row: "Roll" }), does("KeyD ArrowRight", "Roll right", { hold: true, row: "Roll" }), does("ArrowUp", "Nose down", { hold: true, row: "Dive and climb" }), does("ArrowDown", "Nose up", { hold: true, row: "Dive and climb" }), does("", "Roll, dive, climb", { pad: "lstick", hold: true }),
  does("KeyQ", "Rudder left", { pad: "lb", hold: true, row: "Rudder" }), does("KeyE", "Rudder right", { pad: "rb", hold: true, row: "Rudder" }), does("Space", "Wheel brakes", { pad: "a", hold: true, now: (l) => (plane(l)?.now.ground ? "Wheel brakes" : "Brakes, once down") }),
  does("KeyG", "Wheels", { act: "air", pad: "x", then: wheels }), does("KeyZ", "Flaps in", { act: "air", pad: "up", row: "Flaps in, out", then: flaps }), does("KeyX", "Flaps out", { act: "air", pad: "down", row: "Flaps in, out", then: flaps }), does("KeyB", "Airbrakes", { act: "air", pad: "left", then: (l) => { const p = plane(l); return !p ? null : !(p.spec.brakeDrag > 0) ? "It has no airbrakes" : p.airbrake ? "Airbrakes out" : "Airbrakes in"; } }), assist, idle("KeyN", "ls"), ...FLOWN,
];
const flies = (kind: string) => (l: Lab): boolean => l.controls.mode === "air" && l.flying.now?.kind === kind;
const onBoat = (kind: string) => (l: Lab): boolean => { const m = aboard(l); return Boolean(m && m.c.seat === 0 && m.b.craft.kind === kind); };
const helm = (motor: boolean): Does[] => [
  does("KeyW ArrowUp", motor ? "Throttle" : "Paddle", { pad: "rt", hold: true, row: motor ? "Ahead, astern" : "Paddle, back water" }), does("KeyS ArrowDown", motor ? "Slow, then astern" : "Back water", { pad: "lt", hold: true, row: motor ? "Ahead, astern" : "Paddle, back water" }), does("KeyA ArrowLeft", "Steer left", { hold: true, row: "Steer" }), does("KeyD ArrowRight", "Steer right", { hold: true, row: "Steer" }), does("", "Steer", { pad: "lstick", hold: true, row: "Steer" }),
  run(motor ? "All it has" : "Paddle harder"), mount, padMount, idle("Space", "a x"), LOOKS, ...HANDS, ...LOOSE, ...PAGE,
];

const beacon: Say = (l) => ({ off: "Lamps off", on: "Lamps on", siren: "Siren on", quick: "Quick siren" })[l.patrol() ?? "off"];
/** Any car. */ const DRIVEN: Does[] = [
    does("KeyW ArrowUp", "Accelerate", { pad: "rt", hold: true, row: "Go, brake, reverse" }), does("KeyS ArrowDown", "Brake, then reverse", { pad: "lt", hold: true, row: "Go, brake, reverse", now: (l) => (l.car.speed > 0.5 ? "Brake" : "Reverse") }), does("KeyA ArrowLeft", "Steer left", { hold: true, row: "Steer" }), does("KeyD ArrowRight", "Steer right", { hold: true, row: "Steer" }), does("", "Steer", { pad: "lstick", hold: true, row: "Steer" }), does("Space", "Brakes", { pad: "a", hold: true }), does("KeyE", "Get out", { act: "alight", pad: "y", now: (l) => (l.controls.mode === "drive" && Math.abs(l.car.speed) > 15 / 3.6 ? "Brake, then get out" : "Get out") }), does("KeyR", "Look behind", { pad: "b", hold: true }), does("", "Fly about", { act: "fly", pad: "view", chord: "ls" }), does("", "Change the camera", { act: "camera", pad: "view", then: (l) => (l.crew() ? "Film crew" : "From behind") }), does("", "Hold, and View: fly about", { pad: "ls", hold: true }), idle("", "x rs"), LOOKS, ...TOWN, ...PAGE];

/** Every state there is, the first that is true being the one that counts. */
export const MODES: Mode[] = [
  { id: "acro", name: "Drone, acrobatic", on: (l) => l.controls.mode === "air" && Boolean(quad(l)?.acro), keys: [
    does("KeyW Space", "More power", { hold: true, row: "Motors", then: power }), does("KeyS", "Less power", { hold: true, row: "Motors", then: power }), does("KeyA KeyQ", "Turn left", { hold: true, row: "Turn" }), does("KeyD KeyE", "Turn right", { hold: true, row: "Turn" }), does("", "Motors, and turn", { pad: "lstick", hold: true }), does("ArrowUp", "Tip forward", { hold: true, row: "Tip and roll" }), does("ArrowDown", "Tip back", { hold: true, row: "Tip and roll" }), does("ArrowLeft", "Roll left", { hold: true, row: "Tip and roll" }), does("ArrowRight", "Roll right", { hold: true, row: "Tip and roll" }), does("", "Tip and roll", { pad: "rstick", hold: true }),
    does("KeyN KeyP", "Steady again", { act: "air", pad: "x rs", then: (l) => (quad(l)?.acro ? "Acrobatic: nothing held" : "Steady: it holds itself") }), idle("KeyG KeyZ KeyX KeyB", "a lb rb lt rt up down left ls"), ...FLOWN] },
  { id: "drone", name: "Drone", on: flies("drone"), keys: [
    ...ways("Go where you look", "Forward", "Back", "Left", "Right", { arrows: false }), does("ArrowLeft", "Look left", { hold: true, row: "Look about" }), does("ArrowRight", "Look right", { hold: true, row: "Look about" }), does("ArrowUp", "Look up", { hold: true, row: "Look about" }), does("ArrowDown", "Look down", { hold: true, row: "Look about" }), does("Space KeyE", "Up", { pad: "rt", hold: true, row: "Up, down" }), does("KeyQ", "Down", { pad: "lt", hold: true, row: "Up, down" }), run("Faster"),
    does("KeyN KeyP", "Acrobatic, for flips", { act: "air", pad: "x rs", then: (l) => (quad(l)?.acro ? "Acrobatic: nothing held" : "Steady: it holds itself") }), idle("KeyG KeyZ KeyX KeyB", "a lb rb up down left"), ...FLOWN] },
  { id: "heli", name: "Helicopter", on: (l) => flies("heli")(l) || flies("police")(l), keys: [
    does("KeyW", "Up", { pad: "rt", hold: true, row: "Up, down", then: power }), does("KeyS", "Down", { pad: "lt", hold: true, row: "Up, down", then: power }), does("KeyA KeyQ", "Turn left", { pad: "lb", hold: true, row: "Turn" }), does("KeyD KeyE", "Turn right", { pad: "rb", hold: true, row: "Turn" }), does("ArrowUp", "Tip forward", { hold: true, row: "Tip and roll" }), does("ArrowDown", "Tip back", { hold: true, row: "Tip and roll" }), does("ArrowLeft", "Roll left", { hold: true, row: "Tip and roll" }), does("ArrowRight", "Roll right", { hold: true, row: "Tip and roll" }), does("", "Tip and roll", { pad: "lstick", hold: true }),
    assist, idle("Space KeyG KeyZ KeyX KeyB KeyN", "a x up down left ls"), ...FLOWN] },
  ...([["jet", "Military jet"], ["airliner", "Airliner"], ["freighter", "Freighter"], ["light", "Light plane"]] as const).map(([id, name]): Mode => ({ id, name, on: flies(id), keys: wings })),
  { id: "patrol", name: "Police car", on: (l) => l.controls.mode === "drive" && l.patrol() !== null, keys: [does("KeyL", "Lamps", { act: "lamps", then: beacon }), does("KeyH", "Siren", { act: "lamps", then: beacon }), does("", "Lamps, then siren", { act: "siren", pad: "x", then: beacon }), ...DRIVEN] },
  { id: "car", name: "Car", on: (l) => l.controls.mode === "drive", keys: DRIVEN },
  { id: "camera", name: "Flying about", on: (l) => l.controls.mode === "fly", keys: [
    ...ways("Fly", "Forward", "Back", "Left", "Right"), does("KeyE Space", "Up", { pad: "rt", hold: true, row: "Up, down" }), does("KeyQ", "Down", { pad: "lt", hold: true, row: "Up, down" }), run("Faster"), does("", "Be her or him", { act: "be", pad: "view", now: (l) => (l.afoot() === "her" ? "Be her" : "Be him") }), takeCar, idle("", `${FEET} a`), LOOKS, ...TOWN, ...PAGE] },
  { id: "walk", name: "Walking, nobody seen", on: (l) => l.controls.mode === "walk", keys: [...ways("Walk", "Forward", "Back", "Left", "Right"), run("Run"), does("KeyE", "Open, ring, press", { act: "reach", now: (l) => l.reach?.() ?? null }), does("", "Fly about", { act: "fly", pad: "view" }), takeCar, idle("", `${FEET} a lt rt`), LOOKS, ...TOWN, ...PAGE] },
  { id: "motor", name: "Police motorbike", on: (l) => Boolean(who(l)) && l.motor(), keys: [
    does("KeyW ArrowUp", "Throttle", { pad: "rt", hold: true, row: "Throttle, brake" }), does("KeyS ArrowDown", "Brake, then walk back", { pad: "lt", hold: true, row: "Throttle, brake" }), does("KeyA ArrowLeft", "Lean left", { hold: true, row: "Lean" }), does("KeyD ArrowRight", "Lean right", { hold: true, row: "Lean" }), does("", "Lean", { pad: "lstick", hold: true, row: "Lean" }), does("Space", "Brake hard", { pad: "a", hold: true }), run("All it has"), does("KeyB", "Lamps, then siren", { act: "ride", pad: "b", then: beacon }), mount, padMount, LOOKS, swap, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "bike", name: "On the bicycle", on: (l) => Boolean(biking(l)?.ride.riding), keys: [
    does("KeyW ArrowUp", "Pedal", { pad: "rt", hold: true, row: "Pedal, brake" }), does("KeyS ArrowDown", "Brake", { pad: "lt", hold: true, row: "Pedal, brake" }), does("KeyA ArrowLeft", "Steer left", { hold: true, row: "Steer" }), does("KeyD ArrowRight", "Steer right", { hold: true, row: "Steer" }), does("", "Steer", { pad: "lstick", hold: true, row: "Steer" }), does("Space", "Brake hard", { pad: "a", hold: true }), run("Stand on the pedals"), does("KeyB", "Ring the bell", { act: "ride", pad: "b" }), mount, padMount, LOOKS, swap, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "wheel", name: "Wheeling the bicycle", on: (l) => Boolean(biking(l)), keys: [...ways("Wheel it along", "Wheel it on", "Wheel it back", "Turn left", "Turn right"), does("Space", "Get back on", { pad: "a" }), mount, padMount, idle("ShiftLeft ShiftRight KeyB", "b lt ls"), LOOKS, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "launch", name: "Motorboat", on: onBoat("launch"), keys: helm(true) }, { id: "ski", name: "Jet ski", on: onBoat("ski"), keys: helm(true) }, { id: "canoe", name: "Canoe", on: onBoat("canoe"), keys: helm(false) },
  { id: "passenger", name: "In a boat", on: (l) => aboard(l) !== null, keys: [mount, padMount, idle("KeyW KeyA KeyS KeyD ArrowUp ArrowLeft ArrowDown ArrowRight ShiftLeft ShiftRight Space", "a x lt lstick ls"), LOOKS, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "swim", name: "Swimming", on: swims, keys: [...ways("Swim", "Swim on", "Swim back", "Swim left", "Swim right"), run("Swim fast"), does("Space", "Up, climb out", { pad: "a", hold: true }), does("KeyQ", "Dive", { pad: "rt", hold: true }), mount, padMount, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "armed", name: "On foot, something in hand", on: (l) => Boolean(who(l)) && armed(l), keys: [does("ShiftLeft ShiftRight", "Hold it steady", { pad: "ls", hold: true, when: (l) => { const a = l.arms()!; return !blunt(l) && (a.ask.aim || a.pad.aim); } }), ...ways("Walk", "Walk on", "Walk back", "Walk left", "Walk right"), run("Run"), does("Space", "Jump, vault, climb", { pad: "a" }), mount, padMount, LOOKS, ...HANDS, ...LOOSE, ...PAGE] },
  { id: "foot", name: "On foot", on: () => true, keys: [...ways("Walk", "Walk on", "Walk back", "Walk left", "Walk right"), run("Run"), does("Space", "Jump, vault, climb", { pad: "a" }), mount, padMount, ...HANDS, ...LOOSE, ...PAGE] },
];
export const modeOf = (l: Lab): Mode => MODES.find((m) => m.on(l))!;
/** The line for a key here, or nothing. Two buttons together come before what the second does by itself. */
export function lineFor(l: Lab, m: Mode, code: string, pad = false): Does | null { const fit = (d: Does): boolean => (pad ? d.pad : d.codes).includes(code as never) && (!d.when || d.when(l)); return (pad ? m.keys.find((d) => d.chord && l.controls.pad.held.has(d.chord) && fit(d)) : null) ?? m.keys.find((d) => !d.chord && fit(d)) ?? null; }

/** The panel, worked with a controller: said along its foot while it is open. */
export const MENU: Does[] = [does("", "Choose", { pad: "a" }), does("", "Back", { pad: "b menu" }), does("", "Another page", { pad: "lb rb" }), does("", "Move, or change a value", { pad: "lstick up down left right" }), does("", "Up and down the page", { pad: "rstick lt rt" })];

// ---- What is printed on them ----
const CAPS: Record<string, string> = { Space: "Space", ShiftLeft: "Shift", ShiftRight: "Shift", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", Mouse0: "Left mouse", Mouse2: "Right mouse", Wheel: "Wheel" };
export const capOf = (code: string): string => CAPS[code] ?? code.replace(/^(Key|Digit)/, "");
const PADS: Record<PadCode, string> = { a: "A", b: "B", x: "X", y: "Y", lb: "LB", rb: "RB", lt: "LT", rt: "RT", view: "View", menu: "Menu", ls: "Click L stick", rs: "Click R stick", up: "D-pad ↑", down: "D-pad ↓", left: "D-pad ←", right: "D-pad →", lstick: "L stick", rstick: "R stick" };
export const padCap = (b: PadCode): string => PADS[b];
const ARROW = /^[←-↓]$/; export interface Row { caps: string[]; words: string }
/** The help list for a state: each key once, those that belong together in one line. */
export function rows(l: Lab, m: Mode, pad: boolean, printed: (code: string) => string = (c) => c): Row[] {
  const out = new Map<string, Row>(), had = new Set<string>(); for (const d of m.keys) { if (d.when && !d.when(l)) continue; const caps: string[] = []; for (const c of pad ? d.pad : d.codes) { const own = d.chord ? `${d.chord}+${c}` : c; if (had.has(own)) continue; had.add(own); const says = printed(c), t = pad ? (d.chord ? `${padCap(printed(d.chord) as PadCode)} + ${padCap(says as PadCode)}` : padCap(says as PadCode)) : capOf(says); if (!caps.includes(t)) caps.push(t); } if (d.idle || !caps.length) continue; const words = d.row ?? d.words, r = out.get(words); if (r) r.caps.push(...caps.filter((c) => !r.caps.includes(c))); else out.set(words, { caps, words }); }
  for (const r of out.values()) if (r.caps.length === 10 && r.caps[0] === "1") r.caps = ["1 to 9, 0"]; else r.caps.sort((a, b) => Number(ARROW.test(a)) - Number(ARROW.test(b))); return [...out.values()];
}
