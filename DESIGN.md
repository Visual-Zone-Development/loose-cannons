# Top-Down Racer: handling and weapons test

> A drift race, and four tracks with up to three rivals, three new ways to fight and the old guns. Find the driving and the fighting that feel right before building the game around them.

*Status: a test, not the game · Version: 0.37.0*

The drift race (0.8.0) is what is being judged now: driving first, shooting later. On the other tracks there is no scoring and no race on
purpose. Rivals exist there so shields and weapons can be judged, and can be turned off to judge the car alone.

## The game this is for
A top-down racer with kart elements, played on a controller: one stick moves the car, the other aims
attacks. Driving skill comes first, items second. References: GeneRally and Circuit Superstars.

## Open decisions
| Decision | Options | Where it stands |
|---|---|---|
| Steering style | Point and go / Point to steer / Classic | **Point and go**: it felt good on the Deck. The others stay in the menu for now |
| What makes driving fun | Drift and boost / brake and line / beat the clock | **Drift and boost** chosen 2026-12-23 and being tried in the drift race. On the older tracks full stick all the way is the fastest way round, so nothing was asked of the driver |
| What brings a player back | New tracks, surprises, a cup | Being tried in the Surprise cup, after the driving "felt good" (2026-12-23). The Kart handling is settled for now: don't change it in passing |
| What makes it unlike other racers | A gun for the track as much as for the cars / paint the road by drifting / others | **Guns for the track** being tried (0.11.0), to the owner's own brief: guns as pickups, a lot of health, things beside the road to shoot. A **hook** for posts and rivals was tried in 0.10.0 and turned down by the owner (2026-12-23); it is in the git history |
| Handling | Grippy / Balanced / Slidey, or custom numbers | Open: this test is to choose it |
| What the right stick is for | Duel / Traps / Lob / Guns | Open: 0.6.0 is to choose it. Guns, as in 0.5.1, was a mess in a pack, hard to block and too easy to hit with |
| Weapons | Scatter, rocket, bouncer, mines | Open: only in Guns for now |
| Aim help against cars | Off / Light / Full (Duel and Guns) | Off to start with: shooting was too easy with it. Being tried |
| How shots are earned | A drift boost or an ammo sign, one at a time | Being tried in the three new versions. Guns keeps its reload; the other two refills left Car setup in 0.6.0 |
| Players | Solo, shared screen, split screen, online | Open; camera and track size follow from it |
| Track length | About 15, 40, 57 and 82 seconds a lap | Longer was asked for after 0.3.0; which length suits is open |
| Race length | About 1, 3 or over 5 minutes | Open |
| Hit strength | Lose some speed / spin for a second / wreck and respawn | Being tried: a one-second spin, unless you carry a shield. Three shields that grew back (0.6.0) made most shots worthless |
| Speed on straights | Fast / Normal, in Car setup | Being tried: Fast, after "a little slow especially in straightaways" |

## Controls
| Controller | Point and go | Point to steer, Classic |
|---|---|---|
| Left stick | Steers and sets speed | Picks the direction / turns the car |
| RT | The gun you picked up in a race; power shot (hold), trap shot, lob or blaster elsewhere | Accelerate (analogue) |
| LT | Drift | Brake (analogue) |
| LB | Block (pulling the stick back hard brakes) | Drift |
| Left stick click | – | Block |
| RB | Shove the way you aim (Guns: extra weapon) | Power shot, trap shot, lob or blaster |
| Right stick click | – | Shove (Guns: extra weapon) |
| D-pad | Pick an extra weapon (Guns) | same |
| Right stick | Aim; in Lob, how far you push it is how far you throw | same |
| Y / X | Next steering / next handling | same |
| View / Start | Back to the start line / pause | same |

Keyboard: WASD or arrows, Shift drifts, F or click fires, the mouse aims, Space accelerates (Point to
steer), 1 2 3 pick the steering, H the next handling, E shoves (Guns: fires the extra weapon, and Q picks one), C or a right click blocks, R the start line, Esc pauses. Without a mouse the
car fires straight ahead.

**Inputs:** `gamepad` and `keyboard` each play everything alone. A mouse only aims and touch can't
drive, so neither is listed, and the title screen says a controller or keyboard is needed.

## Handling
- `sim.js` holds every number (`TUNING`, `PRESETS`) and one fixed step of 1/120 s. It came from the
  design page unchanged; `test/sim.test.mjs` holds the end states that prove it. A deliberate change
  to the handling means updating those numbers in the same commit.
- Pause → Car setup changes grip, grip in a drift, turning, acceleration and top speed, and is the
  place to read the values out. Changing one makes a fourth handling, Custom, which is kept.
- Best laps are kept per steering style and handling, and laps with rivals apart from laps alone. A lap during which either changed isn't saved,
  and changing a Custom number clears Custom's best laps.

## Guns in the races
On unless Car setup → Right stick says Nothing. Rules, numbers (`GUNS`) and the rivals' use of them are in `guns.js`; the driving is untouched.
- **Every car always has a blaster** (the owner, 2026-12-23: being without a gun was annoying): six shots, then 1.8 s to reload by itself. A half-used
  clip fills after 1.4 s without firing. The clip is what keeps it from being a spray of shots, which spoiled an early version.
- **Other guns** are chosen before a cup, and special ammo comes with a fully grown one (next section). There are no crates (the owner, 2026-12-24). Shots keep the car's own speed
  (point at a car and you hit it).
- **The gun shows at the car, not in a corner** (the owner, 2026-12-23: ring and badge chosen from three of each, played over real footage). A ring round
  your car has one piece for each shot, in the gun's own colour, and fills in white as it reloads (`gunmarks.js`). With ammo in, the ring has the ammo's colour. A badge jumps out
  over the car for what matters: frozen, on fire, shocked, a wreck that pays. The shield's thin circle lies inside the ring.
- **Health is 120** (100 before 0.31.0) and a blaster hit takes 7. A hit does nothing to the driving. At nothing the car spins for 1.1 s and comes back whole,
  2.5 s untouchable. Yours always shows as a bar above the ring (under it, it could not be seen); a small bar shows over a rival that has lost some; under 35 it smokes. In scripted races the
  player takes about ten hits a race and is wrecked in one race of every five or six.
- **Things to shoot**: only the **gate** of the shortcut, under its pink symbol. It takes three hits (or one rocket), counted for everyone, and then stays open for 9 s.
  Nothing shuts one road and opens another in one shot (asked for that way, 2026-12-23).
- **Nothing to pick up, nothing else to shoot** (the owner, 2026-12-25): hay and the repairs on the road were "too much mental load". Crates, tyres, oil and perk
  signs went before them. A race asks you to drive, pick a road and hit people. Health comes back only with a wreck.
- **Shortcuts** are found by `findCut()` in `course.js`: a straight lane across a loop of the road, clear of other road, with no sharp turn at either end.
  About two made tracks in three have one.
- **Rivals** shoot at whoever they pick at random, not at someone just hit, and now and then at the gate. They take an open shortcut about two times in three, and sometimes miss the turning.

## The weapon and the garage
What makes every cup play out differently. Three shops came before this one (shared with 46 parts, coins and prices, one pick of eight cards); the owner found each
overwhelming, and mostly picked weapon upgrades (2026-12-24). This one is the owner's pick of four playable mock-ups.
- **One weapon a cup**, chosen before it from eight (`guns` screen). Learning to hit with one gun is the skill the owner likes. Race now takes the last one chosen.
- **The weapon grows by hitting people**, there and then, mid-race (`grow` in `guns.js`, `TUNE.power`): 150 damage done to others for the second level, 260 more for the
  third. Each level hits harder and loads quicker; the last brings ammo of the weapon's own (`OWN`). It carries over to the next race. A thin gold bar over your health shows how
  near it is, and the model on the roof grows with it. Rivals' weapons grow too.
- **The garage** (`shop.js` for what is on offer, `carparts.js` for the car): before each race, your car on a turntable and **three parts, never more**. one for speed, one for the
  weapon and a wild card, on tabs that say so; what was just offered comes up last. The part you point at shows on the car at once; the one you pick drops on
  with a thud. Back takes it off again. Picks not used, as after Race now, wait for the next visit.
- **Five parts, each at full strength at once** (`WARES`, `TUNE`; the owner's picks of ten played out as little races, 2026-12-25). The eight before them, of two levels, "don't have a
  noticeable improvement": the first level of the engine was 1.6% more top speed. **A new part must be felt within ten seconds and be something to do**, for speed or for the weapon.
  - **Nitro** (speed): hold R1 or E. A full tank is 2 s at up to 1.6 times the car's top speed; 1.8 s of drifting fills it.
  - **Slingshot** (speed): 1.2 s behind a car winds it up, "Pull out!" says so, and leaving its wake flings you past for 1.4 s.
  - **Jump jets** (speed): R1 or E on a full tank. Almost a second over cars, cracks and craters, and the landing shoves and hurts everyone near.
  - **Twin guns** (weapon): two shots for every one, from the same clip, with any weapon.
  - **Big last shot** (weapon): the last of a clip is a big one that throws the car it hits into the air (not again for 4 s). That shot never reloads by itself, so you can wait for the moment. Its
    piece of the ring is fat and orange.
- **One button**: nitro and jets share R1, so one takes the other's place, and the card says so. The tank is an arc under the ring.
- **Built into every car**, and off the list (the owner, same day): 120 health in place of 100, and 10 to 18% off what storms, wind, holes, fire and shock do (`TUNE.ease`). Never the dry handling, and
  not ice, whose whole point is to slow.
- **Every car wears its parts in the race**, so you can see what a rival has.
- **Never an item for one thing only** (the owner, 2026-12-24): no part is for one storm or event.
- **What is coming and how you stand** (asked for 2026-12-24): the garage says what is next and your place; the map before a race and the result have the cup's three races and the standings.
- **No part changes how a car drives until it is used** (a test). The old limit of a tenth on how much quicker a part may make a car went with the old parts: it was why nobody noticed them.
- **Guns that are more than a shot:** mines drop three across behind you, with room to go round; a boomerang may hit going and coming, and is ready again
  when caught; a burst is three shots from one pull; the charge cannon fires when let go, and its line shows everyone.
- **Gone:** the mortar (hard to use, then with lock-on no skill at all), Long clip, Gold ammo, Bouncer, Tail gun; choosing ammo, except for races on their own.
- **Watch the balance:** measure damage from health lost, once a step, not per hit.
- **Ice slows** (the owner, 2026-12-24): top speed to 62% for 0.6 s a blaster hit, 1.8 s at most, then 1.5 s in which it can't freeze again, so nobody is held
  there.
- **Fire has to be seen** (the owner, 2026-12-24): burning road is a bright patch with a dark edge as wide as what it burns; a burning car has flames, an orange
  health bar behind a flame, a badge, and fire at the edges of its own screen. A puddle puts it out.
- **Races on their own** have no garage visit: Settings → Driving → Your car, free, and each rival gets as much as you do. Best times are kept apart by what is on the car.

## Room, then chaos
The rhythm of a lap, after Mario Kart (asked for 2026-12-23): long forks to breathe and pick a road in, and places where the roads join and it all
happens at once.
- **Roads** are 310 wide, the other roads of a fork 240 (the older tracks are 190).
- **Forks:** every race track splits twice, for 42 to 70% of the lap in all, 5 to 9 seconds each. The other road is a curve of its own across open ground
  (`ways.js`), not a lane beside the first. Each has boost strips for its extra length, so they take about the same time; choose by what is on them
  (rivals, cracks, craters, puddles, tracks in the snow).
- **Where a car is:** a car on another road remembers it (`s.on`) until it is back, and that road says how far round the lap it is. The nearest piece
  of track would be wrong, and once threw cars across the map.

## The set maps and cups
Six maps that are always there, the best of thousands, in `tracks.js`: Sunny cup (Picnic Park, Palm Bay, Timber Valley) and Sunset cup (Driftwood Coast,
Pinewood Pass, Lantern Loop). Race now starts the Sunny cup the first time. Each map can also be raced alone, with its best time kept.
`test/find-tracks.mjs` finds tracks: two long forks, drifting at least 10% quicker than full stick with the forks and boosts in play, and races of four that all
finish with nobody ever stuck. Everything a track needs is three numbers, so the list of good ones is small. **Run it again after changing `maker.js`,
`ways.js`, the road's width or the Kart handling:** the numbers stand for other tracks then, and the set maps would change.
Each has a landmark, picked by the owner from two mock-ups a map (2026-12-23), and small things to match along its roads:

| Map | Landmark | Along the road |
|---|---|---|
| Picnic Park | Hot-air balloons | Checked blankets with hampers |
| Palm Bay | Giant sandcastle | Sun umbrellas and towels |
| Timber Valley | Giant axe in a stump | Stacks of logs |
| Driftwood Coast | Lighthouse | Upturned boats, buoys, driftwood |
| Pinewood Pass | Steam train on a bridge | Tents, campfires, rocks |
| Lantern Loop | Pagoda | Lantern posts |

They are scenery only: nothing to hit or shoot. `landmarks.js` holds the models, `tracks.js` where each stands, and
`test/landmarks.test.mjs` checks that none is on a road or hides one. Stretch: maps drawn by hand.

## Storms
Asked for by the owner after seeing No Plates (2026-12-23), which has seasons and weather; a storm arriving mid-race is our own. Picked from
mock-ups: all six kinds, and "a real change" to the driving. Rules and every number are in `storm.js` (`STORMS`, `WEATHER`).
- **In a cup, one storm for all three races**, picked by chance from the storms of its maps (the owner, 2026-12-25: chaos should build from race to race, not from lap to
  lap). It is there from the start and stays the same all race: 25%, then 65%, then full strength (`STAGES`). The race chips say Gentle, Stronger, At its worst. The table below
  is what each map brings on its own.
- **In a race on its own, lap one is always dry**, driven to the hundredth as it would be without a storm. Near its end a message names what is coming. The storm
  builds to about half through lap two and to full strength early in lap three. It follows the leader's distance and never eases.
- A storm takes the place of the oil, tyres or strips that land on other tracks: one surprise at a time.

| Map | Storm | What is special |
|---|---|---|
| Picnic Park | Thunderstorm | Puddles slow you; lightning marks a spot for 1.5 s, then strikes it |
| Palm Bay | Sandstorm | A gust every 4.6 s pushes every car the same way. An arrow at your car shows which way a second before; from behind it adds up to 17% speed |
| Timber Valley | Autumn gale | The least grip after snow, and puddles of mud |
| Driftwood Coast | Sea fog | Lies in banks with clear road between. In a bank you see a little way, and no gun's aim bends towards you. The lighthouse beam goes round and shines through |
| Pinewood Pass | Blizzard | Fresh snow is deep, slow and the slipperiest; where cars have been it is nearly dry for about 38 s, so whoever leads ploughs for the rest |
| Lantern Loop | Thunderstorm, at night | As Picnic Park, by headlights |

- **What it does to the car:** at full strength the grip is 26 to 48% of dry, a drift holds less, cars pick up speed more slowly, and a slide
  gives back less of its speed (`carry`). That last one is what costs time: less grip alone cost a good driver about a second a race, and 0.17.0 made
  it five or six after the owner asked for tougher. Drifting is still the way to win (a test checks all six). The dry handling (`KART`) is never changed.
- **What you see is what the car feels:** puddles and cleared snow are one small picture (`mask`), written by the rules and drawn on the road by
  `land.js`. A puddle never covers the whole road.
- **Each storm should have a trick that counts** (the owner's picks, 2026-12-24, after a page that measured them): the gusts cost 0.3 s a lap and following
  tracks saved 0.5 s, so neither mattered. Now about 1 s and 2 to 4 s. The last lap costs a scripted driver 2 to 8 s against the dry.
- **Rivals see no more than you** (same day): in fog, dark, dust and snow (`dim`, `blind`) they ease off sooner, wander and miss more bends.
- **The fog is one coarse picture** (`haze`), read by the rules (`fogAt`, `hidden`) and drawn by `land.js`, like the puddles.
- **Fair to see:** cars show through sand and a little through fog, the ramp stays clear of snow, and rivals steer round the same lightning and puddles. Reduced shake also softens the flash.
- Surprise cup tracks have one about half the time, chosen by their setting. Switchback and the four fighting tracks have none.
- Car setup → Storms turns them off. Best times with and without are kept apart.

## Day and night
**Every map can be raced by day or night, in any storm, any event or none, and so must every new one** (the owner, 2026-12-25). The hour is a matter of its own (`HOURS` in `storm.js`,
`world.hour`), laid over whatever the storm does to the light (`NIGHT` in `land.js`).
- `newWorld({ storm: 'snow', hour: 'night', event: … })` sets any of it up on any track. A map's own `storm` and `hour` in `tracks.js` are only what it brings when nobody chooses.
- `test/hours.test.mjs` reads the list of maps and races each in all nine skies, half of them by day and half by night, so a new map is checked by being in the list.
- At night everyone has headlights, and rivals see about half as well. How a car drives never changes with the hour.
- A cup is all day or all night: the hour of the map that lends it its weather, or one time in three for the Surprise and Chaos cups. The old Night storm is now a thunderstorm at night.

## Races of your own
The owner's pick of three working mock-ups (2026-12-25): one live picture; and on 2026-12-26 *Ready to go*, without the rows. `single.js` has what can be chosen, `ready` and `ask` in `menus.js` draw it.
- **Race** (title screen): a picture of that very race, its name and its weather, and **Start** in hand, so it is one press to the last one again. **Change** asks for the map, the time
  and the sky, one at a time: left and right change the answer, A goes on, B goes back. A battle works the same way.
  Sky is clear, a storm or a disaster, never two at once. The weather builds up from lap two, as before. A map picked from a cup comes with its own hour and storm.
- **Surprise me** changes map and sky for others, and the hour by chance. It is a button in a corner of its own, and Y.
- **Your cup** (last card of the cups): the same screen, with one more question first: which of the three races. Each has its own map, hour and sky, gentle in the first race and at its worst in the
  third, for points, with the garage before each.
- After a single race, **Change race** goes back to the screen. Best times are kept apart by map, hour and sky (`timeKey`); those from before still count.
- **Pictures:** `pictures/sky/` has every map by day and night under every sky. For a new map, or a new look, run `test/take-pictures.cjs` with `skies:<map>`; a test fails while one is missing.
- "Storms in cups" in Settings is for the set cups only.

## The Chaos cup
Three made-up tracks and one disaster for the whole cup, picked by chance, worse in every race (`CHAOS`). The owner asked for events that mix races up, "maybe earthquakes, meteor strikes, supernatural
stuff" (2026-12-24), and picked these from twelve drawn over game pictures. Not yet built: volcano, tornado, stampede, ghost cars, low gravity, portals, sea monster,
time bubbles. Rules and numbers are in `events.js` (`EVENT`), the look in `eventview.js`.
- **A little, more, a lot:** over twelve races, a scripted driver fell into 3, 5 and 7 cracks a race, was hit by 1, 3 and 5 meteors, and was lifted 4, 7 and 10 times.
- **The rules for any event:** it is announced at the start, five seconds before the first blow, shows where it will be before it is there,
  and never leaves a road without a way past. No storm at the same time. All tested.
- **Earthquake:** the ground shakes for 1.3 s and grips badly while thin lines show where it will open. A crack takes well over half the road; the slab beside
  it is a ramp over it. Falling in costs most of the speed, a second to climb out and a quarter of your health. The next quake closes the old cracks.
- **Meteor shower:** a shadow for 1.35 s, then the rock, which stops a car almost dead and takes a third of its health. Craters slow a car for 40 s, and are left out where they
  would make the road too narrow.
- **Flying saucers:** one now and then, then always one, then two, mostly ahead of the leader, swinging their light across the road. A car caught hangs in it, then is set down up to 42 points
  of road further back.
- **Gone:** the giant wave. It punished whoever was already behind (the owner, 2026-12-24).

## Battle: Keep the crown
Chosen by the owner on 2026-12-25 from several modes, then two arenas from a page where each could be driven: **The ring** and **Split river**. Rules in
`battle.js`, arenas in `arenas.js`, what stands in them in `arenascene.js`.
- **The rule:** whoever has the crown gets a point a second; the first to 60 wins. **Wreck the carrier and it is yours** (whoever hit them last
  within 4 s, if they finish themselves off). With nobody to thank for it, or in the river, it goes back to where it began.
- **Carrying it changes nothing** about a car (the owner's choice). `test/battle.test.mjs` compares a drive with and without it.
- **Rivals** go for the crown and shoot only at whoever has it. The longer someone keeps it the harder they come: from 10 s, as hard as they can from 25 s
  (`BATTLE.heat`). Before that, 13 of 144 battles had someone sit on it for over 40 s; now 2 do. A battle takes about 2 to 3 minutes and the crown changes hands some 20 times.
- **Wrecked** cars are back in a couple of seconds, on the nearest open ground at least 520 from the crown. Walls hurt half as much as in a race: they are everywhere.
- **One game** (the owner, 2026-12-26: no rounds, no parts, simpler). Set it up, start, and at the end: again, or change it.
- **Weapons:** everyone starts with **twin blasters**; the other seven lie about the arena (`guns` in `arenas.js`), each spot showing another one 7 s after it is taken. One you
  pick up stays until you are wrecked. They wreck about twice as many cars a minute as the blasters.
- **Guns never reload** in a battle (also the owner's: the twin blaster was too weak and the reloading annoying). There is no clip: one steady shot after another, two to
  four hits to a wreck (`battle` in `GUNS`), slow enough that aim still matters. The ring round the car fills up between shots. Nothing grows. Races keep their clips.
- **Setting it up** is the same screen as a race's: arena, time, sky, Surprise me. A storm or disaster builds up as it goes, by the
  points of whoever leads, and every sky works in every arena at either hour.
- **On screen:** four points along the top, always in the same order, a gold edge round the carrier's; an arrow at the edge of the screen, in the carrier's colour, when
  the crown is out of sight; the arena, its water and the crown on the small map. No place, lap or time. From 45 points the music speeds up.
- **Split river** has one wide bridge and two pairs of ramps: 400 or faster flies over, slower gets wet.
- **A new arena** is one entry in `DRAWN`: its size, blocks, water, jumps, strips, weapons and where the crown starts. To the rest of the game it is a track. Then run
  `test/take-pictures.cjs skies:<arena>`; the tests ask for the pictures and play it out under every sky.

## Difficulty
The owner beat the rivals every time (2026-12-24). Measured, a scripted driver won 16 races of 17: rivals gave away up to 12% of their speed whenever they were ahead.
- **Three levels** (`LEVELS` in `race.js`; Settings → Driving → Difficulty): Easy is the game as it was, Hard is what it starts on, Brutal is for when Hard is won too often. The same scripted driver
  comes second or third on average on Hard, and third on Brutal (`test/levels.test.mjs` holds the order).
- **What changes:** the rivals' speed, how far they wait, how well they drift and shoot, how often they go for the leader, what your car suffers, how long a wreck takes, and how
  often an event strikes. From Hard on, running into a barrier hurts.
- **What never changes:** how your car drives.

## Menus
The owner picked "Race day" from four looks, with "cards side by side" for the cups (2026-12-23): slanted panels, big italic Archivo, red, gold and dark
violet, and pictures from the game. `menus.js` draws them; every one is still a `menu.js` menu, so any controls work.

- **Calm** (the owner, 2026-12-26: the menus had become crowded and overwhelming). A screen asks one thing; what isn't needed to answer it isn't there. Before adding a row or a
  line to a screen, look for where it could go instead.
- **Title:** Race now (straight into the last cup, track or battle), three pictures for Cups, Race and Battle, and Settings and Quit small in the corner. The first item has to
  start play in one press, which is why Race now is there; for its first second the title takes only that, so a stick leaning as the game opens moves nothing. *Play online* joins them when there is something behind it.
- **Settings → Driving** holds difficulty, steering, guns, storms, rivals, the car for single races and the practice tracks. They are the game's own saves, so the
  screen is made afresh whenever it opens.
- **The weapon for a cup:** one large, with its name and a line; all eight as plain symbols under it.
- **Cups → a cup's races → the map → the race.** A cup opens on *Race the cup*; its three maps beside it can be raced alone. The Surprise cup goes
  straight to the map screen, with the new track's outline. Practice holds Switchback and the four fighting tracks.
- **Before a race** (`map`): a picture of the track, its name, which race it is, the weather and Start. The standings are on the result. The next track is
  built while it shows (`keepLaying`, `layScene`), so starting rarely waits.
- A red and gold sweep covers the change into a race.
- Pictures are in `pictures/`, taken from the game by `test/take-pictures.cjs`. **Take them again when a map or the look changes.**

## Which way round
Every race goes clockwise (the owner, 2026-12-23). A track drawn the other way is turned over, left for right (`mirror`), rather than driven backwards, so its
bends, forks, shortcut and balance are exactly those it was picked for. The four fighting tracks aren't races and stay as they were: tests hold their handling to the last digit.

## Hills and cliffs
Picked by the owner from three mock-ups (2026-12-23), after No Plates. `hills.js` gives one height for every spot of a track, worked out from the roads:
- **Each road has a flat ledge; where two ledges differ there is a cliff between.** Waterfalls run down the tallest that are clear of roads and landmarks.
- **The land climbs away from the camera**, so cliff faces show and no road is ever hidden behind one. A test checks every road on the six maps and three others.
- **Rules stay flat.** Positions, shots and hits are on the plane as before. A slope only changes top speed by up to about 8% and pick-up by up to
  about 20% (`HILLS`), and grip never. Drifting still beats full stick by as much.
- **How it is drawn:** the height is a small texture, and `land.js` lifts every corner of everything, shadows included, in the graphics chip. Mouse aim
  follows the line of sight down to the land.
- The six maps and the Surprise cup have hills. Switchback and the fighting tracks are flat, so the handling can still be compared there.
- **Richer ground:** meadows, grass, stones, and rubber from old races, on every track. Flowers and grass are left out on Low graphics.
- Stretch: roads that cross over each other, as in No Plates. That needs new tracks, and a rule for which level a car is on.

## The Surprise cup
For a change: three races by the drift race's rules, each on a track from the list of about 300 good ones, 10, 7, 4 and 2 points, level points settled by the last race.
- **A different track every race.** `maker.js` turns a number into a track: a random branching shape on a grid, the road round its outside,
  every row and column pushed to and fro so that it weaves. It throws away any that come near themselves, are too tight or short, or
  have no straight for the start or one longer than 125 points. A lap is about 17 to 28 s. About half have a ramp. The setting and name come from the
  number too. `test/cup.test.mjs` checks 24 of them, and that drifting beats full stick there.
- **Surprises.** On tracks without a storm: when the leader starts lap two, and again on lap three, four patches of one thing land: oil (little grip for a moment), loose
  tyres over half the road, or boost strips. Two different ones a race, and the first stays. Never close ahead of a car, and a
  jump clears them. Numbers are in `RACE`. Switchback has them too.
- **Rivals** are dealt the three skills afresh each race, with a little luck on top, and miss a bend now and then. On a new track
  they are slower than on Switchback, and slowest in the first race, because the player is still learning the road.
- Stretch: a cup number to share with a friend, cars or liveries to win, more surprises (rain, a gate that opens a shortcut).

## The drift race
The track Switchback, three laps, up to three rivals, no shooting. `race.js` holds the rules and every number (`RACE`, `SKILL`); the
handling is `KART` in `sim.js`, whose `feel` replaces the shared numbers for this race only.
- **The rule it stands on:** drifting well must clearly beat holding the stick at full. `test/race.test.mjs` holds that. Lap times of the
  scripted drivers: full stick 30 s, braking for bends 29.5, holding the drift button for ever 27.4, drifting well 23.7.
- **Why drift:** at speed the car pushes wide of the bends. In a drift it turns more than twice as hard. The boost charges by how hard
  the car is turning, so weaving down a straight earns little.
- **Boosts** come in three stages (0.4, 0.8 and 1.25 s of full charge). The smoke, a bar at the bottom right, a rising note and a buzz
  all say which. Boosting again within 0.7 s of the last one ending is a chain, up to four, each a little faster.
- **The jump** stands on the only straight. Quick cars fly, can barely steer in the air, fly over others, and get a short boost if they
  come down on the road. There is room to drive round it.
- **Slipstream:** close behind another car is up to 9% faster.
- **Rivals** drift by the same rules with a slower car (`SKILL.top`), drive round each other, ease off ahead of the player and hurry
  behind. An average scripted driver comes third or fourth within a second or two; a sharp one first to third; full stick is always last.
- Countdown, place, lap and time, then a result with Race again. R or View restarts at once. Best race time is kept per steering style.
- Stretch: a ghost of the best race, more tracks, a risky shortcut, shooting back in once the driving is right.

## Tracks
`TRACKS` in `sim.js`, picked on the title, which shows the chosen one being driven. The Test loop is the
track the handling was tuned on and never changes. Lakeside, Forest run and Grand tour are each a list of
corners; the game spaces the points evenly, opens up any bend too tight to drive and places the signs,
crates and trees. Tests check that a track never comes close enough to itself to touch and that rivals can
lap it. Best laps are kept per track, and laps in Traps (because of the shortcut) and with fast straights apart.

`course.js` places the signs, crates, traps and each track's shortcut (`CUTS`). A shortcut is a dirt lane
between two gates, solid until someone shoots the gate open. A lap through it counts (tests drive each one
shut and open).

## Fighting
Car setup → Right stick picks one of four versions; changing it starts the drive again. The first three are
the answer to "it should take care to shoot someone else": one shot at a time, earned by driving well, and
every attack is shown before it lands. Their numbers are `TOOLS` in `tools.js`, all first guesses.
- **Duel:** hold fire for 0.8 s while a yellow line fills along the aim, for everyone to see. The aim is live until
  the shot leaves (0.6.0 locked it early, which made hitting a matter of luck). The line flashes white for the last
  quarter; letting go before that keeps the shot. It passes over cars closer than 130, so it does nothing in a scrum. Block, swerve or shove to answer it.
- **Traps:** shots pass cars and set off what stands beside the road under a pink symbol: a stack that
  rolls tyres across, barrels that leave oil, and the gate to the shortcut (open six seconds).
- **Lob:** a bomb that lands 0.8 s later. How far the stick is pushed (or where the mouse points) sets the
  distance, and a red circle fills on the ground until it lands. It never hurts
  whoever threw it. The white ring is for pointing at a car: the bomb keeps the thrower's speed, as below.
- Power shots and lobs keep the speed of the car they leave, so pointing at a car that drives along with you hits it.
- **Shields** lie on the road, two to six a track, and are back 16 s after someone takes one. A car starts with none and holds
  one at most; it stops one hit and doesn't grow back. Without it any hit is a one-second spin. Rivals mostly
  drive round them.
- **Shove**, in all three: a barge at a car beside you, the way you aim. It breaks a charge; every 2 s.
- **Guns** is how 0.5.1 played, to compare with. Crates and extra weapons are only here.
- Block and signs are in all four; in the first three an ammo sign gives a shot, and there is no shield sign.
  Rivals in them attack less often than with Guns, and leave a car alone for 15 seconds after it was hit.

Looks chosen from mock-ups (2026-12-22): the filling line, a symbol above each trap, the red circle.

**Speed and company** (`rush`, `tow`, `chase` in `FIGHT`; `quicker()` applies them on top of `sim.js`, whose numbers
are unchanged). At full stick on a straight the car gains up to a third more speed, and loses it within a third of a
second of turning, so bends drive as tuned. Close behind another car there is a little more: the slipstream. Rivals
who drop behind drive faster until they are back; a test driver had nobody in range 90% of the time in 0.6.0 and
about 10% now. Wind streaks show both. Car setup → Straights → Normal turns the lot off.

`combat.js` holds the shared rules and Guns' numbers (`FIGHT`) and wraps the driving without changing it: with no rivals the
car moves exactly as in `sim.js` (a test holds that). First guesses, to be tuned from play:
- **Shields** (Guns): three. A hit takes one; at none, the next hit is a one-second spin, then full shields and
  two seconds untouchable. Unhurt for five seconds, they start to come back. A third of a second's
  grace after each hit stops one burst taking them all.
- **Blaster** (always there in Guns): six shots, then a reload, which also
  tops up a part-used clip after 2.5 s without firing.
- **Extra weapons**, from crates off the racing line or freely from the d-pad while this is a test:
  scatter (one shield, two up close), rocket (two shields, a shove, half as much to cars nearby),
  bouncer (ricochets off the barrier), mines (dropped behind, or tossed where you aim; two shields).
- **Aiming:** shots at cars go exactly where you aim (Car setup → Aim help: Off, Light, Full; Full is what
  0.2.0 had). Signs keep a little help. A shot has to touch the car itself, not a circle round it.
- **Block:** a bumper swings out where you aim for 0.45 s, then recharges for 2 s. It stops anything but
  mines and scatter fired from close up, and sends back what it meets in its first 0.18 s. No shooting
  while it is out, and holding the button blocks only once.
- **Signs** beside the track give whoever shoots them a perk: speed (a one-second boost), shield (one
  back) or ammo (a full blaster). They return after six seconds. Speed signs stand on the outside of
  bends and slide, so the best perk is the hardest shot. Crates stay the thing you drive to.
- **Rivals** swerve from or block shots they see coming, and shoot signs they need. They follow the road
  in drifting lanes, fire in short bursts with a wobble at whoever is nearest,
  and ease off when far ahead so there is always someone to fight.

## Look and sound
- A shield is a small ring close around the car (in three pieces with Guns), white while nothing can hit it. The two weapons
  and their shots sit in the bottom right corner, under the block's recharge (chosen from three mock-ups, 2026-12-22).
- Perk signs have a shape, a colour and a symbol each; a block is a striped bumper on an arm (chosen from
  three mock-ups each, 2026-12-22).
- **Reference:** Circuit Superstars, asked for by name. Taken from it: low-poly 3D, a camera tilted 52 degrees
  from flat, purple-tinted asphalt, warm sun with purple shade, orange run-off, stubby touring cars and a
  busy trackside. The tracks, cars, sponsors and scenery are our own. Camera and car were chosen from
  mock-ups (2026-12-22).
- **Settings**, one per track, in `SETTINGS` in `scene.js`: Lakeside a summer circuit, Forest run dirt among
  pines, Grand tour a seaside, Test loop dusk.
- **How it is drawn:** three.js, kept in `vendor/three` so the game needs no build step. `models.js` makes
  every model from simple solids, `scene.js` lays a track out and bakes all that stands still into one mesh
  per square of land, `view.js` draws what moves. About 110 draw calls and 160,000 triangles a frame. The build machine draws without a graphics chip and has 15 s to take its picture: after adding scenery, compare frame times with the last release in the `bare` quality.
- **The camera's angle never changes the rules.** Sticks and mouse are turned from screen to track
  (`onTrack`, `toTrack`), so shots go where the thumb points on the screen. Signs stand where they cover the
  spot a shot must reach. Nothing tall may hide the road or a sign: `room()` in `scene.js` checks.
- The Graphics setting changes sharpness, shadows and smoke. Shadows are off on Low. With no graphics chip
  (such as the build check's machine) the game draws a bare picture whatever the setting; `?graphics=high`
  overrides that for taking pictures.
- Menus: "Race day", our own (see *Menus*), accent `#ffcf33`; Settings is the kit's console screen in the same colours and letters. Cover title: Russo One.
- Cover and hero (`art/`) are the game's own scene, closer up.
  The page's pictures are the running game with `?graphics=high`, paused on a staged moment: `pushplay screenshots`
  can't be used, because it gets the bare picture.
- **Sound: Race day** (the owner's pick of four sets, 2026-12-23): real recordings for guns, metal, wood, doors, water and thunder, with air and notes
  made in code under them (`sound.js`, cut from `sounds/race.wav` by `sounds/cuts.js`). Every event is one row in its table. Your own engine is
  three recordings crossed over by revs, through four gears, with the tyres' squeal over it; on from the start, off in Settings.
- **The mix**: effects go through one limiter, so a pile-up never crackles. A sound that holds (engine, rain) sits well under the short ones. The engine
  has little below 230 Hz, which a handheld's speakers lose anyway. Far-off sounds are quieter and duller; past 28 at once only near ones play.
- **Storms** each have their own wind, and rain, night and mud a rain recording.
- **Music** (`music.js`): Funked Up in the menus, Fever Stadium in a race and its faster version on the last lap. It sits under the effects, dips
  for a wreck or an explosion, and stops in a pause, going on from the same place.

## Changelog
- 0.37.0: Calmer menus, picked from working mock-ups: pictures on the title, a race ready to start with Change and Surprise me beside it, one weapon at a time, and only the place, weather and Start before a race. The garage's settings are in Settings.
- 0.36.0: A battle is one game. Everyone starts with twin blasters, and the other weapons are picked up in the arena.
- 0.35.0: Battles are simpler: no garage, and guns that hit hard and never reload.
- 0.34.0: Battle: Keep the crown, in two arenas, over three rounds. Since 0.31.0 a car's body had been drawn as part of its gun: it was missing until the start, turned with the aim, was too large and went away as the weapon grew. Fixed, and the pictures taken again.
- 0.33.0: Single race: any map, by day or night, under any sky, chosen over a picture of it. Surprise me, and a cup of your own.
- 0.32.0: Day and night, apart from the weather: every map in any storm or event at either hour. Some cups are at night.
- 0.31.0: Five parts you can feel: nitro, slingshot, jump jets, twin guns and a big last shot. What the old parts did is built into every car, a little.
- 0.30.0: One storm or disaster for a whole cup, gentle in the first race and at its worst in the last. No more hay, and no repairs on the road. A hard crash into a barrier broke off its own sound and that frame's picture (since 0.28.0): fixed.
- 0.29.0: The garage: your car, three parts, pick one and see it bolted on. The weapon grows as you hit people instead of being upgraded in a shop.
- 0.28.0: Difficulty (Easy, Hard, Brutal; Hard to begin with), walls that hurt, longer wrecks, tougher events, and no more giant waves.
- 0.27.0: The Chaos cup: earthquakes, meteors, giant waves and a flying saucer. Suspension, Ballast, Big lights and Insulation in the shop, which shows four car upgrades at a time.
- 0.26.0: Pick one weapon for the cup and one upgrade a shop; coins and the mortar are gone. The cup's races and standings on every screen between races. Your health above the ring, nothing in the bottom right corner, and fire you can see.
- 0.25.0: Gusts you can see coming and use, tracks worth following in the snow, fog in banks with a lighthouse beam, and rivals who can't see through it.
- 0.24.0: The shop is your own, on one screen: a weapon, weapon upgrades and car upgrades in levels. The other parts are gone. The mortar locks on to cars.
- 0.23.0: Sixteen new parts, picked by the owner from a list; Bouncer and Tail gun taken out.
- 0.22.1: Ice ammo slows the car it hits, clearly, then leaves it alone for a moment.
- 0.22.0: Coins in races, a shared shop between the races of a cup, 32 parts in five slots; crates are gone.
- 0.21.0: Ammo and reload as a ring round the car, and a badge over it for what a crate gave.
- 0.20.0: Race day sounds from real recordings, the engine on from the start, and music.
- 0.19.0: A blaster for every car, always, with a clip and a reload; crates hold upgrades.
- 0.18.0: New menus in the Race day look: cups and maps side by side, a map screen before each race, the garage.
- 0.17.0: Tougher storms, every race clockwise, and no freeze when the title changes track.
- 0.16.0: Hills, cliffs and waterfalls on every race map, and richer ground.
- 0.15.0: Storms that build through a race, a different one on each set map.
- 0.14.0: A landmark for each set map, and things to match along its roads.
- 0.13.0: Six set maps in two cups, forks as long roads of their own, wider lanes, crates and hay where the roads join.
- 0.12.0: Forks on every race track, wider roads, a gate that takes three hits, hay as the thing to shoot.
- 0.11.0: Guns in the races: pickups, health, a shortcut on nearly every track, bales, and signs that give perks.
- 0.10.1: The hook taken out.
- 0.10.0: The hook: swing round posts, pull up to rivals.
- 0.9.0: The Surprise cup: a new track every race, surprises from lap to lap, rivals whose form changes, points.
- 0.8.0: The drift race: the track Switchback, its own handling, boost chains, a jump, countdown, places and results.
- 0.7.0: Live aim, one shield picked up off the road, fast straights, a slipstream and rivals who catch up.
- 0.6.0: Duel, Traps and Lob, with a shove, beside the old guns; a shortcut on every track.
- 0.5.1: Smaller shield rings.
- 0.5.0: The race is drawn in 3D from a tilted camera, each track has its own setting, and a map shows the whole track.
- 0.4.0: Three longer tracks, picked on the title.
- 0.3.0: No aim help against cars, a timed block, signs that give perks, and rivals who swerve, block and go for the signs.
- 0.2.0: Rivals, shields, the blaster's reload, and four extra weapons.
- 0.1.0: The test track, playable on a controller through PushPlay.

## Course identity and driving cues

The six fixed races draw their layouts from the same generator. Palm Bay and Driftwood Coast used the same seaside setting, and Timber Valley and Pinewood Pass shared a forest. A fork could bypass a landmark entirely. Each race now has a section on common road, with a cue before entry. The weather and weapons can change without taking that section away.

| Track | What to learn on lap one | What to try on lap two |
| --- | --- | --- |
| Picnic Park | The pink carpet leads into the existing ramp. | Straighten early and take the boost through the jump. |
| Palm Bay | The outer forks follow the beach. The inner routes climb the dunes. | Stay right of the foam and hit the wooden ramp for a landing boost. |
| Timber Valley | The boards let you accelerate harder and run faster. | Hold the narrow line as the road begins to turn. |
| Driftwood Coast | The mint edge markers follow a series of bends. | Build extra drift charge and pick a release point before the reversal. |
| Pinewood Pass | The ice down the middle has less grip. | Carry a slide across it or use the grippy shoulder to change direction. |
| Lantern Loop | The gates alternate left, right, left. | Link all three in a lap for a longer final boost. |
| Switchback | Pink gates appear early in the lap. | Cross the racing line for the chain while watching for traffic. |

The four combat tracks keep their handling. The dusk lanterns on Test Loop, picnic blankets on Lakeside, log stacks on Forest Run and parasols on Grand Tour give players places to call out in a fight. Procedural races and battle arenas keep their own layouts.

For a playtest, ask drivers to describe the bend they remember after one lap without showing the map name. On the next lap, watch whether they change line before the HUD cue. If Driftwood still blends into Palm Bay, try a sweeping lighthouse beam synchronized to the charged turns. If the two gate sequences feel alike, try splitting Switchback into two simultaneous scoring lines. These are playtest ideas.

The positions, widths and rewards live in `moments.js`. Run `node --test test/*.test.mjs` after moving a feature. Check the geometry against both forks, the ramp and any new shortcuts. Compare Bare and High on the same bend with four cars, including rain at night. Hardware frame times still need measuring on Steam Deck.

### Moving crossings

The first car to enter the approach each lap triggers a shared change. Rivals plan around that same state. The race clock freezes during pauses. Crossing cues take priority over the usual section tip, and airborne cars pass over hazards.

* **Pinewood Pass** has a signal crossing at the end of the ice. Red warns of a train that reverses direction each lap. Brake for the tail or slip past the nose. Contact takes speed and boost without trapping the car.
* **Timber Valley** has a twelve-plank bridge on the fast line. The middle drops on lap two, then the approaches drop on lap three. Both outer lanes stay open. A car caught in the gap can drive out of the shallow ford.
* **Palm Bay** has a moving shoreline just before the boardwalk jump. The sea reaches farther up the sand each lap. It slows the car and reduces grip, leaving a dry strip on the right.

The simulation lives in `crossings.js`. The train and boards use `crossingview.js`; `land.js` draws the water using the same section coordinates and tide height.

### Palm Bay

The outer paths of both forks form the island boundary. The sand at the start, the beach routes and the tidal bend are at sea level. The inland routes climb towards the sandcastle. Flags mark the dune side and buoys the seaward limit. The existing course centre lines, lap checkpoints and gun shortcut are retained.

`island.js` calculates the distance inland for the terrain and the sea. `beach.js` builds the ocean, shoreline markers and timber launch. The animated foam can drift a few units either side of the physical waterline. Regenerate the menu views with `node test/take-pictures.cjs http://localhost:5401 palm skies:palm` against a local game server.

### Cup landscapes

The main landmarks follow the driving sections in `moments.js`. Course props are placed in `places.js` before the remaining roadside scenery. The same camera clearance check applies to the festival balloons and village buildings. Calm mode holds the balloons still.

- Picnic Park opens onto a striped lawn. The pink boost releases confetti and lifts the festival balloons for the rest of the lap.
- Timber Valley crosses a winding river. Two fixed wooden lanes flank the collapsing centre boards.
- Driftwood Coast uses its outside forks to define the cliffs and surf. The inside roads climb above the coastal shelf.
- Pinewood Pass levels out at a frozen lake. Poles mark the course, with extra grip outside the centre lane before the level crossing.
- Lantern Loop uses stone paving, glowing shop windows and paired shrine posts. The lights turn mint as the player links the gates.

The renderer uses the same course positions for menu shots. Run `node test/take-pictures.cjs http://localhost:5401 timber skies:timber` to refresh one course and its weather variants.

### Die-Cast Dash

Each colour has its own casting. Red is a coupe, blue a rally hatch, yellow a pickup and purple a winged tuner. The body sections in `models.js` are swept along the car's X axis, with painted stripes in the same surface. `land.js` adds two studio reflections in view space. Collision dimensions, handling, weapon timing and damage remain in the simulation.

The cup weapon picker and the shop share the garage. The picker previews the selected gun at its starting level and reads the clip size and reload time from `GUNS`. The shop shows the player's loadout. `carparts.js` caches each model as it is equipped. Gold bands and larger housings mark upgrades. The mine rack stays facing backwards.

Shot events start a short recoil animation. The view batches tapered tracers, colours them by ammo, and projects muzzle light onto the road. Reduced motion disables recoil, reload movement, muzzle light, the hit flash and turntable rotation. The changing ammunition, charge and health cues remain available. The lower quality modes skip the extra surface grain and road lighting.

For the menu gallery, run a local server and use `node test/take-pictures.cjs http://localhost:5401`. Set `CHROMIUM_PATH` to use a system Chromium install. The capture tool uses a fixed set of four weapons so weather previews can be compared side by side.
