// Run with: node --test
// Storms: dry at first, then tougher for everyone, the same for the eye and the car, and never a stuck race.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, N, at, dirAt, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { goodTrack } from '../maker.js'
import { MAPS } from '../tracks.js'
import { SKILL, racer } from '../race.js'
import { LANES, STORMS, WEATHER, moveStorm, stormHere, stormy, under, waterline } from '../storm.js'

const world = (id, seed = 77773, more = {}) => {
  setTrack(id)
  return newWorld({ guns: true, rivals: 3, storm: true, seed, ...more })
}
/** Put the player at road point k, off to one side, with the storm at amt. */
function put(w, k, off, amt = 1) {
  const s = w.cars[0].s, [x, y] = at(k), h = dirAt(k)
  Object.assign(s, { x: x - Math.sin(h) * off, y: y + Math.cos(h) * off, h, k, on: null, vx: Math.cos(h) * 400, vy: Math.sin(h) * 400 })
  w.storm.amt = amt
  return w.cars[0]
}
function race(id, { storm = true, seed = 77773, how = 'drift' } = {}) {
  const w = world(id, seed, { storm }), me = w.cars[0], ev = [], laps = []
  while (w.cars.some((c) => !c.time) && w.t < 200) {
    stepWorld(w, me.time ? null : racer(w, me, SKILL[0], how), 'go', KART)
    for (const e of w.ev.splice(0)) {
      if (e[0] === 'lap' && e.at(-1) === me) laps.push({ time: e[1], amt: w.storm?.amt ?? 0 })
      ev.push([w.t, ...e])
    }
  }
  return { w, me, ev, laps }
}
const raced = Object.fromEntries(MAPS.map((q) => [q.id, race(q.id)]))

test('each set map has a storm of its own, and a race without storms has none', () => {
  assert.deepEqual(MAPS.map((q) => q.storm).sort(), Object.keys(STORMS).sort())
  for (const q of MAPS) {
    assert.equal(world(q.id).storm.kind, q.storm)
    assert.equal(world(q.id, 7, { storm: false }).storm, null)
  }
})
test('tracks in the Surprise cup have a storm about half the time, and Switchback never', () => {
  setTrack(goodTrack(3))
  const n = Array.from({ length: 200 }, (_, i) => stormHere(1 + i * 7919)).filter(Boolean).length
  assert.ok(n > 60 && n < 140, `${n} of 200`)
  assert.equal(world('switchback').storm, null)
})
test('lap one is dry, the storm is announced before it comes, and the last lap has all of it', () => {
  for (const [id, { ev, laps, w }] of Object.entries(raced)) {
    const told = ev.filter((e) => e[1] === 'storm')
    assert.deepEqual(told.map((e) => e[2]), [1, 2], id)
    assert.ok(laps[0].amt < 0.12, `${id}: ${laps[0].amt} as lap one ends`)
    assert.ok(laps[1].amt >= 0.5 && w.storm.amt === 1, id)
  }
})
test('everyone finishes on every map, storm or not', () => {
  for (const [id, { w }] of Object.entries(raced)) assert.ok(w.cars.every((c) => c.time), id)
})
test('the first lap is driven exactly as it would be without a storm', () => {
  const dry = race('picnic', { storm: false }), wet = raced.picnic
  assert.equal(dry.laps[0].time.toFixed(4), wet.laps[0].time.toFixed(4))
})
test('a storm costs a good driver time over the six maps', () => {
  let more = 0
  for (const { id } of MAPS) more += raced[id].me.time - race(id, { storm: false }).me.time
  assert.ok(more > 4, `${more.toFixed(1)} s over six races`)
})
test('at full strength every storm leaves clearly less grip, and the handling itself is untouched', () => {
  const before = JSON.stringify(KART)
  for (const { id, name } of MAPS) {
    const w = world(id), car = put(w, 60, 0), C = stormy(w, car, KART)
    assert.ok(C.grip < KART.grip * 0.75 && C.driftGrip < KART.driftGrip * 0.85, name)
    w.storm.amt = 0
    assert.equal(stormy(w, car, KART), KART)
  }
  assert.equal(JSON.stringify(KART), before)
})
test('a puddle slows a car, never covers the whole road, and is felt just where the mask shows it', () => {
  const w = world('picnic'), q = w.storm.puddles.find((p) => !p.way), car = put(w, q.k, q.off)
  assert.ok(under(w, car).wet)
  const { data, w: wide } = w.storm.mask
  for (let k = 0; k < N; k++) {
    let dry = 0
    for (let j = 0; j < LANES; j++) dry += data[(j * wide + k) * 2 + 1] / 255 <= waterline(1)
    assert.ok(dry * (400 / LANES) > 150, `only ${dry} dry lanes at ${k}`)
  }
  assert.ok(!under(w, put(w, q.k, -Math.sign(q.off) * 100)).wet)
})
test('in snow, grip is better where cars have been, and the snow comes back', () => {
  const w = world('pinewood'), car = put(w, 200, 0), fresh = stormy(w, car, KART).grip
  w.race.count = 0
  for (let i = 0; i < 12; i++) moveStorm(w)
  const cleared = stormy(w, car, KART).grip
  assert.ok(cleared > fresh * 1.6, `${cleared} after ${fresh}`)
  Object.assign(car.s, { k: 700, x: at(700)[0], y: at(700)[1] })
  for (let i = 0; i < 120 * (WEATHER.cleared.fades + 5); i++) moveStorm(w)
  put(w, 200, 0)
  assert.ok(stormy(w, car, KART).grip < fresh * 1.1)
})
test('a gust pushes a car, but not off its line faster than it can be steered back', () => {
  const w = world('palm'), car = put(w, 200, 0)
  w.race.count = 0
  Object.assign(car.s, { vx: 0, vy: 0 })
  let most = 0
  for (let t = 0; t < WEATHER.gust.every; t += DT) {
    moveStorm(w)
    most = Math.max(most, Math.hypot(car.s.vx, car.s.vy))
    car.s.vx *= Math.exp(-KART.grip * 0.6 * DT)
    car.s.vy *= Math.exp(-KART.grip * 0.6 * DT)
  }
  assert.ok(most > 50 && most < 170, `${most}`)
})
test('lightning marks its spot first, for long enough to go round, and hurts only who is there', () => {
  const w = world('lantern'), car = put(w, 200, 0)
  w.race.count = 0
  w.storm.next = 0
  moveStorm(w)
  const [q] = w.storm.strikes
  assert.ok(q && q.t > 1.4)
  const far = w.cars[1], was = car.health
  Object.assign(car.s, { x: q.x, y: q.y, vx: 300, vy: 0 })
  Object.assign(far.s, { x: q.x + 200, y: q.y })
  const health = far.health
  for (let i = 0; i < 1.6 / DT; i++) moveStorm(w)
  assert.ok(car.health < was && car.s.vx < 200)
  assert.equal(far.health, health)
  assert.ok(w.ev.some((e) => e[0] === 'struck' && e[1] === car))
})
test('good drifting still beats full stick in a storm', () => {
  for (const { id } of MAPS) assert.ok(race(id, { how: 'hold' }).me.time > raced[id].me.time * 1.08, id)
})
