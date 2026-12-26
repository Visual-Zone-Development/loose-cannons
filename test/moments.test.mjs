import test from 'node:test'
import assert from 'node:assert/strict'
import '../maker.js'
import { MAPS } from '../tracks.js'
import { course, side } from '../course.js'
import { KART, TRACKS, N, setTrack } from '../sim.js'
import { newWorld } from '../combat.js'
import { afterStep } from '../race.js'
import { MOMENTS, lanes, sectionHandling } from '../moments.js'

function setup(id) {
  setTrack(id)
  const w = newWorld()
  w.race.count = 0
  const car = w.cars[0], s = car.s
  const drive = (delta, off, speed = 440) => {
    const k = MOMENTS[id].k + delta, [x, y, h] = side(k, off)
    Object.assign(s, { k, x, y, h, vx: speed * Math.cos(h), vy: speed * Math.sin(h) })
    car.seenK = k - 1
    afterStep(w, car)
  }
  return { drive, w, car, s }
}

test('each race feature is on a common stretch outside the forks and ramp', () => {
  for (const id of [...MAPS.map(m => m.id), 'switchback']) {
    setTrack(id)
    const { k, span } = MOMENTS[id]
    assert.ok(k - span > 20 && k + span < N)
    for (const { ka, kb } of course().ways) assert.ok(k + span < ka || k - span > kb, id)
    assert.ok(Math.abs(k - TRACKS[id].ramp) > span, id)
  }
})

test('the festival carpet only fires once per lap and only going forward', () => {
  const { s, drive } = setup('picnic')
  drive(0, 100)
  drive(0, 0, -400)
  assert.equal(s.boost, 0)
  drive(0, 0)
  assert.ok(s.boost > 0)
  s.boost = 0
  drive(0, 0)
  assert.equal(s.boost, 0)
  s.laps++
  drive(0, 0)
  assert.ok(s.boost > 0)
})

test('the boardwalk launches cars, with an escape lane on either side', () => {
  const { drive, car } = setup('palm')
  drive(0, -120)
  drive(0, 120)
  assert.equal(car.air, 0)
  drive(0, 0)
  assert.ok(car.air > 0 && car.height > 0)
})

test('boards reward accuracy, ice gives up grip, both leave an ordinary line', () => {
  for (const id of ['timber', 'pinewood']) {
    const { drive, s } = setup(id)
    drive(0, 115)
    assert.equal(sectionHandling(s, KART), KART)
    drive(0, 0)
    const c = sectionHandling(s, KART)
    assert.ok(id === 'timber' ? c.top > KART.top : c.grip < KART.grip)
  }
})

test('Breaker Bends rewards a real slide', () => {
  const { drive, s } = setup('driftwood')
  drive(0, 0)
  assert.equal(s.charge, 0)
  Object.assign(s, { slip: 0.4, drift: true })
  drive(1, 0)
  assert.ok(s.charge > 0)
})

test('the full gate bonus needs all three gates on one lap', () => {
  for (const id of ['lantern', 'switchback']) {
    const { drive, s } = setup(id)
    for (const [delta] of lanes(id)) drive(delta, 0)
    assert.equal(s.boost, 0)
    for (const [delta, off] of lanes(id)) drive(delta, off)
    assert.ok(s.boost > 1)
    s.laps++
    s.boost = 0
    drive(68, -52)
    assert.ok(s.boost > 0 && s.boost < 1)
  }
})
