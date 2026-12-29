// How thick the clouds are at a place, for the processor: the same sum as `density` in sky.wgsl.ts, on the same noise, read back from the card once.
import { BASE, SPAN, TOP } from "./sky.wgsl.js";
const clamp = (x: number, a = 0, b = 1): number => Math.min(b, Math.max(a, x)), step = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number): number => a + (b - a) * t, squeeze = (x: number, a: number, b: number): number => clamp((x - a) / (b - a));
export class Clouds {
  private bytes: Uint8Array | null = null; private asked = false; private n = 0;
  fetch(d: GPUDevice, cube: GPUTexture, n: number): void {
    if (this.asked) return; this.asked = true; this.n = n; const b = d.createBuffer({ size: n * n * n * 4, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), e = d.createCommandEncoder(); e.copyTextureToBuffer({ texture: cube }, { buffer: b, bytesPerRow: n * 4, rowsPerImage: n }, [n, n, n]); d.queue.submit([e.finish()]);
    void b.mapAsync(GPUMapMode.READ).then(() => { this.bytes = new Uint8Array(b.getMappedRange()).slice(); b.destroy(); }, () => { this.asked = false; });
  }
  /** One of the noise's four numbers, evened out between its points and joined up with itself, as the card reads it. */
  private at(x: number, y: number, z: number, k: number): number {
    const n = this.n, a = this.bytes!, X = x * n - 0.5, Y = y * n - 0.5, Z = z * n - 0.5, i = Math.floor(X), j = Math.floor(Y), l = Math.floor(Z), w = (v: number): number => ((v % n) + n) % n, x0 = w(i), x1 = w(i + 1), y0 = w(j), y1 = w(j + 1), z0 = w(l), z1 = w(l + 1), g = (p: number, q: number, r: number): number => a[((r * n + q) * n + p) * 4 + k]!, u = X - i, v = Y - j;
    const flat = (r: number): number => mix(mix(g(x0, y0, r), g(x1, y0, r), u), mix(g(x0, y1, r), g(x1, y1, r), u), v); return mix(flat(z0), flat(z1), Z - l) / 255;
  }
  density(x0: number, h: number, z0: number, cover: number): number {
    const k = (h - BASE) / (TOP - BASE); if (!this.bytes || cover <= 0 || k <= 0 || k >= 1) return 0; let x = x0, z = z0, plenty = 0; const out = step(5000, 16000, Math.hypot(x, z));
    if (out > 0) { const p = x / 91000, q = z / 91000; plenty = (this.at(p * 1.6, 0.52, q * 1.6, 3) - 0.5) * 0.9 * out; x += (this.at(p, 0.23, q, 3) - 0.5) * 4200 * out; z += (this.at(q, 0.79, p, 3) - 0.5) * 4200 * out; }
    const where = this.at(x / SPAN, 0.13, z / SPAN, 3), shut = clamp(cover * 3 - 2), gaps = this.at((x * 4) / SPAN, 0.71, (z * 4) / SPAN, 3) - 0.5, lot = clamp(where + gaps * 0.8 * (1 - shut) + (cover - 0.5) * 1.6 + plenty * (1 - shut)); if (lot <= 0.3 && cover <= 1) return 0;
    const tall = mix(0.35, 1, step(0.45, 0.85, lot)), shape = step(0, 0.1, k) * (1 - step(tall * 0.55, tall, k)); if (shape <= 0) return 0;
    let d = squeeze(this.at(x / 3072, h / 2600, z / 3072, 0) * shape, 1 - lot * 0.92, 1) * step(0.3, 0.55, lot); if (d > 0) { const body = this.at((x * 2) / SPAN, 0.37, (z * 2) / SPAN, 3); d *= 2 ** mix(mix(-4.4, 0.8, clamp((body - 0.3 + (cover - 0.5) * 0.25) / 0.34)), 0.3, shut); }
    const least = Math.max(0, cover - 1) * shape; if (d <= 0) return least; const b = this.at(x / 3072, h / 2600, z / 3072, 2) * 0.05, nib = mix(1 - this.at(x / 768, h / 768 + b, z / 768, 1), this.at(x / 768, h / 768 + b, z / 768, 2), clamp(k * 4)); return Math.max(squeeze(clamp(d), nib * 0.34, 1), least);
  }
}
