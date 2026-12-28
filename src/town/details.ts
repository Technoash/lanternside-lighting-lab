// Stand-ins for the game's CC0 textures: grey patterns that average a half, so a
// surface keeps its mean colour. Enough fine detail to judge the upscaler by.
import * as THREE from "three";
import type { Detail } from "./materials.js";
const SIZE = 512;
function rng(a: number): () => number { return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function draw(kind: Detail): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = SIZE; const g = c.getContext("2d", { willReadFrequently: true })!; const r = rng(kind.length * 977 + kind.charCodeAt(0));
  g.fillStyle = "#808080"; g.fillRect(0, 0, SIZE, SIZE);
  const grid = (w: number, h: number, gap: number, mortar: string, shift: boolean, vary: number): void => { g.fillStyle = mortar; g.fillRect(0, 0, SIZE, SIZE); for (let y = 0, row = 0; y < SIZE; y += h, row++) for (let x = shift && row % 2 ? -w / 2 : 0; x < SIZE; x += w) { const v = 128 + (r() - 0.5) * vary; g.fillStyle = `rgb(${v + 4},${v},${v - 4})`; g.fillRect(x + gap, y + gap, w - 2 * gap, h - 2 * gap); } };
  if (kind === "brick") grid(64, 21.333, 1.6, "#a5a29c", true, 60);
  if (kind === "paving") grid(128, 64, 1.5, "#58554f", true, 26);
  if (kind === "tiles") grid(64, 64, 1.5, "#5c5852", false, 34);
  if (kind === "wood") for (let x = 0; x < SIZE; x += 64) { const v = 128 + (r() - 0.5) * 40; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 63, SIZE); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.1})`; g.fillRect(x + r() * 62, r() * SIZE, 1, 60 + r() * 200); } }
  if (kind === "grass") for (let i = 0; i < 26000; i++) { const v = 70 + r() * 130; g.strokeStyle = `rgba(${v * 0.95},${v},${v * 0.7},.55)`; const x = r() * SIZE, y = r() * SIZE; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 7, y - 3 - r() * 8); g.stroke(); }
  const img = g.getImageData(0, 0, SIZE, SIZE), d = img.data, amount = kind === "asphalt" ? 70 : kind === "rough" ? 22 : kind === "grass" ? 8 : 16; let sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amount; for (let k = 0; k < 3; k++) { d[i + k] = d[i + k]! + n; sum[k]! += (d[i + k]! / 255) ** 2.2; } }
  const k = sum.map((s) => (0.5 / (s / (SIZE * SIZE))) ** (1 / 2.2)); for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) d[i + j] = d[i + j]! * k[j]!;
  g.putImageData(img, 0, 0); return c;
}
const made = new Map<Detail, THREE.Texture | null>();
export function detailTexture(kind: Detail, anisotropy: number): THREE.Texture | null {
  if (kind === "none") return null; const had = made.get(kind); if (had) return had;
  const t = new THREE.CanvasTexture(draw(kind)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = anisotropy; made.set(kind, t); return t;
}
/** Every detail texture there is, for a renderer that wants them side by side. */
export function detailLayers(): THREE.Texture[] { return (["asphalt", "paving", "brick", "grass", "rough", "wood", "tiles"] as const).map((k) => detailTexture(k, 16)!); }
export function leafTexture(): THREE.Texture {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!, r = rng(5); g.fillStyle = "#fff";
  for (let i = 0; i < 150; i++) { g.save(); g.translate(r() * 128, r() * 128); g.rotate(r() * 6.3); g.beginPath(); g.ellipse(0, 0, 8, 3.6, 0, 0, 6.3); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
