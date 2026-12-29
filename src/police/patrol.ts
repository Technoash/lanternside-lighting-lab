// A police car on the road: anybody's car (app/vehicles.ts), with a cabin behind real glass, and its lamps.
import * as THREE from "three";
import { Car } from "../app/vehicles.js";
import type { Part } from "../craft/build.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface, surfaceOf } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { CLASS } from "../town/materials.js";
import type { CarKind } from "../town/car.js";
import { type Fit, HOLD, makePolice, type PoliceModel, STUFF } from "./cars.js";
import { beamAt, LAMP, type RGB } from "./force.js";
import { MARKED_SKIN, PLAIN_SKIN, TERMINAL } from "./police.wgsl.js";
interface Kept { model: PoliceModel; body: Placed; wheel: Placed; cabin: Placed; card: Placed | null; door: Placed; steering: Placed; room: Placed; roomCard: Placed; lens: Placed[]; lid: Placed | null }
const kept = new Map<string, Kept>(), AT = new THREE.Vector3();
/** Shapes are made and put in the rays once, however many cars wear them. */
function shapeOf(v: Viewer, kind: CarKind, fit: Fit): Kept {
  const key = `${kind}-${fit}`; let k = kept.get(key); if (k) return k; const model = makePolice(kind, fit), r = model.rays, pieces = { body: [model.car.bodyRays], wheel: [model.car.wheelRays], cabin: [r.cabin], steering: [r.wheel], door: [model.car.door!.rays], room: [r.room], roomCard: [r.roomCard], lens: r.lens, card: r.card ? [r.card] : [], lid: model.car.lid ? [model.car.lid.rays] : [] }, all = v.rays.placeAll(Object.values(pieces).flat()); if (!all) throw new Error("no room in the rays for a police car");
  let n = 0; const at = Object.fromEntries(Object.entries(pieces).map(([name, l]) => [name, all.slice(n, (n += l.length))])) as Record<keyof typeof pieces, Placed[]>;
  kept.set(key, (k = { model, body: at.body[0]!, wheel: at.wheel[0]!, cabin: at.cabin[0]!, steering: at.steering[0]!, door: at.door[0]!, room: at.room[0]!, roomCard: at.roomCard[0]!, lens: at.lens, card: at.card[0] ?? null, lid: at.lid[0] ?? null })); return k;
}
export class Patrol extends Car {
  /** Its lamps are going, and its siren: 0 is off, 1 the long one, 2 the quick one. */ lamping = false; siren: 0 | 1 | 2 = 0; /** Lamps stand still instead of turning: for whoever does not bear flashing. */ static steady = false; /** One clock for all of them. */ static clock = 0;
  private readonly own: Kept; private readonly lenses: THREE.MeshStandardMaterial[] = []; private readonly screen: THREE.MeshStandardMaterial; private readonly cabin = new THREE.Group(); private readonly card: THREE.Object3D;
  constructor(private readonly v: Viewer, readonly kind: CarKind, readonly fit: Fit, paint: THREE.Color, readonly number: number) {
    const own = shapeOf(v, kind, fit), m = own.model; super(v, { ...m.car, cockpit: m.cockpit }, { body: own.body, wheel: own.wheel, door: own.door, steering: own.steering, ...(own.lid && { lid: own.lid }) }, paint); this.own = own; for (const s of this.skin) surfaceOf(s).scale = (fit === "marked" ? MARKED_SKIN : PLAIN_SKIN) + number;
    const mover = (parts: Part[], parent: THREE.Object3D): void => { const prev = { value: new THREE.Matrix4() }; this.movers.push({ mesh: parent, prev, meshes: parts.map((p) => { const mat = this.material(p.mat, prev); if (p.mat === "lens") this.lenses.push(mat); const fine = p.mat === "car.small"; if (fine || p.mat === "car.room") { surfaceOf(mat).car = [0, 0, 0.7, 12]; this.room.push(mat); } const mesh = this.hang(p.geometry, mat, parent); if (fine) this.small.push(mesh); return mesh; }) }); };
    this.root.add(this.cabin); mover([...m.cabin, ...m.lens, ...m.room.stays], this.cabin); this.steering.position.set(...m.wheel.at); this.root.add(this.steering); mover(m.wheel.parts, this.steering); { const door = new THREE.Group(); this.door_.add(door); mover([...m.card, ...m.room.card], door); this.card = door; } if (m.lid.length) { const back = new THREE.Group(); this.lid_.add(back); mover(m.lid, back); }
    const [w, h] = m.screen.half, node = new THREE.Group(), g = new THREE.BufferGeometry(), prev = { value: new THREE.Matrix4() }; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-w, -h, 0.0075, w, -h, 0.0075, w, h, 0.0075, -w, -h, 0.0075, w, h, 0.0075, -w, h, 0.0075]), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(24).map((_, i) => (i % 4 === 2 ? 127 : 0)), 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(24).fill(255), 4, true)); g.computeBoundingSphere();
    node.position.set(...m.screen.at); node.rotation.set(-m.screen.lean, m.screen.turn, 0, "YXZ"); this.root.add(node); this.screen = this.material("black", prev, TERMINAL, [w, h, 0, 1]); const back = new THREE.BoxGeometry(w * 2 + 0.022, h * 2 + 0.022, 0.014).toNonIndexed(); back.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(back.getAttribute("position").count * 4).fill(255), 4, true)); back.setAttribute("normal", new THREE.BufferAttribute(Int8Array.from({ length: back.getAttribute("position").count * 4 }, (_, i) => (i % 4 < 3 ? back.getAttribute("normal").array[Math.floor(i / 4) * 3 + (i % 4)]! * 127 : 0)), 4, true)); back.deleteAttribute("uv");
    this.movers.push({ mesh: node, prev, meshes: [this.hang(g, this.screen, node), this.hang(back, this.material("black", prev), node)] });
    const panes = new THREE.Group(); panes.matrixAutoUpdate = false; panes.add(this.glass); v.addGlass(panes);
  }
  private material(name: string, prev: THREE.IUniform<THREE.Matrix4>, more = STUFF[name]!.more ?? 0, car: number[] = this.own.model.car.glass): THREE.MeshStandardMaterial { const s = STUFF[name]!, m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.rough }); patchSurface(m, { colour: s.colour, roughness: s.rough, metalness: 0, detail: "none", metres: 1, class: CLASS.plain, more, car: [...car] }, null, this.v.surface); patchGbuffer(m, this.v.surface, prev); return m; }
  private hang(g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D): THREE.Mesh { const mesh = new THREE.Mesh(g, m); mesh.userData.pair = { rays: m, maps: m }; mesh.matrixAutoUpdate = false; if (!g.boundingSphere) g.computeBoundingSphere(); parent.add(mesh); return mesh; }
  private get beam(): number { return beamAt(Patrol.clock, Patrol.steady); }
  override pose(dt: number): void {
    super.pose(dt); if (!this.own) return; for (const l of this.lenses) l.emissive.setRGB(this.beam, this.lamping ? 1 : 0, 0);
    const c = surfaceOf(this.screen).car!, p = this.root.position; c[2] = this.heading; c[3] = 0.35 + 1.1 * (1 - this.lit * 0.75); this.screen.emissive.setRGB(((p.x / 100) % 40) + 40, ((-p.z / 100) % 40) + 40, this.lamping ? 1 : 0);
  }
  /** The floor behind the cage, for a dog, if this is the tall one: how high it is there, or null beside it. In the world. */ deck(x: number, z: number): number | null { if (!this.lifts || !this.root.visible) return null; const l = this.root.worldToLocal(AT.set(x, this.root.position.y + HOLD.y, z)); return Math.abs(l.x) < HOLD.half && l.z > HOLD.from && l.z < HOLD.to ? AT.set(l.x, HOLD.y, l.z).applyMatrix4(this.root.matrixWorld).y : null; }
  /** Its seats are not where the town's drivers sit. */ override board(): void {}
  override instances(): Instance[] { const k = this.own, m = this.root.matrixWorld, eighth = this.lamping ? 1 + (Math.round((this.beam / (Math.PI * 2)) * 8) % 8) : 0; return [...super.instances(), { structure: k.cabin, matrix: m }, { structure: k.room, matrix: m }, { structure: k.roomCard, matrix: this.card.matrixWorld }, ...(k.card ? [{ structure: k.card, matrix: this.card.matrixWorld }] : []), { structure: k.lens[eighth]!, matrix: m }]; }
  /** The two beams, blue and red, always opposite each other. */
  lampBeams(): DynamicLight[] {
    if (!this.lamping || !this.root.visible) return []; const M = this.root.matrixWorld, l = this.own.model.lamp, bar = this.fit === "marked", way = (b: number, c: RGB, power: number): DynamicLight => {
      // From the face of the bar that the beam leaves by, and a little upward: the roof then keeps it off the car's own seats, as the lid and tray of a real one do.
      const x = -Math.sin(b), z = -Math.cos(b), out = bar ? 1 / Math.max(Math.abs(x) / 0.64, Math.abs(z) / 0.19) : 0.10; return { position: new THREE.Vector3(l[0] + x * out, l[1], l[2] + z * out).applyMatrix4(M), direction: new THREE.Vector3(x, 0.10, z).normalize().transformDirection(M), colour: new THREE.Color().setRGB(...c), power, cone: 0.70 }; }; return [way(this.beam, LAMP.blue, 60), way(this.beam + Math.PI, LAMP.red, 44)];
  }
}
