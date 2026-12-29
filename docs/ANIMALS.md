# Animals

Dogs, cats and birds for the town. There are no recorded clips. Each animal has a skeleton, and every frame it works out how to
stand, walk, turn, sit, fly or land from what it has been asked to do and what is under its feet.

There are three layers, and each only talks to the one below it.

| Layer | File | What it does |
| --- | --- | --- |
| Lives | `src/town/animals/lives.ts` | Decides what to do next. Can be taken away and replaced. |
| **The interface** | `src/town/animals/body.ts` | `Animal`: go there, look at that, sit, take off. **This is what game code uses.** |
| Movement | `four.ts` (four legs), `bird.ts` | Gaits, feet, spine, head, wings. Nobody outside needs it. |

`menagerie.ts` keeps them all: who lives where, who is near enough to run, and how to add one of your own.

## Driving one

```ts
const dog = menagerie.add("terrier", 0, [x, y, z]);   // kind, coat, where. It does nothing until told.
dog.go([x + 8, y, z], "trot");                         // it finds its own way round things
dog.look([px, py + 1.6, pz]);                          // the head follows, as far as a neck goes
dog.feel("happy");                                     // tail, ears, eyes and carriage say so

// once a frame
for (const e of dog.heard()) {
  if (e.what === "arrived") dog.do("sit");
  if (e.what === "startled") dog.do("bark");
}
```

To take over one that is already about: `menagerie.take(animal)`. To hand it back: `menagerie.free(animal)`.
`menagerie.nearest(x, y, z, r, "cat")` finds one. `menagerie.feed([x, y, z])` drops food, which gulls and pigeons come for.

### What it can be told

| Call | Meaning |
| --- | --- |
| `go(to, pace, near)` | Go there. `pace` is `"stroll"`, `"trot"`, `"run"` or metres a second. It stops `near` metres short. |
| `heel(who, side, back)` | Keep beside somebody who moves. `null` to stop. |
| `stop()` | Stop where it is. |
| `look(at)` | Look at a place. `null`: back to whatever catches its eye. |
| `hear(at, loud)` | Something made a noise there. It looks, if it minds. `loud` 0 to 1. |
| `facing(yaw)` | Turn to face that way, where it stands. |
| `feel(what, how)` | `calm happy curious wary afraid playful sleepy cross`, and how much, 0 to 1. It lasts until another. |
| `touched(at)` | Somebody's hand or leg is against it there. It leans that way. |
| `do(what, { long, at })` | Do something, for `long` seconds, at a place if it is done to something. |
| `leap(to)` | Jump: on to a wall, or down again. Four legs only. |
| `perch(to, yaw, edge)` | Fly there and settle. `edge` means a rail, a post or the edge of a roof. Birds only. |
| `takeOff(to, hurry)` | Into the air. `hurry` 1 is in alarm. Birds only. |
| `steer([x, y, z])` | In the air: fly this way, in metres a second. For flocks. `null` ends it. Birds only. |

**Things that last until the next one.** Dogs and cats: `stand alert sit lie sleep bow beg stalk crouch cower puff loaf`.
`puff` is a cat arched, with its fur up.
Birds: `stand alert rest sleep dry` (`dry` is wings held out).

**Things that end by themselves.** Dogs and cats: `sniff eat drink bark meow growl whine hiss pant groom scratch shake yawn paw stretch
roll tilt knead rub petted blink`. (`roll` starts lying down; `tilt` is the head to one side.)
Birds: `peck preen call sing shake stretch flap threat paddle`. A gull told to `call` for 2 seconds or more gives the whole long call, head down and then thrown back.

### What it tells back

`feels` and `nature` (`bold lively warm keen tempo`: it is born with them and they do not change), `x y z yaw speed`, `on` (`"ground"`, `"air"`, `"water"`), `busy` (what it is doing, or `null`), `stuck`, `wet`, `tall`, `wide`, `kin`.

`heard()` gives what has happened since it was last asked, and forgets it. Each has `what`, `at` and `hard` (0 to 1):
`step` (with the `foot` and what it trod on), `landed`, `leapt`, `took off`, `wings`, `called` (with the `call`), `shook`, `startled`, `splash`, `arrived`, `done`, `clap` (wings meeting over the back),
`went round` (a bird gave up a landing; `call` says why: `badly placed`, `missed` or `taken`).

If a life is still attached it reads `heard()` itself, so use `menagerie.onHappening` to listen to those.

### What it does whatever it is told

It gets out of the way of cars. It goes round walls, furniture and people. Where the ground ends it hops down if it can (a dog about a metre, a cat two), and else stays on the edge. It gets wet in the rain and dries under cover.
A flying bird turns its face to the wind to land.

## Coming down and going up

`perch` and `takeOff` are all that game code needs. What follows is how a bird does them. Speed and height come from the lift and drag of its wings (`flight.ts`), not from a drawn path,
and the figures there come from studies of real birds, named at the top of that file.

**Coming down.** It joins a shallow line into the wind, turning on to it if it has to, and watches the spot. Near the end it slows: body up, tail spread, wings wide, legs out.
On to a rail or an edge it comes in low and swoops up. Its feet touch, it runs or hops off what speed is left, and only then do the wings fold.
If the spot is taken, somebody comes close, or the line is bad, it climbs away and tries again. After a few tries it gives that spot up. Listen for `landed` and `went round`.

**Going up.** It crouches, opens its wings and leaps, and the first beats are deep and fast. A pigeon goes up steeply and claps, a gull runs first, a duck springs off water, and a swan runs along it.
`takeOff(to, 1)` is in alarm: less waiting, more climb.

**A bang.** `menagerie.bang(at, far)`, which a shot in the town calls, puts up the birds near it one after another within about a second. (`fearless` on a bird is a different thing: it lets it land right beside people, for food.)

`Animals.onSpray` is called with a place and an amount when one meets water, so that the host can throw drops.

### People and animals

| Call | Meaning |
| --- | --- |
| `menagerie.greet(person)` | Pets the nearest dog or cat within 1.75 m. If there is none, calls those within 24 m. Says `"petted"`, `"called"` or `null`. |
| `menagerie.throwBall(from, velocity)` | A dog with any go in it fetches the ball and brings it back. One ball at a time. |
| `menagerie.free(dog, owner)` | Its life again, on a lead beside `owner` (a `Mover`). |
| `menagerie.noise(at, loud)` | Everything near hears it, and looks if it minds. |
| `menagerie.bang(at, far)` | A shot or the like, frightening for `far` metres. Birds go up, dogs and cats run or cower. |

The player has these on one key, Y: a tap pets or calls, holding it throws the ball. On a controller, Y beside an animal pets it, unless there is something to get on.

An animal does as it likes about being called. A warm one comes, a wary one looks, and a cat may only blink.

### How often each is moved

One that is large in the picture is moved every frame; a smaller one every second or third, and drawn on its way between. One that is out of sight (behind you, or behind the houses) and not near is moved seldom, and its time goes at a third of the pace or less, so it neither stops nor jumps when it is seen again. An animal that a game made or took over (`add`, `take`) always lives at full pace; so do dogs with an owner, those near a moving car, and all of them while a ball is about.

### Moods, and what is never still

`heart.ts` says what each mood does to the tail, ears, neck, eyelids, pupils and hackles, apart for dogs and cats. Everything else follows from that and from
the animal's own nature and pace: breathing, weight moving from foot to foot, the tail trailing behind the hips, loose skin a moment late, eyes that go first and a head that follows.
Unless `look` says otherwise, it chooses for itself what to watch.

## Prints and sounds

`src/app/paws.ts` treads each foot once as it lands into the shared `v.tracks.tread`, and lifts it when it leaves, for animals within 40 m.
`src/audio/town/animals.ts` turns what animals do into sounds. Game code does neither: it is enough that the animal does the thing.

## Where they are

`places.ts` tells them about the town: the floor, walls, water, wind, who is about, and where there is to sit. Seats on furniture and trees
come from the shape of each thing. Roof edges and low walls are found by looking, a few rays a frame, near the player.
A test, or another world, can give its own by writing a `Country` (in `body.ts`) and a `Haunts` (in `lives.ts`).

Each 48 m square has its own animals, picked from its number, the seed and the hour: the same start gives the same animals.
Wherever the player starts, or is put down, there is a dog, a cat and a few pigeons in front of them. Fewer dogs are out at night, and more cats at dusk. Starlings gather before dark.
By the sea there are gulls, and small waders that run up and down in front of the waves.

## Adding a kind

Four legs: an entry in `pets.ts` with its measures, coats and temper. Birds: an entry in `flock.ts` with its measures, plumage, weight and habits.
The wing beat comes from the weight and the wing. Then run the checks.

## Checks

None of these needs a browser. Each has its command at the top of the file.

- `scripts/animals.ts`: feet that hold still, joints, jumps, landings, the same seed twice.
- `scripts/animals-lives.ts`: getting where it was sent, walls, cars, flocks, a shot, each kind's day.
- `scripts/animals-flights.ts [kinds]`: every kind down and up again: speed and sink at touch, feet, jumps in place, speed or wing, when the wings shut.
- `scripts/animals-play.ts`: petting, calling, and a ball thrown and brought back.
- `scripts/animals-town.ts [seconds] [x,z] [hour] [rain]`: a day in the sample town, and what it costs. Then somebody walks about looking round, and it says how far anything jumped as it came into view.
- `scripts/animals-cost.mjs`: what they cost a frame in the page, on the card and off it. Only on a quiet machine.

## Not made

The arm of whoever is petting. Leads cast no shadow. A dog that waits outside wears its collar but is not tied to anything.
