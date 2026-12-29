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
| In and out of a boat, when beside one: motorboat, jet ski or canoe | E | Y |
| Drive it, or paddle | W and S, A and D to steer | right and left triggers, left stick |
| Swap between the two people | buttons at the top | X |
| Pet the nearest dog or cat, or call one over; hold to throw a ball | Y | |
| Hand the camera to a film crew, and take it back | C | left trigger, on foot with nothing in hand |
| Take a weapon up, put it away | 1 to 9 and 0, or the wheel for the next; H | right bumper for the next; B |
| Fire, aim | left and right mouse button (the first click takes the mouse) | right and left triggers |
| With a knife, a bat or bare fists: blows, one hard one | left and right mouse button | right and left triggers |
| Hold a scope steady | Shift, while aiming | click the left stick |
| Reload | R | X, with a weapon in hand |
| Strike with it | Q | click the right stick |
| Throw a grenade: hold it back, let go; aim as well for a short toss | G | left bumper, with a weapon in hand |
| The next kind of grenade | X | right |
| Look it over, check the magazine | T, N | |
| See through their eyes, or from behind | V | View, with a weapon in hand |

**Flying.** Pick one under *Move around*: a light plane, a helicopter, a camera drone, a military jet, an airliner or a freighter. Planes start on a runway out in the bay, the helicopter and the drone by whoever you are; each can also start on its way in to land, or high up. It is a real flight model with no limits put on it: roll right round, loop, fly upside down, stall and spin, as far as that kind of aircraft can. (A helicopter can't: leaned past its side its rotor holds nothing up, and it falls until it is let go.) Let go and it stays as you left it. P asks for more help, which levels it and will not let you stall, or for none. The keys are on the screen for the first half minute.

| | Keys | Controller |
|---|---|---|
| Plane: throttle | W, S | right and left triggers |
| Plane: roll, and climb or dive | A D or ← →, ↓ and ↑ | left stick |
| Plane: rudder, and steering on the ground | Q, E | left and right bumpers |
| Plane: wheel brakes | Space | A |
| Plane: wheels up and down | G | X |
| Plane: flaps in and out | Z, X | up and down |
| Plane: airbrakes | B | left |
| Helicopter: up and down | W, S | right and left triggers |
| Helicopter: tip and roll, and turn round | arrows, A D | left stick, bumpers |
| Drone: go where you look, and sideways | W S, A D | left stick |
| Drone: look and turn | drag, or arrows | right stick |
| Drone: up and down | Space, Q | right and left triggers |
| Drone: faster | Shift | click the left stick |
| Drone: acrobatic, for flips, and back | N | X |
| Drone, acrobatic: motors and turn; tip and roll; camera | W S, A D; arrows; Z X | left stick; right stick; triggers |
| Autopilot: hold this height, heading and speed | T | right |
| Next view | V | B |
| Look about | mouse | right stick |
| Landing lights | L | |
| How much help: light, full, none | P | click the right stick |
| Start again | R | View |
| Get out, back to whoever was flying | J | Y |

To take off: hold W; at about 55 knots in the light plane, 135 in the jet and 150 in the big ones, pull back with ↓ until it climbs, then G. To land: *On its way in*, ease the throttle back and keep the four lamps beside the runway two white and two red. Let go near the ground and it sets itself down.

The film crew picks its own shots, cuts between them and focuses its lens, while you go on steering. On a phone held sideways, the left thumb moves and the right one looks.

Past the chest the people float, on waves that lift them, carry them and knock them about. Doing nothing they tread water. A breath lasts about twenty seconds, and then they come up by themselves.

The hour runs, clouds take the sun away and give it back, and rain wets the streets, the cars, the glass and the people. What is ready to be used elsewhere, and what a frame costs, is in [docs/READY.md](docs/READY.md).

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
- `src/app/` the camera, the film crew, the controller and the panel
- `scripts/film.mjs` and `scripts/clip.mjs` pictures and films without a screen; `scripts/walk.ts` and `scripts/bike.ts` test walking and riding without a graphics card; `camera.mjs`, `places.mjs`, `solid.mjs`, `crew.mjs`, `steps.mjs`, `swim.mjs`, `clouds.mjs` and `cloudstep.mjs` (do they go by evenly?) each check one thing, and `scenarios.mjs` thirty moments of light and weather, against a running server

See [NOTICE.md](NOTICE.md) for the work of others in here.
