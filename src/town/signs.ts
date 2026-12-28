// Words for the signs. The town's own lettering is cut from a font this lab doesn't have, so boards arrive blank: this
// finds each one, decides what it should say, and sets it in the browser's own type on one shared sheet.
import * as THREE from "three";
const W = 2048, COLS = 2, ROWS = 32, WIDE = W / COLS, HIGH = W / ROWS, /** How much of a row is laid on the board: capitals in the middle, room for a tail below. */ TALL = 56;
/** Shops that never were, for boards whose building has no name. */
const SHOPS = ["Gull and Anchor", "Marlow Books", "Tidewater Café", "Harbour Hardware", "The Copper Kettle", "Pike and Sons", "Saltmarsh Bakery", "Corner Grocer", "Lantern Records", "Bright and Early", "The Net Loft", "Ferry Cycles", "Beacon Pharmacy", "Quayside Barber", "Wren and Finch", "Low Tide Surf", "Old Mill Deli", "Pebble Gifts", "Northside Laundry", "The Tin Fish", "Merrow Florist", "Sandpiper Toys", "Ropewalk Café", "Star Noodle House", "Cove Optical", "Hazel and Oak", "Captain's Chips", "Blue Door Studio", "Juniper Vintage", "Seaview Lettings"];
const FACES = ["600 44px Georgia, 'Times New Roman', serif", "700 42px 'Helvetica Neue', Arial, sans-serif", "italic 600 45px Georgia, serif", "700 40px 'Trebuchet MS', Verdana, sans-serif", "800 42px 'Avenir Next', 'Segoe UI', Arial, sans-serif"];
interface Board { at: THREE.Vector3; n: THREE.Vector3; w: number; h: number; dark: boolean }
export class Signs {
  readonly sheet = document.createElement("canvas"); private readonly g: CanvasRenderingContext2D; private readonly rows = new Map<string, { row: number; wide: number }>(); version = 0; /** Newly set words wait a moment, so a street of shops makes one upload. */ get busy(): boolean { return performance.now() - this.last < 400; } private last = 0;
  constructor() { this.sheet.width = this.sheet.height = W; this.g = this.sheet.getContext("2d", { willReadFrequently: true })!; this.g.fillStyle = "#fff";  }
  /** Where some words are on the sheet, set now if they never were. */
  private find(words: string, face: number): { row: number; wide: number } {
    const key = `${face}:${words}`; let r = this.rows.get(key); if (r) return r; const n = this.rows.size; if (n >= COLS * ROWS) return [...this.rows.values()][n % 7]!;
    const g = this.g, x = (n % COLS) * WIDE, y = Math.floor(n / COLS) * HIGH; g.font = FACES[face]!; const wide = Math.min(WIDE - 24, g.measureText(words).width); g.save(); g.beginPath(); g.rect(x, y, WIDE, HIGH); g.clip(); g.fillText(words, x + 12, y + HIGH / 2 + g.measureText("H").actualBoundingBoxAscent / 2, WIDE - 24); g.restore(); this.version++; this.last = performance.now(); r = { row: n, wide }; this.rows.set(key, r); return r;
  }
  /** One mesh of lettering for some boards. */
  letter(boards: { board: Board; words: string; face: number }[]): THREE.BufferGeometry {
    const n = boards.length, pos = new Float32Array(n * 12), nrm = new Int8Array(n * 16), tint = new Uint8Array(n * 16), uv = new Float32Array(n * 8), index = new Uint16Array(n * 6), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(), p = new THREE.Vector3();
    boards.forEach(({ board: b, words, face }, i) => {
      const { row, wide } = this.find(words, face), aspect = wide / TALL; let h = b.h * 0.755, w = h * aspect; const most = b.w * 0.84; if (w > most) { h *= most / w; w = most; } right.crossVectors(up, b.n).normalize(); const x = (row % COLS) * WIDE, y = Math.floor(row / COLS) * HIGH;
      [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].forEach(([s, t], c) => { p.copy(b.at).addScaledVector(b.n, 0.014).addScaledVector(right, s! * w).addScaledVector(up, t! * h); const o = i * 4 + c; pos.set([p.x, p.y, p.z], o * 3); nrm.set([b.n.x * 127, b.n.y * 127, b.n.z * 127, 0], o * 4); const v = b.dark ? [240, 232, 212] : [48, 46, 52]; tint.set([...v, 255], o * 4); uv.set([(x + 12 + (s! + 0.5) * wide) / W, 1 - (y + HIGH / 2 - t! * TALL) / W], o * 2); });
      index.set([0, 1, 2, 0, 2, 3].map((k) => k + i * 4), i * 6);
    });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nrm, 4, true)); g.setAttribute("tint", new THREE.BufferAttribute(tint, 4, true)); g.setAttribute("leafUv", new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(index, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
  /** What a shop's board says: its building's name, or a name made up for the place, always the same one. */
  static shop(at: THREE.Vector3, named: { name: string; type: string; rect?: number[] }[]): string { for (const b of named) { const r = b.rect; if (r && !/semi|flats|terrace|house|detached|bungalow/.test(b.type) && at.x > r[0]! - 1.2 && at.x < r[1]! + 1.2 && at.z > r[2]! - 1.2 && at.z < r[3]! + 1.2) return b.name; } return SHOPS[Math.abs(Math.round(at.x * 0.37) * 31 + Math.round(at.z * 0.37) * 17) % SHOPS.length]!; }
  static face(words: string): number { let h = 7; for (const c of words) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % FACES.length; }
}
/** The upright boards in a run of triangles: two triangles sharing an edge and a direction, wide enough to write on. */
export function boardsIn(vertices: Uint8Array, index: Uint32Array, min: number[], size: number[]): Board[] {
  const u = new Uint16Array(vertices.buffer, vertices.byteOffset), out: Board[] = [], seen = new Set<string>(), P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e = new THREE.Vector3(), f = new THREE.Vector3();
  for (let t = 0; t < index.length; t += 3) {
    for (let k = 0; k < 3; k++) { const i = index[t + k]! * 8; P[k]!.set(min[0]! + (u[i]! / 65535) * size[0]!, min[1]! + (u[i + 1]! / 65535) * size[1]!, min[2]! + (u[i + 2]! / 65535) * size[2]!); }
    const n = e.subVectors(P[1]!, P[0]!).clone().cross(f.subVectors(P[2]!, P[0]!)), area = n.length() / 2; if (area < 0.12) continue; n.normalize(); if (Math.abs(n.y) > 0.2) continue;
    const box = new THREE.Box3().setFromPoints(P), s = box.getSize(new THREE.Vector3()), h = s.y, w = Math.hypot(s.x, s.z); if (h < 0.22 || h > 2.4 || w < h * 2.2 || Math.abs(area - (w * h) / 2) > area * 0.15) continue;
    const at = box.getCenter(new THREE.Vector3()), key = `${at.x.toFixed(1)},${at.y.toFixed(1)},${at.z.toFixed(1)},${n.x.toFixed(1)},${n.z.toFixed(1)}`; if (seen.has(key)) continue; seen.add(key); const o = index[t]! * 16 + 8, l = (vertices[o]! * 0.3 + vertices[o + 1]! * 0.6 + vertices[o + 2]! * 0.1) / 255; out.push({ at, n, w: Math.min(w, h * 9), h: Math.min(h, 0.9), dark: l < 0.62 });
  } return out;
}
