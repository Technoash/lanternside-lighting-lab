# Sound in the lab

Every sound in the town is made in code and placed in it: rays muffle it behind walls, carry it round corners and set the echo. The desk (`/desk.html`) mixes it. The page is silent until the first click or key.

## The engine as built

Everything is in `src/audio/`. Nothing in it imports three.js or the town, so it can be lifted into the game as a folder.

| Part | What |
| --- | --- |
| `model/` | The rules, with no Web Audio: types, the usual mix, checking, tree, cues, ranking, ducking, snapshots, loudness, directions. Tested in Node. |
| `graph/` | The nodes: strips, effects, renderers, voices, and `processors.js`, which runs on the audio thread. |
| `engine.ts`, `voice.ts` | The engine, and one sound's life. |
| `bank.ts` | Sounds by name: worked out in code, fetched from a file, or a live instrument with its own controls. |
| `acoustics.ts` | What the town does to sound on its way: the interface, and one that does nothing. `town/rays.ts` is the real one. |
| `lab.ts` | The few lines the lab itself calls. |
| `desk/`, `desk.html` | The desk. |
| `testSounds.ts`, `presets.ts`, `bench.ts` | Test signals, mixes that come with the lab, and the engine played into memory. |

**To run it:** open `/desk.html` on the dev server. Checks:

    node --import ./scripts/audio-node.mjs --test "tests/audio/*.test.mjs"    the rules and the audio thread's code
    node scripts/audio-measure.mjs [part]                                      the real graph, in headless Chrome
    node scripts/audio-desk.mjs [folder for pictures]                          the desk, by mouse and keyboard

**To add a channel,** add an object to `channels`. **To add a cue,** add one to the list given to the engine; `testSounds.ts` has ten to copy. A cue's `loud` is dB in the world, up close: a quiet step 45, talk 65, a passing car 75, a siren 100. Every sound is evened out when it is loaded, so that number means the same for all of them.

### Choices worth knowing, and why

- **Sounds are placed before their channel, not after.** One placed sound is one direction, so a channel's EQ has to work on the finished left and right. The EQ treats both sides alike, so directions survive.
- **Reverb is sent from each sound, not from the channel.** That way it falls off more slowly than the sound itself, which is what makes things seem far away. It passes a copy of the channel's EQ, but not its compressor.
- **Our own compressor.** The browser's is two channels only, adds 6 ms and changes the level by itself.
- **Our own reverb, not recorded rooms.** Its length, size and brightness can move while it rings, which is what rays will ask of it.
- **Head-filtered sounds are never moved.** Chrome crackles when one is. A new filter is made in the new direction and faded to, every 53 ms at most.
- **Ducking runs once a frame, not on the audio thread.** A slow frame delays it by that frame.
- **Rules on one channel do not add up.** The deepest wins.
- **The loudness window starts at 50 dB, not 35.** At 35 a quiet step three metres off is already gone.
- **Beds are not head-filtered.** They turn with your head but sit inside it on headphones. If that sounds wrong, four fixed head filters for each bed channel would put them outside, for about 40 µs a channel (worked out from the figures below, not tried).

### What was measured

29 December 2026, Chrome 156, MacBook with an M3 Pro, on the charger. The graph was played into memory at 60 updates a second. Nobody has listened to it.

| | Measured |
| --- | --- |
| The usual mix with nothing playing | 72 to 85 µs for each 2,667 µs of sound, about 3% of one core |
| Each sound with the head filter, while your head turns | 8.5 to 10.5 µs |
| Each sound without it | 4.1 to 5.9 µs |
| 32 sounds with the head filter | 345 to 404 µs, 13 to 15% of one core |
| A compressor on every channel | about 65 µs more for all nine |
| Main thread, 215 cues a second | 0.14 to 0.18 ms a frame |
| Levels, and distance from 1 to 16 m | right to 0.01 dB |
| Head filter against plain panning, all round | 0.1 dB quieter |
| Highest sample with nine blasts, every fader at +12 dB, ceiling -1 | -1.000 dB |
| Ducking asked for -10 dB in 120 ms, held 450 ms, back in 900 ms | -9.9 dB in 120 ms, rose from 520 ms, 95% back at 1,400 ms |
| Reverb asked for 0.4, 1.2 and 2.6 s | 0.40, 1.16 and 2.36 s |
| Clicks, on a pure tone, over 24 kinds of change | -56 dB or lower; a hard cut measures -10 dB |
| A sound carried round the head | -89 dB, against -24 to -31 dB when Chrome's own filter is moved |
| Back after waiting out of earshot | at the right moment, exactly |

Playing into memory runs the processor flat out. A live audio thread may be given a slower core, so real use could cost more. Safari, Firefox, phones and real 5.1 or 7.1 speakers have not been tried.

### Putting rays behind it

`Acoustics` in `src/audio/acoustics.ts` is four calls. The engine smooths every answer over 150 ms, so they may be rough and a little late.

| Call | What it needs |
| --- | --- |
| `step(listener, now)` | Once a frame. Spend the ray budget here, turn about, and keep the results. |
| `path(id, from, size, listener)` | Every frame for every placed sound, so only look up what is known. `blocked`: the share of about 5 points round the source that `town.cast` cannot reach. `metres`: the length of the shortest way round. `via`: where that way enters, such as a doorway. |
| `forget(id)` | The sound has ended. |
| `room()` | `seconds` from Sabine's formula (volume over what the surfaces soak up), `size` from the average distance between hits (1 for a living room, 2 for a hall), `damping` lower for soft materials, `enclosed`: the share of rays that did not escape. |

It also needs a table of how much sound each material soaks up, keyed by the names in `surfaces.ts`, and something for cars and people if they are to block sound. Echoes off single walls and the ray upwards for rain cover are not in the interface yet: add them with the sounds that use them.

## The town's sounds as built

All made from numbers in `src/audio/town/`: no recordings, no loops. **Nobody has listened to any of it.** It was judged by the measurements below, and what they cannot say is listed at the end.

| File | What |
| --- | --- |
| `live.js` | Everything that lasts, worked out on the audio thread as it plays: rain, wind, sea, the far-off town, engine, tyres, other cars, air, and a bicycle: its tyres, chain, free wheel and brakes. |
| `made.ts`, `made.worker.ts` | 267 short sounds, made once on another thread at the first press: heels, toes, grit, scuffs, splashes, cloth, birds, a bicycle's bell and stand, a car's door. About half a second, 16 MB. |
| `cues.ts` | What each is called, its channel, how loud, and what steers it. Start here to tune. |
| `scene.ts` | Reads the town every frame and says what is on. |
| `around.ts` | What rain lands on near you, where the leaves are, where the sea is. |
| `rays.ts` | Walls, the way round corners, room size, roof. |
| `gearbox.ts` | Revs, load and gears made up from the car's speed: the lab's car has none. |

    PORT=<port> WORLD=<id> node scripts/audio-town.mjs <folder> sounds | walk | drive | live

`sounds` needs no server. It makes a clip of each sound evened to about -20 LUFS, so the quiet ones can be judged at all. `walk` and `drive` are at their true levels.

### The sea

Surf is driven by the waves in sight: `scene.ts` asks the sea how hard it is breaking at a few places off the shore in each quarter, sixty times a second. With your head under, the "Under water" snapshot shuts the town out and a bed of its own comes in, on the channel "In the water". `PORT=<port> node scripts/audio-sea.mjs` plays 40 seconds of the beach into memory: surf and waves are 0.96 alike, and under water everything above 2 kHz drops by 35 dB. A town with no `sea.bin` keeps the old surf, which has a time of its own.

### What flies

`Craft` in `live.js` is one instrument with five voices: propeller, rotor, drone, fighter, and the big fans of an airliner. Each is a push of air for every blade that passes, at the rate its real blades pass (90 a second for the propeller, 20 for the rotor, up to 400 for the drone), with roar, hiss and whine laid over by how hard it works. `Horn` is the stall reed, or the shaker of a bigger aircraft. The wind and the tyres are the car's instruments under cues of their own. All of it goes through the **Cars** channel. From its own cockpit an aircraft is 6 dB down with the top off; from outside its note bends as it comes and goes. **Nobody has listened to it either**, and the jets are far quieter than life.

### Climbing

Soles are heard as steps on whatever they are put on, a wall or a car as well as the ground, and a landing makes the landing sound by how fast it was. `Climber.onTouch` (`town/climb.ts`) tells of every touch, with where, how hard and what it was, so these only need sounds and a line in `person.ts`:

- a palm slapping down on stone, wood and metal, and fingers taking an edge;
- a sole scraping up a wall, longer than a step's scuff;
- a body sliding over a bonnet, and the panel giving and springing back under a knee or a foot;
- leaves and twigs, for hands, legs and all of somebody going over a hedge;
- a fence rattling, wire and wood;
- a shoulder and back on the ground in a roll;
- breath: effort in a pull, and air let out on a hard landing.

### Choices worth knowing

- **Rain on roofs, awnings and windows has its own channel, "Rain overhead".** Going indoors shuts out the weather channel, and these are what you should then hear.
- **A cue can be told how loud a live sound really is** (`to: "told"`). Without it an idling car counted as loud as one flat out and pushed the birds aside.
- **The loudness window opens at 66 dB, not 75, and the master is at -9, not -4.** Quiet streets come up 4 dB and a lone loud thing comes down 5; cars a further 3. Steps are set 10 dB louder than first guessed from life, or a walk is lost.
- **A cue may have 128 layers, not 8.** A step picks from 78, by shoe, floor and speed.
- **Trees and furniture do not block sound,** because the lab's rays do not see them. Rooms are given a little extra softness for the furniture.

### Held against the real thing

| Sound | Real | Ours |
| --- | --- | --- |
| Tyres at 50, 70 and 90 km/h, octaves 63 Hz to 4 kHz | The EU's method for road noise (Directive (EU) 2021/1226, table F-1, light vehicles) | every octave within 6.5 dB, and it rises with speed at each octave's own rate |
| Engine at 2,200 rpm, a third of full throttle | The same table's propulsion figures | within 7.5 dB |
| Wet road against dry, 50 km/h | 8 to 15 dB(A) more, above 1 kHz (TRL report LR601, seen only as an extract) | 7 dB(A) more, above 1 kHz |
| Surf | Level from 100 to 1,600 Hz, then -5 to -6 dB an octave above 2 kHz (follow-up to Bolin and Åbom 2010, extract) | level within 6 dB from 125 to 1,000 Hz, then -4 and -8 |
| Leaves in wind | One smooth hump at 1 to 2 kHz (Institute of Acoustics paper on deciduous trees, extract) | hump at 1 to 2 kHz |
| Steps | Most below 500 Hz, with some of everything (Ekimov and Sabatier, summaries) | the same on wood, metal and grass; on hard ground as much again at 1 to 2 kHz |

**Guesses, with no source found:** the spectrum of rain on each thing, how much louder heavy rain is than light (about 9 dB), how gusts turn into loudness, how busy the town is and how much birds sing by the hour, how far sound soaks into each material (round textbook figures), and everything about cloth.

### What was measured

29 December 2026, the same Mac as above.

| | |
| --- | --- |
| Main thread, all sound, live page | 0.4 ms a frame standing, 0.6 walking in heavy rain, 0.6 driving; 95% of frames under 1.0; worst 1.4 |
| Voices | 23 at most, 19 with the head filter (limits 48 and 24) |
| Rays | 26 to 30 a frame, up to 55 in the frame after a jump |
| Audio thread, each lasting sound | 2 to 24 µs for each 2,667 µs of sound, in Node |
| Comes round again | nothing over 45 s: the likeness of any lasting sound to itself later is under 0.2 (1 is a loop) |
| Clicks | none at the start or end of a sound, or when a control jumps |
| Dropouts in 20 s live | none |
| 40 s on foot | -27.8 LUFS, true peak -12.5 dB, range 18 LU |
| 40 s in the car | -19.8 LUFS, true peak -4.2 dB, range 6 LU (the mix aims for -24: the car is 4 over) |
| Walking in from heavy rain | 15 dB(A) quieter, and the top goes first |

### What only ears can settle

- Whether the engine is a car or a drone, and whether the birds are birds. Both are the likeliest to sound made-up.
- How much louder heavy rain and the car should be than a quiet street: about 15 to 20 dB now.
- Whether steps and cloth are too loud for life or right for a game.
- Whether the driver should hear the car from outside, as now, since the camera is outside, or through the "In a car" snapshot, which nothing turns on yet.
- Rain and wind sit inside the head on headphones.
