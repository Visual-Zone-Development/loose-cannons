# Top-Down Racer

A handling and weapons test for a top-down racer with kart elements: cups, single races, battles for the crown, four more tracks, up to three rivals,
three new ways to fight beside the old guns, and a car you can tune, played on a Steam Deck through PushPlay. It is not the game yet; what it
is for and what is still undecided is in [DESIGN.md](DESIGN.md).

- `sim.js`: the handling numbers, the tracks and the physics step. `combat.js`: shields, blocking, the old guns,
  perk signs and rivals. `race.js`: the drift race. `ways.js`: forks in the road. `tracks.js`: the set maps, the cups and the list of good tracks. `guns.js`: guns, health and the shortcut's gate. `maker.js`: new tracks for the cup. `storm.js`: the storms' rules, and day and night. `single.js`: races of the player's own. `battle.js`, `arenas.js` and `arenascene.js`: Keep the crown, the arenas and what stands in them. `hills.js`: the height of the land. `tools.js`: power shot, traps, lob and shove. `course.js`: where signs, crates, traps
  and shortcuts stand. `scene.js`, `models.js`, `landmarks.js` (the set maps' landmarks and roadside things), `land.js` (draws hills and weather), `view.js`: the 3D
  drawing.
  `controls.js`: controller, keyboard and mouse. `game.js`: the screens. `menus.js`: how the menus look, with their pictures in `pictures/` (`test/take-pictures.cjs` takes them again).
  `parts.js`: the weapons and car parts and what they do. `carparts.js`: what they look like, and the garage. `events.js`: the Chaos cup's disasters, drawn by `eventview.js`. `shop.js`: which three parts are on offer before each race. `gunmarks.js`: the ring of shots round the car and the badges over it. `sound.js`: every sound, from recordings in `sounds/` and notes made in code. `music.js`: which tune plays when, from `music/`.
- `node --test test/*.test.mjs` checks (without the file names it also takes every picture again) that the handling hasn't changed by accident, and the fighting rules.
- Every push to `main` is built and published for PushPlay by the PushPlay workflow.
