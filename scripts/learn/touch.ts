// What the hands as they are can do with a switch or button (two fingers out, the only pointing there is) and a door lever on a wall.
//   npx esbuild scripts/learn/touch.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/touch.mjs && node node_modules/.cache/touch.mjs <outdir> [stand,walk,sheets]
import fs from "node:fs";
import * as THREE from "three";
import { Person } from "../../src/town/person.js";
import { library } from "../../src/town/motion.js";
import { armsOf, wrist, LIMITS, type Wrist } from "../../src/town/hands.js";
import { handsOf } from "../../src/arms/fingers.js";
import { Waters } from "../../src/town/water.js";
import type { Sea } from "../../src/town/sea.js";
import type { Held } from "../../src/town/reach.js";
import { draw, flesh, png, tube, write, type Lump } from "../hands-see.js";

const V = (x = 0, y = 0, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z), F = 1 / 60, UP = V(0, 1, 0), DEG = 180 / Math.PI;
const calm = { time: 0, near: (x: number) => x > 400, at() { return { height: 0, bed: 0, breaking: 0, x: 0, z: 1, swell: 0 }; }, flow: () => [0, 0, 0] };
const town = { drawn: new Set(), mode: "rays", waters: new Waters([], calm as unknown as Sea), solids: { under: () => null, near: () => [], ray: () => null }, blocks: [], bodies: [], material: () => ({ rays: new THREE.MeshBasicMaterial() }), apart: () => {}, wall: () => null,
  floor(_x: number, _z: number, from: number, reach: number) { return from >= 0 && from <= reach ? { y: 0, mat: "" } : null; }, cast(p: THREE.Vector3, d: THREE.Vector3, reach: number) { if (d.y > -0.5) return null; const f = this.floor(p.x, p.z, p.y, reach); return f ? { distance: p.y, normal: V(0, 1, 0), mat: "" } : null; }, block: () => null };
const g = globalThis as unknown as Record<string, unknown>; g.document = { baseURI: "file:///" }; g.fetch = async (u: string) => { const b = fs.readFileSync(`public/${new URL(u).pathname.slice(1)}`); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
const rays = { placeAll: (l: unknown[]) => l.map(() => ({})) }, lib = await library();
type Sex = "f" | "m"; type Kind = "finger" | "lever";
async function make(sex: Sex): Promise<Person> { const p = new Person(sex === "f" ? 0 : 1, sex, town as never, rays as never, lib); await p.wear(sex === "f" ? "tank" : "tee"); return p; }
/** `side`: the point across from his middle, + his left. `az`: 0 ahead; 90 or 135 (degrees round to his side `hand`) with `d` the distance to the wall that way. */
interface Case { kind: Kind; h: number; d: number; side: number; az: number; hand: 0 | 1; walk?: boolean }
interface Out { reached: boolean; left: number; least: number; time: number; within: number; L: boolean; T: boolean; W: boolean; S: boolean; wr: [number, number, number]; elbow: number; uneasy: boolean; move: { shoulder: number; chest: number; hips: number; feet: number; turned: number }; rest: number; quick: number; turn: number; jolt: number; depthW: number; aim: number; who: string }
const BAR_OFF = 0.055; // a lever's middle stands this far off its wall
/** The end of the forefinger in the world. */
function tipOf(p: Person, k: 0 | 1): THREE.Vector3 { const h = handsOf(p.body)[k]; return h.tip[1]!.clone().applyMatrix4(p.fingers[k * 15 + 5]!).sub(h.wrist).applyQuaternion(p.Q[k ? 12 : 8]!).add(p.J[k ? 12 : 8]!); }
function gripOf(p: Person, k: 0 | 1): THREE.Vector3 | null { const M = new THREE.Matrix4(); return p.hands!.thing(k, M) ? V().setFromMatrixPosition(M) : null; }
function geometry(c: Case): { point: THREE.Vector3; n: THREE.Vector3; wallAt: number } {
  if (c.walk) { const n = V(c.hand ? -1 : 1, 0, 0); return { point: V(n.x * c.d, c.h, 0), n, wallAt: c.d }; }
  if (c.az) { const a = (c.az / DEG) * (c.hand ? -1 : 1), n = V(Math.sin(a), 0, Math.cos(a)); return { point: n.clone().multiplyScalar(c.d).setY(c.h), n, wallAt: c.d }; }
  return { point: V(c.side, c.h, c.d), n: V(0, 0, 1), wallAt: c.d };
}
function held(c: Case): Held { const lever = c.kind === "lever"; return { name: `wall ${c.kind}`, grasp: "bar", at: V(), axis: V(1, 0, 0), face: V(0, -1, 0), r: lever ? 0.0095 : 0.0045, spin: [-0.9, 0.9], gives: 0.3, slow: 0.45, ...(lever ? {} : { lever: 0 }) }; }
/** How the hand is asked to lie: as `Everyday`'s door lever for a lever; for a finger, the fingers along the way from the shoulder to the point and into the wall. */
function aim(p: Person, c: Case, h: Held, target: THREE.Vector3, n: THREE.Vector3): void {
  const k = c.hand, s = k ? -1 : 1, t = V().crossVectors(UP, n).multiplyScalar(k ? 1 : -1);
  if (c.kind === "lever") { h.axis.copy(t); h.face.copy(UP).negate().addScaledVector(n, 0.5); h.at.copy(target); return; }
  const way = target.clone().sub(p.J[k ? 10 : 6]!).normalize().add(n).normalize(), face = UP.clone().negate().addScaledVector(t, 0.6).addScaledVector(n, 0.4); face.addScaledVector(way, -face.dot(way)).normalize(); h.face.copy(face); h.axis.crossVectors(face, way).multiplyScalar(s);
  const grip = gripOf(p, k); h.at.copy(target); if (grip && h.at.lengthSq()) h.at.add(grip.sub(tipOf(p, k)).clampLength(0, 0.25)); else h.at.addScaledVector(way, -0.09);
}
/** Whether the hand lies along the way it was asked to: thumb's side of the palm from the axis given. */
async function run(p: Person, c: Case, shot?: (p: Person, when: string, o: Partial<Out>) => void): Promise<Out> {
  const k = c.hand, arm = armsOf(p.body)[k], a = k ? 10 : 6, G = geometry(c), W = {} as Wrist;
  p.ride = null; p.holding = null; p.walker.lead = null; for (const m of p.fingers) m.identity(); p.walker.talking = 0; p.daily.take(0, null); p.daily.take(1, null); p.walker.stance.ask("hang"); p.place(V(), 0);
  for (const s of (p.hands?.reach.side ?? []) as unknown as { tried: number; least: number; came: number; t: number; name: string }[]) { s.tried = 0; s.least = 0; s.came = 0; s.t = 1; s.name = ""; }
  const speed = c.walk ? 1.25 : 0, step = (): void => { p.walker.want.set(0, 0, speed); p.step(F, { x: 0, y: 0 }); };
  for (let i = 0; i < (c.walk ? 240 : 90); i++) step();
  const point = G.point.clone(); if (c.walk) point.z = p.at.z + 0.6 + 1.25 * F;
  const target = point.clone(); if (c.kind === "lever") target.addScaledVector(G.n, -BAR_OFF);
  const h = held(c), J = (i: number): THREE.Vector3 => p.J[i]!.clone().sub(c.walk ? p.at : V()), base = { s: J(a), c: J(2), h: J(0), f: [J(15), J(18)], yaw: p.yaw };
  const o: Out = { reached: false, left: 999, least: 999, time: -1, within: 0, L: false, T: false, W: false, S: false, wr: [0, 0, 0], elbow: 0, uneasy: false, move: { shoulder: 0, chest: 0, hips: 0, feet: 0, turned: 0 }, rest: -1, quick: 0, turn: 0, jolt: 0, depthW: 0, aim: 0, who: "" };
  let was: { h: THREE.Vector3; q: THREE.Quaternion; v: number } | null = null, let_ = -1, still = 0; const tmp = V();
  const chest = (): { h: THREE.Vector3; q: THREE.Quaternion } => { const i = p.Q[2]!.clone().invert(); return { h: p.J[a + 2]!.clone().sub(p.J[2]!).applyQuaternion(i), q: i.multiply(p.Q[a + 2]!) }; };
  { const x = chest(); was = { ...x, v: 0 }; }
  const limit = c.walk ? 1.4 : 2.0;
  for (let i = 0; i < 400; i++) {
    const t = i * F, asking = let_ < 0;
    if (asking) { aim(p, c, h, target, G.n); if (i === 0 && c.kind === "finger") h.at.copy(target).addScaledVector(target.clone().sub(p.J[a]!).normalize().add(G.n).normalize(), -0.09); p.hands!.ask(k, h); }
    step();
    const at = chest(), v = at.h.distanceTo(was!.h) / F, tu = at.q.angleTo(was!.q) * DEG; o.quick = Math.max(o.quick, v); o.turn = Math.max(o.turn, tu); o.jolt = Math.max(o.jolt, Math.abs(v - was!.v)); if ((v > 5 || tu > 25 || Math.abs(v - was!.v) > 2.5) && !o.who.includes("S:")) o.who += ` S:${asking ? "reaching" : "letting go"} at ${t.toFixed(2)}s`; was = { ...at, v };
    const w = wrist(arm, k, p.J, p.Q, W), grip = gripOf(p, k);
    if (asking) {
      const dist = (c.kind === "finger" ? tipOf(p, k).distanceTo(target) : grip ? grip.distanceTo(target) : 9) * 100; o.least = Math.min(o.least, dist); o.left = dist;
      if (dist <= 2) { o.within += F; if (o.time < 0) { o.time = t + F; o.reached = true; } }
      const M = LIMITS.most; if (w.flex <= M[0] + 1 || w.flex >= M[1] - 1 || w.side <= M[2] + 1 || w.side >= M[3] - 1 || w.turn <= M[4] + 1 || w.turn >= M[5] - 1) o.L = true;
      // Through his trunk or thighs (the body's own outline, person.ts), or past the wall.
      const sh = p.J[a]!, el = p.J[a + 1]!, wr = p.J[a + 2]!, hand = arm.hand, knuckle = hand.joint[6]!.clone().sub(hand.wrist).applyQuaternion(p.Q[a + 2]!).add(wr), tip = tipOf(p, k);
      const pts: [THREE.Vector3, number, string][] = [[sh.clone().lerp(el, 0.75), 0.03, "upper arm"], [el, 0.03, "elbow"], [el.clone().lerp(wr, 0.33), 0.028, "forearm"], [el.clone().lerp(wr, 0.66), 0.025, "forearm"], [wr, 0.02, "wrist"], [knuckle, 0.012, "hand"], [tip, 0, "fingertip"]];
      if (t > 0.45) for (const [q, r, name] of pts) { if (name !== "upper arm" && (p as unknown as { outOf(a: THREE.Vector3, r: number, s: number, o: THREE.Vector3): boolean }).outOf(q, -0.005, k ? -1 : 1, tmp) && tmp.length() > 0.01) { o.T = true; if (!o.who.includes("T:")) o.who += ` T:${name} ${(tmp.length() * 100).toFixed(0)}cm`; }
        if (!c.walk || Math.abs(q.z - point.z) < 2) { const past = q.dot(G.n) + r - G.wallAt; if (past > 0.012) { o.W = true; o.depthW = Math.max(o.depthW, past * 100); if (!o.who.includes("W:")) o.who += ` W:${name}`; } } }
      o.move.shoulder = Math.max(o.move.shoulder, J(a).distanceTo(base.s) * 100); o.move.chest = Math.max(o.move.chest, J(2).distanceTo(base.c) * 100); o.move.hips = Math.max(o.move.hips, J(0).distanceTo(base.h) * 100); o.move.feet = Math.max(o.move.feet, c.walk ? 0 : Math.max(J(15).distanceTo(base.f[0]!), J(18).distanceTo(base.f[1]!)) * 100); o.move.turned = Math.max(o.move.turned, Math.abs(p.yaw - base.yaw) * DEG);
      const touched = o.time >= 0 && t + F - o.time >= 0.3 - 1e-9;
      if (c.walk ? point.z - p.at.z < -0.6 || t > limit : touched || t >= limit) {
        o.wr = [w.flex, w.side, w.turn]; o.elbow = w.elbow; o.uneasy = w.flex < -35 || w.flex > 25 || w.side < -20 || w.side > 10 || w.turn < -45 || w.turn > 60; const along = arm.hand.along.clone().applyQuaternion(p.Q[a + 2]!); o.aim = Math.acos(THREE.MathUtils.clamp(along.dot(G.n), -1, 1)) * DEG;
        if (process.env.BENDS) { const h2 = arm.hand, at2 = (j: number, q: THREE.Vector3): THREE.Vector3 => q.clone().applyMatrix4(p.fingers[k * 15 + j]!); const out2: string[] = []; for (const f of [1, 2]) { const P = [h2.wrist.clone(), h2.joint[f * 3]!.clone(), at2(f * 3, h2.joint[f * 3 + 1]!), at2(f * 3 + 1, h2.joint[f * 3 + 2]!), at2(f * 3 + 2, h2.tip[f]!)], d = P.slice(1).map((q, n2) => q.clone().sub(P[n2]!)); out2.push([0, 1, 2].map((j) => (d[j]!.angleTo(d[j + 1]!) * DEG).toFixed(0)).join("/")); } console.log(`bends at touch, ${c.kind} h${c.h} d${c.d}: index ${out2[0]} middle ${out2[1]}`); }
        shot?.(p, "touch", o); let_ = i + 1;
      } else if (c.walk && o.time >= 0 && !o.wr[0] && dist <= 2) { shot?.(p, "touch", o); o.wr = [w.flex, w.side, w.turn]; }
    } else {
      if (v < 0.04 && i - let_ > 6) still++; else still = 0;
      if (still >= 10) { o.rest = (i - 9 - let_) * F; break; }
      if (i - let_ > 150) { o.rest = 9; break; }
    }
  }
  // A snap: more than a quick hand does in one frame.
  o.S = o.quick > 5 || o.turn > 25 || o.jolt > 2.5;
  return o;
}

const OUT = process.argv[2]!, parts = (process.argv[3] ?? "stand,walk,sheets").split(",");
const H = [0.3, 0.6, 0.9, 1.05, 1.2, 1.4, 1.7, 2.0], D = [0.25, 0.45, 0.65, 0.85, 1.1], SIDE = [-0.5, -0.25, 0, 0.25, 0.5], KINDS: Kind[] = ["finger", "lever"], SEX: Sex[] = ["f", "m"];
const hand = (side: number): 0 | 1 => (side > 0 ? 0 : 1), letter = (o: Out): string => (o.T ? "T" : o.W ? "W" : o.S ? "S" : o.L ? "L" : "-");
const cell = (o: Out): string => `${o.reached ? `ok ${o.time.toFixed(2)}s` : `${Math.min(999, o.left).toFixed(0)}cm`} ${letter(o)}`.padEnd(11);
const all: (Case & Out & { sex: Sex })[] = [], lines: string[] = [];
// ---- The checks, which can fail ----
{ let failed = 0; for (const kind of KINDS) for (const sex of SEX) { const p = await make(sex), far = await run(p, { kind, h: 1.2, d: 5, side: 0, az: 0, hand: 1 }); if (far.reached || far.left < 300) failed++; const c: Case = { kind, h: 1.2, d: 0.45, side: -0.25, az: 0, hand: 1 }, x = await run(await make(sex), c), y = await run(await make(sex), c), z = await run(p, c); const same = JSON.stringify(x) === JSON.stringify(y);
  if (!same) failed++; lines.push(`check ${kind} ${sex}: 5 m away ${far.reached ? "REACHED (wrong)" : "not reached"}, ${far.left.toFixed(0)} cm left; same case on two new persons ${same ? "identical" : "DIFFERS"}; on a used person: left ${z.left.toFixed(2)} against ${x.left.toFixed(2)} cm, time ${z.time.toFixed(2)} against ${x.time.toFixed(2)} s`); }
  console.log(lines.join("\n")); if (failed) { console.log("CHECK FAILED"); process.exit(1); } }
if (parts.includes("bends")) { for (const sex of SEX) for (const h of [0.9, 1.2, 1.7]) await run(await make(sex), { kind: "finger", h, d: h > 1.5 ? 0.25 : 0.45, side: -0.25, az: 0, hand: 1 }); process.exit(0); }
const persons = { f: await make("f"), m: await make("m") };
if (parts.includes("stand")) for (const kind of KINDS) for (const sex of SEX) {
  const p = persons[sex]; lines.push(`\n== ${kind}, ${sex === "f" ? "her" : "him"}, standing, facing the wall. rows: height m; columns: distance to wall m. "ok t" = within 2 cm after t s; "Ncm" = left over. T trunk/thigh, W wall, S snap, L wrist limit`);
  const one = async (c: Case): Promise<string> => { const o = await run(p, c); all.push({ ...c, ...o, sex }); return cell(o); };
  for (const side of SIDE) { lines.push(`\n point ${side === 0 ? "in front of his middle (right hand)" : `${Math.abs(side)} m to his ${side > 0 ? "left (left hand)" : "right (right hand)"}`}\n h\\d  ${D.map((d) => String(d).padEnd(11)).join(" ")}`); for (const h of H) { const row: string[] = []; for (const d of D) row.push(await one({ kind, h, d, side, az: 0, hand: hand(side) })); lines.push(` ${h.toFixed(2)} ${row.join(" ")}`); } }
  for (const az of [90, 135]) for (const k of [1, 0] as const) { lines.push(`\n point ${az === 90 ? "straight to his" : "45 degrees behind, on his"} ${k ? "right" : "left"} (distance is to the wall that way)`); for (const h of H) { const row: string[] = []; for (const d of D) row.push(await one({ kind, h, d, side: 0, az, hand: k })); lines.push(` ${h.toFixed(2)} ${row.join(" ")}`); } }
  console.log(`${kind} ${sex} done`); fs.writeFileSync(`${OUT}/table.txt`, lines.join("\n") + "\n"); fs.writeFileSync(`${OUT}/cases.json`, JSON.stringify(all));
}
if (parts.includes("walk")) { lines.push(`\n== walking past at 1.25 m/s, wall 0.45 m off; asked when the point is 0.6 m ahead, let go when 0.6 m behind. "kind body hand h: least cm, first touch s after asking, seconds within 2 cm, faults"`);
  for (const kind of KINDS) for (const sex of SEX) for (const k of [1, 0] as const) for (const h of H) { const c: Case = { kind, h, d: 0.45, side: 0, az: 0, hand: k, walk: true }, o = await run(persons[sex], c); all.push({ ...c, ...o, sex }); lines.push(`${kind.padEnd(6)} ${sex} ${k ? "right" : "left "} ${h.toFixed(2)}: least ${o.least.toFixed(1).padStart(6)} cm, ${o.time < 0 ? "never   " : `at ${o.time.toFixed(2)} s`}, within ${o.within.toFixed(2)} s, ${[o.T && "T", o.W && "W", o.S && "S", o.L && "L"].filter(Boolean).join("") || "-"} (hand ${o.quick.toFixed(1)} m/s, turn ${o.turn.toFixed(0)} deg/frame, jolt ${o.jolt.toFixed(1)})${o.who}`); }
  fs.writeFileSync(`${OUT}/table.txt`, lines.join("\n") + "\n"); fs.writeFileSync(`${OUT}/cases.json`, JSON.stringify(all)); console.log("walk done"); }
// ---- What it all comes to ----
{ const q = (l: number[], u: number): number => [...l].sort((a, b) => a - b)[Math.floor(u * (l.length - 1))] ?? NaN;
  const sum: string[] = ["\n== summary (standing)"];
  for (const kind of KINDS) for (const sex of SEX) { const l = all.filter((x) => x.kind === kind && x.sex === sex && !x.walk); if (!l.length) continue; const ok = l.filter((x) => x.reached), clean = ok.filter((x) => !x.T && !x.W && !x.S && !x.L);
    sum.push(`${kind} ${sex}: ${ok.length}/${l.length} touched, ${clean.length} with no fault; time ${q(ok.map((x) => x.time), 0).toFixed(2)}/${q(ok.map((x) => x.time), 0.5).toFixed(2)}/${q(ok.map((x) => x.time), 1).toFixed(2)} s; faults among touched: T ${ok.filter((x) => x.T).length}, W ${ok.filter((x) => x.W).length}, S ${ok.filter((x) => x.S).length}, L ${ok.filter((x) => x.L).length}, uneasy wrist ${ok.filter((x) => x.uneasy).length}`);
    for (const h of H) { const r = ok.filter((x) => x.h === h && x.az === 0); sum.push(`   h ${h.toFixed(2)}: touched ${r.length}/${l.filter((x) => x.h === h && x.az === 0).length} ahead (d ${[...new Set(r.map((x) => x.d))].sort().join(",") || "-"}; clean ${r.filter((x) => !x.T && !x.W && !x.S && !x.L).length}), side/behind ${ok.filter((x) => x.h === h && x.az !== 0).length}/${l.filter((x) => x.h === h && x.az !== 0).length}`); }
    const m = (f: (x: (typeof l)[number]) => number): string => Math.max(...l.map(f)).toFixed(1);
    sum.push(`   body moved at most while reaching, cm: shoulder ${m((x) => x.move.shoulder)}, chest ${m((x) => x.move.chest)}, hips ${m((x) => x.move.hips)}, feet ${m((x) => x.move.feet)}, turned ${m((x) => x.move.turned)} deg`);
    sum.push(`   letting go after a touch: rest ${q(ok.map((x) => x.rest), 0.5).toFixed(2)} s median, ${q(ok.map((x) => x.rest), 1).toFixed(2)} most; whole case: hand ${q(ok.map((x) => x.quick), 0.5).toFixed(1)}/${m((x) => x.quick)} m/s, turn ${q(ok.map((x) => x.turn), 0.5).toFixed(0)}/${m((x) => x.turn)} deg/frame, jolt ${q(ok.map((x) => x.jolt), 0.5).toFixed(1)}/${m((x) => x.jolt)}; fingers/hand from the wall's normal at touch ${q(ok.map((x) => x.aim), 0.5).toFixed(0)} deg median`);
    const who: Record<string, number> = {}; for (const x of ok) for (const n of x.who.matchAll(/([TW]):([a-z ]+)/g)) { const key = `${n[1]} ${n[2]!.trim()}`; who[key] = (who[key] ?? 0) + 1; } const when: Record<string, number> = {}; for (const x of ok) { const m2 = x.who.match(/S:(reaching|letting go) at ([0-9.]+)/); if (m2) { const key = `${m2[1]}${m2[1] === "reaching" ? (Number(m2[2]) < 0.1 ? ", first 0.1 s" : ", later") : ""}`; when[key] = (when[key] ?? 0) + 1; } } sum.push(`   first snap: ${JSON.stringify(when)}`); sum.push(`   what went through (first found, touched cases): ${JSON.stringify(who)}`); }
  lines.push(...sum); console.log(sum.join("\n")); fs.writeFileSync(`${OUT}/table.txt`, lines.join("\n") + "\n"); }
// ---- Sheets ----
if (parts.includes("sheets")) {
  const CW = 320, CH = 320;
  const sheet = async (name: string, picks: ((typeof all)[number] | undefined)[]): Promise<void> => {
    const rows: { t: string; px: Uint8Array[] }[] = [];
    for (const pick of picks) { if (!pick) continue; const c: Case = pick, G = geometry(c), k = c.hand; let done = false;
      await run(await make(pick.sex), c, (p) => { if (done) return; done = true;
        const f = flesh(p), t = V().crossVectors(UP, G.n), wallMid = G.point.clone().addScaledVector(G.n, 0.015);
        const wall: Lump = { at: new THREE.BoxGeometry(1.4, 2.3, 0.02).toNonIndexed().getAttribute("position").array, col: [0.55, 0.53, 0.48], m: new THREE.Matrix4().makeBasis(t, UP, G.n).setPosition(wallMid.clone().setY(1.15)) };
        const thing: Lump = c.kind === "lever" ? tube(G.point.clone().addScaledVector(G.n, -BAR_OFF).addScaledVector(t, -0.06), G.point.clone().addScaledVector(G.n, -BAR_OFF).addScaledVector(t, 0.06), 0.0095, [0.75, 0.75, 0.8]) : { at: new THREE.BoxGeometry(0.035, 0.035, 0.008).toNonIndexed().getAttribute("position").array, col: [0.9, 0.15, 0.1], m: new THREE.Matrix4().makeBasis(t, UP, G.n).setPosition(G.point.clone().addScaledVector(G.n, 0.004)) };
        const own = G.n.clone().multiplyScalar(-1), out = V().crossVectors(UP, G.n).multiplyScalar(k ? -1 : 1) /* his own side */, mid = V(0, 0.95, 0).add(G.point.clone().setY(0).multiplyScalar(0.5));
        const eye = (to: THREE.Vector3, d: THREE.Vector3, dist: number, fov: number): Uint8Array => draw({ at: to.clone().add(d.normalize().multiplyScalar(dist)), to, fov, w: CW, h: CH }, [f], [wall, thing]);
        const hnd = p.J[k ? 12 : 8]!.clone().addScaledVector(armsOf(p.body)[k].hand.along.clone().applyQuaternion(p.Q[k ? 12 : 8]!), 0.08);
        rows.push({ t: `${pick.sex} ${c.kind} h${c.h} d${c.d} s${c.side} ${pick.reached ? "touched" : `${pick.left.toFixed(0)}cm`} wrist ${pick.wr.map((x) => x.toFixed(0)).join("/")} ${letter(pick)}`, px: [eye(mid, out.clone().addScaledVector(UP, 0.08), 3.6, 36), eye(mid, own.clone().multiplyScalar(0.8).add(out).addScaledVector(UP, 0.35), 3.6, 36), eye(hnd, out.clone().addScaledVector(UP, 0.1), 0.75, 30), eye(hnd, UP.clone().addScaledVector(own, 0.15), 0.65, 30)] });
      }); }
    const W = 4 * CW, Ht = rows.length * CH, px = new Uint8Array(W * Ht * 3); rows.forEach((r, i) => { r.px.forEach((c, j) => { for (let y = 0; y < CH; y++) px.set(c.subarray(y * CW * 3, (y + 1) * CW * 3), ((i * CH + y) * W + j * CW) * 3); }); write(px, W, 6, i * CH + 6, r.t); }); fs.writeFileSync(`${OUT}/${name}.png`, png(W, Ht, px)); console.log(`${name}.png`);
  };
  const stand = all.filter((x) => !x.walk && x.az === 0), by = (kind: Kind, sex: Sex, filter: (x: (typeof all)[number]) => boolean, score: (x: (typeof all)[number]) => number): (typeof all)[number] | undefined => stand.filter((x) => x.kind === kind && x.sex === sex && filter(x)).sort((a, b) => score(a) - score(b))[0];
  const strain = (x: Out): number => (x.T || x.W || x.L ? 1000 : 0) + (x.uneasy ? 300 : 0) + Math.abs(x.wr[0]) + Math.abs(x.wr[1]) * 2 + x.left * 10;
  const each = (f: (k: Kind, s: Sex) => (typeof all)[number] | undefined): ((typeof all)[number] | undefined)[] => KINDS.flatMap((k) => SEX.map((s) => f(k, s)));
  await sheet("best", each((k, s) => by(k, s, (x) => x.reached, strain)));
  await sheet("typical", each((k, s) => by(k, s, (x) => x.h === (s === "f" ? 1.05 : 1.2) && x.d === 0.45 && x.side === -0.25, () => 0)));
  await sheet("lowest", each((k, s) => by(k, s, (x) => x.reached, (x) => x.h * 1e4 + strain(x))));
  await sheet("highest", each((k, s) => by(k, s, (x) => x.reached, (x) => -x.h * 1e4 + strain(x))));
}
