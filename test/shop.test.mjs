// Coins and the shop: earned by doing things and not by leading, spent in a shop of your own with few enough things in it.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { PAY, RULES, pay, there } from '../coins.js'
import { harm } from '../guns.js'
import '../maker.js'
import { AMMO_IDS, CAR_IDS, GUN_IDS, LEVEL_IDS, WARES, levelOf } from '../parts.js'
import { racer, standings } from '../race.js'
import { SALES, buy, canBuy, dealParts, full, openShop, owned, priceOf, rivalShops, stock, undo } from '../shop.js'
import { MAPS } from '../tracks.js'

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const open = (more = {}) => openShop({ parts: {}, coins: 200, dice: dice(5), ...more })
function world(rule = null, parts = []) {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, rule, parts, seed: 9 })
  w.race.count = 0
  return w
}

test('there are ten things to choose from: three guns, three for the gun, four for the car', () => {
  for (let i = 1; i < 30; i++) {
    const shop = open({ parts: { gun: 'rocket', ammo: 'ice' }, dice: dice(i * 71) }), all = stock(shop)
    assert.equal(all.length, 10)
    assert.equal(new Set(all).size, 10)
    assert.deepEqual(['gun', 'up', 'car'].map((g) => all.filter((id) => WARES[id].group === g).length), [3, 3, 4])
    assert.ok(!all.includes('rocket') && !all.includes('ice'), 'nothing you have')
  }
})
test('every visit offers other guns, and in a cup of three all nine come by', () => {
  for (let i = 1; i < 20; i++) {
    const seen = []
    for (let visit = 0; visit < 3; visit++) seen.push(...open({ seen: [...seen], dice: dice(i * 31 + visit) }).guns)
    assert.deepEqual([...new Set(seen)].sort(), [...GUN_IDS].sort())
  }
})
test('buying costs coins, each level more than the last, and nothing you cannot afford or have already', () => {
  const shop = open({ coins: 100 })
  assert.ok(buy(shop, 'speed'))
  assert.equal(shop.coins, 80)
  assert.equal(shop.parts.speed, 1)
  assert.ok(buy(shop, 'speed'))
  assert.equal(shop.coins, 50)
  assert.equal(priceOf(shop, 'speed'), 45)
  assert.ok(buy(shop, 'speed'))
  assert.equal(buy(shop, 'speed'), false)
  assert.equal(shop.coins, 5)
  const rich = open({ coins: 999 })
  for (let i = 0; i < 4; i++) buy(rich, 'grip')
  assert.ok(full(rich, 'grip') && priceOf(rich, 'grip') === null && !buy(rich, 'grip'))
  assert.ok(buy(rich, rich.guns[0]) && owned(rich, rich.guns[0]) && !buy(rich, rich.guns[0]))
})
test('swapping guns keeps ammo and upgrades', () => {
  const shop = open({ coins: 500 }), [a, b] = shop.guns
  for (const id of [a, 'damage', shop.ammo, b]) assert.ok(buy(shop, id))
  assert.deepEqual(shop.parts, { gun: b, damage: 1, ammo: shop.ammo })
})
test('undo takes back this visit, one thing at a time, and no further', () => {
  const before = { reload: 1 }, shop = open({ parts: before, coins: 100 })
  buy(shop, 'reload')
  buy(shop, 'grip')
  assert.ok(undo(shop))
  assert.deepEqual([shop.parts, shop.coins], [{ reload: 2 }, 70])
  assert.ok(undo(shop))
  assert.deepEqual([shop.parts, shop.coins], [{ reload: 1 }, 100])
  assert.equal(undo(shop), false)
  assert.deepEqual(before, { reload: 1 })
})
test('each cup has a car upgrade at half price, and they are not the same', () => {
  assert.notEqual(SALES.sunny, SALES.sunset)
  for (const id of Object.values(SALES)) assert.ok(CAR_IDS.includes(id))
  assert.equal(priceOf(open({ sale: 'boost' }), 'boost'), 10)
  assert.equal(priceOf(open({ sale: 'boost' }), 'grip'), 20)
})
test('rivals shop within their means, end up with a gun more often than not, and build different cars', () => {
  const builds = new Set()
  let guns = 0
  for (let i = 1; i <= 20; i++) for (const who of [1, 2, 3]) {
    let parts = {}, coins = 100
    for (let visit = 0; visit < 3; visit++) {
      const d = dice(i * 997 + who * 13 + visit), shop = rivalShops(openShop({ parts, coins, sale: 'boost', dice: d }), who, d)
      assert.ok(shop.coins >= 0)
      parts = shop.parts
      coins = shop.coins + 100
    }
    if (parts.gun) guns++
    builds.add(JSON.stringify(parts))
  }
  assert.ok(guns > 40, `${guns} of 60 with a gun`)
  assert.ok(builds.size > 50, `${builds.size} of 60 different`)
})
test('in a race on its own each rival gets as much as you', () => {
  const mine = { gun: 'rocket', ammo: 'fire', speed: 2, armour: 2 }, all = dealParts(mine, 3, dice(3))
  for (const q of all) {
    assert.ok(GUN_IDS.includes(q.gun) && AMMO_IDS.includes(q.ammo))
    assert.equal(LEVEL_IDS.reduce((n, id) => n + levelOf(q, id), 0), 4)
  }
  assert.deepEqual(dealParts({}, 3), [{}, {}, {}, {}])
})

test('drifting, hitting, wrecking and driving over coins pay; a cup rule pays more for its own thing', () => {
  const w = world(), [me, foe] = w.cars
  pay(w, me, PAY.drift[3], 'drift')
  assert.equal(me.purse, 5)
  harm(w, foe, 21, me)
  assert.equal(me.earned.hit, 3)
  foe.safe = 0
  foe.prog = -500
  harm(w, foe, 999, me)
  assert.equal(me.earned.wreck, PAY.wreck)
  assert.equal(me.earned.leader, undefined, 'it was not the leader')
  const best = world(RULES.fight), [a, b] = best.cars
  b.prog = 900
  harm(best, b, 999, a)
  assert.equal(a.earned.wreck, PAY.wreck * 2)
  assert.equal(a.earned.leader, PAY.leader)
})
test('coins on the road are there for every car, once a lap, so the leader cannot clear them', () => {
  const w = world(), [me, foe] = w.cars, c = w.coins[0]
  const over = (car) => {
    Object.assign(car.s, { x: c.x, y: c.y, vx: 0, vy: 0 })
    const before = car.purse
    stepWorld(w, noIn(), 'go', KART)
    w.ev.length = 0
    return car.purse > before
  }
  assert.ok(w.coins.length > 20)
  assert.ok(over(me))
  assert.ok(!there(c, me) && there(c, foe))
  assert.ok(over(foe))
  me.s.laps++
  assert.ok(there(c, me))
})
test('a wrecked car spills coins for anyone but itself', () => {
  const w = world(), [me, foe] = w.cars
  foe.purse = 30
  harm(w, foe, 999, me)
  const loose = w.coins.filter((c) => c.free)
  assert.ok(loose.length >= 5 && foe.purse === 30 - loose.length)
  for (let i = 0; i < 1 / DT; i++) stepWorld(w, noIn(), 'go', KART)
  assert.ok(loose.every((c) => !there(c, foe)))
  assert.ok(loose.some((c) => there(c, me)))
})
test('whoever comes last earns nearly as much as whoever wins', () => {
  const by = [0, 0, 0, 0]
  for (const [i, map] of MAPS.entries()) {
    setTrack(map.id)
    const w = newWorld({ guns: true, rivals: 3, storm: true, seed: 100 + i * 7919 })
    while (w.cars.some((c) => !c.time) && w.t < 170) stepWorld(w, w.cars[0].time ? null : racer(w, w.cars[0]), 'go', KART), (w.ev.length = 0)
    standings(w).forEach((c, place) => (by[place] += c.purse + PAY.base))
  }
  const each = by.map((n) => n / MAPS.length)
  assert.ok(Math.min(...each) > 0.7 * Math.max(...each), each.map((n) => n.toFixed(0)).join(' '))
  assert.ok(each.every((n) => n > 50 && n < 170), each.map((n) => n.toFixed(0)).join(' '))
})
