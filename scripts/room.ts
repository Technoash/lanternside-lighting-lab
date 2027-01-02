// Is there room in the rays' tables for all there is? The lab's own shapes, put into the lab's own tables, with no card: one row after
// another, as the page does it, with everything out at once, which is more than anybody can bring about by playing. In the end the
// public town (or the one WORLD names), every vehicle, weapon and boat, the crowd, eight officers and two people in uniform must all have found a place.
import fs from "node:fs"; import * as THREE from "three";
import { KITS } from "../src/arms/kits.js";
import { KINDS as CRAFT } from "../src/air/craft.js";
import { aboard, crew } from "../src/craft/crew.js";
import { STUFF, traced } from "../src/craft/build.js";
import { Field } from "../src/craft/field.js";
import { shapeOf } from "../src/craft/models.js";
import { FAR, RAYS, thinned } from "../src/craft/thin.js";
import { needOf } from "../src/engine/rays/fit.js"; import { RayScene } from "../src/engine/rays/rayScene.js";
import { makePolice } from "../src/police/cars.js";
import { MOTORS, makeMotor } from "../src/police/motorbike.js";
import { BEAT } from "../src/police/police.js";
import { openWardrobe } from "../src/police/uniform.js"; import { openCloset } from "../src/clothes/dress.js"; import { openVest } from "../src/clothes/vest.js"; import { openAgain } from "../src/clothes/again.js";
import { Herd } from "../src/town/animals/stand.js";
import { makeBike, PARTS } from "../src/town/bicycle.js";
import { KINDS as BOATS, makeCraft } from "../src/town/boats/index.js";
import { driver, makeCar } from "../src/town/car.js";
import { Crowd } from "../src/town/crowd.js";
import { library } from "../src/town/motion.js";
import { Person } from "../src/town/person.js";
import type { Built, Manifest, Request } from "../src/town/types.js";
const G = globalThis as unknown as Record<string, unknown>; let answer: (m: { built?: Built[]; error?: string }) => void = () => {}; const file = (u: string): string => `public/${u.replace(/^file:\/+/, "").replace(/^\//, "")}`;
G.document = { baseURI: "file:///" }; G.self = G; G.postMessage = (m: never) => answer(m); G.fetch = async (u: string) => { const b = fs.readFileSync(file(String(u))); return { ok: true, status: 200, body: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }; };
await import("../src/town/tile.worker.js"); const ask = (r: Omit<Request, "id">): Promise<Built[]> => new Promise((done, fail) => { answer = (m) => (m.built ? done(m.built) : fail(new Error(m.error))); void (G.onmessage as (e: unknown) => void)({ data: { ...r, id: 1 } }); });
/** Another town than the public one, by its folder in public/. */ const WORLD = process.env.WORLD ?? "town"; /** A card that takes everything and keeps nothing. */ const nothing: unknown = new Proxy(() => nothing, { get: (_, k) => (k === "get" ? () => ({}) : k === Symbol.toPrimitive ? () => 1 : nothing), apply: () => nothing });
const M = JSON.parse(fs.readFileSync(`public/${WORLD}/town.json`, "utf8")) as Manifest;
const rays = new RayScene({ getContext: () => nothing, state: nothing, properties: { get: () => ({}) } } as never, { min: [-500, -50, -500], max: [500, 200, 500] }); rays.reserve(needOf(M, 77)); const inside = rays as unknown as Record<"nodeRows" | "triRows", { free: [number, number][] }>;
const left = (k: "nodeRows" | "triRows"): number => inside[k].free.reduce((s, [, n]) => s + n, 0), all = { n: left("nodeRows"), t: left("triRows") }; let full = 0; { const put = rays.placeAll.bind(rays); rays.placeAll = (l) => { const got = put(l); if (!got) full++; return got; }; }
let was = { ...all }, tris = 0; const told = (what: string): number => { const n = left("nodeRows"), t = left("triRows"), took = was.t - t; console.log(`   ${what.padEnd(44)} ${String(took).padStart(5)} triangle rows ${String(was.n - n).padStart(4)} node rows ${String(rays.triangles - tris).padStart(9)} triangles`); was = { n, t }; tris = rays.triangles; return took; };
{ const leafy = (n: string): { leafy?: "near" } => (/hedge/.test(n) ? {} : { leafy: "near" }), b = await ask({ url: `${WORLD}/${M.props.file}`, key: "", packs: M.protos.map((p) => ({ spec: p.near, rays: true, ...leafy(p.name) })), collide: false }); rays.placeAll(b.filter((x) => x.structure).map((x) => ({ structure: x.structure!, quant: x.quant }))); told("the town's trees and street furniture"); }
for (const t of M.tiles) { const [b] = await ask({ url: `${WORLD}/${t.file}`, key: "", packs: [{ spec: t, rays: true, leafy: "near" }], collide: false }); if (b!.structure) rays.place(b!.structure, b!.quant); } told(`all ${M.tiles.length} tiles of the town`);
type One = Parameters<RayScene["placeAll"]>[0][number]; const one = (o: One | null | undefined): void => { if (o) rays.place(o.structure, o.quant); };
{ for (const k of ["saloon", "hatch", "tall"] as const) one(makeCar(k).bodyRays); one(makeCar("saloon").wheelRays); const p = makeCar("saloon", false, true); rays.placeAll([p.bodyRays, p.door!.rays, p.steering!.rays]); await crew(); for (const w of [aboard!.him, aboard!.her]) one(driver(w, [0.1, 0.1, 0.1], [0.1, 0.1, 0.1]).rays); const b = makeBike(); for (const n of PARTS) one(b.rays[n]); told("cars, their drivers and bicycles"); }
for (const k of BOATS) for (const { piece } of Object.values(makeCraft(k).pieces)) one(piece.rays); told("every boat");
for (const k of CRAFT) { const s = shapeOf(k, aboard); rays.placeAll(s.joints.map((j) => traced(FAR.has(k) ? j.parts().map((x) => thinned(x, RAYS)) : j.parts(), (m, at) => (m === "fan" || STUFF[m] ? s.tone(m, [at[0] + j.at[0], at[1] + j.at[1], at[2] + j.at[2]]) : null))).filter((t) => t !== null)); } told("every aircraft");
for (const k of Object.values(KITS)) { const p = k().model.parts; if (p.length) rays.placeAll(p.map((x) => x.structure)); } told("every weapon, and what an officer holds"); new Herd(rays); told("animals");
const material = { rays: new THREE.MeshBasicMaterial() }, town = { drawn: new Set(), mode: "rays", material: () => material, cast: () => null } as never, surface = nothing as never, v = { rays, surface } as never; new Field(v, town); told("the airfield");
const lib = await library(), crowd = new Crowd(v, town, []); openWardrobe(); openCloset(); openVest(); openAgain(); await crowd.fill(lib, 0); told("four people of the street, walking");
{ const before = was; let mine = 0; for (const [k, f] of [["saloon", "marked"], ["tall", "marked"], ["hatch", "unmarked"]] as const) { const m = makePolice(k, f), r = m.rays; rays.placeAll([m.car.bodyRays, m.car.wheelRays, r.cabin, r.wheel, m.car.door!.rays, ...r.lens, ...(r.card ? [r.card] : [])]); } mine += told("police: the three cars");
  const m = makeMotor(() => [0.1, 0.1, 0.1]); rays.placeAll([...MOTORS.map((n) => m.rays[n]), ...m.lens]); mine += told("police: the motorbike"); await crowd.enlist(lib, BEAT); mine += told(`police: ${BEAT.length} officers on the beat`); console.log(`   the police in all: ${mine} of ${all.t} triangle rows, ${before.n - was.n} of ${all.n} node rows`); }
{ let worst = 0; for (const sex of ["f", "m"] as const) { const p = new Person(sex === "f" ? 0 : 1, sex, town, rays, lib, { under: () => 0, ahead: () => null }); for (const f of [...fs.readdirSync("public/town").filter((n) => n.startsWith(`body-${sex}-`)).map((n) => n.slice(7, -4)), ...new Set(BEAT.filter((b) => b.sex === sex).map((b) => b.fit))]) { await p.wear(f); worst = Math.max(worst, was.t - left("triRows")); } await p.groom(sex === "f" ? "long" : "crop"); told(`${sex === "f" ? "her" : "him"}, in the last of every outfit in turn`); } }
const n = left("nodeRows"), t = left("triRows"), run = (k: "nodeRows" | "triRows"): number => Math.max(0, ...inside[k].free.map(([, r]) => r)); console.log(`   left over: ${t} of ${all.t} triangle rows (longest run ${run("triRows")}), ${n} of ${all.n} node rows (longest run ${run("nodeRows")})`);
const bad = full > 0 || run("triRows") < 60 || run("nodeRows") < 12; console.log(`${bad ? "BAD " : "ok  "} ${full ? `${full} things found no room` : "everything found room, with a run left as long as another uniform needs"}`); process.exit(bad ? 1 : 0);
