// The weapon for a cup and the shop before each race: one pick a visit, few enough things to choose from.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KART, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { harm } from '../guns.js'
import '../maker.js'
import { AMMO_IDS, CAR_IDS, GUN_IDS, LEVEL_IDS, WARES, has, levelOf } from '../parts.js'
import { EVENTS } from '../events.js'
import { STORMS } from '../storm.js'
import { GIFTS, HELPS, choose, dealParts, full, left, openShop, rivalShops, startCars, stock, taken } from '../shop.js'

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const open = (more = {}) => openShop({ parts: { gun: 'rocket' }, dice: dice(5), ...more })

test('there are eight things to pick from: four for the weapon, four for the car, and no weapons', () => {
  for (let i = 1; i < 30; i++) {
    const shop = open({ parts: { gun: 'rocket', ammo: 'ice' }, dice: dice(i * 71) }), all = stock(shop)
    assert.equal(new Set(all).size, 8)
    assert.deepEqual(['gun', 'up', 'car'].map((g) => all.filter((id) => WARES[id].group === g).length), [0, 4, 4])
    assert.ok(!all.includes('ice'), 'nothing you have')
  }
})
test('every visit offers other ammo', () => {
  for (let i = 1; i < 20; i++) {
    const seen = []
    for (let visit = 0; visit < 3; visit++) seen.push(...open({ seen: [...seen], dice: dice(i * 31 + visit) }).ammo)
    assert.equal(new Set(seen).size, 6)
  }
})
test('one pick a visit: another one takes its place, and pressing it again puts it back', () => {
  const before = { gun: 'rocket', reload: 1 }, shop = open({ parts: before })
  assert.ok(choose(shop, 'speed'))
  assert.equal(left(shop), 0)
  assert.deepEqual(shop.parts, { ...before, speed: 1 })
  assert.ok(choose(shop, 'reload'))
  assert.deepEqual(shop.parts, { gun: 'rocket', reload: 2 })
  assert.ok(taken(shop, 'reload') && !taken(shop, 'speed'))
  assert.ok(choose(shop, 'reload'))
  assert.deepEqual([shop.parts, left(shop)], [before, 1])
  assert.deepEqual(before, { gun: 'rocket', reload: 1 })
})
test('with two picks in hand both count, and only one can be ammo', () => {
  const shop = open({ picks: 2, parts: { gun: 'rocket', grip: 1 } }), [a, b] = shop.ammo
  for (const id of [a, 'grip']) choose(shop, id)
  assert.deepEqual(shop.parts, { gun: 'rocket', ammo: a, grip: 2 })
  choose(shop, b)
  assert.deepEqual(shop.parts, { gun: 'rocket', ammo: b, grip: 2 })
  assert.equal(left(shop), 0)
})
test('no upgrade is for one storm or event alone, and each of those has at least one that helps', () => {
  assert.deepEqual(Object.keys(HELPS).sort(), [...Object.keys(STORMS), ...Object.keys(EVENTS)].sort())
  for (const id of ['susp', 'weight', 'lights', 'grip', 'armour']) assert.ok(Object.values(HELPS).filter((q) => q.includes(id)).length > 1, id)
  // Insulation is for lightning, and for fire, ice and shock ammo in any race.
  assert.ok(Object.values(HELPS).every((q) => q.length && q.every((id) => CAR_IDS.includes(id))))
})
test('of the car upgrades four show: what you have begun, and always one that helps in the next race', () => {
  const seen = new Set()
  for (const next of Object.keys(HELPS)) for (let i = 1; i < 25; i++) {
    const shop = open({ parts: { gun: 'rocket', speed: 1, boost: 2 }, next, dice: dice(i * 53) })
    assert.equal(shop.cars.length, 4)
    assert.ok(shop.cars.includes('speed') && !shop.cars.includes('boost'))
    assert.ok(shop.cars.some((id) => HELPS[next].includes(id)), next)
    shop.cars.forEach((id) => seen.add(id))
  }
  assert.equal(seen.size, CAR_IDS.length - 1)
})
test('there is no more of a full upgrade to pick, and nothing the shop does not show', () => {
  const shop = open({ parts: { gun: 'rocket', grip: 2 } })
  assert.ok(full(shop, 'grip') && !choose(shop, 'grip'))
  assert.equal(choose(shop, 'scatter'), false)
  assert.equal(left(shop), 1)
})
test('a cup starts everyone with a weapon of their own and the same one level, another in each cup', () => {
  assert.notEqual(GIFTS.sunny, GIFTS.sunset)
  for (const gift of Object.values(GIFTS).flat()) {
    const cars = startCars('mines', gift, dice(9))
    assert.equal(cars[0].gun, 'mines')
    assert.equal(new Set(cars.map((q) => q.gun)).size, 4)
    assert.ok(cars.every((q) => GUN_IDS.includes(q.gun) && q[gift] === 1 && CAR_IDS.includes(gift)))
  }
})
test('rivals pick once a visit, keep their weapon, and build different cars', () => {
  const builds = new Set()
  let bonuses = 0
  for (let i = 1; i <= 20; i++) {
    const cars = startCars('blaster', 'boost', dice(i * 97))
    for (const who of [1, 2, 3]) {
      let parts = cars[who]
      for (let visit = 0; visit < 3; visit++) {
        const d = dice(i * 997 + who * 13 + visit)
        parts = rivalShops(openShop({ parts, dice: d }), who, d).parts
      }
      assert.equal(parts.gun, cars[who].gun)
      assert.equal(LEVEL_IDS.reduce((n, id) => n + levelOf(parts, id), 0) + (parts.ammo ? 1 : 0), 4)
      if (['nitro', 'trail', 'wall', 'spikes'].some((q) => has({ parts }, q))) bonuses++
      builds.add(JSON.stringify(parts))
    }
  }
  assert.ok(builds.size > 45, `${builds.size} of 60 different`)
  assert.ok(bonuses > 20, `${bonuses} of 60 filled a car upgrade`)
})
test('in a race on its own each rival gets as much as you', () => {
  const mine = { gun: 'rocket', ammo: 'fire', speed: 2, armour: 2 }, all = dealParts(mine, 3, dice(3))
  for (const q of all) {
    assert.ok(GUN_IDS.includes(q.gun) && AMMO_IDS.includes(q.ammo))
    assert.equal(LEVEL_IDS.reduce((n, id) => n + levelOf(q, id), 0), 4)
  }
  assert.deepEqual(dealParts({}, 3), [{}, {}, {}, {}])
})
test('wrecking someone is told to whoever did it, and the leader counts as more', () => {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, seed: 9 }), [me, a, b] = w.cars
  w.race.count = 0
  Object.assign(me, { prog: 100 })
  Object.assign(a, { prog: 900 })
  Object.assign(b, { prog: 50 })
  harm(w, a, 999, me)
  harm(w, b, 999, me)
  assert.deepEqual(w.ev.filter((e) => e[0] === 'credit').map((e) => [e[1] === me, e[2]]), [[true, 'leader'], [true, 'wreck']])
  stepWorld(w, null, 'go', KART)
})
