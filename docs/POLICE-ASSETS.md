# The police's looks, and what each needs to be taken elsewhere

Everything the force is known by is in `src/police/force.ts`: its name, the word on its cars and backs, its five colours and the
colours of its lamps. Change it there and the cars, uniforms, badge and lettering follow. The badge itself is drawn twice, painted
(`badge()` in `letters.ts`) and raised (`badge()` in `gear.ts`). Any letter from A to Z and any figure can be used. The one other
place is `STUFF` in `src/arms/kit.ts`: what the rays take kit for when they meet it, which is only a rough colour.

| Look | Made in | Needs |
| --- | --- | --- |
| Patrol car, carrier, unmarked car | `cars.ts` (shapes), `police.wgsl.ts` and `letters.ts` (paint, lettering, screen), `patrol.ts` (the car as a thing in the street: lamps, cabin, wheel, beams) | the lab's car shapes (`town/car.ts`) and driving (`app/vehicles.ts`); two moving lights a car with its lamps on; its rows in the ray atlas |
| Motorbike | `motorbike.ts` (its shape in seven parts that move, near and far, and as the rays meet it), `motors.ts` (the thing in the street: levels, lamps, beams, sound, getting on with the one key), `police.wgsl.ts` (`motorPaint`, `tyre`, `roadWorn`: panel gaps, tread, sidewall lettering, dirt and wear are worked out where they are looked at) | the weapons' builder (`arms/kit.ts`); up to three moving lights with everything lit |
| How it goes | `machine.ts`, on the bicycle's two wheels in line (`town/cycle.ts`): six gears, engine speed, springs, a lean that must be steered into | something that says how high the ground is and what is in the way (`Terrain`) |
| Its rider | `riding.ts`: getting on and off, hands on the grips and feet on the pegs worked out each step, on the bicycle rider's solving (`town/ride.ts`) | the same bodies; the rider's uniform (`police-rider`) |
| Lamps | `force.ts` (`beamAt`, `headAt`), `Patrol.lampBeams` | one clock for every vehicle, so that more of them do not flash more often; a steady setting |
| Siren | `siren.ts` | the sound engine's two cues, `police.long` and `police.quick` |
| Uniforms | `roles.ts` (who wears what), `uniform.ts` (each garment), `tailor.ts` (measuring, cutting, sewing) | the bodies in `public/town` as they are, with their bones and weights; nothing else: no files of its own |
| Cloth and kit close to | `gear.wgsl.ts` | the place at rest of every point drawn, and `Material.more.z` from 45 to 65 |
| Baton, torch and stun gun in the hand | `held.ts` (shapes, how each is carried, drawn and used), `jolt.ts` (the stun gun's wires and arcs) | the weapons' hands (`arms/`); one moving light for the torch (`Arms.lamps`) |
| Handcuffing, two people | `cuffing.ts`: the cuffs, their links, and both people's arms worked out each step from where the other's wrists are | the riders' solving (`town/ride.ts`); call `step` before the two are stepped and `after` once both are |
| Hands round a grip, a wrist or a cuff | `grip.ts`: puts a palm against a cylinder of any thickness and closes the fingers on it | the bodies' finger bones |
| Kit: belt, pouches, holster, cuffs, stun gun, baton, spray, torch, radio, camera, badge, keys | `gear.ts`, one function a thing, each with a `fine` and a plain form | the builder of the weapons (`arms/kit.ts`); the holster holds the lab's own pistol. Stun gun, torch, baton and pistol are pieces of their own, so the belt gives up what is in the hand (`stowed()` in `held.ts`) |

A body is asked for by name: `body-f-police-jacket`, or `body-f-police-jacket-plain` with plain kit. What comes back has the clothes
sewn to the bones and, in `worn`, the kit again as stiff pieces (head, chest, belt, and three lengths of the front), each with the
bones it goes with. A crowd draws those whole and picks how fine by how near they are (`town/crowd.ts`): in full under 2.8 m, plain
to 4.5 m, then thinned by 1.5 mm to 9 m, by 6 mm to 18 m, and to about 4,000 triangles in all beyond. A uniform is cut when first asked for, about a second each.

Checks with no browser: `scripts/police.sh`. What it costs to draw: `scripts/police-cost.mjs`. How much room everything takes in the rays'
tables: `scripts/room.ts`, which puts the whole public town, every vehicle, boat and weapon, the crowd and the police in at once. The three
cars, the motorbike and eight officers take 254 of 3,784 rows of triangles and 57 of 889 rows of tree.

The motorbike's head and tail lamps are lit whenever its engine runs or its blue lamps are going, and at night the head lamp lights the road. The
rays meet it in a plainer shape of 31,000 triangles; screws, lettering and tread are not in it.

The motorbike's sizes are in `MOTOR` (metres), so another body can be put on the same rider: the saddle, the grips, the pegs and
the stand are all a rider needs to know. For a dial, `motors.dial(person)` gives `kmh`, `revs`, `red`, `gear` and `lean`, all
worked out and not made up. The indicators blink by themselves when it turns below 13 m/s and go off once it is upright. `scripts/motor.ts` rides it with nobody watching and checks speed, braking, lean and hands.

The dial between its handlebars is live: `motorDash` in `police.wgsl.ts` draws speed, gear and a bar of revs from three numbers put in
the place of its glow (`motors.ts`). Its number plate is lettering of our own from `letters.ts`. The screen and the covers over the lamps are the
same glass as the cars' and need glass that can be seen through; the mirrors (`mirror`) are plain polished metal and need reflections that are traced.
