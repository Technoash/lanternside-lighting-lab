# Map changes the generator should take over

The lab draws towns that a world generator built. Ray-traced light is stricter than shadow maps, so some of what came out
of the generator had to be repaired on the way in. This lists every repair: what looked wrong, what was changed, and the
rule that would make the repair unnecessary. It is written for whoever works on the building kits and the terrain code.

**The generator's own files were never edited.** Every change is made to the packed copy the lab loads, or while it is
drawn. A town exported again without these rules needs the same repairs again.

| Where a change is made | What it covers |
| --- | --- |
| `scripts/settle-town.mjs`, on the packed tiles | Sections 1 and 2 |
| The town exporter (kept out of this repository) | Sections 3 and 4 |
| `src/town/materials.ts` and the shaders, while drawing | Sections 5 to 8 |
| `src/town/surfaces.ts`, from the names of the materials | Section 9 |
| `src/engine/gpu/grass.wgsl.ts`, while drawing | Section 10 |
| `src/town/leaves.ts`, as a tile is unpacked | Section 11 |
| `scripts/seabed.mjs`, from the packed tiles, and the sea's shaders | Section 12 |
| `src/town/country.ts` and `src/town/wayside.ts`, as the far land is loaded | Section 13 |
| `src/town/hems.ts`, as a tile is unpacked | Section 15 |

Counts are for two towns: the sample in this repository, and the V2 town.

## 1. Two surfaces in one place

**Seen:** panels, signs, trims and floors that flickered as the camera moved.

**Why:** both surfaces are at the same depth, so rounding decides which one shows.

**Changed:** where two parallel faces overlap within 7.2 mm, the one meant to be in front is moved until it stands 9 mm clear.
Everything joined to it moves with it, so nothing tears. The front one is whichever already is, by more than 2.2 mm;
otherwise the smaller.

| | Sample | V2 |
| --- | --- | --- |
| Overlapping pairs before | 44,616 | 16,666 |
| Left after | 9,039 | 5,137 |

The rest is still there after three rounds: moving one part clear of a neighbour can bring it level with another. That is why this
belongs in the kits, not in a repair.

**Rule for the kits**
- A part laid on another stands at least **10 mm** proud of it: signs, trims, sills, skirting, panelling, road paint, rugs.
- Do not draw a face that another part covers. Cut the hole or leave the face out.
- Where two modules meet, one of them owns the shared wall. Two back to back is fine; two in the same place is not.
- Test it in the build: fail on parallel faces that overlap by more than 0.01 m² within 5 mm.

## 2. Floors and ceilings that stop short of a wall

**Seen:** thin bright lines of daylight round the edges of rooms, clearest in the pub.

**Changed:** where a floor or ceiling ends between 0.12 m and 1.7 m short of a wall, a strip carries it on to the wall and 3 cm past
its face. 1,564 strips were added in all.

**Rule for the kits**
- Floors and ceilings run **under and over** the walls, to at least the middle of their thickness.
- A room is closed. Test it: from the middle of each room, rays in all directions must meet something, apart from through its windows and doors.

## 3. Ground beneath the town

**Seen:** terrain poking through roads and pavements.

**Changed:** the terrain is held at least 12 cm below the lowest built surface within 3 m, and squares that are wholly paved are left out.

**Rule for the terrain:** cut the ground out under what is built, or lower it by the same amount, before it is written.

## 4. Sand coloured as grass

**Seen:** a near-white band along the top of the beach.

**Why:** colour is worked out for each corner from its height. A square drawn as sand could have its upper corners coloured for
grass, and that pale tint is meant to be multiplied by a green texture, not a sand one.

**Changed:** sand keeps sand's colour at every corner, and the packed tiles were corrected to match.

**Rule for the terrain:** pick a square's material first, then colour all its corners for that material. Two materials that meet share a
position, never a colour.

## 5. The shoreline

**Seen:** lawn running straight into the sea with a saw-toothed edge, and dark, straight-edged shapes under the water where one
ground material met another.

**Changed while drawing**, for a town whose sea lies at a height of nought (`shore: true` in `src/app/worlds.ts`):
- grass turns to sand between about 1.15 m and 0.8 m above the sea, along a wandering line, and no blades grow below 1 m;
- ground is darker and shinier below about 0.3 m, where waves reach;
- under water, any level ground is drawn as silt once it is some 0.4 m deep.

**Rule for the terrain:** no lawn, paving or garden lower than **1.2 m** above the sea unless a wall holds it. Between land and water put a
beach, a bank or a quay. The seabed is one material.

## 6. Walls seen from behind

**Seen:** light through walls, and missing walls, wherever only one side of a wall had been built.

**Changed:** brick, plaster, concrete and slabs are drawn and traced from both sides.

**Rule for the kits:** give each wall both faces and its real thickness. Then one-sided drawing can come back, which is cheaper.

## 7. Kerbs, pavements and parking

**Seen:** no walkers or parked cars on some streets, because the lab looked for a kerb as a sharp step and these slope.

**Changed:** nothing in the map. The lab now finds the gutter as the lowest point across the street. Of the places it tried, it can use
666 of 726 for walking and 66 of 247 for parking in the sample; 465 of 486 and 23 of 155 in V2.

**Rule for the generator:** write out what it already knows, and let the game read it:
- the middle line of each pavement, with its clear width;
- each parking bay, with its heading;
- each doorway, bench, table and bus stop, so people do not appear on top of them.

## 8. Things added on top

None of this is in the map. The shaders and `src/town` add it, and a generator could own it later.

- **Wear:** cracks, patches, stains, damp and faded paint, from where a point is in the world. It needs to know what a surface is, so keep materials
  named for what they are (`asphalt`, `paving`, `brick`, `plaster`).
- **Shop names and street plates:** shop names are partly made up, and are placed on blank sign boards. Give each board an owner's name and
  each plate its street in the export.
- **Hedges:** drawn as leaves on the generator's plain shapes. Keep those shapes simple and closed. Trees are section 11.
- **Lawns:** blades grow wherever the material is grass and the ground is flatter than about 50 degrees. Do not use grass as a spare material.
- **Puddles:** lie on level ground, from a pattern and not from the real dips. Real falls toward drains would be better.
- **Rain cover:** worked out by looking straight down, so an awning or roof keeps rain off with nothing to mark up.

## 9. What the ground is made of

**Seen:** nothing yet. The lab could not tell a footstep on grass from one on stone, or a tyre on sand from one on tarmac.

**Why:** the drawn surfaces are named, but the shape people and cars stand on was one unnamed lump.

**Changed:** nothing in the map. The lab works it out from the name of the material drawn there (`src/town/surfaces.ts`), with the game's own lists:
one for feet, one for tyres. Footsteps, tyre grip and noise, dust, wear, grass and wetness should all read that one answer.

**Rule for the generator**
- Every triangle anyone can stand on, drive on or hit says what it is made of, **in the collision shape as well as the drawn one**. The two agree.
- The name ends in the stuff itself: `kerb_stone`, `ground_grass`, `roof_slate`. A name that only says where it is (`land`, `solid`, `default`) is an error.
- One material a triangle. Where grass meets paving, the edge runs along triangle edges.
- Painted lines, rugs, mats, manhole covers and gratings have a surface of their own, though they are thin.
- Props and furniture say it too: a bench is wood, a bin is metal.
- Inside a building, floors say wood, carpet, tile or concrete, and walls and ceilings plaster, brick or glass. Echoes need it as much as feet do.
- Test it in the build: list every collision material with its area, and fail on any name the lists do not know.

**In V2 today** the ground called `land` names no material. The lab takes it for grass.

## 10. How a lawn is kept

**Seen:** every lawn the same, from a front garden to a clifftop, because all of it is one material called `grass`.

**Changed:** nothing in the map. The lab guesses (`growth` in `src/engine/gpu/grass.wgsl.ts`): `land` is left wild; `grass` is mown, except on banks
steeper than about 20 degrees and in odd corners picked by a slow pattern. Grass stands longer along the foot of anything upright, which is
found by drawing the walls and props into the lawn's own map. Clover, coarse grass, dry patches and daisies are patterns.

**Rule for the generator**
- Say how each lawn is kept, on the lawn itself: `mown`, `verge`, `rough` or `meadow`. A garden, a park and a cliff are not one material.
- Say whose it is, so that a neat garden can lie next to a neglected one, with the change on the boundary and not across the middle.
- Mark where people cut across, and goalmouths and gateways: grass is thin there and nothing in the map says so.
- What lies under a lawn stops at its edge. Paving carried on beneath the grass, a few centimetres down, was taken for paving on top of it, and the
  strip had no blades. The lab now ignores anything more than 2 cm lower than the lawn.

## 11. Crowns of trees

**Seen:** trees, firs, bushes and planters like green stones: a clean blocky outline, nothing to see through, and black against the sun.

**Why:** a crown is a few closed lumps of about twenty triangles. The sample town lays loose sprigs over them; the V2 town mostly has none.

**Changed:** nothing in the map. As a tile is unpacked, every closed lump of `furniture.foliage` is covered in cards of leaves, unless the map's own sprigs
already cover it, and the lump itself is drawn in to a small dark heart. Trees seen from far off get fewer, bigger cards. What the rays meet is every fifth
card, bigger and with fewer holes, which gives the same shade for less time. Clipped hedges, palms and bare trunks are left alone.

**Rule for the generator**
- Say what a plant is: `broadleaf`, `fir`, `bush`, `hedge`, `palm`, `flowers`. The lab guesses a fir from a lump with a broad foot and a point.
- Say what colour its leaves are, on the lump. Many lumps are white or a stock green, and the lab takes the colour from the nearest sprigs.
- More and smaller lobes: fifteen to thirty to a street tree, of different sizes, with sky between them. Leaves cannot make a gap in a lump two metres wide.
- Branches that reach into every lobe. Now that a crown can be seen into, boughs that stop short and lobes that hang on nothing show.
- Keep every lobe closed and apart from its neighbours: they are told apart by the corners they share.
- Sprigs of the map's own are cards of four corners, two triangles one after the other, with the picture square on the card.
- Spiky plants in planters are single flat triangles, seen from one side only. Give them a back, and more than one blade.

## 12. The sea and its bed

**Seen:** a flat sheet for a sea, with a flickering edge from the air.

**Changed:** the flat sheet at a height of nought is not drawn. Waves are, over a bed read from the ground tiles by `scripts/seabed.mjs`, which writes
`sea.bin` beside them: how high the ground is every 4 m, how late the swell arrives, and how open each place is to it. Waves slow, steepen, turn toward
the beach and break by that depth, so the shape of the bed decides what the sea looks like.

**Run `node scripts/seabed.mjs <folder>` again whenever a coast changes.** Without a `sea.bin` a town has no waves.

**Faults of the map that now show**
- A step of about 0.4 m across the beach where `sand` meets `land`. A wave runs up to it and stops along a straight line.
- A strip under the pier that dips below the beach on either side of it.
- The ground turns up in a bank along the end of the map, to meet land beyond, also where there is only sea: a green wall out in the water. The last 10 m are now pushed
  down to the bed as a tile is unpacked (`drowned` in `src/town/tile.worker.ts`), but `sea.bin` still has the bank in it. A new map should let its bed run on level.
- Saw-toothed edges between sand and grass, and a dip behind the top of the beach where water would stand.

- The ground curls up where the map was cut: a bank 3 m high stood in the sea along its last 10 m, and showed in the waves as green patches.
- Lawn ran down the beach into the waves.

`node scripts/settle-shore.mjs <folder>` puts the last two right in the sample town's tiles: the rim is laid on the bed, and low lawn by the open sea
becomes the sand beside it.

**Rule for the terrain**
- The bed carries on under the sea as real ground, out to at least **8 m** deep or 300 m from land, in one piece with the beach. No step taller than 5 cm.
- A beach falls about 1 in 20 to 1 in 40 through the waterline. Steeper and waves only slap; flatter and they die far out.
- A bar or a trough gives a second line of breakers. Sheltered water needs a headland or a wall, not a lower sea.
- Sea walls, piles and rocks go down to the bed.
- Say which water is sea and which is a pond, on the material. The lab tells them apart by height alone.

## 13. The map from above

**Seen:** from an aircraft the town stood on a bare green sheet with a stepped rim, holes where tiles were not loaded, sand and grass meeting in squares of
forty to eighty metres, roads that ended in the air, a strip of nothing between the tiles and the far land, and a beach on a hilltop.

**Why:** the far land was made to be seen from a street. In the sample its rim is sunk thirty metres under the sea so that no edge shows; in V2 it stops at a
box. Each square of it is all sand or all grass.

**Changed:** nothing in the map. As the far land is loaded its heights are read into a sheet and carried on to forty kilometres, with hills and a coast; a
sunk rim is lifted to meet that; roads are carried on from where they stop; villages are set down and joined by lanes. Fields, hedges and woods are painted
from where a place is, and near an aircraft hedges, trees and houses stand up on the paint. Sand is blurred over the squares and broken up at its edge.

**Rule for the generator**
- Say which land is the map's own and which is only there to hide an edge. Better, send none of the second.
- Far land goes under the tiles' edge by a metre or two. Never leave a gap, and never let the tiles' own rim stand up out of the sea: in the sample it does, as a thin line along the south.
- Give the ground a share of sand, 0 to 1, at each corner instead of a kind for each square, and squares of no more than twenty metres along a shore.
- Sand belongs to the shore. Above twenty-five metres the lab draws it as grass.
- Send the coast as a line, and which side the sea is on. The lab works it out from the way the waves run.
- Roads that leave the map: send each as a line with a width, and the way it is going at the end. Lay it on the land, not on a bank of its own.
- If V3 has real countryside, send fields as outlines with a crop, hedges and lanes as lines, woods as outlines, villages as points with a size. The lab can then draw those in place of its own.
- Loose houses past the town have no garden, drive or road. From the air they look spilt. Put them along lanes.
- Flat roofs are most of what is seen. They want edges, plant, hatches, stains and rooflights; the plain slab colour is the dullest thing in the picture.
- Every lamp in the lamp list is a point of light to an aircraft twenty kilometres off. Keep the list whole, lit signs and masts included; mark red ones on tall things.
- A coarse copy of each tile, about a twentieth of its triangles in one mesh, would let a much bigger town be seen whole. Up to seventy-two tiles are held at once now, which is all of either town and will not be all of V3.

## 14. Somewhere to land

**Seen:** aircraft with nowhere to go. No road in the town is both straight and wide enough for a plane: wires, trees, lamp posts and bends come first.

**Changed:** nothing in the map. Until it has an airfield, code lays one on a low flat island in the bay (`src/craft/field.ts`), south of the town. It is drawn, lit and traced, but nobody can walk on it, and the map's own files know nothing of it. Take it out when the real one comes.

**What the game's map needs**

| | Size | Why |
|---|---|---|
| Runway | 1,800 m by 45 m, flat to 1 in 100, asphalt, with 60 m of level ground past each end | The freighter uses 1,420 m to leave the ground and 1,700 m to clear a house. 600 m by 20 m is enough if only the light plane flies |
| Clear way in, both ends | nothing above a slope of 1 in 50, starting 60 m past the end, 150 m wide there and spreading 15% each side, for 3 km | They come down 3 degrees, 1 in 19. The rest is room for getting it wrong |
| Either side of the runway | 75 m of short grass with nothing standing in it | Wingtips, and running off |
| Taxiway | 20 m wide, its middle 60 m or more from the runway's | The freighter spans 48 m |
| Apron | 420 m by 160 m, concrete; stands of 15, 45 and 60 m | Six aircraft, and room to turn |
| Buildings | two hangars with doors 45 m by 12 m, a hall, a tower 25 m tall that sees both ends | |
| Helipads | flat, 16 m across, with a clear way in from two sides: the airfield, the hospital's roof, the pier, a park | The rotor is 10 m across, the whole of it 12 m |

- Lay the runway along the usual wind, and so that neither end points at the tall buildings. Out over the sea is best.
- Name the surfaces: `runway`, `taxiway`, `apron`, `helipad`. Say where the runway starts, which way it runs and how long it is as data, not only as triangles: lights, paint, the glide path and where a plane starts all come from it.
- Wires, masts, cranes and chimneys within 3 km as data too, with their heights. Something thin cannot be seen in time from the air; anything over 45 m wants a red lamp.
- Everything that can be hit must be solid to the whole of its height: roofs, water tanks, the far hills. Today the far hills are only drawn, and flying lays its own mesh over them to hit.
- Ground is seen from 500 m up and at 200 m a second. Streets must stay loaded, or have a stand-in that matches in colour, for 3 km around and not only near the eye.

## 15. Things to climb

People get up, over and down whatever is drawn, by its real shape: how high, how deep, how the edge runs, what is behind it and what is over it. Nothing has to be marked. `CLIMB.highest` in `src/town/moves.ts` is the one setting: 3.0 m, which is what a fit person reaches with a run and a foot on the wall. A game that wants less climbed sets it lower.

| What | Sizes that work | Why |
|---|---|---|
| A top to stand on | 0.25 m deep or more, flat to 13 cm across that, with 2 m clear over it | Less than that is gone over, not stood on |
| A top to go over | up to 0.95 m deep, with level ground behind it no more than 5.5 m down | Astride it, then down the far side |
| Reached without a run | up to about 2.2 m for a shorter person and 2.4 m for a taller one | Standing, or a jump from standing |
| Width | 0.25 m to either side of the hands | Narrower is a post, and is walked round |
| Room in front | 1.5 m for a walk, 4 m for a run | The run is what reaches a high wall |

- An edge that should not be climbed needs to be higher than the setting, or have something over it. A wall 2.8 to 3.2 m high looks like it might go and might not: make it clearly one or the other.
- Close the tops of walls, fences, bins and planters. A thing with sides and no top has nothing to hold.
- Where somebody can get up, they can get anywhere that leads to: flat roofs need a parapet, a way down, and real ground on all of it.
- Glass is never held or stood on, so it needs a material of its own, on cars as well as buildings.
- Leaves must be named as leaves. A hedge less than 0.95 m deep does not bear anybody; a deeper one does, and sinks 7 cm.
- Triangles that are drawn and those that are walked on have to agree to a few centimetres, or feet stand in the air. Slopes behind a hedge or a bank are where they part most.
- Nothing thin across a landing: a wire or a bracket 30 cm over the ground behind a fence is what somebody comes down on.

## 16. Edges of the ground with nothing under them

**Seen:** thin bright lines along paving, grass and kerbs, clearest from low down: the sky, seen through the ground.

**Why:** where one piece of ground stops a centimetre or two above the next, the map often has no face between the two, and the terrain
beneath was cut out (section 3). A low look goes in under the edge, meets nothing, and comes out at the sky. Light gets in the same way.
In other places two pieces that should meet stop a few millimetres short of each other.

**Changed:** nothing in the map. As a tile is unpacked, each edge of level ground that no other piece shares is looked at. Where the ground beside it is lower,
no face closes the step, and a look in under it meets nothing, a face is hung from the edge to 2 cm below the lower ground. Over a crack it carries on
as a tongue beneath the far side. Along the sides of a tile, where the neighbour is not known, there is always a short one. It starts 3 mm in under the edge and hangs back 7 mm at its foot, so that it
never lies in one plane with a kerb. A bank of more than 5 cm that is open for 25 cm in under it gets a face as well, even where the lower ground runs on
beneath it: that showed as a dark hole at the ends of low banks. Earth (grass, soil, gravel, sand) is closed up to 80 cm high; paving, concrete and slabs up to 40 cm, for higher
they may be a deck with room underneath. Where earth is cut away wider than a crack, over nothing at all, and ground begins again within 55 cm,
the tongue reaches across, but only if it lies under that ground or over nothing all along. A bank of more than 5 cm between turf and bare ground is made of the bare ground.
`scripts/hems.ts` counts the looks that meet nothing, before and after.

| Sample town | Before | After |
| --- | --- | --- |
| Looks in under a step that meet nothing, of 951,525 | 35,296 | 256 |
| Looks straight down into a crack that meet nothing | 4,676 | 264 |
| Banks open for 25 cm in under them, of 117,133 | 26,615 | 753 |
| Triangles in all tiles | 2,342,836 | 2,406,144 (3% more) |

**Rule for the kits and the terrain**
- Ground is one closed surface. Two pieces at one height share their corners; two at different heights have a face between them, however small the step.
- Cut the terrain only where what lies on it reaches past the cut by 10 cm on every side.
- Test it in the build: from just outside every open edge, look in under it at three slopes. Nothing may be missed.

## 17. Benches nobody can sit on

**Seen:** people who sit only on some of the benches.

**Why:** a seat should be 40 to 49 cm over the ground where the feet go. Some benches are sunk into the paving, which leaves the seat too low.
Others stand at the edge of a drop, so that the ground before them is far below it. In the sample 51 of 193 fail, for these reasons or for want of
room for the knees.

**Changed:** nothing. `Crowd.room` passes over a bench like that.

**Rule for the furniture:** set a bench down on the surface that is drawn, not on the terrain, and leave 70 cm of ground at that height in front of the seat, with nothing on it.

## What to do first in V3

1. The overlap test and the closed-room test, in the build. They catch sections 1, 2 and 6. With them the open-edge test of section 16.
2. Materials chosen before colours, and a real shoreline: sections 4 and 5.
3. Pavements, bays, doors and names written into the export: sections 7 and 8.
4. A named material on every collision triangle: section 9. Sound, tyres and footsteps all wait on it.
5. An airfield, or at least its ground kept clear: section 12. It is the largest flat thing in the map and hard to fit in later.
