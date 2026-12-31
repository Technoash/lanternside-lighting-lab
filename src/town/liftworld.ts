// Lifts as plain state: cars, doors and who has asked for what. Nothing here draws, makes a sound, reads a clock or
// throws dice: it is stepped a tick at a time and is the same wherever it is run from the same asks, so that two players
// in one car see one car. What moves a car is a leg, from where it was to the stop it goes to, and where it is at any
// moment follows from the leg alone: that, with the doors, is all a second player needs to be sent (`timetable`).
export interface LiftPlan { id: string; /** Cars that answer one another's landings. */ group?: string; stops: { y: number; /** Only with the key turned. */ key?: boolean }[]; /** Metres a second, and a second squared. */ speed: number; accel: number; /** Seconds a door takes, and stays open. */ doorTime: number; dwell: number; /** People it holds: at four fifths of that it stops for nobody new. */ persons?: number }
/**
 * Cars with one brain. "calls": each landing has a button up and a button down, for all of them. "floors": the floor is
 * chosen on the landing, which says at once which car to wait for; the cars have no floor buttons. `lobby`: the stop
 * people come in at, where cars wait in the morning.
 */
export interface GroupPlan { id: string; kind?: "calls" | "floors"; lobby?: number }
/**
 * Something asked of a lift, and by whom. "call" with a `way` is a landing's up or down button, and any car of the
 * group may answer; without one it is a landing's only button. "floor": on a landing, to be taken from `stop` to `to`.
 */
export type Ask = { lift: string; by: string } & ({ do: "call"; stop: number; way?: 1 | -1 } | { do: "go"; stop: number } | { do: "floor"; stop: number; to: number } | { do: "open" | "close" | "alarm" } | { do: "hold" | "key" | "out"; on: boolean });
export type Phase = "shut" | "opening" | "open" | "closing" | "moving";
/** From a height and a speed at one tick to standing at another height. */
export interface Leg { t0: number; y0: number; v0: number; y1: number }
export interface Car {
  readonly plan: LiftPlan; phase: Phase; /** The stop it stands at, or left last. */ stop: number; /** The stop it is going to, or -1. */ to: number; y: number; v: number; /** 0 shut, 1 open. */ door: number; way: -1 | 0 | 1; /** Ticks the doors have yet to stay open. */ wait: number; /** Ticks they have been held. */ held: number; key: boolean; /** Ticks the alarm has yet to ring. */ alarm: number;
  /** Asked for in the car, and on the landings. */ go: boolean[]; call: boolean[]; leg: Leg | null; /** Times in a row the doors met somebody. */ met: number;
  /** Landings it is sent to for somebody going up, and down. */ up: boolean[]; down: boolean[]; /** Chosen on a landing: where those waiting at each stop are going. */ pick: number[][];
  /** Out of service. */ out: boolean; /** People in it, as whoever counts them says. */ load: number; /** The way it will leave the stop it is at or stopping at: what the lamp over its door shows. */ next: -1 | 0 | 1;
  /** The lamp for this stop has been lit. */ said: boolean; /** Ticks it has stood shut with nothing asked. */ idle: number; /** On its way to wait somewhere, to nobody. */ parking: boolean;
}
/** "soon": a car is a few seconds from a landing (light the lamp over its door, `way` up or down). "park": it has come to wait. "sent": a landing was told this car. */
export interface Told { tick: number; lift: string; what: "leave" | "arrive" | "opening" | "open" | "closing" | "shut" | "again" | "no" | "alarm" | "press" | "soon" | "park" | "sent"; stop: number; by?: string; way?: number }
interface Group { plan: GroupPlan; cars: Car[]; /** Its landings' heights, lowest first, and each car's stops among them. */ ys: number[]; ix: Map<string, number[]>; /** Buttons lit, and the car each is sent. */ up: boolean[]; down: boolean[]; upTo: (Car | null)[]; downTo: (Car | null)[]; mode: "day" | "morning" | "evening" }
/** A lamp is lit this many seconds before its car; a car waits this long with nothing to do before it goes to stand somewhere better. */ const SOON = 4, PARK = 10, SOONER = 8;
/** A held door lets go by itself after this many seconds. */ const HELD = 60;
const sign = (x: number): -1 | 0 | 1 => (x > 0 ? 1 : x < 0 ? -1 : 0);

export class LiftWorld {
  tick = 0; readonly cars = new Map<string, Car>(); /** What happened, for whoever draws and sounds it: taken away by them. */ told: Told[] = []; private readonly groups = new Map<string, Group>(); private readonly of = new Map<Car, Group>();
  constructor(plans: LiftPlan[], /** Ticks a second. */ readonly rate = 30, /** Where each car starts. */ at: Record<string, number> = {}, /** Groups with a brain: a group named by cars only answers as it always did, the soonest car to a landing's one button. */ groups: GroupPlan[] = []) {
    const none = (n: number): boolean[] => new Array<boolean>(n).fill(false);
    for (const plan of plans) { const stop = at[plan.id] ?? 0, n = plan.stops.length; this.cars.set(plan.id, { plan, phase: "shut", stop, to: -1, y: plan.stops[stop]!.y, v: 0, door: 0, way: 0, wait: 0, held: 0, key: false, alarm: 0, go: none(n), call: none(n), leg: null, met: 0, up: none(n), down: none(n), pick: Array.from({ length: n }, () => []), out: false, load: 0, next: 0, said: false, idle: 0, parking: false }); }
    for (const plan of groups) { const cars = [...this.cars.values()].filter((c) => c.plan.group === plan.id), ys = [...new Set(cars.flatMap((c) => c.plan.stops.map((s) => Math.round(s.y * 20) / 20)))].sort((a, b) => a - b), n = ys.length;
      const g: Group = { plan, cars, ys, ix: new Map(cars.map((c) => [c.plan.id, c.plan.stops.map((s) => ys.indexOf(Math.round(s.y * 20) / 20))])), up: none(n), down: none(n), upTo: new Array<Car | null>(n).fill(null), downTo: new Array<Car | null>(n).fill(null), mode: "day" }; this.groups.set(plan.id, g); for (const c of cars) this.of.set(c, g); }
  }
  private say(c: Car, what: Told["what"], stop = c.stop, by?: string, way?: number): void { this.told.push({ tick: this.tick, lift: c.plan.id, what, stop, ...(by !== undefined && { by }), ...(way !== undefined && { way }) }); }
  /** How long a leg takes from its start to standing at its end. */
  static span(leg: Leg, plan: LiftPlan): number { const far = Math.abs(leg.y1 - leg.y0), a = plan.accel, v0 = leg.v0; if (far < 1e-9) return 0; const top = Math.min(plan.speed, Math.sqrt(a * far + (v0 * v0) / 2)), d1 = (top * top - v0 * v0) / (2 * a), d3 = (top * top) / (2 * a); return (top - v0) / a + Math.max(0, far - d1 - d3) / top + top / a; }
  // ---- A group's brain.
  private room(c: Car): boolean { const most = c.plan.persons ?? 0; return !most || c.load < Math.max(1, Math.floor(most * 0.8)); }
  /** A group's button at a car's stop: is it lit, that way? */
  private lit(c: Car, k: number, way: number): boolean { const g = this.of.get(c); if (!g) return false; const i = g.ix.get(c.plan.id)![k]!; return (way > 0 ? g.up : g.down)[i]!; }
  /** Is a stop one this car stops at, travelling `way`: asked for in it, a landing's one button, a landing it is sent to that way, or (`passing`) any of its group's that way while it has room. */
  private wants(c: Car, k: number, way: number, passing: boolean): boolean { return c.go[k]! || c.call[k]! || (way > 0 ? c.up[k]! : c.down[k]!) || (passing && !c.out && this.room(c) && this.lit(c, k, way)); }
  /** Put out a landing's button that way, whoever was sent to it. */
  private answer(c: Car, k: number, way: number): void {
    if (way > 0) c.up[k] = false; else c.down[k] = false; const g = this.of.get(c); if (!g) return; const i = g.ix.get(c.plan.id)![k]!, to = way > 0 ? g.upTo : g.downTo, sent = to[i]; (way > 0 ? g.up : g.down)[i] = false; to[i] = null;
    if (sent && sent !== c) { const j = g.ix.get(sent.plan.id)!.indexOf(i); if (j >= 0) { if (way > 0) sent.up[j] = false; else sent.down[j] = false; } }
  }
  /** The way a car will leave a stop it comes to: on as it was going while anything is ahead; else with whoever waits there, the ones going its way first; else back. `put`: and put their button out. */
  private leaving(c: Car, k: number, put: boolean): -1 | 0 | 1 {
    const here = c.plan.stops[k]!.y, ahead = (w: 1 | -1): boolean => c.plan.stops.some((s, j) => j !== k && (s.y - here) * w > 1e-6 && (c.go[j]! || c.call[j]! || c.up[j]! || c.down[j]!)), waits = (w: number): boolean => (w > 0 ? c.up[k]! : c.down[k]!) || (!c.out && this.room(c) && this.lit(c, k, w));
    const first: 1 | -1 = c.way === -1 ? -1 : 1, other = -first as 1 | -1, way: -1 | 0 | 1 = c.way !== 0 && ahead(first) ? first : waits(first) ? first : waits(other) ? other : ahead(first) ? first : ahead(other) ? other : 0;
    if (put && way) { if (waits(way)) this.answer(c, k, way); /* Those who chose their floor here and go that way are now its own to carry. */ c.pick[k] = c.pick[k]!.filter((to) => { if ((c.plan.stops[to]!.y - here) * way <= 0) return true; c.go[to] = true; return false; }); }
    return way;
  }
  /** Seconds, about, until a car could take somebody at a height who is going `way` (0: either). */
  private eta(c: Car, y: number, way: number): number {
    const p = c.plan, each = p.dwell + 2 * p.doorTime, ys = p.stops.filter((_, k) => c.go[k]! || c.call[k]! || c.up[k]! || c.down[k]! || c.pick.some((l) => l.includes(k))).map((s) => s.y), door = c.phase === "shut" || c.phase === "moving" ? 0 : p.doorTime + c.wait / this.rate, full = this.room(c) ? 0 : 60;
    if (!ys.length && c.phase !== "moving") return Math.abs(y - c.y) / p.speed + door; const dir = c.way || sign(y - c.y) || 1, end = ys.reduce((e, v) => ((v - e) * dir > 0 ? v : e), c.phase === "moving" && c.to >= 0 ? p.stops[c.to]!.y : c.y), between = (a: number, b: number): number => ys.filter((v) => (v - a) * (v - b) < 0).length;
    // On its way and going theirs, or they are beyond where it turns: straight there. Else to where it turns and back.
    // A moving car that has no longer room to stop there has gone by.
    if ((y - c.y) * dir >= (c.phase === "moving" ? (c.v * c.v) / (2 * p.accel) + 0.05 : 0) && (way === 0 || way === dir || (y - end) * dir >= 0)) return Math.abs(y - c.y) / p.speed + between(c.y, y) * each + door + full;
    if (way !== dir) return (Math.abs(end - c.y) + Math.abs(end - y)) / p.speed + (between(c.y, end) + 1 + between(end, y)) * each + door + full;
    // Behind it and going its way: to where it turns, back past them to the furthest it has behind, and round again.
    const far = ys.reduce((e, v) => ((v - e) * dir < 0 ? v : e), y);
    return (Math.abs(end - c.y) + Math.abs(end - far) + Math.abs(far - y)) / p.speed + (between(c.y, end) + 1 + between(end, far) + (far === y ? 0 : 1) + between(far, y)) * each + door + full;
  }
  /** Each lit button with no car sent, or whose car cannot come, is given the car that can be there soonest: one car, never two. Then cars with nothing to do go where they are most use. */
  private dispatch(): void {
    for (const g of this.groups.values()) {
      for (const way of [1, -1]) { const on = way > 0 ? g.up : g.down, to = way > 0 ? g.upTo : g.downTo;
        for (let i = 0; i < on.length; i++) { if (!on[i]) continue; const sent = to[i];
          // The car sent keeps the landing unless it cannot come, or another would now be there a good deal sooner and this one has not yet lit its lamp there.
          if (sent && !sent.out && this.room(sent)) { const j = g.ix.get(sent.plan.id)!.indexOf(i); if ((sent.to === j && sent.said) || (sent.stop === j && sent.to < 0)) continue; const mine = this.eta(sent, g.ys[i]!, way); if (!g.cars.some((c) => c !== sent && !c.out && this.room(c) && g.ix.get(c.plan.id)!.indexOf(i) >= 0 && this.eta(c, g.ys[i]!, way) < mine - SOONER)) continue; }
          if (sent) { const j = g.ix.get(sent.plan.id)!.indexOf(i); if (j >= 0) { if (way > 0) sent.up[j] = false; else sent.down[j] = false; } to[i] = null; }
          let best: Car | null = null, least = Infinity; for (const c of g.cars) { const k = g.ix.get(c.plan.id)!.indexOf(i); if (k < 0 || c.out || !this.room(c)) continue; const e = this.eta(c, g.ys[i]!, way); if (e < least - 1e-9) { least = e; best = c; } }
          if (best) { const k = g.ix.get(best.plan.id)!.indexOf(i); if (way > 0) best.up[k] = true; else best.down[k] = true; to[i] = best; } } }
      // Waiting places: spread over the house by day, at the door in the morning, high in the evening. One car to each, the nearest.
      // As many places as there are cars in service; a car that stands at one keeps it, so only those out of place are moved.
      const live = g.cars.filter((c) => !c.out), n = g.ys.length, m = live.length, lobby = g.plan.lobby ?? 0; if (m < 2) continue;
      const places = live.map((_, i) => (g.mode === "morning" ? lobby : g.mode === "evening" ? Math.min(n - 1, Math.round(n / 2 + ((i + 0.5) * n) / (2 * m))) : i === 0 ? lobby : Math.min(n - 1, Math.round((i * n) / m)))), loose: Car[] = [];
      for (const c of live) { const at = c.to >= 0 ? c.to : c.stop, i = places.indexOf(g.ix.get(c.plan.id)![at]!); if (i >= 0) places.splice(i, 1); else if (c.phase === "shut" && c.to < 0 && c.idle > PARK * this.rate) loose.push(c); }
      for (const i of places) { let best: Car | null = null, least = Infinity; for (const c of loose) { const ix = g.ix.get(c.plan.id)!, k = ix.indexOf(i); if (k < 0 || c.to >= 0 || c.parking) continue; const far = Math.abs(c.plan.stops[k]!.y - c.y); if (far < least - 1e-9) { least = far; best = c; } }
        if (best) { const k = g.ix.get(best.plan.id)!.indexOf(i); best.parking = true; best.way = sign(best.plan.stops[k]!.y - best.y); best.to = k; best.leg = { t0: this.tick, y0: best.y, v0: 0, y1: best.plan.stops[k]!.y }; best.phase = "moving"; best.said = false; this.say(best, "leave", best.stop); } }
    }
  }
  /** The hour, for a group: where its cars wait changes with it. */
  hour(group: string, h: number): void { const g = this.groups.get(group); if (g) g.mode = h >= 7 && h < 9.5 ? "morning" : h >= 16.5 && h < 18.5 ? "evening" : "day"; }
  /** How many people are in a car: a full one is sent to nobody. */
  carry(lift: string, people: number): void { const c = this.cars.get(lift); if (c) c.load = people; }
  /** Where a leg has got to after `t` seconds: up to speed, along, and down to a stand exactly at its end. */
  static along(leg: Leg, plan: LiftPlan, t: number): { y: number; v: number; done: boolean } {
    const s = sign(leg.y1 - leg.y0), far = Math.abs(leg.y1 - leg.y0), a = plan.accel, v0 = leg.v0; if (far < 1e-9 || t < 0) return { y: t < 0 ? leg.y0 : leg.y1, v: 0, done: t >= 0 };
    const top = Math.min(plan.speed, Math.sqrt(a * far + (v0 * v0) / 2)), t1 = (top - v0) / a, d1 = (top * top - v0 * v0) / (2 * a), d3 = (top * top) / (2 * a), d2 = Math.max(0, far - d1 - d3), t2 = d2 / top, t3 = top / a;
    if (t < t1) return { y: leg.y0 + s * (v0 * t + (a * t * t) / 2), v: s * (v0 + a * t), done: false };
    if (t < t1 + t2) return { y: leg.y0 + s * (d1 + top * (t - t1)), v: s * top, done: false };
    const u = t - t1 - t2; if (u < t3) return { y: leg.y0 + s * (d1 + d2 + top * u - (a * u * u) / 2), v: s * (top - a * u), done: false };
    return { y: leg.y1, v: 0, done: true };
  }
  /** Seconds, about, until a car could be at a height: for choosing which one answers. */
  private cost(c: Car, y: number): number { const p = c.plan, waits = c.go.filter(Boolean).length + c.call.filter(Boolean).length, away = c.phase === "moving" && c.leg && sign(y - c.y) !== c.way ? (2 * Math.abs(c.leg.y1 - c.y)) / p.speed : 0; return Math.abs(y - c.y) / p.speed + waits * (p.dwell + 2 * p.doorTime) + away + (c.phase === "shut" || c.phase === "moving" ? 0 : p.doorTime); }
  /** Is a car standing at a stop with its doors not shut, to leave `way` or not yet decided? */
  private stands(c: Car, k: number, way: number): boolean { return c.stop === k && c.to < 0 && c.phase !== "moving" && c.phase !== "shut" && (c.next === 0 || c.next === way); }
  private stopAt(c: Car, y: number): number { return c.plan.stops.findIndex((s) => Math.abs(s.y - y) < 0.05); }
  /** Something is asked. False if it is refused: a locked floor without the key, a stop there is not. */
  ask(a: Ask): boolean {
    const c = this.cars.get(a.lift); if (!c) return false;
    const g = this.of.get(c);
    if (a.do === "out") { c.out = a.on; if (a.on) { c.call.fill(false); c.up.fill(false); c.down.fill(false); for (const list of c.pick) list.length = 0; if (g) { for (const to of [g.upTo, g.downTo]) to.forEach((s, i) => { if (s === c) to[i] = null; }); this.dispatch(); } } return true; }
    if (c.out && (a.do === "call" || a.do === "floor") && !g) return false;
    // A landing's one button, in a group with a brain, is its up button, or its down at the top.
    if (a.do === "call" && !a.way && g && (g.plan.kind ?? "calls") === "calls" && c.plan.stops[a.stop]) a = { ...a, way: a.stop === c.plan.stops.length - 1 ? -1 : 1 };
    if (a.do === "call" && a.way && g && (g.plan.kind ?? "calls") === "calls") {
      // An up or a down button: the group's. A car standing there open and leaving that way stays for them; else the button is lit and a car is sent.
      const at = c.plan.stops[a.stop]; if (!at) return false; this.say(c, "press", a.stop, a.by); const i = g.ix.get(c.plan.id)![a.stop]!;
      for (const o of g.cars) { const k = g.ix.get(o.plan.id)!.indexOf(i); if (k < 0 || o.out || o.stop !== k || o.to >= 0 || !this.room(o) || (o.next !== 0 && o.next !== a.way)) continue; if (o.phase === "closing") { o.next = a.way; this.again(o); return true; } if (o.phase === "open" || o.phase === "opening") { o.next = a.way; o.wait = Math.max(o.wait, Math.round(o.plan.dwell * this.rate)); return true; } }
      (a.way > 0 ? g.up : g.down)[i] = true; this.dispatch(); return true;
    }
    if (a.do === "floor") {
      // Chosen on a landing: the car that gets them there with least added, and the landing is told which.
      const from = c.plan.stops[a.stop], to = c.plan.stops[a.to]; if (!from || !to || a.stop === a.to || (to.key && !c.key)) { this.say(c, "no", a.stop, a.by); return false; } const way = sign(to.y - from.y), each = c.plan.dwell + 2 * c.plan.doorTime;
      let best: Car | null = null, least = Infinity; for (const o of g ? g.cars : [c]) { const k = this.stopAt(o, from.y), k2 = this.stopAt(o, to.y); if (k < 0 || k2 < 0 || o.out) continue;
        // A car is promised no more people than it has room for as it leaves this landing (those it is to pick up before and carry past, and those in it now if it is on its way here): the next are given another, however near this one is.
        const most = o.plan.persons ? Math.max(1, Math.floor(o.plan.persons * 0.8)) : Infinity, here = this.stands(o, k, way), mine = o.pick.reduce((s, l, j) => s + ((o.plan.stops[j]!.y - from.y) * way > 1e-6 ? 0 : l.filter((d) => (o.plan.stops[d]!.y - o.plan.stops[j]!.y) * way > 0 && (o.plan.stops[d]!.y - from.y) * way > 1e-6).length), 0), through = !here && o.way === way && (from.y - o.y) * way > 0 ? o.load : 0, over = (here ? o.load >= (o.plan.persons ?? Infinity) : mine + through >= most) ? 1000 : 0;
        const cost = this.eta(o, from.y, way) + (here || o.up[k] || o.down[k] || o.go[k] ? 0 : each) + (o.go[k2] || o.pick.some((l) => l.includes(k2)) ? 0 : each) + 2 * o.pick.reduce((s, l) => s + l.length, o.load) + over; if (cost < least - 1e-9) { least = cost; best = o; } }
      if (!best) { this.say(c, "no", a.stop, a.by); return false; } const k = this.stopAt(best, from.y), k2 = this.stopAt(best, to.y); this.say(best, "sent", k, a.by, way);
      if (this.stands(best, k, way) && best.load < (best.plan.persons ?? Infinity)) { best.next = way; best.go[k2] = true; if (best.phase === "closing") this.again(best); else best.wait = Math.max(best.wait, Math.round(best.plan.dwell * this.rate)); return true; }
      best.pick[k]!.push(k2); if (way > 0) best.up[k] = true; else best.down[k] = true; return true;
    }
    if (a.do === "call") {
      const at = c.plan.stops[a.stop]; if (!at) return false; this.say(c, "press", a.stop, a.by);
      // Whichever car of the group can be there soonest. One that has been asked there already keeps it.
      let best: Car = c, least = Infinity; for (const o of this.cars.values()) { if (o !== c && (!c.plan.group || o.plan.group !== c.plan.group)) continue; const k = this.stopAt(o, at.y); if (k < 0) continue; if (o.call[k] || (o.stop === k && o.phase !== "moving" && o.phase !== "shut")) { best = o; break; } const cost = this.cost(o, at.y); if (cost < least) { least = cost; best = o; } }
      const k = this.stopAt(best, at.y); if (best.stop === k && best.phase === "closing") { this.again(best); return true; } if (best.stop === k && (best.phase === "open" || best.phase === "opening")) { best.wait = Math.max(best.wait, Math.round(best.plan.dwell * this.rate)); return true; } best.call[k] = true; return true;
    }
    if (a.do === "go") { const at = c.plan.stops[a.stop]; if (!at || (at.key && !c.key)) { this.say(c, "no", a.stop, a.by); return false; } this.say(c, "press", a.stop, a.by); if (c.stop === a.stop && c.phase !== "moving") { if (c.phase === "closing") this.again(c); else if (c.phase === "shut") c.go[a.stop] = true; return true; } c.go[a.stop] = true; return true; }
    if (a.do === "open") { if (c.phase === "closing") this.again(c); else if (c.phase === "open") c.wait = Math.round(c.plan.dwell * this.rate); else if (c.phase === "shut" && c.to < 0) c.go[c.stop] = true; return c.phase !== "moving"; }
    if (a.do === "close") { if (c.phase === "open" && !c.held) c.wait = 0; return c.phase === "open"; }
    if (a.do === "hold") { c.held = a.on ? 1 : 0; if (a.on && c.phase === "closing") this.again(c); return true; }
    if (a.do === "key") { c.key = a.on; return true; }
    c.alarm = 3 * this.rate; this.say(c, "alarm", c.stop, a.by); return true;
  }
  private again(c: Car): void { c.phase = "opening"; this.say(c, "again"); }
  /** The nearest stop asked for in one direction from a height, or -1. `clear`: only what there is still room to stop at, at this speed. */
  private next(c: Car, way: 1 | -1, clear = 0, passing = false): number {
    // The nearest it stops at going that way; with none, the furthest landing it is sent to for somebody going the other way: it turns there.
    let best = -1, least = Infinity, far = -1, most = -Infinity; c.plan.stops.forEach((s, k) => { const d = (s.y - c.y) * way; if (d <= clear + 1e-6) return; if (this.wants(c, k, way, passing) && d < least) { least = d; best = k; } if ((way > 0 ? c.down[k]! : c.up[k]!) && d > most) { most = d; far = k; } }); return best >= 0 ? best : far;
  }
  /** One tick. `blocked`: is somebody in this car's doorway? */
  step(blocked: (lift: string) => boolean = () => false): void {
    this.tick++; const dt = 1 / this.rate; if (this.groups.size) this.dispatch();
    for (const c of this.cars.values()) {
      const p = c.plan, door = dt / p.doorTime; if (c.alarm > 0) c.alarm--;
      if (c.phase === "moving") {
        const leg = c.leg!, now = LiftWorld.along(leg, p, (this.tick - leg.t0) * dt); c.y = now.y; c.v = now.v;
        if (now.done) {
          c.stop = c.to; c.to = -1; c.leg = null; c.idle = 0; if (c.out ? !c.go[c.stop] : c.parking && !this.wants(c, c.stop, 1, false) && !this.wants(c, c.stop, -1, false)) { /* Come to wait, or taken out of service on its way to a landing: it stands shut. */ c.parking = false; c.phase = "shut"; c.way = 0; c.next = 0; this.say(c, "park"); continue; }
          c.parking = false; c.go[c.stop] = c.call[c.stop] = false; /* A car of a group says its way as it comes; one alone keeps going as it was while anybody presses for that. */ c.next = this.leaving(c, c.stop, true); if (c.next && this.of.has(c)) c.way = c.next; c.phase = "opening"; c.met = 0; this.say(c, "arrive", c.stop, undefined, c.next); this.say(c, "opening");
        } else {
          // Somewhere nearer on the way, with room still to stop there; or, when it is going to nobody on its way, somewhere further to turn at.
          const way = c.way as 1 | -1, k = this.next(c, way, (c.v * c.v) / (2 * p.accel) + 0.02, true), by = k >= 0 ? (p.stops[k]!.y - p.stops[c.to]!.y) * way : 0;
          if (k >= 0 && k !== c.to && (by < 0 || (by > 0 && !this.wants(c, c.to, way, true)))) { c.to = k; c.leg = { t0: this.tick, y0: c.y, v0: Math.abs(c.v), y1: p.stops[k]!.y }; c.said = false; c.parking = false; }
          // On its way to wait and now wanted where it is going: it comes as a car that was sent, lamp and all.
          if (c.parking && (this.wants(c, c.to, 1, false) || this.wants(c, c.to, -1, false))) c.parking = false;
          if (!c.said && !c.parking && LiftWorld.span(c.leg!, p) - (this.tick - c.leg!.t0) * dt <= SOON) { c.said = true; this.say(c, "soon", c.to, undefined, this.leaving(c, c.to, false)); }
        }
      } else if (c.phase === "opening") { c.door = Math.min(1, c.door + door); if (c.door >= 1) { c.phase = "open"; c.wait = Math.round(p.dwell * this.rate); this.say(c, "open"); } }
      else if (c.phase === "open") {
        if (c.held) { if (++c.held > HELD * this.rate) c.held = 0; } else c.wait--; if (blocked(p.id)) c.wait = Math.max(c.wait, this.rate);
        if (c.wait <= 0 && !c.held) { c.phase = "closing"; this.say(c, "closing"); }
      } else if (c.phase === "closing") { if (blocked(p.id)) { c.met++; this.again(c); } else { c.door = Math.max(0, c.door - door); if (c.door <= 0) { c.phase = "shut"; this.say(c, "shut"); } } }
      else {
        // Shut and asked for where it stands: it opens. For a landing's up or down only when that is the way it is about to leave; else it goes on and comes back for them.
        const due = c.up[c.stop] || c.down[c.stop] ? this.leaving(c, c.stop, false) : 0;
        if (c.go[c.stop] || c.call[c.stop] || (due > 0 ? c.up[c.stop] : due < 0 ? c.down[c.stop] : false)) { c.go[c.stop] = c.call[c.stop] = false; c.next = this.leaving(c, c.stop, true); if (c.next && this.of.has(c)) c.way = c.next; c.idle = 0; c.phase = "opening"; c.met = 0; if (this.of.has(c)) this.say(c, "soon", c.stop, undefined, c.next); this.say(c, "opening"); continue; }
        // On the way it was going while anybody wants that; then the other way; then it stands.
        let to = -1, way: 1 | -1 = c.way === -1 ? -1 : 1; for (const w of [way, -way as 1 | -1]) { const k = this.next(c, w); if (k >= 0) { to = k; way = w; break; } }
        if (to < 0) { c.way = 0; c.next = 0; c.idle++; continue; } c.idle = 0; c.way = way; c.to = to; c.leg = { t0: this.tick, y0: c.y, v0: 0, y1: p.stops[to]!.y }; c.phase = "moving"; c.said = false; this.say(c, "leave", c.stop);
      }
    }
  }
  /** Is a landing's button lit: has any car of the group been asked there? */
  called(lift: string, stop: number, way = 0): boolean { const c = this.cars.get(lift), at = c?.plan.stops[stop]; if (!c || !at) return false; if (way && this.of.has(c)) return this.lit(c, stop, way); for (const o of this.cars.values()) { if (o !== c && (!c.plan.group || o.plan.group !== c.plan.group)) continue; const k = this.stopAt(o, at.y); if (k >= 0 && o.call[k]) return true; } return false; }
  /** The stop a car is nearest: what its display shows on the way. */
  passing(lift: string): number { const c = this.cars.get(lift)!; let best = 0; c.plan.stops.forEach((s, k) => { if (Math.abs(s.y - c.y) < Math.abs(c.plan.stops[best]!.y - c.y)) best = k; }); return best; }
  /** Where a car and its doors are a part of a tick on from the last one stepped: for drawing between ticks. */
  at(lift: string, ahead = 0): { y: number; v: number; door: number } {
    const c = this.cars.get(lift)!, p = c.plan; if (c.phase === "moving") { const n = LiftWorld.along(c.leg!, p, (this.tick + ahead - c.leg!.t0) / this.rate); return { y: n.y, v: n.v, door: 0 }; }
    const by = ahead / (p.doorTime * this.rate); return { y: c.y, v: 0, door: c.phase === "opening" ? Math.min(1, c.door + by) : c.phase === "closing" ? Math.max(0, c.door - by) : c.door };
  }
  /** All that somebody else needs to show the same car: small, and plain data. */
  timetable(lift: string): { tick: number; phase: Phase; stop: number; to: number; door: number; y: number; leg: Leg | null; go: boolean[]; call: boolean[] } { const c = this.cars.get(lift)!; return { tick: this.tick, phase: c.phase, stop: c.stop, to: c.to, door: c.door, y: c.y, leg: c.leg && { ...c.leg }, go: [...c.go], call: [...c.call] }; }
}
