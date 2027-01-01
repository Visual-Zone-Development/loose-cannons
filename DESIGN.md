# Loose Cannons

> Slide a little racer through bend after bend, let go for a boost, and wreck whoever is in the way. In Boss Challenge, every second on the road and in both fights counts.

*Status: a test build, being shaped by playing it · Version: 0.53.1*

The featured mode is Boss Challenge. There are also cups of three races, single races and battles for the crown. The five practice tracks the game grew out of, with their four ways to
fight, went in 0.41.0 (the owner, 2026-12-28); they are in the git history.

## The game this is for
A top-down racer with kart elements, played on a controller: one stick moves the car, the other aims
attacks. Driving skill comes first, items second. References: GeneRally and Circuit Superstars.

## Die-Cast Dash

The cars look like painted metal toys. Each colour has its own roofline and bodywork, with the same handling and collision size.
The twin barrels turn together. Their seven lights show the clip in pairs of trigger pulls and fill back up during a reload.
Short trails show the direction of fire. With Reduce screen shake enabled, the barrels stay steady and the muzzle flashes switch off.

Keep the road easy to follow at racing speed. Put the biggest details beside it, like the turning waterwheel and autumn trees
at the Timber Valley crossing. Use smaller details like grain on the bridge planks and foam around the rocks to show scale.

## Open decisions
| Decision | Options | Where it stands |
|---|---|---|
| Steering style | Point and go / Point to steer / Classic | **Point and go**: it felt good on the Deck. The others stay in the menu for now |
| What makes driving fun | Drift and boost / brake and line / beat the clock | **Drift and boost** chosen 2026-12-23 and being tried in the drift race. Full stick all the way must never be the fastest way round |
| What brings a player back | New tracks, surprises, a cup | Being tried in the Surprise cup, after the driving "felt good" (2026-12-23). The Kart handling is settled for now: don't change it in passing |
| What makes it unlike other racers | A gun for the track as much as for the cars / paint the road by drifting / others | Twin blasters for everyone, a lot of health, and a gate to shoot open (since 0.39.0). A **hook** for posts and rivals was tried in 0.10.0 and turned down by the owner (2026-12-23); it is in the git history |
| Players | Solo, shared screen, split screen, online | Solo and **online**, up to four, the computer filling up (see *Racing together*) |
| Race length | About 1, 3 or over 5 minutes | About a minute: three laps of 17 to 24 s |

## Controls
| Controller | Point and go | Point to steer, Classic |
|---|---|---|
| Left stick | Steers and sets speed | Picks the direction / turns the car |
| RT | Fire | Accelerate (analogue) |
| LT | Drift | Brake (analogue) |
| LB | – (pulling the stick back hard brakes) | Drift |
| RB | – | Fire |
| Right stick | Aim | same |
| X | Switch race weapon | same |
| Y | Next steering in races, switch weapon in Boss Challenge | same |
| View / Start | Back to the start line / pause | same |

Keyboard: WASD or arrows, Shift drifts, Q/E switches weapons, F or click fires, the mouse aims, Space accelerates (Point to
steer), 1 2 3 pick the steering, R the start line, Esc pauses. Without a mouse the
car fires straight ahead.

**Inputs:** `gamepad` and `keyboard` each play everything alone. A mouse only aims and touch can't
drive, so neither is listed, and the title screen says a controller or keyboard is needed.

## Handling
- `sim.js` holds every number (`KART`, and the shared ones in `TUNING`) and one fixed step of 1/120 s. The step came from the page the driving was first tried on, unchanged.
- **There is one handling**, and it doesn't change in passing: `test/sim.test.mjs` holds where a minute's drive ends, for each way to steer. A deliberate change
  to the handling means updating those numbers in the same commit.
- Best times are kept per map, sky and steering style, and with and without guns.

## Guns in the races
On unless Settings → Driving → Right stick says Nothing. Rules, numbers (`GUNS`) and the rivals' use of them are in `guns.js`; the driving is untouched.
- **Lap weapons.** Twin stays available. The race seed sets one order for Scatter, Harpoon and Vulcan across the whole grid, including bots. Each driver unlocks one at the start of each lap, including lap one. Starting another race resets the lineup.
- Changing guns keeps the clip, reload and firing cooldown. Each projectile keeps the damage of the gun that fired it. The lower-right HUD shows each unlock and the selected gun’s role.
- **Twin against 120 health** (same day: "with the extra health … the twin blaster needs to compensate"): 14 pulls to a clip (6 before), one every 0.15 s (0.2), 8 a shot (7) and 1.6 s to
  reload (1.8). Eight pulls that hit wreck a car, so one clip does it even when nearly half miss. A half-used clip fills after 1.2 s without firing. The clip stays: it is what keeps it from being a
  spray of shots, which spoiled an early version. Shots keep the car's own speed (point at a car and you hit it).
- **Clip and health at the car** (the owner, 2026-12-23: ring and badge chosen from three of each, played over real footage). A ring round
  your car has one piece for each shot, and fills in white as it reloads (`gunmarks.js`). A badge jumps out
  over the car when you wreck someone. A thin white circle blinks inside the ring while nothing can hit you.
- **Health is 120** (`BODY` in `body.js`). A hit does nothing to the driving. At nothing the car spins for 1.1 s and comes back whole,
  2.5 s untouchable. Yours always shows as a bar above the ring (under it, it could not be seen); a small bar shows over a rival that has lost some; under 35 it smokes.
  Scripted races on Hard have the player wrecked about 2.4 times and each rival 1.1 to 1.6 times.
- The **shortcut gate** carries a pink symbol. It takes three pulls that hit, counted for everyone, and then stays open for 9 s.
  Nothing shuts one road and opens another in one shot (asked for that way, 2026-12-23).
- **Nothing to pick up** (the owner, 2026-12-25): hay and the repairs on the road were "too much mental load". Crates, tyres, oil and perk
  signs went before them. A race asks you to drive, pick a road and hit people. Health comes back only with a wreck.
- **Shortcuts** are found by `findCut()` in `course.js`: a straight lane across a loop of the road, clear of other road, with no sharp turn at either end.
  About two made tracks in three have one.
- **Rivals** shoot at whoever they pick at random, not at someone just hit, and now and then at the gate. They take an open shortcut about two times in three, and sometimes miss the turning.

### Most Wanted

In a race with guns and at least two entrants, open a three-second lead to draw a pursuit. The server compares
second place with the leader’s progress three seconds earlier. Small gaps on very slow sections are exempt.
The hunters leave when the gap falls below about a second and a half, the leader spins or changes, or someone finishes.
A solo time trial and a battle never start a pursuit.

- The stars beside your place count up from a single Interceptor to a local attacker, then two staggered attackers.
  A long lead on the final lap can bring out the Warden, a six-wheeled armoured truck with twin cannons.
  The threat builds faster on Hard and Brutal. There is a break between waves.
- A red warning marks the lane for 0.85 seconds before firing. Change lanes, hit the incoming shot once,
  or destroy its source to clear that attacker's shots and earn a short boost. Aim at the ground ring under a flying target.
  The usual blasters and reload apply. There are no extra controls or pickups.
- Picnic Park has a balloon dropping bombs, Palm Bay a speedboat firing from the water, Timber Valley a logging truck,
  Driftwood Coast a helicopter firing across three lanes, Pinewood Pass a snowplough and Lantern Loop a firework truck.
  The Interceptor fills in on inland sections of Palm Bay and on generated courses.
- In a Chaos event, shoot a saucer's light or the shadow of a falling meteor to take it out before it hits.

`pursuit.js` runs the encounters. `pursuitview.js` draws the vehicles, warnings and projectiles. `wire.js` shares the
active attackers and their shots so a client can predict movement while the server decides who is in the lead.

### What was taken out
Four shops came and went (46 parts with coins and prices; one pick of eight cards; a garage with three parts; weapons lying in the arena). The owner found each of them overwhelming, and the
simplest version is the one that was asked for in the end. Worth keeping from them:
- **Low mental load comes first:** a race asks you to drive, pick a road and hit people.
- **Learning to hit with one gun** is the skill the owner likes. Aim that does the work for you (lock-on), or a gun that is hard to use (the mortar), was not.
- **A small gain isn't noticed:** the first engine upgrade was 1.6% more top speed.
- **Built into every car** (`BODY.ease`): 10 to 18% off what storms, holes and lightning do. Never the dry handling.
- **Watch the balance:** measure damage from health lost, once a step, not per hit.
- **What is coming and how you stand** (asked for 2026-12-24): the map before a race and the result have the cup's three races and the standings.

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
Pinewood Pass, Lantern Loop). Quick Race starts the Sunny cup the first time. Each map can also be raced alone, with its best time kept.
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
**Every storm or event is something to dodge, or something that hides the road** (the owner, 2026-12-27). Wind was neither, so the Sandstorm and the Autumn gale are gone. Three are left:
thunderstorm (dodge the lightning and the puddles), fog and blizzard (both hide the road).

Asked for by the owner after seeing No Plates (2026-12-23), which has seasons and weather; a storm arriving mid-race is our own. Picked from
mock-ups: "a real change" to the driving. Rules and every number are in `storm.js` (`STORMS`, `WEATHER`).
- **In a cup, one storm for all three races**, picked by chance from the storms of its maps (the owner, 2026-12-25: chaos should build from race to race, not from lap to
  lap). It is there from the start and stays the same all race: 25%, then 65%, then full strength (`STAGES`). The race chips say Gentle, Stronger, At its worst. The table below
  is what each map brings on its own.
- **In a race on its own, lap one is always dry**, driven to the hundredth as it would be without a storm. Near its end a message names what is coming. The storm
  builds to about half through lap two and to full strength early in lap three. It follows the leader's distance and never eases.
- A storm takes the place of the oil, tyres or strips that land on other tracks: one surprise at a time.

| Map | Storm | What is special |
|---|---|---|
| Picnic Park | Thunderstorm | Puddles slow you; lightning marks a spot for 1.5 s, then strikes it |
| Palm Bay | Thunderstorm | As Picnic Park, on sand and beside the tide |
| Timber Valley | Fog | As Driftwood Coast, without the lighthouse |
| Driftwood Coast | Fog | Lies in banks with clear road between. In a bank you see a little way, and no gun's aim bends towards you. The lighthouse beam goes round and shines through |
| Pinewood Pass | Blizzard | Fresh snow is deep, slow and the slipperiest; where cars have been it is nearly dry for about 38 s, so whoever leads ploughs for the rest. It hides the far half of the screen (since 0.39.0) |
| Lantern Loop | Thunderstorm, at night | As Picnic Park, by headlights |

- **What it does to the car:** at full strength the grip is 26 to 48% of dry, a drift holds less, cars pick up speed more slowly, and a slide
  gives back less of its speed (`carry`). That last one is what costs time: less grip alone cost a good driver about a second a race, and 0.17.0 made
  it five or six after the owner asked for tougher. Drifting is still the way to win (a test checks every map). The dry handling (`KART`) is never changed.
- **What you see is what the car feels:** puddles and cleared snow are one small picture (`mask`), written by the rules and drawn on the road by
  `land.js`. A puddle never covers the whole road.
- **Each storm should have a trick that counts** (the owner's picks, 2026-12-24, after a page that measured them): following
  tracks in the snow saved 0.5 s, which didn't matter. Now it is 2 to 4 s. The last lap costs a scripted driver 2 to 8 s against the dry.
- **Rivals see no more than you** (same day): in fog, dark and snow (`dim`, `blind`) they ease off sooner, wander and miss more bends.
- **The fog is one coarse picture** (`haze`), read by the rules (`fogAt`, `hidden`) and drawn by `land.js`, like the puddles.
- **Fair to see:** cars show a little through fog, the ramp stays clear of snow, and rivals steer round the same lightning and puddles. Reduced shake also softens the flash.
- Surprise cup tracks have one about half the time, chosen by their setting.
- Settings → Driving → Storms in cups turns them off. Best times with and without are kept apart.

## Day and night
**Every map can be raced by day or night, in any storm, any event or none, and so must every new one** (the owner, 2026-12-25). The hour is a matter of its own (`HOURS` in `storm.js`,
`world.hour`), laid over whatever the storm does to the light (`NIGHT` in `land.js`).
- `newWorld({ storm: 'snow', hour: 'night', event: … })` sets any of it up on any track. A map's own `storm` and `hour` in `tracks.js` are only what it brings when nobody chooses.
- `test/hours.test.mjs` reads the list of maps and races each in all seven skies, half of them by day and half by night, so a new map is checked by being in the list.
- At night everyone has headlights, and rivals see about half as well. How a car drives never changes with the hour.
- A cup is all day or all night: the hour of the map that lends it its weather, or one time in three for the Surprise and Chaos cups. The old Night storm is now a thunderstorm at night.

## Races of your own
The owner's pick of three working mock-ups (2026-12-25): one live picture. On 2026-12-26 it became one picture with *Change* asking a question at a time; the owner hated that way of setting up a game, so the rows are back (0.38.0). **Leave them.**
`single.js` has what can be chosen, `live` in `menus.js` draws it.
- **Race** (title screen): rows over a picture of that very race: map, time, sky, difficulty. **Start race** is in hand when the screen opens, so it is one press to the last one again.
  A battle has the same rows.
  Sky is clear, a storm or a disaster, never two at once. The weather builds up from lap two, as before. A map picked from a cup comes with its own hour and storm.
- **Surprise me** changes map and sky for others, and the hour by chance. It is a button in a corner of its own, and Y.
- **Your cup** (last card of the cups): the same screen with one more row, for which of the three races is in hand. Each has its own map, hour and sky, gentle in the first race and at its worst in the
  third, for points.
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
- **Crown Battle uses the race Twin only** (the owner, 2026-12-28): 14 pulls, then a reload, the same harm. For two days before that battles had a gun without a clip, slower and harder, because reloading was
  annoying with the old six-shot clip. `test/battle.test.mjs` fires both side by side, so they can't drift apart.
- **Setting it up** is the same screen as a race's: arena, time, sky, Surprise me. A storm or disaster builds up as it goes, by the
  points of whoever leads, and every sky works in every arena at either hour.
- **On screen:** four points along the top, always in the same order, a gold edge round the carrier's; an arrow at the edge of the screen, in the carrier's colour, when
  the crown is out of sight; the arena, its water and the crown on the small map. No place, lap or time. From 45 points the music speeds up.
- **Split river** has one wide bridge and two pairs of ramps: 400 or faster flies over, slower gets wet.
- **A new arena** is one entry in `DRAWN`: its size, blocks, water, jumps, strips and where the crown starts. To the rest of the game it is a track. Then run
  `test/take-pictures.cjs skies:<arena>`; the tests ask for the pictures and play it out under every sky.

## Racing together
Asked for by the owner on PushPlay's dedicated server (2026-12-23), on the title since 0.42.0. The owner picked the screens on 2026-12-29: a fourth picture on the title, two pictures to get into a room, and in the room "the rows you know".
- **Screens** (`rooms.js`; all of them are `state.screen` `lobby`): *Quick race* takes any open room or opens one. *With friends* hosts a room or asks for its code
  (the owner, 2026-12-29: joining friends takes the code, and the host's has to be easy to share): four letters turned with up and down, or typed on a keyboard. The code is on a gold card in the room until the first game starts.
  In the room the first row is *Game*: a cup, a race, a battle or a boss challenge, and the rows of that one follow, with who drives what beside them. Whoever opened it chooses and starts, once there are two; the others see the same rows without
  arrows. After the result everyone goes back to the room. If whoever chose leaves, the next takes over on a game server; on the relay the room closes, and the screen says so.
- **Private** (`line.js`): the servers have no word for it, but the relay's quick match only takes rooms of the size it asks for. So a room among friends asks for five places, and the fifth to come is turned away
  by their own copy. **PushPlay's game server does not look at the size**: before this game moves there, its quick match has to, or strangers land among friends.
- **A cup together** is three races with the same people in the same cars; the server keeps the points (`state.cup`). The leader starts the next race from the result. Whoever leaves keeps their place in the table, driven by the
  computer. Nobody can come in once a room has started its first game: neither server lets them.
- **Boss Challenge together** (the owner, 2027-01-01; picked from mock-ups: glass ghosts, small cards, a game of its own in the room and a finale for a cup). It is opt-in: nothing else in online play changes.
  - Everyone starts at the same moment with the same three weapons, each against bosses of their own. Nobody can touch or help anybody. Quickest time wins.
  - On the road the others are **glass cars** with a name tag, fainter the closer they are to yours, and dots on the small map. In a fight they are not there.
  - Down the right is a small **card** each, all the way from the line to the finish: place, name, stage and a bar. They sit under the pause button (the owner: the first ones took too much of the screen; then, 2027-01-01: always
    there, on the road too).
  - When a rival beats something a **strip over your own car** says who and what for 1.6 seconds, so you need not look at the cards (the owner picked it from four, 2027-01-01). One at a time; it goes under the car where the car is
    near the top, and what you earned yourself goes above it.
  - **Boss finale** is a row of a cup in a room: None (what it starts on), Icebreaker or King Claw. It is a fourth round for the same points. Cups played alone have none.
  - Pausing does not stop the clock with other people. A copy that was hidden or slow makes up what it missed with nobody at the wheel.
  - It ends when every person is in, or 90 s after the first. Whoever leaves has their run finished by the computer, from where it was. A lost connection keeps the run for a minute first, as in a race.
  - **Each copy drives its own run and says how it stands** (`bossrun.js`, thirteen numbers, 20 times a second); everything else online is decided in one place, but two worlds that never meet need no referee.
    `server-rules.js` runs the computer's drivers, keeps the clock and refuses what cannot be: going back a stretch, or a time the clock does not allow.
- **What was raced last** in a room of the player's own is kept in `save.data.room`. Difficulty there is the room's, not the player's own.
- **Where it runs:** the relay, until the game server has this game: then the same version goes there, with nothing to change here.
- **One decides:** `server-rules.js` runs the very rules of a race alone (`combat.js`) and takes only presses from the players, each with the step it belongs to. PushPlay's game server runs
  that file, so nobody has a head start; where there is none (the relay), the copy of whoever hosts runs it.
- **Your car answers at once:** every other copy keeps a world of its own, made from the same setup, and runs it ahead of the news by about as long as a press takes to get there
  (`online.js`). When news comes it goes back to what was decided and through the moments since again. **The driving is never softened to hide the line.**
- **Measured** at 120 to 180 ms there and back: the own car is put right by less than a unit 95% of the time (a car is 54 long), the others by 3 to 12, and they glide.
- **What is sent** (`wire.js`): the cars and clocks 30 times a second; anything that comes and goes (shots, meteors, cracks) once when it is new and once when it is gone. About 20 KB a second to
  each player with every car firing, 10 back. A clock that runs is sent as the moment it ends.
- **A new field on a car or in the world** has to be sent or listed as `LEFT`; `test/online.test.mjs` fails until it is. Whatever falls by chance in the rules needs `!w.guest`: a copy never decides.
- **Whoever falls silent** for 0.6 s is driven by the computer until they are back, for a minute; whoever leaves, to the end. The race waits up to 12 s for the slowest copy to build the road, and
  ends 20 s after the first is in.
- **Several races at once** in one process: every rule reads the track in hand, so `enter(w)` puts a world's own in place before a step; what is worked out from a track is kept (`ofeach.js`).
- **To try it here:** run PushPlay's game server with `server-rules.js` (`apps/game-server/README.md`), or `pushplay dev` alone for the relay, and open two windows.

## Difficulty
The owner beat the rivals every time (2026-12-24). Measured, a scripted driver won 16 races of 17: rivals gave away up to 12% of their speed whenever they were ahead.
- **Three levels** (`LEVELS` in `race.js`; Settings → Driving → Difficulty): Easy is the game as it was, Hard is what it starts on, Brutal is for when Hard is won too often. The same scripted driver
  comes second or third on average on Hard, and third on Brutal (`test/levels.test.mjs` holds the order).
- **What changes:** the rivals' speed, how far they wait, how well they drift and shoot, how often they go for the leader, what your car suffers, how long a wreck takes, and how
  often an event strikes. From Hard on, running into a barrier hurts.
- **Rivals in Boss Challenge** (`bossbot.js`) drive the real course and fight the real bosses with the same controls you have; no time is made up. The level sets their pace, aim, how many flags they go for and how well they dodge,
  never the boss or your car. Each wreck in a fight makes them more careful, so everyone gets there. Measured, King Claw then Icebreaker: Easy 127 to 198 s and 100 to 201 s, Hard 101 to 152 s and 69 to 113 s, Brutal 90 to 134 s and 63 to 96 s.
  *Rivals* (none to three) and *Difficulty* are on the boss's own screen, and are the same as in Settings. Practice has no rivals.

## Menus
The owner picked "Race day" from four looks, with "cards side by side" for the cups (2026-12-23): slanted panels, big italic Archivo, red, gold and dark
violet, and pictures from the game. `menus.js` draws them; every one is still a `menu.js` menu, so any controls work.

- **Calm** (the owner, 2026-12-26: the menus had become crowded and overwhelming). A screen asks one thing; what isn't needed to answer it isn't there. Before adding a row or a
  line to a screen, look for where it could go instead.
- **Title.** Boss Challenge opens a choice between Icebreaker at Pinewood Pass and King Claw at Palm Bay. Cup Series, Single Race, Crown Battle and Online each have fixed artwork. Quick Race starts the last setup. Settings and Quit sit along the bottom.
- **Settings → Driving** holds difficulty, steering, guns, storms and rivals. They are the game's own saves, so the
  screen is made afresh whenever it opens.
- **Cups → a cup's races → the map → the race.** A cup opens on *Race the cup*; its three maps beside it can be raced alone. The Surprise cup goes
  straight to the map screen, with the new track's outline.
- **Before a race** (`map`): a picture of the track, its name, which race it is, the weather and Start. The standings are on the result. The next track is
  built while it shows (`keepLaying`, `layScene`), so starting rarely waits.
- A red and gold sweep covers the change into a race, and stays, moving, until the road is built and its first pictures are drawn. **Starting must never stop the game:** nothing may build
  a road in one go while a player waits (`keepLaying` in `game.js`; a battle once froze for seconds, 0.36.0 and 0.37.0). `test/scene.test.mjs` builds every map and arena: whatever a map gets, the other places must do without it.
  Without a graphics chip (PushPlay's own check runs that way) the first picture of a race took five seconds; there a new place now shows two kinds of thing more in each picture until it is whole (`unveil` in `view.js`).
- **When something goes wrong** the game shows what, goes on if it can, and returns to the title if it can't (`trouble`).
- Pictures are in `pictures/`, taken from the game by `test/take-pictures.cjs`. **Take them again when a map or the look changes.**

## Which way round
Every race goes clockwise (the owner, 2026-12-23). A track drawn the other way is turned over, left for right (`mirror`), rather than driven backwards, so its
bends, forks, shortcut and balance are exactly those it was picked for.

## Hills and cliffs
Picked by the owner from three mock-ups (2026-12-23), after No Plates. `hills.js` gives one height for every spot of a track, worked out from the roads:
- **Each road has a flat ledge; where two ledges differ there is a cliff between.** Waterfalls run down the tallest that are clear of roads and landmarks.
- **The land climbs away from the camera**, so cliff faces show and no road is ever hidden behind one. A test checks every road on the six maps and three others.
- **Rules stay flat.** Positions, shots and hits are on the plane as before. A slope only changes top speed by up to about 8% and pick-up by up to
  about 20% (`HILLS`), and grip never. Drifting still beats full stick by as much.
- **How it is drawn:** the height is a small texture, and `land.js` lifts every corner of everything, shadows included, in the graphics chip. Mouse aim
  follows the line of sight down to the land.
- The six maps and the Surprise cup have hills. Arenas are flat.
- **Richer ground:** meadows, grass, stones, and rubber from old races, on every track. Flowers and grass are left out on Low graphics.
- Stretch: roads that cross over each other, as in No Plates. That needs new tracks, and a rule for which level a car is on.
- **Anything painted on the road must use the road's own triangles** (`strip` in `scene.js`, with the same edges): a flat sheet, or finer squares, has the road coming through it. The start line is the
  example, and `test/line.test.mjs` measures it on every map.

## The Surprise cup
For a change: three races by the drift race's rules, each on a track from the list of about 300 good ones, 10, 7, 4 and 2 points, level points settled by the last race.
- **A different track every race.** `maker.js` turns a number into a track: a random branching shape on a grid, the road round its outside,
  every row and column pushed to and fro so that it weaves. It throws away any that come near themselves, are too tight or short, or
  have no straight for the start or one longer than 125 points. A lap is about 17 to 28 s. About half have a ramp. The setting and name come from the
  number too. `test/cup.test.mjs` checks 24 of them, and that drifting beats full stick there.
- **Surprises.** On tracks without a storm: when the leader starts lap two, and again on lap three, four patches of one thing land: oil (little grip for a moment), loose
  tyres over half the road, or boost strips. Two different ones a race, and the first stays. Never close ahead of a car, and a
  jump clears them. Numbers are in `RACE`.
- **Rivals** are dealt the three skills afresh each race, with a little luck on top, and miss a bend now and then. On a new track
  they are slower than on the set maps, and slowest in the first race, because the player is still learning the road.
- Stretch: a cup number to share with a friend, cars or liveries to win, more surprises (rain, a gate that opens a shortcut).

## The drift race
Three laps, up to three rivals. `race.js` holds the rules and every number (`RACE`, `SKILL`); the
handling is `KART` in `sim.js`, whose `feel` replaces the shared numbers.
- **The rule it stands on:** drifting well must clearly beat holding the stick at full. `test/race.test.mjs` holds that. Lap times of the
  scripted drivers on the first track it was tuned on: full stick 30 s, braking for bends 29.5, holding the drift button for ever 27.4, drifting well 23.7.
- **Why drift:** at speed the car pushes wide of the bends. In a drift it turns more than twice as hard. The boost charges by how hard
  the car is turning, so weaving down a straight earns little.
- **Boosts** come in three stages (0.4, 0.8 and 1.25 s of full charge). The smoke, a rising note and a buzz
  all say which. Boosting again within 0.7 s of the last one ending is a chain, up to four, each a little faster.
- **The jump** stands on the only straight. Quick cars fly, can barely steer in the air, fly over others, and get a short boost if they
  come down on the road. There is room to drive round it.
- **Slipstream:** close behind another car is up to 9% faster.
- **Rivals** drift by the same rules with a slower car (`SKILL.top`), drive round each other, ease off ahead of the player and hurry
  behind. An average scripted driver comes third or fourth within a second or two; a sharp one first to third; full stick is always last.
- Countdown, place, lap and time, then a result with Race again. R or View restarts at once. Best race time is kept per steering style.
- Stretch: a ghost of the best race.

## Tracks
`TRACKS` in `sim.js` has every one by its id: the set maps and the made-up tracks from `maker.js`, the arenas from `arenas.js`. Each is a list of points 10.6 apart. Tests check
that a road never comes close enough to itself to touch, and that rivals can lap it.

`course.js` finds each track's other roads and its shortcut: a dirt lane between two gates, solid until someone shoots the gate open. A lap through it counts (tests drive them
shut and open). `combat.js` puts a race together out of all these and steps it.

## Look and sound
- **Reference:** Circuit Superstars, asked for by name. Taken from it: low-poly 3D, a camera tilted 52 degrees
  from flat, purple-tinted asphalt, warm sun with purple shade, orange run-off, stubby touring cars and a
  busy trackside. The tracks, cars, sponsors and scenery are our own. Camera and car were chosen from
  mock-ups (2026-12-22).
- **Settings**, one per track, in `SETTINGS` in `scene.js`: a summer circuit, dirt among pines, a seaside, or dusk.
- **How it is drawn:** three.js, kept in `vendor/three` so the game needs no build step. `models.js` makes
  every model from simple solids, `scene.js` lays a track out and bakes all that stands still into one mesh
  per square of land, `view.js` draws what moves. About 110 draw calls and 160,000 triangles a frame. The build machine draws without a graphics chip and has 15 s to take its picture: after adding scenery, compare frame times with the last release in the `bare` quality.
- **The camera's angle never changes the rules.** Sticks and mouse are turned from screen to track
  (`onTrack`, `toTrack`), so shots go where the thumb points on the screen. Nothing tall may hide the road or the gate: `room()` in `scene.js` checks.
- The Graphics setting changes sharpness, shadows and smoke. Shadows are off on Low. With no graphics chip
  (such as the build check's machine) the game draws a bare picture whatever the setting; `?graphics=high`
  overrides that for taking pictures.
- Menus: "Race day", our own (see *Menus*), accent `#ffcf33`; Settings is the kit's console screen in the same colours and letters. Cover title: Archivo, as in the menus.
- **Name:** Loose Cannons (the owner, 2026-12-29); until then Top-Down Racer. Its id and its repository followed on 2026-12-29 at the owner's word,
  knowing that PushPlay takes a new id for a new game, so that saves from before 0.45.0 stay with the old one.
- Cover and hero (`art/`) are the game's own scene, closer up: the gunfight in the bend, which the owner picked from five.
  The page's pictures are the running game with `?graphics=high`, paused on a staged moment: `pushplay screenshots`
  can't be used, because it gets the bare picture.
- **Sound: Race day** (the owner's pick of four sets, 2026-12-23): real recordings for guns, metal, wood, doors, water and thunder, with air and notes
  made in code under them (`sound.js`, cut from `sounds/race.wav` by `sounds/cuts.js`). Every event is one row in its table. Your own engine is
  three recordings crossed over by revs, through four gears, with the tyres' squeal over it; on from the start, off in Settings.
- **The mix**: effects go through one limiter, so a pile-up never crackles. A sound that holds (engine, rain) sits well under the short ones. The engine
  has little below 230 Hz, which a handheld's speakers lose anyway. Far-off sounds are quieter and duller; past 28 at once only near ones play.
- **Storms** each have their own wind, and rain and night a rain recording.
- **Music** (`music.js`): Funked Up in the menus, Fever Stadium in a race and its faster version on the last lap. It sits under the effects, dips
  for a wreck or an explosion, and stops in a pause, going on from the same place.

## Changelog
- **0.53.1** keeps the rival cards up for the whole run, and says over your car when a rival beats something.
- 0.53.0 adds rivals to Boss Challenge, alone and online: glass cars on the road, small progress cards in the fights. Rooms get Boss Challenge as a game, and cups there can end with a boss.
- 0.52.0 adds a three-light start and rewards over the car. Both lake routes can collect every flag. The Alpha bites, and Icebreaker feints, dives faster and needs a direct pillar impact to expose its throat. Breaking the fin earns a longer stun.
- 0.51.0 adds the boss picker, a longer look at the weapon draw and a rolling finish. Pinewood Pass trades bullseyes for downhill slalom flags and shootable lake shortcuts. In Wolf Hollow, intercept the Alpha and interrupt its howl to stop a volley. The exit opens as soon as it falls.
- 0.50.0 adds Pinewood Pass to Boss Challenge. Cross frozen lakes, break up a wolf pack and bait Icebreaker into crystal pillars.
- 0.49.0 features Boss Challenge, gives each mode its own cover and adds shared lap weapons to armed races and cups.
- 0.48.1 brings the second charger and the ranged crab into the fight earlier, keeping the opening grab readable.
- 0.48.0 adds King Claw’s reinforcements and deals a fresh pair of specialist weapons alongside Twin Blaster each run.
- 0.47.0 adds a shared daily weapon draw to Palm Bay Challenge. The Twin Blaster stays available alongside two picks from Scatter, Harpoon, Vulcan and Flak.
- 0.46.0 adds Most Wanted pursuits and shootable saucers and meteors.
- 0.45.0: The game's id is `loose-cannons`, and so is its repository. Fixed: on a slow machine the sweep into a race stood still in plain red; it now says Get ready until the race shows.
- 0.44.0: A new name, Loose Cannons, with a new cover and hero.
- 0.43.0: Rooms among friends take a code to join, shown large to whoever hosts; and a room can play a cup, a race or a battle.
- 0.42.0: Play online: quick races and rooms with friends, up to four, in races and battles. The kit's `lobby.js` is replaced by `rooms.js`.
- 0.41.1: Groundwork for racing together: several races at once, more people than one in a race, and a copy that runs ahead of the line. Not on any screen yet.
- 0.41.0: The practice tracks are gone, and with them the old weapons, crates, signs, shields, blocking, shoving, handling presets and their buttons. Races and battles drive exactly as before.
- 0.40.0: The gun in a battle is the same as in a race, clip and reload too. The start line is whole on every map: where the road bends with the land it had been partly buried, worst on Picnic Park and Lantern Loop.
- 0.39.0: Simpler, as the owner asked: twin blasters for everyone and nothing to pick, find or grow. They fire faster, hit harder and hold 14 pulls instead of 6. The Sandstorm and the Autumn gale are gone (Palm Bay has rain, Timber Valley fog; best times in their old storms were cleared) and the blizzard hides more. Practice tracks keep the old ways to fight.
- 0.38.0: The list for setting up a race, cup or battle is back (*Ready to go* was hated), with Surprise me in its own corner. Battles run again: the arenas had no moving scenery, and the new kind on the maps stopped every picture. Starting no longer freezes while the road is built. The sky chosen for a battle is always the one that comes.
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

Procedural races and battle arenas keep their own layouts.

For a playtest, ask drivers to describe the bend they remember after one lap without showing the map name. On the next lap, watch whether they change line before the HUD cue. If Driftwood still blends into Palm Bay, try a sweeping lighthouse beam synchronized to the charged turns. These are playtest ideas.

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
