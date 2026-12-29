// What boats sound like, worked out on the audio thread as they go: an engine with its pipe under water, and the sea along a
// hull. Plain JavaScript with no imports, like live.js, whose small tools are here again because a worklet cannot share them.
const TAU = Math.PI * 2, clamp = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x), mix = (a, b, t) => a + (b - a) * t, gainOf = (db) => Math.exp(db * 0.11512925464970229), smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }, slope = (hz) => 1 - Math.exp((-TAU * hz) / sampleRate);
const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });
let seeds = 0x51f15e5;
class Dice { constructor() { seeds = (Math.imul(seeds, 1664525) + 1013904223) | 0; this.s = seeds | 1; } white() { let s = this.s; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s = s; return s * 4.656612873077393e-10; } any() { return this.white() * 0.5 + 0.5; } between(a, b) { return a + (b - a) * this.any(); } pitch(a, b) { return a * (b / a) ** this.any(); } }
class Filter {
  constructor(hz = 1000, q = 0.7) { this.a = this.b = this.low = this.band = 0; this.set(hz, q); }
  set(hz, q) { const g = Math.tan((Math.PI * clamp(hz, 8, sampleRate * 0.45)) / sampleRate); this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  run(x) { const v3 = x - this.b, v1 = this.a1 * this.a + this.a2 * v3, v2 = this.b + this.a2 * this.a + this.a3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.low = v2; this.band = v1 * this.k; }
}
class Drift { constructor(dice, hz) { this.dice = dice; const a = 1 - Math.exp((-TAU * hz * 128) / sampleRate); this.a = a; this.up = 1.75 / Math.sqrt(a / 2); this.x = this.y = 0; } next() { this.x += (this.dice.white() - this.x) * this.a; this.y += (this.x * this.up - this.y) * Math.min(1, this.a * 4); return this.y; } }
/** Bubbles and drops: each a note that rises a little as it goes, for a bubble shrinks or nears the surface. */
class Bubbles {
  constructor(n) { this.n = n; this.at = new Float64Array(n); this.by = new Float64Array(n); this.up = new Float64Array(n); this.g = new Float64Array(n); this.fall = new Float64Array(n); }
  hit(hz, ring, loud, rise = 0.25) { for (let i = 0; i < this.n; i++) if (this.g[i] < 1e-5) { this.at[i] = 0; this.by[i] = (TAU * hz) / sampleRate; this.up[i] = 1 + rise / (ring * sampleRate * 3); this.g[i] = loud; this.fall[i] = Math.exp(-1 / (ring * sampleRate)); return; } }
  add(d) { for (let i = 0; i < this.n; i++) { let g = this.g[i]; if (g < 1e-5) continue; let a = this.at[i], b = this.by[i]; const u = this.up[i], f = this.fall[i]; for (let j = 0; j < 128; j++) { a += b; b *= u; g *= f; d[j] += Math.sin(a) * g; } this.at[i] = a % TAU; this.by[i] = b; this.g[i] = g; } }
}
class Live extends AudioWorkletProcessor { constructor() { super(); this.dice = new Dice(); this.until = Infinity; this.port.onmessage = (e) => { this.until = e.data; }; } get on() { return currentTime < this.until; } }
/**
 * An outboard, or the engine and pump of a jet ski: three cylinders whose pipe opens under water, so that each shot is a gulp and not a
 * crack, until it comes out of the water and barks. `turn`: 0 ticking over, 1 flat out. `load`: how hard it pushes. `deep`: 1 with its pipe and blades under.
 */
class Marine extends Live {
  static get parameterDescriptors() { return [k("turn", 0, 0, 1.3), k("load", 0, 0, 1), k("deep", 1, 0, 1)]; }
  constructor(o) { super(); const jet = o?.processorOptions?.of === "jet"; this.jet = jet; this.idle = jet ? 1300 : 780; this.full = jet ? 7300 : 5600; const d = this.dice; this.at = d.any(); this.shot = 0; this.now = this.last = 1; this.uneven = [1, 0.9, 1.06]; this.mute = new Filter(300, 0.9); this.chest = new Filter(150, 1.6); this.bark = new Filter(1300, 0.8); this.cowl = new Filter(2300, 0.8); this.gulp = new Filter(420, 1.1); this.pump = new Filter(2600, 1.3); this.wob = new Drift(d, 1.3); this.boil = new Drift(d, 14); this.sing = d.any(); this.sing2 = 0; this.g = 0; this.dc = 0; this.deep = 1; }
  process(_, [out], p) {
    if (!this.on) return false; const d = out[0], { dice, jet } = this, turn = p.turn[0], load = p.load[0]; this.deep += (p.deep[0] - this.deep) * 0.05; const deep = this.deep, slow = clamp(1 - turn * 6, 0, 1), revs = mix(this.idle, this.full, turn) * (1 + this.wob.next() * (0.004 + 0.011 * slow)), by = (revs / 60) * 1.5 / 3 / sampleRate, sharp = mix(0.26, 0.13, load);
    const loud = (0.40 + 0.52 * Math.sqrt(turn) + 0.30 * load) * gainOf((1 - deep) * 4), gulps = 1 + 0.34 * this.boil.next() * deep; this.mute.set(mix(900, 210 + revs * 0.045, deep) + 260 * load, 0.8); this.chest.set(95 + revs * 0.017, 1.5); this.gulp.set(300 + revs * 0.05, 1.0); this.bark.set(900 + revs * 0.13, 0.8); this.cowl.set(1500 + revs * 0.22, 0.8);
    const whine = ((revs / 60) * (jet ? 7 : 13.2)) / sampleRate, wg = (jet ? 0.045 : 0.020) * smooth(turn * 1.6) * (0.5 + 0.5 * load), pump = jet ? 0.30 * smooth(turn * 1.3) * (0.3 + 0.7 * load) * deep : 0.05 * turn, step = (loud - this.g) / 128; if (jet) this.pump.set(1500 + revs * 0.28, 1.2);
    for (let i = 0; i < 128; i++) {
      this.at += by; if (this.at >= 1) this.at -= 1; const x = this.at * 3, c = Math.floor(x) % 3, u = x - Math.floor(x); if (c !== this.shot) { this.shot = c; this.last = this.now; this.now = this.uneven[c] * (1 + dice.white() * (0.05 + 0.16 * slow)); }
      const s = u / sharp, s2 = s + 1 / sharp, blow = this.now * s * Math.exp(1 - s) + this.last * s2 * Math.exp(1 - s2), w = dice.white(); this.g += step; this.mute.run(blow); this.chest.run(blow); this.gulp.run(w * (0.25 + blow)); this.bark.run(w * blow); this.cowl.run(w * (0.3 + 0.7 * blow)); this.dc += (this.mute.low - this.dc) * 0.003;
      this.sing += whine; if (this.sing >= 1) this.sing -= 1; this.sing2 += whine * 2.01; if (this.sing2 >= 1) this.sing2 -= 1; let y = (this.mute.low - this.dc) * 0.85 + this.chest.band * 0.55 + this.gulp.band * 0.75 * gulps * deep + this.bark.band * (0.16 + 0.55 * (1 - deep)) + this.cowl.band * (0.16 + 0.22 * load) + (Math.sin(TAU * this.sing) + 0.5 * Math.sin(TAU * this.sing2)) * wg;
      if (pump > 0.001) { this.pump.run(w); y += this.pump.band * pump; } d[i] += y * this.g * 0.62;
    } return true;
  }
}
/** Water along a hull: lapping when it lies still, a chuckle at the bow as it walks, and a roar of torn water at speed. `size`: 0 a canoe, 1 a launch. */
class Wash extends Live {
  static get parameterDescriptors() { return [k("speed", 0, 0, 30), k("size", 0.5, 0, 1), k("rough", 0.3, 0, 1)]; }
  constructor() { super(); const d = this.dice; this.y = this.z = this.x = 0; this.g = this.h = 0; this.sway = new Drift(d, 1.1); this.tear = new Drift(d, 6); this.boil = new Filter(500, 0.8); this.b = new Bubbles(28); this.due = 0; this.lap = 0.6; }
  process(_, [out], p) {
    if (!this.on) return false; const d = out[0], { dice } = this, v = p.speed[0], size = p.size[0], rough = p.rough[0], dt = 128 / sampleRate, sway = this.sway.next(), tear = this.tear.next(), far = v / 10;
    const roar = 0.60 * smooth((v - 0.5) / 6) * Math.max(0.05, far) ** 0.9 * (0.55 + 0.45 * size) * gainOf(sway * 1.1), hiss = 0.22 * smooth((v - 2.5) / 7) * Math.sqrt(far) * gainOf(tear * 1.5), a = slope(clamp(420 + 130 * v, 300, 2600)), b = slope(70 + 40 * (1 - size)), c = slope(2600), G = (roar - this.g) / 128, H = (hiss - this.h) / 128; this.boil.set(260 + 30 * v + 60 * tear, 0.9); let { y, z, x } = this;
    for (let i = 0; i < 128; i++) { const n = dice.white(); y += (n - y) * a; z += (y - z) * b; x += (n - x) * c; this.g += G; this.h += H; this.boil.run(n); d[i] = (y - z) * this.g * 1.5 + this.boil.band * this.g * 0.5 + (n - x) * this.h; } this.y = y; this.z = z; this.x = x;
    // The chuckle: more of it the faster it walks, until the roar has it all.
    this.due -= dt * (v > 0.25 ? 16 * Math.min(v, 5) * (1 - smooth((v - 6) / 6)) : 0); while (this.due < 0) { this.due -= Math.log(dice.any() + 1e-9); this.b.hit(dice.pitch(260 + 240 * (1 - size), 1500), dice.between(0.008, 0.03), 0.10 * Math.sqrt(Math.min(1, v / 2)) * dice.any() ** 2 + 0.01, 0.4); }
    // Lapping: now and then a wave runs in under the turn of the hull, a few gulps close together.
    this.lap -= dt * (0.35 + 1.4 * rough) * (v < 2 ? 1 : 0); if (this.lap < 0) { this.lap = dice.between(0.5, 1.5); const n = 2 + Math.floor(dice.any() * 4), hz = dice.pitch(170 + 160 * (1 - size), 520); for (let i = 0; i < n; i++) this.b.hit(hz * dice.between(0.7, 1.9), dice.between(0.018, 0.06), 0.11 * (0.4 + rough) * dice.between(0.4, 1), 0.3); }
    this.b.add(d); return true;
  }
}
for (const [name, made] of Object.entries({ Marine, Wash })) registerProcessor(`town-${name.toLowerCase()}`, made);
