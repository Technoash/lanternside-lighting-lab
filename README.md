# Lanternside lighting lab

A small browser town for trying out rendering: ray-traced light for the sun, lamps, bounce and reflections, worked out live with nothing baked, on WebGPU (with an older WebGL2 path beside it). Two people walk about in it, with strand hair, simulated clothes, moving faces and recorded movement.

![Two people outside a café in summer clothes, in afternoon sun](docs/people.jpg)
![The high street in the afternoon, from behind the person played](docs/street.jpg)
![The high street after rain at night, its windows and signs in the wet road](docs/night.jpg)

Every light, shadow and reflection in these is traced as the frame is drawn, then brought up to 1920 × 1080 by FSR 3.

    npm install && npx vite          # play
    npx tsc --noEmit                 # check
    npx vite build                   # into dist/

WebGPU needs a recent Chrome or Edge. Pick a place at the top, then drive, walk as either person, or fly. The camera stays behind whoever you are and keeps out of walls; look about with the mouse at any time.

| | Keys | Controller |
|---|---|---|
| Move | W A S D | left stick |
| Look | mouse | right stick |
| Run | Shift | click the left stick |
| Jump, vault or climb | Space | A |
| Swim | walk in; W A S D, and Shift for a fast crawl | left stick, and click it |
| Up, in the water | Space | A |
| Dive, and swim further down | Q | right trigger |
| Drive | W, S, Space to brake | right and left triggers, A to brake |
| In and out of the car | buttons at the top | Y |
| On and off the bicycle, when beside one | E | Y |
| Ride | W to pedal, S or Space to brake, A and D to steer, Shift to stand on the pedals | right and left triggers, left stick, click it to stand, A to brake hard |
| Bell | B | B |
| Wheel the bicycle along, after getting off | W A S D; Space gets back on, E leaves it on its stand | left stick; A, Y |
| Swap between the two people | buttons at the top | X |
| Hand the camera to a film crew, and take it back | C | left trigger, on foot |

The film crew picks its own shots, cuts between them and focuses its lens, while you go on steering. On a phone held sideways, the left thumb moves and the right one looks.

Past the chest the people float, on waves that lift them, carry them and knock them about. Doing nothing they tread water. A breath lasts about twenty seconds, and then they come up by themselves.

The hour runs, clouds take the sun away and give it back, and rain wets the streets, the cars, the glass and the people. What is ready to be used elsewhere, and what a frame costs, is in [docs/READY.md](docs/READY.md).

- `src/engine/gpu/` the WebGPU frame: rays, denoiser, FSR 3, hair, cloth, haze
- `src/engine/rays/`, `src/engine/lighting/` what rays hit, the light probes, the WebGL2 passes
- `src/engine/gpu/fabric.wgsl.ts` denim, rib, linen and the rest: threads, seams and stitching worked out in the shader, with no pictures of clothes
- `src/town/` the town, the people, their faces, how they move and how they talk
- `src/town/bicycle.ts`, `cycle.ts` and `ride.ts` the bicycle, how it balances and what its rider does; `src/app/bike.ts` puts them in the town
- `tools/person/` how bodies, clothes, hair and recordings are packed
- `src/audio/` the sound: made in code, placed in the town, mixed at `/desk.html` ([docs/SOUND.md](docs/SOUND.md))
- `src/app/` the camera, the film crew, the controller and the panel
- `scripts/film.mjs` and `scripts/clip.mjs` pictures and films without a screen; `scripts/walk.ts` and `scripts/bike.ts` test walking and riding without a graphics card; `camera.mjs`, `places.mjs`, `solid.mjs`, `crew.mjs`, `steps.mjs`, `swim.mjs` and `clouds.mjs` each check one thing, and `scenarios.mjs` thirty moments of light and weather, against a running server

See [NOTICE.md](NOTICE.md) for the work of others in here.
