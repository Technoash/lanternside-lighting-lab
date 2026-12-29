// Flying, for the page: which aircraft, where it starts, what the keys and the controller do in it, where the camera
// goes, and what it can run into. The flying itself is src/air, and what it looks like is src/craft.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { type Around, type CraftKind, type Hands, HELPS, KINDS, type HeliFlight, type PlaneFlight, type QuadFlight, still } from "../air/index.js";
import type { Ground } from "../air/wheels.js";
import { Aircraft } from "../craft/aircraft.js"; import { AirUnit } from "../police/airunit.js";
import type { V } from "../craft/build.js";
import { Vapour } from "../craft/vapour.js";
import { Remote } from "../craft/remote.js";
import type { Person } from "../town/person.js";
import { Field, FIELD, STANDS } from "../craft/field.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import type { Sea } from "../town/sea.js";
import { GRIP, tyreOf } from "../town/surfaces.js";
import type { Town } from "../town/town.js";
import type { Flown } from "../audio/town/scene.js";
import type { Controls } from "./controls.js";
import { Chase, type Rides } from "./chase.js";
import { droneAsks } from "./drone.js";
import { BASE } from "./follow.js";
import type { Aloft, Warn } from "./hud/air.js";
import type { PadButton } from "./pad.js";
export type From = "ground" | "approach" | "high";
export const LOOKS = { chase: "Behind", cockpit: "Cockpit", wing: "By the wing", tower: "From the ground", pass: "Going by" } as const; type Look = keyof typeof LOOKS;
export const NAMES: Record<CraftKind, string> = { light: "Light plane", heli: "Helicopter", drone: "Drone", jet: "Military jet", airliner: "Airliner", freighter: "Freighter", police: "Police helicopter" };
/** Those that start from where the player stands, and not from the runway. */ export const CRAFT_NEAR = new Set<CraftKind>(["heli", "drone", "police"]);
const DOWN = new THREE.Vector3(0, -1, 0), UP = new THREE.Vector3(0, 1, 0), O = new THREE.Vector3(), D = new THREE.Vector3(), E = new THREE.Vector3(), Q = new THREE.Quaternion(), T = new THREE.Quaternion(); const KT = 1.944, FT = 3.281;
const near = (k: number, dt: number): number => 1 - Math.exp(-dt * k);
export class Flying {
  now: Aircraft | null = null; look: Look = "chase"; from: From = "ground"; readonly fleet = new Map<CraftKind, Aircraft>(); private field: Field | null = null; private vapour: Vapour | null = null; private readonly hands: Hands = still(); private readonly asked: Hands = still(); private readonly was: THREE.Vector3[] = []; private far: MeshBVH | null | undefined; private time = 0; /** Seconds since it came to grief. */ private ended = 0; private readonly parked = new Map<CraftKind, number>();
  /** Who that is, if it is one of the two; a drone is flown from their hands. */ holder: Person | null = null; private remote: Remote | null = null; private faces = 0;
  /** Where whoever was being played stands, and what to go back to. */ readonly pilot = new THREE.Vector3(); /** Somewhere being loaded: nothing flies until it is there. */ wait: THREE.Vector3 | null = null; onEnd: (why: string) => void = () => {}; onLeave: () => void = () => {}; onNote: (text: string) => void = () => {};
  constructor(private readonly v: Viewer, private readonly town: Town, private readonly controls: Controls, private readonly sea: Sea | null, private readonly hour: () => number) {
    addEventListener("keydown", (e) => { if (controls.mode !== "air" || e.repeat || e.metaKey || e.ctrlKey || (e.target as HTMLElement).matches("input,select")) return; this.key(e.code); });
  }
  private get plane(): PlaneFlight | null { const f = this.now?.flight; return f?.type === "plane" ? (f as PlaneFlight) : null; }
  private get quad(): QuadFlight | null { const f = this.now?.flight; return f?.type === "quad" ? (f as QuadFlight) : null; }
  private build(kind: CraftKind): Aircraft { let a = this.fleet.get(kind); if (!a) { a = kind === "police" ? new AirUnit(this.v) : new Aircraft(this.v, kind); this.fleet.set(kind, a); this.v.roots.keep(a.root); this.v.addGlass(a.glass); } return a; }
  private lay(): Field { if (!this.field) { this.vapour = new Vapour(this.v); this.v.addGlass(this.vapour.group); this.field = new Field(this.v, this.town); this.v.roots.keep(this.field.root); } return this.field; }
  /** Into one of them, wherever it starts from. `at`: where the player is. */
  start(kind: CraftKind, from: From = this.from, at: THREE.Vector3 = this.pilot): void {
    const old = this.now; Object.assign(this.hands, still()); /* nothing left in the hands from the last one */ this.lay(); this.pilot.copy(at); this.from = from; const a = (this.now = this.build(kind)), f = a.flight, y = f.spec.type === "plane" ? f.spec.manners.approach : 0, R = FIELD; if (old && old !== a) { this.plain(old); this.stand(old); } this.parked.delete(kind); a.root.visible = true; const small = kind === "drone";
    if (from === "ground") { if (f.type === "plane") f.start([-R.half + 25 + (f.spec.size > 20 ? 20 : 0), R.y + f.stands, R.z], Math.PI / 2); else { const s = this.room(at, small ? 0.6 : 7.5), yaw = small ? this.facing(at, s) : 0; if (small) { this.faces = yaw; const p = this.holder; if (p && Math.cos(p.yaw - (Math.PI - yaw)) < 0.9) p.place(p.at, Math.PI - yaw); } f.start([s.x, s.y + f.stands, s.z], yaw); } }
    else if (f.type !== "plane") { f.start([at.x, Math.max(at.y, 0) + (from === "high" ? (small ? 90 : 260) : small ? 25 : 70), at.z], Math.PI, 0, true); }
    else if (from === "approach") { const d = f.spec.size > 20 ? 4200 : kind === "jet" ? 3600 : 1800; f.start([-R.half + (f.spec.size > 20 ? 60 : 300) - d, R.y + f.stands + d * 0.0524, R.z], Math.PI / 2, y); (f as PlaneFlight).slope(0.0524); }
    else f.start([-1100, kind === "light" ? 420 : 700, 420], Math.PI * 0.42, kind === "jet" ? 250 : kind === "light" ? 55 : 125);
    if (from === "ground") for (let i = 0; i < 90; i++) f.step(1 / 60, still(), this.around(1 / 60)); this.vapour?.clear(); this.was.length = 0; this.ended = 0; a.dark = this.dark; a.pose(0); a.commit(true); a.pose(0.016); if (small && this.look !== "chase") this.look = "cockpit"; if (!old || old !== a) this.look = small ? "cockpit" : "chase"; this.cut();
  }
  again(): void { if (this.now) this.start(this.now.kind); }
  /** Down and still, somewhere a person can step out onto: nobody can walk on the island yet. */
  get landed(): boolean { const a = this.now, f = a?.flight; return Boolean(f && a!.kind !== "drone" && !f.over && f.now.ground && f.now.speed < 6 && !this.field?.floor(f.body.at[0], f.body.at[2], f.body.at[1] + 1)); }
  /** Out of it: down on the ground, it stays where it is and whoever flew steps out beside it. Answers where. */
  /** Somebody else gets in next time: help and flips are as they were built. */ private plain(a: Aircraft): void { a.flight.help = a.flight.type === "quad" ? "full" : "some"; if (a.flight.type === "quad") (a.flight as QuadFlight).acro = false; }
  leave(): THREE.Vector3 | null { const a = this.now, on = this.landed; if (!a) return null; this.now = null; this.plain(a); this.vapour?.clear(); this.v.camera.near = 0.12; const f = a.flight; this.v.gpu?.hold(); this.v.reset(); if (!on) { this.stand(a); return null; } a.beam = false; this.parked.set(a.kind, 0); return new THREE.Vector3(-Math.max(1.6, f.spec.size * 0.14), 1.2, f.spec.eyes[2]).applyQuaternion(Q.set(...f.body.q)).add(O.set(...f.body.at)); }
  /** Back to its place on the apron; the small one is put away. */
  private stand(a: Aircraft): void { if (a.kind === "drone") { a.root.visible = false; a.commit(false); return; } const s = STANDS[a.kind], f = a.flight; f.start([s[0], FIELD.y + f.stands, s[1]], s[2]); const w = this.around(1 / 60); w.wind = 0; for (let i = 0; i < 90; i++) f.step(1 / 60, still(), w); if (f.type === "plane") for (const e of (f as PlaneFlight).engines) e.spool = 0; a.beam = false; a.root.visible = true; this.parked.set(a.kind, 0); }
  private facing(from: THREE.Vector3, to: THREE.Vector3): number { return Math.atan2(to.x - from.x, -(to.z - from.z)); }
  /** A flat, open place by the player. */
  private room(at: THREE.Vector3, r: number): THREE.Vector3 {
    const small = r < 1, first = small ? 1.6 : 9, free = (x: number, z: number): number | null => { const g = this.floor(x, z, at.y + 1.8); if (!g || g.y < 0.15) return null; for (let i = 0; i < 10; i++) { const a = i * 0.6283, q = this.floor(x + Math.cos(a) * r * 0.8, z + Math.sin(a) * r * 0.8, at.y + 1.8); if (!q || Math.abs(q.y - g.y) > (small ? 0.12 : 0.5)) return null; for (const h of small ? [0.2, 1.2] : [0.5, 2.2, 3.4]) if (this.town.block(O.set(x, g.y + h, z), D.set(Math.cos(a), 0, Math.sin(a)), r, true)) return null; } return this.town.cast(O.set(x, g.y + 1, z), UP, small ? 12 : 60) ? null : g.y; };
    const f = new THREE.Vector3(-Math.sin(this.controls.yaw), 0, -Math.cos(this.controls.yaw)), yaw = Math.atan2(f.z, f.x); for (let d = first; d < (small ? 9 : 150); d += small ? 0.8 : 5) for (let i = 0, n = small ? 12 : Math.ceil(d); i < n; i++) { const a = yaw + ((i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI * 2) / n, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, y = free(x, z); if (y !== null) return new THREE.Vector3(x, y, z); }
    if (small) { const g = this.floor(at.x + f.x, at.z + f.z, at.y + 1.8); return new THREE.Vector3(at.x + f.x, g?.y ?? at.y, at.z + f.z); } return new THREE.Vector3(STANDS.heli[0], FIELD.y, STANDS.heli[1]);
  }
  // The town, as an aircraft feels it: tiles where they are loaded, the hills beyond them, the island, and the sea.
  private readonly tile: Ground = { y: 0, n: [0, 1, 0], mu: 1, drag: 0 }; private readonly hill: Ground = { y: 0, n: [0, 1, 0], mu: 0.5, drag: 0.045, soft: true };
  private floor(x: number, z: number, from: number): Ground | null {
    const f = this.field?.floor(x, z, from); if (f) return f; const h = this.town.cast(O.set(x, from, z), DOWN, 900), on = this.town.solids.under(x, z, from, 60); if (on && (!h || on.top > from - h.distance)) { const t = { y: on.top, n: [0, 1, 0] as V, mu: 0.8, drag: 0 }; return t; }
    if (h) { const g = GRIP[tyreOf(h.mat)], s = h.normal.y < 0 ? -1 : 1; if (Math.abs(h.normal.y) < 0.35) return null; return { ...this.tile, y: from - h.distance, n: [h.normal.x * s, h.normal.y * s, h.normal.z * s], mu: g.mu, drag: g.drag }; }
    const b = this.hills(); if (!b) return null; const r = b.raycastFirst(new THREE.Ray(O.set(x, 900, z), DOWN), THREE.DoubleSide); return r && 900 - r.distance > -30 ? { ...this.hill, y: 900 - r.distance } : null;
  }
  /** The far hills, as something to run into: only drawn until somebody flies there. */
  private hills(): MeshBVH | null { if (this.far !== undefined) return this.far; const at: number[] = [], p = new THREE.Vector3(); this.town.root.updateMatrixWorld(); for (const o of this.town.root.children) { const m = o as THREE.Mesh; if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.geometry.index) continue; m.geometry.computeBoundingSphere(); if (m.geometry.boundingSphere!.radius * m.matrixWorld.getMaxScaleOnAxis() < 500) continue; const a = m.geometry.getAttribute("position"), ix = m.geometry.index; for (let i = 0; i < ix.count; i++) { p.fromBufferAttribute(a, ix.getX(i)).applyMatrix4(m.matrixWorld); at.push(p.x, p.y, p.z); } } if (!at.length) return (this.far = null); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(at), 3)); return (this.far = new MeshBVH(g)); }
  private readonly spot = new THREE.Vector3();
  private around(dt: number): Around { this.time += dt; const thick = (this.v.gpu?.sky as unknown as { density?: (p: THREE.Vector3) => number } | undefined)?.density, sky = this.v.gpu?.sky; return { floor: (x, z, from) => this.floor(x, z, from), sea: (x, z) => { if (!this.sea) return null; const w = this.sea.at(x, z); return w.bed > w.height ? null : w.height; }, cloud: (x, y, z) => (thick ? Math.max(0, Math.min(1, thick.call(sky, this.spot.set(x, y, z)) || 0)) : 0), wind: this.v.settings.wind, time: this.time }; }
  /** What the player's hands say, keys and stick together. Keys come on over a moment, so that a tap is a touch. */
  private read(dt: number): Hands {
    const c = this.controls, p = c.pad, h = this.hands, f = this.now!.flight, on = (k: string): number => (c.keys.has(k) ? 1 : 0), to = (k: "pitch" | "roll" | "yaw", v: number, rate: number): void => { h[k] += Math.max(-dt * rate, Math.min(dt * rate * 1.6, v - h[k]) ); }, lim = (x: number): number => Math.max(-1, Math.min(1, x)), arrowsX = on("ArrowRight") - on("ArrowLeft"), arrowsY = on("ArrowDown") - on("ArrowUp"), ad = on("KeyD") - on("KeyA"), qe = on("KeyE") - on("KeyQ"), ws = on("KeyW") - on("KeyS"), rate = f.type === "plane" ? (f.spec.size > 20 ? 2.2 : 3.6) : 5, held = (b: PadButton): number => (p.held.has(b) ? 1 : 0); h.brake = c.keys.has("Space") || p.held.has("a");
    const step = (k: "pitch" | "roll" | "yaw", v: number, quick = rate): void => { const d = v - h[k], most = dt * quick * (Math.abs(v) < Math.abs(h[k]) ? 2 : 1); h[k] += Math.max(-most, Math.min(most, d)); }; void to;
    if (f.type === "plane") { step("roll", lim(ad + arrowsX + c.stick.x + p.move.x)); step("pitch", lim(arrowsY - c.stick.y - p.move.y)); step("yaw", lim(qe + held("rb") - held("lb"))); h.push = lim(ws + p.rt - p.lt); }
    else if (f.type === "heli") { step("roll", lim(arrowsX + c.stick.x + p.move.x)); step("pitch", lim(arrowsY - c.stick.y - p.move.y)); step("yaw", lim(ad + qe + held("rb") - held("lb"))); h.push = lim(ws + p.rt - p.lt); }
    else { const q = f as QuadFlight, w = this.asked, t = droneAsks(c, q.acro, w); step("roll", w.roll, 12); step("pitch", w.pitch, 12); step("yaw", w.yaw); h.push = w.push; if (q.acro) q.aim = null; else { c.yaw -= t.turn * dt * 1.9; c.pitch = Math.max(-1.5, Math.min(0.5, c.pitch + t.tip * dt * 1.1)); q.aim = -c.yaw; q.look = c.pitch; } }
    return h;
  }
  /** A key or a button that does something once. Answers whether it was one of these. */
  key(code: string): boolean {
    const a = this.now, p = this.plane; if (!a) return false; const f = a.flight, say = this.onNote;
    switch (code) {
      case "KeyG": if (p?.spec.type === "plane" && p.spec.retracts) { p.gearDown = !p.gearDown; say(p.gearDown ? "Wheels down" : "Wheels up"); } return true; case "KeyZ": case "KeyX": if (p) { p.stage = Math.max(0, Math.min(p.spec.stages.length - 1, p.stage + (code === "KeyX" ? 1 : -1))); say(p.stage ? `Flaps ${p.stage} of ${p.spec.stages.length - 1}` : "Flaps up"); } return true;
      case "KeyB": if (p && (p.spec.brakeDrag > 0)) { p.airbrake = !p.airbrake; say(p.airbrake ? "Airbrakes out" : "Airbrakes in"); } return true; case "KeyT": { if (f.now.ground) return true; const on = f.toggleHold(); say(on ? `Holding ${Math.round(f.now.height * FT)} ft, ${this.compass(f.now.heading)}°, ${Math.round(f.now.dial * KT)} kt` : "You have it"); return true; }
      case "KeyP": if (this.quad) { this.key("KeyN"); return true; } f.help = HELPS[(HELPS.indexOf(f.help) + 1) % 3]!; say({ some: "Help: light. It stays as you leave it, whichever way up, and goes as far as the aircraft can", full: "Help: full. It levels itself, leans only so far and won't stall", none: "Help: none. Your hands are on the controls themselves" }[f.help]); return true; case "KeyN": if (this.quad) { this.quad.acro = !this.quad.acro; this.cut(); say(this.quad.acro ? "Acrobatic: the arrows tip it over and over, W and S are the motors, and nothing is held" : "Steady: let go and it stops"); } return true;
      case "KeyV": this.turnTo(1); return true; case "KeyR": this.again(); return true; case "KeyL": if (a instanceof AirUnit) { a.search = !a.search; say(a.search ? "Searchlight on: it follows where you look" : "Searchlight off"); return true; } a.beam = !a.beam; say(a.beam ? "Landing lights on" : "Landing lights off"); return true; case "KeyJ": this.onLeave(); return true;
    } return false;
  }
  press(b: PadButton): boolean { const k = ({ b: "KeyV", x: this.quad ? "KeyN" : "KeyG", y: "KeyJ", up: "KeyZ", down: "KeyX", left: "KeyB", right: "KeyT", view: "KeyR", rs: "KeyP" } as Partial<Record<PadButton, string>>)[b]; if (k) this.key(k); return b !== "menu"; }
  private compass(h: number): number { return Math.round((h * 180) / Math.PI + 360) % 360 || 360; }
  turnTo(by: number): void { const all = this.quad ? (["cockpit", "chase", "tower"] as Look[]) : (Object.keys(LOOKS) as Look[]); this.look = all[(all.indexOf(this.look) + by + all.length) % all.length]!; this.onNote(this.quad && this.look === "cockpit" ? "Its camera" : LOOKS[this.look]); this.cut(); }
  private get dark(): number { return Math.max(0, Math.min(1, (4 - this.v.day.sunElevation) / 9)); }
  step(dt: number, cam: THREE.PerspectiveCamera, first: boolean): void {
    if (this.wait) { cam.position.copy(this.wait).y += 1.6; return; }
    const near_ = this.field && Math.hypot(cam.position.x, cam.position.z - FIELD.z) < 1500, wind = O.copy(E.set(0.8, 0.06, 0.6)).multiplyScalar(this.v.settings.wind); this.field?.step(cam.position, this.dark, wind.clone());
    // The others are put on the apron one at a time, and only once somebody is about to see them.
    if (near_ && this.now && this.time > 1.5) for (const k of KINDS) if (k !== "drone" && k !== this.now.kind && !this.fleet.has(k)) { this.stand(this.build(k)); this.time = 0.6; break; }
    for (const [k, n] of this.parked) { const a = this.fleet.get(k)!; a.dark = this.dark * 0.3; if (n < 3) { a.pose(0); a.commit(n === 0); this.parked.set(k, n + 1); } }
    const a = this.now; if (!a) return; if (dt > 0) { a.flight.step(dt, this.read(dt), this.around(dt)); this.touch(a); } a.dark = this.dark; a.wet += (Math.max(this.v.settings.rain * 0.8, Math.min(1, a.flight.now.cloud * 1.4)) - a.wet) * near(a.wet < 0.1 ? 1.2 : 0.4, dt); if (a instanceof AirUnit) this.point(a, cam); a.pose(dt); a.commit(first); if (dt > 0) this.vapour?.step(dt, a, this.v.settings.rain);
    if (a.flight.over) { if (!this.ended) this.onEnd(a.flight.over); this.ended += dt; } this.film(dt, cam, a);
  }
  /** The police one's lamp and camera look at what the middle of the picture is on; from where it is watched from outside, ahead and down. */
  private point(a: AirUnit, cam: THREE.PerspectiveCamera): void { a.aimed = this.look === "chase" || this.look === "cockpit"; if (!a.aimed) return; const d = cam.getWorldDirection(new THREE.Vector3()), from = cam.position.clone().addScaledVector(d, this.look === "chase" ? a.flight.spec.size * 1.6 + 4 : 3), h = this.town.cast(from, d, 400), sea = d.y < -0.01 ? from.y / -d.y : 1e9; a.target.copy(from).addScaledVector(d, Math.min(h?.distance ?? 400, sea, 400)); }
  /** Walls, trees, wires and sheds: every corner is felt along the way it has come since the last frame. */
  private touch(a: Aircraft): void {
    const f = a.flight, b = f.body, list = f.spec.corners, low = f.now.over < 90, p: V = [0, 0, 0]; list.forEach((c, i) => { b.place(p, c.at); const was = this.was[i]; if (!was) { this.was[i] = new THREE.Vector3(...p); return; } if (low) { D.set(p[0] - was.x, p[1] - was.y, p[2] - was.z); const l = D.length(); if (l > 1e-4 && l < 40) { D.divideScalar(l); const h = this.town.block(was, D, l + 0.02, true), into = h ? -(h.normal.x * D.x + h.normal.y * D.y + h.normal.z * D.z) : 0; if (h && Math.abs(h.normal.y) < 0.8) { const n: V = into >= 0 ? [h.normal.x, h.normal.y, h.normal.z] : [-h.normal.x, -h.normal.y, -h.normal.z]; f.strike(c.at, n, Math.max(0.01, (l - h.distance) * Math.abs(into))); b.place(p, c.at); } const s = this.field?.inside(p); if (s) { f.strike(c.at, s.n, s.deep); b.place(p, c.at); } } } was.set(p[0], p[1], p[2]); });
  }
  // The camera.
  private readonly carry = new THREE.Quaternion(); private surge = 0; private speed = 0; readonly place = new THREE.Vector3(); private snap = true; private rest = 0; private lens = BASE; private readonly tower = new THREE.Vector3();
  cut(): void { this.snap = true; const q = this.quad; this.controls.yaw = q && !q.acro ? -q.now.heading : 0; this.controls.pitch = q && !q.acro ? -0.12 : 0; this.v.gpu?.hold(); this.v.reset(); }
  private film(dt: number, cam: THREE.PerspectiveCamera, a: Aircraft): void {
    const f = a.flight, b = f.body, o = f.now, s = f.spec.size, c = this.controls, body = Q.set(...b.q), at = this.place.set(...b.at), snap = this.snap; this.snap = false; const pad = c.pad; const steady = f.type === "quad" && !(f as QuadFlight).acro; if (f.type === "quad") { if (!steady) c.yaw = c.pitch = 0; } else { const turning = pad.look.x || pad.look.y || c.yaw !== this.yawWas || c.pitch !== this.pitchWas; this.rest = turning ? 0 : this.rest + dt; if (this.rest > 2.2 && this.look !== "wing") { const k = Math.exp(-dt * 2.4); c.yaw = Math.atan2(Math.sin(c.yaw), Math.cos(c.yaw)) * k; c.pitch *= k; } this.yawWas = c.yaw; this.pitchWas = c.pitch; }
    const v = Math.hypot(...b.v); this.surge += (Math.max(-14, Math.min(14, dt > 0 && !snap ? (v - this.speed) / dt : 0)) - this.surge) * near(3, dt); this.speed = v; const shake = o.buffet * 0.006 + (o.ground ? Math.min(0.004, v * 0.00006) * (f.type === "quad" ? 0 : 1) : 0), n = this.time * 60, jolt = (k: number): number => (Math.sin(n * 0.9 + k * 2.1) + Math.sin(n * 1.37 + k * 4.7)) * 0.5 * shake;
    a.within = this.look === "cockpit";
    if (this.look === "cockpit") {
      const e = a.shape.sees ?? f.spec.eyes; if (f.type === "quad") { const q = f as QuadFlight, free = q.acro; if (free) cam.quaternion.copy(body).multiply(T.setFromAxisAngle(E.set(1, 0, 0), 0.38)); else { /* The view is the hand's, at once; the drone comes round after it. */ cam.quaternion.setFromEuler(new THREE.Euler(q.look, c.yaw, -o.bank * 0.12, "YXZ")); } cam.position.set(e[0], e[1], e[2]).applyQuaternion(body).add(at); this.lens = 76; }
      else { cam.position.set(e[0], e[1] - 0.010 * Math.max(-2, Math.min(5, o.g - 1)) + jolt(1), e[2] + 0.004 * this.surge).applyQuaternion(body).add(at); cam.quaternion.copy(body).multiply(T.setFromEuler(new THREE.Euler(c.pitch - 0.11 + jolt(2) * 0.5, c.yaw, jolt(3) * 0.5, "YXZ"))); this.lens = 68; }
    } else if (this.look === "wing") { const w = f.spec.type === "plane" ? f.spec.wing.span / 2 : s * 0.42, side = 1; cam.position.set(side * w * 0.80, s * 0.13 + 0.4, s * 0.34).applyQuaternion(body).add(at); D.set(-side * w * 0.42, -s * 0.02, -s * 0.30).applyQuaternion(body).add(at); cam.up.copy(UP).applyQuaternion(body); cam.lookAt(D); cam.up.copy(UP); cam.quaternion.multiply(T.setFromEuler(new THREE.Euler(c.pitch, c.yaw, 0, "YXZ"))); this.lens = 58; }
    else if (this.look === "tower" || this.look === "pass") {
      if (this.look === "tower") { if (snap) { const p = O.copy(this.pilot).add(D.set(-Math.sin(this.faces) * 1.5 + Math.cos(this.faces) * 0.5, 1.95, Math.cos(this.faces) * 1.5 + Math.sin(this.faces) * 0.5)), t = new THREE.Vector3(122, FIELD.y + 23.6, 1346); this.tower.copy(p.distanceTo(at) < t.distanceTo(at) || f.type === "quad" ? p : t); } }
      else if (snap || this.tower.distanceTo(at) > Math.max(160, s * 7, v * 3.4)) { const d = Math.max(v, 8) * 2.3 + s * 2, h = D.set(b.v[0], 0, b.v[2]); if (h.length() < 1) h.set(Math.sin(o.heading), 0, -Math.cos(o.heading)); h.normalize(); this.tower.copy(at).addScaledVector(h, d).addScaledVector(E.set(h.z, 0, -h.x), (s * 0.9 + 9) * (Math.random() < 0.5 ? 1 : -1)); this.tower.y = at.y + b.v[1] * 2.3 - s * 0.12 - 2; const g = this.floor(this.tower.x, this.tower.z, at.y + 60); this.tower.y = Math.max(this.tower.y, Math.max(g?.y ?? 0, 0) + 1.7); if (!snap) { this.v.gpu?.hold(); this.v.reset(); } }
      cam.position.copy(this.tower); cam.lookAt(at); const d = cam.position.distanceTo(at), want = Math.max(2.4, Math.min(52, (2 * Math.atan((s * (this.look === "pass" ? 1.1 : 0.95) + 1.5) / d) * 180) / Math.PI)); this.lens = snap ? want : this.lens + (want - this.lens) * near(4, dt);
    } else {
      // Behind: it swings after the nose a little late, falls back as the aircraft pulls away and closes up as it slows, and only leans part of the way over.
      const small = s < 1, back = small ? 1.5 : s * 1.28 + 3.2, up = small ? 0.42 : s * 0.24 + 1.0; if (steady) { this.carry.setFromEuler(new THREE.Euler(c.pitch, c.yaw, 0, "YXZ")); this.chase.cut(body, this.rides(f.type, s)); T.identity(); } else { const how = this.rides(f.type, s); if (snap) this.chase.cut(body, how); this.carry.copy(this.chase.step(dt, body, b.w[0], how)); T.setFromEuler(new THREE.Euler(Math.max(-1.3, Math.min(1.3, c.pitch)), c.yaw, 0, "YXZ")); } D.set(0, up * 0.55, back * (1 + this.surge * 0.012) + Math.min(small ? 0.5 : 6, v * 0.012)).applyQuaternion(T).add(O.set(0, up * 0.55, 0)).applyQuaternion(this.carry); const eye = E.copy(at).addScaledVector(O.set(0, up * 0.35, 0).applyQuaternion(this.carry), 1), want = D.add(at); const g = this.floor(want.x, want.z, Math.max(want.y, at.y) + 1), low = Math.max(g?.y ?? -1e9, this.sea ? Math.max(0, this.sea.at(want.x, want.z).height) : -1e9) + (small ? 0.2 : 0.9); if (want.y < low) want.y = low; if (o.over < 60) { O.copy(want).sub(eye); const l = O.length(), h = this.town.cast(eye, O.divideScalar(l), l + 0.3); if (h) want.copy(eye).addScaledVector(O, Math.max(small ? 0.3 : 2, h.distance - 0.4)); }
      cam.position.copy(want); cam.up.copy(UP).applyQuaternion(this.carry); D.set(0, 0, -s * 0.5).applyQuaternion(this.carry).multiplyScalar(steady ? 1 : Math.max(0, Math.cos(c.yaw))).add(eye); cam.lookAt(D); cam.up.copy(UP); if (shake > 0) cam.quaternion.multiply(T.setFromEuler(new THREE.Euler(jolt(1), jolt(2), jolt(3)))); this.lens = BASE + Math.min(9, v * 0.035);
    } cam.near = f.type === "quad" && this.look === "cockpit" ? 0.015 : 0.12; /* its eye sits five centimetres off the road */ cam.fov = this.lens;
  }
  private readonly chase = new Chase();
  private rides(type: string, s: number): Rides { return { quick: type === "quad" ? 5 : s > 20 ? 1.9 : 3.4, lean: type === "plane" ? (s < 20 ? 0.36 : 0.3) : 0.15, level: type !== "plane" }; }
  private yawWas = 0; private pitchWas = 0;
  /** For the rays, nearest and flown first. */
  instances(eye: THREE.Vector3): Instance[] { const out: Instance[] = []; if (this.now) out.push(...this.now.instances()); for (const k of this.parked.keys()) { const a = this.fleet.get(k)!; if (a.root.visible && a.root.position.distanceTo(eye) < 420) out.push(...a.instances()); } return out.slice(0, 190).concat(this.remote?.instances() ?? []); }
  beams(): DynamicLight[] { return this.now?.beams() ?? []; }
  /** Before the people take their step: whoever flies the drone holds what it is flown with. */
  hands_(dt: number): void { const who = this.now?.kind === "drone" ? this.holder : null; if (who && !this.remote) { this.remote = new Remote(this.v); this.v.roots.keep(this.remote.root); } if (this.remote && (who || this.remote.root.visible)) this.remote.held(who, dt); }
  /** As it sounds. */
  heard(): Flown | null {
    const a = this.now; if (!a || this.wait) return null; const f = a.flight, o = f.now, p = this.plane, feet = f.feet.filter((q) => q.load > 0 && !q.leg.skid), roll = feet.length ? Math.hypot(f.body.v[0], f.body.v[2]) : 0, slip = Math.max(0, ...feet.map((q) => q.slip)), touched = f.touched; this.chirp = Math.max(touched > 0.2 && roll > 15 ? 1 : 0, this.chirp - 0.07); f.touched = 0; const near_ = this.look === "cockpit" && f.type !== "quad";
    const slow = p ? Math.max(o.stall > 0.1 ? 0.5 + o.stall : 0, o.dial < p.slowest * 1.08 && !o.ground ? 0.6 : 0) : 0; return { of: f.type === "heli" ? "rotor" : f.type === "quad" ? "quad" : a.kind === "light" ? "prop" : a.kind === "jet" ? "jet" : "fan", at: this.place, turn: f.over ? 0 : f.type === "heli" ? (f as HeliFlight).turns : f.type === "quad" ? Math.sqrt((f as QuadFlight).motors.reduce((x, y) => x + y, 0) / 4) : p!.engines[0]!.spool * (p!.engines[0]!.e.kind === "propeller" ? 1 : 0.8) + (p!.engines[0]!.e.kind === "propeller" ? 0 : 0.2), load: f.over ? 0 : f.type === "plane" ? (f.lever > 1.02 ? f.lever : o.power) : o.power, speed: o.speed, inside: near_, horn: a.kind === "light" ? "reed" : p ? "shaker" : null, stall: Math.min(1, slow), on: feet.length ? "asphalt" : null, roll, skid: Math.min(1, Math.max(this.chirp, slip * 0.15)), brake: f.type === "plane" && this.hands.brake && roll > 1, touched };
  }
  private chirp = 0;
  setMode(): void { for (const a of this.fleet.values()) a.setMode("rays"); }
  /** What the flight display shows (hud/air.ts). */
  reads(): Aloft | null {
    const a = this.now; if (!a) return null; const f = a.flight, o = f.now, p = this.plane, q = this.quad, stages = p?.spec.stages.length ?? 0;
    return { name: NAMES[a.kind], look: LOOKS[this.look].toLowerCase(), kind: f.type, speed: p && o.ground && o.speed < 4 ? 0 : o.dial, height: o.over, climb: o.climb, heading: o.heading, pitch: o.pitch, lever: p ? p.lever : o.power, burner: Boolean(p && p.lever > 1.02), reverse: Boolean(p?.reverse), holds: f.hold.height !== null || f.hold.heading !== null, help: q ? (q.acro ? "Acrobatic" : null) : { some: null, full: "Help full", none: "Help none" }[f.help],
      gear: p?.spec.retracts ? p.gear : null, gearDown: p?.gearDown ?? true, flaps: p && stages > 1 ? { at: p.flaps / Math.max(...p.spec.stages), stage: p.stage, of: stages - 1, moving: Math.abs(p.spec.stages[p.stage]! - p.flaps) > 0.01 } : null, airbrake: Boolean(p?.airbrake), brake: Boolean(p && o.ground && this.hands.brake), far: q ? this.pilot.distanceTo(O.set(...f.body.at)) : null, way: o.speed > 3 && !o.ground ? f.body.v : null, warn: this.warns(a), seat: this.look === "cockpit", glass: a.kind === "jet" || a.kind === "airliner" || a.kind === "freighter" };
  }
  /** The one thing a pilot would want to be told now, the worst first, and nothing that is not so. */
  private warns(a: Aircraft): Warn | null {
    const f = a.flight, o = f.now, p = this.plane; if (f.over) return { text: `${f.over}. R starts again.`, bad: true }; if (o.ground) return null; const soon = o.climb < -0.5 ? o.over / -o.climb : 99;
    if (p) {
      const [most, least] = p.spec.manners.loads, landing = p.gear > 0.99 && o.dial < p.spec.manners.approach * 1.45; if (o.stall > 0.4) return { text: "Stall", bad: true }; if (!p.engines.some((e) => e.on)) return { text: "Engine out", bad: true };
      if (o.climb < -(landing ? 6 : 9) && soon < (landing ? 4 : 7)) return { text: "Sinking fast", bad: soon < 4 }; if (p.spec.retracts && p.gear < 0.99 && !p.gearDown && o.over < 150 && o.climb < -1 && o.dial < p.spec.manners.approach * 1.6) return { text: "Wheels are up", bad: o.over < 60 };
      if (o.g > most * 0.95) return { text: "Pulling too hard", bad: o.g > most * 1.05 }; if (o.g < least * 0.95) return { text: "Pushing too hard", bad: o.g < least * 1.05 }; if (o.stall > 0.12 || o.limit === "slow" || (o.dial < p.slowest * 1.08 && o.g > 0.7)) return { text: "Near the stall", bad: false }; if (o.limit === "fast" || o.dial > p.spec.manners.fast || o.mach > p.spec.manners.mach) return { text: "Too fast", bad: false };
    } else if (f.type === "heli") { const h = f as HeliFlight; if (!h.engine) return { text: "Engine out", bad: true }; if (h.turns < 0.93) return { text: "Rotor slow", bad: h.turns < 0.85 }; if (h.settling > 0.35) return { text: "Sinking in its own wind", bad: true }; if (o.climb < -5 && soon < 5) return { text: "Sinking fast", bad: soon < 2.5 }; }
    return null;
  }
}
