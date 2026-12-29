// What a hull runs into: the town's walls and pier, posts and jetties, and other craft. Each touch gives a push at the place
// it is, so a glancing blow swings the bow off and a square one stops the boat, and nothing is left standing inside anything.
import * as THREE from "three";
import { Solids } from "../solids.js";
import type { Craft } from "./craft.js";
import type { Afloat } from "./float.js";
type Hit = { distance: number; normal: THREE.Vector3 } | null;
/** What it asks of the town. */ export interface Shore { cast(o: THREE.Vector3, d: THREE.Vector3, far: number): Hit; filled(m: THREE.Matrix4, half: THREE.Vector3): boolean; solids: Solids }
/** Round the outside of a hull, seen from above, starting at the stern on the port side: x, z, and the way out. */
interface Rim { x: Float32Array; z: Float32Array; nx: Float32Array; nz: Float32Array; n: number; low: number; high: number; mid: number; half: THREE.Vector3; r: number }
const rims = new WeakMap<Craft, Rim>();
export function rimOf(c: Craft): Rim {
  let r = rims.get(c); if (r) return r; const h = c.hull, { z0, z1 } = h.lines, L = z1 - z0, side = 7, p: [number, number][] = []; for (let i = 0; i < side; i++) { const z = z0 + L * (i / side) ** 0.9 * 0.985; p.push([Math.max(h.sheer(z), 0.03) + 0.02, z]); } const all: [number, number][] = [...p, [0, z1 + 0.02], ...[...p].reverse().map(([x, z]): [number, number] => [-x, z])], n = all.length;
  r = { x: new Float32Array(n), z: new Float32Array(n), nx: new Float32Array(n), nz: new Float32Array(n), n, low: h.low, high: h.high, mid: (z0 + z1) / 2, half: new THREE.Vector3(Math.max(...p.map((q) => q[0])) + 0.1, 0.35, L / 2 + 0.1), r: L / 2 + 0.3 }; all.forEach(([x, z], i) => { const a = all[(i + n - 1) % n]!, b = all[(i + 1) % n]!, dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; r!.x[i] = x; r!.z[i] = z; r!.nx[i] = dz / l; r!.nz[i] = -dx / l; }); rims.set(c, r); return r;
}
export interface Knock { /** How hard, metres a second. */ hard: number; at: THREE.Vector3 }
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), J = new THREE.Vector3(), O = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0);
export class Bumps {
  private readonly out: Knock = { hard: 0, at: new THREE.Vector3() };
  /** Pushes `a` off along n (level, out of what it touched), and `b` the other way if there is one. */
  private push(a: Afloat, b: Afloat | null, at: THREE.Vector3, n: THREE.Vector3, deep: number): void {
    a.speedAt(at, S); if (b) S.sub(b.speedAt(at, J)); const into = S.dot(n), give = a.give(at, n) + (b ? b.give(at, n) : 0);
    if (into < 0) { const j = (-into * (into < -1 ? 1.22 : 1)) / give; J.copy(n).multiplyScalar(j); /* and it scrapes */ N2.copy(S).addScaledVector(n, -into).setY(0); const slide = N2.length(); if (slide > 1e-3) J.addScaledVector(N2, -Math.min(0.22 * j, slide / give) / slide); a.knock(at, J); if (b) b.knock(at, J.negate()); if (-into > this.out.hard) { this.out.hard = -into; this.out.at.copy(at); } }
    const by = Math.min(deep, 0.25) * (b ? 0.5 : 1) * 0.8; if (by > 0) { a.shift(J.copy(n).multiplyScalar(by)); if (b) b.shift(J.negate()); }
  }
  /** One craft against all that stands still. Says how hard the worst of it was. */
  shore(b: Afloat, town: Shore): Knock {
    const r = rimOf(b.craft), o = this.out; o.hard = 0; const yaw = b.yaw, c = Math.cos(yaw), s = Math.sin(yaw), y = b.at.y + Math.max(0.16, r.high * 0.55), X = (i: number): number => b.at.x + r.x[i]! * c + r.z[i]! * s, Z = (i: number): number => b.at.z - r.x[i]! * s + r.z[i]! * c;
    // Posts, and the floors of jetties.
    const mx = b.at.x + r.mid * s, mz = b.at.z + r.mid * c; for (const q of [...town.solids.near(mx, mz, r.r)]) {
      if (q.top < b.at.y + 0.1 || q.y - 0.3 > b.at.y + r.high + 0.7) continue;
      if (q.r) { const dx = q.x - b.at.x, dz = q.z - b.at.z, lx = dx * c - dz * s, lz = dx * s + dz * c, half = lz > b.craft.hull.lines.z0 - q.r && lz < b.craft.hull.lines.z1 + q.r ? b.craft.hull.sheer(lz) + 0.02 : -1; let best = 1e9, k = 0, u = 0; for (let i = 0; i < r.n; i++) { const j = (i + 1) % r.n, ex = r.x[j]! - r.x[i]!, ez = r.z[j]! - r.z[i]!, t = Math.min(1, Math.max(0, ((lx - r.x[i]!) * ex + (lz - r.z[i]!) * ez) / (ex * ex + ez * ez))), d = Math.hypot(lx - r.x[i]! - ex * t, lz - r.z[i]! - ez * t); if (d < best) { best = d; k = i; u = t; } } const j = (k + 1) % r.n, px = r.x[k]! + (r.x[j]! - r.x[k]!) * u, pz = r.z[k]! + (r.z[j]! - r.z[k]!) * u, inside = half > 0 && Math.abs(lx) < half, deep = q.r + (inside ? best : -best); if (deep <= 0) continue; let nx = px - lx, nz = pz - lz; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; /* the way the hull must go: from the post to the side of it, or back in if the post is within */ if (inside) { nx = -nx; nz = -nz; } P.set(b.at.x + px * c + pz * s, y, b.at.z - px * s + pz * c); this.push(b, null, P, N.set(nx * c + nz * s, 0, -nx * s + nz * c), deep); continue; }
      for (let i = 0; i < r.n; i++) { const x = X(i), z = Z(i), g = Solids.gap(q, x, z); if (g >= 0) continue; this.push(b, null, P.set(x, y, z), Solids.out(q, x, z, N), -g); }
      // A corner of it against the hull's flat side.
      for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) { const x = q.x + (q.hx * i) * q.c + (q.hz * j) * q.s, z = q.z - (q.hx * i) * q.s + (q.hz * j) * q.c, dx = x - b.at.x, dz = z - b.at.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (lz < b.craft.hull.lines.z0 || lz > b.craft.hull.lines.z1) continue; const deep = b.craft.hull.sheer(lz) - Math.abs(lx); if (deep <= 0 || deep > 0.8) continue; const w = -Math.sign(lx); this.push(b, null, P.set(x, y, z), N.set(w * c, 0, -w * s), deep); }
    }
    // The town itself: asked with one box first, for out at sea there is nothing.
    Q.setFromAxisAngle(UP, yaw); if (!town.filled(M.compose(A.set(mx, y + 0.12, mz), Q, ONE), r.half)) return o;
    for (let i = 0; i < r.n; i++) { // From the middle line out to the rim, and along the rim to the next.
      const x = X(i), z = Z(i), k = Math.max(b.craft.hull.lines.z0 + 0.3, Math.min(b.craft.hull.lines.z1 - 0.8, r.z[i]!)); A.set(b.at.x + k * s, y, b.at.z + k * c); D.set(x - A.x, 0, z - A.z); const l = D.length(); D.divideScalar(l); let h = town.cast(A, D, l); if (h && level(h.normal, D)) { this.push(b, null, P.copy(A).addScaledVector(D, h.distance), N.copy(h.normal).setY(0).normalize(), (l - h.distance) * Math.max(0.2, -D.dot(N))); continue; }
      const j = (i + 1) % r.n; B.set(X(j), y, Z(j)); D.copy(B).sub(P.set(x, y, z)); const e = D.length(); D.divideScalar(e); O.copy(P); h = town.cast(O, D, e); if (h && level(h.normal, D)) { const nx = -(r.nx[i]! + r.nx[j]!), nz = -(r.nz[i]! + r.nz[j]!), q = Math.hypot(nx, nz) || 1; this.push(b, null, P.addScaledVector(D, h.distance), N.set((nx * c + nz * s) / q, 0, (-nx * s + nz * c) / q), 0.04); }
    } return o;
  }
  /** Two craft against each other. */
  pair(a: Afloat, b: Afloat): Knock {
    const o = this.out, ra = rimOf(a.craft), rb = rimOf(b.craft); o.hard = 0; if (Math.abs(a.at.y - b.at.y) > 1.2 || Math.hypot(a.at.x - b.at.x, a.at.z - b.at.z) > ra.r + rb.r + Math.abs(ra.mid) + Math.abs(rb.mid)) return o;
    for (const [p, q, r] of [[a, b, ra], [b, a, rb]] as const) { const cp = Math.cos(p.yaw), sp = Math.sin(p.yaw), cq = Math.cos(q.yaw), sq = Math.sin(q.yaw), h = q.craft.hull, { z0, z1 } = h.lines; let best = 0; for (let i = 0; i < r.n; i++) { const x = p.at.x + r.x[i]! * cp + r.z[i]! * sp, z = p.at.z - r.x[i]! * sp + r.z[i]! * cp, dx = x - q.at.x, dz = z - q.at.z, lx = dx * cq - dz * sq, lz = dx * sq + dz * cq; if (lz <= z0 || lz >= z1) continue; const across = h.sheer(lz) + 0.02 - Math.abs(lx); if (across <= 0) continue; /* Out over its side, or off its end if that is nearer. */ const end = Math.min(lz - z0, 0.9 * (z1 - lz) + 0.05), side = across <= end; const deep = side ? across : end; if (deep <= best) continue; best = deep; const nx = side ? Math.sign(lx) || 1 : 0, nz = side ? 0 : lz - z0 < z1 - lz ? -1 : 1; B.set(x, Math.max(p.at.y, q.at.y) + 0.25, z); N3.set(nx * cq + nz * sq, 0, -nx * sq + nz * cq); } if (best > 0) this.push(p, q, B, N3, best); } return o;
  }
}
const N2 = new THREE.Vector3(), N3 = new THREE.Vector3(), /** A wall, met from outside; not a slope of sand, which is what the keel is for. */ level = (n: THREE.Vector3, d: THREE.Vector3): boolean => { if (n.dot(d) > 0) n.negate(); return Math.abs(n.y) < 0.62; };
