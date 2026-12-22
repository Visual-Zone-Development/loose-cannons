# Top-Down Racer: handling and weapons test

> Four tracks, up to three rivals, five weapons. Find the driving and the fighting that feel right before building the game around them.

*Status: a test, not the game · Version: 0.5.1*

There is no scoring and no race on purpose. Rivals exist so shields and weapons can be judged, and can be turned off to judge the car alone.

## The game this is for
A top-down racer with kart elements, played on a controller: one stick moves the car, the other aims
attacks. Driving skill comes first, items second. References: GeneRally and Circuit Superstars.

## Open decisions
| Decision | Options | Where it stands |
|---|---|---|
| Steering style | Point and go / Point to steer / Classic | **Point and go**: it felt good on the Deck. The others stay in the menu for now |
| Handling | Grippy / Balanced / Slidey, or custom numbers | Open: this test is to choose it |
| Weapons | Scatter, rocket, bouncer, mines | Open: which ones stay |
| Aim help against cars | Off / Light / Full | Off to start with: shooting was too easy with it. Being tried |
| How the blaster refills | Reloads when empty / slow recharge / drift to refill | Open: this test is to choose it |
| Players | Solo, shared screen, split screen, online | Open; camera and track size follow from it |
| Track length | About 15, 40, 57 and 82 seconds a lap | Longer was asked for after 0.3.0; which length suits is open |
| Race length | About 1, 3 or over 5 minutes | Open |
| Hit strength | Lose some speed / spin for a second / wreck and respawn | Being tried: shields first, then a one-second spin |

## Controls
| Controller | Point and go | Point to steer, Classic |
|---|---|---|
| Left stick | Steers and sets speed | Picks the direction / turns the car |
| RT | Fire | Accelerate (analogue) |
| LT | Drift | Brake (analogue) |
| LB | Block (pulling the stick back hard brakes) | Drift |
| Left stick click | – | Block |
| RB | Fire the extra weapon | Fire |
| Right stick click | – | Fire the extra weapon |
| D-pad | Pick an extra weapon | same |
| Right stick | Aim | Aim |
| Y / X | Next steering / next handling | same |
| View / Start | Back to the start line / pause | same |

Keyboard: WASD or arrows, Shift drifts, F or click fires, the mouse aims, Space accelerates (Point to
steer), 1 2 3 pick the steering, H the next handling, E fires the extra weapon, Q picks one, C or a right click blocks, R the start line, Esc pauses. Without a mouse the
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

## Tracks
`TRACKS` in `sim.js`, picked on the title, which shows the chosen one being driven. The Test loop is the
track the handling was tuned on and never changes. Lakeside, Forest run and Grand tour are each a list of
corners; the game spaces the points evenly, opens up any bend too tight to drive and places the signs,
crates and trees. Tests check that a track never comes close enough to itself to touch and that rivals can
lap it. Best laps are kept per track.

## Fighting
`combat.js` holds every number (`FIGHT`) and wraps the driving without changing it: with no rivals the
car moves exactly as in `sim.js` (a test holds that). First guesses, to be tuned from play:
- **Shields:** three. A hit takes one; at none, the next hit is a one-second spin, then full shields and
  two seconds untouchable. Unhurt for five seconds, they start to come back. A third of a second's
  grace after each hit stops one burst taking them all.
- **Blaster** (always there): six shots, refilled one of three ways, chosen in Car setup. The reload also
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
- Shields are a small ring in three pieces close around every car, white while nothing can hit it. The two weapons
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
  per square of land, `view.js` draws what moves. About 60 draw calls and 100,000 triangles a frame.
- **The camera's angle never changes the rules.** Sticks and mouse are turned from screen to track
  (`onTrack`, `toTrack`), so shots go where the thumb points on the screen. Signs stand where they cover the
  spot a shot must reach. Nothing tall may hide the road or a sign: `room()` in `scene.js` checks.
- The Graphics setting changes sharpness, shadows and smoke. Shadows are off on Low. With no graphics chip
  (such as the build check's machine) the game draws a bare picture whatever the setting; `?graphics=high`
  overrides that for taking pictures.
- Menus: the kit's console template, accent `#ffcf33`. Cover title: Russo One.
- Cover and hero (`art/`) are the game's own scene, closer up.
- Short sounds for hits, boosts, shots and laps. Engine and tyre sounds are off until turned on in
  Settings, so the handling is judged without them. No music.

## Changelog
- 0.5.1: Smaller shield rings.
- 0.5.0: The race is drawn in 3D from a tilted camera, each track has its own setting, and a map shows the whole track.
- 0.4.0: Three longer tracks, picked on the title.
- 0.3.0: No aim help against cars, a timed block, signs that give perks, and rivals who swerve, block and go for the signs.
- 0.2.0: Rivals, shields, the blaster's reload, and four extra weapons.
- 0.1.0: The test track, playable on a controller through PushPlay.
