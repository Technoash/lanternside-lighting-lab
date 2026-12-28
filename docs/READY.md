# What is ready to move to the game

For whoever builds the next version of the city game. "Ready" means it looks right, runs with everything else at 25 frames a second or better on the test computer (an Apple laptop, 1920 × 1080 shown, 1152 × 648 drawn), and has a script that would notice if it broke. What the map must provide is in [MAP_CHANGES.md](MAP_CHANGES.md).

## What a frame costs

`scripts/passes.mjs`, sample town, two people with strand hair and cloth in view, nothing else on the card. Milliseconds.

| Part | Street, day | Street, running | Wet night | Café |
|---|---|---|---|---|
| World, people, probes, sky | 4.2 | 4.2 | 4.2 | 3.4 |
| Sun and lamps | 2.1 | 2.6 | 5.1 | 2.9 |
| Bounced light | 2.3 | 2.8 | 2.8 | 3.4 |
| Reflections | 0.4 | 0.4 | 0.4 | 0.0 |
| Hair and upscaling | 4.5 | 3.5 | 4.8 | 6.9 |
| Haze | 2.2 | 3.0 | 4.4 | 3.5 |
| Smoothing the light, and the rest | 3.6 | 3.6 | 3.7 | 4.0 |
| **All of it** | **19** | **20** | **26** | **24** |

That leaves about 14 ms of the 40 a frame has at 25 a second, on a wet night, for everything the game adds. One step of the town (people, crowd, traffic) takes under 1 ms on the processor.

## Ready

| What | Where | Checked by |
|---|---|---|
| Traced sun, lamps, bounce and reflections, with a moving sun and nothing baked | `src/engine/gpu/` | `scenarios.mjs`: 30 moments against stored limits, or ten minutes in one go |
| Clouds that take the sun away and give it back | `gpu/sky.ts` | `clouds.mjs` |
| Rain on streets, cars, windows and people | `gpu/rain.ts` | `raincost.mjs` |
| Grass, clover, flowers and hedges | `gpu/grass.ts` | pictures only |
| Strand hair, and cloth that goes round a leg | `gpu/extras.ts`, `gpu/people.ts` | `cloth.mjs`, `steps.mjs` |
| Walking, stairs and feet that stay put | `town/walker.ts` | `feet.ts`, `steps.mjs` |
| The camera behind whoever is played, and a controller | `app/follow.ts`, `app/pad.ts` | `camera.mjs` |
| The film crew: shots, cuts, dissolves, focus | `app/director.ts` | `crew.mjs`, `director.mjs` |
| Solid furniture, trees and people | `town/solids.ts` | `solid.mjs` |

Moving them: each file under `gpu/` is one pass with the numbers it needs in `Frame` (`light.wgsl.ts`), and the order they run in is `gpuFrame.ts`. The follow camera, the film crew and the controller know only `Town.block`, which says what is in the way along a line; give the game's own collision that one function and they work as they are.

## Not ready

- **Reflections in puddles** trail a little behind when the view turns or the car moves.
- **Crowd and traffic.** Good enough to test light with. Cars jump lanes at the end of a street, nobody crosses a road, and the game has its own of both.
- **Sound.** Built, measured and running at about 0.6 ms a frame on the processor ([SOUND.md](SOUND.md)), but nobody has listened to it yet.
- **Skirts at a run on stairs.** Up to a tenth of the calf can show from behind.
- **Tree crowns.** Their outlines are blocky, and that comes from their shapes in the map.
- **A real controller.** Everything was tried with a pretend one.
- **Other cards.** Timed on one computer only.
