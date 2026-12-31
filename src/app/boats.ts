// The craft in the page: drawn, traced, floated, moored, and what stands about them. How one is made is in town/boats/;
// how it behaves is town/boats/float.ts; how somebody sits in it is town/boats/crew.ts.
import * as THREE from "three";
import type { Viewer } from "../engine/viewer.js";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import { pack565 } from "../engine/rays/format.js";
import { BOAT } from "../engine/gpu/boat.wgsl.js";
import { makeCraft } from "../town/boats/index.js";
import { Afloat, type Ask } from "../town/boats/float.js";
import { Bumps, type Knock } from "../town/boats/bump.js";
import { Crew } from "../town/boats/crew.js";
import { Spray, WAVES } from "../town/boats/spray.js";
import { SPRAYED } from "../engine/gpu/spray.wgsl.js";
import type { Floating } from "../audio/town/afloat.js";
import type { Hulled } from "../engine/gpu/wake.js";
import { gangway, HIGH, jetty, line, planOf, raft, FREE, RAFT, Stage } from "../town/boats/stage.js";
import type { Person } from "../town/person.js";
import type { Follow } from "./follow.js";
import type { Hands, Mountable } from "./mounts.js";
import type { Craft, Kind } from "../town/boats/craft.js";
import { C, type Piece, type V } from "../town/boats/build.js";
import type { Sea } from "../town/sea.js";
import type { Block, Mode, Town } from "../town/town.js";
import { N } from "../town/tune.js";
/** A pane as the town's glass is stored: places in steps of a box, and small whole numbers for which way it faces. */
export function paneOf(p: V[], material: THREE.Material): THREE.Mesh {
  const lo = [0, 1, 2].map((k) => Math.min(...p.map((q) => q[k]!))), size = [0, 1, 2].map((k) => Math.max(1e-3, Math.max(...p.map((q) => q[k]!)) - lo[k]!)), at = new Uint16Array(p.length * 4), n = new Int8Array(p.length * 4), t = new Uint8Array(p.length * 4).fill(255), e = (a: V, b: V): V => [b[0] - a[0], b[1] - a[1], b[2] - a[2]], a = e(p[0]!, p[Math.floor(p.length / 3)]!), b = e(p[0]!, p[Math.floor((p.length * 2) / 3)]!), N = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...N) || 1;
  p.forEach((q, i) => { for (let k = 0; k < 3; k++) { at[i * 4 + k] = Math.round(((q[k]! - lo[k]!) / size[k]!) * 65535); n[i * 4 + k] = Math.round((N[k]! / l) * 127); } }); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(at, 4), 3, 0, true)); g.setAttribute("normal", new THREE.BufferAttribute(n, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(t, 4, true)); const index: number[] = []; for (let i = 1; i + 1 < p.length; i++) index.push(0, i, i + 1); g.setIndex(index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0.5, 0.5, 0.5), 1);
  const m = new THREE.Mesh(g, material); m.matrixAutoUpdate = false; m.userData.own = new THREE.Matrix4().compose(new THREE.Vector3(...(lo as V)), new THREE.Quaternion(), new THREE.Vector3(...(size as V))); return m;
}
const outlines = new Map<Kind, Float32Array>(), placed = new WeakMap<object, Placed>(), FINE = 26, O = new THREE.Vector3(), FWD = new THREE.Vector3(), E = new THREE.Euler(), clamp = THREE.MathUtils.clamp, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
interface Part { name: string; g: THREE.Object3D; main: THREE.Mesh; fine: THREE.Mesh | null; prev: THREE.IUniform<THREE.Matrix4>; rays: Placed; skin: THREE.MeshStandardMaterial }
/** One rigid piece, drawn and traced. */
function shown(v: Viewer, name: string, piece: Piece, g: THREE.Object3D, paint: V, told: number[]): Part {
  const prev = { value: new THREE.Matrix4() }, skin = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...paint), roughness: 0.4, metalness: 0 }); patchSurface(skin, { colour: paint, roughness: 0.4, metalness: 0, detail: "none", metres: 1, class: 0, more: BOAT, car: told }, null, v.surface); patchGbuffer(skin, v.surface, prev); skin.emissive.setRGB(0, 0, 0);
  const mesh = (geo: THREE.BufferGeometry): THREE.Mesh => { const m = new THREE.Mesh(geo, skin); m.userData.pair = { rays: skin, maps: skin }; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; g.add(m); return m; }; let r = placed.get(piece); if (!r) placed.set(piece, (r = v.rays.place(piece.rays.structure, piece.rays.quant)!)); return { name, g, main: mesh(piece.main), fine: piece.fine ? mesh(piece.fine) : null, prev, rays: r, skin };
}
interface Berth { x: number; z: number; yaw: number; /** How hard it is held there: 1 by lines at both ends, less at anchor. */ tie: number; /** Its lines: which of its cleats, and to which of the landing's: length, side, end. */ lines: { from: V; to: [number, 1 | -1, 1 | -1] }[] }
/** One craft: the drawing of it, and the body that floats. */
export class Vessel {
  /** Its skin to hands and feet, made of what stands in people's way: without one nobody can stand or take hold on it (deckGround). */
  private made?: Block["shell"]; get shell(): Block["shell"] { return N.deckGround > 0 ? (this.made ??= { body: this.boxes.map(([a, b]) => ({ mat: "planks", geometry: new THREE.BoxGeometry(b[0]! - a[0]!, b[1]! - a[1]!, b[2]! - a[2]!).translate((a[0]! + b[0]!) / 2, (a[1]! + b[1]!) / 2, (a[2]! + b[2]!) / 2).toNonIndexed() })), glass: [0, 0, 0, 0] }) : undefined; }
  readonly root = new THREE.Group(); readonly glass: THREE.Mesh[] = []; readonly body: Afloat; readonly boxes: [number[], number[]][]; private readonly parts: Part[] = []; readonly crews: Crew[]; /** Moved already in this frame, by whoever steers it. */ moved = false; idle = 0; drove = false; /** Revs, speed, wet, heading: what its dials and its paint read. */ private readonly told = [0, 0, 0, 0]; /** Lamps, engine, dials. */ lit = 0; on = 0; wet = 0; private spun = 0; private slip = 0;  readonly thin = true; /** Where it lies when nobody has it. */ berth: Berth | null = null; get moored(): boolean { return this.berth !== null; } readonly colour: THREE.Color; /** Metres run, for the sound of the water along it. */ run = 0;
  constructor(v: Viewer, readonly craft: Craft, paint: V = craft.paint) {
    this.body = new Afloat(craft); this.crews = craft.seats.map((_, i) => new Crew(craft, this.body, i)); this.boxes = craft.boxes.map(([a, b]) => [a, b]); this.colour = new THREE.Color().setRGB(...paint); const groups: Record<string, THREE.Group> = {};
    for (const [name, p] of Object.entries(craft.pieces)) { const g = new THREE.Group(); groups[name] = g; const up = name === "prop" ? groups.engine : undefined, from = up ? craft.pieces.engine!.at : [0, 0, 0]; g.position.set(p.at[0] - from[0]!, p.at[1] - from[1]!, p.at[2] - from[2]!); (up ?? this.root).add(g); this.parts.push(shown(v, name, p.piece, g, paint, this.told)); }
    for (const p of craft.panes) this.glass.push(paneOf(p, v.glassMaterial)); const h = craft.hull, [waves, hump] = WAVES[craft.kind] ?? [0.1, 4]; let o = outlines.get(craft.kind); if (!o) outlines.set(craft.kind, (o = h.outline)); const t = craft.ride.thrust.kind; this.sound = { at: this.body.at, shown: true, engine: t === "paddle" ? null : t, on: 0, turn: 0, load: 0, deep: 1, speed: 0, size: Math.min(1, craft.ride.mass / 600), events: [] }; this.hulled = { matrix: this.root.matrixWorld, outline: o, z0: h.lines.z0, z1: h.lines.z1, low: h.low, high: h.high, half: h.sheer(0), speed: 0, waves, hump, decked: craft.decked ?? false };
  }
  readonly sound: Floating; private slapped = 0; private readonly hulled: Hulled; /** As the water needs to know it. */ get hull(): Hulled { this.hulled.speed = this.body.over ? 0 : this.body.speed; return this.hulled; }
  /** Whoever is in it, or getting in or out (town.ts: they don't bump into it). */ get own(): unknown { return this.crews.find((c) => c.who)?.who ?? null; } get helm(): Crew { return this.crews[0]!; }
  get heading(): number { return this.body.yaw; } get speed(): number { return this.body.speed; } get at(): THREE.Vector3 { return this.body.at; }
  part(name: string): THREE.Object3D | undefined { return this.parts.find((p) => p.name === name)?.g; }
  /** What an ear is told of it. */ hear(dt: number): void { const s = this.sound, b = this.body; s.shown = this.root.visible; s.on = this.on; s.turn = Math.min(1.2, b.rev); s.load = Math.min(1, b.rev * (0.35 + 0.65 * b.bite) * (1.25 - 0.45 * Math.min(1, Math.abs(b.speed) / this.craft.ride.thrust.top))); s.deep = b.bite; s.speed = b.at.y - b.water.height > 0.5 ? 0 : b.speed; this.slapped -= dt; if (b.slam > 0.7 && this.slapped < 0 && !this.berth) { this.slapped = 0.28; s.events.push({ what: "slap", at: b.at.clone(), hard: Math.min(1, b.slam / 4) }); } if (s.events.length > 8) s.events.splice(0, s.events.length - 8); }
  forward(out: THREE.Vector3): THREE.Vector3 { return out.set(0, 0, 1).applyQuaternion(this.body.q); }
  setMode(_: Mode): void { /* One material for both. */ }
  /** Put the drawing where the body is, and turn what turns. */
  show(dt: number, eye: THREE.Vector3): void {
    const b = this.body, r = this.craft.ride; this.root.position.copy(b.at); this.root.quaternion.copy(b.q); const fast = Math.abs(b.speed); this.run += fast * dt; this.wet += (Math.min(1, (this.berth ? 0 : fast > 3 ? (fast - 3) * 0.06 : 0) + (this.berth ? 0 : b.slam * 0.25) + (b.over ? 1 : 0)) - this.wet) * (1 - Math.exp(-dt * (b.slam > 1 ? 4 : fast > 3 ? 0.5 : 0.02)));
    this.spun = (this.spun + dt * (this.on > 0.5 ? 9 + b.rev * 190 : 0) * (b.rev > 0.02 || this.on ? 1 : 0)) % (Math.PI * 2); const eng = this.part("engine"), prop = this.part("prop"), wheel = this.part("wheel"), lever = this.part("lever"), bars = this.part("bars"), jet = this.part("nozzle"); if (eng) eng.rotation.set(0, b.steer, 0); if (prop) prop.rotation.z = b.rev > 0.03 ? this.spun : prop.rotation.z; if (lever) lever.rotation.x = b.lever; const k = b.steer / r.thrust.swing;
    if (wheel) { wheel.quaternion.setFromEuler(E.set(-(this.craft.rake ?? 0), 0, 0)); wheel.rotateY(-k * 1.9); } if (bars) { bars.quaternion.setFromEuler(E.set(-(this.craft.rake ?? 0), 0, 0)); bars.rotateY(-k * 0.42); } if (jet) jet.rotation.y = b.steer;
    this.told[0] = this.on * (0.12 + 0.82 * b.rev); this.told[1] = Math.min(1, fast / 20); this.told[2] = this.wet; this.told[3] = (((this.heading / (Math.PI * 2)) % 1) + 1) % 1; this.slip = (this.slip + Math.max(0, fast - 2) * 0.05 * dt) % 900; const near = eye.distanceToSquared(b.at) < FINE * FINE; for (const p of this.parts) if (p.fine) p.fine.visible = near; for (const p of this.parts) { p.skin.emissive.setRGB(this.lit, this.on, Math.max(this.on, this.lit) * (0.35 + 0.65 * this.lit)); p.skin.userData.slip = this.slip; }
    // The paddle goes where the hands have it, and lies in the boat when nobody does.
    const paddle = this.part("paddle"); if (paddle) { const c = this.helm; if (c.aboard && c.paddles) { IN.copy(this.root.matrix.compose(b.at, b.q, ONE)).invert().multiply(c.paddle).decompose(paddle.position, paddle.quaternion, paddle.scale); } else { const at = this.craft.pieces.paddle!.at; paddle.position.set(...at); paddle.quaternion.setFromEuler(E.set(-Math.PI / 2, 0, 0.12)); } }
  }
  commit(first: boolean): void { for (const p of this.parts) p.prev.value.copy(p.g.matrixWorld); this.root.updateMatrixWorld(true); if (first) for (const p of this.parts) p.prev.value.copy(p.g.matrixWorld); for (const g of this.glass) { g.visible = this.root.visible; g.matrix.multiplyMatrices(this.root.matrixWorld, g.userData.own as THREE.Matrix4); g.matrixWorld.copy(g.matrix); } }
  instances(): Instance[] { const c = this.colour, colour = pack565(c.r, c.g, c.b); return this.parts.map((p) => ({ structure: p.rays, matrix: p.g.matrixWorld, colour })); }
  beams(): DynamicLight[] { return this.lit < 0.02 ? [] : this.craft.lamps.map((l) => ({ position: O.set(...l.at).applyMatrix4(this.root.matrixWorld).clone(), direction: l.to ? FWD.set(...l.to).applyQuaternion(this.root.quaternion).clone() : new THREE.Vector3(0, -1, 0), colour: new THREE.Color(...l.colour), power: l.power * this.lit, cone: l.cone ?? 0 })); }
}
/** The jetty, its gangway and its landing, as drawn. */
class Shore {
  readonly root = new THREE.Group(); readonly stage: Stage; private readonly parts: Part[] = []; private readonly ropes: Part[] = []; private readonly rope: Piece; lit = 0; private readonly told = [0, 0, 0.0, 0]; private readonly lamp: V;
  constructor(private readonly v: Viewer, town: Town, sea: Sea, [x, z, yaw]: [number, number, number]) {
    const plan = planOf((a, b) => sea.at(a, b, 0).bed, x, z, yaw), s = Math.sin(yaw), c = Math.cos(yaw), made = jetty(plan, (l, w) => sea.at(plan.x + w * c + l * s, plan.z - w * s + l * c, 0).bed); this.stage = new Stage(plan, town.solids, made.posts); this.lamp = made.lamp; this.rope = line(); const add = (name: string, p: Piece): void => { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.root.add(g); this.parts.push(shown(v, name, p, g, C.grey_wood, this.told)); }; add("jetty", made.piece); add("gangway", gangway()); const r = raft(); for (let i = 0; i < RAFT.count; i++) add("raft", r); this.stage.step(0, sea);
  }
  step(dt: number, sea: Sea, dark: boolean, wet: number, eye: THREE.Vector3, moored: Vessel[], first: boolean): void {
    const s = this.stage; s.step(dt, sea); [s.still, s.ramp, ...s.rafts].forEach((m, i) => this.parts[i]!.g.matrix.copy(m)); this.lit += ((dark ? 1 : 0) - this.lit) * (first ? 1 : 1 - Math.exp(-dt * 3)); this.told[2] = wet; for (const p of this.parts) { p.skin.emissive.setRGB(this.lit, 0, 0); if (p.fine) p.fine.visible = p.name === "jetty" ? eye.distanceTo(V1.set(s.plan.x, HIGH, s.plan.z)) < s.plan.long + FINE : eye.distanceTo(V1.setFromMatrixPosition(p.g.matrix)) < FINE; }
    let n = 0; for (const b of moored) for (const l of b.berth!.lines) { let p = this.ropes[n]; if (!p) { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.root.add(g); this.ropes.push((p = shown(this.v, "line", this.rope, g, C.rope as V, this.told))); } n++; b.body.point(l.from, V1); s.cleat(...l.to, V2); V2.sub(V1); const long = V2.length(); p.g.visible = long < 4.5; V2.divideScalar(long); V3.set(0, 1, 0).cross(V2).normalize(); V4.crossVectors(V2, V3); p.g.matrix.makeBasis(V3, V4, V2).scale(V3.setScalar(long)).setPosition(V1); }
    for (let i = n; i < this.ropes.length; i++) this.ropes[i]!.g.visible = false; for (const p of [...this.parts, ...this.ropes]) p.prev.value.copy(p.g.matrixWorld); this.root.updateMatrixWorld(true); if (first) for (const p of [...this.parts, ...this.ropes]) p.prev.value.copy(p.g.matrixWorld);
  }
  instances(): Instance[] { const colour = pack565(...(C.grey_wood as V)); return [...this.parts, ...this.ropes].filter((p) => p.g.visible).map((p) => ({ structure: p.rays, matrix: p.g.matrixWorld, colour })); }
  beams(): DynamicLight[] { return this.lit < 0.02 ? [] : [{ position: this.stage.at(this.lamp[0], this.lamp[1] + 0.02, this.lamp[2], new THREE.Vector3()), direction: new THREE.Vector3(0, -1, 0), colour: new THREE.Color(1, 0.80, 0.52), power: 9 * this.lit, cone: 0 }]; }
}
export const vessel = (v: Viewer, kind: Kind, paint?: V): Vessel => new Vessel(v, makeCraft(kind), paint);
const CALLED: Partial<Record<Kind, [string, string]>> = { launch: ["the motorboat", "W and S for the throttle, A and D to steer, Shift for all it has. E again gets out."], ski: ["the jet ski", "W to go, A and D to steer: it only turns with the throttle open. E again gets off."], canoe: ["the canoe", "W to paddle, S to back water, A and D to bring it round. E again gets out."] };
/** Metres behind the middle of it the camera keeps, past what it does for somebody on foot, and how high. */ const VIEW: Partial<Record<Kind, [number, number]>> = { launch: [4.3, 1.75], ski: [2.5, 1.45], canoe: [2.2, 1.25] };

/** Everything afloat, and what it is moored to. */
export class Boats implements Mountable {
  readonly what = "boat"; holds(p: Person): boolean { return this.of(p) !== null; } gap(p: Person): number { return this.near(p)?.d ?? Infinity; } words(p: Person): string { const m = this.of(p), b = m?.b ?? this.near(p)?.b, [name] = (b && CALLED[b.craft.kind]) ?? ["the boat"], on = b?.craft.kind === "ski"; return m ? `Get ${on ? "off" : "out of"} ${name}` : b?.body.over ? "Roll it back upright" : `Get ${on ? "on" : "into"} ${name}`; } tell(p: Person): void { const n = this.near(p)?.b; if (n) this.hint(`near ${n.craft.kind}`, n.body.over ? "E rolls it back the right way up (Y on a controller)." : `E gets into ${(CALLED[n.craft.kind] ?? ["the boat"])[0]} (Y on a controller).`); }
  readonly list: Vessel[] = []; shore: Shore | null = null; private readonly wind = new THREE.Vector3(); private readonly bumps = new Bumps(); readonly spray = new Spray(SPRAYED); /** Milliseconds of thinking, last frame. */ ms = 0; /** Something worth telling the player. */ say: (t: string) => void = () => {}; /** One hull or another has hit something: how hard, 0 to 1. */ onKnock: (b: Vessel, at: THREE.Vector3, hard: number) => void = () => {}; /** A paddle goes into the water, or comes out. */ onDip: (b: Vessel, at: THREE.Vector3, into: boolean, hard: number) => void = () => {};
  private readonly told = new Set<string>(); private spent = 0; private swings = 0;
  constructor(private readonly v: Viewer, private readonly town: Town, private readonly sea: Sea | null, where?: [number, number, number]) {
    if (!sea || !where) return; const s = (this.shore = new Shore(v, town, sea, where)), g = s.stage; v.roots.keep(s.root); const L = RAFT.long; /* The landing can be climbed onto from the water. */ town.touch.decks = g.rafts.map((m) => ({ m, half: new THREE.Vector3(RAFT.half, 0.45, L / 2), up: FREE - 0.45 }));
    const lie = (kind: Kind, side: 1 | -1, along: number, paint?: V): void => { const q = g.at(side * 3, 0, g.out + along, V4), b = this.add(kind, q.x, q.z, where[2], paint); this.moor(b, side, along); const to = b.berth!; b.body.place(to.x, b.at.y, to.z, to.yaw); };
    lie("launch", 1, L * 1.5); lie("ski", -1, L * 0.62); lie("canoe", -1, L * 2.2); const off = g.at(17, 0, g.out + 9, new THREE.Vector3()); this.add("launch", off.x, off.z, where[2] + 0.5, [0.33, 0.030, 0.022]);
    // One canoe drawn up on the sand beside the jetty, where the waves don't come.
    let up = 0; for (let l = 0; l < g.plan.long; l += 0.5) { const p = g.at(-4.2, 0, l, V1); if (sea.at(p.x, p.z, 0).bed < 0.95) { up = l; break; } } const p = g.at(-4.2, 0, up, V1); this.add("canoe", p.x, p.z, where[2] - 1.15, [0.30, 0.055, 0.020]);
  }
  private moor(b: Vessel, side: 1 | -1, along: number): void {
    const s = this.shore!.stage, half = Math.max(b.craft.hull.sheer(0), b.craft.hull.sheer(-0.5)), at = s.berth(side, along, half), mine = b.craft.cleats.filter((c) => c[0] * side <= 0), pick = (e: 1 | -1): { from: V; to: [number, 1 | -1, 1 | -1] } => { const c = mine.reduce((a, q) => ((q[2] - a[2]) * e > 0 ? q : a)), z = along + c[2] + e * 0.35; let best: [number, 1 | -1, 1 | -1] = [0, side, 1], d = 99; for (let i = 0; i < RAFT.count; i++) for (const k of [1, -1] as const) { const l = Math.abs((i + 0.5) * RAFT.long + k * 1.1 - z); if (l < d) { d = l; best = [i, side, k]; } } return { from: [c[0], c[1] + 0.03, c[2]], to: best }; };
    b.berth = { ...at, tie: 1, lines: [pick(1), pick(-1)] }; if (!(b.body.at.distanceToSquared(V1.set(at.x, b.body.at.y, at.z)) < 9)) b.body.place(at.x, this.sea!.at(at.x, at.z).height, at.z, at.yaw);
  }
  add(kind: Kind, x: number, z: number, yaw: number, paint?: V): Vessel { const b = vessel(this.v, kind, paint); b.body.place(x, this.sea?.at(x, z).height ?? 0, z, yaw); b.berth = { x, z, yaw, tie: 0.4, lines: [] }; for (const c of b.crews) { c.stands = (a, d, from) => this.town.floor(a, d, from, 1.6)?.y ?? null; c.onDip = (at, into, hard) => { this.onDip(b, at, into, hard); b.sound.events.push({ what: into ? "dip" : "lift", at: at.clone(), hard }); if (at.distanceTo(this.v.camera.position) < 60) this.spray.dip(at, into, hard, this.v.gpu?.sea ?? null); }; } this.list.push(b); this.v.roots.keep(b.root); const g = new THREE.Group(); if (b.glass.length) { g.add(...b.glass); this.v.addGlass(g); } return b; }
  // ---- Getting in and out ----
  of(p: Person | undefined): { b: Vessel; c: Crew } | null { if (p) for (const b of this.list) for (const c of b.crews) if (c.who === p) return { b, c }; return null; }
  /** The nearest there is to get into: how far it is counts from its side. */
  private near(p: Person): { b: Vessel; d: number } | null { let best: Vessel | null = null, d = 1.9; for (const b of this.list) { if (!b.root.visible || !b.crews.some((c) => !c.who)) continue; const a = b.at, yaw = b.heading, dx = p.at.x - a.x, dz = p.at.z - a.z, x = dx * Math.cos(yaw) - dz * Math.sin(yaw), z = dx * Math.sin(yaw) + dz * Math.cos(yaw), h = b.craft.hull, { z0, z1 } = h.lines, out = Math.hypot(Math.max(0, Math.abs(x) - h.sheer(clamp(z, z0, z1))), Math.max(0, z0 - z, z - z1)); if (Math.abs(p.at.y - a.y) < 2.6 && out < d) { d = out; best = b; } } return best && { b: best, d }; }
  /** Somewhere firm to stand beside it, nearest to a place if there is one. */
  private footing(b: Vessel, to: THREE.Vector3 | null): THREE.Vector3 | null {
    const yaw = b.heading, c = Math.cos(yaw), s = Math.sin(yaw), z0 = b.craft.step.from[2]; let best: THREE.Vector3 | null = null, least = 1e9; for (const side of [1, -1]) for (const dz of [0, 0.5, -0.5]) for (const out of [0.36, 0.6]) { const z = z0 + dz, x = side * (b.craft.hull.sheer(z) + out), X = b.at.x + x * c + z * s, Z = b.at.z - x * s + z * c, f = this.town.floor(X, Z, b.at.y + 1.7, 4); if (!f) continue; const up = f.y - b.at.y, deep = b.body.water.height - f.y; if (up > 1.15 || up < -1.0 || deep > 0.8) continue; const score = Math.abs(up - 0.4) * 0.5 + Math.abs(dz) * 0.3 + out * 0.4 + (to ? Math.hypot(to.x - X, to.z - Z) : 0); if (score < least && this.clear(b.at, X, f.y, Z)) { least = score; best = new THREE.Vector3(X, f.y, Z); } } return best;
  }
  private clear(from: THREE.Vector3, x: number, y: number, z: number): boolean { V2.set(from.x, Math.max(from.y, y) + 0.95, from.z); V3.set(x, y + 0.95, z).sub(V2); const l = V3.length(); return this.town.wall(V2, V3.divideScalar(l), l + 0.2) === null; }
  /** E, or Y on a controller: in, out, or back the right way up. */
  key(p: Person | undefined): boolean {
    if (!p || !this.sea) return false; const m = this.of(p); if (m) { this.out(m.b, m.c); return true; } if (p.ride || p.walker.act) return false; const b = this.near(p)?.b; if (!b) return false;
    if (b.body.over) { if (!b.body.righting) { b.body.righting = 1.5; this.hint("right", "Over it comes. E again to climb in."); } return true; }
    const swims = Boolean(p.walker.swim?.on), c = b.crews.find((q) => !q.who)!, spot = swims ? p.at.clone() : this.footing(b, p.at); if (!spot) { this.say("There's nowhere to step in from here. Swim up to it instead."); return true; } if (Math.abs(b.speed) > 2.5) return true; c.take(p, spot); const n = CALLED[b.craft.kind]; if (n && c.seat === 0) this.hint(b.craft.kind, n[1]); return true;
  }
  private out(b: Vessel, c: Crew): void { if (c.phase === "coming") { c.free(); return; } if (!c.aboard) return; const spot = Math.abs(b.speed) < 2.2 ? this.footing(b, null) : null; if (spot) { c.leave(spot); if (!b.crews.some((q) => q !== c && q.who)) this.settle(b); } else { c.overboard(b.body.water.x * Math.cos(b.heading) - b.body.water.z * Math.sin(b.heading) > 0 ? 1 : -1); } }
  /** Nobody has it any more: at the landing its lines go back on, anywhere else it stays about where it is. */
  private settle(b: Vessel): void {
    const s = this.shore?.stage, k = b.body; k.quiet(); b.berth = { x: k.at.x, z: k.at.z, yaw: b.heading, tie: 0.3, lines: [] }; if (!s) return; const p = s.plan, dx = k.at.x - p.x, dz = k.at.z - p.z, c = Math.cos(p.yaw), n = Math.sin(p.yaw), x = dx * c - dz * n, along = dx * n + dz * c - s.out, half = b.craft.hull.sheer(0), long = RAFT.long * RAFT.count; if (Math.abs(Math.abs(x) - RAFT.half - half) > 1.3 || along < 0.4 || along > long - 0.4) return; const side = x > 0 ? 1 : -1; for (const o of this.list) if (o !== b && o.berth?.lines.length && Math.sign((o.at.x - p.x) * c - (o.at.z - p.z) * n) === side && Math.abs((o.at.x - p.x) * n + (o.at.z - p.z) * c - s.out - along) < 3.2) return;
    const turned = Math.abs(wrap(b.heading - p.yaw)) > Math.PI / 2; this.moor(b, side, along); if (turned) { const q = b.berth!; q.yaw += Math.PI; const m = b.craft.cleats.filter((e) => e[0] * side >= 0), bow = m.reduce((a, e) => (e[2] > a[2] ? e : a)), aft = m.reduce((a, e) => (e[2] < a[2] ? e : a)); q.lines = [{ from: aft, to: q.lines[0]!.to }, { from: bow, to: q.lines[1]!.to }]; }
  }
  /** Out of everything at once, wherever they are: they are wanted elsewhere. */ leave(p: Person): void { const m = this.of(p); if (!m) return; m.c.free(); if (!m.b.crews.some((c) => c.who)) this.settle(m.b); }
  button(p: Person | undefined, b: string): boolean { return this.of(p) !== null && (b === "a" || b === "lt" || b === "x"); }
  private hint(k: string, t: string): void { if (this.told.has(k)) return; this.told.add(k); this.say(t); }
  /** Beside one of them, ready to get in. False until the ground there has come. */
  visit(kind: Kind, p: Person): number | null { const b = this.list.find((q) => q.craft.kind === kind && q.berth?.lines.length && !q.own) ?? this.list.find((q) => q.craft.kind === kind && !q.own); if (!b || !this.sea) return null; this.leave(p); b.root.visible = true; const at = this.footing(b, this.shore?.stage.at(0, 0, this.shore.stage.out + 4, V4).clone() ?? null); if (!at) return null; const yaw = Math.atan2(b.at.x - at.x, b.at.z - at.z); p.place(at, yaw); p.step(0, { x: 0, y: 0 }); return yaw; }
  // ---- At the helm ----
  /** Called by controls.ts for whoever is played, before they walk. True when a boat has them. */
  act(dt: number, p: Person, h: Hands, cam: THREE.PerspectiveCamera, follow: Follow): boolean {
    if (!this.sea) return false; const m = this.of(p); if (!m) return false;
    const { b, c } = m; if (c.phase === "coming") { if (h.want.lengthSq() > 0.02 && c.waiting > 0.4) { c.free(); return false; } } else if (c.seat === 0) { const a = this.asked(b), go = clamp(h.go + h.rt - h.lt, -1, 1); a.go = c.aboard ? go * (h.fast || h.rt > 0.02 || go < 0 ? 1 : 0.74) : 0; a.turn = c.aboard ? h.side : 0; }
    // Just sat down: round behind the boat, so the landing isn't in the way, unless the player is looking about.
    if (!c.aboard) this.swings = 2.4; else if (this.swings > 0) { if (follow.looked < 0.2) this.swings = 0; this.swings -= dt; const e = 1 - Math.exp(-dt * 2.6 * Math.min(1, (2.4 - this.swings) * 1.6)); if (this.swings > 0) { follow.yaw += wrap(b.heading + Math.PI - follow.yaw) * e; follow.pitch += (-0.2 - follow.pitch) * e; } }
    const face = wrap(follow.yaw + Math.PI - b.heading); this.look.set(c, Math.abs(face) > 2.1 ? 0 : face); if (dt > 0) this.move(b, dt); b.moved = dt > 0;
    this.rode = true; // A person at speed feels it: hair and clothes stream back.
    this.v.draught.lerp(V1.copy(b.body.vel).setY(0).multiplyScalar(-0.24), 1 - Math.exp(-dt * 4)); if (!c.full) return false; const [off, tall] = VIEW[b.craft.kind] ?? [3, 1.6], u = c.aboard ? 1 : c.u; this.eye.copy(b.at).lerp(p.at, 1 - u); follow.step(dt, cam, { at: this.eye, goal: this.eye, vel: b.body.vel, tall: 1.42 + (tall - 1.42) * u, off: off * u }, this.town); return true;
  } private rode = false; private readonly eye = new THREE.Vector3(); private readonly look = new Map<Crew, number>();
  private asked(b: Vessel): Ask { let a = this.ask.get(b); if (!a) this.ask.set(b, (a = { go: 0, turn: 0 })); return a; }
  private move(b: Vessel, dt: number): void {
    const t0 = performance.now(), sea = this.sea!, k = b.body, helm = b.helm, ask = this.ask.get(b) ?? REST; k.load.length = 0; for (const c of b.crews) if (c.full && c.who) k.load.push({ at: b.craft.seats[c.seat]!.hip, mass: (c.who.sex === "f" ? 60 : 78) * (c.aboard ? 1 : c.u) });
    if (helm.aboard && b.berth) { b.berth = null; k.wake(); } b.on += ((helm.aboard && !k.over && b.craft.ride.thrust.kind !== "paddle" ? 1 : 0) - b.on) * (1 - Math.exp(-dt * 3));
    if (b.berth) { const q = b.berth; k.rest(dt, sea, q.x, q.z, q.yaw, q.tie); } else { k.step(dt, sea, helm.aboard ? ask : this.ask.has(b) && !helm.who ? ask : REST, this.wind, (x, z, from) => this.town.floor(x, z, from, 6)?.y ?? null); this.hit(b, this.bumps.shore(k, this.town)); for (const o of this.list) if (o !== b && o.root.visible) this.hit(b, this.bumps.pair(k, o.body)); }
    if (k.over && !k.righting) b.crews.forEach((c, i) => { if (c.full) c.overboard(i % 2 ? -1 : 1); });
    for (const c of b.crews) c.step(dt, { go: ask.go, turn: ask.turn, look: this.look.get(c) ?? 0, level: (x, z) => sea.at(x, z).height });
    // Left with nobody in it, it runs on a little and then stays about there.
    if (!b.berth && !k.over && !b.crews.some((c) => c.who) && !this.ask.has(b)) { b.idle = Math.abs(k.speed) < 0.6 ? b.idle + dt : 0; if (b.idle > 1.5) { b.idle = 0; this.settle(b); } } else b.idle = 0; if (!helm.who) { const a = this.ask.get(b); if (a && b.drove) { this.ask.delete(b); } } b.drove = Boolean(helm.who); this.spent += performance.now() - t0;
  }
  private hit(b: Vessel, k: Knock): void { if (k.hard > 0.35) { const hard = clamp(k.hard / 6, 0, 1); this.onKnock(b, k.at, hard); b.sound.events.push({ what: "knock", at: k.at.clone(), hard }); } }
  step(dt: number, wind: number, dark: boolean, first: boolean): void {
    if (!this.sea) return; if (!this.rode && dt > 0) this.v.draught.multiplyScalar(Math.exp(-dt * 3)); this.rode = false; const t0 = performance.now(), card = this.v.gpu, eye = this.v.camera.position; this.wind.set(0.8, 0, 0.6).multiplyScalar(wind * 2.2);
    for (const b of this.list) { const held = b.crews.some((c) => c.who); b.root.visible = held || b.at.distanceTo(eye) < 420; if (!b.root.visible) { b.moved = b.sound.shown = false; continue; } if (!b.moved && dt > 0) this.move(b, dt); b.moved = false; const lit = dark && b.helm.aboard ? 1 : 0; b.lit += (lit - b.lit) * (first ? 1 : 1 - Math.exp(-dt * 8)); b.show(dt, eye); b.hear(dt); b.commit(first); if (!b.berth) this.spray.from(dt, b.body, b.craft, card?.sea ?? null, eye, (x, z) => this.sea!.at(x, z).height); }
    if (card) { card.sea.wake.hulls = this.list.filter((b) => b.root.visible).map((b) => b.hull); if (dt > 0) card.spray.count = this.spray.step(dt, this.wind, card.spray.list); }
    const s = this.shore; if (s) { s.root.visible = eye.distanceTo(V1.set(s.stage.plan.x, 0, s.stage.plan.z)) < 500; if (s.root.visible) s.step(dt, this.sea, dark, 0, eye, this.list.filter((b) => b.berth?.lines.length && b.root.visible), first); }
    this.ms = performance.now() - t0 + this.spent; this.spent = 0;
  }
  /** For the sound of them all. */ get heard(): Floating[] { return this.list.map((b) => b.sound); }
  /** What is asked of a craft that nobody of ours is in: for tests. */ readonly ask = new Map<Vessel, Ask>();
  instances(eye: THREE.Vector3): Instance[] { return (this.shore?.root.visible ? this.shore.instances() : []).concat(this.list.filter((b) => b.root.visible && b.at.distanceTo(eye) < 260).flatMap((b) => b.instances())); }
  beams(eye: THREE.Vector3): DynamicLight[] { return (this.shore?.root.visible ? this.shore.beams() : []).concat(this.list.filter((b) => b.root.visible && b.at.distanceTo(eye) < 120).flatMap((b) => b.beams())); }
}
const REST: Ask = { go: 0, turn: 0 }, IN = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1), [V1, V2, V3, V4] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
