# The police's looks, and what each needs to be taken elsewhere

Everything the force is known by is in `src/police/force.ts`: its name, the word on its cars and backs, its five colours and the
colours of its lamps. Change it there and the cars, uniforms, badge and lettering follow. The badge itself is drawn twice, painted
(`badge()` in `letters.ts`) and raised (`badge()` in `gear.ts`). Any letter from A to Z and any figure can be used. The one other
place is `STUFF` in `src/arms/kit.ts`: what the rays take kit for when they meet it, which is only a rough colour.

| Look | Made in | Needs |
| --- | --- | --- |
| Patrol car, carrier, unmarked car | `cars.ts` (shapes), `police.wgsl.ts` and `letters.ts` (paint, lettering, screen), `patrol.ts` (the car as a thing in the street: lamps, cabin, wheel, beams) | the lab's car shapes (`town/car.ts`) and driving (`app/vehicles.ts`); two moving lights a car with its lamps on; its rows in the ray atlas |
| Motorbike | `motorbike.ts` (its shape in seven parts that move, near and far, and as the rays meet it), `motors.ts` (the thing in the street: levels, lamps, beams, sound, getting on with the one key), `police.wgsl.ts` (`motorPaint`, `tyre`, `roadWorn`: panel gaps, tread, sidewall lettering, dirt and wear are worked out where they are looked at) | the weapons' builder (`arms/kit.ts`); up to three moving lights with everything lit |
| How it goes | `machine.ts`, on the bicycle's two wheels in line (`town/cycle.ts`): six gears, engine speed, springs, a lean that must be steered into | something that says how high the ground is and what is in the way (`Terrain`) |
| Its rider | `riding.ts`: getting on and off, hands on the grips and feet on the pegs worked out each step, on the bicycle rider's solving (`town/ride.ts`) | the same bodies; the rider's uniform (`police-rider`) |
| Lamps | `force.ts` (`beamAt`, `headAt`), `Patrol.lampBeams` | one clock for every vehicle, so that more of them do not flash more often; a steady setting |
| Siren | `siren.ts` | the sound engine's two cues, `police.long` and `police.quick` |
| Uniforms | `roles.ts` (who wears what), `uniform.ts` (each garment), `tailor.ts` (measuring, cutting, sewing) | the bodies in `public/town` as they are, with their bones and weights; nothing else: no files of its own |
| Cloth and kit close to | `gear.wgsl.ts` | the place at rest of every point drawn, and `Material.more.z` from 45 to 65 |
| Baton, torch and stun gun in the hand | `held.ts` (shapes, how each is carried, drawn and used), `jolt.ts` (the stun gun's wires and arcs) | the weapons' hands (`arms/`); one moving light for the torch (`Arms.lamps`) |
| Handcuffing, two people | `cuffing.ts`: the cuffs, their links, and both people's arms worked out each step from where the other's wrists are | the riders' solving (`town/ride.ts`); call `step` before the two are stepped and `after` once both are |
| Officers standing about | `duty.ts`: where wrists go for thumbs at the belt, hands on a vest or on armour, and a word into the talking piece; what each role does of its own accord; which two ways each stands in the street | names in `Hold` (`town/stance.ts`), asked for with `stance.ask`; `town/crowd.ts` films them |
| Hands round a grip, the tank, a wrist, a cuff or the lead | said as `Held` and found by `town/reach.ts` with the grasps of `town/grips.ts`; `grip.ts` only sets fingers outright (the cuffed one's, a slack hand) | the shared hands |
| Kit: belt, pouches, holster, cuffs, stun gun, baton, spray, torch, radio, camera, badge, keys | `gear.ts`, one function a thing, each with a `fine` and a plain form | the builder of the weapons (`arms/kit.ts`); the holster holds the lab's own pistol. Stun gun, torch, baton and pistol are pieces of their own, so the belt gives up what is in the hand (`stowed()` in `held.ts`) |

A body is asked for by name: `body-f-police-jacket`, or `body-f-police-jacket-plain` with plain kit. What comes back has the clothes
sewn to the bones and, in `worn`, the kit again as stiff pieces (head, chest, belt, and three lengths of the front), each with the
bones it goes with. A crowd draws those whole and picks how fine by how near they are (`town/crowd.ts`): in full under 2.8 m, plain
to 4.5 m, then thinned by 1.5 mm to 9 m, by 6 mm to 18 m, and to about 4,000 triangles in all beyond. A uniform is cut when first asked for, about a second each.

Checks with no browser: `scripts/police.sh`. What it costs to draw: `scripts/police-cost.mjs`. How much room everything takes in the rays'
tables: `scripts/room.ts`, which puts the whole public town, every vehicle, boat and weapon, the crowd and the police in at once. The three
cars, the motorbike and eight officers take 255 of 3,784 rows of triangles and 57 of 889 rows of tree.

The clothes read their threads from the lab's table of cloths (`clothes/cloths.ts`: duty, drill, softshell, ballistic, serge); `threads` in `police/gear.wgsl.ts` draws them, and how deep they fold comes from the same rows. Leather has none.

The motorbike's head and tail lamps are lit whenever its engine runs or its blue lamps are going, and at night the head lamp lights the road. The
rays meet it in a plainer shape of 31,000 triangles; screws, lettering and tread are not in it.

The motorbike's sizes are in `MOTOR` (metres), so another body can be put on the same rider: the saddle, the grips, the pegs and
the stand are all a rider needs to know. For a dial, `motors.dial(person)` gives `kmh`, `revs`, `red`, `gear` and `lean`, all
worked out and not made up. The indicators blink by themselves when it turns below 13 m/s and go off once it is upright. `scripts/motor.ts` rides it with nobody watching and checks speed, braking, lean and hands.

The dial between its handlebars is live: `motorDash` in `police.wgsl.ts` draws speed, gear and a bar of revs from three numbers put in
the place of its glow (`motors.ts`). Its number plate is lettering of our own from `letters.ts`. The screen and the covers over the lamps are the
same glass as the cars' and need glass that can be seen through; the mirrors (`mirror`) are plain polished metal and need reflections that are traced.

`scripts/police-moves.ts` draws getting on and off, cuffing and the lead in the hand in grey with no graphics card (`SHEET=`, `NEAR=1`) and measures wrists, elbows and jumps; `scripts/police.sh` runs it. `scripts/police-look.mjs` takes the same moments in the lab, with the searchlight's shaft and the helicopter going past.

**Into a car with a cap on.** The cap stays on. Whoever is too tall for the opening bows lower while the head goes under the edge of the roof (`dip` in `app/wheel.ts`), and the door is pulled to by its inside. `scripts/police-car.ts` measures cap to roof for both bodies and all three cars, getting in, sitting and getting out, and draws it in grey (`SHEET=`).

**Sleeves and sides (`tailor.ts`).** The trunk goes in under the sleeve at the armhole, and the bones of a whole sheet of cloth are evened out over it, with whatever is worn on it sewn to the same places: skin beside an armpit is the arm's in one place and the ribs' a finger away, and cloth that followed it crumpled and tore as an arm reached forward. The male body is cut over a short sleeve that stands wide of the arm; the sleeve tapers past it. `berth` keeps arms off the side, `deep` says how much of that counts before and behind. `BodyHead.sleeve` says how much thicker the arm is at the elbow, so that the elbow keeps that much further off the side.

**Handcuffs** hang in an open case behind the right hip, a group of their own (`waist:cuffs`) that is not drawn while they are out (`cuffing.drawn`). They are best seen from the left of the one who wears them, a little behind, half a metre from the wrists, once the officer's hand has gone to the arm.

## The dog

One of the town's animals with measurements, coat and ears of its own; nothing goes after anybody. 

| File | What |
| --- | --- |
| `src/police/dog.ts` | `PATROL` (measurements), muscles and face over the common ones, dark sable coat, ears. Registered as the kind `patrol` in `town/animals/kinds.ts`; it never turns up by itself |
| `src/police/harness.ts` | Harness, collar, badge, buckles, handle and rings, laid on the skin by sums; fur lies flat under them. Words and colours come from `force.ts` |
| `src/police/leash.ts` | The lead, 1.15 m, kind `leash`, over the links of `town/animals/tack.ts`. `GRIP` says how it is held, and `leading.ts` puts the left hand on it (`end` is where the lead ends) |
| `src/police/dogs.ts` | `WorkingDog`: `heel(who)`, `sit`, `lie`, `stand`, `wait`, `clip(on)`, `bark(times)`, `jump(to, then)`, `free`, `step(dt, wind)`. At heel it sees its handler slow down and brakes harder than other animals (`Four.sharp`), so it stops beside the leg from a run |

On the card, close by with its lead, 2 ms at 1152 x 648 (spread -2 to 6). Triangles by distance: 74,300, 15,000, 4,600, 1,090 with 60,000 tufts (the town's dogs: 15,000 and 42,000); 4.5 MB; about 5 s to make, off the main thread. Lead: 4,648 to 1,472. Rays: 209 triangles in the animals' fixed block, so no more rows; the lead is not known to rays, like the town's leads.

`scripts/dog.ts` holds it to its sums (in `scripts/police.sh`), `scripts/animals.ts patrol` its feet and joints. Pictures without a card: `scripts/dog-draw.ts`, `scripts/dog-film.ts`.

Its head is `src/town/animals/shepherd.ts`, which the town's shepherd wears too (`pets.ts`): lumps, ears, eyes and mask in place of the common ones. `FORM` there holds the breed's published proportions (head 40% of the height, skull and muzzle half each, skull as wide as long, chest 45 to 48%, trunk 10 to 17% longer than high) and, marked as ours, how deep and wide the muzzle is; `scripts/dogform.ts` measures both heads against them without making a skin.

On the card (`animals.wgsl.ts`) parts 9 to 13 of `shape.ts` are webbing, metal and mouldings, the lettered panel, tape and thread; `Pet.banded` is how much a long hair goes from pale through light to dark. `app/animals.ts` `work(dog)` draws the lead of a `WorkingDog`.

`src/police/kennel.ts` gives the dog to whoever is played on foot (panel, under the police; `proto.kennel`): to heel, sit, down, stay, off the lead, into the carrier, bark. Who drives off, swims or takes something up lets go of the lead.

The carrier's back opens: `LID`, `RAISED`, `unlid` and `CarModel.lid` in `town/car.ts`, only for a tall car made bare and opening, along the lines already painted on it; `Car.lifted` is how far up it is. Behind the cage (`HOLD` in `cars.ts`) are a floor, mat, boxes over the wheels, a mesh wall and a bowl. An animal stands there through `Places.decks`. `scripts/lid.ts` checks it.

`scripts/dog-look.mjs` plays all of it in a browser (heel, walk, into the carrier, out and in again) and saves pictures.

## The helicopter

One more aircraft for `src/air` and `src/craft` to fly and draw (kind `police`); it looks for nobody.

| File | What |
| --- | --- |
| `src/police/flight.ts` | Weights, rotor, power and where it touches, for the flight model as it is (`air/heli.ts`). A middle of its class: 2,650 kg, two turbines of 430 kW, four blades 10.7 m across |
| `src/police/heli.ts` | Its shape: cabin with three crew, desk and camera table, turbines, rotor head, ringed tail fan, skids, wire cutters, loudspeaker, aerials, the camera ball and the searchlight on their own joints |
| `src/police/heli.wgsl.ts` | Its colours, word, name, badge and doors, called for kind 6 in `gpu/craft.wgsl.ts`. Its registration is in `WORDS` (`letters.ts`) |
| `src/police/airunit.ts` | `AirUnit`: turns lamp and camera to `target` at 70 degrees a second, keeps them there as it leans, and lights the lamps by the force's one clock (steady for whoever asked for that) |

Needs: the builder of the aircraft (`craft/build.ts`, `craft/models.ts`), one moving light that reaches 700 m (`DynamicLight.reach`), letters and badge of `letters.ts`.
`scripts/flight.mjs police`, `scripts/freedom.mjs police` and `scripts/skin.mjs police` hold it to its class with no browser; `scripts/heli-look.mjs` takes its pictures.
104,000 triangles close by, 30,500 from 9 m past its own length, 20,800 from 30 m, 17,200 from 90 m, 47,100 for the rays: welded and thinned as it is loaded, no part moved further than the eye can tell there (`craft/thin.ts`, checked by `scripts/far.ts`). Every other aircraft is still drawn whole at any distance; add its kind to `FAR` there.
What they would come to (whole, rays, then from 9, 30 and 90 m, in thousands): helicopter 55, 26, 19, 14, 9; light aircraft 58, 28, 20, 14, 9; jet 237, 65, 40, 33, 17; airliner 154, 100, 84, 60, 40; freighter 79, 48, 35, 26, 16. Their crews' clothes and their wings move more than the check allows, so look at each first. The drone has too few to gain.
The searchlight goes by makers' sheets for a 1600 W lamp: 30 million candela at 4 degrees across, opened to 20. It keeps its pool about 22 m across, whatever the height. Its shaft in haze is worked out for itself (`searched` in `gpu/extras.wgsl.ts`). On the card, close by, 1 ms by day at 1152 x 648; by night with the searchlight on, between nothing and 5 ms (the runs disagree). Thinned, it saves triangles; no saving in time shows above what the runs differ by.
`scripts/where.mjs` times one view with one thing left out at a time (VIEW=street, air or night).
A beam narrower than about 11 degrees either side has an edge in proportion to it (`beamEdge` in `gpu/light.wgsl.ts`); with the common edge its middle would be all but dark. The lamp hangs at the left, so toward the right it stays low enough to shine under the belly.
