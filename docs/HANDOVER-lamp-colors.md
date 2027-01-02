# Handover: lamp colours, neon, surface colours (#27, branch `fix/lamp-colors`, base `all-in-one`)

Read the pull request's description first: it has the rules, the design by file and the checklist. **No code is written
yet**: the branch holds an empty first commit and this note.

## What the owner asked for, for all of this work
- Nothing pops in, in reflections either; light never shifts because something loaded. Quality before frames
  ("we can always optimise later or play at lower res"). Target machine: an M3 Pro, 36 GB, in the browser on WebGPU.
- Keep it a pull request into `all-in-one` (#23), which the owner runs. Do not merge it in even when finished, do not
  touch `main`, no force push. Push each piece as you have it: the owner may test it partway done.
- Do not go deep: the initial implementation, very basic tests, push. Results as text and short tables, no pictures.
- This repository is public: nothing of the private town or private notes in it. Its notes are in the other repository,
  branch `v3-lamp-colors`, `docs/HANDOVER-lamp-colors.md`.

## Traps in this code
- Lines are thousands of characters long. Read with `cut -c` or `grep -o`, and diff with
  `git diff --word-diff=porcelain | grep -E "^[+-][^+-]"`, or one file fills the context.
- `npm run check && npm run build` take under a minute. `npm run test:dev` takes many minutes: run single files with
  `node --enable-source-maps --test tests/dev/<name>.test.mjs`.
- The lab command without drawing works and is quick: `node tools/lab/lab.mjs --crowd no --do "get sky; play 5s"`
  (words apart by `;`). `--draws` fails here: the project wants a Chrome that is not installed. `/opt/pw-browsers/chromium`
  with `--use-webgpu-adapter=swiftshader` loads the page, but drawing the whole game runs the software card out of
  memory. To check WGSL, compile modules only (`createShaderModule` + `getCompilationInfo`).
- Tests in plain TypeScript run with `node --experimental-strip-types --test tests/<name>.test.ts` if the module
  imports nothing that needs a bundler (see `tests/surfaces.test.ts`); otherwise by esbuild as `test:lifts` does.

## What is wanted here
- Lamps that differ in colour temperature by building and shop, as when different people fit out different buildings.
- Neon signs in blue, red or several colours.
- Colours that pop: a grey look comes mostly from surface colours, so check those. Nothing checks them now, and 32 of
  the 71 base materials start as pure white.

## What is already there
- Lamp kinds and their light: `src/engine/lighting/lamps.ts`, `lights.ts`; when they are lit: `src/engine/time/schedule.ts`.
- `LampSpec` in `src/town/types.ts`; room lamps in `src/town/roomlamps.ts` (`tests/roomlamps.test.ts`); the loader in
  `src/town/tile.worker.ts`; `glowRadiance` in `src/engine/gpu/light.wgsl.ts` and `world.wgsl.ts`.

## Order to build in
1. `HUES` table (named colour temperatures and neon colours) and kind `neon` in `lamps.ts`; `LampSpec.hue`; the light
   takes the hue in `lights.ts`. A town with no hues must come out as before: test that first.
2. The hue through the loader to the drawn face (spare fourth byte of the fitting's tint) and to the rays (spare bits
   above a triangle's class), read by `glowRadiance`. One table for face, rays, sampled light and far points.
3. Give the sample town (Lanternside) hues by building and a few neon signs, settled from the building's own number, so
   the same place has the same colour every time and before the first tile is asked for.
4. `tools/`: a text-only check of surface colours (too white, too dark, too grey), and what it finds.
5. The other repository's half (its pull request #8) needs only the hues written into its town's file.

Keep out of `src/town` streaming and the probes (#26) and out of the air functions in `light.wgsl.ts` and `extras.wgsl.ts` (#25).
