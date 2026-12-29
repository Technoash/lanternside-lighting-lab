# The police's looks, and what each needs to be taken elsewhere

Everything the force is known by is in `src/police/force.ts`: its name, the word on its cars and backs, its five colours and the
colours of its lamps. Change it there and the cars, uniforms, badge and lettering follow. The badge itself is drawn twice, painted
(`badge()` in `letters.ts`) and raised (`badge()` in `gear.ts`). Any letter from A to Z and any figure can be used. The one other
place is `STUFF` in `src/arms/kit.ts`: what the rays take kit for when they meet it, which is only a rough colour.

| Look | Made in | Needs |
| --- | --- | --- |
| Patrol car, carrier, unmarked car | `cars.ts` (shapes), `police.wgsl.ts` and `letters.ts` (paint, lettering, screen), `patrol.ts` (the car as a thing in the street: lamps, cabin, wheel, beams) | the lab's car shapes (`town/car.ts`) and driving (`app/vehicles.ts`); two moving lights a car with its lamps on; its rows in the ray atlas |
| Lamps | `force.ts` (`beamAt`, `headAt`), `Patrol.lampBeams` | one clock for every vehicle, so that more of them do not flash more often; a steady setting |
| Siren | `siren.ts` | the sound engine's two cues, `police.long` and `police.quick` |
| Uniforms | `roles.ts` (who wears what), `uniform.ts` (each garment), `tailor.ts` (measuring, cutting, sewing) | the bodies in `public/town` as they are, with their bones and weights; nothing else: no files of its own |
| Cloth and kit close to | `gear.wgsl.ts` | the place at rest of every point drawn, and `Material.more.z` from 45 to 65 |
| Kit: belt, pouches, holster, cuffs, stun gun, baton, spray, torch, radio, camera, badge, keys | `gear.ts`, one function a thing, each with a `fine` and a plain form | the builder of the weapons (`arms/kit.ts`); the holster holds the lab's own pistol |

A body is asked for by name: `body-f-police-jacket`, or `body-f-police-jacket-plain` with plain kit. What comes back has the clothes
sewn to the bones and, in `worn`, the kit again as stiff pieces (head, chest, belt, and three lengths of the front), each with the
bones it goes with. A crowd draws those whole and picks how fine by how near they are (`town/crowd.ts`): in full under 2.8 m, plain
to 9 m, and thinned to about 1,000 triangles a piece beyond. A uniform is cut when first asked for, about a second each.

Checks with no browser: `scripts/police.sh`. What it costs to draw: `scripts/police-cost.mjs`.
