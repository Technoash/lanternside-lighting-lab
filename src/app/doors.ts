// The doors of a world: their leaves drawn, seen by the rays and met by bodies where they stand. How one moves is in
// town/door.ts. What stands still of one (frame, header, fixed panes, sill) is a shape of the town's like any other.
// A sliding door opens to whoever comes near. A hinged one opens to whoever walks against it from the side it opens away
// from, and to the key from either side; whoever pulls it toward themselves is walked back by it. No leaf goes through anybody.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { begin, type DoorBody, type DoorSpec, type DoorState, pose, step, swingsTo } from "../town/door.js";
import { Frame, type Frames } from "../town/frames.js";
import { isClearGlass, specOf } from "../town/materials.js";
import type { Person } from "../town/person.js";
import type { Mode, Town } from "../town/town.js";
import type { Mountable } from "./mounts.js";

type Pair = Record<Mode, THREE.MeshStandardMaterial>;
const A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4(), AXIS = new THREE.Vector3(0, 1, 0);
/** From how far off a door is worked out at all; to where its leaves are told to the rays, and how many at most: they share a table with cars and people. */ const NEAR = 9, TRACED = 70, MOST = 40;
/** How near a body a leaf comes. The town keeps a walker 0.28 from what is solid (town.ts, `apart`): more than that and a leaf stops at them; less and it walks them back, which only the one who pulls it allows. */ const STOPS = 0.3, YIELDS = 0.24;
/** How high the walking camera's eye is above its feet (controls.ts). */ const EYE = 1.66;
/** How far a hand reaches, and how long it stays on the door, seconds. */ const ARM = 1.35, HELD = 1.6;

/** Somebody a door has to do with: one of the people, or the camera that walks with nobody seen. */
export interface Walks { readonly at: THREE.Vector3; readonly walker: { readonly want: THREE.Vector3; readonly goal: THREE.Vector3; readonly act: unknown } }
/** Leaves to draw, for the rays and for the maps; clear glass goes with the town's. */
export type Pencil = (g: THREE.BufferGeometry, mat: string, decal: boolean, prev: THREE.IUniform<THREE.Matrix4>) => THREE.Mesh;
export function pencil(viewer: Viewer, root: THREE.Group, glass: THREE.Group): Pencil {
  const maps = new Map<string, THREE.MeshStandardMaterial>(), make = (mat: string, decal: boolean): THREE.MeshStandardMaterial => { const s = specOf(mat), m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0 }, null, viewer.surface); if (decal) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; } return m; };
  return (g, mat, decal, prev) => {
    if (isClearGlass(mat)) { const m = new THREE.Mesh(g, viewer.glassMaterial); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; glass.add(m); return m; }
    const key = `${mat}|${decal}`, rays = make(mat, decal); patchGbuffer(rays, viewer.surface, prev); let plain = maps.get(key); if (!plain) maps.set(key, (plain = make(mat, decal))); const pair: Pair = { rays, maps: plain }, m = new THREE.Mesh(g, pair[viewer.settings.mode]); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; root.add(m); return m;
  };
}
/** The middle of a box and its size, for rays and hands to meet. */
export const boxed = (lo: readonly number[], hi: readonly number[]): MeshBVH => new MeshBVH(new THREE.BoxGeometry(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!).translate((hi[0]! + lo[0]!) / 2, (hi[1]! + lo[1]!) / 2, (hi[2]! + lo[2]!) / 2));
interface Leaf { name: string; frame: Frame; meshes: THREE.Mesh[]; panes: THREE.Mesh[]; prev: THREE.IUniform<THREE.Matrix4>; placed: Placed | null }
class Door {
  readonly stands: THREE.Matrix4; readonly back: THREE.Matrix4; readonly leaves: Leaf[] = []; readonly mid: THREE.Vector3; readonly side: number; state: DoorState; voice: Voice | null = null; private put = -1;
  /** A hand on it: which way it wants it, for how much longer, and whose it is. */ hand: { way: number; left: number; who: Walks | null } | null = null; /** Shut to everybody. */ lock = false; /** Latched: from outside nobody opens it, from inside anybody does. */ latch = false;
  /** Is it shut to somebody standing there? */ bars(p: THREE.Vector3): boolean { return this.lock || (this.latch && this.state.open <= 0 && this.into(p).z * this.side < 0); }
  constructor(readonly spec: DoorSpec, town: Town, frames: Frames, mesh: Pencil) {
    const [x, y, z, yaw] = spec.at as [number, number, number, number]; this.stands = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z); this.back = this.stands.clone().invert(); this.mid = new THREE.Vector3(x, y, z); this.state = begin(spec.spec); this.side = spec.spec.type === "hinged" ? swingsTo(spec.spec.leaves[0]!) : 0;
    for (const { proto, name } of spec.leaves) {
      const shape = town.shape(proto); if (!shape) throw new Error(`door ${spec.id}: the world has no shape called ${proto}`); const box = spec.spec.leaves.find((l) => l.name === name)?.box; let bvh: MeshBVH | null = null;
      // What is in the way of a leaf is its box, as its motion has it; an arm is in nobody's.
      if (box) bvh = boxed(box.lo, box.hi);
      const prev = { value: new THREE.Matrix4() }, meshes = shape.parts.map((p) => mesh(p.geometry, p.mat, p.decal, prev)); this.leaves.push({ name, frame: frames.add(new Frame(`door:${spec.id}:${name}`, bvh, shape.parts.some((p) => isClearGlass(p.mat)) ? "metal" : "wood")), meshes: meshes.filter((m) => m.userData.pair), panes: meshes.filter((m) => !m.userData.pair), prev, placed: shape.placed });
    }
    this.pose();
  }
  /** Its frames where its state has them. */
  pose(): void { if (this.put === this.state.open) return; this.put = this.state.open; for (const p of pose(this.spec.spec, this.state.open)) { const l = this.leaves.find((q) => q.name === p.name); if (!l) continue; const [ax, ay, az] = p.about as [number, number, number], [mx, my, mz] = p.move as [number, number, number]; l.frame.local.makeRotationAxis(AXIS, p.yaw).setPosition(ax + mx, ay + my, az + mz).multiply(M.makeTranslation(-ax, -ay, -az)).premultiply(this.stands); } }
  into(p: THREE.Vector3, to = A): THREE.Vector3 { return to.copy(p).applyMatrix4(this.back); }
  /** Nothing left to do until somebody comes. */
  get rests(): boolean { const s = this.state; return !this.hand && s.v === 0 && (s.phase === "shut" || (this.spec.spec.type === "hinged" && !this.spec.spec.closer)); }
}
/** Anybody afoot, as the town has them. */ interface Afoot { at: THREE.Vector3; r: number; who?: unknown }

export class Doors implements Mountable {
  /** Among what one key does it is a thing to press, as a lift's button is. */ readonly what = "lift"; readonly list: Door[] = []; readonly root = new THREE.Group(); /** Its clear glass, drawn with the town's. */ readonly glass = new THREE.Group(); /** Where sound goes, once there is somewhere. */ listen: () => BaseAudioContext | null = () => null; /** Something worth telling the player. */ say: (t: string) => void = () => {}; private said = "";
  constructor(private readonly viewer: Viewer, private readonly town: Town, frames: Frames, specs: DoorSpec[]) {
    this.root.matrixAutoUpdate = this.glass.matrixAutoUpdate = false; const mesh = pencil(viewer, this.root, this.glass);
    for (const s of specs) { try { this.list.push(new Door(s, town, frames, mesh)); } catch (e) { console.error(e); } }
  }
  setMode(mode: Mode): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = (o.userData.pair as Pair)[mode]; }); }
  /** Somebody of the crowd at the door there: a leaf is held open for them. How far open it is; null where there is no door, 0 where it stays shut to them. */ held(at: THREE.Vector3): number | null { const d = this.list.find((q) => Math.abs(q.mid.x - at.x) < 0.6 && Math.abs(q.mid.z - at.z) < 0.6 && Math.abs(q.mid.y - at.y) < 1); if (!d) return null; if (d.side && !d.lock && !d.latch && !d.hand) d.hand = { way: 1, left: 0.4, who: null }; return d.state.open; }
  of(id: string): Door | undefined { return this.list.find((d) => d.spec.id === id); }

  /** Once a tick, before the frames settle and anybody walks. */
  step(dt: number, people: readonly Person[], bodies: readonly Afoot[]): void {
    if (dt <= 0) return; for (const d of this.list) {
      const close: DoorBody[] = []; let push = 0; for (const b of bodies) { if (Math.abs(b.at.y - d.mid.y) > 1.9 || b.at.distanceToSquared(d.mid) > NEAR * NEAR) continue; d.into(b.at); close.push({ x: A.x, z: A.z, r: d.hand && d.hand.way > 0 && b.who === d.hand.who ? YIELDS : Math.max(STOPS, b.r) }); }
      if (d.hand && ((d.hand.left -= dt) <= 0 || (d.hand.way > 0 ? d.state.open >= 1 : d.state.open <= 0))) d.hand = null;
      if (d.hand && d.hand.way > 0) this.gives(d, d.hand.who, dt); if (d.side) for (const p of people) push = Math.max(push, this.leans(d, p)); if (d.side && this.eye) push = Math.max(push, this.leans(d, this.me)); if (d.hand) push = d.hand.way; if (d.rests && !push && (d.side || !close.length)) continue;
      const was = d.state; for (let left = dt; left > 1e-6; left -= 1 / 60) d.state = step(d.spec.spec, d.state, { bodies: close, push, lock: d.lock }, Math.min(left, 1 / 60)); d.pose(); this.hear(d, was);
    }
    /* Walked back by a leaf it pulls, as a person is. */ if (this.eye) this.eye.add(this.me.walker.goal);
  }
  /** The camera on foot with nobody seen, or null: to a door it is somebody like any other. `want`: where it walks. */ walks(eye: THREE.Vector3 | null, want: THREE.Vector3): void { this.eye = eye; if (!eye) { this.said = ""; return; } this.me.at.copy(eye).y -= EYE; this.me.walker.want.copy(want); this.me.walker.goal.set(0, 0, 0); }
  private eye: THREE.Vector3 | null = null; readonly me = { at: new THREE.Vector3(), walker: { want: new THREE.Vector3(), goal: new THREE.Vector3(), act: null } } satisfies Walks;
  /** Everybody afoot, and the walking camera with them. */ about(bodies: readonly Afoot[]): readonly Afoot[] { return this.eye ? [...bodies, { at: this.me.at, r: STOPS, who: this.me }] : bodies; }
  /** E, for the walking camera. */ press(): boolean { return this.eye !== null && this.pull(this.me); } hint(): string | null { return this.eye && this.looked(this.me) ? this.words(this.me) : null; }
  /** Somebody walks against a leaf from the side it opens away from: how hard. */
  private leans(d: Door, p: Walks): number { const w = p.walker.want; if (d.bars(p.at) || w.lengthSq() < 0.1 || p.walker.act || Math.abs(p.at.y - d.mid.y) > 0.6 || p.at.distanceToSquared(d.mid) > 4) return 0; d.into(p.at); const m = d.spec.spec, go = B.copy(w).transformDirection(d.back).z * d.side; return Math.abs(A.x) < m.clear / 2 + 0.05 && A.z * d.side < 0.35 && A.z * d.side > -0.62 && go > 0.5 ? 1 : 0; }

  /** Whoever pulls a leaf toward themselves steps back from it as it comes, as far as there is room. */
  private gives(d: Door, p: Walks | null, dt: number): void { if (!p || d.into(p.at).z * d.side < 0 || p.walker.act) return; const l = d.leaves.map((q) => ({ q, far: this.off(q, p) })).sort((a, b) => a.far - b.far)[0]!; if (l.far > 0.44) return; B.copy(p.at).sub(HIT.point.applyMatrix4(l.q.frame.now)).setY(0); /* Out of the doorway, and round the leaf's edge rather than into the wall it swings to. */ B.normalize().addScaledVector(A.set(0, 0, d.side).transformDirection(d.stands), 1.2).normalize(); const go = 1.25 * dt, clear = this.town.wall(A.copy(p.at).setY(p.at.y + 1.05), B, 0.3 + go); if (clear !== null && clear < 0.3 + go) return; p.walker.goal.addScaledVector(B, go); }
  /** How far somebody is from a leaf, on the level; the place on it, in its own metres, is left in HIT. */
  private off(l: Leaf, p: Walks): number { if (!l.frame.shape) return Infinity; l.frame.shape.closestPointToPoint(A.copy(p.at).setY(p.at.y + 1.05).applyMatrix4(l.frame.inv), HIT); const q = A.copy(HIT.point).applyMatrix4(l.frame.now); return Math.hypot(q.x - p.at.x, q.z - p.at.z); }

  /** After the frames have settled: what is drawn goes where they are. */
  after(first = false): void { if (this.eye) this.tell(this.me); for (const d of this.list) for (const l of d.leaves) { const e = l.frame.now; if (l.meshes[0]) l.prev.value.copy(first ? e : l.meshes[0].matrixWorld); for (const m of l.meshes) { m.matrixWorld.copy(e); m.matrix.copy(e); } for (const m of l.panes) { m.matrixWorld.copy(e); m.matrix.copy(e); } } }
  /** The leaves, for the rays. */
  instances(eye: THREE.Vector3): Instance[] { const seen = this.list.map((d) => ({ d, far: d.mid.distanceTo(eye) })).filter((x) => x.far < TRACED).sort((a, b) => a.far - b.far); return seen.flatMap(({ d }) => d.leaves.flatMap((l) => (l.placed ? [{ structure: l.placed, matrix: l.frame.now }] : []))).slice(0, MOST); }

  /** The hinged door in front of somebody, within their arm's reach and looked at. */
  private looked(p: Walks): Door | null {
    const way = this.viewer.camera.getWorldDirection(B), flat = Math.hypot(way.x, way.z) || 1; let best: Door | null = null, least = ARM;
    for (const d of this.list) { if (!d.side || d.lock || p.at.distanceToSquared(d.mid) > 9 || Math.abs(p.at.y - d.mid.y) > 1) continue; for (const l of d.leaves) { const far = this.off(l, p); if (far === Infinity) continue; const q = A.copy(HIT.point).applyMatrix4(l.frame.now).sub(p.at); if (far < least && (far < 0.35 || (q.x * way.x + q.z * way.z) / (far * flat) > 0.4)) { least = far; best = d; } } }
    return best;
  }
  private way(d: Door): number { return d.hand ? -d.hand.way : d.state.open > 0.5 ? -1 : 1; }
  holds(): boolean { return false; } gap(p: Person): number { return this.looked(p) ? -0.5 : Infinity; }
  key(p: Person): boolean { return this.pull(p); }
  private pull(p: Walks): boolean { const d = this.looked(p); if (!d) return false; if (!d.bars(p.at)) d.hand = { way: this.way(d), left: HELD, who: p }; return true; }
  words(p: Walks): string { const d = this.looked(p); return !d || d.bars(p.at) ? (d ? "Locked" : "Open the door") : this.way(d) < 0 ? "Close the door" : "Open the door"; }
  tell(p: Walks): void { const w = this.looked(p) ? this.words(p) : ""; if (w === this.said) return; this.said = w; if (w) this.say(w === "Locked" ? "The door is locked: ring somebody who lives here." : `E ${w === "Open the door" ? "opens" : "closes"} the door (Y on a controller).`); }
  act(): boolean { return false; } button(): boolean { return false; } leave(): void {}

  private hear(d: Door, was: DoorState): void { const ctx = this.listen(), far = d.mid.distanceTo(this.viewer.camera.position); if (!ctx || far > 22) { d.voice?.run(0, 0); return; } d.voice ??= new Voice(ctx); const loud = Math.min(1, 2 / (1 + (far * far) / 5)); if (!d.side) d.voice.run(loud, Math.abs(d.state.v)); if (was.open > 0 && d.state.open <= 0) d.voice.knock(loud, d.side ? 1 : 0.35); else if (d.side && was.open <= 0 && d.state.open > 0) d.voice.knock(loud * 0.5, 0.4); }
}
const HIT = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };

/** What one sounds like, made here: the wash of a leaf on its track, and the knock of one that meets its frame. */
export class Voice {
  private readonly out: GainNode; private readonly noise: AudioBuffer;
  constructor(private readonly ctx: BaseAudioContext) { const n = (this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)), d = n.getChannelData(0); let s = 1931; for (let i = 0; i < d.length; i++) { s = (s * 48271) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } const src = ctx.createBufferSource(), low = ctx.createBiquadFilter(); src.buffer = n; src.loop = true; low.type = "bandpass"; low.frequency.value = 310; low.Q.value = 0.8; this.out = ctx.createGain(); this.out.gain.value = 0; src.connect(low).connect(this.out).connect(ctx.destination); src.start(); }
  run(loud: number, speed: number): void { this.out.gain.setTargetAtTime(loud * Math.min(1, speed / 0.7) * 0.11, this.ctx.currentTime, 0.08); }
  knock(loud: number, weight: number): void { const { ctx } = this, t = ctx.currentTime, src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(); src.buffer = this.noise; low.type = "lowpass"; low.frequency.value = 300 + 500 * (1 - weight); g.gain.setValueAtTime(0.5 * loud * weight, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05 + 0.09 * weight); src.connect(low).connect(g).connect(ctx.destination); src.start(t); src.stop(t + 0.16); }
}
