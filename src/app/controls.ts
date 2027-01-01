import * as THREE from "three";
import type { Town } from "../town/town.js";
import { glide } from "../town/glide.js";
import { BASE, Follow } from "./follow.js";
import { Pad } from "./pad.js";
import type { Car } from "./vehicles.js";
import type { Person } from "../town/person.js";
import type { Mounts } from "./mounts.js";
export type Move = "drive" | "walk" | "fly" | "her" | "him" | "air";
const DOWN = new THREE.Vector3(0, -1, 0);
/** What a lens takes in, up and down, in degrees: millimetres as cameras are labelled, on a sheet of four by three held whichever way the window is. */
export const lensOf = (mm: number, aspect: number): number => (Math.atan((aspect < 1 ? 17.3 : 13) / mm) * 360) / Math.PI;
export class Controls {
  /** Another lens than the usual, in millimetres, until it is put back. */ lens: number | null = null;
  readonly keys = new Set<string>(); /** A thumb's push, -1 to 1 each way; pushed right out it runs. */ readonly stick = { x: 0, y: 0 }; /** Where the camera that walks with nobody seen is going, 1 long, or nowhere. */ readonly walks = new THREE.Vector3(); mode: Move = "drive"; readonly follow = new Follow(); readonly pad = new Pad(); yaw = 0; pitch = -0.08; private orbit = 0; private lift = 0; private idle = 9; private vy = 0; private readonly chase = new THREE.Vector3(); private snap = true;
  constructor(el: HTMLElement) {
    addEventListener("keydown", (e) => { if ((e.target as HTMLElement).matches("input,select,button") && !e.code.startsWith("Key") && !e.code.startsWith("Arrow")) return; this.press(e.code); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); }); addEventListener("keyup", (e) => this.release(e.code)); addEventListener("blur", () => { this.keys.clear(); this.unseen.clear(); this.tapped.clear(); });
    let last: PointerEvent | null = null; el.addEventListener("pointerdown", (e) => { if (last || document.pointerLockElement /* it is turned by whoever holds it (arms/arms.ts) */) return; last = e; el.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur(); });
    el.addEventListener("pointermove", (e) => { if (!last || e.pointerId !== last.pointerId) return; const by = e.pointerType === "mouse" ? 1 : 1.35, dx = (e.clientX - last.clientX) * 0.0042 * by, dy = (e.clientY - last.clientY) * 0.0036 * by; last = e; if (this.mode === "drive") { this.orbit -= dx; this.lift = Math.max(-0.25, Math.min(1.1, this.lift + dy)); this.idle = 0; } else this.turn(-dx, -dy); }); for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, (e) => { if (last && (e as PointerEvent).pointerId === last.pointerId) last = null; });
  }
  /** Turn the view, whoever asks: a mouse, a thumb or a stick. */
  turn(x: number, y: number): void { if (this.mode === "her" || this.mode === "him") { this.follow.look(x, y); this.yaw = this.follow.yaw; this.pitch = this.follow.pitch; return; } this.yaw += x; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + y)); }
  axis(a: string[], b: string[]): number { return (a.some((k) => this.keys.has(k)) ? 1 : 0) - (b.some((k) => this.keys.has(k)) ? 1 : 0); }
  private get push(): number { return Math.min(1, Math.hypot(this.stick.x, this.stick.y)); }
  /** A click of the left stick runs flat out, until the stick is let go. */ private dash = false;
  get fast(): boolean { return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.push > 0.92 || this.dash; }
  private go(): number { return Math.max(-1, Math.min(1, this.axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) + this.stick.y + this.pad.move.y)); }
  private side(): number { return Math.max(-1, Math.min(1, this.axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) + this.stick.x + this.pad.move.x)); }
  /** Seconds since the player last turned the view. */ get looked(): number { return this.mode === "drive" ? this.idle : this.follow.looked; }
  /** Asked to get out while it still goes too fast: braking first, until somebody puts a foot down on the pedal again. */ halt = false; /** Whoever is to drive is still getting in; a foot on the pedal, put there since, is a sign to hurry. */ boarding: (() => void) | null = null; private eased = false; /** Looking behind, in a car. */ private back = false;
  cut(): void { this.snap = true; this.vy = 0; this.follow.cut(); }
  /** Pressed since the world last took a step, and of those the ones let go of again already: a tap between two pictures counts for one step, or on a slow computer half of all taps would do nothing. */ private readonly unseen = new Set<string>(); private readonly tapped = new Set<string>(); private readonly over = new Set<string>();
  press(k: string): void { if (!this.keys.has(k)) this.unseen.add(k); this.keys.add(k); this.tapped.delete(k); this.over.delete(k); } release(k: string): void { if (this.unseen.has(k)) this.tapped.add(k); else { this.keys.delete(k); this.over.delete(k); } }
  /** One step sees each tap. */ private taps(): void { for (const k of this.over) this.keys.delete(k); this.over.clear(); for (const k of this.tapped) this.over.add(k); this.tapped.clear(); this.unseen.clear(); }
  update(dt: number, cam: THREE.PerspectiveCamera, car: Car, town: Town): void { this.taps();
    this.walks.set(0, 0, 0);
    const pad = this.pad; pad.poll(dt); const push = Math.hypot(pad.move.x, pad.move.y); if (pad.held.has("ls") && push > 0.3) this.dash = true; else if (push < 0.3) this.dash = false; if (this.mode !== "her" && this.mode !== "him") cam.fov = this.lens === null ? BASE : lensOf(this.lens, cam.aspect);
    if (this.mode !== "drive" && (pad.look.x || pad.look.y)) { const t = pad.turn(dt); this.turn(t.x, t.y); }
    /* Nobody at the wheel: it rolls on until its own drag, or something in the way, has stopped it. */ if (this.mode !== "drive") { this.halt = false; if (car.speed || Math.abs(car.steered) > 1e-3) { const was = car.speed; car.drive(dt, 0, 0, false, town); /* Against something, with nobody to put it in reverse: hardly any of it comes back. */ if (car.speed * was < 0) car.speed *= 0.25; } }
    if (this.mode === "air") return; /* flying.ts */ const go = this.go(), side = this.side();
    if (this.mode === "drive") {
      if (pad.look.x || pad.look.y) { const t = pad.turn(dt); this.orbit += t.x; this.lift = Math.max(-0.25, Math.min(1.1, this.lift - t.y)); this.idle = 0; }
      const push = Math.max(-1, Math.min(1, go - pad.move.y + pad.gas - pad.brake)); if (push > 0.1) this.halt = false; if (!this.boarding) this.eased = false; else if (Math.abs(push) < 0.05) this.eased = true; else if (this.eased) this.boarding(); car.drive(dt, this.halt || this.boarding ? 0 : push, -Math.max(-1, Math.min(1, this.axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) + this.stick.x + pad.steer)), this.halt || this.keys.has("Space") || pad.held.has("a"), town); this.idle += dt; if (this.idle > 1.6 && Math.abs(car.speed) > 2) { this.orbit *= Math.exp(-dt * 2.2); this.lift *= Math.exp(-dt * 2.2); }
      /* Looking behind is for as long as it is held, and at once. */ const back = pad.held.has("b") || this.keys.has("KeyR"); if (back !== this.back) { this.back = back; this.snap = true; } const a = car.heading + this.orbit + (back ? Math.PI : 0), r = 5.6 + Math.min(1.6, Math.abs(car.speed) * 0.05), want = car.root.position.clone().add(new THREE.Vector3(Math.sin(a) * r * Math.cos(this.lift), 1.75 + Math.sin(this.lift) * r, Math.cos(a) * r * Math.cos(this.lift))), eye = car.root.position.clone().setY(car.root.position.y + 1.15), to = want.clone().sub(eye), d = to.length(), h = town.cast(eye, to.normalize(), d + 0.3); if (h) want.copy(eye).addScaledVector(to, Math.max(1, h.distance - 0.3));
      if (this.snap) this.chase.copy(want); else this.chase.lerp(want, 1 - Math.exp(-dt * 11)); this.snap = false; cam.position.copy(this.chase); cam.lookAt(eye); return;
    }
    if (this.mode === "her" || this.mode === "him") return;
    cam.rotation.set(this.pitch, this.yaw, 0, "YXZ"); const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), s = new THREE.Vector3(-f.z, 0, f.x), fast = this.fast;
    if (this.mode === "fly") { const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); cam.position.addScaledVector(look, go * (fast ? 60 : 18) * dt).addScaledVector(s, side * (fast ? 60 : 18) * dt); cam.position.y += (this.axis(["KeyE", "Space"], ["KeyQ"]) + pad.rt - pad.lt) * 14 * dt; return; }
    const step = f.multiplyScalar(go).addScaledVector(s, side); if (step.lengthSq() > 0) { step.normalize(); this.walks.copy(step); for (const axis of [new THREE.Vector3(step.x, 0, 0), new THREE.Vector3(0, 0, step.z)]) { const l = axis.length() * (fast ? 5.5 : 2.4) * dt; if (l < 1e-6) continue; const d = axis.normalize(); if (![-0.25, -1.1].some((y) => { const h = town.block(cam.position.clone().setY(cam.position.y + y), d, l + 0.3); return h && Math.abs(h.normal.y) < 0.6; })) cam.position.addScaledVector(d, l); } }
    const g = town.cast(cam.position, DOWN, 40); if (g) { const c = cam.position, v = step.lengthSq() > 0 ? (fast ? 5.5 : 2.4) : 0, y = c.y - g.distance, /* Up and down steps it goes by the line through them. */ gap = c.y - glide(c.x, c.z, step.x * v, step.z * v, y, (x, z, near) => { const h = town.cast(this.tried.set(x, near + 0.4, z), DOWN, 0.8); return h && near + 0.4 - h.distance; }) - 1.66; if (gap > 0.25) { this.vy -= 12 * dt; cam.position.y += Math.max(this.vy * dt, -gap); } else { this.vy = 0; cam.position.y -= gap * Math.min(1, dt * 14); } }
  }
  private readonly tried = new THREE.Vector3();
  /** Whatever whoever is walked can get onto or into. */ mounts: Mounts | null = null;
  private readonly want = new THREE.Vector3(); private readonly by = new THREE.Vector3(); private held = false;
  /** Whoever is being led somewhere (dev/values/people.ts): the way they are to go now, metres a second, in place of what the keys say. */ readonly led = new Map<number, (p: Person, dt: number) => THREE.Vector3 | null>(); /** A controller for somebody who is not being played. */ readonly others = new Map<number, Pad>(); private readonly hopped = new Set<number>();
  /** Walk one of the people about, seen from behind; whoever is not being walked, led or given a controller of their own stands. */
  act(dt: number, cam: THREE.PerspectiveCamera, people: Person[], town: Town): void {
    const k = this.mode === "her" ? 0 : this.mode === "him" ? 1 : -1; for (const p of people) if (p.who !== k) { const to = this.led.get(p.who)?.(p, dt), own = this.others.get(p.who); p.walker.rise = 0; if (to) p.walker.want.copy(to); else if (own) { own.poll(dt); const s = Math.sin(this.yaw), c = Math.cos(this.yaw), m = own.move, l = Math.hypot(m.x, m.y), v = own.held.has("ls") ? (p.who ? 5.4 : 4.9) : 3 * own.pace; p.walker.want.set(l > 0.02 ? ((m.x * c - m.y * s) / l) * v : 0, 0, l > 0.02 ? ((-m.x * s - m.y * c) / l) * v : 0); if (own.held.has("a") && !this.hopped.has(p.who)) p.walker.jump(dt || 1 / 60); if (own.held.has("a")) this.hopped.add(p.who); else this.hopped.delete(p.who); } else p.walker.want.set(0, 0, 0); }
    const p = people[k]; if (!p) return; /* The aim may have been set from outside. */ this.follow.yaw = this.yaw; this.follow.pitch = this.pitch; const go = this.go(), side = this.side(), fast = this.fast, yaw = this.yaw, f = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)), s = new THREE.Vector3(-f.z, 0, f.x);
    /* A stick walks when it is pushed a little and jogs when it is pushed right over. */ const push = Math.hypot(this.pad.move.x, this.pad.move.y), easy = push > 0.02 && !this.keys.size ? 3 * this.pad.pace : 1.25;
    this.want.copy(f).multiplyScalar(go).addScaledVector(s, side); if (this.want.lengthSq() > 0) this.want.normalize().multiplyScalar(fast ? (k ? 5.4 : 4.9) : easy); const led = this.led.get(p.who)?.(p, dt); if (led) this.want.copy(led); const space = this.keys.has("Space") || this.pad.held.has("a"); if (!led && this.mounts?.act(dt, p, { go, side, fast, yaw, space, lt: this.pad.lt, rt: this.pad.rt, want: this.want, keys: this.keys, held: this.pad.held }, cam, this.follow)) { this.held = space; this.yaw = this.follow.yaw; this.pitch = this.follow.pitch; return; } p.walker.want.copy(this.want); /* In water the jump is up, and there is a way down. */ p.walker.rise = Math.max(-1, Math.min(1, (this.keys.has("Space") || this.pad.held.has("a") ? 1 : 0) - (this.keys.has("KeyQ") ? 1 : 0) - (this.pad.rt > 0.3 ? 1 : 0))); if (space && !this.held) p.walker.jump(dt || 1 / 60); this.held = space;
    /* Swimming, it keeps to the water rather than to them: over it by an arm, or beside them when they are down. */ const w = p.walker.swim; if (w?.on) { const deep = w.level - p.eyes.y; this.by.set(p.at.x, deep > 0.5 ? w.y + 0.42 + 0.6 * Math.max(0, Math.sin(Math.min(w.pitch, 2.4))) /* and looks down on somebody lying out, not along them from their feet */ : w.calm + 0.62, p.at.z); this.follow.step(dt, cam, { at: this.by, goal: p.walker.goal, vel: p.walker.vel, tall: 0, off: 0.75 }, town); }
    else this.follow.step(dt, cam, { at: p.at, goal: p.walker.goal, vel: p.walker.vel, tall: 1.42, then: p.climb?.ends() }, town); this.yaw = this.follow.yaw; this.pitch = this.follow.pitch;
  }
}
