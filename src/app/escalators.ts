// The escalators of a world: their steps drawn, seen by the rays and stood on, their stop buttons, their sound. What
// stands still of one (truss, glass, rails, plates, combs) is a shape of the town's like any other, with a plain form
// for afar. How one moves, and what that does to whoever is on it, is in town/escalator.ts.
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import type { Instance, Placed } from "../engine/rays/rayScene.js";
import { patchGbuffer, patchSurface } from "../engine/render/surface.js";
import type { Viewer } from "../engine/viewer.js";
import { type Belt, belt, beltAt, command, noseAt, railMark, standsWell, stepAt, Steps, stepsShown } from "../town/escalator.js";
import { Frame, type Frames, type Rider } from "../town/frames.js";
import { specOf } from "../town/materials.js";
import type { Person } from "../town/person.js";
import type { Mode, Town } from "../town/town.js";
import type { EscalatorSpec } from "../town/types.js";
import type { Mountable } from "./mounts.js";
import { past } from "./pace.js";

type Pair = Record<Mode, THREE.MeshStandardMaterial>;
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), M = new THREE.Matrix4();
/** Steps are drawn to here, and the marks on the rails to there. */ const SEEN = 90, MARKS = 14; /** How many steps the rays are told of, nearest first: they share a table with cars and people. */ const TRACED = 150;
/** From how far a button can be pressed, and how near the line of sight has to pass it. */ const ARM = 1.45, AIM = 0.09; /** Seconds of their speed somebody still goes once they stop asking. */ const STOPS = 0.35;

/** One thing to draw that moves: its meshes, and where it was a frame ago for the motion buffer. */
interface Copy { meshes: THREE.Mesh[]; prev: THREE.IUniform<THREE.Matrix4> }
/** As many copies of one small shape as are wanted this frame, each with a last place of its own. */
class Copies {
  private readonly all: Copy[] = []; private used = 0; private readonly parts: { geometry: THREE.BufferGeometry; mat: string; decal: boolean; maps: THREE.MeshStandardMaterial }[]; readonly placed: Placed | null;
  constructor(shape: { parts: { mat: string; decal: boolean; geometry: THREE.BufferGeometry }[]; placed: Placed | null }, private readonly viewer: Viewer, private readonly root: THREE.Group) { this.placed = shape.placed; this.parts = shape.parts.map((p) => ({ ...p, maps: this.make(p.mat, p.decal) })); }
  private make(mat: string, decal: boolean): THREE.MeshStandardMaterial { const s = specOf(mat), m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...s.colour), roughness: s.roughness, metalness: s.metalness }); patchSurface(m, { ...s, class: 0 }, null, this.viewer.surface); if (decal) { m.polygonOffset = true; m.polygonOffsetFactor = m.polygonOffsetUnits = -2; } return m; }
  begin(): void { this.used = 0; }
  put(now: THREE.Matrix4, was: THREE.Matrix4): void {
    let c = this.all[this.used++]; if (!c) { const prev = { value: new THREE.Matrix4() }; this.all.push((c = { prev, meshes: this.parts.map((p) => { const rays = this.make(p.mat, p.decal); patchGbuffer(rays, this.viewer.surface, prev); /* Told anew each time by its number, not by its place in this list. */ past.leave(prev); const pair: Pair = { rays, maps: p.maps }, m = new THREE.Mesh(p.geometry, pair[this.viewer.settings.mode]); m.userData.pair = pair; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = false; this.root.add(m); return m; }) })); }
    c.prev.value.copy(was); for (const m of c.meshes) { m.matrixWorld.copy(now); m.matrix.copy(now); m.visible = true; }
  }
  end(): void { for (let i = this.used; i < this.all.length; i++) for (const m of this.all[i]!.meshes) m.visible = false; }
}
/** The dash printed on a rail: along it, 3 cm; across, 2. */
function dash(): THREE.BufferGeometry { const g = new THREE.BufferGeometry(), x = 0.01, z = 0.015; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-x, 0, z, x, 0, z, x, 0, -z, -x, 0, -z]), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array([0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0, 0, 127, 0, 0]), 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(new Uint8Array(16).fill(178), 4, true)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere(); return g; }

/** A place on one of them: `turn` is how far it is tipped along the climb. */
const placeOn = (e: Escalator, x: number, y: number, s: number, to: THREE.Matrix4, c = 1, n = 0): THREE.Matrix4 => to.set(1, 0, 0, x, 0, c, n, y, 0, -n, c, -s, 0, 0, 0, 1).premultiply(e.stands);
class Escalator {
  readonly stands: THREE.Matrix4; readonly steps: Steps; belt: Belt; v = 0; readonly forms: Copies[]; /** Seconds until it starts again, once asked to. */ wait = 0; /** The way it goes when it goes. */ way: number; voice: Voice | null = null; /** How far it had gone at the last picture. */ pictured = 0;
  constructor(readonly spec: EscalatorSpec, town: Town, frames: Frames, copies: (name: string) => Copies) {
    this.stands = new THREE.Matrix4().makeRotationY(spec.yaw).setPosition(spec.at[0]!, spec.at[1]!, spec.at[2]!); this.belt = belt(spec.run, spec.way); this.way = spec.way || 1;
    this.forms = [spec.step.close, spec.step.near, spec.step.mid, spec.step.far].map(copies); const shape = town.shape(spec.solid); if (!shape) throw new Error(`escalator ${spec.id}: the world has no shape called ${spec.solid}`);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(shape.positions, 3)); g.setIndex(new THREE.BufferAttribute(shape.index, 1));
    frames.add(new Frame(`escalator:${spec.id}`, new MeshBVH(g))).local.copy(this.stands); this.steps = new Steps(`escalator:${spec.id}:steps`, spec.run, this.stands); frames.add(this.steps);
  }
  /** Metres from a place to the nearest of its line of steps, about. */
  far(p: THREE.Vector3): number { A.copy(p).sub(B.setFromMatrixPosition(this.stands)); const c = Math.cos(this.spec.yaw), n = Math.sin(this.spec.yaw), x = A.x * c - A.z * n, s = -(A.x * n + A.z * c), at = Math.min(this.spec.run.length, Math.max(0, s)); return Math.hypot(x, s - at, A.y - noseAt(this.spec.run, at).y); }
}

export class Escalators implements Mountable {
  /** Among what one key does it is a button to press, as a lift's is. */ readonly what = "lift"; readonly list: Escalator[] = []; readonly root = new THREE.Group(); /** Who has found their place. */ private readonly stood = new Set<Person>(); /** Something worth telling the player. */ say: (t: string) => void = () => {}; private said = "";
  /** Where sound goes, once there is somewhere. */ listen: () => BaseAudioContext | null = () => null; /** Seconds it has all been going. */ time = 0; private readonly shapes = new Map<string, Copies>(); private readonly marks: Copies; private seen: { placed: Placed; matrix: THREE.Matrix4; d: number }[] = []; private readonly spare: THREE.Matrix4[] = [];
  constructor(private readonly viewer: Viewer, town: Town, frames: Frames, specs: EscalatorSpec[]) {
    this.root.matrixAutoUpdate = false; const copies = (name: string): Copies => { let c = this.shapes.get(name); if (!c) { const shape = town.shape(name); if (!shape) throw new Error(`the world has no shape called ${name}`); this.shapes.set(name, (c = new Copies(shape, viewer, this.root))); } return c; };
    this.marks = new Copies({ parts: [{ mat: "paint", decal: true, geometry: dash() }], placed: null }, viewer, this.root); for (const s of specs) { try { this.list.push(new Escalator(s, town, frames, copies)); } catch (e) { console.error(e); } }
  }
  setMode(mode: Mode): void { this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.material = (o.userData.pair as Pair)[mode]; }); }
  /** Once a tick, before the frames settle and anybody walks. */
  step(dt: number): void { this.time += dt; for (const e of this.list) { if (e.wait > 0 && (e.wait -= dt) <= 0) this.tell_(e, e.way); const { dist, v } = beltAt(e.spec.run, e.belt, this.time); e.v = v; e.steps.go(dist); } }
  private tell_(e: Escalator, way: number): void { e.belt = command(e.spec.run, e.belt, this.time, way); }
  of(id: string): Escalator | undefined { return this.list.find((e) => e.spec.id === id); }
  /** Asked to go up (1), down (-1) or stop (0), by a button, a test or whoever keeps it. */
  ask(id: string, way: number): boolean { const e = this.of(id); if (!e) return false; e.wait = 0; if (way) e.way = way; this.tell_(e, way); return true; }
  /** Whoever stops walking on one goes on to where they stand well on a step, with neither toes nor hem in the next one's front. After what is asked of them is known, and before they walk. */
  settle(people: Person[], riders: Rider[]): void {
    people.forEach((p, k) => {
      const f = riders[k]?.frame, e = f ? this.list.find((e) => e.steps === f) : undefined, w = p.walker; if (!e || e.v === 0 || w.act || w.want.lengthSq() > 0.02) { this.stood.delete(p); return; } if (this.stood.has(p)) return;
      A.set(0, 0, -1).transformDirection(e.stands); const up = Math.sin(w.yaw) * A.x + Math.cos(w.yaw) * A.z, faces = Math.sign(up); if (Math.abs(up) < 0.7) { this.stood.add(p); return; }
      const own = w.vel.x * A.x + w.vel.z * A.z, s = -B.copy(w.goal).applyMatrix4(M.copy(e.stands).invert()).z; /* Where the body is going to be, which is a little ahead of where it is. */ if (standsWell(e.spec.run, e.steps.dist, s + own * STOPS, faces)) { if (Math.abs(own) < 0.05) this.stood.add(p); } else w.want.copy(A).setY(0).multiplyScalar(faces * 0.6);
    });
  }
  /** After the frames have settled: what is drawn, and what the rays are told of. */
  after(eye: THREE.Vector3): void {
    for (const c of this.shapes.values()) c.begin(); this.marks.begin(); let n = 0; const seen = (this.seen = []) as Escalators["seen"];
    for (const e of this.list) {
      if (past.fresh) e.pictured = e.steps.before; const far = e.far(eye); this.hear(e, far); if (far > SEEN) continue; const { run, step, rail } = e.spec, { dist } = e.steps, before = e.pictured;
      for (const s of stepsShown(run, dist)) {
        const now = (this.spare[n++] ??= new THREE.Matrix4()); placeOn(e, 0, s.y, s.s, now); const d = A.setFromMatrixPosition(now).distanceTo(eye), form = e.forms[d < step.swap[0]! ? 0 : d < step.swap[1]! ? 1 : d < step.swap[2]! ? 2 : 3]!;
        // Where this same step was, by its number; one that has just come out from under a comb was as far back as the others.
        const p = stepAt(run, before, s.k), was = Math.abs(p.s - s.s) < 1 ? placeOn(e, 0, p.y, p.s, M) : now; form.put(now, was); if (form.placed) seen.push({ placed: form.placed, matrix: now, d });
      }
      if (far < MARKS) for (const u of rail.marks) { const p = railMark(run, dist, u); if (!p) continue; const q = railMark(run, before, u) ?? p, h = rail.thick / 2 + 0.0008, on = (r: typeof p, x: number, to: THREE.Matrix4): THREE.Matrix4 => placeOn(e, x, r.y + r.c * h, r.s - r.n * h, to, r.c, r.n); for (const x of [rail.t, -rail.t]) this.marks.put(on(p, x, MARK), on(q, x, M)); }
    }
    for (const c of this.shapes.values()) c.end(); this.marks.end();
  }
  /** The steps, for the rays. */
  instances(): Instance[] { if (this.seen.length > TRACED) this.seen = this.seen.sort((a, b) => a.d - b.d).slice(0, TRACED); return this.seen.map((s) => ({ structure: s.placed, matrix: s.matrix })); }

  /** The stop button looked at from where somebody stands, if one is within their arm's reach. */
  private looked(from: THREE.Vector3): Escalator | null {
    const cam = this.viewer.camera, o = cam.position, d = cam.getWorldDirection(B); let best: Escalator | null = null, least = AIM;
    for (const e of this.list) for (const p of e.spec.stops) { A.set(p.at[0]!, p.at[1]!, p.at[2]!).applyMatrix4(e.stands); if (Math.hypot(A.x - from.x, A.z - from.z) > ARM || A.y < from.y - 0.5 || A.y > from.y + 1.5) continue; const t = C.copy(A).sub(o).dot(d); if (t < 0.1) continue; const off = C.addScaledVector(d, -t).length(); if (off < least) { least = off; best = e; } }
    return best;
  }
  private press_(e: Escalator): void { if (e.belt.to !== 0) this.tell_(e, 0); else if (e.v === 0 && e.wait <= 0) e.wait = START; e.voice?.click(); }
  holds(): boolean { return false; } gap(p: Person): number { return this.looked(p.at) ? -1 : Infinity; }
  key(p: Person): boolean { const e = this.looked(p.at); if (!e) return false; this.press_(e); return true; }
  words(p: Person): string { const e = this.looked(p.at); return !e ? "Press" : e.belt.to !== 0 ? "Stop the escalator" : "Start the escalator"; }
  tell(p: Person): void { const w = this.looked(p.at) ? this.words(p) : ""; if (w === this.said) return; this.said = w; if (w) this.say(`E presses the button: ${w.charAt(0).toLowerCase()}${w.slice(1)} (Y on a controller).`); }
  act(): boolean { return false; } button(): boolean { return false; } leave(): void {}

  private hear(e: Escalator, far: number): void { const ctx = this.listen(); if (!ctx || far > 26) { e.voice?.set(0, 0); return; } e.voice ??= new Voice(ctx, e.spec.sound); e.voice.set(Math.min(1, 2 / (1 + (far * far) / 6)), Math.abs(e.v) / e.spec.run.speed); }
}
const MARK = new THREE.Matrix4(); /** Asked to start, it gives whoever is on it time to take hold. */ const START = 2;

/** What one sounds like, made here: the hum of its motor and the wash of its chain, by how fast it goes, with the beat of its steps passing the comb. */
class Voice {
  private readonly out: GainNode; private readonly motor: OscillatorNode; private readonly beat: OscillatorNode; private readonly body: GainNode;
  constructor(private readonly ctx: BaseAudioContext, private readonly spec: EscalatorSpec["sound"]) {
    const gain = (v: number, to: AudioNode | AudioParam): GainNode => { const g = ctx.createGain(); g.gain.value = v; g.connect(to as AudioNode); return g; }, osc = (type: OscillatorType, hz: number, to: AudioNode): OscillatorNode => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(to); o.start(); return o; };
    this.out = gain(0, ctx.destination); this.body = gain(0, this.out); const low = ctx.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = spec.motor * 4; low.connect(gain(0.05, this.body)); this.motor = osc("sawtooth", spec.motor, low);
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); let s = 4711; for (let i = 0; i < d.length; i++) { s = (s * 48271) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; } const src = ctx.createBufferSource(); src.buffer = n; src.loop = true; const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = spec.step === "clack" ? 900 : 420; band.Q.value = 0.7; const wash = gain(0.05, this.body); src.connect(band).connect(wash); src.start();
    this.beat = osc("sine", spec.beat, gain(spec.step === "clack" ? 0.04 : 0.02, wash.gain));
  }
  /** How loud from here, and how fast it goes, 0 to 1. */
  set(vol: number, speed: number): void { const t = this.ctx.currentTime; this.out.gain.setTargetAtTime(vol, t, 0.1); this.body.gain.setTargetAtTime(Math.min(1, speed * 2), t, 0.15); this.motor.frequency.setTargetAtTime(this.spec.motor * (0.4 + 0.6 * speed), t, 0.1); this.beat.frequency.setTargetAtTime(this.spec.beat * speed, t, 0.1); }
  click(): void { const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "square"; o.frequency.value = 340; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06); o.connect(g).connect(this.out); o.start(t); o.stop(t + 0.08); }
}
