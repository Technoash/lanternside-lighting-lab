// Who there is in the force and what each of them wears (docs/POLICE.md). One list: the panel, the street and the heat level all read it.
import { FORCE, type RGB } from "./force.js";
export type Hat = "none" | "cap" | "riding" | "helmet";
export interface Outfit {
  /** What the clothes are cut over: one of the bodies in public/town. */ base: { f: string; m: string };
  top: "shirt" | "short" | "jacket" | "leathers" | "overalls" | "blazer" | "own"; vest: "none" | "bright" | "plate"; hat: Hat; belt: boolean; /** Coral bars on the shoulder. */ rank: 0 | 1 | 2 | 3; badge: "chest" | "cord" | "belt";
  cloth: RGB; trousers: RGB | null; shoes: RGB;
}
const tone = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const base = { f: "tank", m: "tee" }, DARK: RGB = [0.016, 0.021, 0.028], BLACK: RGB = [0.012, 0.012, 0.013], PALE: RGB = [0.23, 0.30, 0.31], one = (o: Partial<Outfit>): Outfit => ({ base, top: "shirt", vest: "none", hat: "cap", belt: true, rank: 0, badge: "chest", cloth: PALE, trousers: DARK, shoes: BLACK, ...o });
export const ROLES: Record<string, { name: string; outfit: Outfit }> = {
  beat: { name: "Beat, shirt", outfit: one({ rank: 1 }) }, summer: { name: "Beat, short sleeves", outfit: one({ top: "short", hat: "none" }) }, jacket: { name: "Beat, jacket", outfit: one({ top: "jacket", cloth: tone(FORCE.petrol, 0.83), rank: 2 }) },
  traffic: { name: "Traffic, bright vest", outfit: one({ vest: "bright" }) }, rider: { name: "Rider's leathers", outfit: one({ top: "leathers", cloth: tone(FORCE.petrol, 0.53), hat: "riding", belt: false, trousers: BLACK }) },
  armoured: { name: "Armoured unit", outfit: one({ top: "overalls", vest: "plate", hat: "helmet", cloth: [0.020, 0.027, 0.034], trousers: [0.020, 0.027, 0.034] }) }, plain: { name: "Plain clothes", outfit: one({ top: "blazer", hat: "none", belt: false, badge: "cord", cloth: [0.055, 0.052, 0.050], trousers: null, shoes: [0.05, 0.028, 0.016] }) },
};
export type Role = keyof typeof ROLES;
/** The name a body goes by in the town's wardrobe when it wears this. */
export const fitOf = (role: string): string => `police-${role}`;
export { FORCE };
