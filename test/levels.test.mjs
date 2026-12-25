// Run with: node --test
// Difficulty: each level is harder to win on than the one before, and only the easiest forgives everything.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import '../maker.js'
import { harm } from '../guns.js'
import { healthOf } from '../parts.js'
import { LEVELS, SKILL, racer, standings } from '../race.js'
import { MAPS } from '../tracks.js'

const world = (level, more = {}) => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, level, seed: 9, ...more })
  w.race.count = 0
  return w
}
/** A good driver who never shoots, once round every set map: the places it came, added up. */
function places(level) {
  let sum = 0
  for (const [i, { id }] of MAPS.entries()) {
    setTrack(id)
    const w = newWorld({ guns: true, rivals: 3, storm: true, level, seed: 5000 + i * 7919 })
    while (w.cars.some((c) => !c.time) && w.t < 240) stepWorld(w, w.cars[0].time ? null : racer(w, w.cars[0], SKILL[0]), 'go', KART), (w.ev.length = 0)
    assert.ok(w.cars.every((c) => c.time), `${level}, ${id}: someone never finished`)
    sum += standings(w).indexOf(w.cars[0]) + 1
  }
  return sum
}

test('the same drive comes further back on every harder level, and does not win them all on Hard', () => {
  const [easy, hard, brutal] = Object.keys(LEVELS).map(places)
  assert.ok(easy < hard && hard < brutal, `${easy}, ${hard}, ${brutal} over ${MAPS.length} races`)
  assert.ok(hard >= MAPS.length * 1.8, `${hard}`)
})
test('running hard into a barrier hurts, but not on Easy, and not a scrape', () => {
  const crash = (level, speed) => {
    const w = world(level, { rivals: 0 }), me = w.cars[0], out = me.s.h + 1.2
    Object.assign(me.s, { h: out, vx: Math.cos(out) * speed, vy: Math.sin(out) * speed })
    for (let i = 0; i < 1 / DT; i++) stepWorld(w, noIn(), 'go', KART)
    return healthOf() - me.health
  }
  assert.equal(crash('easy', 900), 0)
  assert.ok(crash('hard', 900) > 3 && crash('brutal', 900) > crash('hard', 900))
  assert.equal(crash('hard', 200), 0)
})
test('a wreck costs more time on every harder level', () => {
  const lost = (level) => {
    const w = world(level), me = w.cars[0]
    harm(w, me, 999, w.cars[1])
    let t = 0
    for (; me.spin > 0; t += DT) stepWorld(w, noIn(), 'go', KART)
    return t
  }
  const [a, b, c] = Object.keys(LEVELS).map(lost)
  assert.ok(a + 0.4 < b && b + 0.3 < c, `${a} ${b} ${c}`)
})
test('the level never touches how your car drives', () => {
  const lap = (level) => {
    const w = world(level, { rivals: 0 }), me = w.cars[0]
    for (let i = 0; i < 12 / DT; i++) stepWorld(w, racer(w, me, SKILL[0]), 'go', KART)
    return [me.s.x, me.s.y, me.prog]
  }
  assert.deepEqual(lap('easy'), lap('brutal'))
})
