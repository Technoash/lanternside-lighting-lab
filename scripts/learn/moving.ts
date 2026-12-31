// Ground that moves: boats' decks for the courses (terrain.ts), how a go on them is measured (course.ts), and their table.
// A deck is a Block with a shell, so the game's climbing code meets it as it meets a car; the walk's ground queries see it too.
import * as THREE from "three";
import type { Person } from "../../src/town/person.js";
import type { Block } from "../../src/town/town.js";
import { type Box, v3 } from "../yard.js";
import type { Course, Land } from "./terrain.js";
import type { Go } from "./course.js";
type V = THREE.Vector3; const DT = 1 / 60, UP = v3(0, 1);
/** The water line of these courses. The floor, which is the water, is this far below it: what goes under the line is in. */
export const WATER = 3;
/** Half its beam (x) and half its length (z), how deep its hull, and where the middle of its top is at a time. */
export interface Moving { name: string; hx: number; hz: number; deep: number; at: (t: number) => { x: number; y: number; z: number; heading?: number } }

export class Deck {
  readonly name: string; readonly hx: number; readonly hz: number; readonly deep: number; readonly box: Box; readonly pos = v3(); heading = 0; /** How far it went in the last step. */ readonly moved = v3(); readonly block: Block;
  constructor(private readonly m: Moving) {
    this.name = m.name; this.hx = m.hx; this.hz = m.hz; this.deep = m.deep; this.box = { x0: -m.hx, x1: m.hx, z0: -m.hz, z1: m.hz, y0: -m.deep, y1: 0 };
    /* A millimetre bigger than the box the ground queries see, so that hands and feet are told it is a block and not just ground (touch.ts). */
    const geometry = new THREE.BoxGeometry(2 * m.hx + 0.002, m.deep + 0.002, 2 * m.hz + 0.002).translate(0, -m.deep / 2, 0).toNonIndexed();
    this.block = { root: new THREE.Group(), heading: 0, speed: 0, boxes: [[[-m.hx, -m.deep, -m.hz], [m.hx, 0, m.hz]]], shell: { body: [{ mat: "planks", geometry }], glass: [0, 0, 0, 0] } } as unknown as Block;
    this.move(0); this.moved.set(0, 0, 0);
  }
  move(t: number): void { const a = this.m.at(t), b = this.block; this.moved.set(a.x, a.y, a.z).sub(this.pos); this.pos.set(a.x, a.y, a.z); this.heading = a.heading ?? 0; b.root.position.copy(this.pos); b.root.rotation.y = this.heading; b.root.updateMatrix(); b.heading = this.heading; b.speed = Math.hypot(this.moved.x, this.moved.z) / DT; }
  /** A place in the world as it is on the deck: over its middle, x to the side, z along, y over its top. */ into(p: V): V { return p.clone().sub(this.pos).applyAxisAngle(UP, -this.heading); }
  turned(d: V): V { return d.clone().applyAxisAngle(UP, -this.heading); } out(n: V): V { return n.applyAxisAngle(UP, this.heading); }
}
/** Still water at the line, and nothing running in it. */
export const WET = { level: () => WATER, breaking: () => 0, open: () => true, flow: (_x: number, _y: number, _z: number, out: V) => out.set(0, 0, 0) };
export class Decks {
  list: Deck[] = [];
  set(m: Moving[]): Block[] { this.list = m.map((q) => new Deck(q)); return this.list.map((d) => d.block); }
  move(t: number): void { for (const d of this.list) d.move(t); }
  /** Which deck somebody is on, or -1. */ under(p: V): number { return this.list.findIndex((d) => { const l = d.into(p); return Math.abs(l.x) < d.hx + 0.1 && Math.abs(l.z) < d.hz + 0.1 && Math.abs(l.y) < 0.35; }); }
}

/** The two courses (SITUATIONS.md 33 and 35). The way is along +z; boats that go along their length go along x. */
export function boats(c: Course, what: "dock" | "boat" | "water", seed: number, between: (a: number, b: number) => number, pick: <T>(l: T[]) => T): void {
  const RUN = c.sex === "m" ? 5.4 : 4.9, HZ = 2.3 /* no longer than 4.6 m: touch.ts cars() looks no further than 2.5 m from a block's middle */;
  const drifting = (v: number, from: number) => (t: number): number => v * Math.max(0, t - from), heaving = (travel: number, every: number, phase: number) => (t: number): number => (travel / 2) * Math.sin((t / every) * Math.PI * 2 + phase);
  c.stand = 3.5; if (what !== "water") c.rules.push({ s0: 0, s1: 1e9, minY: WATER, why: "into the water" });
  if (what === "water") {
    const motion = (["still", "heave"] as const)[seed % 2]!, high = between(0.2, 0.9), z1 = 2.5, travel = between(0.1, 0.3), every = between(2, 4), bob = motion === "heave" ? heaving(travel, every, between(0, Math.PI * 2)) : () => 0;
    c.pace = 1.25; c.wait = 5; /* put down on the bed, 3 m under: time to come up */ c.moving = [{ name: "boat", hx: 1.6, hz: HZ, deep: 0.8, at: (t) => ({ x: 0, y: WATER + high + bob(t), z: z1 + HZ }) }];
    c.path.push([0, z1 + 2]); c.marks.push({ s: z1, what: "thing" }); c.goal = 0; c.says = { variant: motion, gait: "swim", high, ...(motion === "heave" && { travel, every }) };
  } else if (what === "dock") {
    const motion = (["still", "drift", "heave"] as const)[seed % 3]!, run = Math.floor(seed / 3) % 2 === 1, level = pick(["lower", "level", "higher"]), dock = between(0.6, 1.2), want = level === "level" ? 0 : (level === "lower" ? -1 : 1) * between(0.2, 0.6), deck = Math.max(0.2, dock + want), gap = between(0, 1.5);
    c.pace = run ? RUN : 1.25; const z1 = run ? 6 : 3, z2 = z1 + gap, drift = between(0.2, 0.5), travel = between(0.1, 0.3), every = between(2, 4), phase = between(0, Math.PI * 2);
    /* It casts off a second before he reaches the edge, so that the gap at the key is near the one said. */ const away = motion === "drift" ? drifting(drift, Math.max(0, z1 / c.pace - 1)) : () => 0, bob = motion === "heave" ? heaving(travel, every, phase) : () => 0;
    c.boxes.push({ x0: -3, x1: 3, z0: -2, z1, y1: WATER + dock, y0: -20 });
    c.moving = [{ name: "boat", hx: 1.6, hz: HZ, deep: 0.8, at: (t) => ({ x: 0, y: WATER + deck + bob(t), z: z2 + HZ + away(t) }) }];
    c.path.push([0, z2 + 3.5]); c.paces = [[0, c.pace], [z2 + 0.3, 1.25]]; /* once over, at a walk */ c.marks.push({ s: z1, what: "gap" }); c.way = (t, z) => [0, z > z1 + 0.05 ? away(t) : 0]; c.goal = 0; c.gapNow = (t) => gap + away(t);
    c.says = { variant: motion, gait: run ? "run" : "walk", level: deck - dock > 0.1 ? "higher" : deck - dock < -0.1 ? "lower" : "level", dock, dy: deck - dock, gap, ...(motion === "drift" && { drift }), ...(motion === "heave" && { travel, every }) };
  } else {
    const motion = (["still", "heave", "moving", "drift"] as const)[seed % 4]!, run = Math.floor(seed / 4) % 2 === 1, a = between(0.4, 1.2), dy = pick([0, 0, between(0.1, 0.4), -between(0.1, 0.4)]), b = Math.max(0.2, a + dy), gap = between(0.2, 1.5);
    c.pace = run ? RUN : 1.25; const z1 = 4, z2 = z1 + gap, V = between(3, 6), drift = between(0.2, 0.5), travel = [between(0.1, 0.3), between(0.1, 0.3)] as const, every = [between(2, 4), between(2, 4)] as const, phase = between(0, Math.PI * 2);
    c.wait = 2.5; /* Standing on the first deck, to see whether it takes him along. */ c.aboard = true;
    const along = motion === "moving" ? (t: number): number => V * t : () => 0, away = motion === "drift" ? drifting(drift, Math.max(0, c.wait + z1 / c.pace - 1)) : () => 0;
    const bob = [0, 1].map((k) => (motion === "heave" ? heaving(travel[k]!, every[k]!, phase + k * Math.PI) : () => 0));
    c.moving = [{ name: "first", hx: 1.6, hz: HZ, deep: 0.8, at: (t) => ({ x: along(t), y: WATER + a + bob[0]!(t), z: z1 - HZ }) }, { name: "second", hx: 1.6, hz: HZ, deep: 0.8, at: (t) => ({ x: along(t), y: WATER + b + bob[1]!(t), z: z2 + HZ + away(t) }) }];
    c.path.push([0, z2 + 3.4]); c.paces = [[0, c.pace], [z2 + 0.3, 1.25]]; c.marks.push({ s: z1, what: "gap" }); c.way = (t, z) => [along(t), z > z1 + 0.05 ? away(t) : 0]; c.goal = 1; c.gapNow = (t) => gap + away(t);
    c.says = { variant: motion, gait: run ? "run" : "walk", level: b - a > 0.05 ? "higher" : b - a < -0.05 ? "lower" : "level", dy: b - a, gap, ...(motion === "moving" && { along: V }), ...(motion === "drift" && { drift }), ...(motion === "heave" && { travel: travel[0], every: every[0] }) };
  }
}

/** One go's measures on moving decks. */
export class Aboard {
  private on = -1; private readonly still: V[] = []; private stillOn = -1; private hip: V | null = null; private took: { at: V; t: number; v: V } | null = null; private idle = 0; private readonly slides: number[] = []; private key = false;
  /** `drift` cm/s at worst while standing still on a deck, in its frame; `stoodSecs` how long that was; `offDeck` cm his feet's point is over or under its top at worst; `carried` share of the deck's speed kept in the air off a deck going along. */
  readonly more: Record<string, number> = { drift: -1, stoodSecs: 0, offDeck: 0, carried: -9, swimsDry: 0, bodyOff: -1, gapAtKey: -1, slideDeck: -1, onDeck: 0 };
  readonly how: string[] = [];
  constructor(private readonly c: Course, private readonly land: Land, private readonly p: Person) { const k = p.climb as unknown as { under: unknown; stoodOn: unknown } | null; if (k) { k.under = null; k.stoodOn = null; } if (p.climb) p.climb.up = Boolean(c.aboard); }
  move(t: number): void { this.land.decks.move(t); }
  pressed(t: number): void { if (!this.key) this.more.gapAtKey = this.c.gapNow?.(t) ?? -1; this.key = true; }
  slid(cm: number): void { if (this.on >= 0) { this.slides.push(cm); this.more.slideDeck = this.slides.reduce((a, b) => a + b, 0) / this.slides.length; } }
  /** After the body's step. Answers how far the deck he goes by went. */
  step(t: number, i: number, onFoot: boolean, hips: V): V {
    const { p } = this, w = p.walker, decks = this.land.decks, at = decks.under(p.at), was = this.on; if (onFoot) this.on = at;
    const act = p.climb?.busy ? `climb:${p.climb.kind}` : w.act ?? ""; if (act && this.how[this.how.length - 1] !== act) this.how.push(act);
    // Off a deck that goes along: how much of its speed is kept until the feet are down again.
    if (!onFoot && !this.took && this.key && was >= 0 && this.hip && this.more.carried === -9) { const v = decks.list[was]!.moved.clone().setY(0).divideScalar(DT); if (v.length() > 1) this.took = { at: this.hip.clone(), t: t - DT, v }; }
    if (this.took && t - this.took.t >= 0.3) { const k = this.took; this.more.carried = hips.clone().sub(k.at).setY(0).divideScalar(t - k.t).dot(k.v) / k.v.lengthSq(); this.took = null; }
    this.hip = hips.clone();
    if (w.swim?.on && at >= 0 && p.at.y > WATER + 0.1) this.more.swimsDry! += DT; /* swimming on a deck that is clear of the water */
    if (onFoot && at >= 0 && i > 12) { const l = decks.list[at]!.into(p.at); this.more.offDeck = Math.max(this.more.offDeck!, Math.abs(l.y) * 100); this.more.bodyOff = Math.max(this.more.bodyOff!, Math.hypot(hips.x - p.at.x, hips.z - p.at.z) * 100); if (at === this.c.goal) this.more.onDeck = 1;
      this.idle = w.want.lengthSq() < 1e-4 ? this.idle + DT : 0; /* 1.5 s to come to a stand and settle the feet */
      if (this.idle > 1.5) { if (this.stillOn !== at) this.still.length = 0; this.stillOn = at; this.still.push(l); this.more.stoodSecs! += DT; if (this.still.length > 30) this.still.shift(); if (this.still.length === 30) this.more.drift = Math.max(this.more.drift!, (Math.hypot(l.x - this.still[0]!.x, l.z - this.still[0]!.z) / (29 * DT)) * 100); } else this.still.length = 0; } else { this.still.length = 0; this.idle = 0; }
    return this.on >= 0 ? decks.list[this.on]!.moved : ZERO;
  }
}
const ZERO = v3();

/** Variant by variant: gait and how the boat moves. */
export function boatTable(rows: Go[]): string {
  const out: string[] = [], mean = (l: number[]): string => (l.length ? (l.reduce((a, b) => a + b, 0) / l.length).toFixed(2) : "-"), most = (l: number[]): string => (l.length ? Math.max(...l).toFixed(1) : "-"), tell = (l: string[], n: number): string => { const m = new Map<string, number>(); for (const x of l) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${v}× ${k}`).join(", "); };
  out.push("", "on moving decks: crossed | standing on a deck, drift cm/s worst and over 5 | share of the deck's speed kept in a jump | slide on deck cm | feet off the deck's top cm, worst | hips from the body's own point on a deck, cm, worst | seconds swimming while clear of the water on a deck (goes) | what he did | why not");
  const key = (r: Go): string => `${r.kind} ${r.says.variant} ${r.says.gait}`;
  for (const k of [...new Set(rows.filter((r) => r.how !== undefined).map(key))].sort()) { const l = rows.filter((r) => r.how !== undefined && key(r) === k), d = l.map((r) => r.more.drift!).filter((x) => x >= 0), j = l.map((r) => r.more.carried!).filter((x) => x > -9);
    out.push(`${k.padEnd(25)} ${l.filter((r) => r.crossed).length}/${l.length} | drift ${most(d)} (${d.filter((x) => x > 5).length} of ${d.length} over) | carried ${mean(j)} (${j.length}) | slide ${mean(l.map((r) => r.more.slideDeck!).filter((x) => x >= 0))} | off ${most(l.map((r) => r.more.offDeck!))} | body ${most(l.map((r) => r.more.bodyOff!).filter((x) => x >= 0))} | swims dry ${mean(l.map((r) => r.more.swimsDry!))} s (${l.filter((r) => r.more.swimsDry! > 0).length}) | ${tell(l.map((r) => r.how || "walked"), 3)} | ${tell(l.filter((r) => !r.crossed).map((r) => r.why.replace(/[0-9.]+/g, "#")), 2)}`); }
  return out.join("\n");
}
