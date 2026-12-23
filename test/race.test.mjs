// Run with: node --test
// The drift race stands or falls on one thing: drifting well must clearly beat holding the stick at full.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, LIMIT, N, PRESETS, TUNING, at, near, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import '../maker.js'
import { MAPS } from '../tracks.js'
import { RACE, SKILL, placeOf, racer, standings } from '../race.js'

setTrack('switchback')
const go = (w, seconds, I = noIn()) => {
  const ev = []
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepWorld(w, I, 'go', KART)
    ev.push(...w.ev.splice(0))
  }
  return ev
}
const kinds = (ev, kind) => ev.filter((e) => e[0] === kind)
/** A whole race with a scripted driver in the player's seat. */
function race(how, { rivals = 0, seed = 7, skill = SKILL[0] } = {}) {
  const w = newWorld({ rivals, seed }), me = w.cars[0], ev = []
  while (!me.time && w.t < 200) {
    const I = how === 'always' ? { ...racer(w, me, skill, 'hold'), drift: true } : racer(w, me, skill, how)
    stepWorld(w, I, 'go', KART)
    ev.push(...w.ev.splice(0))
  }
  return { w, me, ev, time: me.time, place: w.race.order.indexOf(0) + 1 }
}
const raced = Object.fromEntries(['drift', 'brake', 'hold', 'always'].map((how) => [how, race(how)]))

test('drifting beats braking, holding the stick at full and never letting go, by seconds a lap', () => {
  const { drift, brake, hold, always } = raced
  for (const r of [brake, hold]) assert.ok(r.time > drift.time * 1.15, `${r.time} against ${drift.time}`)
  assert.ok(always.time > drift.time * 1.08, `${always.time} against ${drift.time}`)
})
test('a good drifter gets long boosts, chains them, and is boosting for a good part of the lap', () => {
  const { ev } = raced.drift, boosts = kinds(ev, 'boost')
  assert.ok(boosts.length > 15 && boosts.some((e) => e[1] === 3))
  assert.ok(kinds(ev, 'chain').length > 3)
})
test('on the set maps, full stick is last or next to it and never wins; good drifting is in front', () => {
  const places = (how) => MAPS.map(({ id }, i) => {
    setTrack(id)
    return race(how, { rivals: 3, seed: 77 * (i + 1) }).place
  })
  const hold = places('hold'), drift = places('drift')
  setTrack('switchback')
  assert.ok(hold.every((p) => p >= 3) && hold.filter((p) => p === 4).length >= 3, `full stick came ${hold}`)
  assert.ok(drift.filter((p) => p <= 2).length >= 4, `drifting came ${drift}`)
})

test('nobody moves until the lights are out, and the lights count three, two, one', () => {
  const w = newWorld({ rivals: 3 }), from = w.cars.map((c) => c.s.x)
  const ev = go(w, RACE.count - 0.1, { ...noIn(), mx: 1 })
  assert.deepEqual(w.cars.map((c) => c.s.x), from)
  assert.deepEqual(kinds(ev, 'light').map((e) => e[1]), [3, 2, 1])
  assert.equal(kinds(go(w, 0.3, { ...noIn(), mx: 1 }), 'go').length, 1)
  const { vx, vy, h } = w.cars[0].s
  assert.ok(vx * Math.cos(h) + vy * Math.sin(h) > 0, 'forwards')
})
test('the player starts last, and places follow how far each car has come', () => {
  const w = newWorld({ rivals: 3 })
  assert.equal(placeOf(w, w.cars[0]), 4)
  w.cars[0].prog = 500
  assert.equal(placeOf(w, w.cars[0]), 1)
  w.cars[2].time = 70
  assert.equal(standings(w)[0], w.cars[2])
})
test('the race is three laps, everyone finishes and nobody goes on winning', () => {
  const { w, me, ev } = race('drift', { rivals: 3 })
  assert.equal(me.s.laps, 3)
  assert.equal(kinds(ev, 'finish').filter((e) => e[1] === me).length, 1)
  const time = me.time
  go(w, 25)
  assert.deepEqual([...w.race.order].sort(), [0, 1, 2, 3])
  assert.equal(me.time, time)
})

test('the ramp throws a quick car, and coming down on the road gives a boost', () => {
  const take = (speed, off = 0) => {
    const w = newWorld(), { s } = w.cars[0], q = w.race.ramp
    w.race.count = 0
    Object.assign(s, { x: q.x - Math.cos(q.h) * 50 - Math.sin(q.h) * off, y: q.y - Math.sin(q.h) * 50 + Math.cos(q.h) * off, h: q.h, vx: Math.cos(q.h) * speed, vy: Math.sin(q.h) * speed })
    return go(w, 1.2, { ...noIn(), mx: Math.cos(q.h) * (speed / KART.top), my: Math.sin(q.h) * (speed / KART.top) })
  }
  assert.equal(kinds(take(560), 'land')[0][2], true)
  assert.equal(kinds(take(200), 'jump').length, 0)
  assert.equal(kinds(take(560, 85), 'jump').length, 0, 'driving round it')
})
test('the race track never touches itself, and its handling leaves the others alone', () => {
  for (let i = 0; i < N; i += 5) for (let j = i + 70; j < N - 70 + Math.min(i, 70); j += 5) assert.ok(Math.hypot(at(i)[0] - at(j)[0], at(i)[1] - at(j)[1]) > LIMIT * 2 + 20, `${i} and ${j}`)
  assert.ok(near(...at(100))[1] < 1)
  assert.ok(Object.values(PRESETS).every((p) => !p.feel))
  assert.deepEqual(TUNING.stages, [0.55, 1.1, 1.8])
})
