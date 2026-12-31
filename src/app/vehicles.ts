import * as THREE from "three";
import type { Viewer } from "../engine/viewer.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface, surfaceOf } from "../engine/render/surface.js";
import { pack565 } from "../engine/rays/format.js";
import { AJAR, type Cockpit, HINGE, LID_HINGE, makeCar, RAISED, RIM, WHEELS, type CarPart } from "../town/car.js";
import { CLASS, specOf } from "../town/materials.js";
import { GRIP, tyreOf, type Tyre } from "../town/surfaces.js";
import type { Mode, Town } from "../town/town.js";
const DOWN = new THREE.Vector3(0, -1, 0), T = new THREE.Vector3(), O = new THREE.Vector3();
interface Mover { mesh: THREE.Object3D; prev: THREE.IUniform<THREE.Matrix4>; meshes: THREE.Mesh[] }
const lineAt = (l: number[][], s: number): { p: THREE.Vector3; h: number; end: boolean } => { for (let i = 1; i < l.length; i++) { const a = l[i - 1]!, b = l[i]!, d = Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!); if (s <= d) { const t = s / d; return { p: new THREE.Vector3(a[0]! + (b[0]! - a[0]!) * t, 0, a[1]! + (b[1]! - a[1]!) * t), h: Math.atan2(-(b[0]! - a[0]!), -(b[1]! - a[1]!)), end: false }; } s -= d; } const e = l[l.length - 1]!; return { p: new THREE.Vector3(e[0]!, 0, e[1]!), h: 0, end: true }; };

export class Car {
  readonly root = new THREE.Group(); protected readonly movers: Mover[] = []; private readonly wheels: THREE.Group[] = []; heading = 0; speed = 0; private steer = 0; private slip = 0; private roll = 0; readonly up = new THREE.Vector3(0, 1, 0); /** Its lamps are switched on; `lit` is how far up they have come. */ lights = false; lit = 0; /** When its driver thinks it is dark, in degrees of sun either side of the usual: a street never lights up all at once. */ readonly dusk = (Math.random() + Math.random() - 1) * 3.2; protected readonly skin: THREE.MeshStandardMaterial[] = []; /** All that is painted as its inside, and what of that is too small to be seen from far off. */ protected readonly room: THREE.MeshStandardMaterial[] = []; protected readonly small: THREE.Mesh[] = []; /** What its dials say besides: how hard the engine turns, 0 to 1, and the hour. */ revs = 0; static hour = 12; /** How far the front wheels are turned. */ get steered(): number { return this.steer; } /** What the middle of the car stands on. */ on: Tyre = "asphalt"; /** Slowing down. */ braking = false;
  readonly shell: { body: CarPart[]; glass: readonly number[] };
  constructor(private readonly viewer: Viewer, parts: ReturnType<typeof makeCar>, private readonly rays: { body: Placed; wheel: Placed; door?: Placed; steering?: Placed; lid?: Placed }, readonly paint: THREE.Color) {
    this.shell = { body: parts.body, glass: parts.glass };
    const mover = (list: CarPart[], parent: THREE.Object3D): void => {
      const prev = { value: new THREE.Matrix4() }, meshes = list.filter((p) => p.mat !== "car.shine" && p.mat !== "car.lamp" /* light for the rays alone */).map((p) => {
        const s = specOf(p.mat), make = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: s.class === CLASS.painted ? paint : new THREE.Color().setRGB(...((p.trim ?? s.colour) as [number, number, number])), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0, car: p.trim ? [0, 0, 0.7, 12] : parts.glass }, null, viewer.surface); return m; }, pair = { rays: make(), maps: make() };
        // Its own copy of the material: where it was last frame is a uniform of its own.
        patchGbuffer(pair.rays, viewer.surface, prev); if (s.class === CLASS.painted) this.skin.push(pair.rays); if (p.trim) this.room.push(pair.rays);
        const g = p.geometry; const m = new THREE.Mesh(g, pair.rays); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; parent.add(m); if (p.mat === "car.small") this.small.push(m); return m; });
      this.movers.push({ mesh: parent, prev, meshes });
    };
    { const all = new THREE.Box3(), high = new THREE.Box3(), p = new THREE.Vector3(); for (const l of parts.body) { const a = l.geometry.getAttribute("position"); for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i); if (Math.abs(p.x) > 0.95) continue; all.expandByPoint(p); if (p.y > 1.02) high.expandByPoint(p); } } const waist = 0.98, m = all.min, x = all.max; this.boxes.push([[m.x, 0, m.z], [x.x, waist, x.z]], [[high.min.x, waist, high.min.z], [high.max.x, high.max.y, high.max.z]]); }
    this.glass = new THREE.Mesh(parts.panes.geometry, viewer.glassMaterial); this.glass.matrixAutoUpdate = this.glass.matrixWorldAutoUpdate = false; this.glass.userData.pane = [1, 0, 0]; this.glass.visible = false; /* until it is first set down (commit): a car kept waiting would leave its windows at the world's middle, a metre across */ this.pane = parts.panes.box; this.raised = parts.raised; this.cockpit = parts.cockpit; this.seat = (list) => mover(list, this.board_);
    mover(parts.body, this.root); for (const w of WHEELS) { const g = new THREE.Group(); g.position.set(...w); this.root.add(g); this.wheels.push(g); mover(parts.wheel, g); }
    if (parts.door) { this.root.add(this.leaf); mover(parts.door.parts, this.leaf); const g = new THREE.Mesh(parts.door.panes.geometry, viewer.glassMaterial); g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false; g.userData.pane = this.glass.userData.pane; this.glass.add(g); this.leafPane = { mesh: g, box: parts.door.panes.box }; }
    if (parts.lid) { this.root.add(this.lid_); mover(parts.lid.parts, this.lid_); const g = new THREE.Mesh(parts.lid.panes.geometry, viewer.glassMaterial); g.matrixAutoUpdate = g.matrixWorldAutoUpdate = false; g.userData.pane = this.glass.userData.pane; this.glass.add(g); this.lidPane = { mesh: g, box: parts.lid.panes.box }; }
    if (parts.steering) { this.steering.position.set(...parts.cockpit.wheel); this.root.add(this.steering); mover(parts.steering.parts, this.steering); }
  }
  /** Where its driver sits and what they hold. */ readonly cockpit: Cockpit; readonly glass: THREE.Mesh; private readonly pane: THREE.Matrix4; private readonly raised: number; private readonly seat: (list: CarPart[]) => void; private readonly board_ = new THREE.Group(); private driver: Placed | null = null;
  /** The driver's door, hung at its front edge, and how far open it is, 0 to 1. */ private readonly leaf = new THREE.Group(); protected get door_(): THREE.Group { return this.leaf; } private leafPane: { mesh: THREE.Mesh; box: THREE.Matrix4 } | null = null; ajar = 0; get opens(): boolean { return this.leafPane !== null; }
  /** Its back, if that opens: hung from the roof, and how far up it is, 0 to 1. */ protected readonly lid_ = new THREE.Group(); private lidPane: { mesh: THREE.Mesh; box: THREE.Matrix4 } | null = null; lifted = 0; get lifts(): boolean { return this.lidPane !== null; }
  /** A place on the driver's door, given for when it is shut, in the car's own axes. */ onDoor(x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 { const a = this.ajar * AJAR, c = Math.cos(a), s = Math.sin(a), X = x - HINGE[0], Z = z - HINGE[2]; return out.set(HINGE[0] + X * c + Z * s, y, HINGE[2] - X * s + Z * c); }
  protected readonly steering = new THREE.Group();
  /** The steering wheel, in the car's own axes, for whoever puts hands on it: its middle, how far its top leans away (about x), how far it is turned from straight ahead (to the left is more), and its rim. */
  /** How far the steering wheel is wanted round, and how far it is: hands turn it (app/wheel.ts), or without any it turns itself. */ get wants(): number { return this.steer * 5; } private turned = 0; /** Somebody's hands are on it. */ handed = false;
  turnTo(angle: number): void { this.turned = angle; const r = this.rim(); this.steering.rotation.set(-r.tilt, 0, r.angle, "XYZ"); }
  rim(): { centre: readonly [number, number, number]; tilt: number; angle: number; radius: number; thick: number } { return { centre: this.cockpit.wheel, tilt: this.cockpit.rake, angle: this.turned, radius: RIM.radius, thick: RIM.thick }; }
  /** Somebody gets in: they come once the bodies have loaded. */
  board(who: { parts: CarPart[]; placed: Placed }): void { if (this.driver) return; this.driver = who.placed; this.board_.position.y = this.raised; this.root.add(this.board_); this.seat(who.parts); this.board_.updateMatrixWorld(true); this.movers[this.movers.length - 1]!.prev.value.copy(this.board_.matrixWorld); }
  /** What of it is in the way: the body, and the cabin above the waist. */ readonly boxes: [number[], number[]][] = [];
  setMode(mode: Mode): void { for (const m of this.movers) for (const x of m.meshes) x.material = (x.userData.pair as Record<Mode, THREE.Material>)[mode]; }
  drive(dt: number, throttle: number, turn: number, brake: boolean, town: Town): void {
    /* Tyres pull, brake and turn no harder than the ground lets them, and soft ground holds the car back. */ const v = this.speed, g = GRIP[this.on], hold = 9.5 * g.mu; this.speed += throttle * Math.min(hold, throttle * v < 0 ? 16 : 7.5 * (1 - Math.min(1, Math.abs(v) / 42))) * dt; this.speed -= Math.sign(v) * Math.min(Math.abs(v), (Math.abs(v) * 0.12 + (brake ? Math.min(hold * 1.1, Math.abs(v) * 2.6) : 0) + 9.81 * g.drag) * dt); if (!throttle && Math.abs(this.speed) < 0.15) this.speed = 0; this.speed = Math.max(-9, this.speed);
    this.steer += (turn * (0.58 / (1 + Math.abs(v) * 0.055)) - this.steer) * Math.min(1, dt * 7); const turning = Math.tan(this.steer) * v / 2.62, most = hold / Math.max(1, Math.abs(v)); this.heading += Math.max(-most, Math.min(most, turning)) * dt; const f = this.forward(T).clone(), step = v * dt;
    if (Math.abs(step) > 1e-4) {
      const dir = f.clone().multiplyScalar(Math.sign(step)); let stop = false; for (const y of [0.45, 0.9]) for (const x of [-0.75, 0, 0.75]) { O.copy(this.root.position).addScaledVector(this.up, y).add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(-x)); const h = town.cast(O, dir, 2.3 + Math.abs(step)); if (h && Math.abs(h.normal.y) < 0.55) stop = true; } if (stop) this.speed *= -0.2;
      // Furniture, trees, cars and people: out of whatever it has driven into by the shortest way, and slower the more squarely it was met. In short goes, so that nothing thin is jumped over.
      else for (let i = 0, n = Math.ceil(Math.abs(step) / 0.3), way = Math.sign(step); i < n && this.speed * way > 0; i++) { const was = this.root.position.clone(), had = town.knock(this)?.deep ?? 0; this.root.position.addScaledVector(f, step / n); for (let k = 0; k < 3; k++) { const b = town.knock(this); if (!b) break; this.root.position.x += b.x * (b.deep + 1e-3); this.root.position.z += b.z * (b.deep + 1e-3); const into = -(f.x * b.x + f.z * b.z) * way; if (into > 0) this.speed *= 1 - 1.2 * into * into; } /* Wedged between two things: no further. */ if ((town.knock(this)?.deep ?? 0) > Math.max(0.03, had)) { this.root.position.copy(was); this.speed *= -0.1; } }
    }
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
    { if (!this.handed) this.turnTo(this.turned + Math.max(-6 * dt, Math.min(6 * dt, this.wants - this.turned))); this.leaf.rotation.y = this.ajar * AJAR; this.onDoor(0, 0, 0, this.leaf.position); if (this.lidPane) { const a = -this.lifted * RAISED, [, y, z] = LID_HINGE; this.lid_.rotation.x = a; this.lid_.position.set(0, y - y * Math.cos(a) + z * Math.sin(a), z - y * Math.sin(a) - z * Math.cos(a)); } }
    /* How far the air has pushed the rain back over it. */ this.slip = (this.slip + Math.max(0, Math.abs(this.speed) - 2) * 0.05 * dt) % 900; for (const m of this.skin) { m.emissive.setRGB(this.lit, this.braking ? 1 : 0, this.speed < -0.15 ? 1 : 0); m.userData.slip = this.slip; } for (const m of this.room) { const f = surfaceOf(m); f.car![0] = Math.abs(this.speed) * 3.6; f.car![1] = this.revs; f.car![3] = Car.hour; f.scale = (this.heading / (Math.PI * 2)) % 1; m.userData.slip = this.lit; m.emissive.setRGB(this.courtesy, 0, 0); }
  }
  /** The lamp overhead, on while the door stands open after dark. */ private get courtesy(): number { return this.lit * Math.min(1, this.ajar * 5); } /** How brightly its screens and that lamp shine. */ get glow(): [number, number] { return [0.55 - 0.3 * this.lit, 5 * this.courtesy]; }
  /** Remember where everything was, then move it: the motion buffer is the difference. */
  commit(first: boolean): void { if (this.small.length) { const near = this.root.position.distanceTo(this.viewer.camera.position) < (this.small[0]!.visible ? 8 : 7.5); for (const m of this.small) m.visible = near; } for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); this.root.updateMatrixWorld(true); if (first) for (const m of this.movers) m.prev.value.copy(m.mesh.matrixWorld); this.glass.visible = this.root.visible; this.glass.matrixWorld.multiplyMatrices(this.root.matrixWorld, this.pane); const w = this.glass.userData.pane as number[]; w[1] = this.viewer.settings.rain ?? 0; w[2] = this.slip; if (this.leafPane) this.leafPane.mesh.matrixWorld.multiplyMatrices(this.leaf.matrixWorld, this.leafPane.box); if (this.lidPane) this.lidPane.mesh.matrixWorld.multiplyMatrices(this.lid_.matrixWorld, this.lidPane.box); }
  /** From where it is to where it was a frame ago. */ back(out: THREE.Matrix4): void { const m = this.movers[0]!; out.copy(m.mesh.matrixWorld).invert().premultiply(m.prev.value); }
  instances(): Instance[] { const colour = pack565(this.paint.r, this.paint.g, this.paint.b); const r = this.rays, of = (m: THREE.Object3D): Placed | null | undefined => (m === this.root ? r.body : m === this.board_ ? this.driver : m === this.leaf ? r.door : m === this.lid_ ? r.lid : m === this.steering ? r.steering : this.wheels.includes(m as THREE.Group) ? r.wheel : null); return this.movers.flatMap((m) => { const s = of(m.mesh); return s ? [{ structure: s, matrix: m.mesh.matrixWorld, colour }] : []; }); }
  /** Its lamps as points for whoever is far off and high up (gpu/points.ts), into `to` from point `n` on; how many there are then. A head lamp is bright along its beam and little to the side of it, a tail lamp is seen from behind. */
  far(eye: THREE.Vector3, to: Float32Array, n: number): number {
    if (!this.lit) return n; const c = -Math.sin(this.heading), k = -Math.cos(this.heading), P = this.root.position, x = eye.x - P.x, y = eye.y - P.y, z = eye.z - P.z, d = Math.max(1, Math.hypot(x, y, z)), front = ((x * c + z * k) / d); const head = front > 0 ? 1.2 + 26 * front ** 6 : 0, tail = front < 0.2 ? (this.braking ? 5 : 1.6) * Math.min(1, 0.4 - front) : 0;
    for (const [on, end, r, g, b] of [[head, 2.28, 1, 0.93, 0.82], [tail, -2.2, 1, 0.05, 0.03]] as const) if (on > 0 && (n + 1) * 8 <= to.length) to.set([P.x + c * end, P.y + 0.65, P.z + k * end, 0, r * on * this.lit, g * on * this.lit, b * on * this.lit, 90], n++ * 8); return n;
  }
  beams(): DynamicLight[] { if (!this.lit) return []; const f = this.forward(new THREE.Vector3()).projectOnPlane(this.up).normalize(), s = new THREE.Vector3().crossVectors(f, this.up); return [-0.55, 0.55].map((x) => ({ position: this.root.position.clone().addScaledVector(this.up, 0.58).addScaledVector(f, 2.28).addScaledVector(s, x), direction: f.clone().addScaledVector(this.up, -0.09).normalize(), colour: new THREE.Color(1, 0.93, 0.82), power: 30 * this.lit, cone: 0.8 })); }
}
/** One way along a street, a place every metre: the middle of the road, and the way to face. */
interface Track { x: Float32Array; z: Float32Array; h: Float32Array; long: number }
const trackOf = (l: number[][]): Track => { const x: number[] = [], z: number[] = [], h: number[] = []; for (let s = 0; ; s++) { const a = lineAt(l, s); if (a.end && s) break; const b = lineAt(l, s + 4); x.push(a.p.x); z.push(a.p.z); h.push(b.end && h.length ? h[h.length - 1]! : Math.atan2(-(b.p.x - a.p.x), -(b.p.z - a.p.z))); } return { x: Float32Array.from(x), z: Float32Array.from(z), h: Float32Array.from(h), long: x.length - 1 }; };
interface Driver { car: Car; there: Track; home: Track; s: number; v: number; now: number; back: boolean; /** How long it has stood for another car. */ stood: number; /** What there is ahead of its bumper. */ room: number; /** How far from the middle of the road it keeps: less, going by a parked car on a narrow street. */ lane: number }
const LANE = 1.7, NOSE = 2.25;
/** Cars that follow the street plan, keeping left, a safe way behind whatever is in front, and stopping for anybody in the road. */
export class Traffic {
  readonly cars: Driver[] = [];
  constructor(private readonly roads: number[][][]) {} private readonly tracks = new Map<number, [Track, Track]>();
  add(car: Car, road: number, s: number, v: number, back: boolean): void { const k = road % this.roads.length; let t = this.tracks.get(k); if (!t) this.tracks.set(k, (t = [trackOf(this.roads[k]!), trackOf([...this.roads[k]!].reverse())])); this.cars.push({ car, there: t[0], home: t[1], s: s % Math.max(1, t[0].long), v, now: v, back, stood: 0, room: 99, lane: LANE }); }
  /** How far along the way ahead a round thing is met, or nothing. Felt for where the car will really go, round bends too, and from where it is across the road to where it will be `back` to. */
  private meets(t: Track, s: number, most: number, x: number, z: number, wide: number, lane: number, back = lane): number {
    for (let i = Math.ceil(s), n = Math.min(t.long, Math.floor(s + most)); i <= n; i++) { const h = t.h[i]!, dx = x - (t.x[i]! - Math.cos(h) * lane), dz = z - (t.z[i]! + Math.sin(h) * lane), across = dx * Math.cos(h) - dz * Math.sin(h), on = -dx * Math.sin(h) - dz * Math.cos(h); if (on > 1.2 || on < -0.6 || across > wide || across < -wide - (back - lane)) continue; return i + on - s; } return 1e9;
  }
  /** `folk`: people, and how fast they go; `driven`: the car somebody is driving. */
  step(dt: number, town: Town, folk: { at: THREE.Vector3; vel: THREE.Vector3 }[], driven: Car, parked: Car[] = []): void {
    this.cars.forEach((c, n) => {
      const me = c.car.root.position; let t = c.back ? c.home : c.there, room = 1e9, held = false; const look = NOSE + 7 + (c.now * c.now) / 6, near = (x: number, z: number): boolean => Math.abs(x - me.x) < look + 4 && Math.abs(z - me.z) < look + 4;
      // Somebody in the way, or about to be.
      for (const p of folk) for (const soon of [0, 0.4, 0.9]) { const x = p.at.x + p.vel.x * soon, z = p.at.z + p.vel.z * soon; if (near(x, z) && Math.abs(p.at.y - me.y) < 2.2 + 0.25 * Math.hypot(x - me.x, z - me.z)) { const d = this.meets(t, c.s, look, x, z, soon ? 1.15 : 1.4, c.lane, LANE) - NOSE - 0.3; if (d > -NOSE) room = Math.min(room, d); } }
      const other = (o: Car): void => { const q = o.root.position; if (!near(q.x, q.z)) return; const fx = -Math.sin(o.heading), fz = -Math.cos(o.heading); for (const k of [-1.55, 0, 1.55]) { const d = this.meets(t, c.s, look, q.x + fx * k, q.z + fz * k, 1.75, c.lane) - NOSE - 0.8; if (d > -NOSE && d < room) { room = d; held = true; } } };
      other(driven); const mine = room; for (let i = 0; i < this.cars.length; i++) { const o = this.cars[i]!; if (o === c || /* Two that wait for each other: after a while the first goes. */ (c.stood > 4 && o.stood > 1 && n < i)) continue; other(o.car); } if (room === mine) held = false;
      room -= 1.2; const want = Math.min(c.v, Math.sqrt(2 * 3.4 * Math.max(0, room))), most = want < c.now ? ((c.now * c.now) / 2 / Math.max(0.3, room) > 5 ? 9.5 : 6) : 2.2, was = c.now; c.room = room; c.now += Math.max(-most * dt, Math.min(most * dt, want - c.now)); if (room <= 0 && c.now < 0.3) c.now = 0; /* Brakes or not, it does not go through anybody. */ c.now = Math.min(c.now, Math.max(0, room + 1.2) / Math.max(dt, 1e-3)); c.car.braking = want < was - 0.4 || (c.now === 0 && room < 1); c.stood = held && c.now < 0.3 ? c.stood + dt : Math.max(0, c.stood - dt);
      let s = c.s + c.now * dt; if (s >= t.long) { const u = c.back ? c.there : c.home, x = u.x[0]! - Math.cos(u.h[0]!) * LANE, z = u.z[0]! + Math.sin(u.h[0]!) * LANE; const near = (q: THREE.Vector3): boolean => Math.hypot(q.x - x, q.z - z) < 5; if (folk.some((p) => near(p.at)) || near(driven.root.position) || (c.stood < 3 && this.cars.some((o) => o !== c && near(o.car.root.position)))) { s = t.long - 1e-3; c.now = 0; c.stood += dt * 2; } else { c.back = !c.back; s = 0; t = u; } } c.s = s;
      const i = Math.floor(s), k = s - i, j = Math.min(t.long, i + 1), x = t.x[i]! + (t.x[j]! - t.x[i]!) * k, z = t.z[i]! + (t.z[j]! - t.z[i]!) * k; let lane = LANE; for (const q of parked) { if (!q.root.visible) continue; const a = q.root.position.x, b = q.root.position.z; if (Math.abs(a - me.x) + Math.abs(b - me.z) > 26) continue; for (let e = Math.max(0, i - 5); e <= Math.min(t.long, i + 14); e++) { const h = t.h[e]!, dx = a - t.x[e]!, dz = b - t.z[e]!; if (Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) > 0.8) continue; const out = dz * Math.sin(h) - dx * Math.cos(h); if (out > 0.5) lane = Math.min(lane, Math.max(0.5, out - 2)); break; } } const drift = Math.max(-0.14, Math.min(0.14, (lane - c.lane) * 0.4)); c.lane += drift * c.now * dt;
      let d = t.h[i]! + drift - c.car.heading; d = Math.atan2(Math.sin(d), Math.cos(d)); c.car.heading += Math.abs(d) > 1.5 ? d : d * Math.min(1, dt * 5); const g = c.car.forward(T), y = me.y; me.set(x + g.z * c.lane, y, z - g.x * c.lane); if (y === 0) me.y = 30; c.car.speed = c.now; if (me.y === 30) { const hit = town.cast(new THREE.Vector3(me.x, 90, me.z), DOWN, 200); if (hit) me.y = 90 - hit.distance; } c.car.settle(town, dt); c.car.pose(dt);
    });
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
