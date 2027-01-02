# What the lab can do

Where things stood on 31 December 2026, when work was paused. What is still open is in [LEFT.md](LEFT.md). What a frame costs, and what is ready to be used in another project, is in [READY.md](READY.md).

Each part says how far it has been tried:

- **Seen**: run in a browser and looked at.
- **Tested**: only a script or a headless test has tried it.

The sample town that comes with the lab uses the first two parts. The third part, buildings, needs a made world: a folder of files that names its own lifts, doors, trains and so on. The fields are in `src/town/types.ts`. No such world is in this repository.

## Light and weather

| What | How far |
|---|---|
| Sun, lamps, bounced light and reflections traced as the frame is drawn, nothing baked | seen, thirty stored moments checked |
| Lamps with colors of their own: warm to cool by building, neon on some signs; face, rays, light and far points take one colour | tested, shaders compile, not seen |
| The hour runs, clouds come and go, rain wets streets, cars, glass and people | seen |
| Rooms by day: the eye opens to the room it is in, and a bright window keeps its shapes | seen |
| Mirrors: silvered glass, sharper than polished metal | seen |
| Brushed steel: lamps draw long soft lines in it that move with the viewer and vanish when the lamp is hidden | seen |
| Glass indoors shows the room, not the sky; a train's glass mirrors the train | seen |
| Sea, foam, wet sand, the view under water | seen, one check still fails |

## People, animals and vehicles

| What | How far |
|---|---|
| Two people to play, with strand hair, simulated clothes and moving faces | seen |
| Walking, stairs, climbing, vaulting, swimming, diving | seen, tested |
| **New movement**, on unless the page's address has `?moves=old` | tested on 552 courses, seen in films |
| Bicycle, car, boats, six kinds of aircraft, weapons | seen, tested |
| Dogs, cats and birds; in a made world, those on their own stay out of buildings | seen, tested |
| The crowd makes room in corridors, waits out of doorways, uses lifts, escalators and trains | seen, tested |
| People in a shop: in by the door, a basket, shelves, a queue, a till, out; staff at the tills | tested |
| Sound for all of it, made in code | tested, not listened to |

### The new movement

It tunes walking, starting, stopping, jumping and climbing, and adds rules for thin tops, ledges, broken steps and boats. On courses kept back from the tuning, 8 of 552 goes failed, against 75 with the old movement.

It changes four things you feel in the hand:

1. The keys answer about a third faster.
2. The jump key near an edge jumps when you are moving, and climbs down when you are slow or still.
3. Pulling the stick back as a climb begins calls it off.
4. On a narrow ledge you walk along it. Jump to leave.

It is how everybody moves now. It isn't better everywhere: see [LEFT.md](LEFT.md). To go back to the old movement, add it before the `#`: `http://localhost:5173/?moves=old`, or pick *As before* in the dev menu. The lab command takes `--moves old`.

## Buildings and transport, for made worlds

| What | How far |
|---|---|
| **Lifts**: four kinds of car, lit buttons, displays, groups of cars run together, floors chosen on the landing, a car with a door at each end | seen, tested |
| **Escalators**: steps that carry people, dogs and the camera; a stop button; ribbed metal; sound | seen, tested |
| **Doors** that swing and slide, met by people and light alike | seen, tested |
| **Gates, shutters and street-door intercoms** | seen, tested |
| **Trains**: ridden at speed, doors that open again on somebody, a brake for anyone on the track, seats with their own camera, sounds | seen in plain shapes, tested |
| Cars left in the bays of a car park | seen |
| Surfaces worked out in the shader: timber, cloth, leather, stone, marble, terrazzo, tiles, sealed concrete, brushed steel | seen |
| Brick under paint | types checked only |
| Wear: a layer of marks, dirt and rubbed places over any surface | seen |
| Printed goods, menus and signs from one shared sheet, all drawn for this project with invented names | seen |

## How it is checked

- `npm run` lists the tests by part (`test:lifts`, `test:trains`, `test:people` and so on). None of them needs a graphics card.
- `tests/gates.test.ts` compares with a made world's own files if they are there, and skips that one check if not.
- The scripts in `scripts/` that take pictures and walk by real keys need a running server and a browser.
