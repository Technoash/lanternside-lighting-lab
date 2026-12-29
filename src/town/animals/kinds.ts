// Every kind of animal by name, whichever way it goes about.
import { BIRDS, type Bird } from "./flock.js";
import { PETS, type Pet } from "./pets.js";
import { patrol } from "../../police/dog.js";
import type { Model } from "./shape.js";
import { type Quill } from "./wings.js";
export interface Kind { name: string; bird: boolean; coats: number; model(): Model; /** Its flight feathers, in the colours of one of its coats. */ quills(coat: number): Quill[]; pet?: Pet; fly?: Bird }
const all = new Map<string, Kind>(); for (const [name, p] of [...Object.entries(PETS), ["patrol", patrol]] as [string, Pet][]) all.set(name, { name, bird: false, coats: p.coats, model: () => p.model(), quills: () => [], pet: p }); for (const [name, b] of Object.entries(BIRDS) as [string, Bird][]) all.set(name, { name, bird: true, coats: b.coats.length, model: () => b.model(), quills: (c) => b.quills(c), fly: b });
export const kindOf = (name: string): Kind => { const k = all.get(name); if (!k) throw new Error(`There is no animal called ${name}`); return k; };
export const KINDS = (): string[] => [...all.keys()];
