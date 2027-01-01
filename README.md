# Lanternside lighting lab

A small browser town for trying out rendering: ray-traced light for the sun, lamps, bounce and reflections, worked out live with nothing baked, on WebGPU (with an older WebGL2 path beside it). Two people walk about in it, with strand hair, simulated clothes, moving faces and recorded movement.

![Two people outside a café in summer clothes, in afternoon sun](docs/people.jpg)
![The high street in the afternoon, from behind the person played](docs/street.jpg)
![The high street after rain at night, its windows and signs in the wet road](docs/night.jpg)

Every light, shadow and reflection in these is traced as the frame is drawn, then brought up to 1920 × 1080 by FSR 3.

    npm install && npx vite          # play
    npx tsc --noEmit                 # check
    npx vite build                   # into dist/

**Where you start, and how everybody moves.** The lab opens in the town of `public/v3` if its files are on your machine (they aren't part of this repository), and otherwise in Lanternside, the sample town. People move in the new way. To choose yourself, in the address: `http://localhost:5173/#lanternside` for the sample town, `http://localhost:5173/?moves=old` for the movement from before, `http://localhost:5173/?moves=old#lanternside` for both. Towns are also under *Go somewhere*, and the movement is in the dev menu. The lab command takes `--world lanternside` and `--moves old`.

WebGPU needs a recent Chrome or Edge. Pick a place at the top, then drive, walk as either person, or fly. The camera stays behind whoever you are and keeps out of walls; look about with the mouse at any time.

**Every key and button** is in [docs/KEYS.md](docs/KEYS.md), for each thing you can be doing. The short of it: W A S D and the mouse, Shift to run, Space to jump, E to get on, in or off whatever you are beside, H for the keys of the moment. With a controller: left stick to move, right to look, A to jump, Y to get on, in or off whatever is in reach, Menu for the panel, which can be worked with the controller from end to end, and Menu again to shut it. While a page of the panel is open the controller is the panel's, and the keys are still the game's.

**Controller.** Plug it in and press something. How far the left stick is pushed sets how fast you walk; the names on the screen go over to the buttons when you touch it and back when you touch the keys. It shakes with the road, knocks, slides, shots and hard landings; *Controller* under *Move around* sets how much, or none. Filling the screen has to be asked for with a key or a click: browsers do not take it from a controller.

**On the screen.** At the bottom, what the last key or button did, or "Nothing here"; a switch under *Move around* turns it off. H lists the keys for whatever you are doing now (with a weapon in hand H puts it away, so look under *Move around*). In the car there is a dial for speed, gear and revs. *Words and dials* under *Picture* hides all of it.

**Flying.** Pick one under *Move around*: a light plane, a helicopter, a camera drone, a military jet, an airliner or a freighter. Planes start on a runway out in the bay, the helicopter and the drone by whoever you are; each can also start on its way in to land, or high up. It is a real flight model with no limits put on it: roll right round, loop, fly upside down, stall and spin, as far as that kind of aircraft can. (A helicopter can't: leaned past its side its rotor holds nothing up, and it falls until it is let go.) Let go and it stays as you left it. P asks for more help, which levels it and will not let you stall, or for none. H lists the keys.

Its keys and buttons are in [docs/KEYS.md](docs/KEYS.md) too.

To take off: hold W; at about 55 knots in the light plane, 135 in the jet and 150 in the big ones, pull back with ↓ until it climbs, then G. To land: *On its way in*, ease the throttle back and keep the four lamps beside the runway two white and two red. Let go near the ground and it sets itself down.

The film crew picks its own shots, cuts between them and focuses its lens, while you go on steering. On a phone held sideways, the left thumb moves and the right one looks.

Past the chest the people float, on waves that lift them, carry them and knock them about. Doing nothing they tread water. A breath lasts about twenty seconds, and then they come up by themselves.

The hour runs, clouds take the sun away and give it back, and rain wets the streets, the cars, the glass and the people. What is ready to be used elsewhere, and what a frame costs, is in [docs/READY.md](docs/READY.md).

**Where the work stands:** what the lab can do is in [docs/IMPLEMENTED.md](docs/IMPLEMENTED.md), and what is left is in [docs/LEFT.md](docs/LEFT.md).

- `src/engine/gpu/` the WebGPU frame: rays, denoiser, FSR 3, hair, cloth, haze
- `src/engine/rays/`, `src/engine/lighting/` what rays hit, the light probes, the WebGL2 passes
- `src/engine/gpu/fabric.wgsl.ts` denim, rib, linen and the rest: threads, seams and stitching worked out in the shader, with no pictures of clothes
- `src/air/` how aircraft fly, with nothing drawn: `node scripts/flight.mjs` holds each of the six against its class in twelve seconds, `freedom.mjs` rolls, loops and stalls them, `skin.mjs` looks for anything inside that shows outside, and `surfaces.mjs` reads how far each control is seen to move; `npm run test:flying` is all of it
- `src/craft/` how they look, all from code, and the runway they start on
- `src/town/` the town, the people, their faces, how they move and how they talk
- `src/app/boats.ts` and `src/town/boats/` the boats, moored at the landing stage (*Places*): `PORT=5180 node scripts/boatcheck.mjs` drives all three
- `src/town/animals/` dogs, cats and birds, with no recorded clips: how to add and drive one is in [docs/ANIMALS.md](docs/ANIMALS.md)
- `src/town/bicycle.ts`, `cycle.ts` and `ride.ts` the bicycle, how it balances and what its rider does; `src/app/bike.ts` puts them in the town
- `tools/person/` how bodies, clothes, hair and recordings are packed
- `src/audio/` the sound: made in code, placed in the town, mixed at `/desk.html` ([docs/SOUND.md](docs/SOUND.md))
- `src/arms/` weapons, modelled in code: the hands on them, how they move, rounds and what those meet, their sounds; `scripts/arms.mts` checks the sums without a browser, `scripts/arms-keys.mjs` the keys and the controller with one
- `src/app/` the camera, the film crew, the controller and the panel; every key, mouse button and controller button comes in through `input.ts`, which settles whose it is and what it does by the table in `hud/keys.ts` (`npm run test:input`)
- `scripts/film.mjs` and `scripts/clip.mjs` pictures and films without a screen; `scripts/walk.ts` and `scripts/bike.ts` test walking and riding without a graphics card; `camera.mjs`, `places.mjs`, `solid.mjs`, `crew.mjs`, `steps.mjs`, `swim.mjs`, `clouds.mjs` and `cloudstep.mjs` (do they go by evenly?) each check one thing, and `scenarios.mjs` thirty moments of light and weather, against a running server

See [NOTICE.md](NOTICE.md) for the work of others in here.
