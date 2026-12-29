// Who treads where: the two people's soles as each comes down, and the wheels of the car and the bicycles as they roll.
// Animals call v.tracks.tread themselves, once a foot.
import * as THREE from "three";
import type { Person } from "../town/person.js";
import type { Sea } from "../town/sea.js";
import { footOf, type Foot } from "../town/surfaces.js";
import type { Town } from "../town/town.js";
import type { Print, Tracks } from "../town/tracks.js";
export interface Rolling { /** Whose it is, for its own trail. */ id: string; /** Where each wheel meets the ground. */ wheels: [number, number, number][]; heading: number; width: number; weight: number }
export class Treads {
  private readonly wet = new Map<string, number>(); private readonly was = new Map<string, [number, number]>();
  constructor(private readonly tracks: Tracks, private readonly town: Town, private readonly sea: Sea | null, private readonly shore: boolean) {}
  /** Lawn that comes down to the sea is drawn as sand there (world.wgsl.ts). */
  private ground(made: Foot, y: number): Foot { return this.shore && made === "grass" && y < 0.95 ? "sand" : made; }
  /** A sole has come down. */
  foot(p: Person, who: number, s: { foot: number; at: THREE.Vector3; made: Foot }): void {
    const sole = p.body.head.sole[s.foot]!, bone = (s.foot ? 16 : 13) + 2, toe = p["carried"](bone, sole[1]!, new THREE.Vector3()), heel = p["carried"](bone, sole[0]!, new THREE.Vector3()), dx = toe.x - heel.x, dz = toe.z - heel.z, long = Math.hypot(dx, dz), heading = long > 0.08 ? Math.atan2(dx, dz) : p.yaw, length = Math.min(0.31, heel.distanceTo(toe) + 0.045), key = `${who}.${s.foot}`;
    const in_ = p.wet, soaked = in_.depth > 0.02 ? 1 : (this.wet.get(key) ?? 0) * 0.86; this.wet.set(key, soaked); const kind: Print = p.shoes === "shoes" || p.shoes === "clogs" || p.shoes === "sandals" || p.shoes === "thongs" ? "shoe" : "bare";
    this.tracks.tread({ x: s.at.x - Math.sin(heading) * (length / 2 - 0.02), y: s.at.y, z: s.at.z - Math.cos(heading) * (length / 2 - 0.02), heading, length, width: length * 0.37, weight: p.sex === "f" ? 62 : 80, kind, made: this.ground(s.made, s.at.y), side: s.foot ? 1 : -1, wet: in_.depth > 0.02 ? 0 : soaked, key });
  }
  step(dt: number, people: readonly Person[], rolling: readonly Rolling[]): void {
    people.forEach((p, who) => { for (const k of [0, 1]) if (!p.root.visible || !p["planted"][k]!.on) this.tracks.lift(`${who}.${k}`); });
    for (const r of rolling) r.wheels.forEach(([x, y, z], i) => {
      const key = `${r.id}.${i}`, last = this.was.get(key); if (!last) { this.was.set(key, [x, z]); return; } const gone = Math.hypot(x - last[0], z - last[1]); if (gone < 0.12) return; this.was.set(key, [x, z]); if (gone > 3) return; /* put there by hand */
      const h = this.town.floor(x, z, y + 0.5, 1.2), made = h ? this.ground(footOf(h.mat), h.y) : null; if (!made || !["grass", "sand", "mud", "snow", "dirt", "gravel"].includes(made)) return; const heading = Math.atan2(x - last[0], z - last[1]);
      this.tracks.tread({ x: (x + last[0]) / 2, y: h!.y, z: (z + last[1]) / 2, heading, length: gone * 1.35 + 0.05, width: r.width, weight: r.weight, kind: "tyre", made });
    });
    const s = this.sea; this.tracks.step(dt, s ? (x, y, z) => s.at(x, z).height - y : null);
  }
}
