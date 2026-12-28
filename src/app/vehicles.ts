import * as THREE from "three";
import type { Viewer } from "../engine/viewer.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import { pack565 } from "../engine/rays/format.js";
import { makeCar, WHEELS, type CarPart } from "../town/car.js";
import { CLASS, specOf } from "../town/materials.js";
import { GRIP, tyreOf, type Tyre } from "../town/surfaces.js";
import type { Mode, Town } from "../town/town.js";
const DOWN = new THREE.Vector3(0, -1, 0), T = new THREE.Vector3(), O = new THREE.Vector3();
interface Mover { mesh: THREE.Object3D; prev: THREE.IUniform<THREE.Matrix4>; meshes: THREE.Mesh[] }
const lineAt = (l: number[][], s: number): { p: THREE.Vector3; h: number; end: boolean } => { for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (s <= d) { const t = s / d; return { p: new THREE.Vector3(a[0]! + (b[0]! - a[0]!) * t, 0, a[1]! + (b[1]! - a[1]!) * t), h: Math.atan2(-(b[0]! - a[0]!), -(b[1]! - a[1]!)), end: false }; } s -= d; } const e = l[l.length - 1]!; return { p: new THREE.Vector3(e[0]!, 0, e[1]!), h: 0, end: true }; };

export class Car {
  readonly root = new THREE.Group(); private readonly movers: Mover[] = []; private readonly wheels: THREE.Group[] = []; heading = 0; speed = 0; private steer = 0; private slip = 0; private roll = 0; readonly up = new THREE.Vector3(0, 1, 0); /** Its lamps are switched on; `lit` is how far up they have come. */ lights = false; lit = 0; /** When its driver thinks it is dark, in degrees of sun either side of the usual: a street never lights up all at once. */ readonly dusk = (Math.random() + Math.random() - 1) * 3.2; private readonly skin: THREE.MeshStandardMaterial[] = []; /** What the middle of the car stands on. */ on: Tyre = "asphalt"; /** Slowing down. */ braking = false;
  constructor(viewer: Viewer, parts: ReturnType<typeof makeCar>, private readonly rays: { body: Placed; wheel: Placed }, readonly paint: THREE.Color) {
    const mover = (list: CarPart[], parent: THREE.Object3D): void => {
      const prev = { value: new THREE.Matrix4() }, meshes = list.map((p) => {
        const s = specOf(p.mat), make = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: s.class === CLASS.painted ? paint : new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0, car: parts.glass }, null, viewer.surface); return m; }, pair = { rays: make(), maps: make() };
        // Its own copy of the material: where it was last frame is a uniform of its own.
        patchGbuffer(pair.rays, viewer.surface, prev); if (s.class === CLASS.painted) this.skin.push(pair.rays);
        const g = p.geometry; const m = new THREE.Mesh(g, pair.rays); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; parent.add(m); return m; });
      this.movers.push({ mesh: parent, prev, meshes });
    };
    { const all = new THREE.Box3(), high = new THREE.Box3(), p = new THREE.Vector3(); for (const l of parts.body) { const a = l.geometry.getAttribute("position"); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); if (Math.abs(p.x) > 0.95) continue; all.expandByPoint(p); if (p.y > 1.02) high.expandByPoint(p); } } const waist = 0.98, m = all.min, x = all.max; this.boxes.push([[m.x, 0, m.z], [x.x, waist, x.z]], [[high.min.x, waist, high.min.z], [high.max.x, high.max.y, high.max.z]]); }
    mover(parts.body, this.root); for (const w of WHEELS) { const g = new THREE.Group(); g.position.set(...w); this.root.add(g); this.wheels.push(g); mover(parts.wheel, g); }
  }
  /** What of it is in the way: the body, and the cabin above the waist. */ readonly boxes: [number[], number[]][] = [];
  setMode(mode: Mode): void { for (const m of this.movers) for (const x of m.meshes) x.material = (x.userData.pair as Record<Mode, THREE.Material>)[mode]; }
  drive(dt: number, throttle: number, turn: number, brake: boolean, town: Town): void {
    /* Tyres pull, brake and turn no harder than the ground lets them, and soft ground holds the car back. */ const v = this.speed, g = GRIP[this.on], hold = 9.5 * g.mu; this.speed += throttle * Math.min(hold, throttle * v < 0 ? 16 : 7.5 * (1 - Math.min(1, Math.abs(v) / 42))) * dt; this.speed -= Math.sign(v) * Math.min(Math.abs(v), (Math.abs(v) * 0.12 + (brake ? Math.min(hold * 1.1, Math.abs(v) * 2.6) : 0) + 9.81 * g.drag) * dt); if (!throttle && Math.abs(this.speed) < 0.15) this.speed = 0; this.speed = Math.max(-9, this.speed);
    this.steer += (turn * (0.58 / (1 + Math.abs(v) * 0.055)) - this.steer) * Math.min(1, dt * 7); const turning = Math.tan(this.steer) * v / 2.62, most = hold / Math.max(1, Math.abs(v)); this.heading += Math.max(-most, Math.min(most, turning)) * dt; const f = this.forward(T).clone(), step = v * dt;
    if (Math.abs(step) > 1e-4) { const dir = f.clone().multiplyScalar(Math.sign(step)); let stop = false; for (const y of [0.45, 0.9]) for (const x of [-0.75, 0, 0.75]) { O.copy(this.root.position).addScaledVector(this.up, y).add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(-x)); const h = town.cast(O, dir, 2.3 + Math.abs(step)); if (h && Math.abs(h.normal.y) < 0.55) stop = true; } if (stop) this.speed *= -0.2; else this.root.position.addScaledVector(f, step); }
    this.braking = brake || (throttle < 0 && v > 0.5); this.settle(town, dt); this.pose(dt);
  }
  lamps(on: boolean, dt: number): void { this.lights = on; this.lit = Math.max(0, Math.min(1, this.lit + (on ? dt : -dt) / 0.35)); }
  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }
  settle(town: Town, dt: number): void {
    const p = this.root.position, f = this.forward(new THREE.Vector3()), s = new THREE.Vector3(-f.z, 0, f.x), y = (a: number, b: number): number | null => { O.copy(p).addScaledVector(f, a).addScaledVector(s, b); O.y += 1.3; const h = town.cast(O, DOWN, 8); if (h) this.on = tyreOf(h.mat); return h ? O.y - h.distance : null; };
    const fr = y(1.3, 0), ba = y(-1.3, 0), l = y(0, -0.75), r = y(0, 0.75), have = [fr, ba, l, r].filter((v): v is number => v !== null); if (!have.length) return;
    const h = have.reduce((a, b) => a + b, 0) / have.length, k = Math.min(1, dt * 14); p.y = Math.abs(p.y - h) > 3 ? h : p.y + (h - p.y) * k;
    if (fr !== null && ba !== null && l !== null && r !== null) this.up.lerp(new THREE.Vector3(0, 1, 0).addScaledVector(f, -(fr - ba) / 2.6).addScaledVector(s, -(r - l) / 1.5).normalize(), k * 0.6).normalize();
  }
  pose(dt: number): void {
    this.roll -= (this.speed / 0.31) * dt; const f = this.forward(new THREE.Vector3()).projectOnPlane(this.up).normalize(), s = new THREE.Vector3().crossVectors(f, this.up); this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, this.up, f.clone().negate()));
    this.wheels.forEach((w, i) => w.rotation.set(this.roll, i < 2 ? this.steer : 0, 0, "YXZ"));
    /* How far the air has pushed the rain back over it. */ this.slip = (this.slip + Math.max(0, Math.abs(this.speed) - 2) * 0.05 * dt) % 900; for (const m of this.skin) { m.emissive.setRGB(this.lit, this.braking ? 1 : 0, 0); m.userData.slip = this.slip; }
  }
  /** Remember where everything was, then move it: the motion buffer is the difference. */
  commit(first: boolean): void { for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); this.root.updateMatrixWorld(true); if (first) for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); }
  instances(): Instance[] { const colour = pack565(this.paint.r, this.paint.g, this.paint.b); return this.movers.map((m, i) => ({ structure: i ? this.rays.wheel : this.rays.body, matrix: m.mesh.matrixWorld, colour })); }
  beams(): DynamicLight[] { if (!this.lit) return []; const f = this.forward(new THREE.Vector3()).projectOnPlane(this.up).normalize(), s = new THREE.Vector3().crossVectors(f, this.up); return [-0.55, 0.55].map((x) => ({ position: this.root.position.clone().addScaledVector(this.up, 0.58).addScaledVector(f, 2.28).addScaledVector(s, x), direction: f.clone().addScaledVector(this.up, -0.09).normalize(), colour: new THREE.Color(1, 0.93, 0.82), power: 30 * this.lit, cone: 0.8 })); }
}
/** Cars that follow the street plan, keeping left, a safe way behind whatever is in front. */
export class Traffic {
  readonly cars: { car: Car; line: number[][]; long: number; s: number; v: number; now: number; back: boolean }[] = [];
  constructor(private readonly roads: number[][][]) {}
  add(car: Car, road: number, s: number, v: number, back: boolean): void { const line = this.roads[road % this.roads.length]!; let long = 0; for (let i = 1; i < line.length; i++) long += Math.hypot(line[i]![0]! - line[i - 1]![0]!, line[i]![1]! - line[i - 1]![1]!); this.cars.push({ car, line, long, s: s % Math.max(1, long), v, now: v, back }); }
  /** `others`: people, and the car somebody is driving. */
  step(dt: number, town: Town, others: THREE.Vector3[]): void {
    for (const c of this.cars) {
      const me = c.car.root.position, f = c.car.forward(new THREE.Vector3()); let room = 1e9; const see = (p: THREE.Vector3, half: number): void => { const x = p.x - me.x, z = p.z - me.z, on = x * f.x + z * f.z, off = Math.abs(x * f.z - z * f.x); if (on > 0 && on < 40 && off < 1.5) room = Math.min(room, on - half); }; for (const o of this.cars) if (o !== c) see(o.car.root.position, 4.6); for (const p of others) see(p, 3.4);
      const want = room < 2 ? 0 : Math.min(c.v, Math.max(0, (room - 1.5) * 0.7)), most = want < c.now ? 7 : 2.2, was = c.now; c.now += Math.max(-most * dt, Math.min(most * dt, want - c.now)); c.car.braking = want < was - 0.4;
      c.s += c.now * dt; let l = c.back ? [...c.line].reverse() : c.line, at = lineAt(l, c.s); if (at.end) { c.back = !c.back; c.s = 0; l = c.back ? [...c.line].reverse() : c.line; at = lineAt(l, 0); } const ahead = lineAt(l, c.s + 4), h = ahead.end ? at.h : Math.atan2(-(ahead.p.x - at.p.x), -(ahead.p.z - at.p.z)); let d = h - c.car.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); c.car.heading += Math.abs(d) > 1.5 ? d : d * Math.min(1, dt * 5); const g = c.car.forward(T), y = me.y; me.set(at.p.x + g.z * 1.7, y, at.p.z - g.x * 1.7); if (y === 0) me.y = 30; c.car.speed = c.now; if (me.y === 30) { const hit = town.cast(new THREE.Vector3(me.x, 90, me.z), DOWN, 200); if (hit) me.y = 90 - hit.distance; } c.car.settle(town, dt); c.car.pose(dt);
    }
  }
}
/** Cars left at the kerb: places are found by feeling for it, once the street is there, and the nearest places have the cars. */
export class Parking {
  private readonly spots: { x: number; z: number; h: number; seen: boolean; y: number; car: Car | null }[] = []; private next = 0;
  constructor(private readonly roads: number[][][], readonly cars: Car[]) {
    let seed = 5; const r = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647; for (const l of roads) for (const side of [1, -1]) for (let s = 14; ; s += 5.6 + r() * 1.2) { const a = lineAt(l, s); if (a.end) break; if (r() < 0.5) continue; this.spots.push({ x: a.p.x, z: a.p.z, h: a.h + (side > 0 ? 0 : Math.PI), seen: false, y: NaN, car: null}); }
  }
  private feel(town: Town, s: Parking["spots"][number]): void {
    const f = new THREE.Vector3(-Math.sin(s.h), 0, -Math.cos(s.h)), out = new THREE.Vector3(f.z, 0, -f.x), down = (a: number, b: number): number | null => { const h = town.cast(new THREE.Vector3(s.x + f.x * a + out.x * b, 60, s.z + f.z * a + out.z * b), DOWN, 90); return h ? 60 - h.distance : null; }; const mid = down(0, 0.5); if (mid === null) return; s.seen = true;
    let kerb = 0, last = mid, low = mid; for (let b = 2; b < 8; b += 0.12) { const y = down(0, b); if (y === null || Math.abs(y - last) > 0.3) return; last = y; low = Math.min(low, y); if (y - low > 0.04) { kerb = b; break; } } if (kerb < 3.9) return; const b = kerb - 1.15;
    for (const a of [-2.7, -1.3, 0, 1.3, 2.7]) { const k = down(a, kerb + 0.7), e = down(a, b + 0.85), g = down(a, b - 0.85); if (k === null || e === null || g === null || k - e < 0.03 || k - e > 0.35 || Math.abs(e - g) > 0.12) return; }
    // Not at a corner, where another street comes in.
    let near = 0; for (const l of this.roads) if (l.some(([x, z]) => Math.hypot(x! - s.x, z! - s.z) < 9 && !this.same(l, s))) near++; if (near) return; s.x += out.x * b; s.z += out.z * b; s.y = down(0, 0) ?? mid;
  }
  private same(l: number[][], s: { x: number; z: number }): boolean { let best = 1e9; for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, t = Math.min(1, Math.max(0, ((s.x - a[0]!) * dx + (s.z - a[1]!) * dz) / (dx * dx + dz * dz || 1))); best = Math.min(best, Math.hypot(a[0]! + dx * t - s.x, a[1]! + dz * t - s.z)); } return best < 0.6; }
  step(eye: THREE.Vector3, town: Town, keep: THREE.Vector3[]): void {
    for (let i = 0, n = 0; i < 60 && n < 2; i++) { const s = this.spots[(this.next = (this.next + 1) % Math.max(1, this.spots.length))]; if (s && !s.seen && Math.hypot(s.x - eye.x, s.z - eye.z) < 170) { this.feel(town, s); n++; } }
    const far = (s: { x: number; z: number }): number => Math.hypot(s.x - eye.x, s.z - eye.z), free = this.cars.filter((c) => !this.spots.some((s) => s.car === c)), want = this.spots.filter((s) => !s.car && !Number.isNaN(s.y) && far(s) < 150 && !keep.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < 5)).sort((a, b) => far(a) - far(b));
    for (const s of this.spots) if (s.car && far(s) > 190) { free.push(s.car); s.car.root.visible = false; s.car = null; }
    for (const s of want) { const c = free.pop(); if (!c) break; s.car = c; c.root.visible = true; c.root.position.set(s.x, s.y, s.z); c.heading = s.h; c.speed = 0; c.up.set(0, 1, 0); c.settle(town, 1); c.pose(0); c.commit(true); }
  }
}
