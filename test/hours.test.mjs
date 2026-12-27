// Run with: node --test
// Any map, by day or night, in any storm, any event or none at all. New maps are picked up from the list by themselves.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KART, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { goodTrack } from '../maker.js'
import { SKILL, racer } from '../race.js'
import { EVENTS } from '../events.js'
import { HOURS, STORMS, blind, hourHere } from '../storm.js'
import { MAPS } from '../tracks.js'

const SKIES = [{}, ...Object.keys(STORMS).map((storm) => ({ storm })), ...Object.keys(EVENTS).map((event) => ({ event }))]
const TRACKS = [...MAPS.map((q) => q.id), goodTrack(13)]

test('there are three storms, three events, clear skies, and day and night', () => {
  assert.equal(SKIES.length, 7)
  assert.deepEqual(Object.keys(HOURS), ['day', 'night'])
})
for (const id of TRACKS) test(`${MAPS.find((q) => q.id === id)?.name ?? 'a made-up track'} can be raced to the end at any hour in anything`, () => {
  setTrack(id)
  for (const [i, sky] of SKIES.entries()) {
    // Each storm and event in full, by day on one map and by night on the next; both hours are set up and looked at every time.
    for (const hour of ['day', 'night']) {
      // Half of them as in a single race, which builds up lap by lap.
      const w = newWorld({ guns: true, rivals: 3, stage: i % 2 ? null : 2, seed: 41 + i, hour, ...sky })
      assert.equal(w.hour, hour)
      assert.equal(w.storm?.kind, sky.storm)
      assert.equal(w.event?.kind, sky.event)
      if ((i + TRACKS.indexOf(id)) % 2 === (hour === 'day' ? 0 : 1)) continue
      while (w.cars.some((c) => !c.time) && w.t < 240) stepWorld(w, w.cars[0].time ? null : racer(w, w.cars[0], SKILL[0]), 'go', KART), (w.ev.length = 0)
      assert.ok(w.cars.every((c) => c.time > 0), `${JSON.stringify(sky)}, ${hour}: someone never finished`)
    }
  }
})
test('a map has an hour of its own until someone asks for another', () => {
  for (const { id, hour = 'day' } of MAPS) {
    setTrack(id)
    assert.equal(hourHere(), hour)
    assert.equal(newWorld({ guns: true }).hour, hour)
  }
})
test('the night never touches how your car drives; it is the rivals who see less', () => {
  setTrack('picnic')
  const drive = (hour) => {
    const w = newWorld({ guns: true, rivals: 0, seed: 5, hour }), me = w.cars[0]
    for (let i = 0; i < 1800; i++) stepWorld(w, racer(w, me, SKILL[0]), 'go', KART)
    return [me.s.x, me.s.y, me.prog]
  }
  assert.deepEqual(drive('day'), drive('night'))
  const w = newWorld({ guns: true, rivals: 1, hour: 'night' })
  assert.ok(blind(w, w.cars[1]) > 0.3)
})
