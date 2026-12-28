// Run with: node --test
// The handling is what this game lives by, so these fail if the physics changes by accident.
// The end states are those of 0.40.0, whose physics came unchanged from the design page the driving was first tried on.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import '../maker.js'
import { KART, at, clamp, dirAt, near, newSim, noIn, setTrack, step, wrap } from '../sim.js'

/** A driver who follows the road and drifts the bends, given through each style's own controls. */
function drive(style, steps, { map = 'picnic', drift = true } = {}) {
  setTrack(map)
  const s = newSim(), events = []
  for (let i = 0; i < steps; i++) {
    const v = Math.hypot(s.vx, s.vy), k = near(s.x, s.y)[0], [x, y] = at(k + 13 + Math.round(v * 0.013)), a = Math.atan2(y - s.y, x - s.x), bend = Math.abs(wrap(dirAt(k + 25) - dirAt(k))), pace = clamp(1.06 - bend * 0.36, 0.45, 1), I = noIn()
    if (style === 'classic') Object.assign(I, { mx: clamp(2 * wrap(a - s.h), -1, 1), thr: 0.9 })
    else Object.assign(I, { mx: Math.cos(a) * pace, my: Math.sin(a) * pace, thr: style === 'steer' ? 1 : 0 })
    I.drift = drift && bend > 0.45
    step(s, I, style, KART)
    events.push(...s.ev.splice(0))
  }
  return { s, events }
}

const GOLDEN = {
  'go/picnic/drifting': [3248.480525, 2443.709497, 1.553797, 2, 13],
  'go/picnic/gripping': [3084.647373, 1151.621738, 1.722572, 2, 0],
  'go/lantern/drifting': [2305.20796, 2431.692066, -0.137421, 2, 20],
  'go/lantern/gripping': [1989.862509, 1454.626287, -2.702167, 1, 0],
  'steer/picnic/drifting': [2130.40322, 4412.446927, 2.703165, 2, 14],
  'steer/picnic/gripping': [2943.28673, 3372.92864, 1.193334, 2, 0],
  'steer/lantern/drifting': [3170.053825, 4333.042599, 1.586128, 2, 19],
  'steer/lantern/gripping': [1632.526693, 2321.186221, 0.28681, 1, 0],
  'classic/picnic/drifting': [3086.763297, 2157.387195, 0.894468, 2, 13],
  'classic/picnic/gripping': [2084.569671, 1138.416106, -1.412513, 2, 0],
  'classic/lantern/drifting': [1598.788169, 2304.636352, 0.423155, 1, 20],
  'classic/lantern/gripping': [2891.776249, 672.349459, -0.322902, 1, 0]
}
for (const [key, want] of Object.entries(GOLDEN)) {
  test(`a minute of ${key} ends exactly where it always has`, () => {
    const [style, map, how] = key.split('/'), { s, events } = drive(style, 7200, { map, drift: how === 'drifting' })
    assert.deepEqual([...[s.x, s.y, s.h].map((v) => +v.toFixed(6)), s.laps, events.filter((e) => e[0] === 'boost').length], want)
  })
}
