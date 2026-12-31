// What things are made of, read from the name of the material drawn there. Two lists, both the game's: what a foot
// hears and feels, and what a tyre grips. V3's map should say this itself (docs/MAP_CHANGES.md, section 9); the lists stay.
export const FOOT = ["default", "asphalt", "bark", "brick", "carpet", "ceramic", "cloth", "concrete", "dirt", "foliage", "glass", "grass", "gravel", "metal", "mud", "paintedmetal", "plaster", "rock", "sand", "snow", "water", "wood"] as const;
export type Foot = (typeof FOOT)[number];
export const TYRE = ["asphalt", "asphaltWorn", "concrete", "flags", "setts", "gravel", "dirt", "grass", "sand", "decking", "metal", "kerb", "mud", "snow"] as const;
export type Tyre = (typeof TYRE)[number];
/** Against dry asphalt: how much a tyre grips and once it slides; how hard the ground holds it back; how rough it is; how readily it throws grit, and squeals. */
export interface Grip { mu: number; slide: number; drag: number; rough: number; loose: number; squeal: number }
export const GRIP: Record<Tyre, Grip> = {
  asphalt: { mu: 1, slide: 0.8, drag: 0, rough: 0.06, loose: 0, squeal: 1 }, asphaltWorn: { mu: 0.9, slide: 0.72, drag: 0.001, rough: 0.12, loose: 0.05, squeal: 0.9 },
  concrete: { mu: 0.97, slide: 0.78, drag: 0, rough: 0.08, loose: 0, squeal: 1 }, flags: { mu: 0.85, slide: 0.56, drag: 0.002, rough: 0.14, loose: 0, squeal: 0.8 },
  setts: { mu: 0.78, slide: 0.55, drag: 0.008, rough: 0.45, loose: 0.05, squeal: 0.4 }, gravel: { mu: 0.62, slide: 0.57, drag: 0.012, rough: 0.6, loose: 1, squeal: 0 },
  dirt: { mu: 0.68, slide: 0.65, drag: 0.04, rough: 0.8, loose: 0.5, squeal: 0 }, grass: { mu: 0.5, slide: 0.39, drag: 0.045, rough: 0.5, loose: 0.15, squeal: 0 },
  sand: { mu: 0.52, slide: 0.51, drag: 0.2, rough: 0.4, loose: 0.6, squeal: 0 }, decking: { mu: 0.72, slide: 0.5, drag: 0.003, rough: 0.18, loose: 0, squeal: 0.5 },
  metal: { mu: 0.68, slide: 0.42, drag: 0, rough: 0.05, loose: 0, squeal: 0.7 }, kerb: { mu: 0.85, slide: 0.68, drag: 0.002, rough: 0.08, loose: 0, squeal: 0.6 },
  mud: { mu: 0.38, slide: 0.36, drag: 0.09, rough: 0.6, loose: 0.7, squeal: 0 }, snow: { mu: 0.24, slide: 0.18, drag: 0.02, rough: 0.3, loose: 0.4, squeal: 0 },
};
const FEET: readonly (readonly [RegExp, Foot])[] = [
  [/ctiles|ceiling/, "plaster"], [/slate|tile|ceramic/, "ceramic"], [/leaves|foliage|hedge|frond/, "foliage"], [/bark/, "bark"], [/brick/, "brick"], [/grass|lawn|verge|turf|land/, "grass"], [/gravel|shingle/, "gravel"], [/sand(?!stone|blast)|beach/, "sand"], [/soil|dirt|earth/, "dirt"], [/mud/, "mud"], [/snow/, "snow"], [/asphalt|tarmac|lines|marking/, "asphalt"],
  [/setts|cobble|rock|stone/, "rock"], [/carpet|(^|_)rug/, "carpet"], [/cloth|fabric/, "cloth"], [/wood|timber|deck|plank/, "wood"], [/corrugated|sheeting|paint/, "paintedmetal"], [/metal|steel|grat|beacon/, "metal"], [/glass|window|lens|glow/, "glass"], [/water/, "water"], [/plaster|cladding|signage/, "plaster"], [/concrete|paving|slab|flag|kerb|roof|mall\.flat/, "concrete"],
];
/** First match wins, as in the game: see PATTERNS in its own list. */
const TYRES: readonly (readonly [RegExp, Tyre])[] = [
  [/kerb|curb/, "kerb"], [/sett|cobble|brick/, "setts"], [/flag|paving|slab|slate|tile|roof|ceramic|plaster/, "flags"], [/(worn|patch|old).*(asphalt|tarmac)/, "asphaltWorn"], [/asphalt|tarmac|road$|lines|marking/, "asphalt"], [/gravel|shingle/, "gravel"], [/sand(?!stone|blast)|beach/, "sand"], [/concrete|rock|stone/, "concrete"], [/mud|water/, "mud"],
  [/grass|lawn|verge|turf|land|foliage|frond|leaves|hedge|cloth|fabric/, "grass"], [/dirt|earth|soil|bark/, "dirt"], [/snow/, "snow"], [/wood|timber|deck|plank/, "decking"], [/metal|steel|corrugated|sheeting|grat|beacon/, "metal"], [/glass|window|lens|glow|cladding|ceiling|signage|mall\.flat/, "flags"], [/paint/, "asphalt"],
];
/** Most telling first: the last two words after any family's name, all of what follows it, then the whole. */
const readings = (name: string): string[] => { const last = name.slice(name.lastIndexOf(".") + 1); return [last.split(/[_:/\s]+/).filter(Boolean).slice(-2).join("_"), last, name]; };
/** Names no list knew, each taken for the plainest thing there is. A town should leave this empty. */
export const unknown = new Set<string>();
const read = <T>(list: readonly (readonly [RegExp, T])[], plain: T): ((name: string) => T) => { const seen = new Map<string, T>(); return (name) => { let s = seen.get(name); if (s !== undefined) return s; const low = name.toLowerCase(); for (const r of readings(low)) { s = list.find(([p]) => p.test(r))?.[1]; if (s !== undefined) break; } if (s === undefined) { unknown.add(name); s = plain; } seen.set(name, s); return s; }; };
/** Lawn that comes down to the sea is drawn as sand there (world.wgsl.ts), so it is sand to tread on. */
export const underfoot = (made: Foot, y: number, shore: boolean): Foot => (shore && made === "grass" && y < 0.95 ? "sand" : made);
export const footOf = read<Foot>(FEET, "default"), tyreOf = read<Tyre>(TYRES, "asphalt");
