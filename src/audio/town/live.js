// The town's steady sounds, worked out on the audio thread as they play, so none of them is a loop and none repeats.
// Plain JavaScript with no imports, like graph/processors.js. Nothing here allocates once it is running.
// Figures marked (m) are from measurements named in docs/AUDIO.md, the rest are guesses to be tuned by ear.
const TAU = Math.PI * 2, clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x), mix = (a, b, t) => a + (b - a) * t, gainOf = (db) => Math.exp(db * 0.11512925464970229), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" }), QUARTERS = [0, 1, 2, 3].map((i) => k(`q${i}`, 1, 0, 1));

let seeds = 0x2545f491;
class Dice {
  constructor() { seeds = (Math.imul(seeds, 1664525) + 1013904223) | 0; this.s = seeds | 1; }
  /** -1 to 1. */ white() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s * 4.656612873077393e-10; }
  /** 0 to 1. */ any() { return this.white() * 0.5 + 0.5; }
  between(a, b) { return a + (b - a) * this.any(); }
  /** Between two frequencies, as evenly as an ear would. */ pitch(a, b) { return a * (b / a) ** this.any(); }
}
/** Low, band and high from one filter whose corner may move at any time. */
class Filter {
  constructor(hz = 1000, q = 0.7) { this.a = 0; this.b = 0; this.low = 0; this.band = 0; this.high = 0; this.set(hz, q); }
  set(hz, q) { const g = Math.tan((Math.PI * clamp(hz, 8, sampleRate * 0.45)) / sampleRate); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  run(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.low = v2; this.band = v1 * this.k; this.high = x - v1 * this.k - v2; }
}
/** The gentlest filter there is: 6 dB an octave. */
const slope = (hz) => 1 - Math.exp((-TAU * hz) / sampleRate);
/** Equal power in every octave (Paul Kellet's filter). */
class Pink { constructor() { this.a = this.b = this.c = 0; } run(w) { this.a = 0.99765 * this.a + w * 0.099046; this.b = 0.963 * this.b + w * 0.2965164; this.c = 0.57 * this.c + w * 1.0526913; return (this.a + this.b + this.c + w * 0.1848) * 0.25; } }
/** Something that wanders about nought, rarely past 2 either way, at so many changes a second. Stepped once a block. */
class Drift { constructor(dice, hz) { this.dice = dice; this.set(hz); this.x = this.y = 0; } set(hz) { const a = 1 - Math.exp((-TAU * hz * 128) / sampleRate); this.a = a; this.up = 1.75 / Math.sqrt(a / 2); } next() { this.x += (this.dice.white() - this.x) * this.a; this.y += (this.x * this.up - this.y) * Math.min(1, this.a * 4); return this.y; } }
/** Many small knocks at once: each is one struck thing ringing down. */
class Knocks {
  constructor(most) { this.n = most; this.y1 = new Float64Array(most); this.y2 = new Float64Array(most); this.c1 = new Float64Array(most); this.c2 = new Float64Array(most); this.left = new Int32Array(most); this.to = new Int32Array(most); this.wait = new Int32Array(most); }
  /** `ring`: seconds to fall by 8.7 dB. `at`: samples into this block. */
  hit(channel, at, hz, ring, loud) { for (let i = 0; i < this.n; i++) if (!this.left[i]) { const w = (TAU * Math.min(hz, sampleRate * 0.42)) / sampleRate, r = Math.exp(-1 / (ring * sampleRate)); this.c1[i] = 2 * r * Math.cos(w); this.c2[i] = -r * r; this.y1[i] = 0; /* So the first sample out is loud * sin(w). */ this.y2[i] = (-loud * Math.sin(w)) / (r * r); this.left[i] = Math.ceil(ring * sampleRate * 7); this.to[i] = channel; this.wait[i] = at; return; } }
  add(out, gain) { for (let i = 0; i < this.n; i++) { if (!this.left[i]) continue; const d = out[this.to[i]], c1 = this.c1[i], c2 = this.c2[i]; let a = this.y1[i], b = this.y2[i]; const from = this.wait[i], n = Math.min(128, from + this.left[i]); this.wait[i] = 0; for (let j = from; j < n; j++) { const y = c1 * a + c2 * b; b = a; a = y; d[j] += y * gain; } this.left[i] -= n - from; this.y1[i] = a; this.y2[i] = b; } }
}
class Live extends AudioWorkletProcessor {
  constructor() { super(); this.dice = new Dice(); this.until = Infinity; this.port.onmessage = (e) => { this.until = e.data; }; }
  get on() { return currentTime < this.until; }
}

/** What rain is made of, by what it lands on. `low`, `high`: where the wash of far drops lies, in light rain and in heavy.
 *  `pitch`, `ring`: a near drop. `every`: near drops a second that can be told apart, light and heavy. `near`: how far they stand out, light and heavy, in dB. `plink`: share that also blow a bubble in standing water. */
const RAIN = {
  street: { low: [950, 240], high: [7500, 4800], pitch: [1500, 7500], ring: [0.0006, 0.0022], every: [70, 620], near: [2, -6], plink: 0.05, gain: 0.72 },
  leaves: { low: [500, 260], high: [4200, 3600], pitch: [420, 2600], ring: [0.0016, 0.0045], every: [45, 420], near: [4, -4], plink: 0, gain: 0.8 },
  roof: { low: [160, 90], high: [1500, 1300], pitch: [170, 1100], ring: [0.003, 0.009], every: [30, 300], near: [2, -5], plink: 0, gain: 1.02 },
  car: { low: [420, 230], high: [3200, 2600], pitch: [380, 2100], ring: [0.004, 0.014], every: [26, 230], near: [6, 0], plink: 0, gain: 0.62 },
  cloth: { low: [200, 130], high: [2300, 1900], pitch: [160, 780], ring: [0.004, 0.011], every: [24, 240], near: [6, 0], plink: 0, gain: 0.66 },
  glass: { low: [900, 500], high: [6500, 5200], pitch: [1100, 5200], ring: [0.0012, 0.005], every: [14, 170], near: [6, 0], plink: 0, gain: 0.72 },
};
class Rain extends Live {
  static get parameterDescriptors() { return [k("rain", 0, 0, 1), ...QUARTERS]; }
  constructor(o) { super(); this.is = RAIN[o.processorOptions.on]; this.n = o.processorOptions.parts ?? 4; const each = (f) => Array.from({ length: this.n }, f); this.rng = each(() => new Dice()); this.cut = each(() => new Filter(500, 0.6)); this.y = new Float64Array(this.n); this.gust = each(() => new Drift(this.dice, 0.35)); this.was = new Float64Array(this.n); this.knocks = new Knocks(64); this.due = 0; }
  process(_, [out], p) {
    if (!this.on) return false; const rain = p.rain[0], is = this.is, n = Math.min(this.n, out.length); if (rain < 0.002 && this.quiet) return true; this.quiet = rain < 0.002;
    // Twice the rain is about 6 dB: as many more drops, and bigger ones, which are louder and lower.
    const heavy = smooth(rain), loud = rain < 0.002 ? 0 : gainOf(21 * Math.log10(Math.max(rain, 0.002))) * is.gain, a = slope(mix(is.high[0], is.high[1], heavy)), low = is.low[0] * (is.low[1] / is.low[0]) ** heavy;
    for (let c = 0; c < n; c++) {
      const d = out[c], rng = this.rng[c], f = this.cut[c], g = loud * p[`q${c}`][0] * gainOf(this.gust[c].next() * 0.7), step = (g - this.was[c]) / 128; let y = this.y[c], v = this.was[c]; f.set(low, 0.6);
      for (let i = 0; i < 128; i++) { f.run(rng.white()); y += (f.high - y) * a; v += step; d[i] = y * v; } this.y[c] = y; this.was[c] = g;
    }
    const near = loud * gainOf(mix(is.near[0], is.near[1], heavy)), big = mix(1.35, 0.85, heavy); this.due -= (128 / sampleRate) * mix(is.every[0], is.every[1], heavy) * Math.min(1, rain * 6);
    while (this.due < 0) {
      this.due -= Math.log(this.dice.any() + 1e-9); const c = Math.min(n - 1, Math.floor(this.dice.any() * n)), far = Math.sqrt(2 + this.dice.any() * 23), q = p[`q${c}`][0]; if (q < 0.01) continue; // From 1 to 5 times as far as the nearest, more of them the farther out.
      const hz = this.dice.pitch(is.pitch[0], is.pitch[1]) * big, at = Math.floor(this.dice.any() * 128), size = 0.5 + this.dice.any(); this.knocks.hit(c, at, hz, this.dice.pitch(is.ring[0], is.ring[1]), ((2.6 * size) / far) * q);
      if (this.dice.any() < is.plink * heavy + is.plink * 0.3) this.knocks.hit(c, at, this.dice.pitch(1400, 5200), this.dice.between(0.004, 0.011), ((0.7 * size) / far) * q);
    }
    this.knocks.add(out, near); return true;
  }
}

/** Wind in the leaves, or about the ears and the corners of buildings. `blow` already has the lab's own gusts in it, in metres a second. */
class Wind extends Live {
  static get parameterDescriptors() { return [k("blow", 0, 0, 30), k("howl", 0, 0, 1), ...QUARTERS]; }
  constructor(o) { super(); this.leaves = o.processorOptions.of === "leaves"; const each = (f) => Array.from({ length: 4 }, f); this.rng = each(() => new Dice()); this.y = new Float64Array(4); this.z = new Float64Array(4); this.x = new Float64Array(4); this.was = new Float64Array(4); this.churn = each(() => new Drift(this.dice, this.leaves ? 1.7 : 2.6)); this.slow = each(() => new Drift(this.dice, 0.28)); this.whistle = each(() => new Filter(400, 9)); this.wander = each(() => new Drift(this.dice, 0.5)); this.knocks = new Knocks(40); this.due = 0; }
  process(_, [out], p) {
    if (!this.on) return false; const blow = p.blow[0], n = Math.min(4, out.length); if (blow < 0.02 && this.quiet) return true; this.quiet = blow < 0.02; const v = Math.max(blow, 0.02) / 6;
    for (let c = 0; c < n; c++) {
      const d = out[c], rng = this.rng[c], q = p[`q${c}`][0], here = v * gainOf(1.6 * this.slow[c].next()), raw = (this.leaves ? here ** 2.1 * 0.7 : here ** 1.9 * 1.4) * gainOf(this.churn[c].next() * (this.leaves ? 1.9 : 2.6)), most = this.leaves ? 1.9 : 3.2, g = this.quiet ? 0 : (q * raw) / Math.sqrt(1 + (raw / most) ** 2); /* A storm is as loud as it gets: the ear is no judge of the rest, and the mix has no room for it. */ let y = this.y[c], z = this.z[c], x = this.x[c], w = this.was[c]; const step = (g - w) / 128;
      if (this.leaves) { /* A smooth hump from 1 to 2 kHz (m), a little higher the harder it blows. */ const hi = slope(clamp(1500 + 900 * here, 1200, 3600)), hi2 = slope(clamp(2600 + 1700 * here, 2200, 6500)), lo = slope(620); for (let i = 0; i < 128; i++) { y += (rng.white() - y) * hi; z += (y - z) * hi2; x += (z - x) * lo; w += step; d[i] = (z - x) * w * 2.4; } }
      else { const a = slope(clamp(70 + 130 * here, 60, 420)), b = slope(clamp(160 + 330 * here, 120, 1000)), f = this.whistle[c], howl = p.howl[0] * smooth(here * 1.1 - 0.35) * 0.55; f.set(clamp(300 + 190 * here + 60 * this.wander[c].next(), 180, 900), 8); for (let i = 0; i < 128; i++) { const s = rng.white(); y += (s - y) * a; z += (y - z) * b; w += step; f.run(s); x += (z - x) * 0.0026; d[i] = ((z - x) * 3 + f.band * howl) * w; } }
      this.y[c] = y; this.z[c] = z; this.x[c] = x; this.was[c] = g;
    }
    if (this.leaves && v > 0.12) { this.due -= (128 / sampleRate) * 90 * Math.min(2, v * 1.5); while (this.due < 0) { this.due -= Math.log(this.dice.any() + 1e-9); const c = Math.floor(this.dice.any() * n) % n; this.knocks.hit(c, Math.floor(this.dice.any() * 128), this.dice.pitch(1300, 5200), this.dice.between(0.0008, 0.003), (this.was[c] * 0.9) / Math.sqrt(1 + this.dice.any() * 20)); } this.knocks.add(out, 1); }
    return true;
  }
}

/** Waves coming in, each quarter with its own. `surf`: 1 breaks on a beach, 0 slaps at a quay. `seen`: 1 when `c0` to `c3` say how hard the waves in sight are breaking now, 0 to keep a time of its own. */
class Sea extends Live {
  static get parameterDescriptors() { return [k("surf", 1, 0, 1), k("size", 0.5, 0, 1), k("seen", 0, 0, 1), ...[0, 1, 2, 3].map((i) => k(`c${i}`, 0, 0, 1)), ...QUARTERS]; }
  constructor() { super(); this.ran = new Float64Array(4); const each = (f) => Array.from({ length: 4 }, f); this.rng = each(() => new Dice()); this.pink = each(() => new Pink()); this.y = new Float64Array(4); this.h = each(() => new Filter(1700, 0.6)); this.hy = new Float64Array(4); this.o = new Float64Array(4); this.t = new Float64Array(4); this.long = new Float64Array(4); this.tall = new Float64Array(4); this.wasA = new Float64Array(4); this.wasH = new Float64Array(4); this.knocks = new Knocks(48); this.due = 0; this.far = each(() => new Drift(this.dice, 0.2)); for (let c = 0; c < 4; c++) { this.next(c); this.t[c] = this.dice.any() * this.long[c]; } }
  next(c) { this.t[c] = 0; this.long[c] = this.dice.between(4.6, 10.5); this.tall[c] = gainOf(this.dice.between(-7, 1.5)); }
  process(_, [out], p) {
    if (!this.on) return false; const surf = p.surf[0], size = p.size[0], seen = p.seen[0], dt = 128 / sampleRate, n = Math.min(4, out.length);
    for (let c = 0; c < n; c++) {
      if ((this.t[c] += dt) > this.long[c]) this.next(c); const t = this.t[c], q = p[`q${c}`][0], tall = mix(this.tall[c], 1, seen), s = t - 1.1;
      // It draws up, falls over, runs up the sand hissing and drains away. Behind it all are the waves farther along.
      const real = p[`c${c}`][0] ** 2.2; /* Some wave is always breaking somewhere: it is the big ones that count. */ this.ran[c] += (real - this.ran[c]) * dt / (real > this.ran[c] ? 0.6 : 2.1); const crash = mix(s < 0 ? 0.16 * smooth((s + 1.1) / 1.1) : 0.16 * Math.exp(-s * 0.9) + (1 - Math.exp(-s / 0.09)) * Math.exp(-s / 1.15), real, seen), wash = mix(s < 0.15 ? 0 : (1 - Math.exp(-(s - 0.15) / 0.7)) * Math.exp(-(s - 0.15) / 2.1), this.ran[c] * 0.42, seen), end = mix(smooth((this.long[c] - t) / 0.9), 1, seen), level = mix(0.16, 1, surf) * mix(0.45, 1, size), along = 0.17 * gainOf(this.far[c].next());
      const A = q * level * (along + crash * tall * end) * 2.5, H = q * level * surf * (along * 0.10 + wash * tall * end * 0.3), dA = (A - this.wasA[c]) / 128, dH = (H - this.wasH[c]) / 128, a = slope(mix(900, 1900 + 1100 * crash, surf)), b = slope(3200), e = slope(3600); let o = this.o[c], y = this.y[c], h = this.hy[c], gA = this.wasA[c], gH = this.wasH[c]; const d = out[c], rng = this.rng[c], pink = this.pink[c], f = this.h[c];
      for (let i = 0; i < 128; i++) { const w = rng.white(); y += (pink.run(w) - y) * a; f.run(w); h += (f.high - h) * b; gA += dA; gH += dH; o += (y * gA + h * gH - o) * e; d[i] = o; } this.y[c] = y; this.o[c] = o; this.hy[c] = h; this.wasA[c] = A; this.wasH[c] = H;
      // Slaps and gulps against stone, thickest as each wave arrives.
      const rate = (1 - surf) * (2 + 34 * crash * tall) + surf * 16 * wash; if (q > 0.01 && this.dice.any() < rate * dt) this.knocks.hit(c, Math.floor(this.dice.any() * 128), surf > 0.5 ? this.dice.pitch(900, 3800) : this.dice.pitch(210, 1050), this.dice.between(0.006, surf > 0.5 ? 0.012 : 0.034), q * level * this.dice.between(0.15, 1) * (surf > 0.5 ? 0.09 : 1.5));
    }
    this.knocks.add(out, 1); return true;
  }
}

/** What there is to hear with your head under: the water's own weight, waves going over, and bubbles. `deep` and `surge`: 0 to 1. */
class Under extends Live {
  static get parameterDescriptors() { return [k("deep", 0.3, 0, 1), k("surge", 0.3, 0, 1)]; }
  constructor() { super(); const each = (f) => Array.from({ length: 4 }, f); this.rng = each(() => new Dice()); this.pink = each(() => new Pink()); this.low = each(() => new Filter(150, 0.8)); this.mid = each(() => new Filter(420, 0.7)); this.slow = each(() => new Drift(this.dice, 0.35)); this.was = new Float64Array(4); this.wasM = new Float64Array(4); this.knocks = new Knocks(40); this.rise = 0; this.left = 0; this.side = 0; this.hz = 700; }
  process(_, [out], p) {
    if (!this.on) return false; const deep = p.deep[0], surge = p.surge[0], dt = 128 / sampleRate, n = Math.min(4, out.length);
    for (let c = 0; c < n; c++) {
      const sway = gainOf(2.2 * this.slow[c].next()), A = 0.56 * sway * mix(0.55, 1, surge), M = 0.36 * sway * surge * mix(1, 0.35, deep), dA = (A - this.was[c]) / 128, dM = (M - this.wasM[c]) / 128; let a = this.was[c], m = this.wasM[c]; this.low[c].set(mix(210, 110, deep), 0.8); this.mid[c].set(mix(620, 260, deep) * (0.8 + 0.5 * surge), 0.7);
      const d = out[c], rng = this.rng[c], pink = this.pink[c], lo = this.low[c], hi = this.mid[c]; for (let i = 0; i < 128; i++) { const w = pink.run(rng.white()); lo.run(w); hi.run(w); a += dA; m += dM; d[i] = lo.low * a + hi.low * m; } this.was[c] = A; this.wasM[c] = M;
    }
    // Bubbles come in strings, each a little higher than the last as they shrink.
    if (this.left <= 0 && this.dice.any() < (0.25 + 2.2 * surge) * dt) { this.left = 2 + Math.floor(this.dice.any() * 9); this.side = Math.floor(this.dice.any() * n); this.hz = this.dice.pitch(380, 1300); }
    if (this.left > 0 && this.dice.any() < 16 * dt) { this.left--; this.hz *= this.dice.between(0.96, 1.13); this.knocks.hit(this.side, Math.floor(this.dice.any() * 128), this.hz, this.dice.between(0.008, 0.026), this.dice.between(0.01, 0.045)); }
    this.knocks.add(out, 1); return true;
  }
}

/** The rest of the town, too far off to say what any of it is. `busy`: 0 the small hours, 1 the rush. */
class Hum extends Live {
  static get parameterDescriptors() { return [k("busy", 0.6, 0, 1), k("bright", 0.5, 0, 1)]; }
  constructor() { super(); const each = (f) => Array.from({ length: 4 }, f); this.rng = each(() => new Dice()); this.y = new Float64Array(4); this.z = new Float64Array(4); this.x = new Float64Array(4); this.was = new Float64Array(4); this.roar = each(() => new Drift(this.dice, 0.11)); this.car = each(() => ({ t: this.dice.between(-20, 0), long: 6, loud: 0 })); }
  process(_, [out], p) {
    if (!this.on) return false; const busy = p.busy[0], bright = p.bright[0], n = Math.min(4, out.length), base = gainOf(mix(-15, 0, busy));
    for (let c = 0; c < n; c++) {
      // Now and then one car, a street or two away, rises out of it.
      const m = this.car[c]; if ((m.t += 128 / sampleRate) > m.long) { m.t = -this.dice.between(2, mix(70, 9, busy)); m.long = this.dice.between(5, 13); m.loud = this.dice.between(0.3, 1.1); } const u = m.t / m.long, pass = u > 0 ? Math.sin(Math.PI * u) ** 4 * m.loud : 0;
      const g = 2.0 * (base * gainOf(this.roar[c].next() * 1.3) + pass * mix(0.45, 0.8, busy)), step = (g - this.was[c]) / 128, a = slope(mix(150, 260, bright) * (1 + pass * 0.8)), b = slope(mix(500, 1100, bright)); let y = this.y[c], z = this.z[c], x = this.x[c], w = this.was[c]; const d = out[c], rng = this.rng[c];
      for (let i = 0; i < 128; i++) { y += (rng.white() - y) * a; z += (y - z) * b; x += (z - x) * 0.0052; w += step; d[i] = (z - x) * w * 2; } this.y[c] = y; this.z[c] = z; this.x[c] = x; this.was[c] = g;
    }
    return true;
  }
}

/** A four-cylinder engine: a pulse for each firing, no two the same, down a pipe and through a silencer; with the breath going in, and the clatter of the works. */
class Motor {
  constructor(dice, full) { this.dice = dice; this.full = full; this.at = dice.any(); this.fire = 0; this.now = 1; this.last = 1; this.uneven = [1, 0.93, 1.05, 0.97]; this.late = [0, 0.02, -0.012, 0.015]; this.pipe = new Float32Array(2048); this.box = new Float32Array(1024); this.i = 0; this.lp = 0; this.mute = new Filter(500, 0.75); this.breath = new Filter(260, 1.4); this.burn = new Filter(1500, 0.7); this.clack = new Filter(2100, 0.7); this.dc = 0; this.tick = 0; this.revs = 0; this.wob = new Drift(dice, 1.1); this.g = 0; }
  /** Adds to `d`. `load`: how hard it is working, 0 to 1. */
  add(d, revs, load, gain) {
    const { dice, pipe, box, full } = this, idle = clamp(1 - (revs - 700) / 700, 0, 1); this.revs = revs * (1 + this.wob.next() * (0.004 + 0.009 * idle)); const by = this.revs / 120 / sampleRate, on = smooth((revs - 60) / 400), sharp = mix(0.17, 0.085, load), hard = mix(0.34, 1, load), D1 = Math.round(sampleRate * 0.0107), D2 = Math.round(sampleRate * 0.0023), jump = 0.035 + 0.1 * idle, loud = gain * on * gainOf(20 * Math.log10(Math.max(revs, 300) / 2400) * 0.75);
    this.mute.set(430 + 900 * load + revs * 0.09, 0.62); this.breath.set(190 + revs * 0.035, 1.3); const step = (loud - this.g) / 128, fade = 1 - Math.exp(-1 / (0.0011 * sampleRate));
    for (let i = 0; i < 128; i++) {
      this.at += by; if (this.at >= 1) this.at -= 1; const x = this.at * 4, c = Math.floor(x) & 3, u = x - Math.floor(x) - this.late[c]; if (c !== this.fire && u >= 0) { this.fire = c; this.last = this.now; this.now = this.uneven[c] * (1 + dice.white() * jump); this.tick = 0.6 + 0.4 * dice.any(); }
      const s = (c === this.fire ? u : u + 1) / sharp, s2 = s + 1 / sharp, blow = this.now * s * Math.exp(1 - s) + this.last * s2 * Math.exp(1 - s2); let y = blow * hard;
      const w = dice.white(); this.burn.run(w * blow); this.tick -= this.tick * fade; this.clack.run(w * (0.12 + this.tick));
      if (full) { const j = this.i, back = pipe[(j - D1) & 2047]; this.lp += (back - this.lp) * 0.35; y = pipe[j & 2047] = y - 0.52 * this.lp; y += 0.38 * box[(j - D2) & 1023]; box[j & 1023] = y; this.i = (j + 1) & 0x3fffffff; }
      this.mute.run(y); this.breath.run(w * (0.4 + blow)); this.dc += (this.mute.low - this.dc) * 0.0035; this.g += step;
      d[i] += this.g * ((this.mute.low - this.dc) * 1.1 + this.burn.band * (0.42 + 0.5 * load) + this.breath.band * (0.7 + 0.9 * load * load) + this.clack.band * 0.36);
    }
  }
}
/** Tyres. Eight octaves, each rising with speed by its own amount: rolling noise of a car as the EU's method for road noise has it (m). */
const BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000], ROLL = [83.1, 89.2, 87.7, 93.1, 100.1, 96.7, 86.8, 76.2], RISE = [30, 41.5, 38.9, 25.7, 32.5, 37.2, 39, 40];
class Tyres {
  constructor(dice) { this.dice = dice; this.f = BANDS.map((hz) => new Filter(hz, 1.3)); /* The loud middle ones twice over, or they would spill into the top. */ this.f2 = [1000, 2000].map((hz) => new Filter(hz, 1.1)); this.g = new Float64Array(8); this.to = new Float64Array(8); this.gone = 0; this.next = 0.1; this.knocks = new Knocks(40); this.due = 0; this.cry = new Filter(900, 14); this.cry2 = new Filter(1800, 12); this.wild = new Drift(dice, 7); this.sg = 0; }
  /** `rough`, `loose`, `soft`: 0 to 1, what the ground is like. `skid`: 0 to 1. `out`: a list of one channel. */
  add(out, speed, rough, loose, soft, wet, skid, squeal, gain) {
    const d = out[0], { f, g, to, dice } = this, v = Math.max(speed, 0.15), kmh = v * 3.6, on = smooth((speed - 0.12) / 1.6), log = Math.log10(kmh / 70);
    for (let b = 0; b < 8; b++) {
      // Rough ground shakes the tyre, which is the low end. Water flung up is all above 1 kHz, 8 to 15 dB of it (m). Soft ground takes the top off.
      let db = ROLL[b] - 100 + RISE[b] * log; if (b < 4) db += rough * [15, 15, 13, 8][b]; else db += rough * 2 - soft * 5 * (b - 3); if (b > 2) db += loose * [3, 5, 7, 9, 9][b - 3];
      let e = gainOf(db); if (wet > 0 && b > 3) { const splash = gainOf([-1, 4.5, 6, 3][b - 4] + 38 * log) * wet * (1 - 0.7 * soft); e = Math.sqrt(e * e + splash * splash); } to[b] = (e * gain * on * [44, 44, 44, 44, 47, 47, 40, 34][b]) / Math.sqrt(BANDS[b]);
    }
    for (let b = 0; b < 8; b++) { const F = f[b], step = (to[b] - g[b]) / 128; let x = g[b]; if (x < 1e-7 && to[b] < 1e-7) continue; const G = this.f2[b - 4]; for (let i = 0; i < 128; i++) { F.run(dice.white()); x += step; if (G) { G.run(F.band); d[i] += G.band * x; } else d[i] += F.band * x; } g[b] = to[b]; }
    // Every sett is a knock under each axle in turn.
    if (rough > 0.25 && on > 0) { this.gone += speed * (128 / sampleRate); if (this.gone > this.next) { this.gone = 0; this.next = dice.between(0.045, 0.085); const hard = gain * on * rough * gainOf(24 * log) * 2.6; this.knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(75, 170), 0.013, hard * dice.between(0.5, 1)); this.knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(320, 800), 0.005, hard * 0.4 * dice.any()); } }
    if (loose > 0.2 && on > 0) { this.due -= (128 / sampleRate) * loose * Math.min(420, 30 + speed * 45); while (this.due < 0) { this.due -= Math.log(dice.any() + 1e-9); this.knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(900, 4800), dice.between(0.0007, 0.003), gain * on * loose * gainOf(20 * log) * dice.any() ** 3 * 1.5); } }
    this.knocks.add(out, 1);
    const cry = skid * gain, was = this.sg; if (cry > 1e-5 || was > 1e-5) { const at = 760 + 60 * this.wild.next() + 140 * skid; this.cry.set(at, 16); this.cry2.set(at * 2.02, 14); const step = (cry - was) / 128; let x = was; const tone = squeal * (1 - 0.8 * wet); for (let i = 0; i < 128; i++) { const w = dice.white(); this.cry.run(w); this.cry2.run(w); x += step; d[i] += x * ((this.cry.band * 7.5 + this.cry2.band * 3) * tone + w * 0.16 * (1 - 0.6 * tone)); } this.sg = cry; }
  }
}
const ROAD = [k("speed", 0, 0, 80), k("rough", 0.06, 0, 1), k("loose", 0, 0, 1), k("soft", 0, 0, 1), k("wet", 0, 0, 1)], WORKS = [k("revs", 0, 0, 9000), k("load", 0, 0, 1)];
/** The engine of the car you drive. */
class Engine extends Live { static get parameterDescriptors() { return WORKS; } constructor() { super(); this.motor = new Motor(this.dice, true); } process(_, [out], p) { if (!this.on) return false; this.motor.add(out[0], p.revs[0], p.load[0], 1.15); return true; } }
class Road extends Live {
  static get parameterDescriptors() { return [...ROAD, k("skid", 0, 0, 1), k("squeal", 1, 0, 1), k("brake", 0, 0, 1)]; }
  constructor() { super(); this.tyres = new Tyres(this.dice); this.rub = new Filter(1900, 0.8); this.g = 0; }
  process(_, [out], p) {
    if (!this.on) return false; const v = p.speed[0]; this.tyres.add(out, v, p.rough[0], p.loose[0], p.soft[0], p.wet[0], p.skid[0], p.squeal[0], 1);
    // Pads on discs: a breath of friction, only heard once the rest has quietened.
    const g = p.brake[0] * smooth(v / 3) * 0.045, step = (g - this.g) / 128; if (g > 1e-6 || this.g > 1e-6) { this.rub.set(1100 + 60 * Math.min(v, 25), 0.9); for (let i = 0; i < 128; i++) { this.rub.run(this.dice.white()); this.g += step; out[0][i] += this.rub.band * this.g; } this.g = g; }
    return true;
  }
}
/** Somebody else's car, all in one. `pitch` is what coming and going does to it. */
class Passing extends Live {
  static get parameterDescriptors() { return [...WORKS, ...ROAD, k("pitch", 1, 0.8, 1.25)]; }
  constructor() { super(); this.motor = new Motor(this.dice, false); this.tyres = new Tyres(this.dice); }
  process(_, [out], p) { if (!this.on) return false; const v = p.speed[0]; this.motor.add(out[0], p.revs[0] * p.pitch[0], p.load[0], 0.34); if (v > 0.1 || this.tyres.g[4] > 1e-7 || this.tyres.g[0] > 1e-7) /* They fade when it stops dead. */ this.tyres.add(out, v, p.rough[0], p.loose[0], p.soft[0], p.wet[0], 0, 0, 1); return true; }
}
/** Air going by: far steeper with speed than anything else about a car. */
class Air extends Live {
  static get parameterDescriptors() { return [k("speed", 0, 0, 80)]; }
  constructor() { super(); const each = (f) => Array.from({ length: 4 }, f); this.rng = each(() => new Dice()); this.y = new Float64Array(4); this.z = new Float64Array(4); this.x = new Float64Array(4); this.was = new Float64Array(4); this.buffet = each(() => new Drift(this.dice, 3)); }
  process(_, [out], p) {
    if (!this.on) return false; const v = p.speed[0], base = v < 1 ? 0 : (v / 25) ** 2.7 * 1.65;
    for (let c = 0; c < Math.min(4, out.length); c++) { const g = base * gainOf(this.buffet[c].next() * 0.9), step = (g - this.was[c]) / 128, a = slope(130 + 9 * v), b = slope(700 + 60 * v); let y = this.y[c], z = this.z[c], x = this.x[c], w = this.was[c]; const d = out[c], rng = this.rng[c]; if (!g && !w) continue; for (let i = 0; i < 128; i++) { y += (rng.white() - y) * a; z += (y - z) * b; x += (z - x) * 0.006; w += step; d[i] = (z - x) * w * 2; } this.y[c] = y; this.z[c] = z; this.x[c] = x; this.was[c] = g; }
    return true;
  }
}
/**
 * A bicycle, all in one: narrow tyres, a chain with something pulling on it, the pawls of a free wheel, pads on rims.
 * `pedal`: turns of the cranks a second. `coast`: pawls a second that drop, which is how fast the wheel runs ahead of its sprocket.
 */
class Bike extends Live {
  static get parameterDescriptors() { return [k("speed", 0, 0, 30), k("rough", 0.06, 0, 1), k("loose", 0, 0, 1), k("soft", 0, 0, 1), k("wet", 0, 0, 1), k("pedal", 0, 0, 4), k("effort", 0, 0, 1), k("coast", 0, 0, 200), k("brake", 0, 0, 1), k("skid", 0, 0, 1)]; }
  constructor() { super(); this.y = this.z = this.x = this.s = 0; this.g = this.w = this.r = this.q = this.c = 0; this.rub = new Filter(900, 1.2); this.cry = new Filter(1150, 22); this.drag = new Filter(700, 0.9); this.run_ = new Filter(3400, 1.1); this.wild = new Drift(this.dice, 5); this.sway = new Drift(this.dice, 1.3); this.knocks = new Knocks(40); this.link = this.pawl = 0; this.turn = 0; this.odd = 0; this.gone = 0; this.next = 0.1; this.due = 0; }
  process(_, [out], p) {
    if (!this.on) return false; const d = out[0], { dice, knocks } = this, dt = 128 / sampleRate, v = p.speed[0], rough = p.rough[0], loose = p.loose[0], soft = p.soft[0], wet = p.wet[0], on = smooth((v - 0.15) / 1.2), far = v / 6, pedal = p.pedal[0], brake = p.brake[0], skid = p.skid[0];
    // Tyres: a soft hiss that opens up with speed, rounder on rough ground, and thrown water on wet.
    const a = slope(clamp((520 + 190 * v) * (1 - 0.45 * soft), 300, 3200)), b = slope(90 + 60 * (1 - rough)), g = on * far ** 1.25 * (0.52 + 0.9 * rough + 0.5 * loose) * gainOf(this.sway.next() * 0.8), w = on * far ** 1.7 * wet * (1 - 0.7 * soft) * 0.32, e = slope(2400);
    // Pads: a rub that comes round with the rim, and in the wet a cry on top of it near the end.
    this.turn += v / 2.18 * dt; const round = 0.75 + 0.25 * Math.sin(TAU * this.turn), r = brake * on * round * (0.17 + 0.08 * wet), q = Math.max(0, brake - 0.45) * wet * on * smooth(1.6 - v / 5) * round * 1.5, c = smooth(pedal / 0.5) * (0.014 + 0.026 * p.effort[0]); this.rub.set(620 + 90 * Math.min(v, 9), 1.1); this.cry.set(1120 + 26 * this.wild.next() + 14 * v, 24); this.drag.set(640 + 30 * v, 0.9);
    const G = (g - this.g) / 128, W = (w - this.w) / 128, R = (r - this.r) / 128, Q = (q - this.q) / 128, C = (c - this.c) / 128, K = (skid * on * 1.0 - this.s) / 128; let y = this.y, z = this.z, x = this.x;
    for (let i = 0; i < 128; i++) { const n = dice.white(); y += (n - y) * a; z += (y - z) * b; x += (n - x) * e; this.g += G; this.w += W; this.r += R; this.q += Q; this.c += C; this.s += K; this.rub.run(n); this.cry.run(n); this.drag.run(n); this.run_.run(n); d[i] = (y - z) * this.g * 2.2 + (n - x) * this.w + this.rub.band * this.r + this.cry.band * this.q * 2 + this.drag.band * this.s + this.run_.band * this.c; } this.y = y; this.z = z; this.x = x;
    // Each link sits down on the ring: twenty-one pairs a turn, none quite like the last.
    if (pedal > 0.05) { this.link += pedal * 21 * dt; while (this.link > 1) { this.link -= 1; knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(2300, 4300), 0.0016, (0.09 + 0.16 * p.effort[0]) * dice.between(0.4, 1)); } }
    // Two pawls, one a little louder: tick, tock, close together at speed.
    if (p.coast[0] > 0.5) { this.pawl += p.coast[0] * dt; while (this.pawl > 1) { this.pawl -= 1; this.odd ^= 1; const at = clamp(Math.floor((1 - this.pawl / Math.max(1e-6, p.coast[0] * dt)) * 128), 0, 127), loud = (this.odd ? 0.62 : 0.48) * dice.between(0.85, 1.1); knocks.hit(0, at, 3650 * dice.between(0.985, 1.015), 0.0022, loud); knocks.hit(0, at, 6100 * dice.between(0.98, 1.02), 0.0012, loud * 0.6); } }
    if (rough > 0.25 && on > 0) { this.gone += v * dt; if (this.gone > this.next) { this.gone = 0; this.next = dice.between(0.05, 0.11); const hard = on * rough * far * 1.3; knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(95, 210), 0.012, hard * dice.between(0.5, 1)); /* Mudguards and bell answer. */ knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(1300, 2900), 0.006, hard * 0.13 * dice.any()); } }
    if (loose > 0.2 && on > 0) { this.due -= dt * loose * Math.min(260, 20 + v * 40); while (this.due < 0) { this.due -= Math.log(dice.any() + 1e-9); knocks.hit(0, Math.floor(dice.any() * 128), dice.pitch(1100, 5200), dice.between(0.0006, 0.0025), on * loose * Math.sqrt(far) * dice.any() ** 3); } }
    knocks.add(out, 1); return true;
  }
}
/** What flies. `turn`: how fast it goes round, 1 for full. `load`: how hard it is pushed, past 1 with the burner lit. `pitch`: what coming and going does to it.
 *  Blades are heard as one push of air each time one passes: how many, how fast and how sharp is nearly all of the difference between a propeller, a rotor and a drone. */
class Craft extends Live {
  static get parameterDescriptors() { return [k("turn", 0, 0, 1.3), k("load", 0, 0, 1.3), k("speed", 0, 0, 400), k("pitch", 1, 0.5, 2)]; }
  constructor(o) { super(); this.of = o.processorOptions.of; this.roar = new Filter(300, 0.6); this.hiss = new Filter(1800, 0.6); this.slap = new Filter(420, 0.9); this.pink = new Pink(); this.wob = new Drift(this.dice, 0.7); this.wob2 = new Drift(this.dice, 5); this.at = new Float64Array(8); this.g = 0; this.dc = 0; this.crack = 0; this.motor = this.of === "prop" ? new Motor(this.dice, true) : null; this.one = new Float32Array(128); this.lp = 0; }
  process(_, [out], p) {
    if (!this.on) return false; const d = out[0], { of, dice, at, roar, hiss, slap, pink } = this, turn = p.turn[0], load = Math.min(1, p.load[0]), burn = clamp((p.load[0] - 1.02) * 6, 0, 1), w1 = this.wob.next(), w2 = this.wob2.next(), P = p.pitch[0], on = smooth(turn / 0.12), fast = clamp(p.speed[0] / 60, 0, 1), step = 1 / sampleRate, one = this.one;
    if (of === "prop") {
      // Four cylinders and two blades on one shaft, 45 turns a second: both beat 90 times a second, and that is the note of it.
      const f = 45 * turn * (1 + 0.004 * w1) * P; one.fill(0); this.motor.add(one, f * 60, 0.25 + 0.75 * load, 0.8); roar.set(500 + 500 * load, 0.7); const g = on * (0.16 + 0.42 * load) * turn, dg = (g - this.g) / 128;
      for (let i = 0; i < 128; i++) { this.g += dg; at[0] = (at[0] + f * 2 * step) % 1; const u = (at[0] - 0.5) * 2, x = u / 0.16, blade = -x * Math.exp(-x * x); roar.run(pink.run(dice.white())); d[i] = one[i] * 0.8 * on + this.g * (blade * 0.85 + roar.band * (0.35 + 1.1 * Math.exp(-u * u * 5))); }
    } else if (of === "rotor") {
      // Three blades, six and a half turns a second: a beat felt more than heard, sharper as they meet each other's wake; a small fast rotor behind, a turbine over all.
      const f = 19.7 * turn * P, tail = 74 * turn * P * (1 + 0.002 * w1), whine = 2350 * (0.55 + 0.45 * turn) * P * (1 + 0.0015 * w2), sharp = mix(0.30, 0.15, clamp(load * 0.7 + fast * 0.4, 0, 1)), g = on * turn * turn * (0.30 + 0.55 * load), dg = (g - this.g) / 128; slap.set(330 + 260 * load, 0.8); roar.set(170, 0.7); hiss.set(2600, 0.8);
      for (let i = 0; i < 128; i++) { this.g += dg; at[0] = (at[0] + f * step) % 1; at[1] = (at[1] + tail * step) % 1; at[2] = (at[2] + whine * step) % 1; const x = ((at[0] - 0.5) * 2) / sharp, e = Math.exp(-x * x), w = pink.run(dice.white()); slap.run(w); roar.run(w); hiss.run(dice.white()); const t = at[1] * TAU; d[i] = this.g * (-x * e * 1.05 + slap.band * (0.25 + 2.4 * e) + roar.low * 0.8 + 0.10 * (Math.sin(t) + 0.6 * Math.sin(2 * t) + 0.35 * Math.sin(3 * t))) + on * (hiss.band * 0.035 + 0.012 * Math.sin(at[2] * TAU)) * (0.4 + 0.6 * turn); }
    } else if (of === "quad") {
      // Four little motors, never quite together: two blades each at up to 200 turns a second, with their own magnets singing above.
      const g = on * (0.10 + 0.5 * turn * turn), dg = (g - this.g) / 128; hiss.set(4200, 0.6);
      for (let i = 0; i < 128; i++) { this.g += dg; let s = 0; for (let m = 0; m < 4; m++) { const f = 205 * turn * (1 + (m - 1.5) * 0.017 + 0.006 * (m & 1 ? w1 : w2)) * P; at[m] = (at[m] + f * step) % 1; const t = at[m] * TAU; s += Math.sin(t) + 0.8 * Math.sin(2 * t + m) + 0.42 * Math.sin(3 * t) + 0.36 * Math.sin(4 * t + 1) + 0.2 * Math.sin(6 * t) + 0.12 * Math.sin(14 * t); } hiss.run(dice.white()); d[i] = this.g * (s * 0.11 + hiss.band * 0.22); }
    } else {
      // A jet: the roar is the air torn behind it, low and wide, and grows far faster than the push; the whine is the fan in front. A big fan is mostly whine and a deep rush, a fighter mostly tearing.
      const big = of === "fan", whine = (big ? 2050 : 3400) * (0.22 + 0.78 * turn) * P * (1 + 0.001 * w1), saw = (big ? 78 : 160) * turn * P, push = 0.03 + 0.97 * load ** 1.8, g = on * push * (big ? 0.8 : 0.95) * (1 + burn * 0.9), dg = (g - this.g) / 128, tone = on * (big ? 0.085 : 0.05) * (0.35 + 0.65 * turn), buzz = big ? smooth((turn - 0.82) / 0.15) * 0.10 : 0; roar.set((big ? 170 : 330) * (0.6 + 0.6 * load) * (1 - 0.35 * burn), 0.55); hiss.set((big ? 1500 : 2300) * (0.5 + 0.6 * load), 0.55);
      for (let i = 0; i < 128; i++) { this.g += dg; at[0] = (at[0] + whine * step) % 1; at[1] = (at[1] + saw * step) % 1; const w = dice.white(), q = pink.run(w); roar.run(q); hiss.run(w); if (burn > 0 && dice.any() < burn * 0.0022) this.crack = 0.5 + 0.9 * dice.any(); this.crack *= 0.982; const t = at[0] * TAU, r = roar.low * 1.5 + roar.band * 0.6; d[i] = this.g * (r * (1 + 0.10 * w2) + hiss.band * (big ? 0.20 : 0.34) - this.crack * 0.55) + tone * (0.6 * Math.sin(t) + 0.3 * Math.sin(t * 2.01) + hiss.band * 0.5) + buzz * (at[1] - 0.5); }
    } this.g = g_(this.g); for (let i = 0; i < 128; i++) { this.dc += (d[i] - this.dc) * 0.0022; const y = d[i] - this.dc; d[i] = y / (1 + Math.abs(y) * 0.35); } return true;
  }
}
const g_ = (x) => (Number.isFinite(x) ? x : 0);
/** The reed in a light plane's wing that cries when the air starts to leave it; `beep` is the clacker of a bigger one, the wheel itself shaking. */
class Horn extends Live {
  static get parameterDescriptors() { return [k("much", 0, 0, 1)]; }
  constructor(o) { super(); this.reed = o.processorOptions.of === "reed"; this.at = 0; this.beat = 0; this.g = 0; this.pipe = new Filter(this.reed ? 1250 : 260, 2.2); this.wob = new Drift(this.dice, 6); }
  process(_, [out], p) { if (!this.on) return false; const d = out[0], much = p.much[0], f = this.reed ? 415 + 45 * much + 5 * this.wob.next() : 30; for (let i = 0; i < 128; i++) { this.beat = (this.beat + 7.5 / sampleRate) % 1; const want = this.reed ? smooth(much * 3) : much > 0.05 ? 1 : 0; this.g += (want - this.g) * 0.0012; this.at = (this.at + f / sampleRate) % 1; const x = this.reed ? (this.at < 0.3 ? 1 : -0.43) : Math.exp(-this.at * 14) * this.dice.white() * 2.2; this.pipe.run(x + this.dice.white() * 0.05); d[i] = this.g * (this.pipe.band * 0.32 + this.pipe.low * 0.10); } return true; }
}
for (const [name, made] of Object.entries({ Bike, Craft, Horn, Rain, Wind, Sea, Under, Hum, Engine, Road, Passing, Air })) registerProcessor(`town-${name.toLowerCase()}`, made);
