// One stiff body: where it is, how it is turned and how it moves. Its own axes are the car's: x to the right, y up, nose
// toward -z. So turning about +x lifts the nose, about +y swings it left, and about +z drops the left wing.
export type V = [number, number, number]; export type Q = [number, number, number, number];
export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x), DEG = Math.PI / 180, G = 9.81;
export const ease = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (a: number): number => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export class Body {
  /** Its middle of mass, in the town. */ readonly at: V = [0, 0, 0]; readonly q: Q = [0, 0, 0, 1]; /** Metres a second, in the town. */ readonly v: V = [0, 0, 0]; /** Turning, radians a second about its own axes. */ readonly w: V = [0, 0, 0];
  /** What pushes and turns it this step, its own axes; the last whole step's push, for the feel of it. */ readonly f: V = [0, 0, 0]; readonly m: V = [0, 0, 0]; readonly felt: V = [0, G, 0];
  constructor(public mass: number, readonly inertia: V) {}
  /** A direction in the town as the body sees it, and back. */
  own(o: V, x: number, y: number, z: number): V { const [a, b, c, d] = this.q; return turn(o, -a, -b, -c, d, x, y, z); }
  out(o: V, x: number, y: number, z: number): V { const [a, b, c, d] = this.q; return turn(o, a, b, c, d, x, y, z); }
  /** A push in its own axes, at a place on it. */
  push(fx: number, fy: number, fz: number, x: number, y: number, z: number): void { const { f, m } = this; f[0] += fx; f[1] += fy; f[2] += fz; m[0] += y * fz - z * fy; m[1] += z * fx - x * fz; m[2] += x * fy - y * fx; }
  /** A place on it, in the town. */
  place(o: V, p: V): V { this.out(o, p[0], p[1], p[2]); o[0] += this.at[0]; o[1] += this.at[1]; o[2] += this.at[2]; return o; }
  /** How fast a place on it moves through the town. */
  speedOf(o: V, p: V): V { const w = this.w; this.out(o, w[1] * p[2] - w[2] * p[1], w[2] * p[0] - w[0] * p[2], w[0] * p[1] - w[1] * p[0]); o[0] += this.v[0]; o[1] += this.v[1]; o[2] += this.v[2]; return o; }
  private readonly t: V = [0, 0, 0];
  step(dt: number): void {
    const { f, m, w, v, at, q, inertia: I, t, mass } = this, k = Math.min(1, dt * 12); for (let i = 0; i < 3; i++) this.felt[i]! += (f[i]! / mass - this.felt[i]!) * k;
    this.out(t, f[0], f[1], f[2]); v[0] += (t[0] / mass) * dt; v[1] += (t[1] / mass - G) * dt; v[2] += (t[2] / mass) * dt;
    const a = m[0] - (I[2] - I[1]) * w[1] * w[2], b = m[1] - (I[0] - I[2]) * w[2] * w[0], c = m[2] - (I[1] - I[0]) * w[0] * w[1]; w[0] = clamp(w[0] + (a / I[0]) * dt, -30, 30); w[1] = clamp(w[1] + (b / I[1]) * dt, -30, 30); w[2] = clamp(w[2] + (c / I[2]) * dt, -30, 30);
    at[0] += v[0] * dt; at[1] += v[1] * dt; at[2] += v[2] * dt;
    const l = Math.hypot(w[0], w[1], w[2]), h = l * dt * 0.5, s = l > 1e-9 ? Math.sin(h) / l : dt * 0.5, e = Math.cos(h), [x, y, z, r] = q, X = w[0] * s, Y = w[1] * s, Z = w[2] * s; q[0] = x * e + r * X + y * Z - z * Y; q[1] = y * e + r * Y + z * X - x * Z; q[2] = z * e + r * Z + x * Y - y * X; q[3] = r * e - x * X - y * Y - z * Z;
    const n = 1 / Math.hypot(q[0], q[1], q[2], q[3]); q[0] *= n; q[1] *= n; q[2] *= n; q[3] *= n; f[0] = f[1] = f[2] = m[0] = m[1] = m[2] = 0;
  }
  /** Heading (0 toward -z, turning right adds), pitch (nose up adds) and bank (right wing down adds), radians. */
  attitude(o: V = [0, 0, 0]): V { const t = this.t; this.out(t, 0, 0, -1); const heading = Math.atan2(t[0], -t[2]), pitch = Math.asin(clamp(t[1], -1, 1)); this.out(t, 1, 0, 0); const rx = t[1]; this.out(t, 0, 1, 0); o[0] = heading; o[1] = pitch; o[2] = Math.atan2(-rx, t[1]); return o; }
  face(heading: number, pitch = 0, bank = 0): void { const [a, b, c] = [-heading / 2, pitch / 2, -bank / 2], sy = Math.sin(a), cy = Math.cos(a), sx = Math.sin(b), cx = Math.cos(b), sz = Math.sin(c), cz = Math.cos(c); /* y, then x, then z */ const q = this.q; q[0] = cy * sx * cz + sy * cx * sz; q[1] = sy * cx * cz - cy * sx * sz; q[2] = cy * cx * sz - sy * sx * cz; q[3] = cy * cx * cz + sy * sx * sz; }
}
function turn(o: V, a: number, b: number, c: number, d: number, x: number, y: number, z: number): V { const tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[0] = x + d * tx + b * tz - c * ty; o[1] = y + d * ty + c * tx - a * tz; o[2] = z + d * tz + a * ty - b * tx; return o; }
