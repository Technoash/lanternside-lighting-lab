// The controllers that are plugged in, as the browser tells of them, made into one: which buttons have just gone down or come up on
// the one in the player's hands. What they mean is not known here: that is input.ts.
/** Buttons by the standard mapping. */ export const BUTTONS = ["a", "b", "x", "y", "lb", "rb", "lt", "rt", "view", "menu", "ls", "rs", "up", "down", "left", "right"] as const;
export type PadButton = (typeof BUTTONS)[number];
/** A trigger is a button from here, and until it is back here: a finger resting near the middle does not press it over and over. */ const ON = 0.5, OFF = 0.4;
export interface Look { /** Gone down since the last look, and come up. */ fresh: PadButton[]; up: PadButton[]; /** Another controller than before, or none any more. */ swapped: boolean; lost: boolean }
const isDown = (p: Gamepad, k: number, was: boolean): boolean => { const b = p.buttons[k]; return Boolean(b && (b.value > (was ? OFF : ON) || (b.pressed && (k < 6 || k > 7)))); };
export class Pads {
  /** The one in use, and where it stands in the browser's list. */ now: Gamepad | null = null; at = -1; /** What is down on it. */ readonly down = new Set<PadButton>();
  /** One that a script works as if it were plugged in, or none. */ made: Gamepad | null = null;
  /** What is down on each of them, so that one lying about with something on a button never takes over. */ private readonly each = new Map<number, Set<PadButton>>(); private readonly odd = new Set<string>();
  constructor(/** One has been picked up, or can't be read. */ private readonly say: (t: string) => void) {}
  private list(): Gamepad[] { const l = [...(navigator.getGamepads?.() ?? []), this.made].filter((p): p is Gamepad => Boolean(p?.connected)); for (const p of l) if (p.mapping !== "standard" && !this.odd.has(p.id)) { this.odd.add(p.id); this.say("This controller's layout isn't one the browser knows."); } return l.filter((p) => p.mapping === "standard"); }
  look(): Look {
    const l = this.list(), had = this.at, moved = new Map<number, { fresh: PadButton[]; up: PadButton[]; first: boolean }>();
    for (const p of l) {
      let was = this.each.get(p.index); const first = !was; if (!was) this.each.set(p.index, (was = new Set())); const fresh: PadButton[] = [], up: PadButton[] = [];
      BUTTONS.forEach((b, k) => { const is = isDown(p, k, was!.has(b)); if (is === was!.has(b)) return; if (is) { was!.add(b); /* A browser tells of a controller once something on it is pressed: that press only wakes it. */ if (!first) fresh.push(b); } else { was!.delete(b); up.push(b); } }); moved.set(p.index, { fresh, up, first });
    }
    for (const k of [...this.each.keys()]) if (!moved.has(k)) this.each.delete(k);
    /* The one in use stays, until something is pressed on another and nothing on it. */ let p = l.find((x) => x.index === had) ?? null; if (!p || !moved.get(p.index)!.fresh.length) p = l.find((x) => x !== p && moved.get(x.index)!.fresh.length) ?? p ?? l.find((x) => this.each.get(x.index)!.size) ?? l[0] ?? null;
    this.now = p; this.at = p?.index ?? -1; const was = new Set(this.down); this.down.clear(); if (!p) return { fresh: [], up: [...was], swapped: false, lost: had >= 0 };
    const m = moved.get(p.index)!, swapped = p.index !== had || m.first; for (const b of this.each.get(p.index)!) this.down.add(b); if (had < 0) this.say("Controller ready.");
    /* The same controller is at times told of twice: what is held on both goes on being held. */ return { fresh: m.fresh, up: swapped ? [...was].filter((b) => !this.down.has(b)) : m.up, swapped, lost: false };
  }
}
