// Plays the real audio graph into memory in headless Chrome and measures it. Under a minute.
//   node scripts/audio-measure.mjs          everything
//   node scripts/audio-measure.mjs clicks   only the parts whose name has this in it
import { open } from "./audio-shared.mjs";
const only = process.argv[2] ?? "", { page, base, trouble, version, close } = await open(); let bad = 0;
await page.goto(`${base}/package.json`); console.log(`Chrome ${version}`);
await page.evaluate(async () => {
  const [{ play, measureCost, RATE }, { defaultMix, band, channel, cue, layer }, { testBank, testCues }] = await Promise.all(["bench", "model/defaults", "testSounds"].map((n) => import(`/src/audio/${n}.ts`)));
  /** A mix that changes nothing: level, EQ, sends, ducks, window and limiter all out of the way. */
  const plain = (over = {}) => { const m = defaultMix(); m.output = "stereo"; m.ducks = []; m.hdr.on = false; m.hdr.top = 75; m.limiter.ceiling = -0.1; for (const c of m.channels) { c.eq = []; c.sends = {}; if (!c.effect) c.level = 0; c.spatial.air = 0; } return Object.assign(m, over); };
  const db = (x) => 20 * Math.log10(Math.max(x, 1e-9)), rms = (d, a, z) => { let s = 0; const i0 = Math.round(a * RATE), i1 = Math.round(z * RATE); for (let i = i0; i < i1; i++) s += d[i] * d[i]; return Math.sqrt(s / (i1 - i0)); }, ch = (p, i) => p.sound.getChannelData(i), of = (m, id) => m.channels.find((c) => c.id === id), peak = (d) => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  /** A pure 200 Hz tone, so that anything at the top end is a click. */
  const bank = () => testBank().samples("low", (r) => [Float32Array.from({ length: r }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 200 * i) / r))]), low = cue("low", { channel: "town", loud: 69, loop: true, fadeIn: 0.02, fadeOut: 0.05, max: 4, layers: [layer({ sounds: ["low"] })] }), cues = [...testCues(), low, { ...low, id: "low-direct", place: "direct" }];
  /** What is left above 3 kHz, at its loudest, against the loudest of the whole. */
  const clicks = (d, from = 0) => { const f = 3000, w = (2 * Math.PI * f) / RATE, al = Math.sin(w) / 1.414, c = Math.cos(w), a0 = 1 + al; let x = d; for (let k = 0; k < 3; k++) { const y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (((1 + c) / 2) * x[i] - (1 + c) * x1 + ((1 + c) / 2) * x2 + 2 * c * y1 - (1 - al) * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } x = y; } return db(peak(x.slice(from))) - db(peak(d.slice(from))); };
  Object.assign(window, { lab: { play, measureCost, RATE, plain, db, rms, ch, of, peak, bank, cues, clicks, band, channel, cue, layer, defaultMix, testBank, testCues } });
});
const part = async (name, f, arg) => { if (!name.includes(only)) return; const t = Date.now(), rows = await page.evaluate(f, arg); console.log(`\n${name}  (${((Date.now() - t) / 1000).toFixed(1)} s)`); for (const [what, got, ok] of rows) { if (ok === false) bad++; console.log(`  ${ok === undefined ? " " : ok ? "✓" : "✗"} ${what.padEnd(46)} ${got}`); } };

await part("levels", async () => {
  const { play, plain, db, rms, ch, bank, cues, of } = lab, out = [], at = async (id, o, mix = plain(), chans = 2) => play(0.6, { mix, bank: bank(), cues, channels: chans }, (t, e) => { if (!t) e.cue(id, o); }), show = (what, got, want, by = 0.2) => out.push([what, `${got.toFixed(2)} dB, expected ${want.toFixed(2)}`, Math.abs(got - want) <= by]);
  const base = -12 + 69 - 75; let p = await at("low-direct"); for (const s of [0, 1]) show(`straight through, ${s ? "right" : "left"}`, db(rms(ch(p, s), 0.3, 0.55)), base); const m = plain(); of(m, "town").level = -7; of(m, "master").level = -3; p = await at("low-direct", {}, m); show("channel -7 and master -3", db(rms(ch(p, 0), 0.3, 0.55)), base - 10);
  for (const metres of [1, 2, 4, 8, 16]) { p = await at("low", { at: { x: 0, y: 0, z: -metres } }); show(`${metres} m ahead, both sides together`, db(Math.hypot(rms(ch(p, 0), 0.3, 0.55), rms(ch(p, 1), 0.3, 0.55))), base - 20 * Math.log10(metres)); }
  p = await at("low", { at: { x: 2, y: 0, z: 0 } }); show("2 m to the right, right", db(rms(ch(p, 1), 0.3, 0.55)), base - 6.02); out.push(["2 m to the right, left", `${db(rms(ch(p, 0), 0.3, 0.55)).toFixed(0)} dB`, db(rms(ch(p, 0), 0.3, 0.55)) < -80]);
  const s = plain({ output: "5.1" }); p = await at("low", { at: { x: Math.sin(2.5), y: 0, z: -Math.cos(2.5) } }, s, 6); const six = [0, 1, 2, 3, 4, 5].map((i) => db(rms(ch(p, i), 0.3, 0.55))); out.push(["5.1, behind to the right: L R C LFE Ls Rs", six.map((x) => (x < -80 ? "off" : x.toFixed(1))).join(" "), six[5] > six[4] && six[4] > -80 && six[0] < -80 && six[3] < -80]); show("5.1, all speakers together", 10 * Math.log10(six.reduce((a, x) => a + 10 ** (x / 10), 0)), base);
  return out;
});

await part("head filter", async () => {
  const { play, plain, db, rms, ch } = lab, out = [], sums = {}; const mk = (fine) => { const m = plain({ output: "headphones" }); m.voices.fine = fine; return m; };
  for (const fine of [0, 24]) { let all = 0; for (let a = 0; a < 360; a += 30) { const r = (a * Math.PI) / 180, p = await play(0.5, { mix: mk(fine) }, (t, e) => { if (!t) e.cue("test-noise", { at: { x: 2 * Math.sin(r), y: 0, z: -2 * Math.cos(r) } }); }), L = rms(ch(p, 0), 0.2, 0.48), R = rms(ch(p, 1), 0.2, 0.48); all += L * L + R * R; if (fine && a % 90 === 0) out.push([`head filter at ${a}°, right minus left`, `${(db(R) - db(L)).toFixed(1)} dB`, a === 90 ? db(R) - db(L) > 6 : a === 270 ? db(L) - db(R) > 6 : Math.abs(db(R) - db(L)) < 2]); } sums[fine] = 10 * Math.log10(all / 12); }
  const gap = sums[24] - sums[0]; out.push(["louder than plain panning, all round", `${gap.toFixed(2)} dB`, Math.abs(gap) < 0.5]); return out;
});

await part("clicks", async () => {
  const { play, plain, bank, cues, ch, clicks, of, band, channel, db, peak } = lab, out = [], here = { at: { x: 0.6, y: 0, z: -1 } };
  const base = (o = {}) => plain({ output: "headphones", ...o }), edit = (f) => (e) => { const m = structuredClone(e.mix); f(m); e.load(m); };
  const run = async (what, act, mix = base(), before) => { let done = false; const p = await play(1, { mix, bank: bank(), cues }, (t, e) => { if (!t) { before?.(e); e.h = e.cue("low", here); } if (t >= 0.5 && !done) { done = true; act(e, t); } e.each?.(t); }), worst = Math.max(clicks(ch(p, 0), 9600), clicks(ch(p, 1), 9600)); out.push([what, `${worst.toFixed(0)} dB`, worst < -50]); };
  { const d = Float32Array.from({ length: 24000 }, (_, i) => (i < 12030 ? Math.sin((2 * Math.PI * 200 * i) / 48000) : 0)); out.push(["(what a hard cut measures)", `${clicks(d).toFixed(0)} dB`]); }
  await run("nothing done", () => {}); await run("stop", (e) => e.h.stop()); await run("stop at once", (e) => e.h.stop(0)); await run("mute", edit((m) => { of(m, "town").mute = true; })); await run("solo another", edit((m) => { of(m, "cars").solo = true; }));
  await run("fader down 40 dB", edit((m) => { of(m, "town").level = -40; })); await run("EQ band added", edit((m) => { of(m, "town").eq.push(band("peak", 250, 12, 1)); })); await run("EQ band moved", edit((m) => { of(m, "town").eq = [band("lowcut", 1200)]; }), (() => { const m = base(); of(m, "town").eq = [band("lowcut", 40)]; return m; })()); await run("EQ band's kind changed", edit((m) => { of(m, "town").eq = [band("notch", 200)]; }), (() => { const m = base(); of(m, "town").eq = [band("peak", 200, 6)]; return m; })());
  await run("compressor on", edit((m) => { Object.assign(of(m, "town").comp, { on: true, threshold: -40, ratio: 8, release: 0.3 }); })); await run("width to mono", edit((m) => { of(m, "town").spatial.width = 0; })); await run("channel put inside another", edit((m) => { of(m, "town").parent = "cars"; })); await run("channel deleted", edit((m) => { m.channels = m.channels.filter((c) => c.id !== "town"); })); await run("channel added", edit((m) => { m.channels.push(channel("extra", "Extra")); }));
  await run("headphones to stereo", edit((m) => { m.output = "stereo"; })); await run("head filter taken away", edit((m) => { m.voices.fine = 0; })); await run("whole other mix", (e) => e.load(lab.defaultMix())); await run("snapshot, at once", (e) => e.snapshot("menu", true), (() => { const m = base(); m.snapshots.find((s) => s.id === "menu").fadeIn = 0; return m; })());
  await run("stolen by four more", (e) => { for (let i = 0; i < 4; i++) e.cue("low", { at: { x: -1, y: 0, z: -1 } }); }); await run("made to wait, then back", (e, t) => { edit((m) => { m.voices.real = 1; m.trims["test-tone"] = 20; })(e); const h = e.cue("test-tone", here); e.each = (t) => { if (t < 0.7) e.kept ||= e.view()[0].why; else h.stop(0.1); }; }); 
  await run("dropped as too quiet, then back", (e) => { e.h.move({ x: 0, y: 0, z: -500 }); e.each = (t) => { if (t > 0.7) e.h.move(here.at); }; }); await run("jumped to the other side", (e) => e.h.move({ x: -1, y: 0, z: 0.4 })); await run("walls came down", (e) => { e.acoustics.blocked = 1; });
  await run("carried round the head, twice a second", (e) => { e.each = (t) => e.h.move({ x: Math.sin(t * 12.6), y: 0, z: -Math.cos(t * 12.6) }); }); await run("the same, plain stereo", (e) => { e.each = (t) => e.h.move({ x: Math.sin(t * 12.6), y: 0, z: -Math.cos(t * 12.6) }); }, base({ output: "stereo" }));
  const quiet = await play(0.5, { mix: base(), bank: bank(), cues }, (t, e) => { if (!t) e.h = e.cue("low", here); if (t > 0.2) e.h.stop(); }); out.push(["silence after a stop", `${db(peak(ch(quiet, 0).slice(-4800))).toFixed(0)} dB`, db(peak(ch(quiet, 0).slice(-4800))) < -100]); return out;
});

await part("limiter", async () => {
  const { play, plain, ch, peak, db, defaultMix, of } = lab, out = [];
  for (const [what, mix] of [["nine blasts and every fader up", (() => { const m = defaultMix(); m.hdr.on = false; for (const c of m.channels) c.level = 12; return m; })()], ["the same, loudness window on", (() => { const m = defaultMix(); for (const c of m.channels) c.level = 12; return m; })()], ["ceiling at -6", (() => { const m = plain({ limiter: { ceiling: -6, release: 0.1 } }); of(m, "town").level = 12; return m; })()]]) {
    const p = await play(1.2, { mix }, (t, e) => { if (!t) { e.cue("test-wash", { values: { rain: 1 } }); e.cue("test-motor", { at: { x: 1, y: 0, z: 0 }, values: { revs: 5000 } }); } if (Math.floor(t * 8) !== e.k) { e.k = Math.floor(t * 8); e.cue("test-blast", { at: { x: Math.sin(t * 9), y: 0, z: -1 } }); } }), top = db(Math.max(peak(ch(p, 0)), peak(ch(p, 1)))); out.push([what, `highest ${top.toFixed(3)} dB, ceiling ${mix.limiter.ceiling}, cut by up to ${(-p.engine.loudness.cut).toFixed(1)}`, top <= mix.limiter.ceiling + 0.001]); }
  return out;
});

await part("ducking and snapshots", async () => {
  const { play, plain, db, RATE, ch, bank, cues, cue, layer } = lab, out = [], N = 480; // Ten milliseconds, two whole waves of the tone.
  const mine = [...cues, cue("talk", { channel: "voice", loud: 65, loop: true, place: "direct", fadeOut: 0.02, layers: [layer({ sounds: ["test.noise"] })] }), cue("hum", { channel: "cars", loud: 66, loop: true, place: "direct", layers: [layer({ sounds: ["low"] })] })];
  const line = (p) => { const d = ch(p, 0), l = []; for (let i = 0; i + 1440 <= d.length; i += N) { let a = 0, b = 0; for (let k = 0; k < 1440; k++) { const w = (2 * Math.PI * 200 * (i + k)) / RATE; a += d[i + k] * Math.cos(w); b += d[i + k] * Math.sin(w); } l.push(db((2 * Math.hypot(a, b)) / 1440)); } return l; }, mean = (l, a, z) => l.slice(a * 100, z * 100).reduce((s, x) => s + x, 0) / ((z - a) * 100);
  for (const clarity of [1, 0.7, 0]) {
    const m = plain({ clarity }); m.ducks = [{ id: "d", on: true, by: "voice", of: "cars", db: -10, attack: 0.12, hold: 0.45, release: 0.9, threshold: -50 }];
    const l = line(await play(4, { mix: m, bank: bank(), cues: mine }, (t, e) => { if (!t) e.cue("hum"); if (t >= 1 && !e.h) e.h = e.cue("talk"); if (t >= 2 && e.h) e.h.stop(); })), before = mean(l, 0.5, 0.95), deep = mean(l, 1.5, 1.95) - before, want = -10 * clarity;
    out.push([`asked -10 dB, clarity ${clarity}: depth`, `${deep.toFixed(2)} dB, expected ${want.toFixed(1)}`, Math.abs(deep - want) < 0.4]); if (clarity !== 1) continue;
    const down = l.findIndex((x, i) => i > 95 && x - before < 0.95 * deep) * 10 - 1000, lift = l.findIndex((x, i) => i > 200 && x - before > deep + 0.5) * 10 - 2000, back = l.findIndex((x, i) => i > 200 && x - before > 0.05 * deep) * 10 - 2000; out.push(["95% down after (asked 120 ms)", `${down} ms`, down > 60 && down < 220], ["begins to rise after (asked 450 ms)", `${lift} ms`, lift > 400 && lift < 600], ["95% back after (asked 450 + 900 ms)", `${back} ms`, back > 1150 && back < 1550]);
  }
  const m = plain(), s = line(await play(4, { mix: m, bank: bank(), cues: mine }, (t, e) => { if (!t) e.cue("hum"); if (t >= 1) e.snapshot("indoors", t < 3); })); m.snapshots.find((x) => x.id === "indoors").channels.cars; const drop = mean(s, 2.2, 2.9) - mean(s, 0.5, 0.95); out.push(["snapshot: cars asked -5 dB", `${drop.toFixed(2)} dB`, Math.abs(drop + 5) < 0.3], ["snapshot: back again", `${(mean(s, 3.9, 3.97) - mean(s, 0.5, 0.95)).toFixed(2)} dB`, Math.abs(mean(s, 3.9, 3.97) - mean(s, 0.5, 0.95)) < 0.2]);
  return out;
});

await part("loudness window", async () => {
  const { play, plain, db, rms, ch, defaultMix } = lab, out = [], m = plain(); m.hdr = { ...defaultMix().hdr, top: 75, on: true };
  const p = await play(5, { mix: m }, (t, e) => { if (!t) e.cue("test-tone", { at: { x: -3, y: 0, z: 0 } }); if (t >= 1 && !e.b) { e.b = 1; e.cue("test-blast", { at: { x: 3, y: 0, z: 0 } }); } e.low = Math.min(e.low ?? 0, ...e.view().filter((v) => v.cue === "test-tone").map((v) => v.windowDb)); }); const L = (a, z) => db(rms(ch(p, 0), a, z)); out.push(["a steady tone while a blast goes off", `pushed down ${(L(1.05, 1.15) - L(0.5, 0.9)).toFixed(1)} dB`, L(1.05, 1.15) - L(0.5, 0.9) < -8], ["and four seconds later", `${(L(4.7, 4.95) - L(0.5, 0.9)).toFixed(1)} dB`, Math.abs(L(4.7, 4.95) - L(0.5, 0.9)) < 0.3]); return out;
});

await part("reverb", async () => {
  const { play, plain, db, RATE, ch, of } = lab, out = [];
  for (const seconds of [0.4, 1.2, 2.6]) { const m = plain(); of(m, "town").sends = { reverb: 0 }; const p = await play(seconds + 1, { mix: m }, (t, e) => { if (!t) { e.acoustics.place = { seconds, size: 1, damping: 20000, enclosed: 1 }; } if (t > 0.3 && !e.d) { e.d = 1; e.cue("test-tick", { at: { x: 0, y: 0, z: -1 } }); } }), d = ch(p, 0), e = (t) => { let s = 0; const i = Math.round(t * RATE); for (let k = 0; k < 2880; k++) s += d[i + k] ** 2; return 10 * Math.log10(s + 1e-15); }, a = 0.75, z = a + seconds * 0.5, got = (60 * (z - a)) / (e(a) - e(z)); out.push([`a tick in a room of ${seconds} s`, `rings ${got.toFixed(2)} s`, Math.abs(got / seconds - 1) < 0.2]); }
  const m = plain(); of(m, "town").sends = { reverb: 0 }; const wet = await play(3, { mix: m }, (t, e) => { if (!t) { e.acoustics.place = { seconds: 1.2, size: 1, damping: 20000, enclosed: 1 }; e.cue("test-noise", { at: { x: 0, y: 0, z: -1 } }); } if (t > 2.9) e.w = [e.meter("reverb").rms, e.meter("town").rms]; }); out.push(["steady noise, reverb against dry, send at 0", `${db(wet.engine.w[0] / wet.engine.w[1]).toFixed(1)} dB`]); return out;
});

await part("sounds that wait", async () => {
  const { play, plain, ch, rms } = lab, out = [], go = (away) => play(3, { mix: plain() }, (t, e) => { if (!t) e.h = e.cue("test-noise", { at: { x: 0, y: 0, z: -1 } }); if (away) { if (t > 0.5 && t < 1.7) { e.h.move({ x: 0, y: 0, z: -900 }); if (t > 1) e.off = e.view()[0].why; } else e.h.move({ x: 0, y: 0, z: -1 }); } }), a = await go(false), b = await go(true), x = ch(a, 0), y = ch(b, 0); let s = 0; for (let i = 96000; i < 134400; i++) s += x[i] * y[i]; s /= 38400 * rms(x, 2, 2.8) * rms(y, 2, 2.8);
  out.push(["while out of earshot", b.engine.off, b.engine.off === "too quiet"], ["back at the right moment (1 is exact)", s.toFixed(4), s > 0.98]);
  const m = lab.defaultMix(); m.voices.real = 12; m.voices.fine = 4; let most = 0, fine = 0, n = 0; const p = await play(4, { mix: m, cues: lab.testCues().map((c) => ({ ...c, max: 40 })) }, (t, e) => { for (let i = 0; i < 4; i++) { n++; e.cue(["test-tick", "test-step", "test-blast"][n % 3], { at: { x: Math.sin(n) * 9, y: 0, z: Math.cos(n * 1.7) * 9 }, values: { surface: "rock", speed: 2 } }); } const v = e.view().filter((x) => x.why === "playing"); most = Math.max(most, v.length); fine = Math.max(fine, v.filter((x) => x.fine).length); });
  out.push([`${n} cues in 4 s, limits 12 and 4`, `${most} playing at most, ${fine} with the head filter`, most <= 12 && fine <= 4], ["and every sample is a number", String(ch(p, 0).every(Number.isFinite)), ch(p, 0).every(Number.isFinite)], ["our own time for each frame of that", `${(p.ours / 240).toFixed(3)} ms`]); return out;
});

await part("a long run", async () => {
  const { play, defaultMix } = lab, marks = []; let from = performance.now(), n = 0; await play(60, { mix: defaultMix(), exact: false }, (t, e) => {
    if (!t) { e.cue("test-wash", { values: { rain: 1 } }); e.car = { x: 0, y: 0, z: 0 }; e.cue("test-motor", { follow: e.car, values: { revs: 3000 } }); } e.car.x = 30 * Math.sin(t); e.car.z = 30 * Math.cos(t); if (Math.random() < 0.3) { n++; e.cue(n % 5 ? "test-step" : "test-tick", { at: { x: Math.sin(n) * 6, y: 0, z: Math.cos(n) * 6 }, values: { surface: "rock", speed: 2 } }); } if (Math.floor(t) % 7 === 0) e.snapshot("menu", Math.floor(t) % 2 === 0);
    if (t >= (marks.length + 1) * 10 - 0.01) { marks.push(performance.now() - from); from = performance.now(); } }); return [[`a minute, ${n} cues, a car circling: each ten seconds took`, `${marks.map((x) => x.toFixed(0)).join(", ")} ms`, marks.at(-1) < marks[1] * 1.6]];
});

await part("cost", async () => {
  const { measureCost, defaultMix } = lab, c = await measureCost(), out = [["the mix with nothing playing", `${c.empty.toFixed(0)} µs a block (${(c.empty / 26.67).toFixed(1)}%)`], ["each sound with the head filter", `${c.fine.toFixed(2)} µs`], ["each sound, plain", `${c.plain.toFixed(2)} µs`]];
  for (const n of [8, 16, 32, 64]) { const x = c.empty + n * c.fine; out.push([`so ${n} with the head filter`, `${x.toFixed(0)} µs (${(x / 26.67).toFixed(1)}% of one core)`]); } const m = defaultMix(); for (const ch of m.channels) ch.comp.on = true; out.push(["the empty mix with a compressor on all nine", `${(await measureCost(m, 1, 2)).empty.toFixed(0)} µs`]); return out;
});
if (trouble.length) { bad++; console.log("\nPage said:", [...new Set(trouble)].join("\n")); }
await close(); console.log(bad ? `\n${bad} did not pass.` : "\nAll passed."); process.exit(bad ? 1 : 0);
