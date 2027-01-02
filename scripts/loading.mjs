// What the loading layer does on set ways through a town, with nothing drawn: how much is sent to the card, how much of that
// changes at once, how long choosing it takes, and how much of the light about the eye is from somewhere else.
//   node scripts/loading.mjs [world] [--only=walk,pan] [--json]
// Times are of this computer's processor. What the card makes of it, only a screen can say.
import fs from "node:fs";
import { open } from "../tests/pace/open.mjs";
const args = process.argv.slice(2), world = args.find((a) => !a.startsWith("--")) ?? "lanternside", only = args.find((a) => a.startsWith("--only="))?.slice(7).split(",");
/** Corners of a way, in metres; `speed` in metres a second; `pan` in turns a second; `fps`, and a frame that took `stutter` seconds in the middle. */
const WAYS = {
  lanternside: { walk: { at: [[-150, 1.7, 78], [-100, 1.7, 76.4]], speed: 1.4 }, run: { at: [[-150, 1.7, 78], [-60, 1.7, 75]], speed: 5 }, pan: { at: [[-120, 1.7, 77], [-119.9, 1.7, 77]], speed: 0.02, pan: 1 }, car: { at: [[-330, 1.7, 84], [330, 1.7, 60]], speed: 15 }, fast: { at: [[-330, 6, 84], [330, 6, 60]], speed: 60 }, slow: { at: [[-150, 1.7, 78], [-60, 1.7, 75]], speed: 5, fps: 5 }, stutter: { at: [[-330, 1.7, 84], [0, 1.7, 72]], speed: 15, stutter: 1.5 } },
};
/** Ways through a town of one's own stay out of the repository: lab/mine/ways.json, in the same form, by the town's name. */ const mine = new URL("../lab/mine/ways.json", import.meta.url); if (fs.existsSync(mine)) Object.assign(WAYS, JSON.parse(fs.readFileSync(mine, "utf8")));
const o = await open(world), { g } = o, { town, v } = g, cam = v.camera, realNow = process.hrtime.bigint, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let clock = performance.now(); performance.now = () => clock;
const ms = (f) => { const t = realNow(); f(); return Number(realNow() - t) / 1e6; };
const step = (e) => town.stream(e);
/** The height of the ground there, once its tile is in: a way's own heights are over it. */
const THREE = await import("three"), DOWN = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3(), floors = new Map();
const ground = (x, z) => { const key = `${Math.round(x / 2)} ${Math.round(z / 2)}`; let y = floors.get(key); if (y === undefined) { const h = town.cast(from.set(x, 25, z), DOWN, 60); if (!h) return floors.get("last") ?? 16; floors.set(key, (y = 25 - h.distance)); floors.set("last", y); } return y; };
v.camera.updateProjectionMatrix(); const F = new (await import("three")).Frustum(), M = new (await import("three")).Matrix4();
/** As the card is given it (gpu/worldPass.ts): what the camera faces, and in how many draws. */
const sent = () => { cam.updateMatrixWorld(true); F.setFromProjectionMatrix(M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const own = new Set([...town.tiles.values()].map((t) => t.group)), r = { tris: 0, draws: 0, building: 0, props: 0 }; const go = (x, tile) => { if (!x.visible) return; if (x.isMesh) { const inst = x.isInstancedMesh, n = inst ? x.count : 1; if (n && (!x.frustumCulled || F.intersectsObject(x))) { const c = x.geometry.index?.count ?? x.geometry.getAttribute("position").count, runs = x.geometry.userData.runs, k = runs ? runs.reduce((s, q) => s + q[1], 0) : c; const t = (k / 3) * n, d = runs ? runs.length : 1; r.tris += t; r.draws += d; if (tile) r.building += t; else if (inst) r.props += t; } } for (const c of x.children) go(c, tile || own.has(x)); }; go(town.root, false); return r; };
const swapped = new Map(); /** Bytes of matrices written since last asked. */ const written = () => { let b = 0, n = 0; for (const p of town.protos) for (const s of p.sets) for (const m of s.meshes) { const k = m.instanceMatrix.version; if (swapped.has(m) && swapped.get(m) !== k) { b += m.count * 64; n++; } swapped.set(m, k); } return { b, n }; };
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0; };
const rows = []; for (const [name, w] of Object.entries(WAYS[world] ?? {})) {
  if (only && !only.includes(name)) continue; const at = w.at;
  const [a, b] = at, long = Math.hypot(...a.map((c, k) => b[k] - c)), fps = w.fps ?? 20, n = Math.min(1200, Math.ceil((long / w.speed) * fps)), r = { tris: [], draws: [], building: [], props: [], cpu: [], bytes: [], stale: [], late: 0 };
  cam.position.set(...a); cam.position.y += ground(a[0], a[2]); for (let i = 0; i < 400 && (!town.idle || i < 30); i++) { clock += 50; step(cam.position); await sleep(5); } for (let i = 0; i < 200; i++) { clock += 50; step(cam.position); v.probes.schedule(cam.position, i, true); } written();
  let t = 0; const yaw0 = Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));
  for (let i = 0; i < n; i++) { const dt = w.stutter && i === n >> 1 ? w.stutter : 1 / fps; t += dt; clock += dt * 1000; const k = Math.min(1, (t * w.speed) / long); cam.position.set(...a.map((c, j) => c + (b[j] - c) * k)); cam.position.y += ground(cam.position.x, cam.position.z); cam.rotation.set(0, yaw0 + (w.pan ?? 0) * t * 6.2832, 0, "YXZ");
    r.cpu.push(ms(() => step(cam.position))); const s = sent(), x = written(); for (const key of ["tris", "draws", "building", "props"]) r[key].push(s[key]); r.bytes.push(x.b);
    v.probes.schedule(cam.position, 1000 + i, true); const age = v.probes.age; let old = 0; for (let j = 0; j < age.length; j++) if (age[j] >= 1e9) old++; r.stale.push(old); if (i % 20 === 0) await sleep(0); }
  const kb = (x) => Math.round(x / 1024); rows.push({ way: name, frames: n, "triangles k": Math.round(q(r.tris, 0.5) / 1e3), "most k": Math.round(q(r.tris, 1) / 1e3), "building k": Math.round(q(r.building, 0.5) / 1e3), "props k": Math.round(q(r.props, 0.5) / 1e3), draws: q(r.draws, 0.5), "most draws": q(r.draws, 1), "KB at once": kb(q(r.bytes, 1)), "KB a second": kb((r.bytes.reduce((x, y) => x + y, 0) / t)), "ms middle": +q(r.cpu, 0.5).toFixed(2), "ms 99%": +q(r.cpu, 0.99).toFixed(2), "ms worst": +q(r.cpu, 1).toFixed(2), "light from elsewhere": q(r.stale, 1) });
}
if (args.includes("--json")) console.log(JSON.stringify(rows)); else console.table(rows); process.exit(0);
