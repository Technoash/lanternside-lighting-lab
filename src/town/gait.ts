// A small network in place of looking the next moment up in the recordings: the body a thirtieth of a second on, from the
// body now and a moment ago, where in the stride it is, where the player's point will be over the next second, and how the
// ground rises on the way there. Its two hidden layers turn with the stride: each is three sets of weights, mixed by the
// sine and cosine of the stride. Taught from the same recordings (learned-movement/py/l3_train.py). Off unless a walker is given one.
export const GAIT = { state: 82, control: 12, ground: 4, /** Where the stride's sine and cosine go in. */ stride: 164 };
export class Gait {
  readonly inN: number; readonly hid: number; readonly outN: number; private readonly p: Float32Array[]; private readonly x3: Float32Array; private readonly a1: Float32Array; private readonly a3: Float32Array; private readonly a2: Float32Array; readonly x: Float32Array; readonly y: Float32Array;
  constructor(file: ArrayBuffer) {
    const n = new Uint32Array(file, 0, 1)[0]!, head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, n))) as { in: number; hidden: number; out: number }, I = (this.inN = head.in), H = (this.hid = head.hidden), O = (this.outN = head.out); let o = 4 + n;
    this.p = [I, I, O, O, 3 * I * H, H, 3 * H * H, H, H * O, O].map((l) => { const a = new Float32Array(file.slice(o, o + l * 4)); o += l * 4; return a; }); if (o !== file.byteLength) throw new Error("gait: not the file this was written for");
    this.x3 = new Float32Array(3 * I); this.a1 = new Float32Array(H); this.a3 = new Float32Array(3 * H); this.a2 = new Float32Array(H); this.x = new Float32Array(I); this.y = new Float32Array(O);
  }
  private layer(x: Float32Array, w: Float32Array, b: Float32Array, out: Float32Array, soft: boolean): void { const m = out.length, n = x.length; out.set(b); for (let i = 0; i < n; i++) { const v = x[i]!; if (v === 0) continue; const r = i * m; for (let j = 0; j < m; j++) out[j] = out[j]! + v * w[r + j]!; } if (soft) for (let j = 0; j < m; j++) { const z = out[j]!; if (z < 0) out[j] = Math.exp(z) - 1; } }
  /** From `x` as the game has it to `y` as the game wants it. */
  run(): void {
    const [xm, xs, ym, ys, w0, b0, w1, b1, w2, b2] = this.p as [Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array, Float32Array], { x, y, x3, a1, a3, inN: I, hid: H } = this, s = x[GAIT.stride]!, c = x[GAIT.stride + 1]!;
    for (let i = 0; i < I; i++) { const v = (x[i]! - xm[i]!) / xs[i]!; x3[i] = v; x3[I + i] = v * s; x3[2 * I + i] = v * c; } this.layer(x3, w0, b0, a1, true); for (let i = 0; i < H; i++) { const v = a1[i]!; a3[i] = v; a3[H + i] = v * s; a3[2 * H + i] = v * c; } this.layer(a3, w1, b1, this.a2, true); this.layer(this.a2, w2, b2, y, false); for (let j = 0; j < this.outN; j++) y[j] = y[j]! * ys[j]! + ym[j]!;
  }
}
