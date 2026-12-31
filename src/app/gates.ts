// The gates of a world (booms, shutters) and the intercoms at its street doors. How a gate moves is in town/gate.ts, how a call
// goes in town/calls.ts. A gate rises for a car that comes to it and goes down behind it, never on a car or on anybody. A
// button at a street door rings a flat; somebody upstairs answers, the latch buzzes, and for some seconds the door gives.
import * as THREE from "three";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import type { Viewer } from "../engine/viewer.js";
import { type CallSpec, type CallState, hush, type Press, talk } from "../town/calls.js";
import { Frame, type Frames } from "../town/frames.js";
import { begin, type GateBody, type GateCar, type GateSpec, type GateState, pose, step, wanted } from "../town/gate.js";
import type { Person } from "../town/person.js";
import type { Block, Mode, Town } from "../town/town.js";
import { boxed, type Doors, type Pencil, pencil, Voice } from "./doors.js";
import type { Mountable } from "./mounts.js";

const A = new THREE.Vector3(), B = new THREE.Vector3(), M = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
/** From how far off a gate looks at cars, and to where its leaves are told to the rays. */ const NEAR = 16, TRACED = 60;
/** How far a finger reaches from the middle of somebody, how far beside a button one may look, and how long whoever is upstairs takes to answer. */ const ARM = 1.1, BESIDE = 0.3, ANSWERS = 2.4;

interface Leaf { name: string; frame: Frame; meshes: THREE.Mesh[]; panes: THREE.Mesh[]; prev: THREE.IUniform<THREE.Matrix4>; placed: Placed | null; hidden: boolean }
class Gate {
  readonly stands: THREE.Matrix4; readonly back: THREE.Matrix4; readonly yaw: number; readonly mid: THREE.Vector3; readonly leaves: Leaf[] = []; state: GateState; voice: Voice | null = null; private put = -1;
  constructor(readonly spec: GateSpec, town: Town, frames: Frames, mesh: Pencil) {
    const [x, y, z, yaw] = spec.at as [number, number, number, number]; this.stands = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z); this.back = this.stands.clone().invert(); this.yaw = yaw; this.mid = new THREE.Vector3(x, y, z); this.state = begin(spec.spec);
    for (const { proto, name } of spec.leaves) { const shape = town.shape(proto), box = spec.spec.leaves.find((l) => l.name === name)?.box; if (!shape || !box) throw new Error(`gate ${spec.id}: the world has no shape called ${proto}`); const prev = { value: new THREE.Matrix4() }, meshes = shape.parts.map((p) => mesh(p.geometry, p.mat, p.decal, prev)); this.leaves.push({ name, frame: frames.add(new Frame(`gate:${spec.id}:${name}`, boxed(box.lo, box.hi))), meshes: meshes.filter((m) => m.userData.pair), panes: meshes.filter((m) => !m.userData.pair), prev, placed: shape.placed, hidden: false }); }
    this.pose();
  }
  pose(): void { if (this.put === this.state.open) return; this.put = this.state.open; for (const p of pose(this.spec.spec, this.state.open)) { const l = this.leaves.find((q) => q.name === p.name); if (!l) continue; const [ax, ay, az] = p.about as [number, number, number], [mx, my, mz] = p.move as [number, number, number]; if (p.roll) l.frame.local.makeRotationAxis(Z, p.roll); else l.frame.local.makeRotationAxis(Y, p.yaw); l.frame.local.setPosition(ax + mx, ay + my, az + mz).multiply(M.makeTranslation(-ax, -ay, -az)).premultiply(this.stands); l.hidden = p.hide; l.frame.solid = !p.hide; } }
}
/** A car as a gate sees it: where the middle of its boxes is, how it is turned, and what of it is over the gate's own ground. */
function seen(g: Gate, c: Block): GateCar { const [lo, hi] = c.boxes[0]!, m = (lo[2]! + hi[2]!) / 2, top = Math.max(...c.boxes.map((b) => b[1][1]!)); A.set(c.root.position.x + m * Math.sin(c.heading), c.root.position.y, c.root.position.z + m * Math.cos(c.heading)).applyMatrix4(g.back); return { x: A.x, z: A.z, yaw: c.heading - g.yaw, long: hi[2]! - lo[2]!, wide: hi[0]! - lo[0]!, h: top + A.y + 0.05, speed: c.speed }; }

/** An intercom: its buttons in the world, the call, and the latch it draws. */
interface Call { spec: CallSpec; state: CallState; presses: { id: string; at: THREE.Vector3; n: THREE.Vector3; inside: boolean; flat: string }[]; at: THREE.Vector3; asked: { out: string | null; in: string | null }; since: number }

export class Gates implements Mountable {
  readonly what = "lift"; readonly list: Gate[] = []; readonly calls: Call[] = []; readonly root = new THREE.Group(); readonly glass = new THREE.Group(); listen: () => BaseAudioContext | null = () => null; say: (t: string) => void = () => {}; private said = ""; private bell: Bell | null = null;
  constructor(private readonly viewer: Viewer, town: Town, frames: Frames, specs: readonly GateSpec[], calls: readonly CallSpec[], private readonly doors: Doors | null) {
    this.root.matrixAutoUpdate = this.glass.matrixAutoUpdate = false; const mesh = pencil(viewer, this.root, this.glass); for (const s of specs) { try { this.list.push(new Gate(s, town, frames, mesh)); } catch (e) { console.error(e); } }
    for (const spec of calls) {
      const door = doors?.of(spec.door); if (!door) { console.error(new Error(`intercom ${spec.id}: there is no door ${spec.door}`)); continue; } /* Such a door shuts by itself, and is latched until somebody lets you in. */ door.latch = true; if (door.spec.spec.type === "hinged") door.spec.spec.closer = true;
      const hung = (at: number[], list: Press[], inside: boolean, flat: string): Call["presses"] => { const m = new THREE.Matrix4().makeRotationY(at[3]!).setPosition(at[0]!, at[1]!, at[2]!); return list.map((p) => ({ id: p.id, at: new THREE.Vector3(...(p.at as [number, number, number])).applyMatrix4(m), n: new THREE.Vector3(...(p.n as [number, number, number])).transformDirection(m), inside, flat: p.id.startsWith("flat:") ? p.id.slice(5) : flat })); };
      this.calls.push({ spec, state: hush(), presses: [...hung(spec.panel.at, spec.panel.presses.filter((p) => p.id.startsWith("flat:")), false, ""), ...spec.sets.flatMap((s) => hung(s.at, s.presses.filter((p) => p.id === "unlock"), true, s.flat))], at: new THREE.Vector3(...(spec.panel.at as [number, number, number])), asked: { out: null, in: null }, since: 0 });
    }
  }
  setMode(mode: Mode): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = (o.userData.pair as Record<Mode, THREE.Material>)[mode]; }); }
  of(id: string): Gate | undefined { return this.list.find((g) => g.spec.id === id); }

  /** Once a tick, before the frames settle and before the doors, whose latches it draws. */
  step(dt: number, people: readonly { at: THREE.Vector3; r: number }[], cars: readonly Block[]): void {
    if (dt <= 0) return; for (const g of this.list) {
      const at = cars.filter((c) => c.root.visible && c.root.position.distanceToSquared(g.mid) < NEAR * NEAR && Math.abs(c.root.position.y - g.mid.y) < 1.6).map((c) => seen(g, c)), ask = wanted(g.spec.spec, at, g.spec.from); if (!ask && g.state.phase === "shut") continue;
      const bodies: GateBody[] = people.filter((p) => Math.abs(p.at.y - g.mid.y) < 1.6 && p.at.distanceToSquared(g.mid) < NEAR * NEAR).map((p) => { A.copy(p.at).applyMatrix4(g.back); return { x: A.x, z: A.z, r: p.r, h: 1.85 + A.y }; }), was = g.state;
      for (let left = dt; left > 1e-6; left -= 1 / 60) g.state = step(g.spec.spec, g.state, { ask, bodies, cars: at }, Math.min(left, 1 / 60)); g.pose(); this.hear(g, was);
    }
    for (const c of this.calls) {
      const was = c.state; c.since = was.phase === "ringing" && was.flat !== null ? c.since + dt : 0; if (c.since > ANSWERS) c.asked.in = "unlock"; c.state = talk(was, { ...c.asked, flats: c.spec.flats }, dt); c.asked.out = c.asked.in = null; const door = this.doors!.of(c.spec.door)!; door.latch = c.state.phase !== "open";
      const ctx = this.listen(), far = c.at.distanceTo(this.viewer.camera.position), loud = far > 25 ? 0 : 1 / (1 + (far * far) / 6); if (!ctx) continue; if (c.state.phase !== "idle" || was.phase !== "idle") (this.bell ??= new Bell(ctx)).run(c.state.phase === "ringing" ? loud : 0, this.buzzes(c) ? loud : 0);
    }
  }
  /** The latch is drawn, and nobody has pushed the door yet. */ buzzes(c: Call): boolean { return c.state.phase === "open" && this.doors!.of(c.spec.door)!.state.open < 0.1; }

  after(first = false): void {
    for (const g of this.list) for (const l of g.leaves) { const e = l.frame.now; if (l.meshes[0]) l.prev.value.copy(first ? e : l.meshes[0].matrixWorld); for (const m of [...l.meshes, ...l.panes]) { m.matrixWorld.copy(e); m.matrix.copy(e); m.visible = !l.hidden; } }
  }
  instances(eye: THREE.Vector3): Instance[] { return this.list.filter((g) => g.mid.distanceTo(eye) < TRACED).flatMap((g) => g.leaves.flatMap((l) => (l.placed && !l.hidden ? [{ structure: l.placed, matrix: l.frame.now }] : []))); }

  /** The button looked at from where somebody stands: the one the middle of the picture passes nearest. */
  private looked(feet: THREE.Vector3): { call: Call; press: Call["presses"][number] } | null {
    const cam = this.viewer.camera, way = cam.getWorldDirection(B); let best: ReturnType<Gates["looked"]> = null, least = BESIDE;
    for (const call of this.calls) for (const press of call.presses) { const { at, n } = press; if (Math.hypot(at.x - feet.x, at.z - feet.z) > ARM || at.y < feet.y + 0.3 || at.y > feet.y + 2.1 || n.x * (feet.x - at.x) + n.z * (feet.z - at.z) < 0.05) continue; const t = A.copy(at).sub(cam.position).dot(way); if (t < 0.1) continue; const off = A.addScaledVector(way, -t).length(); if (off < least) { least = off; best = { call, press }; } } return best;
  }
  private push(feet: THREE.Vector3): boolean { const b = this.looked(feet); if (!b) return false; const { call, press } = b; if (press.inside) { if (call.state.flat === press.flat) call.asked.in = "unlock"; } else if (call.state.phase === "idle") call.asked.out = press.id; return true; }
  private name(feet: THREE.Vector3): string | null { const b = this.looked(feet); return b && (b.press.inside ? (b.call.state.flat === b.press.flat ? "Let them in" : "Nobody is at the door") : b.call.state.phase === "open" ? "The door is open" : b.call.state.phase === "idle" ? `Ring flat ${b.press.flat}` : `Ringing flat ${b.call.state.flat}`); }
  /** E, for the walking camera whose feet are here; and what it would do. */ press(feet: THREE.Vector3): boolean { return this.push(feet); } hint(feet: THREE.Vector3): string | null { return this.name(feet); }
  holds(): boolean { return false; } gap(p: Person): number { return this.calls.length && this.looked(p.at) ? -1 : Infinity; } key(p: Person): boolean { return this.push(p.at); } words(p: Person): string { return this.name(p.at) ?? "Press"; }
  tell(p: { at: THREE.Vector3 }): void { const w = this.name(p.at) ?? ""; if (w === this.said) return; this.said = w; if (w.startsWith("Ring flat")) this.say(`E rings ${w.slice(5)}.`); else if (w === "The door is open") this.say("The door buzzes: push it."); }
  act(): boolean { return false; } button(): boolean { return false; } leave(): void {}

  private hear(g: Gate, was: GateState): void { const ctx = this.listen(), far = g.mid.distanceTo(this.viewer.camera.position); if (!ctx || far > 30) { g.voice?.run(0, 0); return; } g.voice ??= new Voice(ctx); const loud = Math.min(1, 2 / (1 + (far * far) / 9)); g.voice.run(loud * (g.leaves.length > 4 ? 1 : 0.35), Math.abs(g.state.v) * 2); if (was.open > 0 && g.state.open <= 0) g.voice.knock(loud, 0.6); }
}
/** Two notes in turn from the loudspeaker while it rings, and the rattle of the latch when it is drawn. */
class Bell {
  private readonly ring: GainNode; private readonly buzz: GainNode;
  constructor(private readonly ctx: BaseAudioContext) {
    const gain = (): GainNode => { const g = ctx.createGain(); g.gain.value = 0; g.connect(ctx.destination); return g; }, tone = (type: OscillatorType, hz: number, into: AudioNode): OscillatorNode => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(into); o.start(); return o; }; this.ring = gain(); this.buzz = gain();
    const note = tone("sine", 620, this.ring), depth = ctx.createGain(); depth.gain.value = 90; tone("square", 1.6, depth); depth.connect(note.frequency); const dull = ctx.createBiquadFilter(); dull.type = "lowpass"; dull.frequency.value = 900; dull.connect(this.buzz); tone("sawtooth", 100, dull); tone("square", 50.7, dull);
  }
  run(ring: number, buzz: number): void { const t = this.ctx.currentTime; this.ring.gain.setTargetAtTime(ring * 0.05, t, 0.03); this.buzz.gain.setTargetAtTime(buzz * 0.09, t, 0.015); }
}
