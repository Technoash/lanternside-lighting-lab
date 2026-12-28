// What runs on the audio thread. Plain JavaScript with no imports, because it is handed to the browser as a file.
// Nothing here may allocate in `process` once it is running, apart from the few messages a second.
const db = (gain) => 20 * Math.log10(gain), gainOf = (d) => Math.exp(d * 0.11512925464970229), finite = (x) => (x - x === 0 ? x : 0);
const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: "k-rate" });

/** Levels of every channel at once: one input each. Posts the peak and the mean square, about 47 times a second. */
class Meters extends AudioWorkletProcessor {
  constructor(o) { super(); this.n = o.numberOfInputs; this.peak = new Float32Array(this.n); this.sum = new Float64Array(this.n); this.frames = 0; this.live = true; this.port.onmessage = () => { this.live = false; }; }
  process(inputs) {
    for (let c = 0; c < this.n; c++) for (const d of inputs[c]) { let p = this.peak[c], s = 0; for (let i = 0; i < d.length; i++) { const x = d[i], a = x < 0 ? -x : x; if (a > p) p = a; s += x * x; } this.peak[c] = p; this.sum[c] += s; }
    if ((this.frames += 128) >= 1024) { const rms = new Float32Array(this.n); for (let c = 0; c < this.n; c++) rms[c] = Math.sqrt(this.sum[c] / this.frames); this.port.postMessage({ time: currentTime, peak: this.peak.slice(), rms }); this.peak.fill(0); this.sum.fill(0); this.frames = 0; }
    return this.live;
  }
}

/** Every speaker turned down together, so the picture does not lean. No delay of its own. */
class Compressor extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [k("threshold", -20, -60, 0), k("ratio", 3, 1, 20), k("knee", 6, 0, 30), k("attack", 0.01, 0.0005, 0.5), k("release", 0.15, 0.01, 3), k("makeup", 0, 0, 24)]; }
  constructor() { super(); this.held = 0; this.makeup = null; this.frames = 0; this.live = true; this.port.onmessage = () => { this.live = false; }; }
  process([input], [output], p) {
    const n = input.length; if (!n) return this.live;
    const T = p.threshold[0], slope = 1 - 1 / p.ratio[0], W = p.knee[0], up = Math.exp(-1 / (sampleRate * p.attack[0])), down = Math.exp(-1 / (sampleRate * p.release[0])); let held = this.held, make = this.makeup ?? p.makeup[0];
    for (let i = 0; i < 128; i++) {
      let a = 0; for (let c = 0; c < n; c++) { const x = Math.abs(input[c][i]); if (x > a) a = x; }
      let cut = 0; if (a > 1e-6) { const over = db(a) - T; cut = 2 * over <= -W ? 0 : 2 * over < W ? (slope * (over + W / 2) ** 2) / (2 * W) : slope * over; }
      held = cut + (held - cut) * (cut > held ? up : down); held = finite(held); make += (p.makeup[0] - make) * 0.002;
      const g = gainOf(make - held); for (let c = 0; c < n; c++) output[c][i] = input[c][i] * g;
    }
    this.held = held; this.makeup = make;
    if ((this.frames += 128) >= 2048) { this.frames = 0; this.port.postMessage(held); }
    return this.live;
  }
}

/** The K weighting of ITU-R BS.1770: a shelf, then a low cut. Coefficients worked out for any sample rate. */
function weighting(rate) {
  const make = (f0, G, Q, shelf) => { const K = Math.tan((Math.PI * f0) / rate), a0 = 1 + K / Q + K * K, a1 = (2 * (K * K - 1)) / a0, a2 = (1 - K / Q + K * K) / a0; if (!shelf) return [1, -2, 1, a1, a2]; const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416; return [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0, a1, a2]; };
  return [make(1681.974450955533, 3.999843853973347, 0.7071752369554196, true), make(38.13547087602444, 0, 0.5003270373238773, false)];
}

/** The last thing before the ears. Looks 5 ms ahead, so nothing passes the ceiling, and says how loud the whole is. */
class Limiter extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [k("ceiling", -1, -24, 0), k("release", 0.12, 0.01, 2)]; }
  constructor() {
    super(); const L = (this.L = Math.round(sampleRate * 0.005)); this.delay = Array.from({ length: 8 }, () => new Float32Array(L)); this.at = 0;
    this.need = new Float32Array(L).fill(1); this.queue = new Int32Array(L + 1); this.head = 0; this.tail = 0; // The lowest gain in the window, kept as a rising queue.
    this.env = 1; this.past = new Float32Array(L).fill(1); this.sum = L; this.n = 0;
    this.w = weighting(sampleRate); this.z = Array.from({ length: 8 }, () => new Float64Array(4)); this.block = 0; this.blockAt = 0; this.span = Math.round(sampleRate / 10); this.blocks = new Float64Array(30); this.count = 0; this.peak = 0; this.low = 1; this.gated = new Float64Array(2000); this.live = true;
    this.port.onmessage = (e) => { if (e.data === "clear") this.gated.fill(0); else this.live = false; };
  }
  process([input], [output], p) {
    const L = this.L, n = Math.min(input.length, output.length, 8), ceiling = 10 ** (p.ceiling[0] / 20), back = 1 - Math.exp(-1 / (sampleRate * p.release[0])), size = L + 1;
    for (let i = 0; i < 128; i++) {
      let peak = 0; for (let c = 0; c < n; c++) { const x = Math.abs(finite(input[c][i])); if (x > peak) peak = x; }
      const slot = this.n % L, need = peak > ceiling ? ceiling / peak : 1; this.need[slot] = need;
      while (this.head !== this.tail && this.need[this.queue[(this.tail + size - 1) % size] % L] >= need) this.tail = (this.tail + size - 1) % size;
      this.queue[this.tail] = this.n; this.tail = (this.tail + 1) % size; if (this.queue[this.head] <= this.n - L) this.head = (this.head + 1) % size;
      const lowest = this.need[this.queue[this.head] % L]; this.env = Math.min(lowest, this.env + (1 - this.env) * back);
      this.sum += this.env - this.past[slot]; this.past[slot] = this.env; const g = Math.min(1, this.sum / L); if (g < this.low) this.low = g;
      const next = (slot + 1) % L; let loud = 0; // The oldest sample is the one about to be written over.
      for (let c = 0; c < output.length; c++) {
        const line = this.delay[c]; if (!line) continue; line[slot] = c < n ? finite(input[c][i]) : 0; let y = line[next] * g; if (y > ceiling) y = ceiling; else if (y < -ceiling) y = -ceiling; output[c][i] = y; const a = Math.abs(y); if (a > this.peak) this.peak = a;
        if (c === 3 && output.length >= 6) continue; const z = this.z[c], [s, h] = this.w, u = s[0] * y + z[0]; z[0] = s[1] * y - s[3] * u + z[1]; z[1] = s[2] * y - s[4] * u; const v = h[0] * u + z[2]; z[2] = h[1] * u - h[3] * v + z[3]; z[3] = h[2] * u - h[4] * v; loud += v * v * (c > 3 ? 1.41 : 1);
      }
      this.block += loud; if (++this.n >= 1 << 30) this.restart(); if (++this.blockAt >= this.span) this.tell();
    }
    return this.live;
  }
  /** Before the sample count can outgrow the queue: once in six hours. */
  restart() { this.n %= this.L; this.head = this.tail = 0; this.need.fill(this.env); this.queue[0] = this.n - 1; this.tail = 1; }
  tell() {
    this.blocks[this.count % 30] = this.block / this.span; this.block = 0; this.blockAt = 0; this.count++;
    const mean = (m) => { let s = 0; const from = Math.min(m, this.count); for (let i = 1; i <= from; i++) s += this.blocks[(this.count - i) % 30]; return s / from; }, lufs = (x) => (x > 1e-12 ? -0.691 + 10 * Math.log10(x) : -120), now = mean(4);
    this.gated[this.count % 2000] = now; // The last 200 seconds, leaving out silence and whatever is 10 under the rest.
    const over = (least) => { let s = 0, m = 0; for (const x of this.gated) if (x > least) { s += x; m++; } return m ? s / m : 0; };
    this.port.postMessage({ time: currentTime, momentary: lufs(now), short: lufs(mean(30)), whole: lufs(over(Math.max(1.17e-7, over(1.17e-7) * 0.1))), cut: db(this.low), peak: this.peak > 0 ? db(this.peak) : -120 }); this.low = 1; this.peak = 0;
  }
}

/** Eight echoes feeding one another. Its length and brightness can move while it rings. */
class Reverb extends AudioWorkletProcessor {
  static get parameterDescriptors() { return [k("seconds", 0.8, 0.05, 12), k("size", 1, 0.3, 2.5), k("damping", 5000, 200, 20000), k("predelay", 0.01, 0, 0.2)]; }
  constructor() {
    super(); this.base = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0611, 0.0677, 0.0739].map((s) => s * sampleRate); const pow = (s) => 2 ** Math.ceil(Math.log2(s));
    const room = pow(0.0739 * 2.5 * sampleRate + 64); this.lines = this.base.map(() => new Float32Array(room)); this.mask = room - 1; this.low = new Float64Array(8); this.out = new Float64Array(8); this.at = 0; this.size = null; this.pre = null; this.gain = new Float64Array(8);
    const wait = pow(0.2 * sampleRate + 256); this.wait = [new Float32Array(wait), new Float32Array(wait)]; this.waitMask = wait - 1;
    this.blur = [0.0047, 0.0036, 0.0127, 0.0093].map((s, i) => [0, 1].map((c) => ({ d: new Float32Array(Math.round((s + c * 0.0003) * sampleRate)), i: 0, g: i < 2 ? 0.7 : 0.6 }))); this.live = true; this.port.onmessage = () => { this.live = false; };
  }
  process([input], [output], p) {
    const L = input[0], R = input[1] ?? L, n = output.length, { lines, mask, low, out, gain, base } = this, seconds = p.seconds[0], a = 1 - Math.exp((-2 * Math.PI * Math.min(p.damping[0], sampleRate * 0.45)) / sampleRate);
    this.size ??= p.size[0]; this.pre ??= p.predelay[0] * sampleRate; const size = this.size, step = (Math.max(-2e-4, Math.min(2e-4, p.size[0] - size))) / 128, prestep = Math.max(-0.02, Math.min(0.02, (p.predelay[0] * sampleRate - this.pre) / 128)); let keep = 0;
    for (let j = 0; j < 8; j++) { gain[j] = 10 ** ((-3 * base[j] * size) / (sampleRate * seconds)); keep += gain[j] * gain[j]; } const even = 0.5 * Math.sqrt(1 - keep / 8);
    for (let i = 0; i < 128; i++) {
      const at = (this.at = (this.at + 1) & 0x3fffffff), s = size + step * i; this.pre += prestep; let l = 0, r = 0;
      for (let c = 0; c < 2; c++) { const w = this.wait[c]; w[at & this.waitMask] = L ? finite((c ? R : L)[i]) : 0; const far = at - this.pre, whole = Math.floor(far), f = far - whole; let x = w[whole & this.waitMask] * (1 - f) + w[(whole + 1) & this.waitMask] * f; for (const pair of this.blur) { const b = pair[c], old = b.d[b.i], v = x - b.g * old; b.d[b.i] = v; b.i = b.i + 1 === b.d.length ? 0 : b.i + 1; x = old + b.g * v; } if (c) r = x; else l = x; }
      let sum = 0; for (let j = 0; j < 8; j++) { const far = at - base[j] * s, whole = Math.floor(far), f = far - whole, x = lines[j][whole & mask] * (1 - f) + lines[j][(whole + 1) & mask] * f; low[j] += (x - low[j]) * a; out[j] = low[j]; sum += low[j]; }
      sum *= 0.25; for (let j = 0; j < 8; j++) lines[j][at & mask] = (j & 1 ? r : l) + (out[j] - sum) * gain[j] + 1e-20;
      // Two lines to each of the front pair in stereo; one each, all different, when there are more speakers.
      if (n <= 2) { output[0][i] = (out[0] + out[2] - out[4] - out[6]) * even; if (n > 1) output[1][i] = (out[1] + out[3] - out[5] - out[7]) * even; } else for (let c = 0; c < n; c++) output[c][i] = c === 3 ? 0 : out[c] * even * 1.4;
    }
    this.size += step * 128; return this.live;
  }
}
for (const [name, made] of Object.entries({ Meters, Compressor, Limiter, Reverb })) registerProcessor(`lab-${name.toLowerCase()}`, made);
