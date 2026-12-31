// L1. Today's movement over the courses, without a browser: the score to beat and the list of faults.
//   npx esbuild scripts/learn/run.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/run.mjs
//   node node_modules/.cache/run.mjs tune [per kind] [out.json]            KINDS=stairs,gap  only those
//   node node_modules/.cache/run.mjs held [per kind] [out.json]            WHY="..." must say what for: every use is written to runs/heldout-uses.log
//   node node_modules/.cache/run.mjs sheet <kind> <seed> <f|m> <file.png>  twelve moments, from behind and from the side
//   node node_modules/.cache/run.mjs film  <kind> <seed> <f|m> <file.mp4>  from behind and from the side, side by side
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import { Look, sheet, Skin, v3 } from "../yard.js";
import { AIMS, body, go, type Go, Land, make, type Measure, SAYS, set } from "./course.js";
import { CLASS, type Kind, KINDS, USUAL } from "./terrain.js";
import { boatTable, WET } from "./moving.js";

const [cmd = "tune", a1, a2, a3, a4] = process.argv.slice(2), land = new Land();
/** The courses that start in water have ground of their own: a body is given swimming only where there is water. */
const wet = new Land(); Object.assign(wet, { waters: WET }); const groundOf = (kind: string): Land => (kind === "sWaterBoat" ? wet : land);
const people = new Map<string, Awaited<ReturnType<typeof body>>>(), who = async (sex: "f" | "m", on: Land) => { const k = `${sex}${on === wet}`; let p = people.get(k); if (!p) people.set(k, (p = await body(sex, on))); return p; };

export function table(rows: Go[]): string {
  const out: string[] = [], pct = (l: Go[]): string => (l.length ? `${Math.round((100 * l.filter((r) => r.crossed).length) / l.length)}%` : "-"), mean = (l: number[]): number => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0), M = Object.keys(AIMS) as Measure[];
  const all = rows, exam = rows.filter((r) => r.cls === "exam"); rows = rows.filter((r) => r.cls !== "exam"); /* the long exam course is told of on its own line, and is no part of the score */
  out.push(`score ${mean(rows.map((r) => r.score)).toFixed(1)} of 100 over ${rows.length} goes   |   crossed as asked: on foot ${pct(rows.filter((r) => r.cls === "foot"))} (aim 95), single things ${pct(rows.filter((r) => r.cls === "single"))} (aim 90), three in a row ${pct(rows.filter((r) => r.cls === "chain"))} (aim 80), feel ${pct(rows.filter((r) => r.cls === "feel"))}`, "");
  const X = ["twist", "hipsOff", "bob"], xs = (l: Go[]): string => X.map((x) => (x === "bob" ? (100 * mean(l.map((r) => r.more[x] ?? 0))).toFixed(0) : mean(l.map((r) => r.more[x] ?? 0)).toFixed(0)).padStart(6)).join("");
  out.push(`${"kind".padEnd(13)} goes crossed score | ${M.map((m) => m.padStart(8)).join("")} | twist° hips° bob cm | why not (most often)`);
  for (const k of KINDS) { const l = rows.filter((r) => r.kind === k); if (!l.length) continue; const why = new Map<string, number>(); for (const r of l) if (!r.crossed) { const w = r.why.replace(/[0-9.]+/g, "#"); why.set(w, (why.get(w) ?? 0) + 1); } const top = [...why].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([w, n]) => `${n}× ${w}`).join("; ");
    out.push(`${k.padEnd(13)} ${String(l.length).padStart(4)} ${pct(l).padStart(7)} ${mean(l.map((r) => r.score)).toFixed(1).padStart(5)} | ${M.map((m) => mean(l.map((r) => r.found[m])).toFixed(2).padStart(8)).join("")} | ${xs(l)}  | ${top}`); }
  if (exam.length) out.push(`${"exam".padEnd(13)} ${String(exam.length).padStart(4)} ${pct(exam).padStart(7)} ${mean(exam.map((r) => r.score)).toFixed(1).padStart(5)} | ${M.map((m) => mean(exam.map((r) => r.found[m])).toFixed(2).padStart(8)).join("")} | got ${exam.map((r) => `${Math.round(r.progress * 100)}%`).join(" ")} of the way; ${[...new Set(exam.filter((r) => !r.crossed).map((r) => r.why))].join("; ")}`);
  out.push(`${"aim".padEnd(13)} ${"".padStart(18)} | ${M.map((m) => String(AIMS[m]).padStart(8)).join("")} |`, "");
  if (!rows.length) return out.join("\n");
  { const worst = (x: string): Go => rows.slice().sort((a, b) => (b.more[x] ?? 0) - (a.more[x] ?? 0))[0]!, f = rows.filter((r) => r.cls === "foot"), t = worst("twist"), b = worst("bob"); out.push(`square to the way they go (not in the score): shoulders off by ${mean(rows.map((r) => r.more.twist ?? 0)).toFixed(1)} degrees in the worst second of a go on average, on foot ${mean(f.map((r) => r.more.twist ?? 0)).toFixed(1)}; over 30 degrees in ${rows.filter((r) => (r.more.twist ?? 0) > 30).length} goes; worst ${(t.more.twist ?? 0).toFixed(0)} (${t.kind} ${t.seed} ${t.sex}); hips' height wanders ${(100 * mean(f.map((r) => r.more.bob ?? 0))).toFixed(1)} cm on foot, worst ${(100 * (b.more.bob ?? 0)).toFixed(0)} cm (${b.kind} ${b.seed} ${b.sex})`, ""); }
  // The faults, by how many marks each costs over all goes.
  const lost = M.map((m) => ({ m, lost: mean(rows.map((r) => (1 - r.marks[m]) * (50 / 6) * r.progress)), over: rows.filter((r) => r.found[m] > AIMS[m]).length, worst: rows.slice().sort((a, b) => b.found[m] - a.found[m])[0]! })); const notCrossed = mean(rows.map((r) => (r.crossed ? 0 : 50 - 20 * r.progress)));
  out.push("faults, by the marks they cost (of 100):", `  ${notCrossed.toFixed(1).padStart(5)}  not crossed as asked (${rows.filter((r) => !r.crossed).length} of ${rows.length} goes)`);
  for (const l of lost.sort((a, b) => b.lost - a.lost)) out.push(`  ${l.lost.toFixed(1).padStart(5)}  ${SAYS[l.m]}: over the aim of ${AIMS[l.m]} in ${l.over} goes; mean ${mean(rows.map((r) => r.found[l.m])).toFixed(2)}, worst ${l.worst.found[l.m].toFixed(1)} (${l.worst.kind} ${l.worst.seed} ${l.worst.sex})`);
  out.push("", `cost of a step of one body: ${mean(rows.map((r) => r.ms)).toFixed(3)} ms (the whole person as the game runs it)`);
  void all; return out.join("\n");
}

if (cmd === "tune" || cmd === "held") {
  const per = Number(a1 ?? 6), kinds = (process.env.KINDS ? process.env.KINDS.split(",") : process.env.CLS ? KINDS.filter((k) => process.env.CLS!.split(",").includes(CLASS[k])) : USUAL) as Kind[]; /* CLS=foot,feel: only kinds of those classes */
  if (cmd === "held") { if (!process.env.WHY) { console.log("held: say what for with WHY=..., it is written down. These courses are for the exam and never for tuning."); process.exit(64); } fs.mkdirSync("../runs", { recursive: true }); fs.appendFileSync("../runs/heldout-uses.log", `${new Date().toISOString()}\t${per} per kind\t${kinds.length} kinds\t${process.env.WHY}\n`); }
  const rows: Go[] = []; for (const one of set(cmd, per, kinds)) rows.push(go(groundOf(one.kind), await who(one.sex, groundOf(one.kind)), make(one.kind, one.seed, one.sex)));
  console.log(table(rows)); if (rows.some((r) => r.how !== undefined)) console.log(boatTable(rows)); if (a2) fs.writeFileSync(a2, JSON.stringify(rows));
  if (process.env.TELL) for (const r of rows) if (!r.crossed) console.log(`${r.kind} ${r.seed} ${r.sex}: ${r.why} | ${JSON.stringify(r.says)}`);
} else if (cmd === "sheet" || cmd === "film") {
  const kind = a1 as Kind, seed = Number(a2), sex = (a3 ?? "f") as "f" | "m", file = a4 ?? `${kind}-${seed}-${sex}.${cmd === "sheet" ? "png" : "mp4"}`, on = groundOf(kind), p = await who(sex, on), c = make(kind, seed, sex), skin = new Skin(p);
  if (!(kind in CLASS)) throw new Error(`no such kind: ${kind}`);
  if (cmd === "sheet") { // First a go to learn how long it takes, then the same go again with twelve moments drawn.
    const first = go(on, p, c), W = 220, H = 290, back = new Look(W, H, on.touch), side = new Look(W, H, on.touch), shots: [Uint8Array[], Uint8Array[]] = [[], []], many = 12; let next = 0;
    const from = Number(process.env.FROM ?? 0), to = Number(process.env.TO ?? first.secs), front = process.env.VIEW === "front" ? -1 : 1; /* FROM and TO: a stretch of it only; VIEW=front: the top row from the front */
    const r = go(on, p, c, (t, q) => { if (process.env.TRACE && t >= from && t <= to && Math.round(t * 60) % 3 === 0) { const P = q as any, f = (x: number): string => x.toFixed(2); console.log(`t ${f(t)} sp ${f(Math.hypot(P.walker.vel.x, P.walker.vel.z))} x ${f(P.at.x)} z ${f(P.at.z)} at.y ${f(P.at.y)} hips ${f(P.J[0].y)} sink ${f(P.sink)} give ${f(P.give)} short ${f(P.short)} down ${f(P.downhill)} stair ${f(P.walker.stair)} | L on ${P.planted[0].on ? 1 : 0} floor ${f(P.planted[0].floor)} rise ${f(P.planted[0].rise)} up ${f(P.planted[0].up)} ankle ${f(P.J[15].y)} | R on ${P.planted[1].on ? 1 : 0} floor ${f(P.planted[1].floor)} rise ${f(P.planted[1].rise)} up ${f(P.planted[1].up)} ankle ${f(P.J[18].y)} | act ${P.walker.act ?? "-"} clip ${P.walker.clip?.name}`); } if (c.moving && process.env.TRACE && t >= from && t <= to && Math.round(t * 60) % 3 === 0) { const i = on.decks.under(q.at), m = on.decks.list[i]; const l = m?.into(q.at); console.log(`      hips from point x ${((q as any).J[0].x - q.at.x).toFixed(2)} z ${((q as any).J[0].z - q.at.z).toFixed(2)} | deck ${m ? m.name : "-"}${l ? ` his place on it x ${l.x.toFixed(2)} z ${l.z.toFixed(2)} over ${l.y.toFixed(2)}` : ""} | decks ${on.decks.list.map((d) => `${d.name} at x ${d.pos.x.toFixed(2)} y ${d.pos.y.toFixed(2)} z ${d.pos.z.toFixed(2)}`).join(", ")}`); }
      if (t < from + (next + 0.5) * ((to - from) / many) || next >= many) return; next++; const mid = v3(q.at.x, q.at.y + 0.95, q.at.z), f = v3(Math.sin(q.yaw), 0, Math.cos(q.yaw)); back.aim(mid.clone().addScaledVector(f, -4.6 * front).setY(q.at.y + 1.9), mid, 2.5); shots[0].push(back.frame(skin).slice()); side.aim(mid.clone().add(v3(f.z * 4.8, 0.4, -f.x * 4.8)), mid, 2.5); shots[1].push(side.frame(skin).slice()); });
    sheet(file, [...shots[0], ...shots[1]], W, H, many); console.log(`${file}: ${kind} ${seed} ${sex} ${JSON.stringify(c.says)} | ${r.crossed ? "crossed" : r.why} | score ${r.score.toFixed(1)} | ${(Object.keys(AIMS) as Measure[]).map((m) => `${m} ${r.found[m].toFixed(2)}`).join(" ")}`);
  } else { // Cameras stand still and are moved on every few metres, so the ground is drawn only then.
    const W = 320, H = 300, back = new Look(W, H, on.touch), side = new Look(W, H, on.touch), raw = `${file}.rgb`, fd = fs.openSync(raw, "w"), row = new Uint8Array(W * 2 * H * 3); let at = v3(1e9, 0, 0), frames = 0;
    const r = go(on, p, c, (t, q) => { if (Math.round(t * 60) % 2) return; if (Math.hypot(q.at.x - at.x, q.at.z - at.z) > 1.6 || Math.abs(q.at.y - at.y) > 0.8) { at = q.at.clone(); const f = v3(Math.sin(q.yaw), 0, Math.cos(q.yaw)), mid = at.clone().addScaledVector(f, 0.8).setY(at.y + 0.9); back.aim(mid.clone().addScaledVector(f, -6.2).setY(at.y + 2.3), mid, 3.6); side.aim(mid.clone().add(v3(f.z * 7, 0.5, -f.x * 7)), mid, 3.6); }
      const A = back.frame(skin), B = side.frame(skin); for (let y = 0; y < H; y++) { row.set(A.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6); row.set(B.subarray(y * W * 3, (y + 1) * W * 3), y * W * 6 + W * 3); } fs.writeSync(fd, row); frames++; });
    fs.closeSync(fd); const k = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W * 2}x${H}`, "-r", "30", "-i", raw, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "30", "-preset", "veryfast", file]); if (k.status !== 0) console.log(String(k.stderr)); fs.unlinkSync(raw);
    console.log(`${file}: ${frames} frames | ${kind} ${seed} ${sex} ${JSON.stringify(c.says)} | ${r.crossed ? "crossed" : r.why} | score ${r.score.toFixed(1)}`);
  }
}
