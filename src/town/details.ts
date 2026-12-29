// Stand-ins for the game's CC0 textures, made here: each a pattern whose light averages a half, so a surface keeps its mean
// colour, and in its alpha how high each point stands, so light can catch the joints and stones.
import * as THREE from "three";
import type { Detail } from "./materials.js";
const SIZE = 512, N = SIZE * SIZE;
function rng(a: number): () => number { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const wrap = (v: number, n: number): number => ((v % n) + n) % n, step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth noise that joins up with itself: `n` by `m` lumps across. */
function lumps(r: () => number, n: number, m = n): (x: number, y: number) => number {
  const g = Float32Array.from({ length: n * m }, () => r()); return (x, y) => { const u = (x / SIZE) * n, v = (y / SIZE) * m, i = Math.floor(u), j = Math.floor(v), f = u - i, h = v - j, a = f * f * (3 - 2 * f), b = h * h * (3 - 2 * h), at = (p: number, q: number): number => g[wrap(q, m) * n + wrap(p, n)]!; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; };
}
/** The nearest of n by n scattered points: how far, how far the next, and a number of its own. */
function stones(r: () => number, n: number): (x: number, y: number) => [number, number, number] {
  const p = Float32Array.from({ length: n * n * 3 }, () => r()), c = SIZE / n; return (x, y) => { const i = Math.floor(x / c), j = Math.floor(y / c); let a = 1e9, b = 1e9, own = 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const k = (wrap(j + v, n) * n + wrap(i + u, n)) * 3, dx = (i + u + p[k]!) * c - x, dy = (j + v + p[k + 1]!) * c - y, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; own = p[k + 2]!; } else if (d < b) b = d; } return [a / c, b / c, own]; };
}
/** How bright, how warm, and how high, for each point of a pattern; and how much moss there is on it. */
type Point = (x: number, y: number) => [number, number, number, number?];
function pattern(kind: Detail): Point {
  const r = rng(kind.length * 977 + kind.charCodeAt(0)), fine = lumps(r, 256), mid = lumps(r, 64), soft = lumps(r, 16), broad = lumps(r, 5);
  /** Blocks laid in rows: how far in from the joint, and the block's own number. */
  const laid = (w: number, h: number, shift: number): ((x: number, y: number) => [number, number, number]) => { const nx = Math.round(SIZE / w), ny = Math.round(SIZE / h), own = Float32Array.from({ length: nx * ny * 2 }, () => r()); return (x, y) => { const j = Math.floor(y / h), X = x + (j % 2) * shift * w, i = Math.floor(X / w), u = X - i * w, v = y - j * h, k = (wrap(j, ny) * nx + wrap(i, nx)) * 2; return [Math.min(u, w - u, v, h - v), own[k]!, own[k + 1]!]; }; };
  if (kind === "brick") { const b = laid(64, SIZE / 24, 0.5); return (x, y) => { const [e, own, two] = b(x, y), rag = e + (mid(x, y) - 0.5) * 1.6, k = step(0.9, 2.6, rag), pit = step(0.78, 0.95, fine(x, y)) * 0.25; const tone = own < 0.12 ? 0.62 : own > 0.9 ? 1.22 : 0.88 + own * 0.24; return [k * (tone * (0.92 + 0.16 * fine(x, y)) * (0.93 + 0.14 * soft(x, y)) - pit * 0.3) + (1 - k) * (1.02 + 0.2 * fine(x, y)), k * (two - 0.5) * 0.10 - (1 - k) * 0.06, k * (0.8 + 0.12 * fine(x, y) - pit * 0.5) + (1 - k) * 0.25]; }; }
  if (kind === "paving") { const b = laid(128, 64, 0.5), chips = stones(r, 90); return (x, y) => { const [e, own, two] = b(x, y), k = step(0.8, 3.2, e + (mid(x, y) - 0.5) * 1.4), c = chips(x, y), fleck = c[2] > 0.72 && c[0] < 0.42 ? (c[2] - 0.86) * 1.6 : 0; return [k * ((0.86 + 0.22 * own) * (0.94 + 0.12 * soft(x, y)) * (0.95 + 0.10 * fine(x, y)) + fleck) + (1 - k) * 0.42, k * (two - 0.5) * 0.07, k * (0.74 + 0.10 * own + 0.10 * fine(x, y)) + (1 - k) * 0.15]; }; }
  if (kind === "tiles") { const b = laid(64, 64, 0); return (x, y) => { const [e, own, two] = b(x, y), k = step(0.8, 2.4, e); return [k * (0.86 + 0.26 * own) * (0.94 + 0.12 * soft(x, y)) + (1 - k) * 0.42, k * (two - 0.5) * 0.08, k * (0.78 + 0.08 * step(2, 9, e)) + (1 - k) * 0.2]; }; }
  if (kind === "zigzag") { // Blocks that lock into each other: rows of bricks whose every edge is a zigzag. Baked in several lots, so no two beside each other match, and moss in the joints.
    const b = laid(64, 32, 0.5), saw = (v: number, n: number): number => { const t = wrap(v, n) / n; return (t < 0.5 ? t * 4 - 1 : 3 - t * 4) * 4.2; }, LOTS: [number, number][] = [[0.86, 0.235], [0.98, 0.22], [1.08, 0.17], [0.80, 0.24], [1.12, 0.13], [0.95, 0.105], [0.80, 0.12], [1.03, 0.20]], chips = stones(r, 110);
    return (x, y) => { const [e, own, two] = b(x + saw(y, 32), y + saw(x, 32)), rag = e + (mid(x, y) - 0.5) * 2.4 - step(0.72, 0.9, soft(x, y)) * 0.9, k = step(0.7, 2.7, rag), [tone, warm] = LOTS[Math.floor(own * 7.999)]!, c = chips(x, y), pit = step(0.35, 0.15, c[0]) * step(0.62, 0.8, c[2]), moss = step(0.38, 0.72, broad(x, y) * 0.55 + soft(x, y) * 0.45); return [k * (tone * (0.92 + 0.16 * two) * (0.90 + 0.12 * fine(x, y) + 0.10 * mid(x, y)) - pit * 0.14) + (1 - k) * (0.30 + 0.20 * fine(x, y) + 0.14 * moss), k * (warm + (two - 0.5) * 0.06) + (1 - k) * 0.12, k * (0.72 + 0.10 * own + 0.10 * fine(x, y) - pit * 0.35) + (1 - k) * (0.12 + 0.22 * moss * mid(x, y)), (1 - k) * moss + k * 0.10 * moss]; }; }
  if (kind === "wood") { const own = Float32Array.from({ length: 8 * 3 }, () => r()), grain = lumps(r, 170, 6), knots = stones(r, 7); return (x, y) => { const i = Math.floor(x / 64), u = x - i * 64, e = Math.min(u, 64 - u), k = step(0.4, 1.8, e), Y = y + own[i * 3]! * SIZE, kn = knots(x, Y), ring = kn[2] > 0.93 ? Math.max(0, 1 - kn[0] * 5.5) : 0, bend = u * 0.35 + (broad(x, Y) - 0.5) * 26 + ring * 14, g = 0.5 + 0.5 * Math.sin(bend * 1.7 + own[i * 3 + 1]! * 9), f = grain(x, Y); return [k * ((0.84 + 0.30 * own[i * 3 + 2]!) * (0.88 + 0.10 * g + 0.16 * f) - ring * 0.22) + (1 - k) * 0.3, (own[i * 3 + 1]! - 0.5) * 0.10 - ring * 0.05, k * (0.72 + 0.10 * f + 0.06 * g) + (1 - k) * 0.15]; }; }
  if (kind === "asphalt") { const big = stones(r, 86), small = stones(r, 150); return (x, y) => { const a = big(x, y), b = small(x, y), s = step(0.60, 0.30, a[0]) * step(0.3, 0.45, a[2]), t = step(0.55, 0.3, b[0]); const tone = 0.80 + s * (a[2] - 0.45) * 0.75 + (1 - s) * (0.22 * t * b[2] + 0.16 * (fine(x, y) - 0.5)); return [tone * (0.9 + 0.2 * soft(x, y)), (a[2] - 0.6) * 0.10 * s, 0.35 + 0.42 * s + 0.16 * t]; }; }
  if (kind === "rough") return (x, y) => { const pit = step(0.80, 0.97, mid(x, y)) * step(0.4, 0.8, fine(x, y)); return [0.90 + 0.10 * fine(x, y) + 0.10 * (mid(x, y) - 0.5) + 0.10 * (soft(x, y) - 0.5) - pit * 0.18, (broad(x, y) - 0.5) * 0.03, 0.6 + 0.18 * fine(x, y) + 0.16 * (mid(x, y) - 0.5) - pit * 0.3]; };
  const tufts = stones(r, 120); return (x, y) => { const t = tufts(x, y); return [0.62 + 0.5 * t[2] * (1 - t[0]) + 0.25 * fine(x, y) + 0.2 * (soft(x, y) - 0.5), (t[2] - 0.5) * 0.12, 0.4 + 0.5 * (1 - t[0])]; };
}
/** The pattern's own bytes: rgb as sRGB, and its heights. */
const bytes = new Map<Detail, Uint8ClampedArray>();
export function detailBytes(kind: Detail): Uint8ClampedArray {
  let out = bytes.get(kind); if (out) return out; out = new Uint8ClampedArray(N * 4); const f = pattern(kind), rgb = new Float32Array(N * 3), sum = [0, 0, 0];
  for (let y = 0, i = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++, i++) { const [v, warm, high, moss = 0] = f(x, y), c = [v * (1 + warm) * (1 - 0.24 * moss), v * (1 + 0.02 * moss), v * (1 - warm) * (1 - 0.42 * moss)]; for (let k = 0; k < 3; k++) { const l = Math.max(0.01, c[k]!); rgb[i * 3 + k] = l * l; sum[k]! += l * l; } out[i * 4 + 3] = high * 255; }
  for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = 255 * Math.min(1, (rgb[i * 3 + k]! * 0.5 * N) / sum[k]!) ** (1 / 2.2); bytes.set(kind, out); return out;
}
const made = new Map<Detail, THREE.Texture | null>();
export function detailTexture(kind: Detail, anisotropy: number): THREE.Texture | null {
  if (kind === "none") return null; const had = made.get(kind); if (had) return had;
  const c = document.createElement("canvas"); c.width = c.height = SIZE; const solid = detailBytes(kind).slice(); for (let i = 3; i < solid.length; i += 4) solid[i] = 255; c.getContext("2d")!.putImageData(new ImageData(solid as Uint8ClampedArray<ArrayBuffer>, SIZE, SIZE), 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; t.userData.bytes = detailBytes(kind); made.set(kind, t); return t;
}
/** Every detail texture there is, for a renderer that wants them side by side. surfaces.wgsl.ts knows them by their places here. */
export function detailLayers(): THREE.Texture[] { return (["asphalt", "paving", "brick", "grass", "rough", "wood", "tiles", "zigzag"] as const).map((k) => detailTexture(k, 16)!); }
/** Sprigs: twigs with pointed leaves either side, some behind others. The holes are what the light comes through. */
export function leafTexture(): THREE.Texture {
  const S = 512, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d")!, r = rng(5);
  const leaf = (x: number, y: number, a: number, l: number, v: number): void => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (x + dx < -40 || x + dx > S + 40 || y + dy < -40 || y + dy > S + 40) continue; g.save(); g.translate(x + dx, y + dy); g.rotate(a); const w = l * 0.27, tone = (k: number): string => `rgb(${Math.min(255, v * k * 1.03)},${Math.min(255, v * k)},${Math.min(255, v * k * 0.88)})`; g.fillStyle = tone(1); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.35, -w * 1.5, l, 0); g.lineTo(0, 0); g.fill(); g.fillStyle = tone(0.82); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.35, w * 1.5, l, 0); g.lineTo(0, 0); g.fill(); g.strokeStyle = tone(1.22); g.lineWidth = 1.1; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.92, 0); g.stroke(); g.restore(); } };
  for (let t = 0; t < 34; t++) { const x = r() * S, y = r() * S, a = r() * 6.3, long = 70 + r() * 70, depth = 0.55 + 0.45 * (t / 34); for (let k = 0; k < 9; k++) { const s = (k / 8) * long, side = k % 2 ? 1 : -1, bend = Math.sin(k * 0.5) * 6; leaf(x + Math.cos(a) * s - Math.sin(a) * bend, y + Math.sin(a) * s + Math.cos(a) * bend, a + side * (0.5 + r() * 0.55), 26 + r() * 16, 215 * depth * (0.78 + r() * 0.4)); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/**
 * Four sprays of leaves, one to each quarter, which is how the map's cards are cut. Every one is a bunch with nothing at its corners: a card is then never
 * seen as a card, near or from so far that its leaves have run together.
 */
export function sprays(): HTMLCanvasElement {
  const S = 1024, Q = S / 2, c = document.createElement("canvas"); c.width = c.height = S; const g = c.getContext("2d")!, r = rng(23), tone = (v: number, k: number): string => `rgb(${Math.min(255, v * k * 1.03)},${Math.min(255, v * k)},${Math.min(255, v * k * 0.88)})`;
  const leaf = (x: number, y: number, a: number, l: number, v: number): void => { g.save(); g.translate(x, y); g.rotate(a); const w = l * (0.23 + r() * 0.07); for (const side of [-1, 1]) { g.fillStyle = tone(v, side < 0 ? 1 : 0.82); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.18, side * w * 1.1, l * 0.62, side * w * 1.05, l, 0); g.lineTo(0, 0); g.fill(); } g.strokeStyle = tone(v, 1.2); g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
  for (let q = 0; q < 4; q++) {
    const cx = ((q & 1) + 0.5) * Q, cy = ((q >> 1) + 0.5) * Q, room = Q * 0.455, turn = r() * 6.2832;
    /** A twig with leaves either side, that stops where the card's round ends. */
    const twig = (x: number, y: number, a: number, long: number, shade: number, forks: number): void => {
      const N = Math.max(3, Math.round(long / 19)), step = long / N, bend = (r() - 0.5) * 1.3;
      for (let k = 0; k < N; k++) {
        const nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step, l = 32 + r() * 18; if (Math.hypot(nx - cx, ny - cy) > room - l * 0.9) { leaf(x, y, a, l, 215 * shade); return; }
        g.strokeStyle = tone(105, shade); g.lineWidth = (forks ? 4 : 2.4) - (1.6 * k) / N; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += bend / N; const side = k % 2 ? 1 : -1;
        if (forks && k % 2) twig(x, y, a + (k % 4 === 1 ? 1 : -1) * (0.65 + r() * 0.5), Q * (0.13 + 0.2 * r()) * (1.15 - (0.7 * k) / N), shade * (0.88 + 0.24 * r()), 0); leaf(x, y, a + side * (0.5 + r() * 0.6), l, 215 * shade * (0.8 + r() * 0.36));
      } leaf(x, y, a, 34, 215 * shade);
    };
    // Boughs that cross the middle one over another, the lower ones darker, no two alike.
    for (let t = 0; t < 3; t++) { const a = turn + t * 2.2 + (r() - 0.5) * 0.7, back = Q * (0.40 - 0.05 * t); twig(cx - Math.cos(a) * back + (r() - 0.5) * 60, cy - Math.sin(a) * back + (r() - 0.5) * 60, a, Q * (0.84 - 0.08 * t), 0.7 + 0.14 * t, 1); }
  } return c;
}
