# Lanternside lighting lab

A small browser town for trying out rendering: ray-traced light for the sun, lamps, bounce and reflections, worked out live with nothing baked, on WebGPU (with an older WebGL2 path beside it). Two people walk about in it, with strand hair, simulated clothes, moving faces and recorded movement.

![Two people outside a café in summer clothes, in afternoon sun](docs/people.jpg)
![The high street late in the day](docs/street.jpg)
![The same street on a wet night, lit by its lamps and windows](docs/night.jpg)

Every light, shadow and reflection in these is traced as the frame is drawn, then brought up to 1920 × 1080 by FSR 3.

    npm install && npx vite          # play
    npx tsc --noEmit                 # check
    npx vite build                   # into dist/

WebGPU needs a recent Chrome or Edge. Pick a place at the top; drive, walk as either person, or fly. Shift runs, Space jumps, vaults or climbs. On a phone held sideways, the left thumb moves and the right one looks.

- `src/engine/gpu/` the WebGPU frame: rays, denoiser, FSR 3, hair, cloth, haze
- `src/engine/rays/`, `src/engine/lighting/` what rays hit, the light probes, the WebGL2 passes
- `src/engine/gpu/fabric.wgsl.ts` denim, rib, linen and the rest: threads, seams and stitching worked out in the shader, with no pictures of clothes
- `src/town/` the town, the people, their faces, how they move and how they talk
- `tools/person/` how bodies, clothes, hair and recordings are packed
- `scripts/film.mjs` pictures without a screen; `scripts/walk.ts` tests walking without a graphics card

See [NOTICE.md](NOTICE.md) for the work of others in here.
