// Keys pressed at random, to find what breaks. Every go is made wholly from its fuzz seed and driven through the game's own
// Controls (keyboard events, a made-up gamepad, the thumb stick) on the courses of terrain.ts. Frame time as main.ts has it.
//   node node_modules/.cache/fuzz.mjs run <goes> <out.json>     FIRST=<seed, 500000..599999>  NUMBERS=<file>  PRESS= TIME= KIND= TELL=1
//   node node_modules/.cache/fuzz.mjs one <fuzz seed> [sheet|film <file>]        TRACE=1  BREAK=<name>  FAULT=<name>
//   node node_modules/.cache/fuzz.mjs worst <out.json>          every key at every tenth of a second of every kind of act
//   node node_modules/.cache/fuzz.mjs worstone <act> <key> <tenth>               TRACE=1
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import * as THREE from "three";
import { Controls } from "../../src/app/controls.js";
import type { Person } from "../../src/town/person.js";
import { Look, sheet, Skin, v3 } from "../yard.js";
import { body, PULL } from "./course.js";
import { type Course, type Kind, KINDS, Land, make } from "./terrain.js";
import { WET } from "./moving.js";
type V = THREE.Vector3; type Sex = "f" | "m";

// ---- The page's part of the input code, made up: keys reach Controls by its own listeners, the pad by navigator. ----
const listeners = new Map<string, ((e: unknown) => void)[]>(), g = globalThis as unknown as Record<string, unknown>;
const padNow = { x: 0, y: 0, a: false, lt: 0, rt: 0, ls: false };
function page(): void {
  g.addEventListener = (t: string, f: (e: unknown) => void) => { let l = listeners.get(t); if (!l) listeners.set(t, (l = [])); l.push(f); };
  (g.document as Record<string, unknown>).hasFocus = () => true;
  Object.defineProperty(globalThis, "navigator", { configurable: true, value: { getGamepads: () => { const b = (v: number) => ({ pressed: v > 0.5, value: v }), buttons = Array.from({ length: 16 }, (_, i) => b(i === 0 ? Number(padNow.a) : i === 6 ? padNow.lt : i === 7 ? padNow.rt : i === 10 ? Number(padNow.ls) : 0)); return [{ connected: true, mapping: "standard", index: 0, id: "fuzz", axes: [padNow.x, -padNow.y, 0, 0], buttons }]; } } });
}
const send = (type: string, code = ""): void => { for (const f of listeners.get(type) ?? []) f({ code, target: { matches: () => false }, preventDefault: () => {}, isTrusted: false }); };

const rand = (seed: number): (() => number) => { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; };
const mixSeed = (a: number, b: number): number => { let h = Math.imul(a ^ Math.imul(b, 0x9e3779b1), 0x85ebca6b) >>> 0; h ^= h >>> 13; return Math.imul(h, 0xc2b2ae35) >>> 0; };

// ---- What a go is. ----
const PRESS = ["mash", "allheld", "opposite", "jumpspam", "taps", "spin", "noise", "hold", "mixed", "plain", "switch"] as const; type Press = (typeof PRESS)[number];
const TIMES = ["s60", "s20", "s10", "random", "stalls"] as const; type Time = (typeof TIMES)[number];
interface Spec { fz: number; kind: Kind; ground: number; sex: Sex; start: number; press: Press; time: Time }
function spec(fz: number): Spec {
  const r = rand(mixSeed(fz, 1)); r(); r();
  const s: Spec = { fz, kind: KINDS[fz % KINDS.length]!, ground: 3000 + Math.floor(r() * 12), sex: r() < 0.5 ? "f" : "m", start: r() < 0.5 ? 0 : r(), press: PRESS[Math.floor(r() * PRESS.length)]!, time: TIMES[Math.floor(r() * TIMES.length)]! };
  if (process.env.PRESS) s.press = process.env.PRESS as Press; if (process.env.TIME) s.time = process.env.TIME as Time; if (process.env.KIND) s.kind = process.env.KIND as Kind; return s;
}

// ---- What is held. ----
const MOVE = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"], KEYS = [...MOVE, "ShiftLeft", "ShiftRight", "Space", "KeyQ", "KeyE"];
interface Hands { keys: Set<string>; px: number; py: number; a: boolean; lt: number; rt: number; ls: boolean; sx: number; sy: number; /** Look this way (the mouse), or leave the camera alone. */ yaw: number | null }
const none = (): Hands => ({ keys: new Set(), px: 0, py: 0, a: false, lt: 0, rt: 0, ls: false, sx: 0, sy: 0, yaw: null });
const yawOf = (dx: number, dz: number): number => Math.atan2(-dx, -dz);

/** The course as a way to follow: where somebody is along it and where it goes next. */
class Way {
  readonly P: [number, number][]; readonly len: number[] = [0]; s = 0;
  constructor(c: Course) { this.P = c.path.length > 1 ? c.path : [c.path[0]!, [c.path[0]![0], c.path[0]![1] + 20]]; for (let i = 1; i < this.P.length; i++) this.len.push(this.len[i - 1]! + Math.hypot(this.P[i]![0] - this.P[i - 1]![0], this.P[i]![1] - this.P[i - 1]![1])); }
  get total(): number { return this.len[this.len.length - 1]!; }
  along(s: number): [number, number] { const P = this.P; let i = 1; while (i < P.length - 1 && this.len[i]! < s) i++; const u = Math.max(0, Math.min(1, (s - this.len[i - 1]!) / Math.max(1e-6, this.len[i]! - this.len[i - 1]!))); return [P[i - 1]![0] + (P[i]![0] - P[i - 1]![0]) * u, P[i - 1]![1] + (P[i]![1] - P[i - 1]![1]) * u]; }
  find(x: number, z: number): number { let best = 1e9, at = this.s; const P = this.P; for (let i = 1; i < P.length; i++) { const ax = P[i - 1]![0], az = P[i - 1]![1], ex = P[i]![0] - ax, ez = P[i]![1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / Math.max(1e-9, ex * ex + ez * ez))), s = this.len[i - 1]! + t * (this.len[i]! - this.len[i - 1]!), d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (s >= this.s - 0.5 && s <= this.s + 3 && d < best) { best = d; at = s; } } return (this.s = Math.max(this.s, at)); }
  toward(at: V, ahead = 1.2): number { const [tx, tz] = this.along(Math.min(this.total, this.find(at.x, at.z) + ahead)); return yawOf(tx - at.x, tz - at.z); }
}
interface Ctx { n: number; /** Seconds of play so far, the game's and by the clock. */ t: number; wall: number; p: Person; c: Course; way: Way }
type Presser = (x: Ctx) => Hands;

/** At a pace, as a player would: keys for a walk and a run, the pad's stick between. */
function goAt(h: Hands, pace: number): void { if (pace > 3.5) { h.keys.add("KeyW"); h.keys.add("ShiftLeft"); } else if (pace > 1.4) h.py = pace > 2.5 ? 1 : 0.75; else if (pace > 0.05) h.keys.add("KeyW"); }

/** The course followed by keys, the jump key at its marks (as course.ts does). `wander`: at the end he walks and runs about. */
function follower(r: () => number, wander: boolean): Presser {
  let marks: { s: number; what: string; lead: number[]; done: boolean; tries: number; last: number }[] | null = null, busyWas = false, jumpUntil = -1, jn = 0, turnAt = 0, yaw = 0, pace = 1.25, nextJump = 3;
  return ({ t, p, c, way }) => {
    const h = none(), w = p.walker; marks ??= c.marks.map((m) => ({ ...m, lead: m.what === "thing" ? [0.8 + 0.12 * (r() * 2 - 1), 0.3 + 0.25 * (r() * 2 - 1)] : [0.1 + 0.05 * (r() * 2 - 1), 0.12 + 0.06 * (r() * 2 - 1)], done: false, tries: 0, last: -9 }));
    const s = way.find(p.at.x, p.at.z), jump = (): void => { jumpUntil = t + 0.1; };
    const about = (still: number): void => { if (t > turnAt) { turnAt = t + 2 + 3 * r(); yaw = r() * 7; pace = r() < still ? 0 : r() < 0.5 ? 1.25 : 5; } h.keys.clear(); h.py = 0; h.yaw = yaw; goAt(h, pace); if (t > nextJump) { jump(); nextJump = t + 2 + 4 * r(); } };
    if (c.keys) { const k = c.keys(t), l = Math.hypot(k.x, k.z); if (l > 0.05) { h.yaw = yawOf(k.x, k.z); goAt(h, l); } while (c.jumps && jn < c.jumps.length && t >= c.jumps[jn]!) { jump(); jn++; } if (wander && t > (c.secs ?? 6)) about(0.1); }
    else if (s >= way.total - 0.35) { if (wander) about(0.2); }
    else if (t >= (c.wait ?? 0)) { let v0 = c.pace; for (const [from, to] of c.paces ?? []) if (s >= from) v0 = to; h.yaw = way.toward(p.at, 0.6 + 0.25 * v0); goAt(h, v0);
      const v = Math.hypot(w.vel.x, w.vel.z), busy = Boolean(p.climb?.busy || w.act), m = marks.find((k) => !k.done);
      if (m) { const gap = m.s - s, lead = m.what === "thing" ? (v < 2 ? m.lead[0]! : 0.42 * v + m.lead[1]!) : m.lead[0]! + (v > 2.1 ? (5 / 30) * v : (7 / 30) * Math.max(1.3, v)) + (v > 2.1 ? m.lead[1]! - 0.1 : 0); if (gap < -0.6 || m.tries >= 4 || (busy && !busyWas && gap < lead + 0.3)) m.done = true; else if (gap <= lead && !busy && t - m.last >= 0.5) { jump(); m.tries++; m.last = t; } }
      busyWas = busy; }
    if (t < jumpUntil) h.keys.add("Space"); return h;
  };
}

function presser(kind: Press, seed: number): Presser {
  const r = rand(seed), pick = <T,>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!, between = (a: number, b: number): number => a + (b - a) * r(); r(); r();
  /* Now and then the mouse turns the view back along the course, so that random keys still meet its things. */ let lookAt = 0; const look = (h: Hands, x: Ctx): Hands => { if (x.wall >= lookAt) { lookAt = x.wall + between(2, 8); h.yaw = x.way.toward(x.p.at, 2) + (r() < 0.3 ? between(-3.1, 3.1) : between(-0.3, 0.3)); } return h; };
  switch (kind) {
    case "plain": return follower(r, true);
    case "mash": { const names = [...KEYS, "padA", "padLS"], left = names.map(() => Math.ceil(between(1, 10))), on = names.map(() => false); return (x) => { const h = none(); names.forEach((k, i) => { if (--left[i]! <= 0) { left[i] = Math.ceil(between(1, 10)); on[i] = !on[i]; } if (on[i]) { if (k === "padA") h.a = true; else if (k === "padLS") h.ls = true; else h.keys.add(k); } }); return look(h, x); }; }
    case "allheld": { let next = between(2, 6), until = 0, off: string[] = []; return (x) => { if (x.wall > next) { next = x.wall + between(2, 6); until = x.wall + between(0.05, 1.5); off = KEYS.filter(() => r() < 0.4); } const h = none(); for (const k of KEYS) if (x.wall >= until || !off.includes(k)) h.keys.add(k); h.a = true; return look(h, x); }; }
    case "opposite": { let next = 0, set: string[] = []; return (x) => { if (x.wall >= next) { next = x.wall + between(0.1, 3); set = [...pick([["KeyW", "KeyS"], ["KeyA", "KeyD"], ["KeyW", "KeyS", "KeyA"], ["KeyA", "KeyD", "KeyW"], ["KeyW", "KeyS", "KeyA", "KeyD"], ["ArrowUp", "KeyS"], ["KeyW"], ["KeyS"]])]; if (r() < 0.5) set.push("ShiftLeft"); if (r() < 0.3) set.push("Space"); } const h = none(); for (const k of set) h.keys.add(k); return look(h, x); }; }
    case "jumpspam": { let next = 0, set: string[] = [], even = false; return (x) => { if (x.wall >= next) { next = x.wall + between(0.5, 4); set = [...pick([["KeyW"], ["KeyW", "ShiftLeft"], ["KeyW", "ShiftLeft"], [], ["KeyS"], ["KeyA"], ["KeyW", "KeyD", "ShiftLeft"]])]; } even = !even; const h = none(); for (const k of set) h.keys.add(k); if (even) h.keys.add("Space"); return look(h, x); }; }
    case "taps": { let flip = false; return (x) => { const h = none(); flip = !flip; if (flip && r() < 0.6) h.keys.add(pick(KEYS)); if (flip && r() < 0.1) h.a = true; return look(h, x); }; }
    case "spin": { let ang = r() * 7, rate = 1, size = 1, next = 0, touch = false, last = 0, shift = false; return (x) => { if (x.wall >= next) { next = x.wall + between(2, 6); rate = between(0.5, 5) * (r() < 0.5 ? 1 : -1); size = r() < 0.6 ? 1 : between(0.15, 1); touch = r() < 0.3; shift = r() < 0.3; } ang += rate * 2 * Math.PI * (x.wall - last); last = x.wall; const h = none(), a = Math.sin(ang) * size, b = Math.cos(ang) * size; if (touch) { h.sx = a; h.sy = b; } else { h.px = a; h.py = b; } if (shift) h.keys.add("ShiftLeft"); if (r() < 0.015) h.keys.add("Space"); return look(h, x); }; }
    case "noise": return (x) => { const h = none(), a = r() * 7, s = r(); if (r() < 0.7) { h.px = Math.sin(a) * s; h.py = Math.cos(a) * s; } else { h.sx = Math.sin(a) * s; h.sy = Math.cos(a) * s; } h.ls = r() < 0.05; if (r() < 0.02) h.a = true; return look(h, x); };
    case "hold": { const which = pick(["KeyW", "KeyW Shift", "KeyS", "KeyA", "KeyD Shift", "KeyW KeyD", "Space", "KeyW Space", "KeyQ", "pad", "stick", "padls"]), a = r() * 7; return () => { const h = none(); if (which === "pad" || which === "padls") { h.px = Math.sin(a); h.py = Math.cos(a); h.ls = which === "padls"; } else if (which === "stick") { h.sx = Math.sin(a); h.sy = Math.cos(a); } else for (const k of which.split(" ")) h.keys.add(k === "Shift" ? "ShiftLeft" : k); return h; }; }
    case "mixed": { let next = 0, now = none(), drift = r() * 7; return (x) => { if (x.wall >= next) { next = x.wall + between(0.2, 3); now = none(); if (r() < 0.5) { const d = pick([["KeyW"], ["KeyS"], ["KeyA"], ["KeyD"], ["KeyW", "KeyA"], ["KeyW", "KeyD"], ["KeyS", "KeyA"], ["KeyS", "KeyD"], []]); for (const k of d) now.keys.add(k); if (r() < 0.4) now.keys.add("ShiftLeft"); } else { const a = r() * 7, s = r() < 0.25 ? between(0, 0.2) : r() < 0.5 ? 1 : r(); now.px = Math.sin(a) * s; now.py = Math.cos(a) * s; now.ls = r() < 0.1; } if (r() < 0.05) now.keys.add("KeyQ"); } const h: Hands = { ...now, keys: new Set(now.keys) }; if (!h.px && !h.py) { drift += between(-0.3, 0.3); h.px = Math.sin(drift) * 0.06; h.py = Math.cos(drift) * 0.06; } if (r() < 0.012) h.keys.add("Space"); if (r() < 0.004) h.a = true; if (r() < 0.002) h.keys.add("KeyE"); if (r() < 0.003) h.rt = 1; return look(h, x); }; }
    case "switch": { let next = 0, now: Presser | null = null; return (x) => { if (!now || x.wall >= next) { next = x.wall + between(2, 7); now = presser(pick(PRESS.filter((k) => k !== "switch")), Math.floor(r() * 4294967296)); } return now(x); }; }
  }
}

/** Seconds by the clock between frames. */
function clock(time: Time, r: () => number): () => { wall: number; hidden: boolean } {
  let t = 0, stall = 4 + 10 * r(), hid = false; const hide = 10 + 35 * r();
  return () => { let wall = time === "s20" ? 0.05 : time === "s10" ? 0.1 : time === "random" ? 0.004 + 0.096 * r() : 1 / 60, hidden = false; if (time === "stalls") { if (!hid && t >= hide) { wall = 5; hidden = hid = true; } else if (t >= stall) { wall = 1; stall = t + 6 + 12 * r(); } } t += wall; return { wall, hidden }; };
}

// ---- What is seen each frame, and what is wrong with it. ----
interface Seen { t: number; dt: number; at: V; J: V[]; finite: boolean; act: string; actId: string; busy: boolean; kind: string; loose: boolean; swim: boolean; falling: boolean; off: boolean; deck: V; gap: (p: V) => number; knee: number; elbow: number; want: V; open: boolean; jumped: boolean; keys: string; /** A fault's: no jump is to be remembered. */ forget?: boolean }
export interface Rec { fz: number; kind: Kind; ground: number; sex: Sex; start: number; press: Press; time: Time; t: number; name: string; ugly: boolean; value: number; act: string; at: number[]; hips: number[]; keys: string[]; why?: string; worst?: { act: string; key: string; tenth: number } }
const UGLY = new Set(["jolt", "flew-up"]);
const LIMBS = [[6, 7], [7, 8], [10, 11], [11, 12], [13, 14], [14, 15], [16, 17], [17, 18]] as const;

class Watch {
  readonly recs: Rec[] = []; private readonly eps = new Map<string, { for: number; gone: number; fired: boolean }>(); private prev: Seen | null = null; private prev2: Seen | null = null; private readonly ring: string[] = []; private readonly speeds: [number, number][] = []; private actFor = 0; private actWas = ""; private fallFor = 0; private dirWas: number | null = null; private base: number | null = null; private jumpT = -9; private n = 0;
  constructor(private readonly sp: Spec, private readonly lowest: number, private readonly rest: number[], private readonly run: number) {}
  report(name: string, s: Seen, value: number, why?: string): void {
    this.recs.push({ ...this.sp, t: +s.t.toFixed(3), name, ugly: UGLY.has(name), value: Number.isFinite(value) ? +value.toFixed(3) : -1, act: s.act, at: s.at.toArray().map((v) => +v.toFixed(2)), hips: s.J[0]!.toArray().map((v) => +v.toFixed(2)), keys: this.ring.slice(-10), ...(why && { why }) });
  }
  /** Once for each episode: when it has held for more than `need` seconds; again only after half a second without it. */
  private when(name: string, is: boolean, s: Seen, value: number, need = 0, why?: string): void {
    let e = this.eps.get(name); if (!e) this.eps.set(name, (e = { for: 0, gone: 9, fired: false }));
    if (is) { e.for += s.dt; e.gone = 0; if (!e.fired && e.for > need) { e.fired = true; this.report(name, s, value, why); } } else { e.gone += s.dt; e.for = 0; if (e.gone > 0.5) e.fired = false; }
  }
  frame(s: Seen): void {
    const a = this.prev, b = this.prev2, J = s.J, dt = s.dt; this.n++; this.ring.push(s.keys); if (this.ring.length > 10) this.ring.shift(); if (s.jumped) this.jumpT = s.t; if (s.forget) this.jumpT = -9;
    const finite = s.finite && Number.isFinite(s.at.x + s.at.y + s.at.z) && J.every((v) => Number.isFinite(v.x + v.y + v.z)); this.when("nan", !finite, s, 0); if (!finite) return;
    this.when("below-ground", s.at.y < this.lowest - 1, s, this.lowest - s.at.y);
    this.fallFor = s.falling ? this.fallFor + dt : 0; this.when("long-fall", this.fallFor > 5, s, this.fallFor);
    if (s.actId !== this.actWas) { this.actWas = s.actId; this.actFor = 0; } this.actFor += dt; this.when("act-too-long", Boolean(s.actId) && this.actFor > 10, s, this.actFor);
    const gp = s.gap(s.at), gh = s.gap(J[0]!), gd = s.gap(J[4]!);
    this.when("point-in-solid", gp < -0.3, s, -gp, 0.5); this.when("hips-in-solid", gh < -0.3, s, -gh, 0.5); this.when("head-in-solid", gd < -0.3, s, -gd, 0.5);
    let worst = 0, which = 0; LIMBS.forEach(([i, k], n) => { const d = J[i]!.distanceTo(J[k]!) / this.rest[n]! - 1; if (Math.abs(d) > Math.abs(worst)) { worst = d; which = n; } }); this.when("limb-length", Math.abs(worst) > 0.05, s, worst, 0, `joints ${LIMBS[which]!.join("-")}`);
    const onGround = !s.loose && !s.busy && !s.swim && !s.falling && !s.act, hipsOff = Math.hypot(J[0]!.x - s.at.x, J[0]!.z - s.at.z); this.when("body-off-point", onGround && this.n > 20 && hipsOff > 0.25, s, hipsOff);
    this.when("joint-limit", this.n > 20 && (s.knee > 2 || s.elbow > 2), s, Math.max(s.knee, s.elbow), 0.1, `knee ${s.knee.toFixed(0)} elbow ${s.elbow.toFixed(0)} degrees over`);
    if (a) {
      const moved = s.at.clone().sub(a.at).sub(s.deck); this.when("teleport", moved.length() > 12 * dt + 0.5, s, moved.length());
      this.speeds.push([Math.hypot(moved.x, moved.z), dt]); if (this.speeds.length > 60) this.speeds.shift(); let d = 0, t = 0; for (let i = this.speeds.length - 1; i >= 0 && t < 0.25; i--) { d += this.speeds[i]![0]; t += this.speeds[i]![1]; } const speed = t >= 0.25 ? d / t : 0; this.when("too-fast", speed > this.run * 1.25, s, speed);
      // The way asked for held, on open flat ground, and nothing comes of it.
      const want = Math.hypot(s.want.x, s.want.z), dir = want > 0.5 ? Math.atan2(s.want.x, s.want.z) : null, held = dir !== null && this.dirWas !== null && Math.abs(Math.atan2(Math.sin(dir - this.dirWas), Math.cos(dir - this.dirWas))) < 0.35; if (!held) this.dirWas = dir; this.when("stuck-way-open", held && onGround && s.open && Math.hypot(moved.x, moved.z) / dt < 0.1, s, want, 2);
      // A pose held in the air: no joint moves against the hips. Hanging from an edge is not it.
      let most = 0; for (let i = 1; i < J.length; i++) most = Math.max(most, Math.hypot(J[i]!.x - J[0]!.x - a.J[i]!.x + a.J[0]!.x, J[i]!.y - J[0]!.y - a.J[i]!.y + a.J[0]!.y, J[i]!.z - J[0]!.z - a.J[i]!.z + a.J[0]!.z)); this.when("pose-held-in-air", s.off && !s.swim && s.kind !== "catch" && s.kind !== "lower" && most / dt < 0.005, s, s.at.y, 0.5);
    }
    if (a && b && this.n > 20 && s.t > 0.33) { let top = 0, bone = 0; for (let i = 0; i < J.length; i++) { const v1 = J[i]!.clone().sub(a.J[i]!).sub(s.deck).divideScalar(dt), v0 = a.J[i]!.clone().sub(b.J[i]!).sub(a.deck).divideScalar(a.dt), k = v1.sub(v0).length() / ((dt + a.dt) / 2) / PULL[i]!; if (k > top) { top = k; bone = i; } } this.when("jolt", top > 10, s, top, 0, `joint ${bone}`); }
    if (!s.off && !s.busy) this.base = s.at.y; else if (this.base !== null) this.when("flew-up", s.at.y - this.base > 3 && s.t - this.jumpT > 4, s, s.at.y - this.base);
    this.prev2 = a; this.prev = { ...s, at: s.at.clone(), J: J.map((v) => v.clone()), deck: s.deck.clone() };
  }
}

// ---- One go. ----
interface Opts { presser?: Presser; secs?: number; /** Called each frame, for pictures and for finding acts. */ each?: (s: Seen, p: Person, land: Land) => void; trace?: string[]; noEnd?: boolean; /** The course altered, for an act its seeds do not come to. */ tweak?: (c: Course) => void }
async function play(sp: Spec, o: Opts = {}): Promise<{ recs: Rec[]; secs: number; noOpen: boolean }> {
  const land = new Land(); if (sp.kind === "sWaterBoat") Object.assign(land, { waters: WET }); (land as unknown as { past: unknown }).past = (_o: V, _d: V, far: number) => far; /* the camera's last question of the town */
  const p = await body(sp.sex, land), c = make(sp.kind, sp.ground, sp.sex); o.tweak?.(c); land.set(c);
  listeners.clear(); Object.assign(padNow, { x: 0, y: 0, a: false, lt: 0, rt: 0, ls: false }); const controls = new Controls({ addEventListener: () => {}, setPointerCapture: () => {} } as unknown as HTMLElement); controls.mode = sp.sex === "f" ? "her" : "him";
  const cam = new THREE.PerspectiveCamera(), car = { speed: 0, steered: 0 }, way = new Way(c), r = rand(mixSeed(sp.fz, 2)), w = p.walker, S = p.body.head.skeleton;
  // Where he starts: the start, or somewhere along the way that is not a brink.
  let s0 = 0; if (sp.start > 0) { const rs = rand(mixSeed(sp.fz, 3)); for (let k = 0; k < 12; k++) { const s = (k ? rs() : sp.start) * way.total, [x, z] = way.along(s), y = land.top(x, z); if ([[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]].every(([dx, dz]) => Math.abs(land.top(x + dx!, z + dz!) - y) < 0.3)) { s0 = s; break; } } }
  const [x0, z0] = way.along(s0), [x1, z1] = way.along(s0 + 1); way.s = s0; const face = Math.hypot(x1 - x0, z1 - z0) > 0.01 ? Math.atan2(x1 - x0, z1 - z0) : 0; p.place(v3(x0, land.top(x0, z0), z0), face); p.step(0, { x: 0, y: 0 }); /* as main.ts does after putting somebody down */ w.want.set(0, 0, 0); controls.yaw = face + Math.PI;
  const k = p.climb as unknown as { under: unknown; stoodOn: unknown; up: boolean } | null; if (k) { k.under = null; k.stoodOn = null; k.up = Boolean(c.aboard) && s0 === 0; }
  let lowest = 0; if (c.h) for (let z = -5; z < way.total + 30; z += 0.5) for (let x = -12; x <= 12; x++) lowest = Math.min(lowest, c.h(x, z));
  const rest = LIMBS.map(([i, j]) => Math.hypot(S[i]!.at[0]! - S[j]!.at[0]!, S[i]!.at[1]! - S[j]!.at[1]!, S[i]!.at[2]! - S[j]!.at[2]!));
  const watch = new Watch(sp, lowest, rest, sp.sex === "m" ? 5.4 : 4.9), press = o.presser ?? presser(sp.press, mixSeed(sp.fz, 4)), tick = clock(sp.time, r);
  const J = S.map(() => v3()), q = new THREE.Quaternion(), tr = v3(), sc = v3(), deck = v3(), down = new Set<string>(); let t = 0, wall = 0, n = 0, spaceWas = false, climbId = 0, score: unknown = null, actWas = "", actN = 0, riding = -1;
  const fault = process.env.FAULT ? new Fault(process.env.FAULT) : null;

  const open = (dx: number, dz: number, far: number): boolean => { const a = p.at; /* level rays too: a thin fence slips between the samples below */ for (const s of [-0.3, 0, 0.3]) for (const h of [0.15, 0.5, 0.9, 1.4]) if (land.cast(v3(a.x + dz * s, a.y + h, a.z - dx * s), v3(dx, 0, dz), far + 0.3)) return false; for (let d = 0.3; d <= far; d += 0.3) for (const s of [-0.3, 0, 0.3]) { const x = a.x + dx * d + dz * s, z = a.z + dz * d - dx * s, h = land.cast(v3(x, a.y + 0.6, z), v3(0, -1, 0), 1.5); if (!h || Math.abs(0.6 - h.distance) > 0.1 || land.gap(v3(x, a.y + 1.2, z), true) < 0.2) return false; } return true; };
  /** One frame: the hands, the game's own input code, the step, and the look at what came of it. */
  const step = (hands: Hands, phase: "play" | "release" | "forward"): Seen => {
    const { wall: wdt, hidden } = tick(), dt = Math.min(0.05, wdt); /* main.ts: the loop's own bound */ wall += wdt; if (hidden) { send("blur"); down.clear(); }
    for (const key of down) if (!hands.keys.has(key)) { send("keyup", key); down.delete(key); } for (const key of hands.keys) if (!down.has(key)) { send("keydown", key); down.add(key); }
    Object.assign(padNow, { x: hands.px, y: hands.py, a: hands.a, lt: hands.lt, rt: hands.rt, ls: hands.ls }); controls.stick.x = hands.sx; controls.stick.y = hands.sy; if (hands.yaw !== null) controls.yaw = hands.yaw;
    const space = hands.keys.has("Space") || hands.a, jumped = space && !spaceWas; spaceWas = space;
    controls.update(dt, cam, car as never, land as never); controls.act(dt, cam, [p, p], land as never);
    if (c.moving) land.decks.move(t + dt);
    const before = p.at.clone();
    p.step(dt, { x: 0, y: 0 }); t += dt; n++;
    for (let b = 0; b < S.length; b++) J[b]!.fromArray(S[b]!.at).applyMatrix4(p.bones[b]!);
    const at = p.at.clone(), busy = Boolean(p.climb?.busy), climb = p.climb as unknown as { score: unknown; kind: string | null } | null, kind = busy ? climb!.kind! : "", swim = Boolean(w.swim?.on), act = busy ? kind : swim ? "swim" : (w.act ?? "");
    deck.set(0, 0, 0); if (c.moving) { const i = land.decks.under(before); if (i >= 0) riding = i; else if (!w.loose && !busy && !w.act) riding = -1; if (riding >= 0) deck.copy(land.decks.list[riding]!.moved); }
    if (climb && climb.score !== score) { score = climb.score; climbId++; } if (act !== actWas) { actWas = act; actN++; }
    let knee = 0, elbow = 0; for (const th of [13, 16]) { p.bones[th]!.decompose(tr, q, sc); const sh = J[th + 2]!.clone().sub(J[th + 1]!).applyQuaternion(q.invert()), a = S[th]!.at, b = S[th + 1]!.at, k = THREE.MathUtils.radToDeg(Math.atan2(-sh.z, -sh.y) - Math.atan2(-(b[2]! - a[2]!), -(b[1]! - a[1]!))), bend = k > 180 ? k - 360 : k < -180 ? k + 360 : k; knee = Math.max(knee, -bend, bend - 150); }
    for (const [a, b, d] of [[6, 7, 8], [10, 11, 12]] as const) elbow = Math.max(elbow, THREE.MathUtils.radToDeg(J[b]!.clone().sub(J[a]!).angleTo(J[d]!.clone().sub(J[b]!))) - 155);
    const under = land.cast(v3(at.x, at.y + 0.3, at.z), v3(0, -1, 0), 40), off = !swim && (!under || under.distance - 0.3 > 0.15) && (w.loose || Boolean(w.act) || busy);
    const want = w.want.clone(), wl = Math.hypot(want.x, want.z), sinking = at.y < before.y + deck.y - 0.5 * dt;
    const keys = [...hands.keys].join("+") + (hands.px || hands.py ? ` pad ${hands.px.toFixed(2)},${hands.py.toFixed(2)}` : "") + (hands.sx || hands.sy ? ` stick ${hands.sx.toFixed(2)},${hands.sy.toFixed(2)}` : "") + (hands.a ? " A" : "") + (hands.ls ? " LS" : "") + (hands.rt ? " RT" : "");
    const seen: Seen = { t, dt, at, J: J.map((v) => v.clone()), finite: p.bones.every((m) => m.elements.every(Number.isFinite)) && Number.isFinite(w.vel.x + w.vel.y + w.vel.z + w.yaw), act, actId: busy ? `c${climbId}` : w.act && !swim ? `w${actN}` : "", busy, kind, loose: w.loose, swim, falling: w.act === "fall" || ((kind === "fall" || w.loose || Boolean(w.act)) && sinking), off, deck: deck.clone(), gap: (v) => land.gap(v), knee, elbow, want, open: wl > 0.5 && open(want.x / wl, want.z / wl, 1.2), jumped, keys };
    fault?.apply(seen, phase);
    watch.frame(seen); o.each?.(seen, p, land);
    o.trace?.push(`${t.toFixed(3)} dt ${dt.toFixed(3)} at ${at.x.toFixed(2)},${at.y.toFixed(2)},${at.z.toFixed(2)} hips ${J[0]!.x.toFixed(2)},${J[0]!.y.toFixed(2)},${J[0]!.z.toFixed(2)} head y ${J[4]!.y.toFixed(2)} v ${Math.hypot(w.vel.x, w.vel.z).toFixed(2)} act ${act || "-"}${w.loose ? " loose" : ""}${w.idle ? " idle" : ""} gap point ${land.gap(at).toFixed(2)} hips ${land.gap(J[0]!).toFixed(2)} | ${keys}`);
    return seen;
  };
  let last: Seen | null = null, noOpen = false; const secs = o.secs ?? 60;
  try {
    while (t < secs) { last = step(press({ n, t, wall, p, c, way }), "play"); if (watch.recs.some((x) => x.name === "nan")) return { recs: watch.recs, secs: t, noOpen }; }
    if (!o.noEnd) {
      // All let go: within three seconds they stand.
      const end = t + 3, trail: { t: number; p: V }[] = [], ride = v3(); while (t < end) { last = step(none(), "release"); ride.add(last.deck); trail.push({ t, p: last.at.clone().sub(ride) }); }
      const from = trail.find((x) => x.t >= end - 0.5)!, moved = from.p.distanceTo(trail[trail.length - 1]!.p), L = last!;
      if (L.busy || (w.act && !L.swim) || moved > (L.swim ? 0.1 : 0.05) || (!L.swim && !w.idle)) watch.report("no-stand", L, moved, `busy ${L.busy} act ${w.act} idle ${w.idle} swim ${L.swim} moved ${moved.toFixed(2)} m in the last 0.5 s`);
      // Then forward for three seconds, the way being open; or each of eight ways where none is.
      const ways = Array.from({ length: 8 }, (_, i) => [Math.sin(w.yaw + (i * Math.PI) / 4), Math.cos(w.yaw + (i * Math.PI) / 4)] as const), free = ways.find(([x, z]) => open(x, z, 1.5)); noOpen = !free; let got = false;
      for (const [dx, dz] of free ? [free] : ways) { const until = t + 3, h = none(); h.keys.add("KeyW"); h.yaw = yawOf(dx, dz); let went = 0; while (t < until) { const was: V = last!.at; last = step(h, "forward"); went += Math.hypot(last.at.x - was.x - last.deck.x, last.at.z - was.z - last.deck.z); } if (went > 0.2) { got = true; break; } }
      if (!got) watch.report("stuck-for-good", last!, 0, free ? "an open way, and no movement" : "no open way found, and none of eight moved him");
    }
  } catch (e) { const err = e as Error, s = last ?? ({ t, act: "", at: p.at.clone(), J: J.map((v) => v.clone()) } as unknown as Seen); watch.report("error", s, 0, `${err.message} | ${(err.stack ?? "").split("\n").slice(1, 4).map((x) => x.trim()).join(" ")}`); }
  return { recs: watch.recs, secs: t, noOpen };
}

/** FAULT=<name>: written once into what the detectors are shown, from the fifth second on, for as long as that one needs. */
class Fault {
  private had = 0; private kept: V[] | null = null;
  constructor(private readonly name: string) { if (!["error", "nan", "below-ground", "long-fall", "teleport", "point-in-solid", "hips-in-solid", "head-in-solid", "act-too-long", "limb-length", "body-off-point", "joint-limit", "too-fast", "stuck-way-open", "pose-held-in-air", "jolt", "flew-up", "no-stand", "stuck-for-good"].includes(name)) throw new Error(`no such fault: ${name}`); }
  apply(s: Seen, phase: string): void {
    if (s.t < 5) return; const had = this.had, once = had === 0;
    if (this.name === "no-stand") { if (phase === "release") s.busy = true; return; }
    if (this.name === "stuck-for-good") { if (phase === "forward") { this.kept ??= [s.at.clone()]; s.at.copy(this.kept[0]!); s.deck.set(0, 0, 0); } return; }
    this.had += s.dt; const stand = (): void => { s.busy = s.loose = s.swim = s.falling = s.off = false; s.act = s.actId = s.kind = ""; };
    switch (this.name) {
      case "error": if (once) throw new Error("injected fault"); break;
      case "nan": if (once) s.at.x = NaN; break;
      case "below-ground": if (once) s.at.y -= 30; break;
      case "long-fall": if (had < 7) s.falling = true; break;
      case "teleport": if (once) s.at.x += 5; break;
      case "point-in-solid": if (had < 1) s.at.y -= 1; break;
      case "hips-in-solid": if (had < 1) s.J[0]!.y = -0.5; break;
      case "head-in-solid": if (had < 1) s.J[4]!.y = -0.5; break;
      case "act-too-long": if (had < 12) s.actId = "stuck-act"; break;
      case "limb-length": if (once) s.J[8]!.x += 0.2; break;
      case "body-off-point": if (had < 1) { stand(); s.J[0]!.x += 0.4; } break;
      case "joint-limit": if (had < 1) s.knee = 40; break;
      case "too-fast": if (had < 1) s.at.x += 9 * had; break;
      case "stuck-way-open": if (had < 3) { stand(); this.kept ??= [s.at.clone()]; s.at.copy(this.kept[0]!); s.want.set(0, 0, 1.25); s.open = true; s.deck.set(0, 0, 0); } break;
      case "pose-held-in-air": if (had < 1.5) { this.kept ??= s.J.map((v) => v.clone()); s.J.forEach((v, i) => v.copy(this.kept![i]!)); s.off = true; s.swim = false; s.kind = ""; } break;
      case "jolt": if (once) s.J[8]!.y += 0.6; break;
      case "flew-up": if (had < 1) { s.at.y += 4; s.off = true; s.forget = true; } break;
    }
  }
}

// ---- Tables. ----
function table(goes: { sp: Spec; secs: number }[], recs: Rec[]): string {
  const out: string[] = [], hours = (f: (s: Spec) => boolean): number => goes.filter((x) => f(x.sp)).reduce((a, b) => a + b.secs, 0) / 3600;
  for (const ugly of [false, true]) {
    const l = recs.filter((r) => r.ugly === ugly), names = [...new Set(l.map((r) => r.name))].sort(), all = hours(() => true);
    out.push(`\n${ugly ? "UGLY" : "BREAKS"}: ${l.length} in ${goes.length} goes, ${all.toFixed(3)} h of play, ${(l.length / all).toFixed(1)} an hour; goes with one: ${new Set(l.map((r) => r.fz)).size}`, "by name                  count  per hour  goes  first seed");
    for (const n of names) { const m = l.filter((r) => r.name === n); out.push(`  ${n.padEnd(22)} ${String(m.length).padStart(5)} ${(m.length / all).toFixed(1).padStart(9)} ${String(new Set(m.map((r) => r.fz)).size).padStart(5)}  ${m[0]!.fz}`); }
    for (const [title, key] of [["kind of ground", "kind"], ["way of pressing", "press"], ["way of time", "time"]] as const) { out.push(`by ${title} (per hour, of play in that ${key})`); const keys = [...new Set(goes.map((x) => x.sp[key]))].sort(); out.push(keys.map((k) => { const h = hours((s) => s[key] === k), m = l.filter((r) => r[key] === k).length; return `  ${String(k)} ${(m / h).toFixed(0)}`; }).join(key === "kind" ? "" : "\n")); }
  }
  return out.join("\n");
}

// ---- The acts, and a key at the worst moment of each. ----
const isAct: Record<string, (s: Seen, p: Person) => boolean> = {
  hop: (s) => s.act === "hop", leap: (s) => s.act === "leap", runjump: (s) => s.act === "runjump", vault: (s) => /^(vault|hurdle|slide)$/.test(s.kind), climb: (s) => /^(climb|mount)$/.test(s.kind), hang: (s, p) => s.kind === "catch" || (s.kind === "climb" && ((p.climb as unknown as { hold: { high: number } | null }).hold?.high ?? 0) > 1.9), climbdown: (s) => s.kind === "lower", fall: (s, p) => p.walker.act === "fall", land: (s, p) => { const j = p.walker.jumping; return Boolean(j && j.since >= j.lasts) || s.kind === "fall"; } };
const WHERE: Record<string, Kind[]> = { hop: ["jump"], leap: ["jump"], runjump: ["gap", "jump"], vault: ["sFenceRun", "fence"], climb: ["wall", "chainUp", "sBinRoof"], hang: ["sGapUp", "sEdgeGrab", "wall"], climbdown: ["sEdge", "drop", "sHole"], fall: ["drop", "sEdge", "sHole", "hopgap", "gap", "beam", "sLedge"], land: ["drop", "jump", "gap"] };
const HITS = ["jump", "back", "side", "release", "runrelease"] as const; type Hit = (typeof HITS)[number];
const baseSpec = (kind: Kind, ground: number, sex: Sex): Spec => ({ fz: 500000 + KINDS.indexOf(kind) * 100 + (ground - 3000) * 2 + (sex === "m" ? 1 : 0), kind, ground, sex, start: 0, press: "plain", time: "s60" });
interface Base { sp: Spec; from: number; to: number }
/** No seed of the jump course walks (and a walking jump at a drop is a climb down): the leap is that course walked. */
const TWEAK: Record<string, (c: Course) => void> = { leap: (c) => { c.keys = () => ({ x: 0, z: 1.25 }); c.jumps = [2.5]; } };
/** The first course and seed, followed plainly, that has the act in it, and when. */
async function findBase(act: string): Promise<Base | null> {
  for (const kind of WHERE[act]!) for (let ground = 3000; ground < 3012; ground++) for (const sex of ["f", "m"] as const) {
    const sp = baseSpec(kind, ground, sex); let from = -1, to = -1, over = false; await play(sp, { presser: follower(rand(mixSeed(sp.fz, 4)), false), secs: 14, noEnd: true, tweak: TWEAK[act], each: (s, p) => { if (over) return; if (isAct[act]!(s, p)) { if (from < 0) from = s.t; to = s.t; } else if (from >= 0) over = true; } });
    if (from >= 0 && to - from >= 0.05) return { sp, from, to };
  }
  return null;
}
async function hit(act: string, b: Base, key: Hit, tenth: number, trace?: string[]): Promise<Rec[]> {
  const base = follower(rand(mixSeed(b.sp.fz, 4)), false), when = b.from + tenth / 10, lasts = key === "jump" ? 0.1 : 1;
  const press: Presser = (x) => { const h = base(x); if (x.t < when - 1e-6 || x.t >= when + lasts) return h; const walk = (): void => { for (const k of MOVE) h.keys.delete(k); h.py = h.px = 0; };
    if (key === "jump") { if (x.t < when + 0.02) h.keys.delete("Space"); else h.keys.add("Space"); } else if (key === "back") { walk(); h.keys.add("KeyS"); } else if (key === "side") { walk(); h.keys.add(tenth % 2 ? "KeyA" : "KeyD"); } else if (key === "release") { walk(); h.keys.clear(); } else { h.keys.delete("ShiftLeft"); if (h.py) { h.py = 0; h.keys.add("KeyW"); } } return h; };
  const got = await play(b.sp, { presser: press, secs: b.to + 4, trace, tweak: TWEAK[act] }); return got.recs.map((r) => ({ ...r, worst: { act, key, tenth } }));
}

/** The 4 s about a moment: twelve pictures, or a film, from behind and from the side. */
async function draw(sp: Spec, at: number, how: "sheet" | "film", file: string): Promise<void> {
  const W = 260, H = 300, from = at - 2, to = at + 2, shots: [Uint8Array[], Uint8Array[]] = [[], []]; let skin: Skin | null = null, back: Look | null = null, side: Look | null = null, next = from, eye = v3(1e9, 0, 0);
  const raw = `${file}.rgb`, fd = how === "film" ? fs.openSync(raw, "w") : 0, row = new Uint8Array(W * 2 * H * 3); let frames = 0;
  await play(sp, { each: (s, p, land) => { if (s.t < next || s.t > to || (how === "sheet" && shots[0].length >= 12)) return; next = s.t + (how === "sheet" ? 4 / 12 : 1 / 31); skin ??= new Skin(p); back ??= new Look(W, H, land.touch); side ??= new Look(W, H, land.touch);
    if (how === "sheet" || Math.hypot(p.at.x - eye.x, p.at.z - eye.z) > 1.6 || Math.abs(p.at.y - eye.y) > 0.8) { eye = p.at.clone(); const f = v3(Math.sin(p.yaw), 0, Math.cos(p.yaw)), mid = v3(p.at.x, p.at.y + 0.95, p.at.z); back.aim(mid.clone().addScaledVector(f, -5).setY(mid.y + 1), mid, 3); side.aim(mid.clone().add(v3(f.z * 5.5, 0.4, -f.x * 5.5)), mid, 3); }
    const A = back.frame(skin), B = side.frame(skin); if (how === "sheet") { shots[0].push(A.slice()); shots[1].push(B.slice()); } else { for (let y = 0; y < H; y++) { row.set(A.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6); row.set(B.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6 + W * 3); } fs.writeSync(fd, row); frames++; } } });
  if (how === "sheet") { while (shots[0].length % 12) { shots[0].push(shots[0][shots[0].length - 1]!); shots[1].push(shots[1][shots[1].length - 1]!); } sheet(file, [...shots[0], ...shots[1]], W, H, 12); }
  else { fs.closeSync(fd); const k = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W * 2}x${H}`, "-r", "30", "-i", raw, "-c:v", "libx264", "-pix_fmt", "yuv420p", file]); if (k.status !== 0) console.log(String(k.stderr)); fs.unlinkSync(raw); }
  console.log(`${file}: ${frames || shots[0].length} frames about ${at} s`);
}

// ---- The commands. ----
const [cmd = "run", a1, a2, a3] = process.argv.slice(2);
page();
const firstOf = (recs: Rec[]): Rec | undefined => recs.find((r) => (process.env.BREAK ? r.name === process.env.BREAK : !r.ugly)) ?? recs[0];
/** Every 0.05 s of the three seconds before. */
const tell = (trace: string[], until: number): void => { let next = until - 3; for (const line of trace) { const t = parseFloat(line); if (t >= next && t <= until + 1e-3) { console.log(line); next = t + 0.049; } else if (Math.abs(t - until) < 6e-4) console.log(line); } };
if (cmd === "run") {
  const many = Number(a1 ?? 20), first = Number(process.env.FIRST ?? 500000), goes: { sp: Spec; secs: number }[] = [], recs: Rec[] = [], t0 = Date.now(); let shut = 0;
  if (first < 500000 || first + many > 600000) throw new Error("fuzz seeds are 500000 to 599999");
  for (let i = 0; i < many; i++) { const sp = spec(first + i), got = await play(sp); goes.push({ sp, secs: got.secs }); recs.push(...got.recs); if (got.noOpen) shut++; if (process.env.TELL) console.log(`${sp.fz} ${sp.kind} ${sp.ground} ${sp.sex} ${sp.press} ${sp.time}: ${got.recs.map((r) => `${r.name}@${r.t}`).join(" ") || "-"}`); }
  if (a2) fs.writeFileSync(a2, JSON.stringify({ goes: goes.map((x) => ({ ...x.sp, secs: +x.secs.toFixed(2) })), records: recs }));
  console.log(table(goes, recs)); console.log(`\nat the end no open way was found in ${shut} goes`); console.error(`${many} goes in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
} else if (cmd === "one") {
  const sp = spec(Number(a1)), trace: string[] = [], got = await play(sp, { trace });
  console.log(JSON.stringify(sp)); for (const r of got.recs) console.log(JSON.stringify(r));
  const first = firstOf(got.recs);
  if (process.env.ALL) { console.log("ALL"); for (const l of trace) console.log(l); }
  else if (process.env.TRACE && first) { console.log(`--- 3 s before ${first.name} at ${first.t}`); tell(trace, first.t); }
  if ((a2 === "sheet" || a2 === "film") && a3) await draw(sp, first ? first.t : 5, a2, a3);
} else if (cmd === "worst") {
  const recs: Rec[] = [], told: string[] = []; let goes = 0; const t0 = Date.now();
  for (const act of Object.keys(isAct)) { const b = await findBase(act); if (!b) { told.push(`${act}: no course found that produces it`); console.log(told[told.length - 1]); continue; } const many = Math.min(30, Math.ceil((b.to - b.from) * 10) || 1), mine: Rec[] = [];
    for (const key of HITS) for (let k = 0; k < many; k++) { mine.push(...(await hit(act, b, key, k))); goes++; }
    recs.push(...mine); const names = new Map<string, number>(); for (const r of mine) names.set(r.name, (names.get(r.name) ?? 0) + 1); told.push(`${act.padEnd(10)} ${b.sp.kind} ${b.sp.ground} ${b.sp.sex}, ${b.from.toFixed(2)} to ${b.to.toFixed(2)} s, ${many * HITS.length} goes: ${[...names].map(([n, c]) => `${n} ${c}`).join(", ") || "nothing"}`); console.log(told[told.length - 1]); }
  if (a1) fs.writeFileSync(a1, JSON.stringify({ acts: told, goes, records: recs })); console.log(`${goes} goes, ${recs.length} records`); console.error(`${((Date.now() - t0) / 1000).toFixed(0)} s`);
} else if (cmd === "worstone") {
  const b = await findBase(a1!); if (!b) throw new Error("no course for that act"); const trace: string[] = [], recs = await hit(a1!, b, a2 as Hit, Number(a3), trace);
  console.log(JSON.stringify(b)); for (const r of recs) console.log(JSON.stringify(r)); const first = firstOf(recs);
  if (process.env.TRACE) tell(trace, first?.t ?? b.from + Number(a3) / 10 + 1);
}
