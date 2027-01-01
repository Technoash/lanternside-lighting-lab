// The lifts of a world: drawn, seen by the rays, stood in, pressed and heard. What a lift does is in town/liftworld.ts,
// which knows nothing of any of this; how a floor that moves carries whoever is on it is in town/frames.ts. Each lift is
// made from its own description in the world's file (types.ts, LiftSpec), so no two need look or sound alike.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import { MOST } from "../engine/gpu/brushed.wgsl.js";
import { CELLS, wideOf } from "../engine/gpu/glyphs.js";
import type { Viewer } from "../engine/viewer.js";
import { DOTS } from "../town/dots.js";
import { Frame, type Frames, type Rider } from "../town/frames.js";
import { gate, slid } from "../town/liftriders.js";
import { type Ask, LiftWorld, type Told } from "../town/liftworld.js";
import { CLASS, specOf } from "../town/materials.js";
import type { Person } from "../town/person.js";
import type { Mode, Town } from "../town/town.js";
import type { LiftLamp, LiftSpec, PressSpec, ShowSpec } from "../town/types.js";
import type { Mountable } from "./mounts.js";

type Pair = Record<Mode, THREE.MeshStandardMaterial>;
/** Something that moves as one: its meshes, where it was a frame ago for the motion buffer, and what feet and rays meet of it. */
interface Mover { group: THREE.Group; prev: THREE.IUniform<THREE.Matrix4>; meshes: THREE.Mesh[]; frame: Frame; placed: Placed | null }
/** Seven bars of a figure: top, the two on the right from the top, bottom, the two on the left from the bottom, middle. */
const BARS: Record<string, number> = { "0": 63, "1": 6, "2": 91, "3": 79, "4": 102, "5": 109, "6": 125, "7": 7, "8": 127, "9": 111, B: 124, L: 56, R: 80, G: 61, E: 121, P: 115, U: 62, "-": 64 };
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), V = (a: readonly number[]): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), BEFORE = new THREE.Matrix4();
/** Across and up a face that looks along `n`, as somebody facing it has them. */
const axes = (n: THREE.Vector3): [THREE.Vector3, THREE.Vector3] => { const up = Math.abs(n.y) > 0.9 ? new THREE.Vector3(0, 0, -1) : UP.clone(), right = up.clone().cross(n).normalize(); return [right, n.clone().cross(right).normalize()]; };

/** A corner's three bytes, for a material that writes (engine/gpu/lift.wgsl.ts): all ground, all ink; and for one that does not, plain. */
const GROUND = [255, 255, 254], INK = [255, 255, 255], WHITE = [255, 255, 255];
/** Flat lit pieces, a fixed number of them, rewritten when what they show changes. */
class Lit {
  geometry = new THREE.BufferGeometry(); private readonly p: Float32Array; private readonly n: Int8Array; private readonly t: Uint8Array; private count = 0; private live = 0; /** What draws it, once something does: told when the pieces are given a new geometry. */ mesh: THREE.Mesh | null = null; private inked = false;
  constructor(private readonly most: number, at: THREE.Vector3) {
    this.p = new Float32Array(most * 12); this.n = new Int8Array(most * 16); this.t = new Uint8Array(most * 16).fill(255); const g = this.geometry, ix = new Uint16Array(most * 6); for (let i = 0; i < most; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.n, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(this.t, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(at.clone(), 1.5); g.userData.live = 0;
  }
  begin(): void { this.count = 0; }
  /** `tint`: three bytes for all four corners, or three for each (for lettering: where in a letter's cell, and which letter). */
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, n: THREE.Vector3, tint: readonly number[] = WHITE): void { if (this.count >= this.most) return; const o = this.count++ * 12; [a, b, c, d].forEach((q, i) => { q.toArray(this.p, o + i * 3); const k = (o / 3 + i) * 4, j = tint.length > 3 ? i * 3 : 0; this.n.set([Math.round(n.x * 127), Math.round(n.y * 127), Math.round(n.z * 127), 0], k); if (this.t[k] !== tint[j] || this.t[k + 1] !== tint[j + 1] || this.t[k + 2] !== tint[j + 2]) { this.inked = true; this.t.set([tint[j]!, tint[j + 1]!, tint[j + 2]!, 255], k); } }); }
  end(): void {
    this.p.fill(0, this.count * 12); for (const a of ["position", "normal", "tint"]) this.geometry.getAttribute(a).needsUpdate = true; this.geometry.userData.live = ++this.live;
    // What is drawn is told of corners that moved, and not of their colours, which for a letter say which letter: a window that showed G would show G for ever. So pieces whose colours changed are a new geometry of the same corners, and the old one is let go.
    if (this.inked && this.mesh) { const was = this.geometry, g = new THREE.BufferGeometry(); for (const a of ["position", "normal", "tint"]) g.setAttribute(a, was.getAttribute(a)); g.setIndex(was.index); g.boundingSphere = was.boundingSphere; g.userData.live = this.live; this.geometry = g; this.mesh.geometry = g; was.dispose(); } this.inked = false;
  }
}
/** A button: a cap that stands a little proud, and lights. */
interface Press { spec: PressSpec; lift: Lift; /** On a landing: which stop. In the car: -1. */ stop: number; material: Pair; mesh: THREE.Mesh; lit: number; flash: number; /** How far in it is, 0 to 1. */ push: number }
/** What shows where the car is. */
interface Show { spec: ShowSpec; lit: Lit; right: THREE.Vector3; up: THREE.Vector3; at: THREE.Vector3; n: THREE.Vector3; shown: string }

class Lift {
  readonly movers: Mover[] = []; readonly car: Mover; private readonly leaves: { m: Mover; slide: THREE.Vector3; side: 0 | 1 }[] = []; private readonly landing: { m: Mover; slide: THREE.Vector3; stop: number }[] = [];
  readonly presses: Press[] = []; readonly shows: Show[] = []; /** What stands on the landings, in the world's own metres. */ readonly fixed = new THREE.Group(); private readonly still = { value: new THREE.Matrix4() }; private readonly spin = new THREE.Matrix4(); readonly lamps: LiftLamp[]; private readonly glows: { pair: Pair; full: number }[] = []; /** Whether its lamps are wanted on, and how far on they are, 0 to 1: they take a moment to come and go. */ lampsOn = true; glow = 1;
  /** As drawn this frame. */ y: number; v = 0; /** The way it last went. */ went = 0; door = 0; readonly at: THREE.Vector3; voice: Voice | null = null;
  /** The lamp over its door at each landing: lit (1 up, -1 down, 0 no way said) from a few seconds before it comes until its doors have shut. */ readonly soon = new Map<number, number>();
  /** A landing's keypad: what has been keyed, how long until it is taken as said, and what the landing was told (a car's letter and which side it is). */ readonly typed = new Map<number, { text: string; left: number; told: string }>();
  constructor(readonly spec: LiftSpec, private readonly viewer: Viewer, town: Town, frames: Frames, readonly root: THREE.Group) {
    this.at = V(spec.at); this.y = spec.stops[0]!.y; this.spin.makeRotationY(spec.yaw); this.fixed.matrixAutoUpdate = false; root.add(this.fixed);
    const own = (name: string, id: string, parent: Frame | null, solid = true): Mover => {
      const shape = town.shape(name); if (!shape) throw new Error(`lift ${spec.id}: the world has no shape called ${name}`);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(shape.positions, 3)); g.setIndex(new THREE.BufferAttribute(shape.index, 1));
      const frame = frames.add(new Frame(id, solid && shape.index.length ? new MeshBVH(g) : null, "metal", parent)), group = new THREE.Group(), prev = { value: new THREE.Matrix4() }; group.matrixAutoUpdate = false; root.add(group);
      const meshes = shape.parts.map((p) => { const pair = this.material(specOf(p.mat), prev); if (p.decal) for (const m of Object.values(pair)) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; } return this.mesh(p.geometry, pair, group); }); const m = { group, prev, meshes, frame, placed: shape.placed }; this.movers.push(m); return m;
    };
    this.car = own(spec.shell, `lift:${spec.id}`, null);
    spec.door.car.forEach((l, i) => this.leaves.push({ m: own(l.proto, `lift:${spec.id}:leaf${i}`, this.car.frame), slide: V(l.slide), side: l.side ?? 0 }));
    // A car with a door at each end: a landing has the leaves of its own end only. One of the other end, even shut and unseen, would stand in the light's way.
    spec.stops.forEach((s, k) => spec.door.landing.forEach((l, i) => { if ((l.side ?? 0) === (s.side ?? 0)) this.landing.push({ m: own(l.proto, `lift:${spec.id}:${k}:leaf${i}`, null), slide: V(l.slide), stop: k }); }));
    // What dresses each landing stands still where its stop is: drawn and seen by rays as the car is, and nothing to walk into.
    for (const d of spec.dress ?? []) { const m = own(d.proto, `lift:${spec.id}:${d.stop}:dress`, null, false); m.frame.local.copy(this.spin).setPosition(this.at.x, this.at.y + spec.stops[d.stop]!.y, this.at.z); }
    // What lights: buttons in the car and on the landings, whatever shows the floor, and the lamps overhead.
    const lit = (cap: readonly number[], glow: readonly number[], prev: THREE.IUniform<THREE.Matrix4>, of = "paint", rough = 0.4): Pair => { const pair = this.material({ ...specOf(of), colour: [cap[0]!, cap[1]!, cap[2]!], roughness: rough }, prev); for (const m of Object.values(pair)) { m.emissive.setRGB(glow[0]!, glow[1]!, glow[2]!); m.emissiveIntensity = 0; } return pair; };
    for (const b of spec.buttons) { const material = lit(b.cap, b.lit, this.car.prev, "lift.ink", 0.32), mesh = this.mesh(cap(b), material, this.car.group); this.car.meshes.push(mesh); this.presses.push({ spec: b, lift: this, stop: -1, material, mesh, lit: 0, flash: 0, push: 0 }); }
    for (const b of spec.calls) { const material = lit(b.cap, b.lit, this.still, "lift.ink", 0.32), mesh = this.mesh(cap(b), material, this.fixed); this.presses.push({ spec: b, lift: this, stop: b.stop, material, mesh, lit: 0, flash: 0, push: 0 }); }
    for (const s of spec.shows) { const at = V(s.at), n = V(s.n).normalize(), [right, up] = axes(n), most = s.kind === "dots" ? 161 : s.kind === "segments" ? 18 : s.kind === "screen" || s.kind === "sent" ? 6 : 2, l = new Lit(most, at), inCar = s.stop === undefined, material = lit([0.012, 0.012, 0.014], s.colour, inCar ? this.car.prev : this.still, s.kind === "screen" || s.kind === "sent" ? "lift.ink.black" : "paint"); for (const m of Object.values(material)) m.emissiveIntensity = s.kind === "dial" ? 0 : s.kind === "box" ? 1.1 : s.kind === "screen" || s.kind === "sent" ? 1.5 : 3.2; if (s.kind === "dial") for (const m of Object.values(material)) m.color.setRGB(s.colour[0]!, s.colour[1]!, s.colour[2]!); const mesh = this.mesh(l.geometry, material, inCar ? this.car.group : this.fixed); mesh.frustumCulled = false; l.mesh = mesh; if (inCar) this.car.meshes.push(mesh); this.shows.push({ spec: s, lit: l, right, up, at, n, shown: "?" }); }
    // Each lamp is seen: a round one (a bowl, if it hangs) or a long one, lit.
    this.lamps = spec.lamps ?? (spec.lamp ? [spec.lamp] : []);
    for (const l of this.lamps) { const at = V(l.at), [sx, sz] = l.size ?? [0.32, 0.32], round = l.shape === "round", g = new Lit(round ? 8 : 1, at), P = (x: number, z: number, y = 0): THREE.Vector3 => new THREE.Vector3(at.x + x, at.y - y, at.z + z); g.begin();
      if (round) for (let i = 0; i < 16; i += 2) { const q = (k: number): THREE.Vector3 => P(Math.cos((k / 16) * Math.PI * 2) * sx! / 2, Math.sin((k / 16) * Math.PI * 2) * sz! / 2); g.quad(P(0, 0, l.drop ?? 0), q(i), q(i + 1), q(i + 2), DOWN); } else g.quad(P(-sx! / 2, -sz! / 2), P(sx! / 2, -sz! / 2), P(sx! / 2, sz! / 2), P(-sx! / 2, sz! / 2), DOWN);
      g.end(); const mat = lit([0.9, 0.9, 0.86], l.colour, this.car.prev); /* A broad lamp is no brighter to look at than its light spread over it: a cove keeps its colour, a small lamp is white. */ const full = round && !l.drop ? 8 : Math.min(5, Math.max(0.6, (0.2 * l.power) / (sx! * sz!))); this.glows.push({ pair: mat, full }); for (const m of Object.values(mat)) m.emissiveIntensity = full; this.car.meshes.push(this.mesh(g.geometry, mat, this.car.group)); }
    this.pose(this.y, 0, -1);
  }
  private material(s: ReturnType<typeof specOf>, prev: THREE.IUniform<THREE.Matrix4>): Pair { const make = (): THREE.MeshStandardMaterial => { const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, /* A lamp on a landing glows as any lamp does; all else is plain, whatever its corners' colours say elsewhere. */ class: s.class === CLASS.glow ? s.class : 0 }, null, this.viewer.surface); return m; }, pair = { rays: make(), maps: make() }; patchGbuffer(pair.rays, this.viewer.surface, prev); return pair; }
  private mesh(g: THREE.BufferGeometry, pair: Pair, into: THREE.Group): THREE.Mesh { const m = new THREE.Mesh(g, pair[this.viewer.settings.mode]); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; into.add(m); return m; }
  setMode(mode: Mode): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh && o.userData.pair) o.material = (o.userData.pair as Pair)[mode]; }); }
  /** Where the car is, how far open its doors are, and at which stop's landing they open with it. */
  pose(y: number, door: number, stop: number): void {
    this.y = y; this.door = door; this.car.frame.local.copy(this.spin).setPosition(this.at.x, this.at.y + y, this.at.z);
    for (const l of this.leaves) { const open = slid(l, this.spec, stop, door); l.m.frame.local.makeTranslation(l.slide.x * open, l.slide.y * open, l.slide.z * open); }
    for (const l of this.landing) { const open = l.stop === stop ? door : 0; A.copy(l.slide).multiplyScalar(open).applyMatrix4(this.spin); l.m.frame.local.copy(this.spin).setPosition(this.at.x + A.x, this.at.y + this.spec.stops[l.stop]!.y + A.y, this.at.z + A.z); }
  }
  /** After the frames have settled: what is drawn goes where they are. */
  commit(first: boolean): void { for (const m of this.movers) { m.prev.value.copy(m.group.matrixWorld); m.group.matrixWorld.copy(m.frame.now); m.group.matrix.copy(m.frame.now); for (const x of m.meshes) x.matrixWorld.copy(m.frame.now); if (first) m.prev.value.copy(m.frame.now); } }
  /** A place in the car's own metres, in the world. */ out(p: readonly number[], to = new THREE.Vector3()): THREE.Vector3 { return to.set(p[0]!, p[1]!, p[2]!).applyMatrix4(this.car.frame.now); }
  /** And a place in the world, in the car's own metres. */ into(p: THREE.Vector3, to = new THREE.Vector3()): THREE.Vector3 { return this.car.frame.into(p, to); }
  where(p: Press, to = new THREE.Vector3()): THREE.Vector3 { return p.stop < 0 ? this.out(p.spec.at, to) : to.set(p.spec.at[0]!, p.spec.at[1]!, p.spec.at[2]!); }
  facing(p: Press, to = new THREE.Vector3()): THREE.Vector3 { to.set(p.spec.n[0]!, p.spec.n[1]!, p.spec.n[2]!); return p.stop < 0 ? to.transformDirection(this.car.frame.now) : to; }
  /** The middle of its doorway at a stop, on the floor, so far out on the landing: in the world. */
  doorAt(stop: number, out: number, to = new THREE.Vector3()): THREE.Vector3 { const { g, x } = gate(this.spec, stop); return to.set(g * x, 0, g * (this.spec.car.d / 2 + out)).applyMatrix4(this.spin).add(this.at).setY(this.at.y + this.spec.stops[stop]!.y); }
  /** Is somebody standing in the doorway that opens at this stop? */
  blocked(bodies: readonly THREE.Vector3[], stop: number): boolean { const c = this.spec.car, { g, x, w } = gate(this.spec, stop); for (const b of bodies) { this.car.frame.into(b, A); if (Math.abs(A.x * g - x) < w / 2 + 0.12 && A.z * g > c.d / 2 - 0.12 && A.z * g < c.d / 2 + 0.5 && A.y > -0.4 && A.y < 1.9) return true; } return false; }
  /** What its lights and its signs say now. */
  light(dt: number, w: LiftWorld, held: Press | null): void {
    const to_ = this.lampsOn ? 1 : 0; if (this.glow !== to_) { this.glow = Math.abs(to_ - this.glow) < 0.01 ? to_ : this.glow + (to_ - this.glow) * Math.min(1, dt * (to_ ? 14 : 9)); for (const g of this.glows) for (const m of Object.values(g.pair)) m.emissiveIntensity = g.full * this.glow; }
    const c = w.cars.get(this.spec.id)!; for (const p of this.presses) { const id = p.spec.id, on = p.stop >= 0 ? !id.startsWith("pad:") && w.called(this.spec.id, p.stop, id === "call:up" ? 1 : id === "call:down" ? -1 : 0) : id.startsWith("stop:") ? c.go[+id.slice(5)]! : id === "hold" ? c.held > 0 : id === "key" ? c.key : id === "alarm" ? c.alarm > 0 : false; p.flash = Math.max(0, p.flash - dt); const to = on || p.flash > 0 ? 2.6 : p === held ? 0.5 : (p.spec.idle ?? 0); if (to !== p.lit) { p.lit = to; for (const m of Object.values(p.material)) m.emissiveIntensity = to; }
      // Pressed, it goes in, and comes out again: most of the way to flush.
      const was = p.push; p.push += ((p.flash > 0 ? 1 : 0) - p.push) * Math.min(1, dt * 28); if (p.push < 0.004) p.push = 0; if (p.push > 0 || was > 0) { /* Never further in than 0.9 mm from the plate: the car's own shape has a plain face there for a ray to meet. */ const deep = -Math.min(0.0026, Math.max(0.0004, (p.spec.proud ?? 0.003) - 0.0009)) * p.push, n = this.facing(p, A), e = p.mesh.matrixWorld; if (p.stop < 0) e.copy(this.car.frame.now); else e.identity(); e.elements[12]! += n.x * deep; e.elements[13]! += n.y * deep; e.elements[14]! += n.z * deep; } }
    const k = w.passing(this.spec.id), label = this.spec.stops[k]!.label, way = c.phase === "moving" ? c.way : 0, lo = this.spec.stops[0]!.y, hi = this.spec.stops[this.spec.stops.length - 1]!.y, part = (this.y - lo) / Math.max(1e-6, hi - lo);
    for (const s of this.shows) { const kind = s.spec.kind, at = s.spec.stop ?? -1, key = this.typed.get(at), said = kind === "lantern" ? (this.soon.has(at) ? `${this.soon.get(at)}` : "") : kind === "sent" ? (key ? key.told || key.text : "") : "", text = kind === "box" ? "lit" : kind === "lantern" || kind === "sent" ? `:${said}` : kind === "dial" ? part.toFixed(3) : kind === "lamps" ? String(k) : `${label}${way > 0 ? "^" : way < 0 ? "v" : ""}`; if (text !== s.shown) { s.shown = text; draw(s, kind === "lantern" || kind === "sent" ? said : label, way, k, this.spec.stops.length, part); } }
  }
  /** What its lamps throw, as so many lights at most: all of them, or some of them given the others' share. */
  shine(most: number): DynamicLight[] { if (this.glow < 0.01) return []; const all = this.lamps, n = Math.min(most, all.length), sum = (list: LiftLamp[]): number => list.reduce((s, l) => s + l.power, 0), some = Array.from({ length: n }, (_, i) => all[Math.floor(((i + 0.5) * all.length) / n)]!), k = n ? sum(all) / sum(some) : 0; return some.map((l) => ({ position: this.out([l.at[0]!, l.at[1]! - 0.05 - (l.drop ?? 0), l.at[2]!], new THREE.Vector3()), direction: DOWN, colour: new THREE.Color().setRGB(l.colour[0]!, l.colour[1]!, l.colour[2]!), power: l.power * k * this.glow, cone: l.cone ?? 0, reach: 7 })); }
}
/** One letter of the sheet on a lit piece: its middle at `mid`, so high. */
function glyph(l: Lit, ch: string, mid: THREE.Vector3, R: THREE.Vector3, U: THREE.Vector3, n: THREE.Vector3, high: number): void {
  const cell = CELLS.indexOf(ch); if (cell < 0) return; const half = Math.min(0.52, wideOf(ch) / 2 + 0.035), u0 = Math.round(255 * (0.5 - half / 1.04)), u1 = Math.round(255 * (0.5 + half / 1.04)), P = (x: number, y: number): THREE.Vector3 => mid.clone().addScaledVector(R, x * high).addScaledVector(U, y * high);
  l.quad(P(-half, -0.62), P(half, -0.62), P(half, 0.62), P(-half, 0.62), n, [u0, 0, cell, u1, 0, cell, u1, 255, cell, u0, 255, cell]);
}
/** A word of them, about its middle. */
function word(l: Lit, text: string, mid: THREE.Vector3, R: THREE.Vector3, U: THREE.Vector3, n: THREE.Vector3, high: number): void { const wide = [...text].reduce((s, c) => s + wideOf(c) + 0.07, -0.07); let x = -wide / 2; for (const c of text) { const w = wideOf(c); glyph(l, c, mid.clone().addScaledVector(R, (x + w / 2) * high), R, U, n, high); x += w + 0.07; } }
/** What a button with no letter says, in pieces of ink: each three or four corners, in halves of the button's width. */
const SIGNS: Record<string, number[][]> = {
  open: [[-0.07, -0.4, 0.07, -0.4, 0.07, 0.4, -0.07, 0.4], [-0.62, 0, -0.2, -0.3, -0.2, 0.3], [0.62, 0, 0.2, 0.3, 0.2, -0.3]], close: [[-0.07, -0.4, 0.07, -0.4, 0.07, 0.4, -0.07, 0.4], [-0.2, 0, -0.62, 0.3, -0.62, -0.3], [0.2, 0, 0.62, -0.3, 0.62, 0.3]],
  alarm: [[-0.36, -0.26, 0.36, -0.26, 0.2, 0.34, -0.2, 0.34], [-0.2, 0.34, 0.2, 0.34, 0.1, 0.46, -0.1, 0.46], [-0.46, -0.34, 0.46, -0.34, 0.46, -0.26, -0.46, -0.26], [-0.09, -0.5, 0.09, -0.5, 0.09, -0.36, -0.09, -0.36]],
  hold: [[-0.3, -0.36, -0.1, -0.36, -0.1, 0.36, -0.3, 0.36], [0.1, -0.36, 0.3, -0.36, 0.3, 0.36, 0.1, 0.36]], key: [[-0.09, -0.5, 0.09, -0.5, 0.09, 0.5, -0.09, 0.5]],
  up: [[-0.42, -0.26, 0.42, -0.26, 0, 0.4]], down: [[0.42, 0.26, -0.42, 0.26, 0, -0.4]], call: [[-0.2, -0.2, 0.2, -0.2, 0.2, 0.2, -0.2, 0.2]],
};
/** A button: round, standing proud with its edge taken off, a ring in its face that lights, and its floor or its sign written large on it. */
function cap(b: PressSpec): THREE.BufferGeometry {
  const at = V(b.at), n = V(b.n).normalize(), [R, U] = axes(n), r = b.size / 2, p = b.proud ?? 0.003, sides = 40, key = b.sign === "key", l = new Lit(sides * 5 + 12, at); l.begin();
  const dir = (i: number): THREE.Vector3 => R.clone().multiplyScalar(Math.cos((i / sides) * Math.PI * 2)).addScaledVector(U, Math.sin((i / sides) * Math.PI * 2)), P = (k: number, i: number, z: number): THREE.Vector3 => at.clone().addScaledVector(dir(i), r * k).addScaledVector(n, z);
  // From the plate out: the side, the edge taken off, then the face in rings, the one that lights between two that do not.
  const bands: [number, number, number, number, number[], number][] = key ? [[1, 0, 1, p * 0.7, GROUND, 0], [1, p * 0.7, 0.86, p, GROUND, 0.6], [0.86, p, 0, p, GROUND, 1]] : [[1, 0, 1, p * 0.55, GROUND, 0], [1, p * 0.55, 0.91, p, GROUND, 0.6], [0.91, p, 0.86, p, GROUND, 1], [0.86, p, 0.72, p, INK, 1], [0.72, p, 0, p, GROUND, 1]];
  for (const [k0, z0, k1, z1, tint, face] of bands) for (let i = 0; i < sides; i++) l.quad(P(k0, i, z0), P(k0, i + 1, z0), P(k1, i + 1, z1), P(k1, i, z1), face === 1 ? n : dir(i + 0.5).multiplyScalar(1 - face).addScaledVector(n, face).normalize(), tint);
  const mid = at.clone().addScaledVector(n, p + 0.0003), text = (b.label ?? "").slice(0, 2);
  if (text) { word(l, text, mid.clone().addScaledVector(U, r * 0.14), R, U, n, r * (text.length > 1 ? 0.52 : 0.7)); /* And dots under them for a finger. */ const u = r * 0.045; for (let i = 0; i < 4; i++) { const c = mid.clone().addScaledVector(R, (i - 1.5) * r * 0.2).addScaledVector(U, -r * (i % 2 ? 0.5 : 0.4)), q = (x: number, y: number): THREE.Vector3 => c.clone().addScaledVector(R, x * u).addScaledVector(U, y * u); l.quad(q(-1, -1), q(1, -1), q(1, 1), q(-1, 1), n, INK); } }
  else for (const s of SIGNS[b.sign ?? ""] ?? []) { const q = (i: number): THREE.Vector3 => mid.clone().addScaledVector(R, s[i * 2]! * r * (key ? 0.8 : 0.66)).addScaledVector(U, s[i * 2 + 1]! * r * (key ? 0.8 : 0.66)); l.quad(q(0), q(1), q(2), q(s.length > 6 ? 3 : 2), n, INK); }
  l.end(); return l.geometry;
}
/** Write what a sign shows: letters in dots, figures in bars, a hand on a dial, one lamp of a row, or sharp figures and an arrow on a screen. */
function draw(s: Show, label: string, way: number, k: number, stops: number, part: number): void {
  const { lit: l, right: R, up: U, at, n } = s, { w, h, kind } = s.spec, o = at.clone().addScaledVector(n, 0.002), P = (x: number, y: number): THREE.Vector3 => o.clone().addScaledVector(R, x).addScaledVector(U, y), box = (x0: number, y0: number, x1: number, y1: number): void => l.quad(P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1), n); l.begin();
  if (kind === "box") { box(-w / 2, -h / 2, w / 2, h / 2); // A lit pane: all of it, always.
  } else if (kind === "lantern") { // Dark, or the arrow of the way the car will go: up over down, as the plate has them. Both when it has not said.
    const a = Math.min(w * 0.42, h * 0.2), c = h / 4; if (label) for (const s of [1, -1]) if (label === "0" || +label === s) l.quad(P(-a * s, s * (c - a * 0.8)), P(a * s, s * (c - a * 0.8)), P(0, s * (c + a * 0.9)), P(0, s * (c + a * 0.9)), n); /* Wound the same way round for both, or the one that points down faces the wall. */
  } else if (kind === "sent") { // What has been keyed; then the car's letter, and an arrow to the side it stands.
    const side = label.endsWith("<") ? -1 : label.endsWith(">") ? 1 : 0, text = (side ? label.slice(0, -1) : label).slice(0, 3).toUpperCase(), high = Math.min(h * 0.62, (w * (side ? 0.5 : 0.8)) / Math.max(0.6, text.length * 0.66)), a = high * 0.36, ax = side * w * 0.3;
    if (text) word(l, text, o.clone().addScaledVector(R, side ? -side * w * 0.14 : 0), R, U, n, high); if (side && text) l.quad(P(ax - side * a * 0.7, -a), P(ax - side * a * 0.7, a), P(ax + side * a * 0.9, 0), P(ax + side * a * 0.9, 0), n, INK);
  } else if (kind === "dots") { // Up to three letters and an arrow, each five dots by seven.
    const text = label.slice(0, 3).toUpperCase(), cells = [...text].map((ch) => DOTS[ch] ?? []), arrow = way > 0 ? [4, 14, 21, 4, 4, 4, 4] : way < 0 ? [4, 4, 4, 4, 21, 14, 4] : null; if (arrow) cells.push(arrow); const cols = cells.length * 6 - 1, u = Math.min(w / 23, h / 7), x0 = (-cols * u) / 2;
    cells.forEach((rows, c) => rows.forEach((row, j) => { for (let i = 0; i < 5; i++) if (row & (16 >> i)) { const x = x0 + (c * 6 + i) * u, y = (3 - j) * u; box(x + 0.1 * u, y - 0.4 * u, x + 0.9 * u, y + 0.4 * u); } }));
  } else if (kind === "segments") { // Two figures, and a small arrow before them.
    const text = label.slice(-2).toUpperCase().padStart(2, " "), u = Math.min(h / 2, w / 3.2), t = u * 0.16; [...text].forEach((ch, c) => { const bits = BARS[ch] ?? 0, x = (c - 0.5) * u * 1.25 + u * 0.3, a = u * 0.42, bar = (b: number, x0: number, y0: number, x1: number, y1: number): void => { if (bits & b) box(x + x0, y0, x + x1, y1); };
      bar(1, -a, u - t, a, u); bar(2, a - t, t / 2, a, u - t / 2); bar(4, a - t, -u + t / 2, a, -t / 2); bar(8, -a, -u, a, -u + t); bar(16, -a, -u + t / 2, -a + t, -t / 2); bar(32, -a, t / 2, -a + t, u - t / 2); bar(64, -a, -t / 2, a, t / 2); });
    if (way) { const x = -u * 1.35, y = way * u * 0.5, tip = P(x, y + way * u * 0.3); l.quad(P(x - way * u * 0.3, y - way * u * 0.3), P(x + way * u * 0.3, y - way * u * 0.3), tip, tip, n); }
  } else if (kind === "screen") { // The floor in the sheet's own figures, and a solid arrow before it while the car moves.
    const text = label.slice(0, 2).toUpperCase();
    if (h > w * 1.15) { /* A tall window: the arrow over the floor. */ const high = Math.min(h * 0.4, (w * 0.62) / Math.max(0.6, text.length * 0.66)), ay = h * 0.25, a = high * 0.34; word(l, text, o.clone().addScaledVector(U, -h * 0.22), R, U, n, high); if (way) l.quad(P(-a, ay - way * a * 0.7), P(a, ay - way * a * 0.7), P(0, ay + way * a * 0.9), P(0, ay + way * a * 0.9), n, INK); }
    else { const high = Math.min(h * 0.6, (w * 0.5) / Math.max(0.6, text.length * 0.66)), x = way ? w * 0.16 : 0; word(l, text, o.clone().addScaledVector(R, x), R, U, n, high);
      if (way) { const ax = -w * 0.27, a = high * 0.36; l.quad(P(ax - a, -way * a * 0.7), P(ax + a, -way * a * 0.7), P(ax, way * a * 0.9), P(ax, way * a * 0.9), n, INK); } }
  } else if (kind === "dial") { // A hand from the middle, as far round as the car is up.
    const a = s.spec.sweep ? s.spec.sweep[0] + (s.spec.sweep[1] - s.spec.sweep[0]) * part : (part - 0.5) * 2.4, r = w / 2, dx = Math.sin(a), dy = Math.cos(a), t = r * 0.035; l.quad(P(-dy * t - dx * r * 0.12, dx * t - dy * r * 0.12), P(dy * t - dx * r * 0.12, -dx * t - dy * r * 0.12), P(dx * r * 0.86 + dy * t * 0.3, dy * r * 0.86 - dx * t * 0.3), P(dx * r * 0.86 - dy * t * 0.3, dy * r * 0.86 + dx * t * 0.3), n);
  } else { const x = ((k + 0.5) / stops - 0.5) * w, r = Math.min(h, w / stops) * 0.3; box(x - r, -r, x + r, r); }
  l.end();
}

/** What one lift sounds like, made here: a motor that hums by its speed, doors that rumble while they move, and what it says when it arrives. */
class Voice {
  private readonly out: GainNode; private readonly motor: OscillatorNode; private readonly motorGain: GainNode; private readonly doorGain: GainNode; private readonly tone: BiquadFilterNode;
  constructor(private readonly ctx: BaseAudioContext, private readonly spec: LiftSpec["sound"]) {
    const out = (this.out = ctx.createGain()); out.gain.value = 0; out.connect(ctx.destination);
    this.motor = ctx.createOscillator(); this.motor.type = "sawtooth"; this.motor.frequency.value = spec.motor * 0.5; this.tone = ctx.createBiquadFilter(); this.tone.type = "lowpass"; this.tone.frequency.value = spec.motor * 3; this.motorGain = ctx.createGain(); this.motorGain.gain.value = 0; this.motor.connect(this.tone).connect(this.motorGain).connect(out); this.motor.start();
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0); let s = 12345; for (let i = 0; i < d.length; i++) { s = (s * 48271) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } const src = ctx.createBufferSource(); src.buffer = n; src.loop = true; const band = ctx.createBiquadFilter(); band.type = spec.door === "heavy" ? "lowpass" : "bandpass"; band.frequency.value = spec.door === "heavy" ? 260 : spec.door === "clatter" ? 1700 : 800; band.Q.value = spec.door === "clatter" ? 3 : 0.8; this.doorGain = ctx.createGain(); this.doorGain.gain.value = 0; src.connect(band).connect(this.doorGain).connect(out); src.start();
  }
  /** How loud it is from here, how fast it goes (0 to 1), and how fast its doors are moving (0 or 1). */
  set(vol: number, speed: number, door: number): void { const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(vol, t, 0.08); this.motorGain.gain.setTargetAtTime(0.05 * Math.min(1, speed * 3), t, 0.15); this.motor.frequency.setTargetAtTime(this.spec.motor * (0.5 + 0.5 * speed), t, 0.2); this.doorGain.gain.setTargetAtTime(door * (this.spec.door === "heavy" ? 0.5 : 0.16), t, 0.06); }
  private ring(hz: number, long: number, loud: number, type: OscillatorType = "sine", after = 0): void { const t = this.ctx.currentTime + after, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = type; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + long); o.connect(g).connect(this.out); o.start(t); o.stop(t + long + 0.05); }
  /** It has arrived, in its own way. */ arrive(up: boolean): void { const a = this.spec.arrive; if (a === "chime") { this.ring(up ? 659 : 523, 1.1, 0.22); this.ring(up ? 523 : 659, 1.4, 0.2, "sine", 0.32); } else if (a === "bell") for (const [k, l] of [[1, 0.3], [2.76, 0.16], [5.4, 0.08]] as const) this.ring(1180 * k, 1.6 / k, l); else this.ring(140, 0.5, 0.2, "square"); }
  /** The lamp over a door has lit: once for up, twice and lower for down. */ lantern(up: boolean): void { if (up) this.ring(784, 1.2, 0.2); else { this.ring(587, 0.9, 0.2); this.ring(587, 1.2, 0.2, "sine", 0.38); } }
  click(): void { this.ring(2100, 0.03, 0.12, "square"); this.ring(320, 0.05, 0.14); }
  /** Not that floor, not without the key. */ no(): void { this.ring(110, 0.22, 0.16, "square"); }
  alarm(): void { for (let i = 0; i < 12; i++) for (const [k, l] of [[1, 0.2], [2.76, 0.1]] as const) this.ring(1900 * k, 0.24, l, "sine", i * 0.12); }
  stop(): void { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05); }
}

/** From how far a button can be pressed, and how near the line of sight has to pass it; from how far a landing's plate answers somebody who only stands before the doors. */ const ARM = 1.45, AIM = 0.075, /** and how much further by for every metre the eye is behind them */ FAR_AIM = 0.09, REACH = 1.8;
/** How bright a lamp's line in brushed steel is, against the light the lamp throws about. */ const LINE = 1.05;
export class Lifts implements Mountable {
  readonly what = "lift"; readonly list: Lift[] = []; readonly world: LiftWorld; readonly root = new THREE.Group(); /** Something worth telling the player. */ say: (t: string) => void = () => {}; private said = ""; private clock = 0; private aim: Press | null = null; private first = true;
  /** Where sound goes, once there is somewhere. */ listen: () => BaseAudioContext | null = () => null; /** With nobody played: is the camera somebody on foot? Then what its key would do is said. */ afoot: () => boolean = () => false; /** The hour of the day, for where a group's idle cars wait. */ hour: () => number = () => 12;
  constructor(private readonly viewer: Viewer, private readonly town: Town, frames: Frames, specs: LiftSpec[]) {
    this.root.matrixAutoUpdate = false; for (const s of specs) { try { this.list.push(new Lift(s, viewer, town, frames, this.root)); } catch (e) { console.error(e); } }
    this.world = new LiftWorld(this.list.map(({ spec: s }) => ({ id: s.id, ...(s.group && { group: s.group }), stops: s.stops.map((x) => ({ y: x.y, ...(x.key && { key: true }) })), speed: s.speed, accel: s.accel, doorTime: s.doorTime, dwell: s.dwell, ...(s.load?.persons && { persons: s.load.persons }) })), 30, Object.fromEntries(this.list.map(({ spec: s }) => [s.id, Math.max(0, s.stops.findIndex((x) => Math.abs(x.y - (s.rest ?? 1e9)) < 0.05))])),
      // A group whose cars say what kind of hall they stand in has one brain; a group that says nothing answers as it always did.
      [...new Map(this.list.filter(({ spec: s }) => s.group && s.hall).map(({ spec: s }) => [s.group!, { id: s.group!, kind: s.hall!.kind ?? "calls", lobby: s.hall!.lobby ?? 0 }])).values()]);
    for (const l of this.list) { const c = this.world.cars.get(l.spec.id)!; l.pose(c.y, 0, c.stop); }
  }
  setMode(mode: Mode): void { for (const l of this.list) l.setMode(mode); }
  /** Once a frame, before the frames settle and anybody walks. `bodies`: where everybody afoot is. */
  step(dt: number, bodies: readonly THREE.Vector3[]): void {
    const w = this.world; this.aim = null; this.clock += dt; let n = 0; const h = this.hour();
    for (const l of this.list) { if (l.spec.group && l.spec.hall) w.hour(l.spec.group, h); if (l.spec.load?.persons) { const c = l.spec.car; let inside = 0; for (const b of bodies) { l.car.frame.into(b, A); if (Math.abs(A.x) < c.w / 2 && Math.abs(A.z) < c.d / 2 && A.y > -0.3 && A.y < c.h) inside++; } w.carry(l.spec.id, inside); }
      // A keypad: a moment after the last key, what was keyed is a floor or it is not; and what the landing was told stays up a while.
      for (const [stop, k] of l.typed) { k.left -= dt; if (k.left > 0) continue; if (k.told || !this.send(l, stop, k.text, "keypad")) l.typed.delete(stop); } } while (w.tick + 1 <= this.clock * w.rate && n++ < 12) w.step((id) => this.of(id)?.blocked(bodies, w.cars.get(id)!.stop) ?? false); if (n > 12) this.clock = w.tick / w.rate; const ahead = Math.min(1, this.clock * w.rate - w.tick);
    for (const l of this.list) { const now = w.at(l.spec.id, ahead), c = w.cars.get(l.spec.id)!; l.v = now.v; if (now.v) l.went = Math.sign(now.v); l.pose(now.y, now.door, c.stop); }
    this.hear(w.told, dt); w.told = [];
  }
  /** Somebody in the air in a car, from a jump or a fall, goes where it goes: they left its floor with its own speed, and its walls are round them all the way. */
  keeps(p: Person, r: Rider): boolean {
    const a = p.walker.act; if (a !== "hop" && a !== "leap" && a !== "runjump" && a !== "fall") return false;
    for (const l of this.list) { const c = l.spec.car; A.copy(p.walker.at).applyMatrix4(BEFORE.copy(l.car.frame.was).invert()); if (Math.abs(A.x) < c.w / 2 && Math.abs(A.z) < c.d / 2 && A.y > -0.4 && A.y < c.h) { r.frame = l.car.frame; return true; } } return false;
  }
  /** After the frames have settled. */
  after(dt: number, eye: THREE.Vector3): void { for (const l of this.list) { l.commit(this.first); l.light(dt, this.world, this.aim); const near = l.out([0, 1, 0], A).distanceTo(eye) < 110; for (const m of l.movers) m.group.visible = near; l.fixed.visible = near; } if (this.afoot()) { const feet = D.set(eye.x, eye.y - 1.55, eye.z).clone(), b = this.looked(feet), words = b ? `E presses the button: ${this.name(b).charAt(0).toLowerCase()}${this.name(b).slice(1)}.` : (this.handy(feet)?.words ?? ""); if (words !== this.said) { this.said = words; if (words) this.say(words); } } else if (!this.aim) this.said = ""; this.first = false; this.eye.copy(eye); this.lines(eye); }
  private readonly eye = new THREE.Vector3();
  /** Every lamp of the cars near the eye, nearest first, for the lines they draw in brushed steel (gpu/brushed.ts): each its own, where it is now. As far as across a hall: a steel car seen through its open door from there is black without them. */
  private lines(eye: THREE.Vector3): void {
    const b = this.viewer.gpu?.brushed; if (!b) return; b.clear(); const near = this.list.map((l) => ({ l, d: l.out([0, 1, 0], A).distanceTo(eye) })).filter((x) => x.d < 18 && x.l.glow >= 0.01).sort((p, q) => p.d - q.d);
    /* Of a ceiling of many lamps, the car the eye is in or nearest has eighteen at most drawn in its steel, each standing for those left out: a real steel car shows its lamps as a band of many streaks under the ceiling, and six were a few lone lines. The cars further off share what the pass has left (brushed.wgsl.ts, MOST). */
    for (const { l } of near) { const most = Math.min(MOST - b.count, l === near[0]!.l ? 18 : 3); if (most < 1) break; const every = Math.ceil(l.lamps.length / most);
      for (let i = 0; i < l.lamps.length; i += every) { const m = l.lamps[i]!, [sx, sz] = m.size ?? [0.32, 0.32], long = Math.max(sx!, sz!), n = long > 0.4 ? Math.min(3, Math.ceil(long / 0.6)) : 1, k = (m.power * l.glow * LINE * every) / n;
        // A long lamp is so many short ones end to end.
        for (let j = 0; j < n; j++) { const o = ((j + 0.5) / n - 0.5) * long, at = l.out([m.at[0]! + (sx! > sz! ? o : 0), m.at[1]! - 0.02 - (m.drop ?? 0), m.at[2]! + (sx! > sz! ? 0 : o)], A); if (!b.lamp(at.x, at.y, at.z, 4, m.colour[0]! * k, m.colour[1]! * k, m.colour[2]! * k, n > 1 ? long / n : Math.min(sx!, sz!))) return; } } }
  }
  /** A car's lamps put out or on again, as its keeper's switch does (and a test). */
  lamps(lift: string, on: boolean): void { const l = this.of(lift); if (l) l.lampsOn = on; }
  private of(id: string): Lift | undefined { return this.list.find((l) => l.spec.id === id); }
  private hear(told: Told[], dt: number): void {
    const ctx = this.listen(); for (const l of this.list) { const d = l.out([0, 1.2, 0], A).distanceTo(this.eye), c = this.world.cars.get(l.spec.id)!; if (!ctx || d > 30) { l.voice?.stop(); continue; } l.voice ??= new Voice(ctx, l.spec.sound); l.voice.set(Math.min(1, 1.6 / (1 + (d * d) / 5)), Math.abs(l.v) / l.spec.speed, dt > 0 && (c.phase === "opening" || c.phase === "closing") ? 1 : 0); }
    for (const t of told) { const l = this.of(t.lift), v = l?.voice; if (!l) continue; const brain = !!(l.spec.group && l.spec.hall);
      if (t.what === "soon" || t.what === "arrive") { const fresh = !l.soon.has(t.stop); l.soon.set(t.stop, t.way ?? 0); if (brain && fresh) v?.lantern((t.way ?? 0) >= 0); } else if (t.what === "shut" || t.what === "leave" || t.what === "park") l.soon.clear();
      if (!v) continue; if (t.what === "arrive") { if (!brain) v.arrive(this.world.cars.get(t.lift)!.way >= 0); const s = l.spec.stops[t.stop]!; if (l.spec.sound.voice && l.out([0, 1.2, 0], A).distanceTo(this.eye) < 5 && typeof speechSynthesis !== "undefined") { const u = new SpeechSynthesisUtterance(s.name); u.rate = 0.95; u.volume = 0.8; speechSynthesis.speak(u); } } else if (t.what === "press") v.click(); else if (t.what === "no") v.no(); else if (t.what === "alarm") v.alarm(); }
  }
  /** What the rays are told of, near the eye. */
  instances(eye: THREE.Vector3): Instance[] { const out: Instance[] = []; for (const l of this.list) { if (l.out([0, 1, 0], A).distanceTo(eye) > 90) continue; for (const m of l.movers) if (m.placed) out.push({ structure: m.placed, matrix: m.group.matrixWorld }); } return out; }
  /** The lamps of the nearest car, each its own pool of light, and one light each for the next two. */
  beams(eye: THREE.Vector3): DynamicLight[] { return this.list.map((l) => ({ l, d: l.out([0, 1, 0], A).distanceTo(eye) })).filter((x) => x.d < 40).sort((a, b) => a.d - b.d).slice(0, 3).flatMap((x, i) => x.l.shine(i ? 1 : 4)); }
  /** The button looked at from where somebody stands: the one the middle of the picture passes nearest, within reach of their arm. */
  private meant: Press | null = null; private looked(from: THREE.Vector3): Press | null {
    const cam = this.viewer.camera, o = cam.position, d = cam.getWorldDirection(B); let best: Press | null = null, least = 9;
    for (const l of this.list) { if (Math.abs(l.at.x - from.x) + Math.abs(l.at.z - from.z) > 12) continue; for (const p of l.presses) { const at = l.where(p, A), reach = Math.hypot(at.x - from.x, at.z - from.z); if (reach > ARM || at.y < from.y + 0.3 || at.y > from.y + 2.1) continue; const n = l.facing(p, C); if (n.dot(D.copy(o).sub(at).normalize()) < 0.05) continue; const t = A.sub(o).dot(d); if (t < 0.1) continue; /* Seen from behind somebody's shoulder a button is a third the size, so the line may pass it by further; the nearest is still the one. The one that is meant already stays it until another is nearer by a finger's breadth, so that it does not flit between two. */ const off = A.addScaledVector(d, -t).length() - p.spec.size * 0.4 - (p === this.meant ? 0.01 : 0); if (off < least && off < AIM + FAR_AIM * Math.max(0, t - ARM)) { least = off; best = p; } } }
    this.meant = best; return best;
  }
  /** With nothing looked at: a landing's own button, for somebody who has walked up to it and faces it. */
  private beside(from: THREE.Vector3, yaw: number): Press | null { let best: Press | null = null, least = 1.1; for (const l of this.list) for (const p of l.presses) { if (p.stop < 0) continue; const at = l.where(p, A), dx = at.x - from.x, dz = at.z - from.z, far = Math.hypot(dx, dz); if (far < least && Math.abs(at.y - from.y - 1.1) < 0.6 && (dx * Math.sin(yaw) + dz * Math.cos(yaw)) / Math.max(far, 0.01) > 0.5) { least = far; best = p; } } return best; }
  /** The floor people come in at: the hall's, or where the car rests, or its lowest at the street or over it. */
  private main(l: Lift): number { const s = l.spec, rest = s.rest === undefined ? -1 : s.stops.findIndex((x) => Math.abs(x.y - s.rest!) < 0.05), low = s.stops.findIndex((x) => x.y > -1); return s.hall?.lobby ?? (rest >= 0 ? rest : Math.max(0, low)); }
  /**
   * What the key does for the camera on foot with no button looked at. In a car: the next floor the way it last went,
   * else the floor people come in at. On a landing: the plate within reach on this floor, before the body and in plain
   * sight, pressed for the likelier way (down from above the floor people come in at, else up); a keypad is keyed that floor.
   */
  private handy(feet: THREE.Vector3): { words: string; go: () => boolean } | null {
    const dir = this.viewer.camera.getWorldDirection(B); let near = false;
    for (const l of this.list) { if (Math.abs(l.at.x - feet.x) + Math.abs(l.at.z - feet.z) > 12) continue; near = true; const c = l.spec.car, q = l.into(feet, A); if (Math.abs(q.x) > c.w / 2 || Math.abs(q.z) > c.d / 2 || q.y < -0.4 || q.y > c.h) continue;
      const car = this.world.cars.get(l.spec.id)!, n = l.spec.stops.length, ok = (k: number): boolean => k >= 0 && k < n && k !== car.stop && (!l.spec.stops[k]!.key || car.key), to = [car.stop + l.went, this.main(l), car.stop + 1, car.stop - 1].find((k, i) => (i > 0 || l.went !== 0) && ok(k)); if (to === undefined) return null;
      const press = l.presses.find((p) => p.stop < 0 && p.spec.id === `stop:${to}`), up = l.spec.stops[to]!.y > l.spec.stops[car.stop]!.y; return { words: `E: ${up ? "up" : "down"} to ${l.spec.stops[to]!.name}; or look at a button to choose.`, go: () => (press ? this.ask(press, "camera") : this.world.ask({ lift: l.spec.id, by: "camera", do: "go", stop: to })) }; }
    if (!near) return null; let best: Press | null = null, least = REACH;
    for (const l of this.list) for (const p of l.presses) { if (p.stop < 0) continue; const at = l.where(p, A), dx = at.x - feet.x, dz = at.z - feet.z, far = Math.hypot(dx, dz); if (far >= least || Math.abs(at.y - feet.y - 1.1) > 0.7 || dx * dir.x + dz * dir.z < 0) continue;
      /* Not through a wall. */ const eye = C.set(feet.x, feet.y + 1.5, feet.z), way = D.copy(at).sub(eye), long = way.length(), hit = this.town.cast(eye, way.multiplyScalar(1 / long), long); if (hit && hit.distance < long - 0.15) continue; least = far; best = p; }
    if (!best) return null; const l = best.lift, k = best.stop, main = this.main(l), n = l.spec.stops.length;
    if (best.spec.id.startsWith("pad:")) { const to = k !== main ? main : k + 1 < n ? k + 1 : k - 1, name = l.spec.stops[to]; if (!name) return null; return { words: `E keys ${name.name}; or look at the keys to choose.`, go: () => { best!.flash = 0.35; return this.send(l, k, name.label.toUpperCase(), "camera"); } }; }
    const way = k >= n - 1 || (k > main && k > 0) ? "down" : "up", all = l.presses.filter((p) => p.stop === k && !p.spec.id.startsWith("pad:")), press = all.find((p) => p.spec.id === `call:${way}`) ?? best;
    return { words: all.length > 1 ? `E calls a lift to go ${press.spec.id === "call:down" ? "down" : "up"}; or look at a button to choose.` : "E calls the lift.", go: () => this.ask(press, "camera") };
  }
  private pick(p: Person): Press | null { return this.looked(p.at) ?? this.beside(p.at, p.yaw); }
  private ask(p: Press, by: string): boolean {
    const id = p.spec.id, lift = p.lift.spec.id, c = this.world.cars.get(lift)!; p.flash = 0.35;
    if (p.stop >= 0 && id.startsWith("pad:")) { /* A key of a landing's keypad: said at once when it can mean one floor only. */ const l = p.lift, was = l.typed.get(p.stop), text = ((was && !was.told ? was.text : "") + id.slice(4)).slice(0, 3), labels = l.spec.stops.map((s) => s.label.toUpperCase()), one = labels.includes(text) && labels.filter((x) => x.startsWith(text)).length === 1; l.typed.set(p.stop, { text, left: 1.4, told: "" }); l.voice?.click(); if (one) this.send(l, p.stop, text, by); return true; }
    const a: Ask = p.stop >= 0 ? { lift, by, do: "call", stop: p.stop, ...(id === "call:up" ? { way: 1 as const } : id === "call:down" ? { way: -1 as const } : {}) } : id.startsWith("stop:") ? { lift, by, do: "go", stop: +id.slice(5) } : id === "hold" ? { lift, by, do: "hold", on: !c.held } : id === "key" ? { lift, by, do: "key", on: !c.key } : { lift, by, do: id as "open" | "close" | "alarm" };
    const ok = this.world.ask(a); if (a.do === "hold" || a.do === "key" || a.do === "open" || a.do === "close") p.lift.voice?.click(); return ok;
  }
  /** What was keyed on a landing is a floor: a car is chosen and the landing told its letter and its side. False, and a buzz, if it is no floor to go to. */
  private send(l: Lift, stop: number, text: string, by: string): boolean {
    const to = l.spec.stops.findIndex((s) => s.label.toUpperCase() === text), ok = to >= 0 && to !== stop && this.world.ask({ lift: l.spec.id, by, do: "floor", stop, to }), sent = ok ? [...this.world.told].reverse().find((t) => t.what === "sent" && t.by === by) : undefined, car = sent && this.of(sent.lift);
    if (!car) { l.voice?.no(); return false; } const pad = l.presses.find((p) => p.stop === stop && p.spec.id.startsWith("pad:")), door = car.doorAt(stop, 0, B), side = pad ? Math.sign(axes(V(pad.spec.n).normalize())[0].dot(door.sub(V(pad.spec.at)))) : 0;
    l.typed.set(stop, { text, left: 5, told: `${car.spec.hall?.letter ?? car.spec.name.slice(-1)}${side < 0 ? "<" : side > 0 ? ">" : ""}` }); return true;
  }
  /** Where somebody waiting at a landing of this lift's group should stand: before the door whose lamp is lit there, or before the middle of them all. Null if the lift has no such stop. */
  waitAt(lift: string, stop: number, to = new THREE.Vector3(), /** Going up or down: a lamp lit for the other way is not theirs. */ way = 0): THREE.Vector3 | null {
    const l = this.of(lift), y = l?.spec.stops[stop]?.y; if (!l || y === undefined) return null; const cars = this.mates(l, stop), lit = cars.find((x) => x.o.soon.has(x.k) && (!way || !x.o.soon.get(x.k) || x.o.soon.get(x.k) === way));
    if (lit) return lit.o.doorAt(lit.k, 0.9, to); to.set(0, 0, 0); for (const x of cars) to.add(x.o.doorAt(x.k, 1.6, C)); return to.multiplyScalar(1 / cars.length);
  }
  /** The cars that open at the landing this lift has at a stop: itself and its group, each with its own number for that stop. */
  private mates(l: Lift, stop: number): { o: Lift; k: number }[] { const y = l.spec.stops[stop]!.y + l.at.y; return this.list.filter((o) => o === l || (l.spec.group && o.spec.group === l.spec.group)).map((o) => ({ o, k: o.spec.stops.findIndex((s) => Math.abs(s.y + o.at.y - y) < 0.05) })).filter((x) => x.k >= 0); }
  // ---- For somebody who is not played (town/liftriders.ts): what a finger does, without a camera to aim it.
  /** The plate of a landing nearest to where somebody is: where to stand to press it, and which way they face it. */
  plateAt(lift: string, stop: number, from: THREE.Vector3, to = new THREE.Vector3()): { at: THREE.Vector3; yaw: number } | null {
    const l = this.of(lift); if (!l || !l.spec.stops[stop]) return null; let best: { o: Lift; p: Press } | null = null, least = Infinity; for (const { o, k } of this.mates(l, stop)) for (const p of o.presses) { if (p.stop !== k) continue; const d = o.where(p, A).distanceToSquared(from); if (d < least) { least = d; best = { o, p }; } }
    if (!best) return null; const n = best.o.facing(best.p, C); best.o.where(best.p, to); to.x += n.x * 0.52; to.z += n.z * 0.52; to.y = l.at.y + l.spec.stops[stop]!.y; return { at: to, yaw: Math.atan2(-n.x, -n.z) };
  }
  /** They press there to be taken to another stop: up or down, the landing's one button, or the floor itself on a keypad. The lift whose door to wait before if the landing says which (a keypad does), "" if it does not, null if it will not take them. */
  hail(lift: string, stop: number, to: number, by: string): string | null {
    const l = this.of(lift), a = l?.spec.stops[stop], b = l?.spec.stops[to]; if (!l || !a || !b || stop === to) return null; const way = b.y > a.y ? 1 : -1, want = way > 0 ? "call:up" : "call:down";
    for (const { o, k } of this.mates(l, stop)) { const pad = o.presses.find((p) => p.stop === k && p.spec.id.startsWith("pad:")); if (pad) { const key = o.presses.find((p) => p.stop === k && p.spec.id === `pad:${b.label.slice(-1).toUpperCase()}`) ?? pad; key.flash = 0.35; o.voice?.click(); if (!this.send(o, k, b.label.toUpperCase(), by)) return null; return [...this.world.told].reverse().find((t) => t.what === "sent" && t.by === by)?.lift ?? ""; }
      const press = o.presses.find((p) => p.stop === k && p.spec.id === want) ?? o.presses.find((p) => p.stop === k && !p.spec.id.startsWith("call:up") && !p.spec.id.startsWith("call:down")); if (press) return this.ask(press, by) ? "" : null; }
    return this.world.ask({ lift, by, do: "call", stop, way }) ? "" : null;
  }
  /** In the car: the button of a floor pressed, if the car has one; asked for all the same if it has none. */
  choose(lift: string, to: number, by: string): boolean { const l = this.of(lift); if (!l) return false; const press = l.presses.find((p) => p.stop < 0 && p.spec.id === `stop:${to}`); return press ? this.ask(press, by) : this.world.ask({ lift, by, do: "go", stop: to }); }
  private name(p: Press): string { const id = p.spec.id, s = p.lift.spec; return p.stop >= 0 ? (id.startsWith("pad:") ? `Key ${id.slice(4)}` : id === "call:up" ? "Call a lift to go up" : id === "call:down" ? "Call a lift to go down" : "Call the lift") : id.startsWith("stop:") ? `Go to ${s.stops[+id.slice(5)]!.name}` : id === "open" ? "Open the doors" : id === "close" ? "Close the doors" : id === "hold" ? "Hold the doors" : id === "key" ? "Turn the key" : "Ring the alarm"; }
  // One key presses what is looked at (mounts.ts): a lift never has hold of anybody.
  holds(): boolean { return false; }
  /** Below nought: a button looked at is what is meant, whatever else stands within reach. */ gap(p: Person): number { this.aim = this.pick(p); return this.aim ? -1 : Infinity; }
  key(p: Person): boolean { const b = this.pick(p); if (!b) return false; this.ask(b, `person:${p.who}`); return true; }
  /** Said for each button as it comes into view, so what was said of something else nearby does not stand. */
  tell(p: Person): void { const b = this.pick(p), name = b ? this.name(b) : ""; if (name === this.said) return; this.said = name; if (name) this.say(`E presses the button: ${name.charAt(0).toLowerCase()}${name.slice(1)} (Y on a controller).`); }
  words(p: Person): string { const b = this.pick(p); return b ? this.name(b) : "Press"; }
  act(): boolean { return false; } button(): boolean { return false; } leave(): void {}
  /** With nobody played: the camera itself is the one who presses, from about where its feet would be. */
  press(): boolean { const o = this.viewer.camera.position, feet = A.set(o.x, o.y - 1.55, o.z).clone(), b = this.looked(feet); if (b) { this.ask(b, "camera"); return true; } const h = this.handy(feet); if (!h) return false; h.go(); return true; }
  /** For a test or another kind of rider: ask as a button would. */ request(a: Ask): boolean { return this.world.ask(a); }
}
