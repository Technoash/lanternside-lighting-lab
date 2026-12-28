// The towns the lab can stand in, and where to stand in each. Which one is loaded is in the address (#its id).
export interface World {
  id: string; name: string; /** Its files (scripts/export-town.mjs). */ folder: string; /** Two people, on the ground: x, z, and the way each faces. */ people: [number, number, number][]; /** The car: x, z, then a point it heads for. */ car: [number, number, number, number];
  /** Rooms by a building's name, streets by where to stand and what to face. */ rooms: Record<string, string>; streets: Record<string, [number, number, number, number]>; /** Seen from the air: place, yaw, pitch. */ air: [number, number, number, number, number]; /** How far the sea is drawn. */ sea: number;
}
export const WORLDS: World[] = [
  { id: "lanternside", name: "Lanternside", folder: "town", people: [[24.2, 214, -0.75], [24.75, 214.52, -0.95]], car: [11.75, 224.48, 12.49, 229.42], rooms: { "The Anchor pub": "The Anchor", "Copper Kettle café": "Copper Kettle", Library: "Merrowport Library" }, streets: { "High Street": [-150, 78, -100, 76.4] }, air: [60, 95, 330, 0.45, -0.38], sea: 1500 },
  // Towns of one's own go in worlds.private.ts beside this, which stays out of the repository.
  ...Object.values(import.meta.glob<{ MINE: World[] }>("./worlds.private.ts", { eager: true })).flatMap((m) => m.MINE),
];
export const world = (): World => WORLDS.find((w) => w.id === location.hash.slice(1).split("&")[0]) ?? WORLDS[0]!;
