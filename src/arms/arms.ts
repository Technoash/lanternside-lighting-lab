// Weapons in the lab: who holds what, what the player asks of it, the eye behind it, rounds on their way, and what all of that stirs up.
// main.ts asks for `before` once the player's wishes are known, `after` once everybody has moved and the camera stands, and takes what the
// rays and the lamps should know from here.
import * as THREE from "three";
import type { Controls } from "../app/controls.js";
import { BASE } from "../app/follow.js";
import type { PadButton } from "../app/pad.js";
import type { LabSound } from "../audio/lab.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import type { Person } from "../town/person.js";
import { footOf } from "../town/surfaces.js";
import type { Town } from "../town/town.js";
import { TownField } from "./field.js";
import { Hud } from "./hud.js";
import { KITS } from "./kits.js";
import { Cases, Marks } from "./litter.js";
import { Lobs } from "./lobs.js";
import { Prop } from "./prop.js";
import { Range } from "./range.js";
import { Rig, type Kit } from "./rig.js";
import { Flight, strew, zeroed, type Met } from "./shot.js";
import { Kind, Sparks } from "./sparks.js";
import { kick, spread } from "./spec.js";
import { Dice } from "./spring.js";
import { Jolt, WIRE } from "../police/jolt.js";
import { LOADS, thrown, type Load } from "./throwing.js";
const clamp = THREE.MathUtils.clamp, UP = new THREE.Vector3(0, 1, 0);
interface Slot { kit: Kit; prop: Prop; mag: number; spare: number; /** One is in the barrel. */ loaded: boolean; /** A case is in there that has not been thrown out yet. */ spent?: boolean; heat: number; lift: number }
export interface Asks { fire: boolean; aim: boolean }
/** A grenade from the key going down to the weapon being back: what was held before it, whether the key is still down, and how much of its fuse has gone. */ interface Cook { load: Load; back: string | null; held: boolean; soft: boolean; live: boolean; t: number }
interface Air { f: Flight; was: THREE.Vector3; tracer: boolean; own: boolean }
export class Arms {
  /** What the mouse and a controller hold down now. Scripts may set it too. */ readonly ask: Asks = { fire: false, aim: false }; readonly pad: Asks = { fire: false, aim: false }; /** Through the eyes of whoever is played. */ first = false; readonly sparks = new Sparks(); readonly marks: Marks; readonly cases: Cases; readonly field: TownField; readonly hud = new Hud(); readonly lobs: Lobs; readonly range: Range; cook: Cook | null = null; private lb = false; readonly slots = new Map<string, Slot>(); order: string[] = ["rifle", "carbine", "smg", "shotgun", "sniper", "marksman", "pistol", "knife", "bat", "fists", "baton", "stun", "torch"]; /** The torch is on. */ private lit = false; private readonly jolt = new Jolt();
  private readonly rigs = new Map<Person, Rig>(); id: string | null = null; private next: string | null = null; private who: Person | null = null; private readonly air: Air[] = []; private wait = 0; private burst = 0; private rest = 9; private pressed = false; private hot = 0; private shotT = 9; private readonly aimAt = new THREE.Vector3(); private near = 1 / 40; private readonly dice = new Dice(33); private hiding: { skin: THREE.Mesh; whole: THREE.BufferGeometry; less: THREE.BufferGeometry; off: THREE.Object3D[] } | null = null; private count = 0; private sprint = 0; private readonly eyeWas = new THREE.Vector3(); private wisps = 0; ms = 0;
  constructor(private readonly v: Viewer, private readonly town: Town, private readonly controls: Controls, private readonly people: Person[], private readonly sound: LabSound, private readonly note: (t: string) => void) {
    this.field = new TownField(town); this.marks = new Marks(v, town); this.cases = new Cases(v, town); town.root.add(this.marks.mesh, this.cases.root); this.sparks.lit = (at) => (v.day.sunElevation > -1 && !town.cast(at, v.day.sunDirection, 120) ? 1 : 0); this.sparks.under = (at) => { const f = town.floor(at.x, at.z, at.y + 0.05, 6); return f ? f.y : -1e9; }; this.cases.onLand = (at, hard, mat, plastic) => this.say("case", at, { hard, floor: SOFT.has(footOf(mat)) ? "soft" : "hard", of: plastic ? "shell" : "brass" }); this.lobs = new Lobs(v, this.field, this.sparks, this.marks, this.cases, sound, (w, at, x) => this.say(w, at, x), town.root); this.range = new Range(v, town, this.field, this.sparks, this.cases, (w, at, x) => this.say(w, at, x)); this.lobs.onBlast = (at, load, reaches) => { if (load === "frag") this.range.blast(at, reaches); if (load !== "smoke") this.heard(at, 60); }; this.listen(v.renderer.domElement);
  }
  // ---- What the player asks ----
  /** Whether it is they who hold something up and look along it: a face shows that. */ aims(p: Person): boolean { return this.id !== null && (this.ask.aim || this.pad.aim) && this.played === p; }
  private get played(): Person | null { const m = this.controls.mode; return this.people[m === "her" ? 0 : m === "him" ? 1 : -1] ?? null; }
  private listen(el: HTMLElement): void {
    const held = (): boolean => document.pointerLockElement === el, { input } = this.controls;
    const lock = (): void => { try { void (el.requestPointerLock({ unadjustedMovement: true } as never) as unknown as Promise<void> | undefined)?.catch(() => el.requestPointerLock()); } catch { /* Turned by dragging, then. */ } };
    input.on("click", (c) => { if (c.down && !c.locked) { if (this.played && (this.id || this.first)) lock(); } else if (c.button === 0) this.ask.fire = c.down; else if (c.button === 2) this.ask.aim = c.down; }); el.addEventListener("contextmenu", (e) => { if (this.id || held()) e.preventDefault(); });
    document.addEventListener("pointerlockchange", () => { if (!held()) this.ask.fire = this.ask.aim = false; }); input.on("drag", (d) => { if (d.by !== "locked") return; const k = 0.0021 * this.fine; this.controls.turn(-d.x * k, -d.y * k); });
    input.on("wheel", (by) => { if (!this.played || !this.id) return; const l = this.order, i = l.indexOf(this.next ?? this.id); this.equip(l[(i + (by > 0 ? 1 : l.length - 1)) % l.length]!); });
  }
  /** A key that the table has for the hands. One that is held is told when it comes up. */
  key(code: string, down = true): void {
    if (code === "KeyG") { this.nade(down); return; } if (!down || !this.played) return; const n = /^Digit([0-9])$/.exec(code);
    if (n) { const id = this.order[(Number(n[1]) + 9) % 10]; if (id) this.equip(id === this.id ? null : id); return; }
    switch (code) { case "KeyH": this.equip(null); break; case "KeyV": this.view(!this.first); break; case "KeyR": this.reload(); break; case "KeyT": this.play("inspect"); break; case "KeyN": this.play("check"); break; case "KeyQ": this.jab(); break; case "KeyX": this.nextNade(); }
  }
  get onFoot(): boolean { return this.played !== null; }
  /** A controller's button, if it means something with a weapon in hand. */
  press(b: PadButton): boolean {
    if (!this.played) return false; if (b === "rb") { const l = this.order, i = this.id ? l.indexOf(this.next && this.next !== "none" ? this.next : this.id) : -1; this.equip(l[(i + 1) % l.length]!); return true; } if (b === "rs") { this.view(!this.first); return true; } if (!this.id) return false;
    if (b === "x") this.reload(); else if (b === "b") this.jab(); else if (b === "left") this.equip(null); else if (b === "right") this.nextNade(); else return b === "lt" || b === "rt" || b === "lb"; return true;
  }
  /** A narrower lens turns slower: the same push of the hand moves the picture as far. */ get fine(): number { const s = this.now?.kit.model.sights, a = clamp(this.rig?.handling?.up.x ?? 0, 0, 1), M = this.first && s?.kind === 2 ? s.power! : 1; return Math.tan((this.v.camera.fov * Math.PI) / 360) / Math.tan((BASE * Math.PI) / 360) / (1 + (M - 1) * a * a); }
  /** Their hands are wanted for something else: a bicycle, or keeping afloat. */ taken: (p: Person) => string | null = () => null; /** Why not, said when it is asked for: "" where the hands are only busy for a moment. */ private busy(p: Person): boolean { const why = this.taken(p); if (why) this.note(why); return why !== null; } private later: string | null = null;
  nextNade(): void { if (!this.cook) this.note(`${KITS[this.lobs.next()]!().spec.name}: ${this.lobs.bag[this.lobs.load]}`); }
  /** The key or button for a grenade goes down, or comes up. Down, the pin is out and the arm goes back; its fuse burns for as long as it is kept. */
  nade(down: boolean, quiet = false): void {
    const c = this.cook; if (!down) { if (c) c.held = false; return; } const p = this.played, L = this.lobs, h = this.rig?.handling; if (c || !p || (quiet ? this.taken(p) !== null : this.busy(p)) || this.next) return; if (L.bag[L.load] <= 0) { L.next(); if (L.bag[L.load] <= 0) { this.note("Nothing left to throw"); return; } } if (this.id && h?.busy && !h.free) return;
    this.cook = { load: L.load, back: this.id, held: true, soft: false, live: false, t: 0 }; if (this.id && h) { this.next = L.load; h.play("away", 1.7); } else this.take(L.load);
  }
  /** One of them in hand, once a frame. */
  private cooking(dt: number, r: Rig, s: Slot): void {
    const c = this.cook, h = r.handling!; if (!c) return; if (c.live) { c.t += dt; if (c.t >= LOADS[c.load].fuse && s.prop.on) { s.prop.show(false); this.lobs.bag[c.load]--; this.lobs.go(c.load, new THREE.Vector3().setFromMatrixPosition(r.weapon)); this.done(); return; } } if (!c.held && h.name === "ready") { c.soft = this.ask.aim || this.pad.aim; h.play(c.soft ? "toss" : "throw"); }
  }
  /** Back to whatever was in the hands before. */ private done(): void { const b = this.cook?.back ?? null; this.cook = null; this.take(b); if (b) this.rig!.handling!.play("draw", 1.3); }
  private lobbed(r: Rig, s: Slot): void {
    const c = this.cook!, p = this.who!, at = new THREE.Vector3().setFromMatrixPosition(r.weapon), eye = new THREE.Vector3().setFromMatrixPosition(r.eye), to = at.clone().sub(eye), l = to.length(), w = this.field.cast(eye, to.divideScalar(l), l + 0.05); if (w) at.copy(eye).addScaledVector(to, Math.max(0, w.distance - 0.06)); const v = p.walker.vel, way = this.aimAt.clone().sub(eye); if (way.length() < 12) way.setLength(12); way.add(eye).sub(at); s.prop.show(false); this.lobs.bag[c.load]--; this.lobs.throw(c.load, at, new THREE.Quaternion().setFromRotationMatrix(M0.extractRotation(r.weapon)), thrown(LOADS[c.load], way, new THREE.Vector3(v.x, Math.max(0, v.y), v.z), c.soft), c.t); c.live = false;
  }
  view(first: boolean): void { this.first = first; this.v.gpu?.hold(); this.controls.cut(); this.v.reset(); }
  slot(id: string): Slot { let s = this.slots.get(id); if (!s) { const kit = KITS[id]!(), prop = new Prop(this.v, kit.model), S = kit.model.sights, way = new THREE.Vector3(...S.front).sub(new THREE.Vector3(...S.rear)); this.town.root.add(prop.root); s = { kit, prop, mag: kit.spec.mag, spare: kit.spec.spare, loaded: true, heat: 0, lift: zeroed(kit.spec.round, (S.rear[1] + (way.y / way.z) * (kit.model.muzzle[2] - S.rear[2]) - kit.model.muzzle[1]) / 1000, kit.spec.zero) }; this.slots.set(id, s); } return s; }
  /** Take one up, or put away what is held. */
  equip(id: string | null): void { if ((id && !KITS[id]) || this.cook) return; if (id && this.played && this.busy(this.played)) { this.later = id; return; } if (id === this.id && !this.next) return; const rig = this.rig; if (!this.id || !rig?.handling) { this.next = null; if (id) this.take(id); return; } this.next = id ?? "none"; if (rig.handling.name !== "away") { rig.handling.play("away"); } }
  private ranged = false; private take(id: string | null): void { const p = this.played; if (!p) return; if (id && !this.ranged) { this.ranged = true; if (this.range.build(p.at)) { const d = this.range.from.clone().sub(p.at), a = Math.atan2(-d.x, -d.z) - this.controls.yaw, q = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4; this.note(`There are targets up, ${Math.round(Math.hypot(d.x, d.z))} m ${["ahead", "to the left", "behind", "to the right"][q]}`); }; } let r = this.rigs.get(p); if (!r) this.rigs.set(p, (r = new Rig(p))); if (this.id) this.slot(this.id).prop.show(false); this.id = id; this.who = p; if (!id) { r.has.to = 0; return; } const s = this.slot(id); r.take(s.kit); r.has.to = 1; r.on = (e) => this.event(e); r.handling!.play("draw"); s.prop.hidden.clear(); s.prop.show(true); this.lit = false; this.wait = 0; this.burst = 0; }
  get rig(): Rig | null { return this.who ? (this.rigs.get(this.who) ?? null) : null; }
  private get now(): Slot | null { return this.id ? this.slots.get(this.id)! : null; }
  play(name: string): void { const h = this.rig?.handling; if (h && this.id && (h.free || !h.busy) && !this.next) h.play(name); }
  /** The quick blow: with the butt, with what is in hand, or with bare hands. */ private jab(): void { if (!this.id) { this.equip("fists"); this.wants = "on"; } else if (this.now?.kit.spec.blow) this.wants = "hard"; else this.play("strike"); }
  reload(): void { const h = this.rig?.handling, s = this.now; if (!h || !s || h.busy || this.next || s.spare <= 0 || s.mag >= s.kit.spec.mag) return; h.play(s.kit.spec.one ? "open" : s.loaded && s.mag > 0 ? "reload" : "empty"); }
  // ---- What the hands have done ----
  private event(e: string): void {
    const s = this.now, h = this.rig?.handling; if (!s || !h) return; if (e === "seat") { const take = Math.min(s.kit.spec.mag - s.mag, s.spare, s.kit.spec.one ? 1 : 99); s.mag += take; s.spare -= take; } if (e === "back" && s.spent) { s.spent = false; const v = this.who!.walker.vel; if (s.kit.brass) this.eject(this.rig!, s, new THREE.Vector3(v.x, 0, v.z)); } if (e === "home") { s.loaded = s.mag > 0; h.locked = false; }
    if (e === "cocked" && this.cook) { const v = this.who!.walker.vel; this.cook.live = true; h.play("ready"); s.prop.hidden.add("spoon").add("pin"); this.lobs.spoon(this.rig!.weapon, new THREE.Vector3(v.x, 0, v.z)); return; } if (e === "throw" && this.cook) { this.lobbed(this.rig!, s); return; } if ((e === "end throw" || e === "end toss") && this.cook) { this.done(); return; }
    if (e === "end away") { const to = this.next; this.next = null; this.take(to === "none" ? null : to); return; } if (e === "end open" || e === "end load") { h.play(s.mag < s.kit.spec.mag && s.spare > 0 && !this.ask.fire && !this.pad.fire ? "load" : "shut"); return; } if (e === "hit") this.strike(h.name); if (e === "lever" && this.id === "torch") this.lit = !this.lit; if (!e.startsWith("end") && !(s.kit.spec.how === "pump" && (e === "back" || e === "home"))) this.say(e, this.rig!.weapon);
  }
  /** Something a hand would feel, or a chest: a shot, a blow, a bang. */ onFeel: (what: string, at: THREE.Vector3, weapon: string | null) => void = () => {};
  private say(what: string, at: THREE.Matrix4 | THREE.Vector3, values: Record<string, number | string> = {}): void { const p = at instanceof THREE.Matrix4 ? new THREE.Vector3().setFromMatrixPosition(at) : at; if (what === "shot" || what === "boom" || what === "bang" || what === "punch" || what === "thud") this.onFeel(what, p, this.id); this.sound.engine?.cue(`arms.${what}`, { at: { x: p.x, y: p.y, z: p.z }, values: { weapon: this.id ?? "", ...values } }); }
  /** What is asked for next, and how far into the run of blows that follow on from each other. */ private wants: "" | "on" | "hard" = ""; private nth = 0; private since = 9; private heavy = false;
  /** Hitting with it: one blow after another for as long as they are asked for, and a slow hard one on the other button. One asked for early waits its turn. */
  private fight(dt: number, r: Rig, s: Slot): void {
    const h = r.handling!, fire = this.ask.fire || this.pad.fire, hard = this.ask.aim || this.pad.aim; this.since += dt; if (fire && !this.pressed) this.wants = "on"; if (hard && !this.heavy) this.wants = "hard"; this.pressed = fire; this.heavy = hard; if (!h.clip && fire) this.wants ||= "on"; if (!this.wants || this.next || r.has.x < 0.8 || h.name === "away" || !h.free) return; if (this.since > 1.1) this.nth = 0;
    const run = ["one", "two", "three"].filter((n) => s.kit.moves[n]), n = this.wants === "hard" ? "hard" : run[this.nth++ % run.length]!; if (this.wants === "hard") this.nth = 0; this.wants = ""; this.since = 0; h.play(n);
  }
  /** A blow at the moment it lands. What it sweeps is looked along with a few rays, and the nearest thing in its way is what it meets: nothing leads it there. */
  private strike(how: string): void {
    const r = this.rig!, s = this.now!, h = r.handling!, B = s.kit.spec.blow ?? { reach: 1.35, wide: 0.05, gives: 90, stands: 0.06 }, o = new THREE.Vector3().setFromMatrixPosition(r.eye), hard = how === "hard", wide = hard ? (B.edge ? 0.03 : B.wide * 0.3) : B.wide, dir = how === "two" ? 1 : -1; let best: { hit: NonNullable<ReturnType<TownField["cast"]>>; d: THREE.Vector3 } | null = null; this.field.me = this.who;
    for (const k of [0, -0.5, 0.5, -1, 1]) { const d = new THREE.Vector3(Math.sin(k * wide), -0.06 - dir * k * wide * 0.25, -Math.cos(k * wide)).normalize().transformDirection(r.eye), hit = this.field.cast(o, d, B.reach); if (hit && (!best || hit.distance < best.hit.distance - 0.06)) best = { hit, d }; } if (!best) return;
    const { hit, d } = best, n = hit.normal.dot(d) > 0 ? hit.normal.clone().negate() : hit.normal, kind = this.field.kind(hit.mat), solid = kind !== "body" && kind !== "cloth" && !SOFT.has(kind), way = new THREE.Vector3(dir, 0.05, -0.55).transformDirection(r.eye).lerp(d, hard || !s.kit.spec.blow ? 1 : 0.4).normalize(), m: Met = { at: o.clone().addScaledVector(d, hit.distance), normal: n, way, kind, mat: hit.mat, speed: hard ? 10 : 6, did: "stopped", gave: B.gives * (hard ? 1.8 : 1), ...(hit.what !== undefined && { what: hit.what }) };
    h.meet(B.stands * (hard ? 1.5 : 1), [solid ? 2.2 : 0.6, dir * (solid ? -5 : -1.5) * (hard ? 0.3 : 1), 0], solid ? 0.8 : 0.35); this.sparks.impact(m, s.kit.spec.id === "bat" ? 0.5 : B.edge ? 0.3 : 0.2); this.say(B.edge && !solid ? "cut" : s.kit.spec.id === "fists" ? "punch" : "thud", m.at, { surface: kind }); if (B.edge && solid) this.say("cut", m.at); this.struck(m);
  }
  // ---- Once a frame ----
  before(dt: number): void {
    const c = this.controls, p = this.played, t0 = performance.now(); this.ms = 0; if (this.who && this.who !== p) { const r = this.rigs.get(this.who); if (r?.kit) { r.take(null); r.has.set(0); } if (this.id) this.slots.get(this.id)!.prop.show(false); this.id = this.next = this.cook = null; this.hide(null); this.who = null; } if (!p) { c.pad.fine = 1; this.hud.show(false); return; }
    if (this.taken(p) !== null) { if (this.id) { const id = this.cook ? this.cook.back : this.id; this.cook = null; this.next = null; this.take(null); this.rig!.has.set(0); this.rig!.take(null); if (id) this.later = id; } } else if (this.later) { const id = this.later; this.later = null; if (!this.id) this.equip(id); }
    if (!this.id && this.rig?.kit && this.rig.has.x < 0.02 && this.rig.has.to === 0) this.rig.take(null); const r = this.rig, s = this.now, asks = this.ask, held = c.pad.held, armed = this.id !== null, lb = held.has("lb"); if (lb !== this.lb) { this.lb = lb; this.nade(lb, true) /* on a bicycle or at a wheel that button is for something else */; } this.pad.aim = armed && held.has("lt"); this.pad.fire = armed && held.has("rt"); c.pad.fine = armed ? this.fine : 1; const aim = asks.aim || this.pad.aim, fire = asks.fire || this.pad.fire; if (this.first || this.id) c.follow.look(0, 0); if (!r?.kit) return; const w = r.will;
    if (r.handling) { r.handling.hush = aim && c.fast && Math.hypot(p.walker.vel.x, p.walker.vel.z) < 0.3; const [x, y] = r.handling.due(dt); if (x || y) { c.turn(y, x); } }
    this.shotT += dt; const vel = p.walker.vel, go = Math.hypot(vel.x, vel.z), ahead = go > 0.5 ? (-vel.x * Math.sin(c.yaw) - vel.z * Math.cos(c.yaw)) / go : 0, runs = c.fast && go > 3.2 && ahead > 0.6 && !aim && !fire && this.shotT > 0.25; w.run = runs; w.up = this.first || aim || fire || this.shotT < 1.6 || (!!s?.kit.spec.blow && this.since < 2.5) || (r.handling?.busy ?? false); w.ease = !w.up; w.aim = aim && !!s && !s.kit.spec.blow; w.trigger = fire ? 1 : 0; w.crouch = 0; w.outside = !this.first;
    if (this.first || !w.up) { w.yaw = c.yaw; w.pitch = c.pitch; } else { const e = V0.setFromMatrixPosition(r.eye), d = V1.copy(this.aimAt).sub(e); if (e.lengthSq() < 1) { w.yaw = c.yaw; w.pitch = c.pitch; } else { w.yaw = Math.atan2(-d.x, -d.z); w.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); } }
    const long = (r.kit.model.long / 1000) * 0.92 + 0.12, h = w.up ? this.town.block(V0.setFromMatrixPosition(r.eye), V1.set(0, 0, -1).transformDirection(r.eye), long, true) : null; w.wall = h && !aim ? clamp((long - h.distance) / 0.4, 0, 1) : 0; this.ms = performance.now() - t0;
  }
  after(dt: number): void {
    if (this.v.gpu) this.v.gpu.optic.scope = null; const t0 = performance.now(), cam = this.v.camera, p = this.played, r = this.rig, s = this.now; this.sparks.wind.copy(this.v.settings.wind ? V0.set(-0.5, 0.04, -0.28).multiplyScalar(this.v.settings.wind * 0.35) : V0.set(0, 0.04, 0));
    if (p && r?.kit && this.who === p) { this.eyes(dt, cam, p, r); if (s) { s.prop.heat = s.heat * 0.5; if (s.kit.model.joints.shell) { const h = r.handling!; if (h.name === "open" || (h.name === "load" && h.clipT < 0.37)) s.prop.hidden.delete("shell"); else s.prop.hidden.add("shell"); } if (this.id === "torch") { if (this.lit) s.prop.hidden.delete("shine"); else s.prop.hidden.add("shine"); } s.prop.put(r.weapon, r.handling!); if (this.jolt.on) { if (this.id === "stun") this.jolt.step(dt, r.weapon, this.sparks, p.at.y); else this.jolt.stop(); } this.sights(cam, r, s); this.trigger(dt, r, s, p); } else for (const x of this.slots.values()) if (x.kit === r.kit) x.prop.show(false); } else if (p && this.first) this.bare(dt, cam, p); else { this.hide(null); cam.near = 0.12; }
    this.fly(dt); this.lobs.step(dt); this.range.step(dt, cam.position); this.lobs.see(dt, cam); this.cases.step(dt); if (this.v.gpu) this.sparks.step(dt, cam.position, this.v.gpu.fx); this.eyeWas.copy(cam.position);
    this.hud.show(Boolean(p && s)); if (p && s && r?.handling) { const a = clamp(r.handling.up.x, 0, 1), half = this.off(s, r, p) / 1000, px = (Math.tan(half) / Math.tan((cam.fov * Math.PI) / 360)) * innerHeight * 0.5, gone = r.handling.busy || r.will.run || (this.first ? a > 0.35 : false) || r.will.wall > 0.5; this.hud.step(dt, { gap: gone ? -1 : px, name: s.kit.spec.name, mag: this.cook ? this.lobs.bag[this.cook.load] : s.kit.spec.blow ? null : s.mag, spare: this.cook || s.kit.spec.blow ? null : s.spare, low: !this.cook && s.mag <= s.kit.spec.mag * 0.25, extra: this.cook ? "" : `${KITS[this.lobs.load]!().spec.name} ${this.lobs.bag[this.lobs.load]}`, dot: s.kit.spec.hip > 40 }); } this.ms += performance.now() - t0;
  }
  private off(s: Slot, r: Rig, p: Person): number { const v = p.walker.vel; return spread(s.kit.spec, clamp(r.handling!.up.x, 0, 1), Math.hypot(v.x, v.z), p.walker.loose && p.walker.act !== null, this.hot, r.will.crouch); }
  /** Where the camera stands: behind the sights, or over the shoulder. And what is in the middle of the picture. */
  private eyes(dt: number, cam: THREE.PerspectiveCamera, p: Person, r: Rig): void {
    const h = r.handling!, a = clamp(h.up.x, 0, 1); if (this.first) { r.seen.decompose(cam.position, cam.quaternion, V2); cam.fov = r.lens; cam.near = 0.045; this.hide(p); if (this.v.gpu) { const g = this.v.gpu, was = g.shot; g.shot = [this.near, 0.00012 + 0.00045 * a * a, was[2]!, was[3]!]; } }
    else { this.hide(null); cam.near = 0.12; cam.quaternion.multiply(Q0.setFromEuler(E.set(h.view.x.x * 0.8, h.view.y.x * 0.8, h.view.z.x, "YXZ"))); }
    this.controls.follow.aim = this.first ? 0 : a; cam.updateMatrixWorld(); const d = V1.set(0, 0, -1).transformDirection(cam.matrixWorld), o = V0.copy(cam.position); if (!this.first) o.addScaledVector(d, V2.setFromMatrixPosition(r.eye).sub(o).dot(d) + 0.4); this.field.me = p; const hit = this.field.cast(o, d, 400), far = (hit ? hit.distance : 400) + o.distanceTo(cam.position); this.near += (1 / Math.max(far, 1.2) - this.near) * (1 - Math.exp(-dt * 14)); this.aimAt.copy(cam.position).addScaledVector(d, Math.max(1 / this.near, 2.4));
  }
  /** A dot in its glass, or the world in a scope: where the weapon points it, and not where the eye would like it. */
  private sights(cam: THREE.PerspectiveCamera, r: Rig, s: Slot): void {
    const S = s.kit.model.sights, up = clamp(r.handling!.up.x, 0, 1); if (!this.first || !S.kind || !S.glass || !S.half || up < 0.25 || !this.v.gpu) return; const at = V0.set(...S.glass).multiplyScalar(0.001).applyMatrix4(r.weapon).clone(), way = V1.set(S.front[0] - S.rear[0], S.front[1] - S.rear[1], S.front[2] - S.rear[2]).normalize().transformDirection(r.weapon).clone(), light = 1 / (0.4 + this.v.day.exposure), off = V2.copy(cam.position).sub(at), back = -off.dot(way); off.addScaledVector(way, back); const right = V3.set(1, 0, 0).transformDirection(cam.matrixWorld), x = off.dot(right), y = off.dot(right.set(0, 1, 0).transformDirection(cam.matrixWorld));
    if (S.kind === 2) { this.v.gpu.optic.scope = { at, wide: S.half[0] / 1000, way, power: S.power! }; this.sparks.over.push([0, 0, 0, 0, x, y, back - (S.eye[2] - S.glass[2]) / 1000, 0, 5 * light, 0.35 * light, 0.12 * light, 1, Kind.scope, 0, 0, 0]); return; }
    const P = M0.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), g = Q4.set(at.x, at.y, at.z, 1).applyMatrix4(P), u = (g.x / g.w) * 0.5 + 0.5, v = (g.y / g.w) * 0.5 + 0.5, tall = ((S.half[1] / 1000 / g.w) * cam.projectionMatrix.elements[5]!) / 2, f = Q4.set(way.x, way.y, way.z, 0).applyMatrix4(P); if (f.w <= 0) return;
    this.sparks.over.push([u, v, S.half[0] / S.half[1], tall, (f.x / f.w) * 0.5 + 0.5, (f.y / f.w) * 0.5 + 0.5, 0.0008 * cam.projectionMatrix.elements[5]! / 2 + 0.0020, 0, 1.9 * light, 0.012 * light, 0.012 * light, 1, Kind.dot, 0, 0, 0]);
  }
  /** No weapon, but seen from the eyes. */ private bare(dt: number, cam: THREE.PerspectiveCamera, p: Person): void { this.hide(p); const c = this.controls; cam.near = 0.045; cam.fov = BASE; const f = V1.set(-Math.sin(c.yaw), 0, -Math.cos(c.yaw)), at = V0.copy(p.eyes).addScaledVector(f, 0.05), k = this.eyeWas.distanceTo(at) > 0.6 ? 1 : 1 - Math.exp(-dt * 26); cam.position.set(at.x, this.eyeWas.y + (at.y - this.eyeWas.y) * k, at.z); cam.rotation.set(c.pitch, c.yaw, 0, "YXZ"); }
  /** Nobody sees their own head from inside it. The rays still do: it has its shadow and its reflection. */
  private hide(p: Person | null): void {
    const skin = p?.root.children.find((c) => c.name === "skin") as THREE.Mesh | undefined, was = this.hiding; if (was && was.skin !== skin) { was.skin.parent?.traverse((o) => { o.userData.own = false; }); was.skin.geometry = was.whole; for (const o of was.off) o.visible = true; was.less.dispose(); this.hiding = null; } const x = this.v.gpu?.extras; if (!p || !skin) { if (x) x.only = null; return; }
    if (!this.hiding) { const f = p.body, m = f.head.meshes.find((q) => q.name === "skin")!, I = f.at(Uint32Array as never, m.index, 4) as Uint32Array, B = f.at(Uint8Array as never, m.bone, 1) as Uint8Array, keep: number[] = []; for (let t = 0; t < I.length; t += 3) if (B[t / 3] !== 3 && B[t / 3] !== 4) keep.push(I[t]!, I[t + 1]!, I[t + 2]!); const less = new THREE.BufferGeometry(); less.setAttribute("tint", skin.geometry.getAttribute("tint").clone()); less.setIndex(new THREE.BufferAttribute(new Uint32Array(keep), 1)); less.boundingSphere = skin.geometry.boundingSphere; const off = p.root.children.filter((c) => ["face", "eye", "eyes", "teeth", "tongue", "tear", "tears", "lashes", "mouth"].includes(c.name)); this.hiding = { skin, whole: skin.geometry, less, off }; skin.geometry = less; p.root.traverse((o) => { o.userData.own = true; }); }
    for (const o of this.hiding.off) o.visible = false; if (x) { x.reach[p.who]?.makeEmpty(); const n = this.people.map((q) => q.body.head.meshes.reduce((k, m) => k + m.index[1], 0)); x.only = p.who === 0 ? [n[0]!, n[1] ?? 0] : [0, n[0]!]; }
  }
  // ---- Shooting ----
  private trigger(dt: number, r: Rig, s: Slot, p: Person): void {
    if (s.kit.spec.how === "hand") { this.cooking(dt, r, s); return; } if (s.kit.spec.blow) { this.fight(dt, r, s); return; } const S = s.kit.spec, h = r.handling!, fire = this.ask.fire || this.pad.fire, gap = 60 / S.rate, first = fire && !this.pressed; this.pressed = fire; this.wait = Math.max(this.wait - dt, -dt); this.hot *= Math.exp(-dt * S.cool * (this.shotT < gap * 1.5 ? 0.25 : 1)); this.rest += dt; if (this.rest > 0.28) this.burst = 0; s.heat = Math.max(0, s.heat - dt * 0.035);
    if (s.heat > 0.12 && this.shotT > 0.12 && this.shotT < 5) { this.wisps -= dt; if (this.wisps <= 0) { this.wisps = 0.05; this.sparks.wisp(V0.set(...s.kit.model.muzzle).multiplyScalar(0.001).applyMatrix4(r.weapon), Math.min(1, s.heat * 2) * (1 - this.shotT / 5)); } }
    const ready = !h.busy && !this.next && r.has.x > 0.9 && !r.will.run && r.will.wall < 0.6; if (fire && h.busy && h.free && h.name !== "away" && h.name !== "reload" && h.name !== "empty") h.stop();
    // One that is worked by hand is worked as soon as the kick has gone out of it, trigger or no trigger.
    if (ready && (s.spent || (S.how === "pump" && !s.loaded)) && s.mag > 0 && this.shotT > (S.how === "pump" ? 0.14 : 0.32)) { h.play("cycle"); return; }
    if (S.id === "stun") { if (first && ready && !this.jolt.on) this.wired(r, s); return; }
    if (!fire || !ready || !(S.how === "auto" ? true : first) || this.wait > 0) return; if (h.running > 0.35) return;
    if (s.spent && s.mag > 0) return; if (!s.loaded || s.mag <= 0) { if (first) { this.say("dry", r.weapon); this.wait = 0.2; if (s.spare > 0) this.reload(); } return; }
    this.wait += gap; if (this.wait < 0) this.wait = gap; this.shoot(r, s, p);
  }
  /** The stun gun: two darts to what is in the middle of the picture, if it is near enough. */
  private wired(r: Rig, s: Slot): void {
    const from = new THREE.Vector3(...s.kit.model.muzzle).multiplyScalar(0.001).applyMatrix4(r.weapon), d = this.aimAt.clone().sub(from).normalize(), hit = this.field.cast(from, d, WIRE), at = from.clone().addScaledVector(d, hit ? hit.distance : WIRE); if (!hit) at.y = Math.max(this.sparks.under(at) + 0.02, at.y - 1.1); const what = hit?.what as { at?: THREE.Vector3 } | undefined;
    this.jolt.fire(from, at, hit && this.field.kind(hit.mat) === "body" && what?.at ? { at: what.at } : null); r.handling!.shot(0.006, 0, () => this.dice.soft()); this.shotT = 0; s.mag--; if (s.mag <= 0) s.mag = s.kit.spec.mag; this.say("jolt", from); this.say("lever", from); if (hit) this.struck({ at, normal: hit.normal, way: d, kind: this.field.kind(hit.mat), mat: hit.mat, speed: 50, did: "stopped", gave: 40, ...(hit.what !== undefined && { what: hit.what }) });
  }
  private shoot(r: Rig, s: Slot, p: Person): void {
    const S = s.kit.spec, h = r.handling!, m = s.kit.model, W = r.weapon, a = clamp(h.up.x, 0, 1), A = a * a * (3 - 2 * a), muzzle = new THREE.Vector3(...m.muzzle).multiplyScalar(0.001).applyMatrix4(W), eye = new THREE.Vector3().setFromMatrixPosition(r.eye), line = V1.set(m.sights.front[0] - m.sights.rear[0], m.sights.front[1] - m.sights.rear[1], m.sights.front[2] - m.sights.rear[2]).normalize().clone().transformDirection(W), side = new THREE.Vector3(1, 0, 0).transformDirection(W), bore = new THREE.Vector3(0, 0, -1).transformDirection(W);
    // At the eye a round goes where the sights point, raised by what the drop needs; from the hip, to what is in the middle of the picture.
    line.applyAxisAngle(side, s.lift); const o = muzzle.clone(), to = eye.clone().sub(muzzle).negate(), l = to.length(), wall = this.field.cast(eye, to.divideScalar(l), l); if (wall) o.copy(eye).addScaledVector(to, Math.max(0, wall.distance - 0.02)); const hip = this.aimAt.clone().sub(o).normalize(), way = hip.lerp(line, this.first ? A : 0).normalize(), off = this.off(s, r, p) / 1000, n = S.round.pellets ?? 1;
    for (let i = 0; i < n; i++) { const d = strew(way, off, this.dice); if (S.round.cone) strew(d.clone(), S.round.cone, this.dice, d); this.air.push({ f: new Flight(S.round, o, d), was: o.clone(), tracer: n === 1 && this.count % 4 === 0, own: true }); } this.count++;
    const [u, side_] = kick(S, this.burst, () => this.dice.soft()); h.shot(u / 1000, -side_ / 1000, () => this.dice.soft()); this.burst++; this.rest = 0; this.shotT = 0; this.hot = Math.min(S.most, this.hot + S.heat); s.heat = Math.min(1, s.heat + 0.022); s.mag--; if (s.mag <= 0) { s.loaded = false; h.locked = s.kit.open ?? false; } if (S.how === "bolt" || S.how === "pump") { s.loaded = false; s.spent = true; }
    const v = p.walker.vel, carried = new THREE.Vector3(v.x, 0, v.z); this.sparks.muzzle(muzzle, bore, carried, 1, this.first); this.sparks.add(Kind.puff, new THREE.Vector3(...m.eject).multiplyScalar(0.001).applyMatrix4(W), { v: side.clone().multiplyScalar(0.8).add(carried), size: 0.016, grow: 0.30, life: 0.42, ink: [0.6, 0.6, 0.62], a: 0.035, sun: 1, drag: 4, fall: -0.2 });
    if (s.kit.brass && (S.how === "auto" || S.how === "semi")) this.eject(r, s, carried); this.say("shot", muzzle, { indoors: this.sound.scene?.indoors ?? this.indoors(eye) }); this.say("mech", W); this.heard(muzzle, 32);
  }
  /** Whoever is about hears it. */ private heard(at: THREE.Vector3, far: number): void { for (const b of this.town.bodies) if (b.who !== this.who) b.hear?.(at, far); }
  /** A case out of the side, turning end over end. */
  eject(r: Rig, s: Slot, carried: THREE.Vector3): void { const m = s.kit.model, W = r.weapon, d = this.dice, at = new THREE.Vector3(...m.eject).multiplyScalar(0.001).applyMatrix4(W), v = new THREE.Vector3(...m.throwTo).normalize().transformDirection(W).multiplyScalar(2.7 + 0.7 * d.soft()).add(carried); v.x += d.soft() * 0.25; v.y += d.soft() * 0.3; v.z += d.soft() * 0.25; const q = new THREE.Quaternion().setFromRotationMatrix(M0.extractRotation(W)), spin = new THREE.Vector3(d.soft() * 6, 22 + 10 * d.soft(), d.soft() * 6).transformDirection(W).multiplyScalar(24 + 9 * d.soft()); this.cases.throw(s.kit.brass!, at, v, q, spin); }
  private roofed = 0; private roofT = 9; private indoors(at: THREE.Vector3): number { if (this.roofT > 0.5) { this.roofT = 0; this.roofed = this.town.cast(at, UP, 9) ? 1 : 0; } return this.roofed; }
  private fly(dt: number): void {
    this.roofT += dt; for (let i = this.air.length - 1; i >= 0; i--) { const x = this.air[i]!; x.was.copy(x.f.at); if (dt > 0) x.f.step(dt, this.field, this.dice, (m) => this.met(m), 700); const d = V0.copy(x.f.at).sub(x.was), l = d.length(); /* A streak as long as the shutter is open: faint for most, bright for one in four. */ if (l > 0.5 && x.f.gone > 9) { const cut = Math.min(l, 7) / 2; this.sparks.add(Kind.line, V1.copy(x.f.at).addScaledVector(d, -cut / l), { way: d.clone().divideScalar(l), long: cut, size: x.tracer ? 0.013 : 0.004, life: 0.001, ink: x.tracer ? [16, 6.5, 1.8] : [0.9, 0.85, 0.75] }); } if (x.f.done) this.air.splice(i, 1); }
  }
  private met(m: Met): void { this.sparks.impact(m); this.marks.of(m); this.say("impact", m.at, { surface: m.kind, did: m.did }); this.struck(m); }
  private struck(m: Met): void { const t = m.what as { struck?: (m: Met) => "hit" | "down" | void } | undefined; const how = t?.struck?.(m); if (how) this.hud.hit(how === "down"); else if (m.kind === "body") this.hud.hit(false); }
  /** Light that comes out of what is held: the torch's, from its glass the way it points. */ lamps(): DynamicLight[] { const s = this.now, r = this.rig; if (!s || !r?.kit || this.id !== "torch" || !this.lit) return []; return [{ position: new THREE.Vector3(...s.kit.model.muzzle).multiplyScalar(0.001).applyMatrix4(r.weapon), direction: new THREE.Vector3(0, 0, -1).transformDirection(r.weapon), colour: new THREE.Color(1, 0.96, 0.90), power: 22, cone: 0.90 }]; }
  instances(): Instance[] { const out: Instance[] = []; for (const s of this.slots.values()) out.push(...s.prop.instances()); out.push(...this.lobs.instances(), ...this.range.instances()); return out; }
}
const SOFT = new Set(["grass", "dirt", "sand", "mud", "snow", "carpet", "cloth", "foliage", "bark"]);
const [V0, V1, V2, V3] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], Q4 = new THREE.Vector4(), Q0 = new THREE.Quaternion(), E = new THREE.Euler(), M0 = new THREE.Matrix4();
