# What is ready to move to the game

For whoever builds the next version of the city game. "Ready" means it looks right, runs with everything else at 25 frames a second or better on the test computer (an Apple laptop, 1920 × 1080 shown, 1152 × 648 drawn), and has a script that would notice if it broke. What the map must provide is in [MAP_CHANGES.md](MAP_CHANGES.md).

## What a frame costs

`scripts/passes.mjs`, sample town, two people with strand hair and cloth in view, nothing else on the card. Milliseconds.

| Part | Street, day | Street, running | Wet night | Café |
|---|---|---|---|---|
| World, people, probes, sky | 4.7 | 4.7 | 4.8 | 3.7 |
| Sun and lamps | 2.8 | 3.0 | 5.1 | 2.9 |
| Bounced light | 2.3 | 2.8 | 2.7 | 3.3 |
| Reflections | 0.4 | 0.4 | 0.5 | 0.0 |
| Hair and upscaling | 4.6 | 3.6 | 4.9 | 6.7 |
| Haze | 2.2 | 3.0 | 4.4 | 3.3 |
| Smoothing the light, and the rest | 3.7 | 3.7 | 3.9 | 3.9 |
| **All of it** | **21** | **21** | **26** | **24** |

That leaves about 14 ms of the 40 a frame has at 25 a second, on a wet night, for everything the game adds. One step of the town (people, crowd, traffic) takes under 1 ms on the processor.

## Ready

| What | Where | Checked by |
|---|---|---|
| Traced sun, lamps, bounce and reflections, with a moving sun and nothing baked | `src/engine/gpu/` | `scenarios.mjs`: 30 moments against stored limits, or ten minutes in one go |
| Clouds that take the sun away and give it back | `gpu/sky.ts` | `clouds.mjs` |
| Rain on streets, cars, windows and people | `gpu/rain.ts` | `raincost.mjs` |
| Grass, clover, flowers and hedges | `gpu/grass.ts` | pictures only |
| Trees, firs, bushes and planters: leaves, light through them, wind | `town/leaves.ts`, `details.ts` | `trees.mjs`: pictures, and how much they change from frame to frame |
| Strand hair, and cloth that goes round a leg | `gpu/extras.ts`, `gpu/people.ts` | `cloth.mjs`, `steps.mjs` |
| Walking, stairs and feet that stay put | `town/walker.ts` | `feet.ts`, `steps.mjs` |
| The camera behind whoever is played, and a controller | `app/follow.ts`, `app/input.ts` (whose a press is), `app/pads.ts` (which controller), `app/pad.ts` (how it feels), `app/padmenu.ts`, `app/rumble.ts` | `camera.mjs`, `pad.mjs`, `npm run test:input` |
| The film crew: shots, cuts, dissolves, focus | `app/director.ts` | `crew.mjs`, `director.mjs` |
| Wading, swimming, diving, coming ashore, on the waves that are drawn | `town/swim.ts`, `strokes.ts`, `water.ts`, `app/afloat.ts` | `swim.mjs` |
| Getting up, over and down anything by its real shape, to 3 m: bins, benches, hedges, fences, walls, cars parked or driving | `town/climb.ts` (when), `moves.ts` (what), `holds.ts` and `touch.ts` (the shape), `score.ts` (playing it) | `climb.ts`, and `climb.ts town` for the sample town's own things; `climb-look.ts` for pictures without a graphics card |
| Arms that lift a jump: back as the hips sink, up ahead of the feet, out for balance, down as the knees give | `drive` and `balance` in `town/moves.ts`, `town/leap.ts` for the recorded jumps | `swing.ts`: each hand against its shoulder as the feet leave |
| Solid furniture, trees and people | `town/solids.ts` | `solid.mjs` |

How the arms swing in a jump goes by what has been measured of people. In a standing jump they add 0.086 m to the height, about a tenth or more of it, through a faster take-off (Lees, Vanrenterghem and De Clercq, *Understanding how an arm swing enhances performance in the vertical jump*, Journal of Biomechanics 37, 2004). Other measurements of such jumps have the shoulder quickest before the feet leave, near 600 degrees a second, and the arm is some 115 to 130 degrees up from the side as they do. Off one foot at a run it is the arm opposite the leading knee that is thrown the higher. How high a body rises was not changed for it: it was already that of somebody who swings the arms.

Moving them: each file under `gpu/` is one pass with the numbers it needs in `Frame` (`light.wgsl.ts`), and the order they run in is `gpuFrame.ts`. The follow camera, the film crew and the controller know only `Town.block`, which says what is in the way along a line; give the game's own collision that one function and they work as they are.

## Not ready

- **The sea.** Waves, foam, wet sand and the view from under water are in (`town/sea.ts`, `gpu/seaPass.ts`, about 0.7 ms in a street). `sea.mjs` checks that the picture and a swimmer agree on where the water is, and they do. It still fails on the waterline: with time stopped, up to 0.08% of the picture jumps from frame to frame on the beach and 0.18% from 220 m up, against a limit of 0.05%.
- **Swimming in a long skirt.** The hem still opens a little in a turn under water. Hands stay half curled.
- **Wet streets at dusk.** `street-dusk-heavy-stand` is just over its limit for lag (1.55 against 1.5), since reflections on wet ground were made to keep more of their past. Its grain, specks and flicker went down.
- **Reflections in puddles** of things that move trail a little behind them.
- **Crowd and traffic.** Good enough to test light with. Cars jump lanes at the end of a street, nobody crosses a road, and the game has its own of both.
- **Sound.** Built, measured and running at about 0.6 ms a frame on the processor ([SOUND.md](SOUND.md)), but nobody has listened to it yet.
- **Skirts at a run on stairs.** Up to a tenth of the calf can show from behind.
- **Trees from very near.** Within about three metres the leaves are flat pictures. Spiky plants and palms are still the map's plain triangles.
- **A real controller.** Everything was tried with a pretend one.
- **Other cards.** Timed on one computer only.
