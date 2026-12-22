// Run with: node --test
// The handling is what this game exists to judge, so these fail if the physics changes by accident.
// The end states were checked to be identical to the design page the physics came from.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newSim, step, pilot, noIn, wrap, near, dirAt, targets, PRESETS } from '../sim.js'

/** The demo driver's wishes, given through each style's own controls. */
function drive(style, preset, steps, { drift = false } = {}) {
  for (const t of targets) t.down = 0
  const s = newSim()
  const events = []
  for (let i = 0; i < steps; i++) {
    const I = pilot(s)
    if (style === 'steer') I.thr = 1
    if (style === 'classic') {
      I.mx = Math.max(-1, Math.min(1, 2 * wrap(Math.atan2(I.my, I.mx) - s.h)))
      I.my = 0
      I.thr = 0.9
    }
    if (drift) {
      const k = near(s.x, s.y)[0]
      I.drift = Math.abs(wrap(dirAt(k + 25) - dirAt(k))) > 0.45
    }
    step(s, I, style, PRESETS[preset])
    events.push(...s.ev.splice(0))
  }
  return { s, events }
}

const GOLDEN = {
  'go/Grippy': [633.571274, 1474.11193, 0.248517, 3, 40],
  'go/Balanced': [1283.786729, 1523.606946, -0.013067, 4, 40],
  'go/Slidey': [403.668111, 1277.2123, 2.092479, 3, 40],
  'steer/Grippy': [558.71859, 296.487477, 2.676083, 4, 48],
  'steer/Balanced': [2404.485886, 810.565891, -3.065716, 4, 43],
  'steer/Slidey': [498.709271, 1004.634916, 1.455307, 3, 40],
  'classic/Grippy': [2213.581323, 1480.896572, -0.283874, 4, 41],
  'classic/Balanced': [1112.736643, 1525.427352, -0.005568, 4, 40],
  'classic/Slidey': [1367.169175, 535.094426, -1.996987, 3, 36]
}

for (const [key, want] of Object.entries(GOLDEN)) {
  test(`a minute of ${key} ends exactly where it always has`, () => {
    const [style, preset] = key.split('/')
    const { s } = drive(style, preset, 7200)
    assert.deepEqual([s.x, s.y, s.h, s.laps, s.hits].map((v) => +v.toFixed(6)), want)
  })
}

test('drifting through bends charges and releases a boost', () => {
  const { events } = drive('go', 'Balanced', 2400, { drift: true })
  assert.ok(events.some(([e]) => e === 'boost'))
})

test('aiming and firing never change where the car goes', () => {
  const run = (aim) => {
    const s = newSim()
    for (let i = 0; i < 600; i++) step(s, { ...noIn(), mx: 1, ax: aim ? Math.cos(i) : 0, ay: aim ? Math.sin(i) : 0, fire: aim }, 'go', PRESETS.Balanced)
    return [s.x, s.y, s.h, s.vx, s.vy]
  }
  assert.deepEqual(run(true), run(false))
})
