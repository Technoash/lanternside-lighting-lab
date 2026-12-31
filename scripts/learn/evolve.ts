// L2. Evolution on the numbers of walking, jumping and climbing (src/town/tune.ts), marked by the courses of L1.
// Only the courses to work on are used here; the held-out ones are for run.ts, once, at the end.
//   npx esbuild scripts/learn/evolve.ts --bundle --platform=node --format=esm --packages=external --log-level=error --outfile=node_modules/.cache/evolve.mjs
//   node node_modules/.cache/evolve.mjs screen <out.json>            each number a little up and a little down: which ones matter
//   node node_modules/.cache/evolve.mjs evolve <state.json> [gens]   carries on from the state if it is there; saved after every generation
//   node node_modules/.cache/evolve.mjs check <numbers.json> [first seed] [per kind]   one set of numbers over courses to work on
// FIXED='{"edgeSlow":0.8}' numbers held as given in every set. FIRST=1000 the first course seed. SEED=12345 for the draws. LAMBDA=16 sets a generation.
// A set that makes joints jump, feet go through, or the shoulders turn off the way more than as written loses marks for it (GUARD=0 for none).
// It stops by itself when ten generations have brought nothing. WORKERS=6 processes at once. PER=6 courses of a kind for each marking. ONLY=a,b,c the numbers to move (evolve).
import fs from "node:fs"; import { fork, type ChildProcess } from "node:child_process"; import { fileURLToPath } from "node:url";
import { N, tune, WRITTEN, type Tunable } from "../../src/town/tune.js";
import { body, go, type Go, Land, make } from "./course.js";
import { CLASS, type Kind, KINDS, rng } from "./terrain.js";

type Numbers = Partial<Record<Tunable, number>>; interface Job { id: number; numbers: Numbers; first: number; per: number }
interface Mark { id: number; score: number; crossed: number; byKind: Record<string, number>; found: Record<string, number> }
/** How far each number may go from what is written: most a third either way; the ones that could make a jump float, less. */
const SPAN: Partial<Record<Tunable, [number, number]>> = { airRate: [0.85, 1.1], runPush: [0.95, 1.15], leapPush: [0.95, 1.2], aboutBack: [-0.8, -0.2], mountRise: [0, 0.15], reachMore: [0, 0.12], edgeReach: [0.25, 1.1], grip: [8, 20] };
const NAMES = Object.keys(WRITTEN) as Tunable[], span = (k: Tunable): [number, number] => SPAN[k] ?? [WRITTEN[k] * 0.65, WRITTEN[k] * 1.35];
/** From -1..1 to the number: nothing is what is written. */
const real = (k: Tunable, x: number): number => { const [lo, hi] = span(k), d = Math.max(lo, Math.min(hi, BASE[k] ?? WRITTEN[k])), u = Math.max(-1, Math.min(1, x)); return u >= 0 ? d + u * (hi - d) : d + u * (d - lo); };

/* BASE=<numbers.json>: where the search begins and what the numbers not moved are held at. EKINDS=a,b: only those kinds of course are marked. */ const BASE = (process.env.BASE ? JSON.parse(fs.readFileSync(process.env.BASE, "utf8")) : {}) as Numbers, EKINDS = process.env.EKINDS?.split(",") ?? null, FIXED = JSON.parse(process.env.FIXED ?? "{}") as Numbers, FIRST = Number(process.env.FIRST ?? 1000), GUARD = Number(process.env.GUARD ?? 1);
const land = new Land(); let people: { f: Awaited<ReturnType<typeof body>>; m: Awaited<ReturnType<typeof body>> } | null = null;
async function mark(job: Job): Promise<Mark> {
  people ??= { f: await body("f", land), m: await body("m", land) }; tune({ ...BASE, ...job.numbers, ...FIXED }); const rows: Go[] = [];
  for (const kind of KINDS) { if (kind === "exam" || (EKINDS ? !EKINDS.includes(kind) : CLASS[kind] === "situ")) continue; for (let i = 0; i < job.per; i++) for (const sex of ["f", "m"] as const) rows.push(go(land, people[sex], make(kind as Kind, job.first + i, sex))); }
  const mean = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length), byKind: Record<string, number> = {}, found: Record<string, number> = {};
  for (const k of KINDS) { const l = rows.filter((r) => r.kind === k); if (l.length) byKind[k] = mean(l.map((r) => r.score)); } for (const m of Object.keys(rows[0]!.found)) found[m] = mean(rows.map((r) => r.found[m as keyof Go["found"]])); found.twist = mean(rows.map((r) => r.more.twist ?? 0));
  return { id: job.id, score: mean(rows.map((r) => r.score)), crossed: mean(rows.map((r) => (r.crossed ? 1 : 0))), byKind, found };
}

const [cmd, a1, a2, a3] = process.argv.slice(2);
if (cmd === "worker") { // One at a time, as they are sent. A first seed above 900000 is refused: those are not for this.
  let busy: Promise<void> = Promise.resolve(); process.on("message", (job: Job) => { busy = busy.then(async () => { if (job.first >= 900000) throw new Error("held-out courses are not for evolution"); process.send!(await mark(job)); }); });
} else {
  const W = Number(process.env.WORKERS ?? 6), PER = Number(process.env.PER ?? 6), me = fileURLToPath(import.meta.url), kids: ChildProcess[] = Array.from({ length: W }, () => fork(me, ["worker"]));
  const waiting = new Map<number, (m: Mark) => void>(); let next = 0; for (const k of kids) k.on("message", (m: Mark) => { waiting.get(m.id)?.(m); waiting.delete(m.id); });
  /** Many sets of numbers marked, as many at once as there are workers. */
  const all = async (sets: Numbers[], first = FIRST, per = PER): Promise<Mark[]> => { const out: Mark[] = new Array(sets.length); let at = 0; await Promise.all(kids.map(async (kid) => { while (at < sets.length) { const i = at++, id = next++; out[i] = await new Promise<Mark>((done) => { waiting.set(id, done); kid.send({ id, numbers: sets[i]!, first, per } satisfies Job); }); } })); return out; };
  const stop = (): void => { for (const k of kids) k.kill(); };
  if (cmd === "screen") {
    const sets: Numbers[] = [{}]; for (const k of NAMES) for (const x of [-0.5, 0.5]) sets.push({ [k]: real(k, x) }); const got = await all(sets), base = got[0]!.score, rows = NAMES.map((k, i) => ({ name: k, written: WRITTEN[k], low: real(k, -0.5), high: real(k, 0.5), down: got[1 + i * 2]!.score - base, up: got[2 + i * 2]!.score - base })).sort((a, b) => Math.max(b.down, b.up) - Math.max(a.down, a.up));
    console.log(`as written: ${base.toFixed(2)} over ${PER} of a kind`); for (const r of rows) console.log(`${r.name.padEnd(12)} ${String(r.written).padStart(6)}  at ${r.low.toFixed(3).padStart(7)}: ${(r.down >= 0 ? "+" : "") + r.down.toFixed(2)}   at ${r.high.toFixed(3).padStart(7)}: ${(r.up >= 0 ? "+" : "") + r.up.toFixed(2)}`); if (a1) fs.writeFileSync(a1, JSON.stringify({ base, rows }));
  } else if (cmd === "check") {
    const numbers = JSON.parse(fs.readFileSync(a1!, "utf8")) as Numbers, [was, now] = await all([{}, numbers], Number(a2 ?? 1000), Number(a3 ?? PER)); console.log(`as written ${was!.score.toFixed(2)} (crossed ${(was!.crossed * 100).toFixed(0)}%)   with these numbers ${now!.score.toFixed(2)} (crossed ${(now!.crossed * 100).toFixed(0)}%)`);
    for (const k of Object.keys(was!.byKind)) console.log(`  ${k.padEnd(13)} ${was!.byKind[k]!.toFixed(1).padStart(5)} -> ${now!.byKind[k]!.toFixed(1).padStart(5)}`); for (const k of Object.keys(was!.found)) console.log(`  ${k.padEnd(13)} ${was!.found[k]!.toFixed(2).padStart(5)} -> ${now!.found[k]!.toFixed(2).padStart(5)}`);
  } else if (cmd === "evolve") {
    // Evolution with a spread of its own for every number (the plain, uncorrelated kind of CMA-ES): sixteen tries a generation, the better half make the next.
    const file = a1 ?? "../runs/l2-state.json", gens = Number(a2 ?? 40), names = (process.env.ONLY ? process.env.ONLY.split(",") : NAMES) as Tunable[], n = names.length, lam = Number(process.env.LAMBDA ?? 16), mu = lam >> 1;
    const w = Array.from({ length: mu }, (_, i) => Math.log(mu + 0.5) - Math.log(i + 1)), ws = w.reduce((a, b) => a + b, 0); for (let i = 0; i < mu; i++) w[i]! /= ws; const mueff = 1 / w.reduce((a, b) => a + b * b, 0);
    const cs = (mueff + 2) / (n + mueff + 5), ds = 1 + 2 * Math.max(0, Math.sqrt((mueff - 1) / (n + 1)) - 1) + cs, cc = (4 + mueff / n) / (n + 4 + (2 * mueff) / n), c1 = ((n + 2) / 3) * (2 / ((n + 1.3) ** 2 + mueff)), cmu = Math.min(1 - c1, ((n + 2) / 3) * ((2 * (mueff - 2 + 1 / mueff)) / ((n + 2) ** 2 + mueff))), chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
    interface State { names: Tunable[]; gen: number; mean: number[]; sigma: number; C: number[]; ps: number[]; pc: number[]; best: { score: number; x: number[] }; base: number; was?: Record<string, number>; bestAt?: number; log: { gen: number; best: number; mean: number; sigma: number }[]; seed: number }
    let S: State; if (fs.existsSync(file)) { S = JSON.parse(fs.readFileSync(file, "utf8")); if (S.names.join() !== names.join()) throw new Error("the state is for other numbers"); } else { const b0 = (await all([{}]))[0]!, base = b0.score; S = { was: b0.found, bestAt: 0, seed: Number(process.env.SEED ?? 12345), names, gen: 0, mean: names.map(() => 0), sigma: 0.3, C: names.map(() => 1), ps: names.map(() => 0), pc: names.map(() => 0), best: { score: base, x: names.map(() => 0) }, base, log: [] }; console.log(`as written: ${base.toFixed(2)}`); }
    const numbers = (x: number[]): Numbers => Object.fromEntries(names.map((k, i) => [k, real(k, x[i]!)]));
    for (; S.gen < gens; S.gen++) {
      const r = rng(S.seed + S.gen * 7919), gauss = (): number => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r()), zs: number[][] = [], xs: number[][] = [];
      for (let k = 0; k < lam; k++) { const z = names.map(() => gauss()); zs.push(z); xs.push(z.map((v, i) => Math.max(-1, Math.min(1, S.mean[i]! + S.sigma * Math.sqrt(S.C[i]!) * v)))); }
      const got = await all(xs.map(numbers)); if (GUARD && S.was) for (const g of got) g.score -= GUARD * (20 * Math.max(0, g.found.jolt! / S.was.jolt! - 1) + 20 * Math.max(0, g.found.through! / S.was.through! - 1) + 2 * Math.max(0, g.found.twist! - S.was.twist! - 1)); const order = got.map((g, i) => [g.score, i] as const).sort((a, b) => b[0] - a[0]); if (order[0]![0] > S.best.score + 0.05) S.bestAt = S.gen; if (order[0]![0] > S.best.score) S.best = { score: order[0]![0], x: xs[order[0]![1]]! };
      const old = S.mean.slice(); S.mean = names.map((_, i) => order.slice(0, mu).reduce((a, [, k], j) => a + w[j]! * xs[k]![i]!, 0)); const y = S.mean.map((m, i) => (m - old[i]!) / S.sigma);
      S.ps = S.ps.map((p, i) => (1 - cs) * p + Math.sqrt(cs * (2 - cs) * mueff) * (y[i]! / Math.sqrt(S.C[i]!))); const pl = Math.hypot(...S.ps), hs = pl / Math.sqrt(1 - (1 - cs) ** (2 * (S.gen + 1))) / chi < 1.4 + 2 / (n + 1) ? 1 : 0;
      S.pc = S.pc.map((p, i) => (1 - cc) * p + hs * Math.sqrt(cc * (2 - cc) * mueff) * y[i]!); S.C = S.C.map((c, i) => (1 - c1 - cmu) * c + c1 * (S.pc[i]! ** 2 + (1 - hs) * cc * (2 - cc) * c) + cmu * order.slice(0, mu).reduce((a, [, k], j) => a + w[j]! * ((xs[k]![i]! - old[i]!) / S.sigma) ** 2, 0));
      S.sigma = Math.min(0.5, S.sigma * Math.exp((cs / ds) * (pl / chi - 1))); S.log.push({ gen: S.gen, best: order[0]![0], mean: got.reduce((a, g) => a + g.score, 0) / lam, sigma: S.sigma });
      fs.writeFileSync(file + ".tmp", JSON.stringify({ ...S, gen: S.gen + 1 })); fs.renameSync(file + ".tmp", file); console.log(`generation ${S.gen}: best ${order[0]![0].toFixed(2)}, all ${(got.reduce((a, g) => a + g.score, 0) / lam).toFixed(2)}, best ever ${S.best.score.toFixed(2)} (as written ${S.base.toFixed(2)}), spread ${S.sigma.toFixed(3)}`);
      if (S.gen - (S.bestAt ?? 0) >= 10) { console.log(`nothing gained in ten generations: stopped at ${S.gen}`); S.gen++; break; }
    }
    fs.writeFileSync(file.replace(/\.json$/, "-best.json"), JSON.stringify({ ...BASE, ...numbers(S.best.x), ...FIXED }, null, 1)); fs.writeFileSync(file.replace(/\.json$/, "-mean.json"), JSON.stringify({ ...BASE, ...numbers(S.mean), ...FIXED }, null, 1)); console.log(`RESULT generations ${S.gen}, as written ${S.base.toFixed(2)}, best ever ${S.best.score.toFixed(2)}, last generation's mean ${S.log[S.log.length - 1]?.mean.toFixed(2)}`);
  }
  stop(); void N;
}
