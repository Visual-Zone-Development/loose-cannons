# Top-Down Racer: handling test

> One car, one track, three ways to steer. Find the handling that feels right before building the game around it.

*Status: a handling test, not the game · Version: 0.1.0*

There is no scoring, no rivals and no items here on purpose. The car's feel is judged first, alone.

## The game this is for
A top-down racer with kart elements, played on a controller: one stick moves the car, the other aims
attacks. Driving skill comes first, items second. References: GeneRally and Circuit Superstars.

## Open decisions
| Decision | Options | Where it stands |
|---|---|---|
| Steering style | Point and go / Point to steer / Classic | Open: this test is to choose it |
| Handling | Grippy / Balanced / Slidey, or custom numbers | Open: this test is to choose it |
| Players | Solo, shared screen, split screen, online | Open; camera and track size follow from it |
| Race length | About 1, 3 or over 5 minutes | Open |
| Hit strength | Lose some speed / spin for a second / wreck and respawn | Open |

## Controls
| Controller | Point and go | Point to steer, Classic |
|---|---|---|
| Left stick | Steers and sets speed | Picks the direction / turns the car |
| RT | Fire | Accelerate (analogue) |
| LT | Drift | Brake (analogue) |
| LB | Brake | Drift |
| RB | – | Fire |
| Right stick | Aim | Aim |
| Y / X | Next steering / next handling | same |
| View / Start | Back to the start line / pause | same |

Keyboard: WASD or arrows, Shift drifts, F or click fires, the mouse aims, Space accelerates (Point to
steer), 1 2 3 pick the steering, H the next handling, R the start line, Esc pauses. Without a mouse the
car fires straight ahead.

**Inputs:** `gamepad` and `keyboard` each play everything alone. A mouse only aims and touch can't
drive, so neither is listed, and the title screen says a controller or keyboard is needed.

## Handling
- `sim.js` holds every number (`TUNING`, `PRESETS`) and one fixed step of 1/120 s. It came from the
  design page unchanged; `test/sim.test.mjs` holds the end states that prove it. A deliberate change
  to the handling means updating those numbers in the same commit.
- Pause → Car setup changes grip, grip in a drift, turning, acceleration and top speed, and is the
  place to read the values out. Changing one makes a fourth handling, Custom, which is kept.
- Best laps are kept per steering style and handling. A lap during which either changed isn't saved,
  and changing a Custom number clears Custom's best laps.

## Look and sound
- Bright toy circuit: grass `#86c95c`, asphalt `#5a5e68`, kerbs `#d9301f` and white, car `#ef4330`,
  sparks blue, orange, purple by drift stage. Drawn in canvas 2D, no image files.
- Menus: the kit's console template, accent `#ffcf33`. Cover title: Russo One.
- Cover and hero (`art/`) are the game's own drawing code, closer up.
- Short sounds for hits, boosts, shots and laps. Engine and tyre sounds are off until turned on in
  Settings, so the handling is judged without them. No music.

## Changelog
- 0.1.0: The test track, playable on a controller through PushPlay.
