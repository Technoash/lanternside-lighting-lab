// Aeroplanes. Wings, tail and fin are pieces (wing.ts), engines push (power.ts), and the help comes three ways. As it
// comes ("some") the hands ask for turning, as hard as this aircraft can: let go, it stays as it was left, whichever way up,
// and nothing but its own wings and engines stops it. "full" flies it by wire, levels it and will not stall. "none" is bare.
import { clamp, DEG, ease, G, type V } from "./body.js";
import type { CraftKind, Plane } from "./craft.js";
import { Flight, type Hands } from "./flight.js";
import { Turning } from "./power.js";
import { SEA_LEVEL } from "./sky.js";
import { type Ctl, meet, type Meets, slope } from "./wing.js";
export class PlaneFlight extends Flight {
  readonly engines: Turning[]; /** Where the controls are, and where they are asked to be. */ readonly at: Record<Ctl, number> = { elev: 0, ail: 0, rud: 0, canard: 0 }; readonly to: Record<Ctl, number> = { elev: 0, ail: 0, rud: 0, canard: 0 }; private readonly able: Record<Ctl, number> = { elev: 1, ail: -1, rud: -1, canard: 0 };
  /** Which stage the flaps are asked for, and where they are. */ stage = 0; flaps = 0; gearDown = true; gear = 1; airbrake = false; spoil = 0; trim = 0; reverse = false; private readonly pulls = [0, 0, 0]; private keeps = 0; private leans = 0; private along = 0; private nose = 0; private wasOn = true; private flown = 0; /** Just off the ground with the power on: let go of, it goes on up by itself. */ private away = false; private speeding = 0; /** Somebody has the stick: until then, or while told to hold something, it flies itself. */ private taken = false; private lift = 0; private readonly m: Meets; /** How far the wing is let go, 0 to 1. */ private readonly slopes: number[]; private machWas = -1;
  constructor(kind: CraftKind, override readonly spec: Plane) { super(kind, spec); this.engines = spec.engines.map((e) => new Turning(e)); this.m = { v: this.through, w: this.body.w, gust: [this.gusts[1]!, [0, 0, 0], this.gusts[2]!, this.gusts[3]!], rho: SEA_LEVEL, mach: 0, blow: 0, swirl: 0, wash: 0, free: 1, flaps: 0, slats: 0, spoil: 0, ctl: this.at }; this.slopes = spec.pieces.map((p) => slope(p.aspect, p.sweep, 0)); }
  protected override get wheelsOut(): number { return this.gear; }
  protected fresh(flying: boolean, speed: number): number {
    this.at.elev = this.at.ail = this.at.rud = this.to.elev = this.to.ail = this.to.rud = 0; this.pulls.fill(0); this.trim = 0; this.keeps = this.leans = 0; this.level = false; this.along = Math.atan2(this.body.v[0], -this.body.v[2]); this.gearDown = !flying || speed < this.spec.manners.approach * 1.25 || !this.spec.retracts; this.gear = this.gearDown ? 1 : 0; this.stage = flying && this.gearDown && this.spec.retracts ? this.spec.stages.length - 2 : 0; this.flaps = this.spec.stages[this.stage]!; this.airbrake = false; this.spoil = 0; this.reverse = false; this.wasOn = this.away = false; this.taken = !flying; this.flown = flying ? 9 : 0; this.nose = 0; this.lift = 0; this.wash = 0; this.lever = flying ? 0.55 : 0; for (const p of this.spec.pieces) p.gone = 0;
    for (const e of this.engines) { e.on = true; e.lit = e.back = 0; e.spool = e.e.kind === "jet" ? (flying ? 0.65 : 0.22) : flying ? 0.85 : 0.28; } if (!flying) return 0; const q = 0.5 * SEA_LEVEL * this.air.thin * speed * speed, up = (this.spec.mass * G) / (q * this.spec.wing.area) / 5; return clamp(up - 0.07 - this.flaps * 0.12, -0.05, 0.25);
  }
  /** Held in the air as on a stand until its wing carries it, its tail holds it there and its engines push as much as the air
   *  holds back. Started from a guess instead, it drops twenty metres while it finds all that out. */
  protected override settle(): void {
    const b = this.body, W = b.mass * G, t: V = [0, 0, 0], head = this.now.heading, able = this.able, path = this.path, V2 = this.now.speed ** 2; if (V2 < 100) return; let pitch = this.now.pitch; this.now.over = 99;
    for (let i = 0; i < 900; i++) {
      this.read(); b.f.fill(0); b.m.fill(0); this.forces(1 / 60); b.out(t, b.f[0], b.f[1], b.f[2]); const flat = t[0] * Math.sin(head) - t[2] * Math.cos(head), up = t[1] * Math.cos(path) - flat * Math.sin(path), on = flat * Math.cos(path) + t[1] * Math.sin(path);
      pitch = clamp(pitch + ((W * Math.cos(path) - up) / (0.5 * this.air.rho * V2 * this.spec.wing.area * 4)) * 0.2, path - 0.1, path + 0.3); b.face(head, pitch); this.at.elev = clamp(this.at.elev - (b.m[0] / Math.max(1, Math.abs(able.elev))) * Math.sign(able.elev || 1) * 0.2, -1, 1); this.lever = clamp(this.lever + clamp((W * Math.sin(path) - on) / W, -0.2, 0.2) * 0.012, 0, 1);
    }
    b.f.fill(0); b.m.fill(0); b.felt[1] = G * Math.cos(path); this.to.elev = this.trim = this.at.elev; this.pulls[0] = (this.at.elev * Math.abs(able.elev)) / b.inertia[0] / 3.2; this.speeding = this.lever; this.nose = pitch; this.read();
  }
  private wash = 0; private level = false; /** How hard the air holds back turning, newton metres for each radian a second. */ private readonly stiff: V = [0, 0, 0];
  /** The slowest it flies level as it is now, by the dial. */
  get slowest(): number { let cl = 0, S = 0; this.spec.pieces.forEach((p, i) => { if (!p.main) return; cl += p.area * this.slopes[i]! * (p.stall + p.slat * this.flaps * 7 * DEG - p.zero + p.flap * this.flaps * 0.175) * 0.90; S += p.area; }); return Math.sqrt((2 * this.spec.mass * G) / (SEA_LEVEL * this.spec.wing.area * Math.max(0.4, (cl / S) * 0.97))); }
  protected fly(dt: number, h: Hands): void {
    if (Math.abs(h.pitch) + Math.abs(h.roll) + Math.abs(h.yaw) > 0.04 && !this.now.ground && !this.low && this.help !== "full") { this.taken = true; this.hold.height = this.hold.heading = null; }
    const s = this.spec, y = s.manners, b = this.body, o = this.now, { to, at } = this, full = this.help === "full" || (this.help === "some" && (!this.taken || this.low || this.hold.height !== null || this.hold.heading !== null)), none = this.help === "none", V = Math.max(6, o.speed), g = o.ground, most = s.burner ? 1.25 : 1;
    // The lever, unless a speed is being held. Pulled back past nothing on the ground, jets push backward and wheels brake.
    if (h.push) this.hold.speed = null; /* Over the runway the speed is let go. */ if (full && this.hold.speed !== null && !g && this.gear > 0.9 && o.over < y.flare * 0.7 && this.path < 0) { this.lever = Math.max(0, this.lever - dt * 0.35); if (this.lever === 0) this.hold.speed = null; } else if (this.hold.speed !== null) { const e = this.hold.speed - o.dial, a = -(b.felt[2] + G * Math.sin(o.pitch)) ; this.speeding += clamp(e * 0.05 - a * 0.10, -0.25, 0.25) * dt; this.lever = clamp(this.speeding, 0, 1); } else { this.lever = clamp(this.lever + h.push * dt * (this.lever >= 1 ? 0.5 : 0.8), 0, most); this.speeding = Math.min(1, this.lever); } if (h.push <= 0 && this.lever > 1 && this.lever < 1.06) this.lever = 1;
    this.reverse = s.reverse && g && h.push < 0 && this.lever <= 0 && o.speed > 6; if (full && o.limit === "fast" && this.lever > 0.3) this.lever -= dt * 0.8 * clamp(Math.max(o.dial / y.fast, o.mach / y.mach) - 1, 0, 0.2); this.braking = h.brake ? 1 : g && this.lever <= 0.02 && (h.push < 0 || (full && o.speed < 3)) ? 0.75 : 0;
    this.flaps += clamp(s.stages[this.stage]! - this.flaps, -dt / s.flapTime, dt / s.flapTime); this.gear += clamp((this.gearDown || g ? 1 : 0) - this.gear, -dt / s.gearTime, dt / s.gearTime); const dump = s.reverse && g && this.lever < 0.1 && o.speed > 18 && this.flown > 3; this.spoil += clamp((this.airbrake || dump ? 1 : 0) - this.spoil, -dt * 1.6, dt * 1.6); if (full && this.flaps > 0 && o.dial > y.approach * 1.75) this.stage = 0;
    this.flown = g ? (o.speed < 8 ? 0 : this.flown) : this.flown + dt; const q = b.w[0], r = -b.w[1], p = -b.w[2];
    if (none) { to.elev = clamp(h.pitch + this.trim, -1, 1); to.ail = h.roll; to.rud = h.yaw; this.steer = clamp(h.yaw + (g && o.speed < 25 ? h.roll : 0), -1, 1) * (1 - 0.8 * ease(5, 35, o.speed)); o.limit = ""; this.keep(); }
    else if (!full && !g) { this.free(dt, h, V, q, r, p); o.limit = ""; this.keep();
    } else this.wire(dt, h, V, q, r, p);
    const k = dt / y.slew; for (const c of ["elev", "ail", "rud"] as const) at[c] += clamp(to[c] - at[c], -k, k);
  }
  /** On its way in: held to a slope and to its approach speed until somebody takes over. */ slope(down: number): void { const v = this.spec.manners.approach, b = this.body; b.v[1] = -v * Math.sin(down); this.keeps = -down; this.level = true; this.taken = false; this.hold.speed = v; this.settle(); }
  /** Wheels down, the right way up and about to touch, or just off the ground: the runway is where everybody wants a hand. */
  private get low(): boolean { const o = this.now, y = this.spec.manners; return this.gear > 0.9 && o.over < Math.max(12, y.flare) && Math.abs(o.bank) < 30 * DEG && Math.abs(o.pitch) < 16 * DEG && o.dial < y.approach * 1.7; }
  private keep(): void { this.level = false; this.keeps = this.path; this.leans = this.now.bank; this.nose = this.now.pitch; this.along = this.now.heading; }
  /** What the hands ask for, turned into how fast it should pitch, roll and swing; and what that takes of each control. */
  private wire(dt: number, h: Hands, V: number, q: number, r: number, p: number): void {
    const s = this.spec, y = s.manners, b = this.body, o = this.now, pulls = this.pulls, g = o.ground, hands = Math.abs(h.pitch) > 0.04, lean = Math.abs(h.roll) > 0.04, cosB = Math.cos(o.bank), cosP = Math.cos(this.path), slow = this.slowest, grip = y.grip ?? 1, able = this.able; let want = 0, roll = 0, swing = 0; o.limit = "";
    /* Where it goes over the ground, not where it points: a side wind would carry it off the runway. */ const track = V > 15 ? Math.atan2(b.v[0], -b.v[2]) : o.heading; if (g && !this.wasOn) { this.nose = o.pitch; this.along = track; } if (!g && this.wasOn) { this.keeps = Math.max(this.path, 0); this.leans = 0; this.away = this.lever > 0.7; } this.wasOn = g;
    if (hands && (this.hold.height !== null)) this.hold.height = null; if (lean && this.hold.heading !== null) this.hold.heading = null;
    if (g) {
      // On its wheels: steered by the nosewheel and the rudder together, and straight on when nobody steers.
      const ask = clamp(h.roll + h.yaw, -1, 1), top = 0.55 * (1 - 0.86 * ease(4, 40, V)); if (Math.abs(ask) > 0.03) this.along = o.heading; const off = Math.atan2(Math.sin(this.along - o.heading), Math.cos(this.along - o.heading)); swing = ask ? ask * top : clamp(off * 1.4, -0.12, 0.12); const leg = s.legs.find((l) => l.steer)!, base = Math.abs(leg.at[2]) + 1.2; this.steer = clamp((Math.atan2(swing * base, Math.max(2.5, V)) + (swing - r) * 0.12) / leg.steer!, -1, 1);
      // The nose is let up at the speed it flies at, never far enough to strike the tail, and let down gently after landing.
      const flies = V > y.rotate * 0.72, going = this.lever > 0.4; if (hands && flies) { want = h.pitch * y.pitch * DEG * 0.75; this.nose = o.pitch; } else if (flies && going && o.pitch > 2 * DEG) want = (this.nose - o.pitch) * 1.2; else want = clamp((-0.5 * DEG - o.pitch) * 0.7, -2.4 * DEG, 0.6 * DEG) * ease(5, 25, V); want = Math.min(want, (y.tail * DEG - o.pitch) * 2.2); roll = -o.bank * 1.5; if (V < 12) { pulls[0]! *= 1 - Math.min(1, dt * 3); }
    } else {
      this.steer = 0; const flip = Math.abs(o.bank) > 66 * DEG;
      if (this.hold.heading !== null) this.leans = clamp(this.turnTo() * 1.3, -Math.min(25, y.bank) * DEG, Math.min(25, y.bank) * DEG); else if (lean) this.leans = o.bank; else if (Math.abs(this.leans) < 6 * DEG || this.level) { /* Wings level, it also keeps its way. */ if (!this.level) { if (Math.abs(o.bank) < 2 * DEG) { this.level = true; this.along = track; } else this.leans = 0; } else this.leans = clamp(Math.atan2(Math.sin(this.along - track), Math.cos(this.along - track)) * 1.3, -5 * DEG, 5 * DEG); }
      if (lean || this.hold.heading !== null) this.level = false;
      const top = y.bank * DEG; roll = lean ? h.roll * y.roll * DEG * ease(0.75 * slow, 1.25 * slow, o.dial) : clamp((this.leans - o.bank) * 1.6, -y.roll * DEG * 0.6, y.roll * DEG * 0.6); if (top < 3) roll = clamp(roll, (-top - o.bank) * 2, (top - o.bank) * 2);
      // Up and down: in g. Level flight and a level turn both ask for just enough of it.
      let load: number; if (this.hold.height !== null) this.keeps = Math.asin(clamp(this.towards(Math.min(14, V * 0.10)) / V, -0.25, 0.25));
      if (h.pitch < -0.04 || o.over > 90 || this.lever < 0.5 || this.hold.height !== null) this.away = false; if (this.away && !hands) this.keeps = Math.max(this.keeps, (s.engines[0]!.kind === "propeller" ? 4.5 : 8) * DEG);
      if (hands) { load = cosP * (flip ? cosB : 1 / Math.max(0.4, cosB)) + (h.pitch > 0 ? h.pitch * y.up : h.pitch * y.down); this.keeps = this.path; }
      else { // Hands off near the ground with the wheels down, it eases itself onto the runway.
        let path = this.keeps; if (this.gear > 0.9 && o.over < y.flare && path < 0) path = Math.max(path, -(0.7 + clamp((V * 0.0524 - 0.7) / y.flare, 0.085, 0.14) * o.over) / V); load = flip ? cosP * cosB : (cosP + (V / G) * clamp((path - this.path) * 1.1, -0.12, 0.12)) / Math.max(0.4, cosB); load = Math.min(load, 1 + y.up * 0.8); }
      want = (G / V) * (load - cosP * cosB); const top2 = y.pitch * DEG; want = clamp(want, -top2, top2 * 1.2);
      // Never past where the wing lets go. Nobody pulling, it lets the nose down sooner and keeps flying.
      const allow = (hands && h.pitch > 0 ? y.most : y.easy) * DEG + (this.flaps > 0 ? 0.5 * DEG : 0), turning = (G / V) * (o.g - cosP * cosB), room = (allow - clamp(this.path * (0.3 + 1.2 * ease(1.35 * slow, 0.95 * slow, o.dial)), 0, 14 * DEG) * ease(2 * slow, 1.5 * slow, o.dial) - o.angle) * 2.4 * Math.sqrt(grip) + turning; if (room < want) { want = room; if (o.dial < slow * 1.25) o.limit = "slow"; if (!hands) this.keeps += (this.path - this.keeps) * Math.min(1, dt * 0.8); } want = Math.max(want, (-8 * DEG - o.angle) * 2.4 + turning);
      const fast = Math.max(o.dial / y.fast, o.mach / y.mach); if (fast > 0.98) { o.limit = "fast"; want = Math.max(want, (fast - 0.98) * 1.2); }
      swing = (G / V) * Math.sin(o.bank) * cosP;
    }
    this.turn(dt, want, roll, swing, h.yaw * 9 * DEG, q, r, p);
  }
  /** As far as the aircraft itself goes and no further: no angle is refused, none is gone back to. */
  private free(dt: number, h: Hands, V: number, q: number, r: number, p: number): void {
    const y = this.spec.manners, b = this.body, o = this.now, { to, pulls } = this, a = this.tip, up = (b.out(a, 0, 1, 0), a[1]), over = -(b.out(a, 1, 0, 0), a[1]), pull = Math.abs(h.pitch) > 0.04, lean = Math.abs(h.roll) > 0.04;
    // The stick pulls as many g as its class is built for: the arm's strength when it is fast. Slow, there is not that much lift, the tail goes all the way over, and the wing lets go.
    const load = h.pitch > 0 ? (y.loads[0] - 1) * h.pitch : (1 - y.loads[1]) * h.pitch, upright = (up * up) / (up * up + over * over + 1e-4);
    // Let go, the nose stays where it was left; leaning, it pulls what the turn takes, and on its side nothing.
    let want = (G / V) * (pull ? load : (1 - Math.abs(h.roll)) * Math.min(1.5, Math.max(-1.5, up * (1.06 / (upright + 0.06) - 1)))); const gone = ease(0.12, 0.45, o.stall), worth = Math.min(y.roll * DEG, Math.abs(this.able.ail) / Math.max(1, this.stiff[2]));
    // Nobody pulling, a wing that has let go drops the nose by itself: the tail is let trail.
    if (!pull && gone > 0) { want += (q - want) * gone; pulls[0]! *= Math.exp(-dt * 4 * gone); } const roll = lean ? h.roll * worth : p * gone * 0.8;
    /* Stopped from rolling, it stays where it stopped: what was building up to keep it going is let go of. */ if (!lean && Math.abs(p) > 0.05) pulls[1]! *= Math.exp(-dt * 12); if (!pull && Math.abs(q - want) > 0.05) pulls[0]! *= Math.exp(-dt * 3);
    this.turn(dt, want, roll, (G / V) * over, 0, q, r, p); to.rud = clamp(to.rud * (1 - Math.abs(h.yaw)) + h.yaw, -1, 1); if (lean && Math.abs(h.roll) > 0.97 && worth < y.roll * DEG * 0.999) to.ail = Math.sign(h.roll); this.steer = 0;
  }
  private readonly tip: V = [0, 0, 0];
  /** Moves the controls for so much turning: nose up, right wing down and nose right, radians a second. */
  private turn(dt: number, want: number, roll: number, swing: number, feet: number, q: number, r: number, p: number): void {
    const s = this.spec, o = this.now, I = this.body.inertia, { to, able, pulls } = this, g = o.ground, grip = s.manners.grip ?? 1, keen = g ? 2 : (this.taken && this.help === "some" ? 11 : 5.5) * grip;
    // From how fast it should turn to how hard that pushes, and from that to the control, which is worth more the faster the air.
    const e0 = want - q, e1 = roll - p; const worth = (a: number, i: number, least: number): number => Math.max(Math.abs(a), I[i]! * least), most0 = worth(able.elev, 0, 0.35) / I[0] / 3.2, most1 = worth(able.ail, 2, 0.5) / I[2] / 6; pulls[0] = clamp(pulls[0]! + e0 * dt * keen, -most0, most0); pulls[1] = g ? 0 : clamp(pulls[1]! + e1 * dt * 2.5, -most1, most1);
    const hold = this.stiff; to.elev = clamp((I[0] * (e0 * 4.6 * Math.sqrt(grip) + pulls[0]! * 3.2) + hold[0] * want) / worth(able.elev, 0, 0.35), -1, 1); if (Math.abs(to.elev) >= 1) pulls[0]! -= e0 * dt * keen; to.ail = clamp((I[2] * (e1 * 5 + pulls[1]! * 3) + hold[2] * roll) / worth(able.ail, 2, 0.5), -1, 1); if (Math.abs(to.ail) >= 1) pulls[1]! -= e1 * dt * 2.5;
    // The rudder keeps the nose into the air; the player's feet ask for a slip.
    const slip = g ? 0 : o.slip + feet; to.rud = clamp((I[1] * ((swing - r) * (g ? 5 : 2.4) + slip * 3.2 + (g ? 0 : (pulls[2] = clamp(pulls[2]! + slip * dt * 1.6, -0.6, 0.6))))) / worth(able.rud, 1, 0.25), -1, 1);
  }
  protected forces(dt: number): void {
    const s = this.spec, b = this.body, t = this.through, m = this.m, o = this.now, a = this.air, able = this.able; able.elev = able.ail = able.rud = able.canard = 0; m.rho = a.rho; m.mach = o.mach; if (Math.abs(o.mach - this.machWas) > 0.01) { this.machWas = o.mach; s.pieces.forEach((p, i) => { this.slopes[i] = slope(p.aspect, p.sweep, o.mach); }); }
    let blow = 0, twist = 0, sum = 0; for (const e of this.engines) { e.step(dt, clamp(this.over ? 0 : this.reverse ? 0.75 : this.lever, 0, 1), this.lever > 1.02, this.reverse, Math.max(0, -t[2]), a); const w = e.e; b.push(0, 0, -e.push, w.at[0], w.at[1], w.at[2]); sum += e.spool; if (w.kind === "propeller") { const A = (Math.PI * w.across ** 2) / 4, v = Math.max(0, -t[2]); blow = e.push > 0 ? Math.sqrt(v * v + (2 * e.push) / (a.rho * A)) - v : 0; twist = e.torque / (0.5 * a.rho * A * w.across * Math.max(8, v + blow)); b.m[2] += e.torque; /* Blades meeting the air at an angle pull harder on the side that comes down. */ b.m[1] += e.push * w.across * 0.16 * clamp(o.angle, -0.4, 0.4); } } o.power = sum / this.engines.length;
    const h = (this.now.over + this.stands + s.wing.y) / s.wing.span, free = (16 * h) ** 2 / (1 + (16 * h) ** 2); m.free = free; m.blow = blow; m.swirl = -twist * 0.35; m.flaps = this.flaps; m.slats = Math.min(1, this.flaps * 2.2); m.spoil = this.spoil; m.wash = this.wash;
    // Slats on a fighter come out by themselves as it pulls.
    if (s.burner) m.slats = Math.max(m.slats, ease(6 * DEG, 14 * DEG, o.angle)); let cl = 0, S = 0, gone = 0; const hold = this.stiff, thick = 0.5 * a.rho * o.speed; hold[0] = hold[1] = hold[2] = 0; s.pieces.forEach((p, i) => { const c = meet(p, m, this.slopes[i]!, b.f, b.m, able, dt); const f = thick * this.slopes[i]! * p.area, nx = p.up[0], ny = p.up[1], z = p.at[2]; hold[0] += f * z * z * ny * ny; hold[1] += f * z * z * nx * nx; hold[2] += f * p.at[0] * p.at[0] * ny * ny; if (p.main) { cl += c * p.area; S += p.area; gone += p.gone * p.area; } }); this.lift += (cl / S - this.lift) * Math.min(1, dt * 12); this.wash = ((1.75 * this.lift) / (Math.PI * ((s.wing.span * s.wing.span) / s.wing.area))) * free; o.stall = gone / S; o.buffet = clamp(o.stall * 1.6, 0, 1) * ease(5, 30, o.dial) + 0.35 * this.spoil * ease(40, 120, o.dial);
    const r = a.rho, [x, y, z] = t, v = o.speed, sk = s.skin, wall = s.wall[1] * s.wing.area * ease(s.wall[0], 1.06, o.mach) * (o.mach > 1.1 ? Math.max(0.55, (1.1 / o.mach) ** 1.2) : 1) * (1 + 14 * Math.max(0, this.lift - 0.25) ** 2), ahead = sk[0] + (this.gear > 0.02 ? s.legsDrag * this.gear : 0) + s.brakeDrag * (s.reverse ? 0 : this.spoil) + wall, half = 0.5 * r * v; b.push(-half * sk[2] * x * 0.9, -half * sk[1] * y * 0.9, -half * ahead * z, s.centre[0], s.centre[1], s.centre[2]);
    b.m[0] += r * s.bulk * z * y; b.m[1] += -r * s.bulk * z * x;
  }
}
