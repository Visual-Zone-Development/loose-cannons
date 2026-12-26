import test from 'node:test'
import assert from 'node:assert/strict'
import '../maker.js'
import { KART, setTrack } from '../sim.js'
import { course, side } from '../course.js'
import { newWorld } from '../combat.js'
import { moveRace } from '../race.js'
import { CROSSINGS, crossingHandling, crossingLane, incident, plankFall, tideEdge, trainOffset } from '../crossings.js'

function start(id) {
  setTrack(id)
  const w = newWorld({ rivals: 1 })
  const q = w.race.crossing, [me, rival] = w.cars
  const place = (car, delta, off = 0, lap = 0) => {
    const k = q.k + delta, [x, y, h] = side(k, off)
    Object.assign(car.s, { k, x, y, h, laps: lap, vx: 450, vy: 0, on: null })
  }
  return { w, q, me, rival, place }
}

test('common road, no trigger during countdown, shared state and fresh restart', () => {
  for (const id of Object.keys(CROSSINGS)) {
    const { w, q, me, rival, place } = start(id)
    for (const { ka, kb } of course().ways) assert.ok(q.k - q.reach > kb || q.k + q.reach < ka)
    place(rival, -q.alert, 0, 1)
    moveRace(w)
    assert.equal(q.lap, -1)
    w.race.count = 0
    moveRace(w)
    assert.equal(q.lap, 1)
    place(me, -q.alert)
    moveRace(w)
    assert.ok(q.age > 0 && q.lap === 1)
    assert.equal(newWorld().race.crossing.lap, -1)
  }
  assert.equal(start('picnic').q, undefined)
})

test('train changes direction, leaves room at the tail and hits once per contact', () => {
  const { q, me, w, place } = start('pinewood')
  Object.assign(q, { lap: 0, age: 1 })
  const pos = trainOffset(q)
  place(me, 0, pos)
  crossingHandling(w, me, KART)
  crossingHandling(w, me, KART)
  assert.equal(w.ev.filter(e => e[0] === 'crunch').length, 1)
  assert.ok(me.s.vx < 225)
  place(me, 0, 100)
  assert.equal(incident(q, me.s), false)
  q.lap++
  assert.equal(trainOffset(q), -pos)
  assert.equal(incident(q, me.s), true)
  q.age = 3
  assert.equal(incident(q, me.s), false)
})

test('bridge failure spreads, stays broken and leaves two exits', () => {
  const { q, me, place } = start('timber')
  place(me, 0)
  Object.assign(q, { lap: 0, age: 9 })
  assert.equal(incident(q, me.s), false)
  q.lap++
  assert.equal(incident(q, me.s), true)
  assert.equal(plankFall(q, 0), 0)
  Object.assign(q, { lap: 2, age: 0 })
  assert.equal(plankFall(q, 5), 1)
  q.age = 2
  assert.equal(plankFall(q, 0), 1)
  for (const off of [-90, 90]) {
    place(me, 0, off)
    assert.equal(incident(q, me.s), false)
  }
})

test('tide moves in across laps, with an open dry line and no airborne penalty', () => {
  const { q, w, me, place } = start('palm')
  place(me, 0)
  q.lap = 0
  assert.equal(incident(q, me.s), false)
  q.lap = 2
  assert.equal(incident(q, me.s), true)
  me.air = .3
  assert.equal(crossingHandling(w, me, KART), KART)
  me.air = 0
  assert.ok(crossingHandling(w, me, KART).grip < KART.grip)
  assert.ok(w.ev.some(e => e[0] === 'splash'))
  for (let t = 0; t < 3; t += .1) {
    q.age = t
    const lane = crossingLane(q, q.k, 0, 600)
    assert.ok(lane > -135 && lane < tideEdge(q))
    place(me, 0, lane)
    assert.equal(incident(q, me.s), false)
  }
})
