import * as THREE from "three";
import type { Viewer } from "../engine/viewer.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import { pack565 } from "../engine/rays/format.js";
import { makeCar, WHEELS, type CarPart } from "../town/car.js";
import { specOf } from "../town/materials.js";
import type { Mode, Town } from "../town/town.js";
const DOWN = new THREE.Vector3(0, -1, 0), T = new THREE.Vector3(), O = new THREE.Vector3();
interface Mover { mesh: THREE.Object3D; prev: THREE.IUniform<THREE.Matrix4>; meshes: THREE.Mesh[] }
const lineAt = (l: number[][], s: number): { p: THREE.Vector3; h: number; end: boolean } => { for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (s <= d) { const t = s / d; return { p: new THREE.Vector3(a[0]! + (b[0]! - a[0]!) * t, 0, a[1]! + (b[1]! - a[1]!) * t), h: Math.atan2(-(b[0]! - a[0]!), -(b[1]! - a[1]!)), end: false }; } s -= d; } const e = l[l.length - 1]!; return { p: new THREE.Vector3(e[0]!, 0, e[1]!), h: 0, end: true }; };

export class Car {
  readonly root = new THREE.Group(); private readonly movers: Mover[] = []; private readonly wheels: THREE.Group[] = []; heading = 0; speed = 0; private steer = 0; private roll = 0; readonly up = new THREE.Vector3(0, 1, 0); lights = false; private readonly head: THREE.MeshStandardMaterial[] = [];
  constructor(viewer: Viewer, parts: ReturnType<typeof makeCar>, private readonly rays: { body: Placed; wheel: Placed }, readonly paint: THREE.Color) {
    const mover = (list: CarPart[], parent: THREE.Object3D): void => {
      const prev = { value: new THREE.Matrix4() }, meshes = list.map((p) => {
        const s = specOf(p.mat), make = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: p.mat === "car.paint" ? paint : new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0 }, null, viewer.surface); return m; }, pair = { rays: make(), maps: make() };
        // Its own copy of the material: where it was last frame is a uniform of its own.
        patchGbuffer(pair.rays, viewer.surface, prev); if (p.mat === "car.head" || p.mat === "car.tail") for (const m of [pair.rays, pair.maps]) { m.emissive.set(p.mat === "car.head" ? 0xfff0dd : 0xff1408); m.emissiveIntensity = 0; m.userData.power = p.mat === "car.head" ? 9 : 2.5; this.head.push(m); }
        const g = p.geometry.clone(), n = g.getAttribute("position").count; g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(n * 4).fill(255), 4, true)); const m = new THREE.Mesh(g, pair.rays); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; parent.add(m); return m; });
      this.movers.push({ mesh: parent, prev, meshes });
    };
    mover(parts.body, this.root); for (const w of WHEELS) { const g = new THREE.Group(); g.position.set(...w); this.root.add(g); this.wheels.push(g); mover(parts.wheel, g); }
  }
  setMode(mode: Mode): void { for (const m of this.movers) for (const x of m.meshes) x.material = (x.userData.pair as Record<Mode, THREE.Material>)[mode]; }
  drive(dt: number, throttle: number, turn: number, brake: boolean, town: Town): void {
    const v = this.speed; this.speed += (throttle * (throttle * v < 0 ? 16 : 7.5 * (1 - Math.min(1, Math.abs(v) / 42)))) * dt; this.speed -= v * (0.12 + (brake ? 2.6 : 0)) * dt; if (!throttle && Math.abs(this.speed) < 0.15) this.speed = 0; this.speed = Math.max(-9, this.speed);
    this.steer += (turn * (0.58 / (1 + Math.abs(v) * 0.055)) - this.steer) * Math.min(1, dt * 7); this.heading += (Math.tan(this.steer) * v / 2.62) * dt; const f = this.forward(T).clone(), step = v * dt;
    if (Math.abs(step) > 1e-4) { const dir = f.clone().multiplyScalar(Math.sign(step)); let stop = false; for (const y of [0.45, 0.9]) for (const x of [-0.75, 0, 0.75]) { O.copy(this.root.position).addScaledVector(this.up, y).add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(-x)); const h = town.cast(O, dir, 2.3 + Math.abs(step)); if (h && Math.abs(h.normal.y) < 0.55) stop = true; } if (stop) this.speed *= -0.2; else this.root.position.addScaledVector(f, step); }
    this.settle(town, dt); this.pose(dt);
  }
  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)); }
  settle(town: Town, dt: number): void {
    const p = this.root.position, f = this.forward(new THREE.Vector3()), s = new THREE.Vector3(-f.z, 0, f.x), y = (a: number, b: number): number | null => { O.copy(p).addScaledVector(f, a).addScaledVector(s, b); O.y += 1.3; const h = town.cast(O, DOWN, 8); return h ? O.y - h.distance : null; };
    const fr = y(1.3, 0), ba = y(-1.3, 0), l = y(0, -0.75), r = y(0, 0.75), have = [fr, ba, l, r].filter((v): v is number => v !== null); if (!have.length) return;
    const h = have.reduce((a, b) => a + b, 0) / have.length, k = Math.min(1, dt * 14); p.y = Math.abs(p.y - h) > 3 ? h : p.y + (h - p.y) * k;
    if (fr !== null && ba !== null && l !== null && r !== null) this.up.lerp(new THREE.Vector3(0, 1, 0).addScaledVector(f, -(fr - ba) / 2.6).addScaledVector(s, -(r - l) / 1.5).normalize(), k * 0.6).normalize();
  }
  pose(dt: number): void {
    this.roll -= (this.speed / 0.31) * dt; const f = this.forward(new THREE.Vector3()).projectOnPlane(this.up).normalize(), s = new THREE.Vector3().crossVectors(f, this.up); this.root.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, this.up, f.clone().negate()));
    this.wheels.forEach((w, i) => w.rotation.set(this.roll, i < 2 ? this.steer : 0, 0, "YXZ"));
    for (const m of this.head) m.emissiveIntensity = this.lights ? (m.userData.power as number) : 0;
  }
  /** Remember where everything was, then move it: the motion buffer is the difference. */
  commit(first: boolean): void { for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); this.root.updateMatrixWorld(true); if (first) for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); }
  instances(): Instance[] { const colour = pack565(this.paint.r, this.paint.g, this.paint.b); return this.movers.map((m, i) => ({ structure: i ? this.rays.wheel : this.rays.body, matrix: m.mesh.matrixWorld, colour })); }
  beams(): DynamicLight[] { if (!this.lights) return []; const f = this.forward(new THREE.Vector3()).projectOnPlane(this.up).normalize(), s = new THREE.Vector3().crossVectors(f, this.up); return [-0.55, 0.55].map((x) => ({ position: this.root.position.clone().addScaledVector(this.up, 0.58).addScaledVector(f, 2.28).addScaledVector(s, x), direction: f.clone().addScaledVector(this.up, -0.09).normalize(), colour: new THREE.Color(1, 0.93, 0.82), power: 26, cone: 0.8 })); }
}
/** Cars that follow the street plan, keeping left. */
export class Traffic {
  readonly cars: { car: Car; line: number[][]; s: number; v: number; back: boolean }[] = [];
  constructor(private readonly roads: number[][][]) {}
  add(car: Car, road: number, s: number, v: number, back: boolean): void { this.cars.push({ car, line: this.roads[road % this.roads.length]!, s, v, back }); }
  step(dt: number, town: Town): void {
    for (const c of this.cars) { c.s += c.v * dt; let l = c.back ? [...c.line].reverse() : c.line, at = lineAt(l, c.s); if (at.end) { c.back = !c.back; c.s = 0; l = c.back ? [...c.line].reverse() : c.line; at = lineAt(l, 0); } const ahead = lineAt(l, c.s + 4), h = ahead.end ? at.h : Math.atan2(-(ahead.p.x - at.p.x), -(ahead.p.z - at.p.z)); let d = h - c.car.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); c.car.heading += Math.abs(d) > 1.5 ? d : d * Math.min(1, dt * 5); const f = c.car.forward(T), y = c.car.root.position.y; c.car.root.position.set(at.p.x + f.z * 1.7, y, at.p.z - f.x * 1.7); if (y === 0) c.car.root.position.y = 30; c.car.speed = c.v; const was = c.car.root.position.y; if (was === 30) { const hit = town.cast(new THREE.Vector3(c.car.root.position.x, 90, c.car.root.position.z), DOWN, 200); if (hit) c.car.root.position.y = 90 - hit.distance; } c.car.settle(town, dt); c.car.pose(dt); }
  }
}
