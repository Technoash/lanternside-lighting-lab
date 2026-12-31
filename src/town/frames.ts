// Floors that move: a lift's car now, and a bus, a tram, a train or a deck the same way. A frame is a solid shape with a
// place in the world that changes; rays meet it where it is this tick, and whoever stands on it is taken along by exactly
// what it moved since the last one, turn and all, before they take a step of their own. So a body's place in its frame
// changes only by its own walking, however the frame goes and however long a tick is.
import * as THREE from "three";
import type { MeshBVH } from "three-mesh-bvh";

export interface FrameHit { distance: number; normal: THREE.Vector3; mat: string; frame: Frame }
export class Frame {
  /** Where it is in the world this tick, and where it was the tick before. */ readonly now = new THREE.Matrix4(); readonly was = new THREE.Matrix4(); /** The world, seen from it. */ readonly inv = new THREE.Matrix4();
  /** Against what carries it, or against the world: whoever moves it writes this, then Frames.step(). Turned and moved only, never stretched. */ readonly local = new THREE.Matrix4();
  /** All of it, in the world. */ readonly box = new THREE.Box3(); /** Rays pass it by while this is false. */ solid = true; /** How far from its floor feet may be and still be on it. */ hold = 0.2; private fresh = true; private readonly own = new THREE.Box3();
  constructor(readonly id: string, /** What of it is in the way, in its own metres. */ readonly shape: MeshBVH | null, readonly mat = "metal", /** A door leaf rides its car. */ readonly parent: Frame | null = null) { if (shape) shape.getBoundingBox(this.own); }
  /** Call once a tick, parents first. */
  settle(): void { if (this.fresh) { this.put(); this.was.copy(this.now); this.fresh = false; return; } this.was.copy(this.now); this.put(); }
  private put(): void { if (this.parent) this.now.multiplyMatrices(this.parent.now, this.local); else this.now.copy(this.local); this.inv.copy(this.now).invert(); if (this.shape) this.box.copy(this.own).applyMatrix4(this.now); }
  /** What it did since the last tick, as one move of the world: `now × was⁻¹`. Null if it stood still. */
  moved(out: THREE.Matrix4, /** Whom it takes: on a floor in parts, each part goes its own way (escalator.ts). */ _r?: Rider): THREE.Matrix4 | null { if (this.now.equals(this.was)) return null; return out.copy(this.was).invert().premultiply(this.now); }
  /** A place in the world, in its own metres. */ into(p: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 { return out.copy(p).applyMatrix4(this.inv); }
  /** How far round the upright it is turned. */ get yaw(): number { return Math.atan2(this.now.elements[8]!, this.now.elements[10]!); }
}
/** Something that can be carried: a walker's place, the point it is steered by, and which way it faces. */
export interface Carried { at: THREE.Vector3; goal?: THREE.Vector3; yaw: number; veer?(by: number): void }
/** Whose floor a body is on, and where on it: all another player needs to see them in the same place. */
export class Rider { frame: Frame | null = null; readonly place = new THREE.Vector3(); yaw = 0; }

export class Frames {
  readonly list: Frame[] = []; private readonly byId = new Map<string, Frame>();
  add(f: Frame): Frame { if (f.parent && !this.list.includes(f.parent)) throw new Error(`frame ${f.id}: its parent must be added first`); this.list.push(f); this.byId.set(f.id, f); return f; }
  get(id: string): Frame | undefined { return this.byId.get(id); }
  /** Once a tick, when everything that moves a frame has said where it is, and before anybody walks. */
  step(): void { for (const f of this.list) f.settle(); }
  private readonly ray = new THREE.Ray(); private readonly o = new THREE.Vector3(); private readonly d = new THREE.Vector3(); private readonly hit = new THREE.Vector3();
  /** The nearest of them along a ray. */
  cast(o: THREE.Vector3, d: THREE.Vector3, far: number): FrameHit | null {
    let best: FrameHit | null = null;
    for (const f of this.list) {
      if (!f.shape || !f.solid) continue; const b = f.box, e = (best ? best.distance : far) + 0.01; if (b.min.x - o.x > e || o.x - b.max.x > e || b.min.y - o.y > e || o.y - b.max.y > e || b.min.z - o.z > e || o.z - b.max.z > e) continue;
      this.ray.origin.copy(o); this.ray.direction.copy(d); if (!b.containsPoint(o) && (!this.ray.intersectBox(b, this.hit) || this.hit.distanceTo(o) > e)) continue;
      this.ray.origin.copy(this.o.copy(o).applyMatrix4(f.inv)); this.ray.direction.copy(this.d.copy(d).transformDirection(f.inv));
      const h = f.shape.raycastFirst(this.ray, THREE.DoubleSide); if (h && h.distance < far && (!best || h.distance < best.distance)) best = { distance: h.distance, normal: h.face!.normal.clone().transformDirection(f.now), mat: f.mat, frame: f };
    }
    return best;
  }
  private readonly nearest = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 };
  /** The nearest point of any of them within `r` of a place; `out` is written only if there is one. Gives back how far. */
  near(o: THREE.Vector3, r: number, out: THREE.Vector3): number | null {
    let far = r, met = false; for (const f of this.list) { if (!f.shape || !f.solid || f.box.distanceToPoint(o) > far) continue; const h = f.shape.closestPointToPoint(this.o.copy(o).applyMatrix4(f.inv), this.nearest, 0, far); if (h && h.distance < far) { far = h.distance; out.copy(h.point).applyMatrix4(f.now); met = true; } } return met ? far : null;
  }
  private readonly m = new THREE.Matrix4(); private static readonly DOWN = new THREE.Vector3(0, -1, 0); private readonly from = new THREE.Vector3();
  /** The frame whose floor is under somebody's feet, or null: within a hand of them, not a floor far below. */
  under(at: THREE.Vector3): Frame | null { const h = this.cast(this.from.set(at.x, at.y + 0.5, at.z), Frames.DOWN, 0.75); return h && h.normal.y > 0.6 && Math.abs(h.distance - 0.5) < h.frame.hold ? h.frame : null; }
  /** Before a body's own step: take it where its floor went. `also` is handed the same move, for feet that are planted and a camera that follows. True if it was moved. */
  carry(r: Rider, body: Carried, also?: (m: THREE.Matrix4, turn: number) => void): boolean {
    const m = r.frame && this.list.includes(r.frame) ? r.frame.moved(this.m, r) : null; if (!m) return false; const turn = Math.atan2(m.elements[8]!, m.elements[10]!);
    body.at.applyMatrix4(m); body.goal?.applyMatrix4(m); body.yaw += turn; body.veer?.(turn); also?.(m, turn); return true;
  }
  /** After a body's own step: which floor it is on now, and where on it. */
  stand(r: Rider, body: Carried): void { const f = (r.frame = this.under(body.at)); if (f) { f.into(body.at, r.place); r.yaw = body.yaw - f.yaw; } }
}
