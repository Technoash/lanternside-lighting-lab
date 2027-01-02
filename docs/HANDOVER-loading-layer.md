# Handover: the loading layer (#26, branch `loading-layer`, base `all-in-one`)

Read the pull request's description first: it has the rules, the six parts, the checklist and the table recorded on the
old code. This adds what it does not say.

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
- Built cleanly as a pull request, **with no switch to the old way**; the old deciding code goes.
- Lists of what can be seen from each small cell, made when the map is built; hot, warm and cold; loading ahead by
  speed (fast pans, vehicles); a cap on swaps; requests dropped for places already passed, so a stutter leaves no
  backlog; light and loading by real time, not by frame. More on the processor, the game "like a database".
- Target: a steady 20 frames a second at 720p. A big shopping centre dips to about 5 and sometimes freezes with "error"
  by the frame count: likely the limits in `src/engine/gpu/worldPass.ts` (4,096 materials, 8,192 loose meshes) thrown
  on every frame, or graphics memory. Part 6 replaces those tables: say in #26 what it did about them.

## What is on the branch
- `scripts/loading.mjs`: records the old loading on set ways (the table in the description).
- Commit 774016d, **unfinished, untested, used by nothing**: `src/town/blocks.ts`, `src/town/lists.ts`, `scripts/sight.ts`
  and a line in `package.json`. Read them before writing anything: they are the start of parts 1 and 2. This session
  did not read or run them.

## Found in the old code (at 2259df3)
- Game steps are already even (`src/app/pace.ts`).
- Tiles load nearest first to where the eye is now (`stream` in `src/town/town.ts`).
- Light probes go by a count a frame, not by time (`src/engine/lighting/probes.ts`).
- Every room within 70 m is drawn on all floors, seen or not (`cullProps` in `town.ts`).

## Order to build in
Parts 1 to 6 of the description, in that order, pushing after each. The rules that decide most choices: what the rays
meet never depends on the lists; what a list misses shows a plainer version, never a hole; a probe not yet traced in
its new place is left out for the next wider grid and never shown half done. Then `tests/loading.test.ts` and
`node scripts/loading.mjs` again for the same table on the new code.
