// The force's helicopter in the air: anybody's aircraft (craft/aircraft.ts) with a lamp that searches, a camera that looks
// where the lamp does, and the force's blue lamps. Looks only: it searches for nobody.
import * as THREE from "three";
import type { DynamicLight } from "../engine/lighting/lights.js";
import type { Viewer } from "../engine/viewer.js";
import { Aircraft } from "../craft/aircraft.js";
import { beamAt, headAt, LAMP } from "./force.js";
import { EYE_AT, LAMP_AT, TURNS } from "./heli.js";
import { Patrol } from "./patrol.js";
const P = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion();
interface Gimbal { name: string; at: THREE.Vector3; round: number; tip: number }
/** A searchlight for aircraft, by its makers' sheets: 1600 W, 30 million candela drawn in to 4 degrees across, and opened to 20 as whoever works it likes. Here it is kept as wide as a pool some 22 m across
 * wants. Half angles; its strength is in the lab's own measure, by which a street lamp of 26 gives about what a real one does (25 lux, 8 m under it). */
const NARROW = 0.035, WIDE = 0.175, POOL = 11, BRIGHT = 500000;
export class AirUnit extends Aircraft {
  /** The place the lamp and the camera look at, or nothing: then ahead and down. */ readonly target = new THREE.Vector3(); aimed = false; /** How far off that is, as the lamp's own focus has it: turning its glass takes a second. */ private away = 120; /** The lamp that searches, and the blue ones. */ search = false; blues = true;
  private readonly turning: Gimbal[] = [{ name: "lamp", at: new THREE.Vector3(...LAMP_AT), round: 0, tip: -0.7 }, { name: "eye", at: new THREE.Vector3(...EYE_AT), round: 0, tip: -0.5 }];
  constructor(viewer: Viewer) { super(viewer, "police"); }
  override pose(dt: number): void {
    const o = this.flight.body; Q.set(...o.q).invert(); const most = TURNS.quick * Math.max(0, dt), to = (from: number, want: number): number => from + Math.max(-most, Math.min(most, want - from));
    for (const g of this.turning) {
      // Toward the place, in the aircraft's own axes, so that it stays on it however the aircraft leans. With nothing to look at: ahead, and down.
      if (this.aimed) D.copy(this.target).sub(P.set(...o.at)).applyQuaternion(Q).sub(g.at); else D.set(0, -0.62, -1); const flat = Math.hypot(D.x, D.z), round = flat < 0.05 ? g.round : Math.atan2(-D.x, -D.z), tip = Math.atan2(D.y, flat);
      g.round = to(g.round, Math.max(-TURNS.round, Math.min(TURNS.round, round))); /* The lamp hangs at the left of the cabin: toward the right it stays low enough to shine under the belly, not into it. */ const up = g.name === "lamp" ? Math.min(TURNS.up, Math.max(-0.7, TURNS.up - 1.6 * Math.max(0, -Math.sin(g.round)))) : TURNS.up; g.tip = to(g.tip, Math.max(-TURNS.down, Math.min(up, tip))); this.turned.set(`${g.name}:round`, g.round); this.turned.set(`${g.name}:tip`, g.tip);
    }
    this.away += ((this.aimed ? this.target.distanceTo(P.set(...o.at)) : 120) - this.away) * Math.min(1, Math.max(0, dt) * 1.4); super.pose(dt); const set = (k: "bluelamp" | "clearlamp" | "flash" | "beacon", c: readonly number[], p: number): void => { for (const m of this.lamps.get(k) ?? []) m.emissive.setRGB(c[0]! * p, c[1]! * p, c[2]! * p); };
    // By the clock all the force's lamps go by, so that more of them never flash more often; and standing still for whoever asked for that.
    const beam = beamAt(Patrol.clock, Patrol.steady), up = !this.flight.over; set("bluelamp", LAMP.blue, this.blues && up ? (Patrol.steady ? 6 : 15.5 * headAt(0, beam)) : 0); set("clearlamp", LAMP.white, this.search && up ? 15.5 : 0); if (Patrol.steady) { set("flash", [1, 0.98, 1], up ? 3 : 0); set("beacon", [1, 0.04, 0.02], up ? 4 : 0); }
  }
  override get shining(): boolean { return this.search; }
  override beams(): DynamicLight[] {
    const all = super.beams(); if (!this.search || this.flight.over) return all; const g = this.turning[0]!; Q.setFromRotationMatrix(this.root.matrixWorld); const way = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(g.tip, g.round, 0, "YXZ"));
    const at = g.at.clone().addScaledVector(way, 0.32).applyMatrix4(this.root.matrixWorld), direction = way.applyQuaternion(Q).normalize(), wide = Math.min(WIDE, Math.max(NARROW, POOL / Math.max(1, this.away))); return [{ position: at, direction, colour: new THREE.Color(...LAMP.white), power: BRIGHT * (NARROW / wide) ** 2, cone: Math.cos(wide), reach: 700 }, ...all].slice(0, 2);
  }
}
