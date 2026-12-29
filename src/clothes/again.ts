// The running set, the red knit dress and the ribbed crop came with no thread of their own: a file of theirs says what
// colour the cloth is but not where on it a place lies. Here that is measured round the body, so the shader that draws the
// newer clothes draws these too. Shape, colour and the way they move stay as they were.
import { cutters, load, type BodyHead, type File } from "../town/person.js"; import { type Weave } from "./looks.js";
const mm = (v: number): number => Math.round(Math.min(1, Math.max(0, v / 0.064)) * 255);
/** Which pieces of which file, and as what: the weave, and how far out from the middle a leg's own middle is (0: round the trunk). */
const OLD: Record<string, Record<string, [Weave, number]>> = { "body-f-dress": { top: ["chunky", 0], skirt: ["chunky", 0] }, "body-f-run": { top: ["jersey", 0], jeans: ["jersey", 0.085] }, "body-f-tank": { top: ["chunky", 0] } };
export function rewoven(f: File<BodyHead>, how: Record<string, [Weave, number]>): File<BodyHead> {
  const h = f.head, own = new Map<number, ArrayBuffer>(); let key = 4e12; const P = f.at(Float32Array as never, h.rest, 4) as Float32Array;
  const meshes = h.meshes.map((m) => { const as = how[m.name]; if (!as || m.cut) return m; const [weave, apart] = as, n = m.count, cut = new ArrayBuffer(n * 16), cf = new Float32Array(cut), cu = new Uint8Array(cut), T = f.at(Uint8Array as never, m.tint, 1) as Uint8Array; let low = 9, high = -9; const sum = [0, 0, 0]; for (let i = 0; i < n; i++) { const y = P[(m.first + i) * 3 + 1]!; low = Math.min(low, y); high = Math.max(high, y); for (let j = 0; j < 3; j++) sum[j]! += T[i * 4 + j]! / n; }
    for (let i = 0; i < n; i++) { const x = P[(m.first + i) * 3]!, y = P[(m.first + i) * 3 + 1]!, z = P[(m.first + i) * 3 + 2]!, leg = apart && y < 0.80, r = leg ? 0.075 : 0.127, up = Math.min(1, Math.max(0, (y - 1.13) / 0.08)), round = Math.atan2(Math.abs(x) / 0.133, Math.abs(z - 0.036) / 0.100), /* Over the chest and the shoulders the ribs run straight up. */ a = leg ? Math.atan2(Math.abs(Math.abs(x) - apart), Math.abs(z - 0.01)) : round + (Math.asin(Math.min(1, Math.abs(x) / 0.150)) - round) * up * up * (3 - 2 * up); cf[i * 4] = a * r; cf[i * 4 + 1] = y; cu.set([mm(y - low), mm(high - y), 255, 128, 0, 0], i * 16 + 8); }
    const rgb = sum.map((v) => ((v / 255) ** 2).toFixed(3)).join(","); own.set(++key, cut); return { ...m, mat: `person.cut:${weave}:0.00:${rgb}`, cut: [key, n * 16] as [number, number] }; });
  return { head: { ...h, meshes }, at: (kind, s, bytes) => { const b = own.get(s[0]); return b ? new kind(b.slice(0)) : f.at(kind, s, bytes); } };
}
let raw = false; const cutter = (name: string): Promise<File<unknown>> | null => { const how = OLD[name]; if (!how || raw) return null; raw = true; const f = load<BodyHead>(name); raw = false; return f.then((x) => rewoven(x, how)); };
export function openAgain(): void { if (!cutters.includes(cutter)) cutters.push(cutter); }
