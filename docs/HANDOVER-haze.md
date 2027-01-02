# Handover: softer haze (#25, branch `softer-haze`, base `all-in-one`)

Read the pull request's description first: it has the goal, the rules and the design. This adds what it does not say.

## What the owner asked for
- The haze is good but should be more subtle and a little variable; "about half as strong" was our pick, not their figure.
- Nothing pops, in reflections either; light never shifts because something loaded. Quality before frames.
- Keep it a pull request into `all-in-one`. Do not merge, do not touch `main`, no force push. Push as you go.
- Don't go deep: initial implementation, very basic tests, push. No pictures.

## Done
- `src/engine/time/haze.ts` and its wiring (see the description). Types and `vite build` pass.
- `tests/haze.test.ts` (`npm run test:haze`, 11 tests, pass). `TABLE=1 npm run test:haze` prints contrast kept, before and after.
- `sky.haze`, `sky.hazeVaries`, `sky.hazeHeld`, `sky.hazeNow`, `sky.day` read and set correctly through
  `node tools/lab/lab.mjs --crowd no --do "get sky.hazeNow; hour 7; weather heavy; play 40s; get sky.hazeNow"`.
- Two changes after the first commit: rain's part is `r * (2 - r)`, not a square root (a square root is a step as rain
  begins); ordinary mornings are less misty (`mistOf` cubed, mist 0.35).

Contrast kept (green, along a street), mean of 400 days:

| When | Haze | 500 m | 1 km | 2 km | 4 km |
|---|---|---|---|---|---|
| before, always | 1.00 | 92% | 85% | 72% | 52% |
| clear, 14:00 | 0.40 | 96% | 93% | 86% | 74% |
| clear, 07:00 | 0.67 | 94% | 89% | 80% | 63% |
| clear night, 22:00 | 0.50 | 96% | 91% | 84% | 70% |
| grey, 14:00 | 0.55 | 95% | 91% | 82% | 68% |
| light rain | 0.73 | 94% | 88% | 78% | 61% |
| heavy rain | 0.90 | 93% | 86% | 74% | 55% |

(The description's "77% at 1 km before" was measured otherwise; correct it to this table.)

## Left
- `npm run test:dev`: was stopped partway, 20 passed and none failed by then. The other `test:*` scripts were not run.
- Shaders through a real WGSL compiler. The changed WGSL is only `F.probeOrigin[2].w` in `airLeft()` (`light.wgsl.ts`) and
  in `mirrored()` (`passes.wgsl.ts`); it is written in `gpuFrame.ts` where a `0` stood (`i.hazeFar`).
- A line in `docs/IMPLEMENTED.md`; tick the description's checklist and put the table in it.
- Somebody looks at it on a screen.

## Traps
- Lines in this code are thousands of characters long. Read with `cut -c` or `grep -o`, and diff with
  `git diff --word-diff=porcelain | grep -E "^[+-][^+-]"`, or one diff fills the context.
- `npm run lab -- --draws` fails here: the project's Playwright wants a Chrome that is not installed. The installed one is
  `/opt/pw-browsers/chromium`. Opened with `--use-webgpu-adapter=swiftshader`, the page loads, but drawing the whole game
  runs the software card out of memory (`createBuffer failed`). To check shaders, compile the modules only
  (`createShaderModule` + `getCompilationInfo`), don't draw.
- `settings.haze` 0 (the "haze" extra off) now also takes the far haze away, not only the lit air close by. Decide if that
  is wanted; before, far air was always there.
- With the clock at its fastest (an hour a second) a misty morning lifts by up to 0.27 a second. That is the owner
  running time fast, not loading, but it is the fastest the haze ever moves.
- The old WebGL2 path has its own haze, untouched.
