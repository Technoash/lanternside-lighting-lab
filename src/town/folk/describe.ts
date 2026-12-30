// A person as a short row of numbers. Each control is a whole number that fits a byte; the order only ever grows, so that an
// old text still means the same person. All at their marks is the present her or him, exactly.
export type Sex = "f" | "m";
export interface Control { id: string; /** What it is called, and what its two ends are. */ name: string; less: string; more: string; group: string; min: number; max: number; /** Where it stands for her and for him, as they are. */ mark: [number, number]; /** Moves points; without it, it is about colour or fine detail. */ shape: boolean }
export const GROUPS = ["At a glance", "Build", "Head", "Brow", "Cheeks", "Jaw and chin", "Eyes", "Nose", "Mouth", "Ears", "Not quite even", "Skin", "Moles", "Eye and brow colour", "Hair colour", "Lashes", "Nails"] as const;
type Row = [id: string, name: string, less: string, more: string, min?: number, max?: number, mark?: number | [number, number]];
const list = (group: (typeof GROUPS)[number] | "None", shape: boolean, rows: Row[]): Control[] => rows.map(([id, name, less, more, min = -100, max = 100, mark = 0]) => ({ id, name, less, more, group, min, max, mark: typeof mark === "number" ? [mark, mark] : mark, shape }));
export const CONTROLS: readonly Control[] = [
  ...list("At a glance", true, [["age", "Age", "as now", "old", 0], ["full", "Leaner or fuller", "lean", "full"], ["strong", "Softer or stronger", "soft", "strong"], ["kinlong", "Long nose, narrow face", "none", "all", 0], ["kinwide", "Broad cheeks, low bridge", "none", "all", 0], ["kinlips", "Broad nose, full lips", "none", "all", 0]]),
  ...list("Head", true, [["headlong", "Length", "short", "long"], ["headwide", "Width", "narrow", "wide"], ["headdeep", "Front to back", "shallow", "deep"], ["taper", "Widest at", "the jaw", "the brow"], ["square", "Outline", "oval", "square"], ["forehigh", "Forehead height", "low", "high"], ["foreround", "Forehead shape", "sloping", "rounded"], ["temples", "Temples", "hollow", "full"]]),
  ...list("Brow", true, [["ridge", "Brow ridge", "flat", "heavy"], ["browhigh", "Brows' height", "low", "high"], ["browangle", "Brows' angle", "outer end down", "outer end up"]]),
  ...list("Cheeks", true, [["cheekbone", "Cheekbones", "flat", "strong"], ["cheekfull", "Cheeks", "hollow", "full"], ["cheekhigh", "Cheeks' height", "low", "high"]]),
  ...list("Jaw and chin", true, [["jawwide", "Jaw width", "narrow", "wide"], ["jawdrop", "Jaw's corner", "high", "low"], ["chinwide", "Chin width", "pointed", "broad"], ["chinlong", "Chin length", "short", "long"], ["chinout", "Chin forward", "back", "forward"], ["cleft", "Cleft", "none", "deep", 0]]),
  ...list("Eyes", true, [["eyesize", "Size", "small", "large"], ["eyegap", "Spacing", "close", "wide"], ["eyehigh", "Height", "low", "high"], ["eyedeep", "Depth", "forward", "deep-set"], ["eyetilt", "Tilt", "outer end down", "outer end up"], ["eyeopen", "Lids", "narrow", "open"], ["lidfold", "Upper lid", "bare", "hooded"], ["innerfold", "Inner corner's fold", "none", "full", 0], ["bags", "Under the eye", "flat", "heavy"]]),
  ...list("Nose", true, [["noselong", "Length", "short", "long"], ["noseout", "How far out", "flat", "far"], ["bridgehigh", "Bridge height", "low", "high"], ["bridgewide", "Bridge width", "thin", "broad"], ["hump", "Bridge line", "scooped", "humped"], ["tipup", "Tip", "down", "up"], ["tipwide", "Tip width", "fine", "round"], ["nostrils", "Nostrils", "narrow", "wide"]]),
  ...list("Mouth", true, [["mouthwide", "Width", "small", "wide"], ["lipup", "Upper lip", "thin", "full"], ["liplow", "Lower lip", "thin", "full"], ["corners", "Corners", "down", "up"], ["bow", "Bow of the lip", "flat", "sharp"], ["mouthhigh", "Height", "low", "high"], ["mouthout", "How far out", "back", "forward"]]),
  ...list("Ears", true, [["earsize", "Size", "small", "large"], ["earout", "Stand out", "flat", "out"], ["earlobe", "Lobes", "small", "large"]]),
  ...list("Not quite even", true, [["oneeye", "One eye higher", "their left", "their right"], ["oneopen", "One eye wider", "their left", "their right"], ["onebrow", "One brow higher", "their left", "their right"], ["onenose", "Nose to one side", "their left", "their right"], ["onemouth", "Mouth to one side", "their left", "their right"], ["onejaw", "Jaw to one side", "their left", "their right"]]),
  ...list("Skin", false, [["tone", "Colour", "fair", "deep", 0, 100, [24, 40]], ["warm", "Undertone", "rosy", "golden"], ["ruddy", "Redness", "even", "ruddy", 0], ["freckles", "Freckles", "none", "many", 0], ["freckledark", "Freckles' strength", "faint", "strong", 0, 100, 40], ["lines", "Lines", "fewer than their age", "more"]]),
  /* A place in the text that was once something and is nought now, so that older texts still read. In no group: no slider. */ ...list("None", false, [["spare", "", "", "", 0, 0]]),
  ...list("Skin", false, [["lipred", "Lip colour", "bare", "painted", 0], ["liphue", "Lip shade", "brown", "pink", 0, 100, 50]]),
  ...list("Moles", false, [1, 2, 3, 4].flatMap((k): Row[] => [[`mole${k}`, `Mole ${k}`, "none", "large", 0], [`mole${k}x`, `Mole ${k} across`, "their right", "their left"], [`mole${k}y`, `Mole ${k} up`, "chin", "forehead"]])),
  ...list("Eye and brow colour", false, [["iris", "Eyes", "darkest brown", "grey", 0, 100, [24, 60]], ["irislight", "Eyes lighter", "darker", "lighter"], ["browthick", "Brows' thickness", "thin", "thick"], ["browdark", "Brows' colour", "lighter", "darker"]]),
  ...list("Hair colour", false, [["hairlight", "Darkness", "as picked, then black", "fair", 0], ["hairred", "Redness", "none", "red", 0], ["grey", "Grey", "none", "white", 0]]),
  ...list("Nails", false, [["nails", "Nail colour", "bare", "painted", 0], ["nailhue", "Nail shade", "red", "pale", 0]]),
  ...list("Lashes", false, [["lashes", "Lashes", "sparse", "made up"]]),
  ...list("Build", true, [["tall", "Height", "short", "tall"], ["weight", "Weight", "light", "heavy"], ["muscle", "Muscle", "slight", "strong"], ["shoulders", "Shoulders", "narrow", "broad"], ["chest", "Chest", "flat", "full"], ["waist", "Waist", "slim", "thick"], ["hips", "Hips", "slim", "wide"], ["belly", "Belly", "flat", "round"], ["seat", "Seat", "flat", "full"], ["armlong", "Arms", "short", "long"], ["leglong", "Legs", "short", "long"], ["necklong", "Neck length", "short", "long"], ["neckthick", "Neck", "thin", "thick"], ["hands", "Hands", "small", "large"], ["feet", "Feet", "small", "large"]]),
];
export const AT: Readonly<Record<string, number>> = Object.fromEntries(CONTROLS.map((c, i) => [c.id, i]));
/** Which of the two they start from, and every control in order. */
export interface Folk { sex: Sex; v: Int8Array }
export const VERSION = 1; /** Bytes a person takes. */ export const BYTES = 2 + CONTROLS.length;
export const fresh = (sex: Sex): Folk => ({ sex, v: Int8Array.from(CONTROLS, (c) => c.mark[sex === "f" ? 0 : 1]) });
export const get = (f: Folk, id: string): number => f.v[AT[id]!]!;
export const put = (f: Folk, id: string, x: number): void => { const c = CONTROLS[AT[id]!]!; f.v[AT[id]!] = Math.round(Math.min(c.max, Math.max(c.min, x))); };
/** Are they just as her or him? */
export const plain = (f: Folk): boolean => { const k = f.sex === "f" ? 0 : 1; return CONTROLS.every((c, i) => c.mark[k] === f.v[i]); };
export const copy = (f: Folk): Folk => ({ sex: f.sex, v: f.v.slice() });
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/** As text to copy: "P1." and the bytes. The name is not in it. */
export function write(f: Folk): string {
  const b = new Uint8Array(BYTES); b[0] = VERSION; b[1] = f.sex === "f" ? 0 : 1; b.set(new Uint8Array(f.v.buffer, f.v.byteOffset, f.v.length), 2); let o = `P${VERSION}.`; for (let i = 0; i < b.length; i += 3) { const w = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0), n = Math.min(3, b.length - i); for (let k = 0; k <= n; k++) o += ABC[(w >> (18 - 6 * k)) & 63]; } return o;
}
/** Back from text. Shorter than now: from before some controls were added, which stay at their marks. Null when it is no person. */
export function read(text: string): Folk | null {
  const m = /P1\.([\w-]{4,400})/.exec(text.trim()); if (!m) return null; const s = m[1]!, b: number[] = []; for (let i = 0; i < s.length; i += 4) { const q = [0, 1, 2, 3].map((k) => (i + k < s.length ? ABC.indexOf(s[i + k]!) : -1)), n = q.filter((x) => x >= 0).length, w = q.reduce((a, x) => a * 64 + Math.max(0, x), 0); for (let k = 0; k < n - 1; k++) b.push((w >> (16 - 8 * k)) & 255); }
  if (b[0] !== VERSION || b[1]! > 1 || b.length > BYTES) return null; const f = fresh(b[1] ? "m" : "f"); for (let i = 2; i < b.length; i++) put(f, CONTROLS[i - 2]!.id, (b[i]! << 24) >> 24); return f;
}
/** Shares of the shape sets, -1 to 1, held back where many pull at one place at once: each may go to its end, but not all of one group together. */
export function shares(f: Folk): Record<string, number> {
  const o: Record<string, number> = {}, by = new Map<string, number>(); for (const [i, c] of CONTROLS.entries()) if (c.shape) { const x = f.v[i]! / 100; o[c.id] = x; if (!c.id.startsWith("kin")) by.set(c.group, (by.get(c.group) ?? 0) + x * x); }
  for (const c of CONTROLS) if (c.shape && !c.id.startsWith("kin")) { const all = Math.sqrt(by.get(c.group)!), most = 1.35; if (all > most) o[c.id]! *= most / all; }
  const kin = o.kinlong! + o.kinwide! + o.kinlips!; if (kin > 1) for (const k of ["kinlong", "kinwide", "kinlips"]) o[k]! /= kin; // They are parts of one face.
  return o;
}
/** Somebody believable, the same for the same seed. Most of a face is near the middle; a few things about it are not. */
export function surprise(seed: number, sex?: Sex): Folk {
  let s = (Math.imul(seed ^ 0x5bd1e995, 48271) >>> 0) % 2147483647 || 1; const rnd = (): number => (s = (s * 48271) % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) rnd(); const bell = (): number => (rnd() + rnd() + rnd() + rnd() - 2) * 1.0, f = fresh(sex ?? (rnd() < 0.5 ? "f" : "m")), k = f.sex === "f" ? 0 : 1;
  const age = rnd() ** 1.5, a = rnd() ** 1.6, b = rnd() ** 1.6, c = rnd() ** 1.6, sum = Math.max(0.5, a + b + c); put(f, "age", age * 90); put(f, "kinlong", (a / sum) * 90); put(f, "kinwide", (b / sum) * 90); put(f, "kinlips", (c / sum) * 90); put(f, "full", bell() * 75 + age * 10); put(f, "strong", bell() * 45);
  for (const q of CONTROLS) if (q.shape && q.group !== "At a glance") { const much = q.id === "bags" ? 16 : q.group === "Not quite even" ? 38 : q.min < 0 ? 42 : 30; const x = bell() * (rnd() < 0.12 ? 1.9 : 1) * much; put(f, q.id, q.min < 0 ? x : rnd() < 0.35 ? Math.abs(x) : 0); }
  // Pigment runs through skin, hair and eyes together, loosely.
  const deep = Math.min(1, Math.max(0, rnd() * 0.75 + (c - a) / sum * 0.45 + 0.05)); put(f, "tone", 4 + deep * 90); put(f, "warm", bell() * 60); put(f, "ruddy", deep < 0.4 ? rnd() ** 2 * 70 : 0); put(f, "freckles", rnd() < (deep < 0.35 ? 0.3 : 0.06) ? 10 + rnd() ** 2 * 60 : 0); put(f, "freckledark", 40 + bell() * 40); put(f, "lines", bell() * 40); if (k) { rnd(); rnd(); } // Two draws that no longer mean anything: a seed is still the same person.
  put(f, "iris", deep > 0.5 ? rnd() * 22 : rnd() * 100); put(f, "irislight", bell() * 50); put(f, "browthick", bell() * 55 + k * 12); put(f, "browdark", bell() * 40); put(f, "hairlight", deep > 0.5 ? 1 + rnd() * 14 : 1 + rnd() ** 1.4 * 99); put(f, "hairred", rnd() < 0.15 && deep < 0.5 ? rnd() * 100 : rnd() * 15); put(f, "grey", age > 0.45 ? (age - 0.45) * 170 * rnd() : 0);
  if (!k && rnd() < 0.35) { put(f, "lipred", rnd() * 70); put(f, "liphue", rnd() * 100); } for (let i = 1; i < 5; i++) if (rnd() < 0.3) { put(f, `mole${i}`, 15 + rnd() * 45); put(f, `mole${i}x`, bell() * 95); put(f, `mole${i}y`, bell() * 80); /* Under a nostril it is taken for a hole. */ if (Math.abs(get(f, `mole${i}x`)) < 38 && Math.abs(get(f, `mole${i}y`)) < 45) put(f, `mole${i}`, 0); }
  // Their build, after everything else, so that a number goes on meaning the face it always did. Heavier with the years, a little; few are far from the middle in more than one way.
  put(f, "tall", bell() * 62); put(f, "weight", bell() * 55 + age * 18); put(f, "muscle", bell() * 38 - age * 14); for (const id of ["shoulders", "chest", "waist", "hips", "belly", "seat"]) put(f, id, bell() * 34); for (const id of ["armlong", "leglong", "necklong", "neckthick"]) put(f, id, bell() * 30); for (const id of ["hands", "feet"]) put(f, id, bell() * 24 + get(f, "tall") * 0.2);
  return f;
}
