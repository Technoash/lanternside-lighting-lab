import * as THREE from "three";
import type { Town } from "../town/town.js";
import type { Car } from "./vehicles.js";
import type { Person } from "../town/person.js";
export type Move = "drive" | "walk" | "fly" | "her" | "him";
const DOWN = new THREE.Vector3(0, -1, 0);
export class Controls {
  readonly keys = new Set<string>(); /** A thumb's push, -1 to 1 each way; pushed right out it runs. */ readonly stick = { x: 0, y: 0 }; mode: Move = "drive"; yaw = 0; pitch = -0.08; private orbit = 0; private lift = 0; private idle = 9; private vy = 0; private readonly chase = new THREE.Vector3(); private snap = true;
  constructor(el: HTMLElement) {
    addEventListener("keydown", (e) => { if ((e.target as HTMLElement).matches("input,select,button") && !e.code.startsWith("Key") && !e.code.startsWith("Arrow")) return; this.keys.add(e.code); if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); }); addEventListener("keyup", (e) => this.keys.delete(e.code)); addEventListener("blur", () => this.keys.clear());
    let last: PointerEvent | null = null; el.addEventListener("pointerdown", (e) => { if (last) return; last = e; el.setPointerCapture(e.pointerId); (document.activeElement as HTMLElement | null)?.blur(); });
    el.addEventListener("pointermove", (e) => { if (!last || e.pointerId !== last.pointerId) return; const by = e.pointerType === "mouse" ? 1 : 1.35, dx = (e.clientX - last.clientX) * 0.0042 * by, dy = (e.clientY - last.clientY) * 0.0036 * by; last = e; if (this.mode === "drive") { this.orbit -= dx; this.lift = Math.max(-0.25, Math.min(1.1, this.lift + dy)); this.idle = 0; } else { this.yaw -= dx; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy)); } }); for (const t of ["pointerup", "pointercancel"]) el.addEventListener(t, (e) => { if (last && (e as PointerEvent).pointerId === last.pointerId) last = null; });
  }
  axis(a: string[], b: string[]): number { return (a.some((k) => this.keys.has(k)) ? 1 : 0) - (b.some((k) => this.keys.has(k)) ? 1 : 0); }
  private get push(): number { return Math.min(1, Math.hypot(this.stick.x, this.stick.y)); }
  private get fast(): boolean { return this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || this.push > 0.92; }
  private go(): number { return Math.max(-1, Math.min(1, this.axis(["KeyW", "ArrowUp"], ["KeyS", "ArrowDown"]) + this.stick.y)); }
  private side(): number { return Math.max(-1, Math.min(1, this.axis(["KeyD", "ArrowRight"], ["KeyA", "ArrowLeft"]) + this.stick.x)); }
  cut(): void { this.snap = true; this.vy = 0; }
  update(dt: number, cam: THREE.PerspectiveCamera, car: Car, town: Town): void {
    const go = this.go(), side = this.side();
    if (this.mode === "drive") {
      car.drive(dt, go, -side, this.keys.has("Space"), town); this.idle += dt; if (this.idle > 1.6 && Math.abs(car.speed) > 2) { this.orbit *= Math.exp(-dt * 2.2); this.lift *= Math.exp(-dt * 2.2); }
      const a = car.heading + this.orbit, r = 5.6 + Math.min(1.6, Math.abs(car.speed) * 0.05), want = car.root.position.clone().add(new THREE.Vector3(Math.sin(a) * r * Math.cos(this.lift), 1.75 + Math.sin(this.lift) * r, Math.cos(a) * r * Math.cos(this.lift))), eye = car.root.position.clone().setY(car.root.position.y + 1.15), to = want.clone().sub(eye), d = to.length(), h = town.cast(eye, to.normalize(), d + 0.3); if (h) want.copy(eye).addScaledVector(to, Math.max(1, h.distance - 0.3));
      if (this.snap) this.chase.copy(want); else this.chase.lerp(want, 1 - Math.exp(-dt * 11)); this.snap = false; cam.position.copy(this.chase); cam.lookAt(eye); return;
    }
    if (this.mode === "her" || this.mode === "him") return;
    cam.rotation.set(this.pitch, this.yaw, 0, "YXZ"); const f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), s = new THREE.Vector3(-f.z, 0, f.x), fast = this.fast;
    if (this.mode === "fly") { const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); cam.position.addScaledVector(look, go * (fast ? 60 : 18) * dt).addScaledVector(s, side * (fast ? 60 : 18) * dt); cam.position.y += this.axis(["KeyE", "Space"], ["KeyQ"]) * 14 * dt; return; }
    const step = f.multiplyScalar(go).addScaledVector(s, side); if (step.lengthSq() > 0) { step.normalize(); for (const axis of [new THREE.Vector3(step.x, 0, 0), new THREE.Vector3(0, 0, step.z)]) { const l = axis.length() * (fast ? 5.5 : 2.4) * dt; if (l < 1e-6) continue; const d = axis.normalize(); if (![-0.25, -1.1].some((y) => { const h = town.cast(cam.position.clone().setY(cam.position.y + y), d, l + 0.3); return h && Math.abs(h.normal.y) < 0.6; })) cam.position.addScaledVector(d, l); } }
    const g = town.cast(cam.position, DOWN, 40); if (g) { const gap = g.distance - 1.66; if (gap > 0.25) { this.vy -= 12 * dt; cam.position.y += Math.max(this.vy * dt, -gap); } else { this.vy = 0; cam.position.y -= gap * Math.min(1, dt * 14); } }
  }
  private readonly want = new THREE.Vector3(); private held = false; private readonly eye = new THREE.Vector3(); private away = 2.45;
  /** Walk one of the people about, seen from behind; whoever is not being walked stands. */
  act(dt: number, cam: THREE.PerspectiveCamera, people: Person[], town: Town): void {
    const k = this.mode === "her" ? 0 : this.mode === "him" ? 1 : -1; for (const p of people) if (p.who !== k) p.walker.want.set(0, 0, 0);
    const p = people[k]; if (!p) return; const go = this.go(), side = this.side(), fast = this.fast, f = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), s = new THREE.Vector3(-f.z, 0, f.x);
    this.want.copy(f).multiplyScalar(go).addScaledVector(s, side); if (this.want.lengthSq() > 0) this.want.normalize().multiplyScalar(fast ? (k ? 5.4 : 4.9) : 1.25); p.walker.want.copy(this.want); const space = this.keys.has("Space"); if (space && !this.held) p.walker.jump(dt || 1 / 60); this.held = space;
    // The camera follows the path the player steers, not the steps taken along it: it never bobs, and only ever turns with the mouse.
    const g = p.walker.goal, d = Math.min(dt, 0.1), e = this.snap ? 1 : 1 - Math.exp(-d * 9), eye = this.eye; if (this.snap || eye.distanceTo(p.at) > 6) eye.set(g.x, p.at.y + 1.42, g.z); eye.x += (g.x - eye.x) * e; eye.z += (g.z - eye.z) * e; eye.y += (p.at.y + 1.42 - eye.y) * (this.snap ? 1 : 1 - Math.exp(-d * 5));
    const to = new THREE.Vector3(Math.sin(this.yaw) * Math.cos(this.pitch), -Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)), hit = town.cast(eye, to, 2.7), room = hit ? Math.max(0.5, hit.distance - 0.25) : 2.45; this.away += (room - this.away) * (this.snap ? 1 : 1 - Math.exp(-d * (room < this.away ? 22 : 3))); this.snap = false; cam.position.copy(eye).addScaledVector(to, this.away); cam.lookAt(eye);
  }
}
