// Real cloths, one row each: the shader draws its threads from here, the cutting table takes its thickness, and the hanging sum
// how it folds. Usual figures from weavers' and knitters' tables; docs/CLOTHS.md says where they came from and which are guesses.
export type Way = "plain" | "basket" | "twill" | "satin" | "jersey" | "rib" | "cord";
export interface Cloth {
  way: Way; /** Threads a centimetre along and across; for a knit, columns and rows of loops. */ along: number; across: number;
  /** How much paler than the whole the threads across are, 0 the same yarn, 1 white (a shirting is dyed one way only). */ white: number;
  /** Thick and thin places in the yarn, 0 to 1. */ uneven: number; /** Weight, g a square metre, and thickness, mm. */ weight: number; thick: number;
  /** Shine along the threads, 0 to 1; loose fibre standing off the face, 0 to 1; light that comes through one layer, 0 to 1. */ shine: number; hair: number; through: number;
  /** How sharply it creases and how well it keeps them, 0 to 1; how it resists bending, a share a step (tools/clothes/drape.ts). */ crease: number; bend: number;
}
export const CLOTHS = {
  oxford: { way: "basket", along: 40, across: 20, white: 0.75, uneven: 0.34, weight: 150, thick: 0.40, shine: 0.05, hair: 0.35, through: 0.10, crease: 0.55, bend: 0.30 },
  chambray: { way: "plain", along: 30, across: 26, white: 0.85, uneven: 0.70, weight: 140, thick: 0.32, shine: 0.05, hair: 0.25, through: 0.14, crease: 0.65, bend: 0.24 },
  poplin: { way: "plain", along: 50, across: 28, white: 0, uneven: 0.15, weight: 115, thick: 0.22, shine: 0.14, hair: 0.10, through: 0.18, crease: 0.60, bend: 0.22 },
  linen: { way: "plain", along: 18, across: 18, white: 0.10, uneven: 0.95, weight: 170, thick: 0.42, shine: 0.10, hair: 0.20, through: 0.20, crease: 1.00, bend: 0.34 },
  twill: { way: "twill", along: 40, across: 22, white: 0.12, uneven: 0.35, weight: 250, thick: 0.50, shine: 0.08, hair: 0.20, through: 0.02, crease: 0.50, bend: 0.40 },
  sateen: { way: "satin", along: 60, across: 32, white: 0, uneven: 0.08, weight: 130, thick: 0.25, shine: 0.75, hair: 0.02, through: 0.10, crease: 0.25, bend: 0.12 },
  gauze: { way: "plain", along: 24, across: 22, white: 0, uneven: 0.45, weight: 90, thick: 0.30, shine: 0.03, hair: 0.30, through: 0.32, crease: 0.85, bend: 0.14 },
  denim: { way: "twill", along: 28, across: 18, white: 0.80, uneven: 0.75, weight: 420, thick: 0.90, shine: 0.03, hair: 0.25, through: 0, crease: 0.70, bend: 0.26 },
  cord: { way: "cord", along: 2, across: 40, white: 0, uneven: 0.30, weight: 330, thick: 1.60, shine: 0.10, hair: 0.90, through: 0, crease: 0.30, bend: 0.24 },
  heavy: { way: "jersey", along: 13, across: 17, white: 0, uneven: 0.30, weight: 240, thick: 0.80, shine: 0.02, hair: 0.45, through: 0.03, crease: 0.25, bend: 0.18 },
  jersey: { way: "jersey", along: 15, across: 20, white: 0, uneven: 0.25, weight: 170, thick: 0.55, shine: 0.04, hair: 0.30, through: 0.10, crease: 0.20, bend: 0.12 },
  fleece: { way: "jersey", along: 12, across: 15, white: 0, uneven: 0.30, weight: 340, thick: 1.80, shine: 0.01, hair: 0.75, through: 0, crease: 0.15, bend: 0.30 },
  chunky: { way: "rib", along: 5.3, across: 6.4, white: 0, uneven: 0.55, weight: 320, thick: 1.50, shine: 0.02, hair: 0.60, through: 0.02, crease: 0.05, bend: 0.10 },
  vest: { way: "rib", along: 5.6, across: 7, white: 0, uneven: 0.60, weight: 280, thick: 1.20, shine: 0.02, hair: 0.55, through: 0.01, crease: 0.05, bend: 0.10 },
  // What officers wear: a shirt of cotton and polyester, trousers of a firm drill, a jacket's outer face, the heavy nylon of a vest and a belt, and a dress coat's wool.
  duty: { way: "twill", along: 44, across: 26, white: 0.06, uneven: 0.15, weight: 165, thick: 0.30, shine: 0.10, hair: 0.12, through: 0.04, crease: 0.55, bend: 0.28 },
  drill: { way: "twill", along: 36, across: 20, white: 0.05, uneven: 0.25, weight: 245, thick: 0.45, shine: 0.06, hair: 0.18, through: 0.01, crease: 0.48, bend: 0.38 },
  softshell: { way: "plain", along: 34, across: 30, white: 0, uneven: 0.12, weight: 320, thick: 0.90, shine: 0.06, hair: 0.20, through: 0, crease: 0.47, bend: 0.50 },
  ballistic: { way: "plain", along: 13, across: 11, white: 0, uneven: 0.20, weight: 330, thick: 0.60, shine: 0.22, hair: 0.10, through: 0, crease: 0.30, bend: 0.70 },
  serge: { way: "twill", along: 26, across: 23, white: 0.10, uneven: 0.14, weight: 370, thick: 0.80, shine: 0.03, hair: 0.70, through: 0, crease: 0.25, bend: 0.34 },
} satisfies Record<string, Cloth>;
export type ClothName = keyof typeof CLOTHS;
