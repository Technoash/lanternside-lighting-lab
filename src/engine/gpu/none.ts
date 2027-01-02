// What people and animals tell the graphics card, where there is none: all of it is taken and nothing is done with it.
// The game works everything out the same way with this as with a card. Only what lives on the card is missing: cloth, hair, water's rings and light.
import * as THREE from "three";
import type { GpuFrame } from "./gpuFrame.js";
/** The parts of a card the game writes to while it moves people and animals. */
export type Card = Pick<GpuFrame, "people" | "folk" | "extras" | "bathers" | "beasts" | "dyed" | "damp" | "craft" | "sea" | "sky">;
export function noCard(): Card {
  const nothing = (): void => {}, known = new Set<string>();
  return {
    people: { set: nothing, wantsCloth: false, /* No cloth is read back, so nobody's skirt is gathered by it. */ hung: null }, folk: { set: nothing }, dyed: [0, 0], damp: [0, 0], craft: [0, 0, 0, 0],
    extras: { setHair: async () => {}, reach: [] as THREE.Box3[] }, bathers: [0, 1].map(() => ({ wet: false, at: new THREE.Vector3(), left: 0 })),
    beasts: { add: (name: string) => void known.add(name), has: (name: string) => known.has(name), set: nothing }, sea: { stir: nothing, ripples: { follow: nothing } }, sky: { cover: 0.46, wander: 0.08 },
  } as unknown as Card;
}
