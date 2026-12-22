# Top-Down Racer

A handling test for a top-down racer with kart elements: one car, one track, three ways to steer
and five numbers to tune, played on a Steam Deck through PushPlay. It is not the game yet; what it
is for and what is still undecided is in [DESIGN.md](DESIGN.md).

- `sim.js`: the handling numbers, the track and the physics step. `view.js`: the drawing.
  `controls.js`: controller, keyboard and mouse. `game.js`: the screens.
- `node --test` checks that the handling hasn't changed by accident.
- Every push to `main` is built and published for PushPlay by the PushPlay workflow.
