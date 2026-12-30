// What swimming does to the water: a bow wave at the head and chest, a swell off each kick, white water where feet beat the top of
// it, and the drops thrown up and shaken off. Only thought about here: ripples.ts moves the water, boats/spray.ts the drops.
import * as THREE from "three";
import type { Person, Splash } from "./person.js";
import type { Spray } from "./boats/spray.js";
/** The water's top round a swimmer: engine/gpu/ripples.ts. */ export interface Rippled { follow(x: number, z: number, u: number, w: number): void; press(x: number, z: number, ax: number, az: number, long: number, wide: number, hard: number, white: number): void }
const smooth = THREE.MathUtils.smoothstep, clamp = THREE.MathUtils.clamp, V = (): THREE.Vector3 => new THREE.Vector3(), [P, W, D, S] = [V(), V(), V(), V()] as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3], r = Math.random, about = (x: number): number => (r() - 0.5) * 2 * x;
/** One rise and fall a round. */ const bell = (u: number, at: number, wide: number): number => { let d = u - at; d -= Math.round(d); return Math.exp(-(d * d) / (2 * wide * wide)); };
/** A limb as it was a frame ago, and how fast it goes. */ interface Limb { was: THREE.Vector3; v: THREE.Vector3; owed: number }
export class Wash {
  private readonly limbs = new WeakMap<Person, Limb[]>();
  constructor(private readonly spray: Spray | null, private readonly level: (x: number, z: number) => number | null) {}
  private readonly runs = new WeakMap<Person, number>();
  /** Come out of it, they drip: in strings from hands, elbows and hems at first, then single drops, for a minute or so. */
  drips(dt: number, p: Person, near: boolean): void {
    if (!near || !this.spray || dt <= 0 || p.ashore <= 0 || p.ashore > 90 || p.wetTo < 0.3) return; const J = p.J, low = p.J[0]!.y, floor = Math.max(p.at.y, this.level(p.at.x, p.at.z) ?? -1e4); let owed = Math.min(6, (this.runs.get(p) ?? 0) + dt * (46 * Math.exp(-p.ashore / 5) + 13 * Math.exp(-p.ashore / 28)));
    for (; owed >= 1; owed--) { const k = r() < 0.5 ? 0 : 1, a = k ? 10 : 6, l = k ? 16 : 13, u = r();
      if (u < 0.36 && p.wetTo > 1) S.copy(J[a + 2]!).addScaledVector(W.copy(J[a + 2]!).sub(J[a + 1]!).normalize(), 0.15); else if (u < 0.46 && p.wetTo > 1) S.copy(J[a + 1]!); else if (u < 0.56 && p.wetTo > 1.8) S.copy(J[4]!).addScaledVector(W.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)), 0.09); else { /* The hem of a top goes round the hips; what hangs lower drips at the knee and the ankle. */ const hem = u < 0.76 && p.wetTo > 1, t = r() * 6.283; S.copy(hem ? J[0]! : J[l + (r() < 0.5 ? 1 : 2)]!); S.x += Math.cos(t) * (hem ? 0.17 : 0.07); S.z += Math.sin(t) * (hem ? 0.14 : 0.07); if (hem) S.y = low - 0.04; }
      if (S.y < floor + 0.05) continue; S.x += about(0.012); S.z += about(0.012); W.copy(p.speed).multiplyScalar(0.8); W.y = Math.min(0, W.y) - 0.1 * r(); this.spray.add(S, W, 0.012 + 0.008 * r(), 0, 0.75, 1, 0, floor + 0.004); }
    this.runs.set(p, owed);
  }
  /** Everything one swimmer does to it in this frame. `on` is the water, or null where it cannot be moved; `near`: close enough for drops to be seen. */
  step(dt: number, p: Person, on: Rippled | null, near: boolean): void {
    const s = p.walker?.swim; if (!s?.on) { this.limbs.delete(p); return; } if (dt <= 0) return; let L = this.limbs.get(p); const fresh = !L; if (!L) this.limbs.set(p, (L = Array.from({ length: 9 }, () => ({ was: V(), v: V(), owed: 0 })))); const J = p.J, flow = s.flow, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw), pace = Math.max(0, p.speed.x * fx + p.speed.z * fz), size = p.sex === "m" ? 1.15 : 1;
    const top = (q: THREE.Vector3): number => this.level(q.x, q.z) ?? s.level, moved = (i: number, q: THREE.Vector3): THREE.Vector3 => { const l = L![i]!; if (fresh || l.was.distanceTo(q) > 1) l.v.set(0, 0, 0); else l.v.copy(q).sub(l.was).divideScalar(dt).sub(flow); l.was.copy(q); return l.v; };
    const many = (i: number, rate: number): number => { const l = L![i]!; l.owed = Math.min(9, l.owed + (near ? rate * dt : 0)); const n = Math.floor(l.owed); l.owed -= n; return n; };
    // Chest, hips and head: the wave that runs ahead of the chin, the trough beside the neck, and so the V behind. A body half as deep pushes up half as much.
    const chest = J[2]!, deep = Math.max(0, top(chest) - chest.y), shallow = Math.exp(-Math.max(0, deep - 0.12) / 0.28), drive = smooth(pace, 0.25, 1.7); on?.press(chest.x + fx * 0.05, chest.z + fz * 0.05, fx, fz, 0.38, 0.19 * size, (0.022 + 0.040 * drive) * shallow * size, 0.34 * smooth(pace, 1.0, 1.6) * shallow);
    D.copy(J[4]!).addScaledVector(W.set(fx, 0, fz), 0.08); const under = top(D) - D.y; if (under > -0.22) { on?.press(D.x, D.z, fx, fz, 0.13, 0.12, (0.018 + 0.070 * smooth(pace, 0.3, 1.6)) * Math.exp(-Math.max(0, under) / 0.2), 0.30 * smooth(pace, 1.05, 1.6)); }
    if (near && this.spray && s.share.crawl > 0.4) for (let n = many(0, 26 * smooth(pace, 0.9, 1.6) * (under > -0.12 && under < 0.12 ? 1 : 0)); n > 0; n--) { const side = r() < 0.5 ? 1 : -1; P.set(D.x + fx * 0.1 + fz * side * 0.1, 0, D.z + fz * 0.1 - fx * side * 0.1); P.y = top(P) + 0.01; W.copy(p.speed).multiplyScalar(0.7).add(flow); W.x += fz * side * (0.3 + 0.4 * r()); W.z -= fx * side * (0.3 + 0.4 * r()); W.y = 0.25 + 0.45 * r(); this.spray.add(P, W, 0.030 + 0.025 * r(), 0.16, 0.22 + 0.12 * r(), 0.55, 0, P.y - 0.02); }
    // The easy stroke does it in two pushes: the kick, from too deep to splash, comes up behind as a boil and rings that spread; and the chest falls forward again behind the hands and drives a small wave ahead of the chin.
    const easy = s.share.breast * (s.duck < 9 ? 0 : s.diving ? 0.3 : 1), u0 = s.phase.breast, kick = easy * bell(u0, 0.21, 0.055), fall = easy * bell(u0, 0.03, 0.06);
    if (kick > 0.03) { S.copy(J[15]!).add(J[18]!).multiplyScalar(0.5); const down = clamp(top(S) - S.y, 0, 1.2), felt = Math.exp(-down / 0.7); const at = L[5]!; if (at.owed === 0) { at.owed = 1; at.v.set(r(), r(), r()); }
      // One low wide swell, and in it four small swirls that lie differently at each kick: a single smooth push looks like a glass dome.
      on?.press(S.x - fx * 0.12, S.z - fz * 0.12, fx, fz, 0.40 * size, 0.36 * size, -0.080 * kick * felt * size, 0.30 * kick * felt);
      for (let i = 0; i < 4; i++) { const a = (i + at.v.x) * 1.571 + 0.5 * Math.sin(9 * at.v.y + 2.4 * i), out = (0.13 + 0.15 * Math.abs(Math.sin(7 * at.v.z + 1.7 * i))) * size, c = Math.cos(a) * out - 0.12, e = Math.sin(a) * out; on?.press(S.x + fx * c + fz * e, S.z + fz * c - fx * e, Math.cos(a * 2.3), Math.sin(a * 2.3), 0.15, 0.10, (i & 1 ? 0.055 : -0.095) * kick * felt * size, (0.30 + 0.22 * (i & 1)) * kick * felt); }
    } else L[5]!.owed = 0;
    if (fall > 0.03 && under > -0.4) { on?.press(D.x + fx * 0.06, D.z + fz * 0.06, fx, fz, 0.13, 0.24 * size, 0.085 * fall * size, 0.52 * fall); if (near && this.spray) for (let n = many(0, 46 * fall); n > 0; n--) { const side = about(1); P.set(D.x + fx * 0.12 + fz * side * 0.2, 0, D.z + fz * 0.12 - fx * side * 0.2); P.y = top(P) + 0.012; W.copy(p.speed).multiplyScalar(0.8).add(flow); W.x += fx * 0.3 + fz * side * 0.6; W.z += fz * 0.3 - fx * side * 0.6; W.y = 0.3 + 0.6 * r(); this.spray.add(P, W, 0.026 + 0.026 * r(), 0.14, 0.24 + 0.12 * r(), 0.6, 0, P.y - 0.02); } }
    // Treading: each push lifts them a little and lets them down again, and rings go out from that.
    const crawl = s.share.crawl, tread = s.diving ? 0 : s.share.tread; if (tread > 0.2) on?.press(chest.x, chest.z, fx, fz, 0.27, 0.27, -0.042 * tread * Math.sin(4 * Math.PI * s.phase.tread) * size, 0);
    // Gone under head first: the water closes over where they were, and boils up a little after the feet.
    if (s.duck < 9) { const H = J[0]!, sinks = Math.exp(-(((s.duck - 1.05) / 0.28) ** 2)), after = Math.exp(-(((s.duck - 1.62) / 0.16) ** 2)); on?.press(H.x, H.z, fx, fz, 0.26, 0.26, (0.075 * sinks - 0.085 * after) * size, 0.55 * after + 0.18 * sinks); }
    // Air: let go of in breaths while they are under, taken down by the hands as they go in, and by feet that have been through the top.
    if (near && this.spray) { const air = (i: number, rate: number, q: THREE.Vector3, wide: number, big: number): void => { for (let n = many(i, rate); n > 0; n--) { S.set(q.x + about(wide), q.y + about(wide), q.z + about(wide)); const t = top(S); if (S.y > t - 0.03) continue; W.copy(p.speed).multiplyScalar(0.3); this.spray!.add(S, W, big * (0.35 + 0.65 * r() * r()), 0, 2.2 + 2 * r(), 0.75, 2, t); } };
      if (s.under) { const e = (1 - s.breath) * 24, out = e % 3.4; W.set(0, -0.05, 0).add(p.eyes); air(6, out > 0.3 && out < 1.25 ? 60 : 1.5, W.clone(), 0.035, 0.026); }
      if (s.duck > 0.75 && s.duck < 2.2) air(7, 130, J[s.duck < 1.5 ? 0 : 15]!, 0.17, 0.021);
      if (crawl > 0.3) for (const k of [0, 1] as const) { const f = s.hand(k).share; if (f > 0.30 && f < 0.52) air(7 + k, 90 * (1 - (f - 0.30) / 0.22), J[k ? 12 : 8]!, 0.05, 0.008); } }
    // In the crawl the feet never stop: over the single beats lies one steady churn as wide as both, which thins out as she leaves it.
    if (crawl > 0.1) { S.copy(J[15]!).add(J[18]!).multiplyScalar(0.5); const down = top(S) - S.y, felt = 1 - smooth(down, 0.22, 0.6); on?.press(S.x - fx * 0.16, S.z - fz * 0.16, fx, fz, 0.30, 0.21 * size, 0, 0.74 * crawl * felt * smooth(pace, 0.4, 1.1)); }
    for (const k of [0, 1] as const) {
      // Feet: what goes up lifts the water over it, what snaps together shoots it back and up; near the top they beat it white.
      const leg = k ? 16 : 13, F = p.carried(leg + 2, p.body.head.sole[k]![1]!, P).lerp(J[leg + 2]!, 0.35), v = moved(1 + k, F), t = top(F), down = t - F.y, hard = v.length(), felt = Math.exp(-Math.max(0, down) / 0.30) * (down < -0.10 ? 0 : 1); const lift = clamp(v.y * 0.026 + easy * 0.030 * Math.max(0, hard - pace - 0.5), -0.06, 0.11) * felt * size, beats = smooth(down, 0.20, 0.02) * (down < -0.12 ? 0 : 1) * smooth(hard, 0.9, 2.4), white = beats * (0.35 + 0.40 * s.share.crawl) + 0.60 * easy * smooth(hard - pace, 0.9, 2.2) * smooth(down, 0.55, 0.10);
      on?.press(F.x, F.z, fx, fz, 0.20 + 0.08 * easy, 0.15 + 0.07 * easy, -lift, white);
      if (near && this.spray) for (let n = many(1 + k, 105 * size * beats * (0.25 + 0.75 * s.share.crawl) * smooth(down, 0.13, 0.02)); n > 0; n--) { S.set(F.x + about(0.10), t + 0.012, F.z + about(0.10)); const up = (0.5 + 1.35 * r() * r()) * (0.6 + 0.4 * smooth(hard, 1, 3)); W.copy(p.speed).multiplyScalar(0.35).add(flow); W.x += about(0.55) - fx * 0.3; W.z += about(0.55) - fz * 0.3; W.y = up; this.spray.add(S, W, 0.034 + 0.042 * r(), 0.26, 0.22 + 0.20 * r(), 0.62, 0, t - 0.02); }
      // Hands: a pull just under the top draws a dent along; over the water, the arm sheds what it brought up.
      const a = k ? 10 : 6, H = J[a + 2]!, u = moved(3 + k, H), th = top(H), dip = th - H.y; if (dip > -0.03 && dip < 0.6) on?.press(H.x, H.z, fx, fz, 0.10, 0.10, (0.018 + 0.022 * easy) * Math.min(3, u.length()) * Math.exp(-dip / 0.16), 0);
      /* Sculling: the flat of the hand heaps the water up ahead of its sweep and leaves a hollow behind it, first one way and then the other, so the top slides in and out round the shoulders. */ if (tread > 0.2 && dip > 0 && dip < 0.5) { const fast = Math.hypot(u.x, u.z), felt = 0.075 * tread * Math.min(1.2, fast) * Math.exp(-dip / 0.30) * size; if (fast > 0.05) { const x = u.x / fast, z = u.z / fast; on?.press(H.x + x * 0.11, H.z + z * 0.11, x, z, 0.09, 0.15, -felt, 0); on?.press(H.x - x * 0.11, H.z - z * 0.11, x, z, 0.09, 0.15, felt, 0); } }
      const over = s.hand(k); if (near && this.spray && over.over > 0.3 && dip < -0.02) for (let n = many(3 + k, 60 * (1 - smooth(over.share, 0.06, 0.30)) + 10); n > 0; n--) { S.copy(H).lerp(J[a + 1]!, r()); S.y -= 0.035; W.copy(u).multiplyScalar(0.35).add(flow); W.x += about(0.12); W.z += about(0.12); W.y = Math.min(0.5, W.y * 0.5) - 0.1; this.spray.add(S, W, 0.014 + 0.012 * r(), 0.01, 0.5, 0.9, 0, th - 0.02); }
    }
  }
  /** A part of somebody goes through the top. */
  splash(e: Splash, p: Person, on: Rippled | null, near: boolean): void {
    const h = e.strength, body = e.part === "body" || e.part === "head", wide = body ? 0.22 : 0.10; on?.press(e.at.x, e.at.z, 0, 1, wide, wide, (e.entry ? 1 : -1) * (body ? 0.05 : 0.02 + 0.10 * h), e.part === "hand" ? 0.35 + 0.9 * h : 0.25 + 0.8 * h); if (!near || !this.spray || !(e.entry || e.part === "foot")) return; const s = p.walker.swim!;
    for (let n = Math.round((body ? 6 : 4) + 26 * h); n > 0; n--) { const a = r() * 6.283, out = (0.25 + 0.6 * r()) * (0.6 + 1.6 * h); S.set(e.at.x + Math.cos(a) * wide * 0.5, e.at.y + 0.012, e.at.z + Math.sin(a) * wide * 0.5); W.copy(e.speed).setY(0).multiplyScalar(0.18).add(s.flow); W.x += Math.cos(a) * out; W.z += Math.sin(a) * out; W.y = (0.45 + 0.8 * r()) * (0.6 + 1.9 * h); this.spray.add(S, W, 0.026 + 0.034 * r() * (0.6 + h), 0.18 + 0.3 * h, 0.22 + 0.25 * r(), 0.62, 0, e.at.y - 0.02); }
  }
}
