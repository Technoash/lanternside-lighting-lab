// A body goes up steps by the line through them, as smooth as a ramp, and over nothing else. Built and run as tests/riders.test.ts is.
import assert from "node:assert/strict"; import { test } from "node:test"; import { glide } from "../src/town/glide.js";
const walk = (floor: (z: number) => number | null, z0: number, z1: number, v: number, on: boolean): number[] => { const dt = 1 / 60, out: number[] = []; let y = floor(z0)!; for (let z = z0; z < z1; z += v * dt) { const here = floor(z)!, to = on ? glide(0, z, 0, v, here, (_x, q, near) => { const h = floor(q); return h !== null && Math.abs(h - near) < 0.4 ? h : null; }) : here; y += (to - y) * Math.min(1, dt * 14); out.push(y); } return out; }, speeds = (l: number[]): [number, number] => { const s = l.slice(1).map((q, i) => (q - l[i]!) * 60); return [Math.min(...s), Math.max(...s)]; };
for (const [rise, going] of [[0.17, 0.27], [0.18, 0.24], [0.15, 0.3], [0.17, 0.25]] as const) for (const v of [1.2, 2.4, 5.5]) test(`stairs of ${rise} by ${going} at ${v} m/s, up and down`, () => {
  const N = 16, up = (z: number): number => Math.max(0, Math.min(N, Math.ceil(z / going))) * rise, down = (z: number): number => up(N * going - z), even = (v * rise) / going;
  for (const f of [up, down]) { const s = Math.sign(f(9) - f(-9)), a = speeds(walk(f, 0.9, N * going - 0.9, v, true).slice(12)), b = speeds(walk(f, 0.9, N * going - 0.9, v, false).slice(12)); assert.ok(a[0] * s > even * 0.45 || a[1] * s > even * 0.45); assert.ok(a[1] - a[0] < (b[1] - b[0]) * 0.55, `${a} against ${b}`); assert.ok(a[1] - a[0] < even * 1, `${a} for ${even}`); }
});
test("standing still, on the level, beside a drop or a wall's top, it is the floor itself", () => {
  const stair = (_x: number, z: number): number => Math.ceil(z / 0.27) * 0.17; assert.equal(glide(0, 1, 0, 0, stair(0, 1), stair), stair(0, 1)); assert.equal(glide(0, 0, 0, 2, 3, () => 3), 3);
  assert.equal(glide(0, -0.1, 0, 2, 3, (_x, z) => (z < 0 ? 3 : null)), 3); assert.equal(glide(0, -0.1, 0, 2, 3, (_x, z) => (z < 0 ? 3 : 3.6)), 3);
  const kerb = glide(0, -0.05, 0, 2, 0, (_x, z) => (z < 0 ? 0 : 0.14)); assert.ok(kerb > 0.03 && kerb < 0.08, `${kerb}`);
});
