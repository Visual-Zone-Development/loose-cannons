// Coins and the shop: earned by doing things and not by leading, spent in turns from one shelf.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DT, KART, noIn, setTrack } from '../sim.js'
import { newWorld, stepWorld } from '../combat.js'
import { PAY, RULES, pay, there } from '../coins.js'
import { harm } from '../guns.js'
import '../maker.js'
import { PARTS, SLOTS, partsIn } from '../parts.js'
import { racer, standings } from '../race.js'
import { SHOP, STOCK, buy, canBuy, dealParts, finish, onShelf, openShop, rivalShops, turnOf } from '../shop.js'
import { MAPS } from '../tracks.js'

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647
const open = (more = {}) => openShop({ cup: 'sunny', order: [3, 0, 1, 2], coins: [200, 200, 200, 200], parts: [{}, {}, {}, {}], dice: dice(5), ...more })
function world(rule = null, parts = []) {
  setTrack('picnic')
  const w = newWorld({ guns: true, rivals: 3, rule, parts, seed: 9 })
  w.race.count = 0
  return w
}

test('the shelf has fifteen parts, one of each, stocked by the cup, and nothing anyone already has', () => {
  for (const cup of ['sunny', 'sunset', 'surprise']) for (let i = 1; i < 12; i++) {
    const owned = [{ gun: 'rocket' }, { tyres: 'storm' }, {}, { body: 'spikes' }], shop = open({ cup, parts: owned, dice: dice(i * 71) }), all = onShelf(shop)
    assert.equal(all.length, SHOP.shelf)
    assert.equal(new Set(all).size, all.length)
    assert.ok(!all.some((id) => ['rocket', 'storm', 'spikes'].includes(id)))
    for (const slot in SLOTS) {
      assert.ok(shop.shelf[slot].every((id) => PARTS[id].slot === slot) && shop.shelf[slot].length <= SHOP.tall)
      if (STOCK[cup]) assert.equal(shop.shelf[slot].length, STOCK[cup][slot])
    }
  }
  assert.ok(STOCK.sunny.tyres > STOCK.sunset.tyres && STOCK.sunset.gun > STOCK.sunny.gun, 'the two cups stock different things')
})
test('whoever is last picks first, one each in turn and round again, up to three picks', () => {
  const shop = open({ coins: [999, 999, 999, 999] }), turns = []
  while (turnOf(shop) !== null) {
    const i = turnOf(shop)
    turns.push(i)
    assert.ok(buy(shop, onShelf(shop).find((id) => canBuy(shop, i, id))))
  }
  assert.deepEqual(turns, [3, 0, 1, 2, 3, 0, 1, 2, 3, 0, 1, 2])
})
test('a part is sold once and paid for, and nobody can buy what they cannot afford', () => {
  const coins = [200, 200, 200, 61], shop = open({ coins }), cheap = onShelf(shop).find((id) => PARTS[id].price <= 60)
  assert.ok(buy(shop, cheap))
  assert.equal(coins[3], 61 - PARTS[cheap].price)
  assert.equal(shop.parts[3][PARTS[cheap].slot], cheap)
  assert.equal(buy(shop, cheap), false, 'gone')
  assert.equal(turnOf(shop), 0, 'and still the same turn')
  assert.ok(!onShelf(shop).some((id) => canBuy(shop, 3, id)))
})
test('a new part in a full slot puts the old one back for someone else', () => {
  const shop = open({ order: [0, 1], coins: [400, 400], parts: [{}, {}] }), [a, b] = shop.shelf.tyres
  buy(shop, a)
  finish(shop)
  buy(shop, b)
  assert.equal(shop.parts[0].tyres, b)
  assert.equal(shop.sold[a], undefined)
  assert.ok(canBuy(shop, 1, a))
})
test('done means done: the rest carry on, and coins that are left are kept', () => {
  const coins = [200, 200, 200, 200], shop = open({ coins })
  finish(shop)
  assert.equal(coins[3], 200)
  const turns = new Set()
  while (turnOf(shop) !== null) turns.add(turnOf(shop)), rivalShops(shop)
  assert.ok(!turns.has(3) && turns.size === 3)
})
test('rivals build different cars, and never the same one every time', () => {
  const builds = new Set()
  for (let i = 1; i <= 20; i++) {
    const shop = open({ order: [1, 2, 3], parts: [{}, {}, {}, {}], dice: dice(i * 997) })
    while (turnOf(shop) !== null) rivalShops(shop)
    for (const c of [1, 2, 3]) {
      assert.ok(Object.keys(shop.parts[c]).length >= 2)
      builds.add(JSON.stringify(shop.parts[c]))
    }
  }
  assert.ok(builds.size > 40, `${builds.size} of 60`)
})
test('in a race on its own each rival gets as many parts as you, and nobody shares one', () => {
  const all = dealParts({ gun: 'rocket', body: 'ram' }, 3, dice(3)), ids = all.flatMap((q) => Object.values(q))
  assert.ok(all.every((q) => Object.keys(q).length === 2))
  assert.equal(new Set(ids).size, 8)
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
test('there is a choice in every slot in every cup', () => {
  for (const slot in SLOTS) assert.ok(partsIn(slot).length > STOCK.sunny[slot] && partsIn(slot).length > STOCK.sunset[slot])
})
