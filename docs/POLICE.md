# The police: who they are, what they drive, and how they come after you

A design note. The cars, the uniforms and the kit are being built from it; how much the police want you is only designed here.

## The force

**Lanternside Police**, the force of an invented harbour town in 2028, where people drive on the left. The town's old night watch carried lanterns, and the force kept one as its mark.

- **Colours.** Warm white, deep petrol green-blue, and a thin coral line. The petrol rises from the front wheel to the tail in one long swell, like water, with the coral line along its crest.
- **Badge.** A tall six-sided plate, coral-edged, with a lantern on it, its flame lit, and two lines of water beneath. No motto.
- **Lettering.** POLICE, in our own letters: one weight, round corners, drawn from lines and arcs.
- **Why it is nobody's.** No crown, star, shield, eagle, laurel or wreath. No checks and no squares of two colours, which many forces wear. The colours, the swell and the lantern were made up for this town. The word POLICE is the only thing it shares with a real force.

Lamps are blue on one side and red on the other. Vehicles carry a number (27, 14, 6) on the side and, large, on the roof, for whoever is overhead.

## Who there is

| | Wears | Turns up as |
|---|---|---|
| Beat officer | pale shirt or petrol jacket, dark trousers, belt, cap | on foot in pairs, or in a patrol car |
| Traffic officer | the same under a high-visibility vest | at a crash, a road block |
| Rider | leathers, full helmet | motorbike |
| Plain clothes | their own clothes, a badge on the belt or a cord | unmarked car |
| Armoured unit | dark overalls, plate vest, helmet | carrier |
| Handler and dog | overalls, short vest | later, once there are dogs |
| Helicopter crew | flight suit | later, once the helicopter is in |

Women and men in every row, trousers throughout, and skin, hair, height and age drawn as the street's are. Rank is one, two or three short coral bars on the shoulder. No two who stand together share both a face and an outfit.

**Vehicles.** A marked saloon; an unmarked hatchback in an ordinary colour, its lamps behind the grille and the windscreen; a tall marked carrier; a motorbike. All are the town's own cars with a real cabin put in: a screen, a radio, and a cage before the back seat.

## How much they want you: *notice*

The police know only what somebody has seen. That is what makes this ours: it is about **what they have been told**, and so about what you can do to make it out of date.

**A report** starts everything. An officer sees it, a passer-by rings, or a camera or an alarm does. A passer-by takes six to twelve seconds to ring, and can be calmed, frightened or paid off in that time. A report carries a *place*, a *time* and a *description*: build, top, trousers, hat, vehicle, plate. A witness far off, in the dark or behind you gives fewer of these. Something nobody saw does not exist.

**Notice** is a number from 0 to 100 that fills by what was reported, by how many people, and how sure they were. It has five bands.

| Band | Such as | Who comes |
|---|---|---|
| 1 Asked after | trespass, a dent, a scuffle | whoever is on the beat walks over and talks. No weapon out |
| 2 Looked for | theft, a hit cyclist, running from band 1 | two patrol cars, taser and cuffs. They want you stopped |
| 3 Chased | a weapon shown, an officer hurt | up to four cars and a motorbike, unmarked cars ahead of you; guns drawn, used only against a gun |
| 4 Hunted | shots fired, somebody badly hurt | road blocks, tyre strips, the dog, the helicopter; armed officers |
| 5 Shut in | much of that, for long | the armoured unit; the bridges and main roads out are closed |

Bands climb one at a time, at least twenty seconds apart, so there is always time to stop. Force follows what you are *doing*: drop the gun and guns go down within a few seconds, at any band. Officers call out what they want before they do it.

**Searching.** While an officer sees you, all of them know where you are. Out of sight, they know where you *were*, which way you were going and how fast. That makes an area on the map that grows at the speed you were moving, and they share it out: cars take its exits, those on foot look behind things, the helicopter sweeps it. Each looks with real eyes, 60 m by day and 25 m under street lamps, less in rain, blocked by walls.

**Losing them.** Three ways that add up: *get out* of the area; *change* (a coat, a car, a hat off: each part of the description you no longer match halves how far off you are recognised); *sit still* somewhere closed. When nobody has seen you for 30 s at band 1, rising to 150 s at band 5, notice begins to fade: a band every 20 to 40 s. A plate stays known for a day, so a car can be hot when you are not.

**Arrest or fight.** Stand still or raise your hands, and you are cuffed, led and driven off: a fine, the weapons kept, out at the station. Close by, officers grab first; then the taser, from under 7 m; the baton only against somebody swinging. You can break a grip in its first second, once. After the cuffs there is still the ride: that is a place for a story to begin. If you fight and go down, you wake in hospital, at a higher price.

**On the screen.** No row of marks. By the map is the lantern from the badge: dark when nobody cares, then a flame that stands higher with each band. The glass round it fills with coral while you are seen and empties as they lose you. Under it, in words, what they are looking for: *green coat, red hatchback*. A part you have changed is struck through. The edge of the picture brightens on the side you are being looked at from.

**Fair play.** No officer appears within sight. They come by road, from somewhere, at a speed a car can do. They tire, crash and lose you. There is a setting for how keen they are, and one that turns flashing lamps to a steady glow.

## Lamps that are safe to look at

Lamp heads on a bar change over 1.2 times a second. What crosses walls and road is two broad beams, one blue and one red, that *turn* about the car once in 1.7 s and never go out, so any one place is lit at most 1.2 times a second. Every vehicle runs from one clock and they turn together, so more cars do not mean more flashes. The limit we hold to is three a second. Set to steady, or when the device asks for less motion, the beams stand still, one to each side.

## What the later steps need

- **From the world:** which side of a road is kept to, junctions with the roads out of each, where a car can be left; doors, and what counts as closed; cameras and alarms as points with a direction. The street plan has the first already.
- **From people:** a witness's place, eyes and nerve; what each person wears as plain words and a colour, which `src/police/roles.ts` keeps for the officers.
- **From vehicles:** kind, colour, plate, and whether it is known.
- **From us:** `Report { place, time, what, sure, who }`, `Notice { value, band, seenAt, area, description }`, `Unit { kind, crew, at, task }`. Tasks: *patrol, attend, stop, chase, block, search, arrest, return*.
- **Shared by all:** one reading of "can this eye see that body": distance, light, rain, walls.
