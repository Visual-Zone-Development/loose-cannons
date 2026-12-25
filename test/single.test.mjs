// Run with: node --test
// A race of your own: any map, hour and sky, by choice or by chance, and a cup of three of them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { EVENTS } from '../events.js'
import { STORMS } from '../storm.js'
import { MAPS } from '../tracks.js'
import { RACES, SKIES, allPictures, mended, mendedCup, nextPictures, ownRace, pictureOf, skyName, surprise, surpriseCup, timeKey, weatherOf } from '../single.js'

const dice = (seed) => {
  const roll = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  // Seeds close together start alike; a few turns set them apart.
  for (let i = 0; i < 5; i++) roll()
  return roll
}

test('every storm and event is a sky to choose, and clear is one too', () => {
  assert.deepEqual(SKIES.map((q) => q.id), ['dry', ...Object.keys(STORMS), ...Object.keys(EVENTS)])
  assert.ok(SKIES.every((q) => q.name && q.tip))
})
test('every map has its picture by day and night under every sky', () => {
  assert.equal(allPictures().length, MAPS.length * 2 * SKIES.length)
  for (const name of allPictures()) assert.ok(existsSync(new URL(`../pictures/${name}.webp`, import.meta.url)), `${name}: run test/take-pictures.cjs with skies:<map>`)
})
test('what is chosen is what the race gets', () => {
  assert.deepEqual(weatherOf({ map: 'palm', hour: 'night', sky: 'snow' }), { hour: 'night', weather: 'snow', event: null })
  assert.deepEqual(weatherOf({ map: 'palm', hour: 'day', sky: 'meteor' }), { hour: 'day', weather: null, event: 'meteor' })
  assert.deepEqual(weatherOf({ map: 'palm', hour: 'day', sky: 'dry' }), { hour: 'day', weather: null, event: null })
  assert.equal(skyName({ hour: 'night', sky: 'snow' }), 'Blizzard at night')
  assert.equal(skyName({ hour: 'day', sky: 'dry' }), 'Clear skies')
})
test('what was saved comes back, and what makes no sense any more is put right', () => {
  const q = { map: 'timber', hour: 'night', sky: 'ufo' }
  assert.deepEqual(mended(q), q)
  assert.deepEqual(mended(null, 'lantern'), ownRace('lantern'))
  assert.deepEqual(mended({ map: 'gone', hour: 'noon', sky: 'frogs' }), ownRace(MAPS[0].id))
  assert.equal(mendedCup(undefined).length, RACES)
  assert.equal(new Set(mendedCup('junk').map((r) => r.map)).size, RACES)
  assert.deepEqual(mendedCup([q])[0], q)
})
test('best times are kept apart by hour and sky, and the old ones still count', () => {
  const keys = new Set()
  for (const hour of ['day', 'night']) for (const { id: sky } of SKIES) keys.add(timeKey({ map: 'picnic', hour, sky }))
  assert.equal(keys.size, 2 * SKIES.length)
  assert.equal(timeKey(ownRace('picnic')), ':storm')
  assert.equal(timeKey({ map: 'picnic', hour: 'day', sky: 'dry' }), '')
})
test('a surprise is always another map and sky, and a cup of them never has the same one twice', () => {
  const maps = new Set(), skies = new Set()
  for (let i = 1; i < 200; i++) {
    const old = ownRace('palm'), q = surprise([old], dice(i * 71))
    assert.ok(q.map !== old.map && q.sky !== old.sky)
    maps.add(q.map)
    skies.add(q.sky)
    const cup = surpriseCup([], dice(i * 37))
    assert.equal(new Set(cup.map((r) => r.map)).size, RACES)
    assert.equal(new Set(cup.map((r) => r.sky)).size, RACES)
  }
  assert.equal(maps.size, MAPS.length - 1)
  assert.equal(skies.size, SKIES.length - 1)
})
test('the pictures fetched early are those one press away', () => {
  const q = { map: 'picnic', hour: 'day', sky: 'dry' }, near = nextPictures(q)
  assert.ok(near.includes(pictureOf({ ...q, hour: 'night' })) && near.includes(pictureOf({ ...q, sky: 'rain' })) && near.includes(pictureOf({ ...q, map: 'palm' })) && near.includes(pictureOf({ ...q, map: MAPS.at(-1).id })))
  assert.ok(!near.includes(pictureOf(q)))
})
