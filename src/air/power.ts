// What pushes: a propeller turned by a piston engine, and jets. Each answers a push in newtons for its lever, its speed and the air.
import { clamp, ease, type V } from "./body.js";
import type { Air } from "./sky.js";
export interface Propeller { kind: "propeller"; at: V; /** Watts at sea level, and the revolutions a second it makes them at. */ watts: number; turns: number; across: number; /** Of the engine and blades together. */ inertia: number; /** Push and drag of the blades standing still, and how far it moves in a turn, in widths, before each is gone. */ ct: number; cp: number; j0: number; jp: number }
export interface Jet { kind: "jet"; at: V; /** Newtons at a standstill at sea level, dry and with the burner lit. */ dry: number; wet: number; /** Air that goes round the core for each part through it. */ bypass: number; /** Seconds from idle to full, about. */ slow: number; reverse: boolean }
export type Engine = Propeller | Jet;
export class Turning {
  /** 0 to 1: turns of the shaft against full. */ spool = 0; /** Newtons just now. */ push = 0; lit = 0; /** Newton metres it turns the aircraft back with. */ torque = 0; back = 0; on = true;
  constructor(readonly e: Engine) { this.spool = e.kind === "jet" ? 0.22 : 0.28; }
  step(dt: number, lever: number, burner: boolean, reverse: boolean, speed: number, air: Air): void {
    const e = this.e; if (e.kind === "propeller") {
      const n = Math.max(1, this.spool * e.turns), J = clamp(speed / (n * e.across), 0, 3), D = e.across, r = air.rho;
      // Blades set at one angle: the faster it goes the less they bite, until the air turns them.
      this.push = r * n * n * D ** 4 * Math.max(-0.045, e.ct * (1 - (J / e.j0) ** 1.6)); const takes = (r * n * n * D ** 5 * Math.max(-0.012, e.cp * (1 - (J / e.jp) ** 2.2))) / (2 * Math.PI);
      const thin = air.thin - (1 - air.thin) / 7.55, gives = this.on ? (e.watts / (2 * Math.PI * e.turns)) * thin * (0.055 + 0.945 * lever) * ease(1.12, 1.02, this.spool) * (1.08 - 0.08 * this.spool) : 0, drag = (0.045 * e.watts) / (2 * Math.PI * e.turns) * (this.on ? 0.5 : 1.6); this.torque = takes;
      this.spool = clamp(this.spool + (((gives - takes - (this.spool > 0.02 ? drag * this.spool : 0)) / e.inertia) * dt) / (2 * Math.PI * e.turns), 0, 1.3); return;
    }
    // A big fan is slow to answer from idle and quick from half way up; one with little bypass keeps its push with speed.
    const want = this.on ? 0.22 + 0.78 * lever : 0.02, gap = want - this.spool, rate = (0.35 + 1.3 * this.spool) / e.slow; this.spool += clamp(gap * 3, -rate * 1.2, rate) * dt; this.lit += clamp((burner && this.spool > 0.93 && this.on ? 1 : 0) - this.lit, -dt * 2.5, dt * 1.2); this.back += clamp((reverse ? 1 : 0) - this.back, -dt / 1.2, dt / 1.2);
    const m = speed / air.sound, s = clamp((this.spool - 0.2) / 0.8, 0, 1), much = 0.035 + 0.965 * s ** 1.9, b = e.bypass;
    const ram = b > 2 ? Math.max(0.12, 1 - (0.44 + 0.07 * b) * m + 0.30 * m * m) : 1 - 0.32 * m + 0.42 * m * m - (m > 1.5 ? (m - 1.5) * 0.9 : 0), thick = air.thin ** (b > 2 ? 0.75 : 0.72), burn = e.wet > e.dry ? (e.wet - e.dry) * this.lit * (1 + 0.35 * m * m - (m > 1.6 ? (m - 1.6) * 1.2 : 0)) : 0;
    const T = (e.dry * much * ram + burn) * thick; this.push = T * (1 - 1.42 * this.back * (0.2 + 0.8 * s)) - (this.on ? 0 : e.dry * 0.03 * m); this.torque = 0;
  }
}
