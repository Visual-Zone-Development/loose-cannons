import test from 'node:test'
import assert from 'node:assert/strict'
import '../maker.js'
import { at, N, setTrack } from '../sim.js'
import { course, side } from '../course.js'
import { coastalOutline } from '../island.js'
import { hillsHere } from '../hills.js'
import { CROSSINGS } from '../crossings.js'
import { MOMENTS } from '../moments.js'
import { lakeRadius, riverDistance, reserved } from '../places.js'

test('the coast falls away beyond the Breaker Bends barrier', () => {
  setTrack('driftwood')
  const coast = coastalOutline('driftwood', course().ways)
  const hills = hillsHere(), k = MOMENTS.driftwood.k
  assert.ok(Math.abs(coast.distance(...at(k))) < 1)
  assert.ok(hills.height(...side(k, -200)) > 100)
  assert.equal(hills.height(...side(k, -450)), 0)
  setTrack('palm')
  assert.notEqual(coastalOutline('palm', course().ways), coast)
})

test('the ice lane crosses a level lake and reaches dry ground before the train', () => {
  setTrack('pinewood')
  const hills = hillsHere(), start = MOMENTS.pinewood.k
  const height = hills.height(...at(start))
  for (let k = start; k <= start + 65; k++) {
    assert.ok(lakeRadius(...at(k)) < 1)
    assert.ok(Math.abs(hills.height(...at(k)) - height) < 1)
    assert.ok(reserved('pinewood', ...at(k), 0))
  }
  assert.ok(lakeRadius(...at(CROSSINGS.pinewood.k)) > 1)
})

test('the collapsing boards reach both banks and the river runs past both rails', () => {
  setTrack('timber')
  const { k, reach } = CROSSINGS.timber
  assert.equal(riverDistance(...at(k)), 0)
  for (let i = 0; i < N; i++) {
    if (Math.abs(i-k) <= 36) continue
    for (const off of [-180, 0, 180]) assert.ok(riverDistance(...side(i, off)) > 125)
  }
  for (const sign of [-1, 1]) {
    assert.ok(riverDistance(...at(k + sign*reach)) > 117)
    assert.ok(reserved('timber', ...side(k, sign*300), 0))
    assert.ok(!reserved('timber', ...at(k + sign*20), 0))
  }
})
