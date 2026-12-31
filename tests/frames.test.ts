// The moving floor: a body on a frame that rises, one that turns while it travels and one that brakes keeps its place in
// the frame to 2 mm, at 30 ticks a second and at 144, and can still walk across the floor meanwhile.
import assert from "node:assert/strict"; import { test } from "node:test"; import * as THREE from "three"; import { MeshBVH } from "three-mesh-bvh";
import { Frame, Frames, Rider } from "../src/town/frames.js";
const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), DOWN = V(0, -1, 0);
/** A deck 2.4 m by 10 m, its top at nought, with a wall across one end. */
const deck = (): MeshBVH => { const a = new THREE.BoxGeometry(2.4, 0.2, 10).translate(0, -0.1, 0), b = new THREE.BoxGeometry(2.4, 2, 0.1).translate(0, 1, 5.05), p = new Float32Array([...a.getAttribute("position").array, ...b.getAttribute("position").array]), n = a.getAttribute("position").count, g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setIndex([...a.index!.array, ...[...b.index!.array].map((i) => i + n)]); return new MeshBVH(g); };
type Way = (t: number, dt: number, s: { at: THREE.Vector3; yaw: number; v: number }) => void;
const WAYS: Record<string, Way> = {
  /** A lift: 1 m/s² up to 1 m/s, 12 m, and stops; then down again. */ rises: (t, dt, s) => { const up = t < 14, to = up ? 12 : 0, left = Math.abs(to - s.at.y), want = Math.min(1, Math.sqrt(2 * left)) * Math.sign(to - s.at.y); s.v += THREE.MathUtils.clamp(want - s.v, -dt, dt); s.at.y += s.v * dt; },
  /** A bus on a bend: 12 m/s, turning 20° a second. */ turns: (_t, dt, s) => { s.yaw += (20 * Math.PI / 180) * dt; s.at.x += Math.sin(s.yaw) * 12 * dt; s.at.z += Math.cos(s.yaw) * 12 * dt; },
  /** The same bus braking at 3 m/s² from 12 m/s, standing, and pulling away again. */ brakes: (t, dt, s) => { const want = t < 2 ? 12 : t < 7 ? 0 : 12; s.v += THREE.MathUtils.clamp(want - s.v, -3 * dt, 3 * dt); s.at.z += s.v * dt; },
};
function ride(way: string, rate: number, walk: boolean): { drift: number; walked: number; fell: boolean } {
  const frames = new Frames(), f = frames.add(new Frame("deck", deck())), leaf = frames.add(new Frame("leaf", null, "metal", f)), s = { at: V(3, 0, -7), yaw: 0.4, v: way === "brakes" ? 12 : 0 }, dt = 1 / rate; leaf.local.makeTranslation(0.5, 0, 0);
  const put = (): void => { f.local.makeRotationY(s.yaw).setPosition(s.at); }; put(); frames.step();
  const body = { at: V(0.3, 0, -3).applyMatrix4(f.now), goal: V(), yaw: s.yaw + 0.2, veer(): void {} }, r = new Rider(); body.goal.copy(body.at); frames.stand(r, body); assert.equal(r.frame, f, "stands on the deck to begin with"); const first = r.place.clone(); let drift = 0, fell = false;
  for (let i = 0; i < 10 * rate; i++) {
    WAYS[way]!(i * dt, dt, s); put(); frames.step(); frames.carry(r, body);
    // Its own step, as a walker has it: along the deck if asked, then down on to whatever is under it.
    if (walk) { const y = f.yaw; body.goal.x += Math.sin(y) * 0.5 * dt; body.goal.z += Math.cos(y) * 0.5 * dt; body.at.x = body.goal.x; body.at.z = body.goal.z; }
    const g = frames.cast(V(body.at.x, body.at.y + 0.75, body.at.z), DOWN, 4); if (!g) { fell = true; break; } const y = body.at.y + 0.75 - g.distance; body.at.y += (y - body.at.y) * (1 - Math.exp(-13 * dt)); body.goal.y = body.at.y;
    frames.stand(r, body); if (r.frame !== f) { fell = true; break; } drift = Math.max(drift, walk ? Math.hypot(r.place.x - first.x, r.place.y - first.y) : r.place.distanceTo(first));
  }
  assert.ok(V().setFromMatrixPosition(leaf.now).distanceTo(V(0.5, 0, 0).applyMatrix4(f.now)) < 1e-9, "what rides a frame goes with it");
  return { drift, walked: r.place.z - first.z, fell };
}
for (const way of Object.keys(WAYS)) for (const rate of [30, 144]) {
  test(`${way} at ${rate} a second: stood still, the body stays where it stood`, () => { const o = ride(way, rate, false); assert.ok(!o.fell, "still on it"); assert.ok(o.drift < 0.002, `moved ${(o.drift * 1000).toFixed(3)} mm in its frame`); });
  test(`${way} at ${rate} a second: walking, it crosses the floor in a straight line`, () => { const o = ride(way, rate, true); assert.ok(!o.fell, "still on it"); assert.ok(o.drift < 0.002, `strayed ${(o.drift * 1000).toFixed(3)} mm`); assert.ok(Math.abs(o.walked - 5) < 0.01, `walked ${o.walked.toFixed(3)} m of 5`); });
}
test("rays meet a frame where it is, and what rides it", () => {
  const frames = new Frames(), f = frames.add(new Frame("deck", deck())), wall = frames.add(new Frame("wall", new MeshBVH(new THREE.BoxGeometry(1, 2, 0.04).translate(0, 1, 0)), "metal", f)); f.local.makeRotationY(Math.PI / 2).setPosition(100, 5, 20); wall.local.makeTranslation(0, 0, -2); frames.step();
  const down = frames.cast(V(100, 6, 20), DOWN, 3); assert.ok(down && Math.abs(down.distance - 1) < 1e-6 && down.normal.y > 0.99 && down.frame === f);
  // The deck's own z lies along the world's x now: the wall across its end is at x = 105, the leaf at x = 98.
  const end = frames.cast(V(100, 5.5, 20), V(1, 0, 0), 9); assert.ok(end && Math.abs(end.distance - 5) < 1e-6 && end.normal.x < -0.99, JSON.stringify(end?.distance));
  const leaf = frames.cast(V(100, 5.5, 20), V(-1, 0, 0), 9); assert.ok(leaf && Math.abs(leaf.distance - 1.98) < 1e-6 && leaf.frame === wall, JSON.stringify(leaf?.distance));
  wall.solid = false; assert.equal(frames.cast(V(100, 5.5, 20), V(-1, 0, 0), 4), null);
  const p = V(); assert.ok(Math.abs(frames.near(V(100, 5.3, 20), 1, p)! - 0.3) < 1e-6 && Math.abs(p.y - 5) < 1e-6);
});
