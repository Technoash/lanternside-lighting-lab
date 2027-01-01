// What each kit material is to the renderer and to the rays. The colour is the
// mean linear albedo of its texture: the rays shade a hit with it (times the
// vertex tint), and the drawn surface averages to the same.
import { WEAR, WEAR_SHINE } from "../engine/gpu/wear.wgsl.js";
import { LEAF_SHEET, WAXY_ROUGH } from "../engine/gpu/leaf.wgsl.js";
import { RIBBED } from "../engine/gpu/ribbed.wgsl.js";
import { GOODS_LIT, GOODS_PRINT, SIGN_LIT } from "../engine/gpu/goods.wgsl.js";
import { clothCode, GEAR } from "../police/gear.wgsl.js";
import { cutSpec } from "../clothes/weave.wgsl.js";
import { weaveCode } from "../engine/gpu/fabric.wgsl.js";
import { METAL, SATIN_ROUGH, STREET_ROUGH } from "../engine/gpu/surfaces.wgsl.js";
import { FURNISH_BOUCLE, FURNISH_CERAMIC, FURNISH_CHROME, FURNISH_CLOTH, FURNISH_LACQUER, FURNISH_LAMINATE, FURNISH_LEATHER, FURNISH_LINEN, FURNISH_MARBLE, FURNISH_PAPER, FURNISH_PLASTIC, FURNISH_POWDER, FURNISH_RUG, FURNISH_SCREEN, FURNISH_TERRAZZO, FURNISH_TILE_BRICK, FURNISH_TILE_CHECKER, FURNISH_TILE_FLOOR, FURNISH_TILE_LARGE, FURNISH_TILE_MOSAIC, FURNISH_TILE_OBLONG, FURNISH_TILE_SLAB, FURNISH_TILE_SQUARE, FURNISH_VELVET, FURNISH_WOOD_X } from "../engine/gpu/furnish.wgsl.js";
import { LIFT_INK, LIFT_PAINT, LIFT_QUILT, LIFT_RUBBER, LIFT_STEEL, LIFT_STEEL_LEVEL, LIFT_STONE, LIFT_TIMBER } from "../engine/gpu/lift.wgsl.js";
export type Detail = "none" | "asphalt" | "paving" | "brick" | "grass" | "rough" | "wood" | "tiles" | "zigzag";
export interface SurfaceSpec { colour: [number, number, number]; roughness: number; metalness: number; detail: Detail; metres: number; class: number; /** Drawn from behind as well. */ both?: boolean; /** 1: rain wets it. 2: skin. 3: cloth. 4: an eye. 5: a lawn, with blades on it. 6: leaves. 7: water. 8: lettering. 9: fields and woods beyond the town. 19: what stands in them. */ more?: number; car?: number[] }
/** What a ray does on a triangle: the low bits of the packed triangle's class. */
export const CLASS = { plain: 0, leaf: 1, glow: 2, window: 3, painted: 4 } as const;
const s = (colour: [number, number, number], roughness: number, detail: Detail = "none", metres = 2, cls: number = CLASS.plain, metalness = 0): SurfaceSpec => ({ colour, roughness, metalness, detail, metres, class: cls });
/** How far off trees and hedges out in the country have shrunk away (wayside.ts). */ export const WAYSIDE = 1500;
const TABLE: Record<string, SurfaceSpec> = {
  asphalt: s([0.115, 0.115, 0.12], 0.95, "asphalt", 1.7), paving: s([0.42, 0.4, 0.37], 0.9, "paving", 2.4), pavers: s([0.36, 0.205, 0.138], 0.9, "zigzag", 1.76), concrete: s([0.5, 0.48, 0.45], 0.9, "rough", 3),
  /* A car park's floor: the same stone under a hard seal, in which the lamps show. */ "concrete.sealed": s([0.5, 0.48, 0.45], 0.35, "rough", 3),
  grass: s([0.13, 0.19, 0.06], 1, "grass", 3), brick: s([0.42, 0.24, 0.17], 0.95, "brick", 2.1), /* Brick under paint or lime wash: its courses, in the colour its finish gives it. */ "brick.painted": s([1, 1, 1], 0.8, "brick", 2.1), plaster: s([0.72, 0.7, 0.66], 0.95, "rough", 3),
  slab: s([0.5, 0.49, 0.47], 0.9, "rough", 4), /* Dressed sandstone: steps, sills and corners, in the colour of its own corners. */ "stone.cut": s([1, 1, 1], 0.9, "rough", 4), roof: s([0.12, 0.12, 0.13], 0.95, "asphalt", 1.7), gravel: s([0.38, 0.35, 0.3], 1, "asphalt", 2.5), setts: s([0.36, 0.33, 0.3], 0.95, "tiles", 1.4),
  sand: s([1, 1, 1], 1, "rough", 2), paint: s([1, 1, 1], 0.6), metal: s([1, 1, 1], 0.45, "none", 1, CLASS.plain, 0.3), glass: s([0.06, 0.08, 0.09], 0.08), water: { ...s([0.02, 0.05, 0.06], 0.0572), more: 7 },
  window: s([0.05, 0.06, 0.07], 0.05, "none", 1, CLASS.window), glow: s([0.8, 0.8, 0.8], 0.6, "none", 1, CLASS.glow), lines: s([0.85, 0.85, 0.82], 0.7, "asphalt", 1.7), letters: { ...s([1, 1, 1], 0.6, "none", 1, CLASS.leaf), more: 8 },
  "furniture.leaves": s([1, 1, 1], 0.9, "none", 1, CLASS.leaf), "furniture.foliage": s([0.2, 0.27, 0.1], 1, "grass", 1.1), "furniture.timber": s([1, 1, 1], 0.8, "wood", 1.2), "furniture.beacon": s([1, 0.6, 0.15], 0.4),
  "homes.ctiles": s([0.4, 0.17, 0.1], 0.9, "tiles", 1.2), "homes.tiles": s([0.3, 0.15, 0.1], 0.9, "tiles", 1.2), "homes.slate": s([0.14, 0.15, 0.17], 0.8, "tiles", 1.2), "homes.timber": s([0.75, 0.73, 0.7], 0.8, "wood", 1.4),
  "interiors.wood": s([0.42, 0.27, 0.16], 0.55, "wood", 1.2), "interiors.timber": s([1, 1, 1], 0.5, "wood", 1.2), /* Wood whose colour comes with the thing made of it. */ "interiors.boards": s([1, 1, 1], 0.5, "wood", 0.9), /* Its colour is the board's own, given with the floor: tinted here as well, a brown floor came out orange. Boards 11 cm wide. */ "interiors.tile": s([0.62, 0.6, 0.57], 0.35, "tiles", 1.2), "mall.tile": s([0.66, 0.64, 0.6], 0.3, "tiles", 1.6), "mall.wood": s([0.42, 0.27, 0.16], 0.6, "wood", 1.2),
  "car.paint": s([1, 1, 1], 0.12, "none", 1, CLASS.painted), "car.side": s([1, 1, 1], 0.12, "none", 1, CLASS.painted), "car.top": s([1, 1, 1], 0.12, "none", 1, CLASS.painted), "car.trim": s([0.02, 0.02, 0.022], 0.12), "car.disc": s([0.35, 0.35, 0.36], 0.35), "car.dark": s([0.022, 0.022, 0.024], 0.62), "car.glass": { ...s([0.30, 0.33, 0.36], 0.035), more: 72 }, "car.lining": { ...s([0.34, 0.33, 0.31], 0.92), more: 28 }, "car.shine": s([0.02, 0.03, 0.04], 0.5), "car.lamp": s([0.7, 0.68, 0.62], 0.5), "car.room": { ...s([0.12, 0.12, 0.12], 0.8), more: 72 }, "car.small": { ...s([0.12, 0.12, 0.12], 0.8), more: 72 }, "car.driver": s([1, 1, 1], 0.95), "car.skin": { ...s([1, 1, 1], 0.531), more: 2 }, "car.rim": s([0.26, 0.265, 0.28], 0.28, "none", 1, 0, 0.6), "car.head": s([0.9, 0.9, 0.9], 0.2, "none", 1, CLASS.glow), "car.tail": s([0.5, 0.02, 0.02], 0.3, "none", 1, CLASS.glow),
  "bike.paint": s([1, 1, 1], 0.17, "none", 1, CLASS.painted), "bike.metal": s([1, 1, 1], 0.27, "none", 1, CLASS.plain, 0.6), "bike.matt": s([1, 1, 1], 0.68), "bike.lamp": s([1, 1, 1], 0.12),
};
// Extra materials for towns that are not in this repository.
Object.assign(TABLE, {
  wayside: { ...s([0.05, 0.07, 0.02], 0.9, "grass", 3), more: 19, car: [WAYSIDE, 0, 0, 0] }, country: { ...s([0.42, 0.35, 0.24], 1, "grass", 3), more: 9 }, "asphalt-worn": TABLE.asphalt, land: s([1, 1, 1], 1, "grass", 3), hedge: s([1, 1, 1], 1, "grass", 1.1), flags: s([0.44, 0.42, 0.38], 0.9, "paving", 1.8), cobbles: TABLE.setts, decking: s([0.4, 0.31, 0.22], 0.85, "wood", 1.2), "metal.bare": s([0.56, 0.55, 0.53], 0.42, "none", 1, CLASS.plain, 1), mirror: { ...s([0.92, 0.93, 0.94], 0.02, "none", 1, CLASS.plain, 1), more: METAL }, brass: { ...s([0.8, 0.58, 0.24], 0.3, "none", 1, CLASS.plain, 1), more: METAL }, steel: { ...s([0.62, 0.63, 0.64], 0.3, "none", 1, CLASS.plain, 1), more: METAL }, rubber: s([0.045, 0.045, 0.05], 0.8),
  // What lifts are made of (engine/gpu/lift.wgsl.ts): on what moves they have grain, studs, dents and lettering; elsewhere they are plain.
  "lift.steel": { ...s([0.62, 0.63, 0.64], 0.2, "none", 1, CLASS.plain, 1), more: LIFT_STEEL }, "lift.steel.level": { ...s([0.62, 0.63, 0.64], 0.2, "none", 1, CLASS.plain, 1), more: LIFT_STEEL_LEVEL }, "lift.timber": { ...s([0.46, 0.29, 0.17], 0.2), more: LIFT_TIMBER }, "lift.rubber": { ...s([0.05, 0.05, 0.055], 0.7), more: LIFT_RUBBER },
  "lift.paint": { ...s([1, 1, 1], 0.45), more: LIFT_PAINT }, "lift.quilt": { ...s([1, 1, 1], 0.62), more: LIFT_QUILT }, "lift.ink": { ...s([0.7, 0.7, 0.68], 0.35), more: LIFT_INK }, "lift.ink.black": { ...s([0.012, 0.012, 0.014], 0.12), more: LIFT_INK }, "lift.ink.brass": { ...s([0.62, 0.45, 0.2], 0.3), more: LIFT_INK },
  ribbed: { ...s([0.56, 0.55, 0.53], 0.42, "none", 1, CLASS.plain, 1), more: RIBBED }, "lift.mesh": { ...s([1, 1, 1], 0.35), more: 88 },
  "lift.glass": s([0.012, 0.012, 0.014], 0.05), "lift.laminate": s([1, 1, 1], 0.3), "lift.stone": { ...s([1, 1, 1], 0.2), more: LIFT_STONE }, "lift.lacquer": s([1, 1, 1], 0.1),
  "furniture.bark": s([0.9, 0.9, 0.9], 1, "rough", 1.2), "furniture.frond": s([0.5, 0.6, 0.4], 0.9, "grass", 1.1), "interiors.ceiling": s([0.8, 0.79, 0.76], 0.95), "interiors.cloth": s([0.9, 0.9, 0.9], 0.95, "rough", 0.6), "signage.face": s([1, 1, 1], 0.6), "high-street.fabric": s([1, 1, 1], 0.9, "rough", 0.8),
} satisfies Record<string, SurfaceSpec | undefined>);
// Walls have an inside too: from a room whose lining stops short, you see the back of the bricks and not the street.
for (const w of ["brick", "brick.painted", "plaster", "concrete", "slab"]) TABLE[w]!.both = true;
Object.assign(TABLE, { wear: { ...s([1, 1, 1], 0.85), more: WEAR }, "wear.shine": { ...s([1, 1, 1], 0.4), more: WEAR_SHINE } });
for (const wets of ["pavers", "asphalt-worn", "flags", "cobbles", "asphalt", "paving", "setts", "lines", "gravel"]) TABLE[wets]!.more = 1;
Object.assign(TABLE, { "person.skin": { ...s([1, 1, 1], 0.531), more: 2 }, "person.cloth": { ...s([1, 1, 1], 0.98), more: 3, both: true }, "person.leather": s([1, 1, 1], 0.5), "person.rubber": s([1, 1, 1], 0.62), "person.eye": { ...s([1, 1, 1], 0.05), more: 4 }, "person.gear": { ...s([1, 1, 1], 0.5), more: GEAR }, "person.visor": s([1, 1, 1], 0.07), "person.wet": s([1, 1, 1], 0.2), "crowd.cloth": { ...s([1, 1, 1], STREET_ROUGH), both: true }, "crowd.shoe": s([1, 1, 1], 0.5), "crowd.hair": { ...s([1, 1, 1], 0.55), both: true } });
TABLE["car.paint"]!.more = 20; TABLE["car.side"]!.more = 21; TABLE["car.top"]!.more = 22;
for (const m of ["grass", "land"]) TABLE[m]!.more = 5;
TABLE["furniture.frond"]!.both = true; /* One sheet thick: from below, half of each would be missing. */
for (const m of ["furniture.leaves", "furniture.foliage", "hedge", "furniture.frond"]) { if (m !== "furniture.frond") TABLE[m]!.more = 6; TABLE[m]!.roughness = 0.8665; }
// What furniture is made of (engine/gpu/furnish.wgsl.ts): the colour is the thing's own, corner by corner.
{ const f = (rough: number, more: number, metalness = 0): SurfaceSpec => ({ ...s([1, 1, 1], rough, "none", 1, CLASS.plain, metalness), more });
  Object.assign(TABLE, { "furnish.wood": f(0.5, FURNISH_WOOD_X), "furnish.wood.raw": f(0.78, FURNISH_WOOD_X), "furnish.wood.lacquer": f(0.2, FURNISH_WOOD_X), "furnish.lacquer": f(0.26, FURNISH_LACQUER), "furnish.powder": f(0.5, FURNISH_POWDER), "furnish.cloth": f(0.98, FURNISH_CLOTH), "furnish.linen": f(0.98, FURNISH_LINEN), "furnish.velvet": f(0.98, FURNISH_VELVET), "furnish.boucle": f(0.98, FURNISH_BOUCLE), "furnish.leather": f(0.42, FURNISH_LEATHER), "furnish.plastic": f(0.38, FURNISH_PLASTIC), "furnish.laminate": f(0.32, FURNISH_LAMINATE), "furnish.marble": f(0.1, FURNISH_MARBLE), "furnish.ceramic": f(0.12, FURNISH_CERAMIC), "furnish.chrome": f(0.07, FURNISH_CHROME, 1), /* Silvered glass: a mirror on a wall, sharper than any polished metal. */ "furnish.mirror": f(0.02, FURNISH_CHROME, 1), "furnish.paper": f(0.8, FURNISH_PAPER), "furnish.rug": f(0.98, FURNISH_RUG), "furnish.screen": f(0.05, FURNISH_SCREEN), /* Tiles: the roughness is the glaze's, the joints are the shader's. */ "furnish.tile.square": f(0.12, FURNISH_TILE_SQUARE), "furnish.tile.brick": f(0.1, FURNISH_TILE_BRICK), "furnish.tile.oblong": f(0.2, FURNISH_TILE_OBLONG), "furnish.tile.large": f(0.36, FURNISH_TILE_LARGE), "furnish.tile.floor": f(0.5, FURNISH_TILE_FLOOR), "furnish.tile.slab": f(0.42, FURNISH_TILE_SLAB), "furnish.tile.mosaic": f(0.3, FURNISH_TILE_MOSAIC), "furnish.tile.checker": f(0.3, FURNISH_TILE_CHECKER), "furnish.terrazzo": f(0.3, FURNISH_TERRAZZO), "furnish.leaf": { ...f(WAXY_ROUGH, LEAF_SHEET), both: true } }); }
// Printed goods and lit signs (engine/gpu/goods.wgsl.ts): of the first two a corner's tint is a place on a picture, not a colour.
Object.assign(TABLE, { "goods.print": { ...s([1, 1, 1], 0.4), more: GOODS_PRINT }, "goods.lit": { ...s([1, 1, 1], 0.4), more: GOODS_LIT }, "signage.lit": { ...s([1, 1, 1], 0.4), more: SIGN_LIT } });
const PLAIN = s([1, 1, 1], 0.85);
const woven = new Map<string, SurfaceSpec>();
/** "person.uniform:shirt:f:arm" is an officer's, with seams of its own (police/gear.wgsl.ts). */
/** Cloth that light comes through: a roughness of its own says so, the next one up that the picture can hold (gpu/passes.wgsl.ts, sheer). */ const THIN = { roughness: 0.98856 }; /** Satin: a face of long smooth threads, so the sun lies on its folds in broad soft bands. */ const SATIN = { roughness: SATIN_ROUGH };
/** "person.cloth:denim:f" is cloth to the rays, and a weave of its own close up (gpu/fabric.wgsl.ts). */
export function specOf(material: string): SurfaceSpec {
  // "furnish.wood:y" is timber whose grain runs along the thing's own y (x when not said).
  if (material.startsWith("furnish.wood") && material.includes(":")) { let w = woven.get(material); if (!w) { const [name, axis] = material.split(":"); woven.set(material, (w = { ...TABLE[name!]!, more: FURNISH_WOOD_X + Math.max(0, "xyz".indexOf(axis!)) })); } return w; }
  if (material.startsWith("person.uniform:")) { let w = woven.get(material); if (!w) { const [, cloth, sex, arm] = material.split(":"); woven.set(material, (w = { ...TABLE[cloth === "hide" ? "person.leather" : "person.cloth"]!, both: true, more: clothCode(cloth!, arm === "arm", sex!) })); } return w; }
  if (material.startsWith("person.cut:")) { let w = woven.get(material); if (!w) woven.set(material, (w = { ...TABLE[material.startsWith("person.cut:leather") ? "person.leather" : "person.cloth"]!, both: true, ...(/^person\.cut:(chambray|poplin|linen|gauze):/.test(material) && THIN), ...(material.startsWith("person.cut:sateen") && SATIN), ...cutSpec(material) })); return w; }
  if (material.startsWith("person.cloth:")) { let w = woven.get(material); if (!w) { const [, weave, sex] = material.split(":"); woven.set(material, (w = { ...TABLE["person.cloth"]!, ...(weave === "linen" && THIN), more: weaveCode(weave!, sex!) })); } return w; }
  return TABLE[material] ?? (/timber|wood/.test(material) ? TABLE["furniture.timber"]! : /plaster/.test(material) ? TABLE.plaster! : /gravel|soil/.test(material) ? TABLE.gravel! : /corrugated|cladding/.test(material) ? s([0.55, 0.56, 0.58], 0.6) : PLAIN);
}
/** See-through glass: drawn blended over the lit frame, and never in the rays. */
export const isClearGlass = (m: string): boolean => m === "glass" || m === "interiors.glass" || m === "mall.glass";
/** Paint on the road: drawn, but too thin to be worth a ray. */
/** Wear among those: blended over what it lies on, and not paint of its own (gpu/wear.wgsl.ts). */
export const isWorn = (mat: string): boolean => mat === "wear" || mat === "wear.shine";
export const isDecal = (layer: string): boolean => layer === "marking";
